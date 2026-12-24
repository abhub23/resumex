import type { Engine } from "./tex";
import type { CompileError } from "./types";

export type CompiledPdf = {
  data: ArrayBuffer;
  url: string;
};

export type CompileOutcome =
  | { ok: true; pdf: CompiledPdf }
  | { ok: false; failure: CompileError };

const MAX_CACHE_ENTRIES = 6;
const SESSION_KEY = "texview.last-compile.v1";
const MAX_SESSION_BASE64 = 3_500_000;
const FAILURE_TTL_MS = 20_000;

const cache = new Map<string, CompiledPdf>();
const inFlight = new Map<string, Promise<CompileOutcome>>();
const failures = new Map<string, { failure: CompileError; at: number }>();

function keyFor(source: string, engine: Engine): string {
  return `${engine}\u0000${source}`;
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function readSession(source: string, engine: Engine): CompiledPdf | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { engine?: unknown; source?: unknown; pdf?: unknown };
    if (parsed.engine !== engine || parsed.source !== source || typeof parsed.pdf !== "string") {
      return null;
    }
    const data = fromBase64(parsed.pdf);
    return { data, url: URL.createObjectURL(new Blob([data], { type: "application/pdf" })) };
  } catch {
    return null;
  }
}

function writeSession(source: string, engine: Engine, data: ArrayBuffer) {
  try {
    const pdf = toBase64(data);
    if (pdf.length > MAX_SESSION_BASE64) return;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ engine, source, pdf }));
  } catch {
    // Storage can be full or blocked; the in-memory cache still works.
  }
}

function remember(key: string, pdf: CompiledPdf) {
  cache.delete(key);
  cache.set(key, pdf);
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = cache.get(oldestKey);
    cache.delete(oldestKey);
    if (oldest) URL.revokeObjectURL(oldest.url);
  }
}

export function peekCachedPdf(source: string, engine: Engine): boolean {
  if (cache.has(keyFor(source, engine))) return true;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { engine?: unknown; source?: unknown; pdf?: unknown };
    return parsed.engine === engine && parsed.source === source && typeof parsed.pdf === "string";
  } catch {
    return false;
  }
}

export function getCachedPdf(source: string, engine: Engine): CompiledPdf | null {
  const key = keyFor(source, engine);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const fromSession = readSession(source, engine);
  if (fromSession) {
    remember(key, fromSession);
    return fromSession;
  }
  return null;
}

export function compilePdf(
  source: string,
  engine: Engine,
  options?: { force?: boolean },
): Promise<CompileOutcome> {
  const key = keyFor(source, engine);

  if (!options?.force) {
    const cached = getCachedPdf(source, engine);
    if (cached) return Promise.resolve({ ok: true, pdf: cached });

    const pending = inFlight.get(key);
    if (pending) return pending;

    const failed = failures.get(key);
    if (failed && Date.now() - failed.at < FAILURE_TTL_MS) {
      return Promise.resolve({ ok: false, failure: failed.failure });
    }
  }

  const task = (async (): Promise<CompileOutcome> => {
    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, engine }),
      });
      const contentType = response.headers.get("content-type") ?? "";

      if (response.ok && contentType.includes("application/pdf")) {
        const data = await response.arrayBuffer();
        const pdf: CompiledPdf = {
          data,
          url: URL.createObjectURL(new Blob([data], { type: "application/pdf" })),
        };
        failures.delete(key);
        remember(key, pdf);
        writeSession(source, engine, data);
        return { ok: true, pdf };
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        hint?: string;
        log?: string;
      } | null;
      const failure: CompileError = {
        kind: response.status === 422 ? "compile" : "network",
        error: payload?.error ?? "The document could not be typeset. Please try again.",
        hint: payload?.hint,
        log: payload?.log,
      };
      failures.set(key, { failure, at: Date.now() });
      return { ok: false, failure };
    } catch {
      return {
        ok: false,
        failure: {
          kind: "network",
          error: "We couldn't reach the typesetting service. Check your connection and try again.",
        },
      };
    }
  })();

  inFlight.set(key, task);
  void task.finally(() => {
    if (inFlight.get(key) === task) inFlight.delete(key);
  });
  return task;
}

export function prefetchPdf(source: string, engine: Engine) {
  void compilePdf(source, engine);
}
