import { createHash } from "node:crypto";
import { isEngine, MAX_SOURCE_BYTES, type Engine } from "@/lib/tex";

export const maxDuration = 60;

const TEXLIVE_ENDPOINT = "https://texlive.net/cgi-bin/latexcgi";
const UPSTREAM_TIMEOUT_MS = 55_000;
const MAX_LOG_CHARS = 40_000;
const MAX_CACHE_ENTRIES = 64;
const MAX_CACHE_BYTES = 128 * 1024 * 1024;

type Failure = {
  ok: false;
  status: number;
  error: string;
  log?: string;
  hint?: string;
  kind: "compile" | "network" | "input";
};

type Success = {
  ok: true;
  pdf: Uint8Array<ArrayBuffer>;
};

type CacheEntry = {
  pdf: Uint8Array<ArrayBuffer>;
  bytes: number;
};

const pdfCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<Success | Failure>>();
let cacheBytes = 0;

function cacheKey(source: string, engine: Engine): string {
  return createHash("sha256").update(engine).update("\0").update(source).digest("hex");
}

function readCache(key: string): Uint8Array<ArrayBuffer> | null {
  const entry = pdfCache.get(key);
  if (!entry) return null;
  pdfCache.delete(key);
  pdfCache.set(key, entry);
  return entry.pdf;
}

function writeCache(key: string, pdf: Uint8Array<ArrayBuffer>) {
  if (pdf.byteLength > MAX_CACHE_BYTES / 4) return;
  const existing = pdfCache.get(key);
  if (existing) {
    cacheBytes -= existing.bytes;
    pdfCache.delete(key);
  }
  pdfCache.set(key, { pdf, bytes: pdf.byteLength });
  cacheBytes += pdf.byteLength;

  while (pdfCache.size > MAX_CACHE_ENTRIES || cacheBytes > MAX_CACHE_BYTES) {
    const oldestKey = pdfCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = pdfCache.get(oldestKey);
    pdfCache.delete(oldestKey);
    if (oldest) cacheBytes -= oldest.bytes;
  }
}

function pdfResponse(pdf: Uint8Array<ArrayBuffer>, engine: Engine, cacheStatus: "hit" | "miss") {
  return new Response(pdf, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.byteLength),
      "Cache-Control": "no-store",
      "X-Tex-Engine": engine,
      "X-Tex-Cache": cacheStatus,
    },
  });
}

function clipLog(log: string): string {
  if (log.length <= MAX_LOG_CHARS) return log;
  return `${log.slice(0, MAX_LOG_CHARS)}\n\n… log truncated …`;
}

function summarizeLog(log: string): { error: string; hint?: string } {
  const lines = log.split(/\r?\n/);
  const bangIndex = lines.findIndex((line) => line.startsWith("! "));

  if (bangIndex === -1) {
    if (/timed? ?out|Timeout\/Error status/i.test(log)) {
      return {
        error: "TeX ran out of time while compiling this document.",
        hint: "Check for runaway loops or very large images, then try again.",
      };
    }
    if (/No pages of output/i.test(log)) {
      return {
        error: "The document compiled without producing any pages.",
        hint: "Make sure the content sits between \\begin{document} and \\end{document}.",
      };
    }
    return { error: "TeX Live couldn't compile this document." };
  }

  const message = lines[bangIndex].replace(/^!\s*/, "").trim();
  const nearby = lines.slice(bangIndex + 1, bangIndex + 24);
  const lineNumber = nearby.find((line) => /^l\.\d+/.test(line))?.match(/^l\.(\d+)/)?.[1];
  let error = lineNumber ? `${message} (line ${lineNumber})` : message;

  if (/^Emergency stop\.?$/i.test(message) || /^==> Fatal error occurred/i.test(message)) {
    const firstReal = lines.find((line) => line.startsWith("! ") && !/Emergency stop|Fatal error occurred/i.test(line));
    if (firstReal) {
      error = firstReal.replace(/^!\s*/, "").trim();
      if (lineNumber) error += ` (line ${lineNumber})`;
    }
  }

  let hint: string | undefined;
  const missingFile = log.match(/File [`']([^'`]+)['`] not found/);
  if (missingFile) {
    hint = `TeX Live couldn't find “${missingFile[1]}”. Check the package or file name — and remember that external files aren't uploaded alongside your .tex file.`;
  } else if (/fontspec|requires either XeTeX/i.test(error)) {
    hint = "This document uses fontspec, which needs XeLaTeX. Switch the engine and try again.";
  } else if (/Undefined control sequence/i.test(error)) {
    hint = "A command isn't defined. Check for a typo, or for a \\newcommand or package missing from the preamble.";
  } else if (/Missing \$ inserted|Missing \\begin\{document\}|Missing \\end\{document\}/i.test(error)) {
    hint = "The document structure looks incomplete. Check that math mode and every environment are closed properly.";
  }

  return { error, hint };
}

async function compileWithTexLive(source: string, engine: Engine): Promise<Success | Failure> {
  const form = new FormData();
  form.append("filecontents[]", source);
  form.append("filename[]", "document.tex");
  form.append("engine", engine);
  form.append("return", "pdf");

  const timeout = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);

  try {
    const response = await fetch(TEXLIVE_ENDPOINT, {
      method: "POST",
      body: form,
      redirect: "manual",
      cache: "no-store",
      signal: timeout,
      headers: { "User-Agent": "Texview/1.0 (LaTeX preview app)" },
    });

    let result = response;
    const location = response.headers.get("location");

    if (response.status >= 300 && response.status < 400 && location) {
      const target = new URL(location, TEXLIVE_ENDPOINT);
      if (target.protocol !== "https:" || target.hostname !== "texlive.net") {
        return {
          ok: false,
          status: 502,
          kind: "network",
          error: "The typesetting service returned an unexpected redirect.",
        };
      }
      if (result.body) await result.body.cancel().catch(() => undefined);

      result = await fetch(target, {
        cache: "no-store",
        signal: timeout,
        headers: { "User-Agent": "Texview/1.0 (LaTeX preview app)" },
      });
    }

    const contentType = result.headers.get("content-type") ?? "";
    const bytes = new Uint8Array(await result.arrayBuffer());
    const looksLikePdf = bytes.byteLength > 4 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";

    if (result.ok && (contentType.includes("application/pdf") || looksLikePdf)) {
      return { ok: true, pdf: bytes };
    }

    const log = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    const looksLikeLog = /This is (pdf|Xe|Lua)TeX|^! |LaTeX Error|Fatal error/m.test(log);

    if (looksLikeLog) {
      const summary = summarizeLog(log);
      return {
        ok: false,
        status: 422,
        kind: "compile",
        error: summary.error,
        hint: summary.hint,
        log: clipLog(log),
      };
    }

    if (!result.ok) {
      return {
        ok: false,
        status: 502,
        kind: "network",
        error: `The typesetting service returned an error (HTTP ${result.status}). Please try again in a moment.`,
        log: log ? clipLog(log) : undefined,
      };
    }

    return {
      ok: false,
      status: 502,
      kind: "network",
      error: "The typesetting service sent back something unexpected. Please try again.",
    };
  } catch (error) {
    const isTimeout =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      kind: "network",
      error: isTimeout
        ? "Typesetting took longer than expected. The service may be busy — please try again."
        : "We couldn't reach the typesetting service. Check your connection and try again.",
    };
  }
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid request.", kind: "input" }, { status: 400 });
  }

  const { source, engine: rawEngine } = (payload ?? {}) as {
    source?: unknown;
    engine?: unknown;
  };

  if (typeof source !== "string" || source.trim().length === 0) {
    return Response.json(
      { error: "Add a .tex file before asking us to typeset it.", kind: "input" },
      { status: 400 },
    );
  }

  const engine: Engine = isEngine(rawEngine) ? rawEngine : "pdflatex";
  const byteLength = new TextEncoder().encode(source).length;
  if (byteLength > MAX_SOURCE_BYTES) {
    return Response.json(
      {
        error: "That file is larger than 300 KB. Please choose a smaller .tex file.",
        kind: "input",
      },
      { status: 413 },
    );
  }

  const normalizedSource = source.replace(/^\uFEFF/, "");
  const key = cacheKey(normalizedSource, engine);
  const cached = readCache(key);
  if (cached) {
    return pdfResponse(cached, engine, "hit");
  }

  let pending = inFlight.get(key);
  if (!pending) {
    pending = compileWithTexLive(normalizedSource, engine).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, pending);
  }

  const outcome = await pending;

  if (outcome.ok) {
    writeCache(key, outcome.pdf);
    return pdfResponse(outcome.pdf, engine, "miss");
  }

  return Response.json(
    {
      error: outcome.error,
      hint: outcome.hint,
      log: outcome.log,
      kind: outcome.kind,
    },
    { status: outcome.status },
  );
}
