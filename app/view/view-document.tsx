"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { detectEngine, engineLabel, pdfNameFor, type Engine } from "@/lib/tex";
import { VIEW_DOCUMENT_STORAGE_KEY } from "@/lib/document";
import type { CompileError } from "@/lib/types";
import { findTechnologiesInText } from "@/lib/techstack";
import { ArrowRightIcon, DownloadIcon, FileTexIcon, RefreshIcon } from "../components/icons";
import { PdfViewer } from "../components/pdf-viewer";

const LOADING_SNAPSHOT = "__texview_loading__";
const STORAGE_ERROR_SNAPSHOT = "__texview_storage_error__";

type StoredDocument = {
  name: string;
  source: string;
};

type LoadState =
  | { status: "loading" }
  | { status: "ready"; document: StoredDocument }
  | { status: "missing" }
  | { status: "error" };

type CompileResult =
  | { status: "compiling"; source: string | null }
  | { status: "ready"; source: string; data: ArrayBuffer; url: string }
  | { status: "error"; source: string; error: CompileError };

type ErrorPayload = {
  error?: string;
  hint?: string;
  log?: string;
};

function isStoredDocument(value: unknown): value is StoredDocument {
  if (typeof value !== "object" || value === null) return false;
  return (
    "name" in value &&
    typeof value.name === "string" &&
    "source" in value &&
    typeof value.source === "string"
  );
}

function subscribeToDocument() {
  return () => {};
}

function getDocumentSnapshot(): string | null {
  try {
    return sessionStorage.getItem(VIEW_DOCUMENT_STORAGE_KEY);
  } catch {
    return STORAGE_ERROR_SNAPSHOT;
  }
}

function getServerSnapshot() {
  return LOADING_SNAPSHOT;
}

export function ViewDocument() {
  const saved = useSyncExternalStore(
    subscribeToDocument,
    getDocumentSnapshot,
    getServerSnapshot,
  );
  const state = useMemo<LoadState>(() => {
    if (saved === LOADING_SNAPSHOT) return { status: "loading" };
    if (saved === STORAGE_ERROR_SNAPSHOT) return { status: "error" };
    if (!saved) return { status: "missing" };

    try {
      const parsed: unknown = JSON.parse(saved);
      return isStoredDocument(parsed)
        ? { status: "ready", document: parsed }
        : { status: "missing" };
    } catch {
      return { status: "error" };
    }
  }, [saved]);
  const [result, setResult] = useState<CompileResult>({
    status: "compiling",
    source: null,
  });
  const [retryCount, setRetryCount] = useState(0);
  const [pageCount, setPageCount] = useState(0);
  const [jobDescription, setJobDescription] = useState("");
  const onPageCount = useCallback((count: number) => setPageCount(count), []);
  const highlightedTechnologies = useMemo(
    () => findTechnologiesInText(jobDescription),
    [jobDescription],
  );
  const document = state.status === "ready" ? state.document : null;
  const engine: Engine | null = document ? detectEngine(document.source) : null;

  useEffect(() => {
    if (!document || !engine) return;

    const controller = new AbortController();
    let downloadUrl: string | null = null;

    const compile = async () => {
      try {
        const response = await fetch("/api/compile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source: document.source, engine }),
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        const contentType = response.headers.get("content-type") ?? "";

        if (response.ok && contentType.includes("application/pdf")) {
          const data = await response.arrayBuffer();
          if (controller.signal.aborted) return;
          downloadUrl = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
          setResult({ status: "ready", source: document.source, data, url: downloadUrl });
          return;
        }

        const payload = (await response.json().catch(() => null)) as ErrorPayload | null;
        if (controller.signal.aborted) return;
        setResult({
          status: "error",
          source: document.source,
          error: {
            kind: response.status === 422 ? "compile" : "network",
            error: payload?.error ?? "The document could not be typeset. Please try again.",
            hint: payload?.hint,
            log: payload?.log,
          },
        });
      } catch (caught) {
        if (controller.signal.aborted) return;
        setResult({
          status: "error",
          source: document.source,
          error: {
            kind: "network",
            error:
              caught instanceof Error
                ? "We couldn't reach the typesetting service. Check your connection and try again."
                : "An unexpected error occurred while typesetting the document.",
          },
        });
      }
    };

    void compile();
    return () => {
      controller.abort();
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [document, engine, retryCount]);

  const currentResult =
    result.source === document?.source ? result : { status: "compiling" as const, source: null };
  const downloadName = document ? pdfNameFor(document.name) : "document.pdf";

  return (
    <div className="flex min-h-dvh flex-col bg-[#e8e1d5] text-ink">
      <header className="relative z-10 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-paper px-4 py-2.5 sm:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full text-sm font-semibold text-ink transition hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <span aria-hidden="true">←</span>
          Back to editor
        </Link>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          {document && (
            <div className="flex min-w-0 items-center gap-2 text-sm text-muted">
              <FileTexIcon className="h-4 w-4 shrink-0 text-accent" />
              <span className="truncate">{document.name}</span>
              {engine && (
                <span className="hidden shrink-0 text-xs sm:inline">
                  · {engineLabel(engine)}
                  {currentResult.status === "ready" && pageCount > 0
                    ? ` · ${pageCount} ${pageCount === 1 ? "page" : "pages"}`
                    : ""}
                </span>
              )}
            </div>
          )}

          {document && (
            currentResult.status === "ready" ? (
              <a
                href={currentResult.url}
                download={downloadName}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-accent px-3.5 text-xs font-semibold text-white shadow-[0_10px_22px_-10px_rgba(194,81,44,0.85)] transition hover:bg-[#aa431f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <DownloadIcon className="h-4 w-4" />
                Download PDF
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-ink/[0.08] px-3.5 text-xs font-semibold text-ink/40"
              >
                <DownloadIcon className="h-4 w-4" />
                Download PDF
              </button>
            )
          )}
        </div>
      </header>

      {state.status === "ready" && currentResult.status === "ready" ? (
        <main className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="flex h-64 shrink-0 flex-col gap-3 border-b border-line bg-paper p-4 md:h-auto md:w-[320px] md:border-b-0 md:border-r md:p-5 lg:w-[360px]">
            <div>
              <label
                htmlFor="job-description"
                className="text-sm font-semibold text-ink"
              >
                Job description
              </label>
              <p className="mt-1 text-xs leading-5 text-muted">
                Technologies from the description are highlighted in the resume.
              </p>
            </div>
            <textarea
              id="job-description"
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              placeholder="Paste a job description here…"
              className="min-h-0 flex-1 resize-none rounded-xl border border-line bg-white p-3.5 text-sm leading-6 text-ink outline-none placeholder:text-muted/70 focus-visible:ring-2 focus-visible:ring-accent/30"
            />
            <p aria-live="polite" className="text-xs leading-5 text-muted">
              {highlightedTechnologies.length > 0
                ? `${highlightedTechnologies.length} ${
                    highlightedTechnologies.length === 1 ? "technology" : "technologies"
                  } detected. Matches are highlighted in the PDF.`
                : "Paste a job description to detect technologies."}
            </p>
          </aside>
          <div className="min-h-0 min-w-0 flex-1">
            <PdfViewer
              data={currentResult.data}
              downloadUrl={currentResult.url}
              downloadName={downloadName}
              onPageCount={onPageCount}
              highlightTechnologies={highlightedTechnologies}
            />
          </div>
        </main>
      ) : state.status === "ready" && currentResult.status === "error" ? (
        <main className="preview-grid flex flex-1 items-start justify-center overflow-auto p-4 sm:items-center sm:p-8">
          <section className="my-auto w-full max-w-2xl rounded-[22px] border border-[#e6cabc] bg-[#fffaf7] p-5 shadow-[0_28px_60px_-34px_rgba(55,38,18,0.45)] sm:p-7">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.17em] text-accent">
              {currentResult.error.kind === "compile" ? "Compilation failed" : "Preview unavailable"}
            </p>
            <h1 className="mt-2 font-display text-4xl leading-tight">
              We couldn’t render this document.
            </h1>
            <p className="mt-4 rounded-xl border border-[#eed7cb] bg-[#fdf2eb] px-3.5 py-3 font-mono text-[12px] leading-5 text-[#8c3a21]">
              {currentResult.error.error}
            </p>
            {currentResult.error.hint && (
              <p className="mt-3 text-sm leading-6 text-muted">{currentResult.error.hint}</p>
            )}
            <button
              type="button"
              onClick={() => {
                setResult({ status: "compiling", source: currentResult.source });
                setRetryCount((count) => count + 1);
              }}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-paper transition hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <RefreshIcon className="h-4 w-4" />
              Try again
            </button>
            {currentResult.error.log && (
              <details className="mt-5 overflow-hidden rounded-xl border border-[#ead7cd] bg-[#241f1b]">
                <summary className="cursor-pointer px-4 py-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[#e7dccf]">
                  Show TeX log
                </summary>
                <pre className="source-scroll max-h-72 overflow-auto border-t border-white/10 p-4 font-mono text-[11px] leading-[1.65] whitespace-pre-wrap text-[#e6dbce]">
                  {currentResult.error.log}
                </pre>
              </details>
            )}
          </section>
        </main>
      ) : state.status === "ready" ? (
        <main className="preview-grid flex flex-1 items-center justify-center">
          <div className="flex items-center gap-3 rounded-full border border-white/70 bg-white/90 px-4 py-2.5 text-sm font-medium text-ink shadow-[0_12px_35px_-15px_rgba(43,30,15,0.4)]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent/25 border-t-accent" />
            Typesetting your LaTeX…
          </div>
        </main>
      ) : (
        <main className="flex flex-1 items-center justify-center px-5 py-16">
          <div className="max-w-md rounded-3xl border border-ink/10 bg-white p-8 text-center shadow-[0_24px_60px_-34px_rgba(55,38,18,0.4)]">
            <p className="font-display text-3xl">
              {state.status === "error" ? "Couldn’t load your source." : "No source to render yet."}
            </p>
            <p className="mt-3 text-sm leading-6 text-muted">
              {state.status === "error"
                ? "Your browser couldn’t read the saved document. Return to the editor and try again."
                : "Paste some LaTeX or choose a .tex file first, then render the document."}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white transition hover:bg-[#aa431f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Go to editor
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </main>
      )}
    </div>
  );
}
