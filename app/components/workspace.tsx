"use client";

import { useState } from "react";
import {
  ENGINES,
  engineLabel,
  formatBytes,
  pdfNameFor,
  type Engine,
} from "@/lib/tex";
import type { CompileError, CompilePhase, LoadedDoc } from "@/lib/types";
import {
  AlertIcon,
  ChevronDownIcon,
  CodeIcon,
  DownloadIcon,
  FileTexIcon,
  FitIcon,
  MinusIcon,
  PlusIcon,
  RefreshIcon,
  UploadIcon,
} from "./icons";
import { DEFAULT_ZOOM_INDEX, PdfViewer, ZOOM_STEPS } from "./pdf-viewer";
import { SourcePanel } from "./source-panel";

type WorkspaceProps = {
  doc: LoadedDoc;
  phase: CompilePhase;
  error: CompileError | null;
  pdfData: ArrayBuffer | null;
  pdfUrl: string | null;
  pageCount: number;
  engine: Engine;
  showSource: boolean;
  onToggleSource: () => void;
  onCloseSource: () => void;
  onEngineChange: (engine: Engine) => void;
  onPickFile: () => void;
  onRetry: () => void;
  onPageCount: (count: number) => void;
};

function CompilingState({ engine }: { engine: Engine }) {
  return (
    <div className="preview-grid flex h-full w-full items-center justify-center overflow-hidden p-6">
      <div className="flex flex-col items-center">
        <div className="relative h-90 w-67.5 overflow-hidden rounded-sm bg-white p-7 shadow-[0_28px_55px_-24px_rgba(55,38,18,0.45),0_2px_6px_rgba(55,38,18,0.08)] ring-1 ring-black/5 sm:h-105 sm:w-78.75 sm:p-8">
          <div className="animate-pulse space-y-3 sm:space-y-3.5" aria-hidden="true">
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
          Running {engineLabel(engine)} on TeX Live
        </p>
      </div>
    </div>
  );
}

type ErrorStateProps = {
  error: CompileError;
  engine: Engine;
  onRetry: () => void;
  onEngineChange: (engine: Engine) => void;
};

function ErrorState({ error, engine, onRetry, onEngineChange }: ErrorStateProps) {
  const [showLog, setShowLog] = useState(false);
  const isCompileError = error.kind === "compile";
  const suggestsXeLaTeX = Boolean(error.hint?.includes("XeLaTeX")) && engine !== "xelatex";

  return (
    <div className="preview-grid flex h-full w-full items-start justify-center overflow-auto p-4 sm:items-center sm:p-8">
      <div className="my-auto w-full max-w-2xl rounded-[22px] border border-[#e6cabc] bg-[#fffaf7] p-5 shadow-[0_28px_60px_-34px_rgba(55,38,18,0.45)] sm:p-7">
        <div className="flex items-start gap-3.5 sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fbe5da] text-accent">
            <AlertIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.17em] text-accent">
              {isCompileError ? "Compilation failed" : "Something went wrong"}
            </p>
            <h2 className="mt-1.5 font-display text-[2rem] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[2.35rem]">
              {isCompileError ? "The document didn’t compile." : "We couldn’t typeset it just now."}
            </h2>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-[#eed7cb] bg-[#fdf2eb] px-3.5 py-3 font-mono text-[12px] leading-5 text-[#8c3a21] wrap-break-word">
          {error.error}
        </div>

        {error.hint && (
          <p className="mt-3.5 text-[13.5px] leading-6 text-muted">{error.hint}</p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-xs font-semibold text-paper transition hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            Try again
          </button>
          {suggestsXeLaTeX && (
            <button
              type="button"
              onClick={() => onEngineChange("xelatex")}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-xs font-semibold text-white transition hover:bg-[#aa431f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Try with XeLaTeX
            </button>
          )}
          {!isCompileError && (
            <span className="text-xs text-muted">
              You can also check the engine in the toolbar above.
            </span>
          )}
        </div>

        {error.log && (
          <div className="mt-6 overflow-hidden rounded-xl border border-[#ead7cd] bg-[#241f1b]">
            <button
              type="button"
              onClick={() => setShowLog((value) => !value)}
              aria-expanded={showLog}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.14em] text-[#e7dccf] transition hover:bg-white/4"
            >
              <span>{showLog ? "Hide TeX log" : "Show TeX log"}</span>
              <ChevronDownIcon
                className={`h-3.5 w-3.5 text-[#b7aa99] transition-transform duration-200 ${
                  showLog ? "rotate-180" : ""
                }`}
              />
            </button>
            {showLog && (
              <pre className="source-scroll max-h-72 overflow-auto border-t border-white/10 p-4 font-mono text-[11px] leading-[1.65] whitespace-pre-wrap text-[#e6dbce]">
                {error.log}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Workspace({
  doc,
  phase,
  error,
  pdfData,
  pdfUrl,
  pageCount,
  engine,
  showSource,
  onToggleSource,
  onCloseSource,
  onEngineChange,
  onPickFile,
  onRetry,
  onPageCount,
}: WorkspaceProps) {
  const downloadName = pdfNameFor(doc.name);
  const canDownload = phase === "ready" && Boolean(pdfUrl);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-104 flex-col bg-[#e8e1d5]">
      <div className="relative z-30 flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-line bg-paper/95 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 flex-1 basis-55 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-accent shadow-[0_2px_6px_rgba(55,38,18,0.06)] ring-1 ring-line">
            <FileTexIcon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-[13.5px] font-semibold tracking-[-0.005em] text-ink"
              title={doc.name}
            >
              {doc.name}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-muted">
              <span>{formatBytes(doc.size)}</span>
              <span className="h-0.5 w-0.5 rounded-full bg-muted/50" aria-hidden="true" />
              <span>{engineLabel(engine)}</span>
              {phase === "ready" && pageCount > 0 && (
                <>
                  <span className="h-0.5 w-0.5 rounded-full bg-muted/50" aria-hidden="true" />
                  <span>
                    {pageCount} {pageCount === 1 ? "page" : "pages"}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center justify-end gap-1.5 sm:w-auto sm:gap-2">
          <button
            type="button"
            onClick={onToggleSource}
            aria-pressed={showSource}
            title={showSource ? "Hide source" : "Show source"}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              showSource
                ? "border-ink bg-ink text-paper hover:bg-black"
                : "border-line bg-white/60 text-ink hover:border-ink/25 hover:bg-white"
            }`}
          >
            <CodeIcon className="h-4 w-4" />
            Source
          </button>

          <div className="relative">
            <select
              aria-label="TeX engine"
              title="TeX engine"
              value={engine}
              disabled={phase === "compiling"}
              onChange={(event) => onEngineChange(event.target.value as Engine)}
              className="h-9 appearance-none rounded-full border border-line bg-white/60 pl-3 pr-7 text-xs font-medium text-ink outline-none transition hover:border-ink/25 hover:bg-white focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-wait disabled:opacity-55"
            >
              {ENGINES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={onPickFile}
            aria-label="Upload a different .tex file"
            title="Upload a different file"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white/60 px-3 text-xs font-medium text-ink transition hover:border-ink/25 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <UploadIcon className="h-4 w-4" />
            <span className="hidden md:inline">New file</span>
          </button>

          {canDownload && (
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

          <a
            href={canDownload ? (pdfUrl ?? undefined) : undefined}
            download={downloadName}
            aria-disabled={!canDownload}
            tabIndex={canDownload ? 0 : -1}
            onClick={(event) => {
              if (!canDownload) event.preventDefault();
            }}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              canDownload
                ? "bg-accent text-white hover:bg-[#aa431f]"
                : "pointer-events-none bg-ink/8 text-ink/35"
            }`}
          >
            <DownloadIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Download PDF</span>
            <span className="sm:hidden">PDF</span>
          </a>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {showSource && (
          <SourcePanel source={doc.source} fileName={doc.name} onClose={onCloseSource} />
        )}

        <main className="relative min-w-0 flex-1 overflow-hidden">
          {phase === "compiling" && <CompilingState engine={engine} />}

          {phase === "error" && error && (
            <ErrorState
              key={`${error.error}-${engine}`}
              error={error}
              engine={engine}
              onRetry={onRetry}
              onEngineChange={onEngineChange}
            />
          )}

          {phase === "ready" && pdfData && pdfUrl && (
            <PdfViewer
              data={pdfData}
              downloadUrl={pdfUrl}
              downloadName={downloadName}
              zoomIndex={zoomIndex}
              onPageCount={onPageCount}
            />
          )}
        </main>
      </div>
    </div>
  );
}
