"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { detectEngine, engineLabel, pdfNameFor, type Engine } from "@/lib/tex";
import {
  DOCUMENT_LOADING_SNAPSHOT,
  DOCUMENT_STORAGE_ERROR_SNAPSHOT,
  getDocumentSnapshot,
  getServerDocumentSnapshot,
  isStoredDocument,
  subscribeToDocument,
  VIEW_DOCUMENT_STORAGE_KEY,
  type StoredDocument,
} from "@/lib/document";
import type { CompileError } from "@/lib/types";
import { compilePdf } from "@/lib/compile-client";
import { loadPdfJs } from "@/lib/pdfjs";
import { findTechnologiesInText } from "@/lib/techstack";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  FileTexIcon,
  FitIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  RefreshIcon,
} from "../components/icons";
import { DEFAULT_ZOOM_INDEX, PdfViewer, ZOOM_STEPS } from "../components/pdf-viewer";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; document: StoredDocument }
  | { status: "missing" }
  | { status: "error" };

type CompileResult =
  | { status: "compiling"; source: string | null }
  | { status: "ready"; source: string; data: ArrayBuffer; url: string }
  | { status: "error"; source: string; error: CompileError };

function cleanDocumentName(value: string) {
  return value.replace(/\.tex$/i, "").trim();
}

export function ViewDocument() {
  const saved = useSyncExternalStore(
    subscribeToDocument,
    getDocumentSnapshot,
    getServerDocumentSnapshot,
  );
  const state = useMemo<LoadState>(() => {
    if (saved === DOCUMENT_LOADING_SNAPSHOT) return { status: "loading" };
    if (saved === DOCUMENT_STORAGE_ERROR_SNAPSHOT) return { status: "error" };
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
  const [jobDescription, setJobDescription] = useState("");
  const [showLog, setShowLog] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [renamedAs, setRenamedAs] = useState<{ source: string; name: string } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const highlightedTechnologies = useMemo(
    () => findTechnologiesInText(jobDescription),
    [jobDescription],
  );
  const document = state.status === "ready" ? state.document : null;
  const engine: Engine | null = document ? detectEngine(document.source) : null;
  const customName =
    renamedAs && renamedAs.source === document?.source ? renamedAs.name : document?.displayName;
  const displayName = cleanDocumentName(customName ?? "") || "resume";
  const downloadName = document ? pdfNameFor(displayName) : "document.pdf";

  const startRename = () => {
    setNameDraft(displayName);
    setEditingName(true);
  };

  const commitRename = () => {
    setEditingName(false);
    const clean = cleanDocumentName(nameDraft);
    if (!clean || clean === displayName || !document) return;
    setRenamedAs({ source: document.source, name: clean });
    try {
      const raw = localStorage.getItem(VIEW_DOCUMENT_STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (isStoredDocument(parsed)) {
        localStorage.setItem(
          VIEW_DOCUMENT_STORAGE_KEY,
          JSON.stringify({ ...parsed, displayName: clean }),
        );
      }
    } catch {
      // The rename still applies for this session if storage is unavailable.
    }
  };

  useEffect(() => {
    if (!document || !engine) return;
    let cancelled = false;

    // Warm the PDF.js chunk while TeX Live is still working so the first page paints sooner.
    void loadPdfJs().catch(() => undefined);

    const compile = async () => {
      const outcome = await compilePdf(document.source, engine, { force: retryCount > 0 });
      if (cancelled) return;
      if (outcome.ok) {
        setResult({
          status: "ready",
          source: document.source,
          data: outcome.pdf.data,
          url: outcome.pdf.url,
        });
      } else {
        setResult({ status: "error", source: document.source, error: outcome.failure });
      }
    };

    void compile();
    return () => {
      cancelled = true;
    };
  }, [document, engine, retryCount]);

  const currentResult =
    result.source === document?.source ? result : { status: "compiling" as const, source: null };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-paper-deep text-ink">
      <header className="relative z-10 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line bg-paper/90 px-4 py-2.5 backdrop-blur sm:px-8">
        <Link
          href="/"
          className="press group inline-flex h-9 items-center gap-2 rounded-full border border-transparent pl-1.5 pr-3 text-sm font-semibold text-ink hover:border-line hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeftIcon className="h-4 w-4 text-muted transition-colors duration-150 group-hover:text-ink" />
          Back to editor
        </Link>

        {document && (
          <div className="order-2 flex min-w-0 flex-1 justify-center sm:order-0">
            {editingName ? (
              <input
                autoFocus
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                onBlur={commitRename}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitRename();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setEditingName(false);
                  }
                }}
                aria-label="Document name"
                className="h-9 w-full max-w-64 rounded-full border border-accent/50 bg-white px-3.5 text-center text-sm font-medium text-ink outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={startRename}
                title="Rename document"
                className="press-sm group inline-flex h-9 max-w-full items-center gap-2 rounded-full px-3 text-sm font-medium text-ink hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <FileTexIcon className="h-4 w-4 shrink-0 text-accent" />
                <span className="truncate">{displayName}</span>
                <PencilIcon className="h-3.5 w-3.5 shrink-0 text-muted/60 transition-colors duration-150 group-hover:text-ink" />
              </button>
            )}
          </div>
        )}

        <div className="order-3 flex w-full items-center justify-end gap-2 sm:order-0 sm:w-auto sm:gap-2.5">
          {document && currentResult.status === "ready" && (
            <div className="flex items-center gap-0.5 rounded-full border border-line bg-white/70 p-1">
              <button
                type="button"
                onClick={() => setZoomIndex((index) => Math.max(0, index - 1))}
                disabled={zoomIndex === 0}
                aria-label="Zoom out"
                title="Zoom out"
                className="press-sm flex h-7 w-7 items-center justify-center rounded-full text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <MinusIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomIndex(DEFAULT_ZOOM_INDEX)}
                title="Reset to fit width"
                aria-label={`Zoom ${Math.round(ZOOM_STEPS[zoomIndex] * 100)} percent. Reset to fit width`}
                className="press-sm min-w-12 rounded-full px-1.5 py-1 text-center font-mono text-[11px] font-medium tabular-nums text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              >
                {Math.round(ZOOM_STEPS[zoomIndex] * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoomIndex((index) => Math.min(ZOOM_STEPS.length - 1, index + 1))}
                disabled={zoomIndex === ZOOM_STEPS.length - 1}
                aria-label="Zoom in"
                title="Zoom in"
                className="press-sm flex h-7 w-7 items-center justify-center rounded-full text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <PlusIcon className="h-3.5 w-3.5" />
              </button>
              <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setZoomIndex(DEFAULT_ZOOM_INDEX)}
                title="Fit page to width"
                className="press-sm flex h-7 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              >
                <FitIcon className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Fit width</span>
              </button>
            </div>
          )}

          {document &&
            (currentResult.status === "ready" ? (
              <a
                href={currentResult.url}
                download={downloadName}
                className="press inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-accent px-3.5 text-xs font-semibold text-white hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <DownloadIcon className="h-4 w-4" />
                Download PDF
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-ink/8 px-3.5 text-xs font-semibold text-ink/45"
              >
                {currentResult.status === "compiling" ? (
                  "Typesetting…"
                ) : (
                  <>
                    <DownloadIcon className="h-4 w-4" />
                    Download PDF
                  </>
                )}
              </button>
            ))}
        </div>
      </header>

      {state.status === "ready" && currentResult.status === "ready" ? (
        <main className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="flex max-h-[48vh] shrink-0 flex-col gap-3.5 overflow-y-auto border-b border-line bg-paper p-4 md:h-auto md:max-h-none md:w-85 md:overflow-y-auto md:border-b-0 md:border-r md:p-5 lg:w-95">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-accent">
                  Match
                </p>
                <h2 className="mt-1.5 font-display text-[1.7rem] leading-none tracking-[-0.01em] text-ink">
                  Job description
                </h2>
              </div>
              {jobDescription && (
                <button
                  type="button"
                  onClick={() => setJobDescription("")}
                  aria-label="Clear job description"
                  title="Clear job description"
                  className="press-sm mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-ink/6 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="-mt-1 text-xs leading-5 text-muted">
              Paste a role and the technologies it mentions light up in the resume.
            </p>
            <label htmlFor="job-description" className="sr-only">
              Job description
            </label>
            <textarea
              id="job-description"
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              placeholder="Paste a job description here…"
              className="source-scroll min-h-36 flex-1 resize-none rounded-2xl border border-line bg-surface p-3.5 text-sm leading-6 text-ink shadow-[inset_0_1px_2px_rgba(55,38,18,0.04)] outline-none transition-[border-color] duration-200 ease-out placeholder:text-muted/65 focus:border-accent/55 md:min-h-0"
            />

            <div className="shrink-0">
              {highlightedTechnologies.length > 0 ? (
                <div>
                  <p
                    aria-live="polite"
                    className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted"
                  >
                    {highlightedTechnologies.length}{" "}
                    {highlightedTechnologies.length === 1 ? "match" : "matches"}
                  </p>
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {highlightedTechnologies.map((technology, index) => (
                      <li
                        key={technology.name}
                        className="chip-in inline-flex items-center rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-strong ring-1 ring-inset ring-accent/15"
                        style={{ "--chip-index": Math.min(index, 8) } as CSSProperties}
                      >
                        {technology.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-xs leading-5 text-muted">
                  No technologies detected yet. Paste a job description above to see matches here.
                </p>
              )}
            </div>
          </aside>
          <div className="min-h-0 min-w-0 flex-1">
            <PdfViewer
              data={currentResult.data}
              downloadUrl={currentResult.url}
              downloadName={downloadName}
              zoomIndex={zoomIndex}
              highlightTechnologies={highlightedTechnologies}
            />
          </div>
        </main>
      ) : state.status === "ready" && currentResult.status === "error" ? (
        <main className="preview-grid flex min-h-0 flex-1 items-start justify-center overflow-auto p-4 sm:items-center sm:p-8">
          <section className="alert-in my-auto w-full max-w-2xl rounded-3xl border border-[#e6cabc] bg-[#fffaf7] p-5 shadow-[0_28px_60px_-34px_rgba(55,38,18,0.45)] sm:p-7">
            <div className="flex items-start gap-3.5 sm:gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fbe5da] text-accent">
                <AlertIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.17em] text-accent">
                  {currentResult.error.kind === "compile"
                    ? "Compilation failed"
                    : "Preview unavailable"}
                </p>
                <h1 className="mt-1.5 font-display text-[2rem] leading-[1.05] tracking-[-0.01em] sm:text-[2.35rem]">
                  We couldn’t render this document.
                </h1>
              </div>
            </div>
            <p className="mt-5 rounded-xl border border-[#eed7cb] bg-[#fdf2eb] px-3.5 py-3 font-mono text-[12px] leading-5 text-[#8c3a21] wrap-break-word">
              {currentResult.error.error}
            </p>
            {currentResult.error.hint && (
              <p className="mt-3.5 text-[13.5px] leading-6 text-muted">{currentResult.error.hint}</p>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowLog(false);
                  setResult({ status: "compiling", source: currentResult.source });
                  setRetryCount((count) => count + 1);
                }}
                className="press inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-paper hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <RefreshIcon className="h-4 w-4" />
                Try again
              </button>
            </div>
            {currentResult.error.log && (
              <div className="mt-6 overflow-hidden rounded-xl border border-[#ead7cd] bg-[#241f1b]">
                <button
                  type="button"
                  onClick={() => setShowLog((value) => !value)}
                  aria-expanded={showLog}
                  className="press flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.14em] text-[#e7dccf] hover:bg-white/4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#efbd7e]"
                >
                  <span>{showLog ? "Hide TeX log" : "Show TeX log"}</span>
                  <ChevronDownIcon
                    className={`h-3.5 w-3.5 text-[#b7aa99] transition-transform duration-200 ease-out ${
                      showLog ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <div className="log-disclosure" data-open={showLog}>
                  <div>
                    <pre className="source-scroll max-h-72 overflow-auto border-t border-white/10 p-4 font-mono text-[11px] leading-[1.65] whitespace-pre-wrap text-[#e6dbce]">
                      {currentResult.error.log}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      ) : state.status === "ready" ? (
        <main className="preview-grid flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
          <div className="rise-in flex flex-col items-center">
            <div className="relative h-90 w-67.5 overflow-hidden rounded-sm bg-white p-7 shadow-[0_28px_55px_-24px_rgba(55,38,18,0.45),0_2px_6px_rgba(55,38,18,0.08)] ring-1 ring-black/5 sm:h-105 sm:w-78.75 sm:p-8">
              <div className="space-y-3 sm:space-y-3.5" aria-hidden="true">
                <div className="h-5 w-1/2 rounded-full bg-[#2b2722]/15 sm:h-6" />
                <div className="h-1 w-full rounded-full bg-accent/55" />
                <div className="space-y-2 pt-3">
                  <div className="h-1.5 w-full rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-[92%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-[70%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                </div>
                <div className="h-3 w-1/3 rounded-full bg-accent/35 sm:h-3.5" />
                <div className="space-y-2">
                  <div className="h-1.5 w-full rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-[86%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-[94%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-[58%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                </div>
                <div className="h-3 w-2/5 rounded-full bg-accent/35 sm:h-3.5" />
                <div className="space-y-2">
                  <div className="h-1.5 w-[90%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-full rounded-full bg-[#2b2722]/10 sm:h-2" />
                  <div className="h-1.5 w-[42%] rounded-full bg-[#2b2722]/10 sm:h-2" />
                </div>
              </div>
              <div className="paper-shimmer absolute inset-0" aria-hidden="true" />
            </div>
            <p className="mt-7 text-sm font-semibold tracking-[-0.01em] text-ink">
              Typesetting your document…
            </p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Running {engineLabel(engine ?? "pdflatex")} on TeX Live
            </p>
          </div>
        </main>
      ) : (
        <main className="landing-bg flex min-h-0 flex-1 items-center justify-center overflow-auto px-5 py-16">
          <div className="rise-in max-w-md rounded-[26px] border border-ink/10 bg-surface p-8 text-center shadow-[0_1px_2px_rgba(55,38,18,0.06),0_24px_60px_-34px_rgba(55,38,18,0.4)]">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent ring-1 ring-inset ring-accent/10">
              <FileTexIcon className="h-5 w-5" />
            </span>
            <p className="mt-5 font-display text-[2.1rem] leading-tight">
              {state.status === "error" ? "Couldn’t load your source." : "No source to render yet."}
            </p>
            <p className="mt-3 text-sm leading-6 text-muted">
              {state.status === "error"
                ? "Your browser couldn’t read the saved document. Return to the editor and try again."
                : "Paste some LaTeX or choose a .tex file first, then render the document."}
            </p>
            <Link
              href="/"
              className="press group mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Go to editor
              <ArrowRightIcon className="arrow-nudge h-4 w-4" />
            </Link>
          </div>
        </main>
      )}
    </div>
  );
}
