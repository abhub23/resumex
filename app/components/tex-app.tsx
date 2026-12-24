"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
} from "react";
import { useRouter } from "next/navigation";
import { compilePdf, peekCachedPdf } from "@/lib/compile-client";
import { detectEngine } from "@/lib/tex";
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
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  FileTexIcon,
  UploadIcon,
} from "./icons";

type HighlightedPart = {
  text: string;
  className?: string;
};

function highlightTexSource(source: string): HighlightedPart[] {
  const parts: HighlightedPart[] = [];
  const tokenPattern = /%[^\r\n]*|\\[a-zA-Z@]+|\\[^\s]|[{}]|\[|\]|\$+|&/g;
  let lastIndex = 0;
  let match = tokenPattern.exec(source);

  while (match) {
    if (match.index > lastIndex) {
      parts.push({ text: source.slice(lastIndex, match.index) });
    }

    const token = match[0];
    let className: string;
    if (token.startsWith("%")) {
      className = "text-[#91a989]";
    } else if (token.startsWith("\\")) {
      className = "text-[#e9a978]";
    } else if (token.startsWith("$") || token === "&") {
      className = "text-[#c6a5ef]";
    } else {
      className = "text-[#e7c787]";
    }
    parts.push({ text: token, className });
    lastIndex = tokenPattern.lastIndex;
    match = tokenPattern.exec(source);
  }

  if (lastIndex < source.length) {
    parts.push({ text: source.slice(lastIndex) });
  }

  return parts;
}

const PLACEHOLDER = "\\documentclass{article}\n\\begin{document}\nPaste your LaTeX source here…\n\\end{document}";

function delay(ms: number) {
  return { "--rise-delay": `${ms}ms` } as CSSProperties;
}

const subscribeToNothing = () => () => {};
const getModifierKey = () => (/mac|iphone|ipad/i.test(navigator.platform) ? "⌘" : "Ctrl");
const getServerModifierKey = () => "Ctrl";

export function TexApp() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const dragDepth = useRef(0);
  const savedDocument = useSyncExternalStore(
    subscribeToDocument,
    getDocumentSnapshot,
    getServerDocumentSnapshot,
  );
  const restoredState = useMemo(() => {
    if (savedDocument === DOCUMENT_LOADING_SNAPSHOT) {
      return { document: null, error: null };
    }
    if (savedDocument === DOCUMENT_STORAGE_ERROR_SNAPSHOT) {
      return {
        document: null,
        error: "We couldn't restore your saved document. Please check your browser's storage settings.",
      };
    }
    if (!savedDocument) return { document: null, error: null };

    try {
      const parsed: unknown = JSON.parse(savedDocument);
      return isStoredDocument(parsed)
        ? { document: parsed, error: null }
        : {
            document: null,
            error: "We couldn't restore your saved document. Please choose or paste a .tex file again.",
          };
    } catch {
      return {
        document: null,
        error: "We couldn't restore your saved document. Please choose or paste a .tex file again.",
      };
    }
  }, [savedDocument]);
  const [editedDocument, setEditedDocument] = useState<StoredDocument | null>(null);
  const activeDocument = editedDocument ?? restoredState.document;
  const source = activeDocument?.source ?? "";
  const fileName = activeDocument?.name ?? "pasted.tex";
  const [error, setError] = useState<string | null>(null);
  const [storageOk, setStorageOk] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const modifierKey = useSyncExternalStore(
    subscribeToNothing,
    getModifierKey,
    getServerModifierKey,
  );
  const highlightedParts = useMemo(() => highlightTexSource(source), [source]);
  const lineCount = source ? source.split(/\r\n|\r|\n/).length : 0;
  const gutterLines = Math.max(lineCount, 4);
  const visibleError = error ?? (editedDocument === null ? restoredState.error : null);
  const [prefetch, setPrefetch] = useState<{
    key: string;
    status: "compiling" | "ready" | "idle";
  } | null>(null);
  const prefetchKeyRef = useRef<string | null>(null);
  const sourceEngine = useMemo(() => detectEngine(source), [source]);
  const sourceKey = `${sourceEngine}\u0000${source}`;
  const prefetchStatus = prefetch?.key === sourceKey ? prefetch.status : "idle";
  const sourceComplete =
    source.includes("\\begin{document}") && source.includes("\\end{document}");

  useEffect(() => {
    if (!sourceComplete || !source.trim()) return;
    if (prefetchKeyRef.current === sourceKey) return;

    const timer = window.setTimeout(() => {
      prefetchKeyRef.current = sourceKey;
      if (peekCachedPdf(source, sourceEngine)) {
        setPrefetch({ key: sourceKey, status: "ready" });
        return;
      }
      setPrefetch({ key: sourceKey, status: "compiling" });
      void compilePdf(source, sourceEngine).then((outcome) => {
        if (prefetchKeyRef.current !== sourceKey) return;
        setPrefetch({ key: sourceKey, status: outcome.ok ? "ready" : "idle" });
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [source, sourceEngine, sourceKey, sourceComplete]);

  const persistDocument = (document: StoredDocument) => {
    setEditedDocument(document);
    setError(null);
    try {
      localStorage.setItem(VIEW_DOCUMENT_STORAGE_KEY, JSON.stringify(document));
      setStorageOk(true);
      return true;
    } catch {
      setStorageOk(false);
      setError("We couldn't save your document. Please check your browser's storage settings.");
      return false;
    }
  };

  const syncCursor = (element: HTMLTextAreaElement) => {
    const position = element.selectionStart ?? 0;
    const lines = element.value.slice(0, position).split(/\r\n|\r|\n/);
    setCursor({ line: lines.length, column: lines[lines.length - 1].length + 1 });
  };

  const loadFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".tex")) {
      setError("Please choose a file with the .tex extension.");
      return;
    }

    try {
      const text = (await file.text()).replace(/^\uFEFF/, "");
      if (persistDocument({ name: file.name, source: text })) {
        setCursor({ line: 1, column: 1 });
      }
    } catch {
      setError("We couldn't read that file. Please try choosing it again.");
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void loadFile(file);
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void loadFile(file);
  };

  const handleView = useCallback(() => {
    if (!source.trim()) {
      setError("Paste some LaTeX or choose a .tex file before viewing.");
      return;
    }

    void compilePdf(source, detectEngine(source));

    try {
      router.push("/view");
    } catch {
      setError("We couldn't open the viewer. Please check your browser's storage settings.");
    }
  }, [router, source]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        handleView();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleView]);

  const handleClear = () => {
    try {
      localStorage.removeItem(VIEW_DOCUMENT_STORAGE_KEY);
      setEditedDocument({ name: "pasted.tex", source: "" });
      setError(null);
      setStorageOk(true);
      setCursor({ line: 1, column: 1 });
    } catch {
      setStorageOk(false);
      setError("We couldn't clear the saved document. Please check your browser's storage settings.");
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="flex h-16 shrink-0 items-center px-5 sm:px-8">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
          <Link
            href="/"
            className="press -ml-1 inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-ink font-display text-[23px] leading-none text-paper">
              R
            </span>
            <span className="font-display text-[26px] leading-none tracking-[-0.01em]">ResumeX</span>
          </Link>
        </div>
      </header>

      <main className="landing-bg flex flex-1 flex-col items-center px-5 pb-8 pt-8 sm:px-8 sm:pt-9">
        <section className="w-full max-w-4xl">
          <div className="text-center">
            <h1
              className="rise-in font-display text-5xl leading-[0.98] tracking-[-0.02em] sm:text-6xl lg:text-[4.4rem]"
              style={delay(60)}
            >
              Your LaTeX, <em className="text-accent">in full.</em>
            </h1>
            <p
              className="rise-in mx-auto mt-4 max-w-xl text-sm leading-6 text-muted sm:text-base"
              style={delay(120)}
            >
              Paste your LaTeX or open a{" "}
              <code className="rounded-md bg-ink/6 px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
                .tex
              </code>{" "}
              file — TeX Live typesets it into a finished PDF you can read, zoom, and download.
            </p>
          </div>

          <div className="rise-in relative mt-8" style={delay(180)}>
            <div
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative overflow-hidden rounded-[26px] border bg-surface shadow-[0_1px_2px_rgba(55,38,18,0.06),0_18px_40px_-24px_rgba(55,38,18,0.28),0_48px_90px_-50px_rgba(55,38,18,0.35)] transition-[border-color] duration-200 ease-out ${
                isDragging ? "border-accent/60" : "border-ink/9"
              }`}
            >
              <div className="flex min-h-15 flex-wrap items-center justify-between gap-3 border-b border-line/80 px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-inset ring-accent/10">
                    <FileTexIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold tracking-[-0.005em] text-ink">
                      {fileName}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <span>
                        {lineCount === 0
                          ? "Empty"
                          : `${lineCount} ${lineCount === 1 ? "line" : "lines"}`}
                      </span>
                      <span className="h-0.5 w-0.5 rounded-full bg-muted/50" aria-hidden="true" />
                      <span>LaTeX source</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="press inline-flex h-9 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-ink hover:border-ink/25 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <UploadIcon className="h-4 w-4" />
                    Choose .tex file
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label="Clear LaTeX source"
                    disabled={!source && fileName === "pasted.tex" && !visibleError}
                    className="press inline-flex h-9 items-center rounded-full px-3.5 text-xs font-semibold text-muted hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="editor-surface relative">
                <div
                  ref={lineNumbersRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 z-1 w-12 overflow-hidden border-r border-white/6 bg-[#1a1714] py-5 text-center font-mono text-[13px] leading-6 text-[#6f665a] sm:w-14"
                >
                  {Array.from({ length: gutterLines }, (_, index) => (
                    <span key={index} className="block">
                      {index + 1}
                    </span>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-12 z-1 w-1.5 bg-[#1a1714] sm:left-14"
                />
                <pre
                  ref={highlightRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 m-0 overflow-hidden py-5 pl-13.5 pr-5 font-mono text-[13px] leading-6 whitespace-pre text-[#e9e1d4] sm:pl-15.5 sm:pr-6"
                >
                  {highlightedParts.map((part, index) => (
                    <span key={index} className={part.className}>
                      {part.text}
                    </span>
                  ))}
                </pre>
                <textarea
                  value={source}
                  onChange={(event) => {
                    persistDocument({ name: "pasted.tex", source: event.target.value });
                    syncCursor(event.currentTarget);
                  }}
                  onSelect={(event) => syncCursor(event.currentTarget)}
                  onScroll={(event) => {
                    if (lineNumbersRef.current) {
                      lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
                    }
                    if (highlightRef.current) {
                      highlightRef.current.scrollTop = event.currentTarget.scrollTop;
                      highlightRef.current.scrollLeft = event.currentTarget.scrollLeft;
                    }
                  }}
                  aria-label="Paste LaTeX source"
                  placeholder={PLACEHOLDER}
                  spellCheck={false}
                  wrap="off"
                  className="editor-input source-scroll relative z-2 block min-h-80 w-full resize-y overflow-auto bg-transparent py-5 pl-13.5 pr-5 font-mono text-[13px] leading-6 whitespace-pre text-transparent caret-[#f0a878] outline-none placeholder:text-[#7d7467] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/45 sm:min-h-95 sm:pl-15.5 sm:pr-6"
                />

                {isDragging && (
                  <div className="drop-overlay pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 bg-[#fffaf5]/92 backdrop-blur-[2px]">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-white">
                      <UploadIcon className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-semibold text-ink">Drop to open this .tex file</p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 border-t border-line/80 bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <span className="font-mono tabular-nums text-muted/90">
                    Ln {cursor.line}, Col {cursor.column}
                  </span>
                  <span className="hidden h-3 w-px bg-line sm:block" aria-hidden="true" />
                  {storageOk ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CheckIcon className="h-3.5 w-3.5 text-[#5f8a68]" />
                      Saved in this browser
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[#954027]">
                      <AlertIcon className="h-3.5 w-3.5" />
                      Not saved — storage is blocked
                    </span>
                  )}
                  {prefetchStatus !== "idle" && (
                    <>
                      <span className="hidden h-3 w-px bg-line sm:block" aria-hidden="true" />
                      {prefetchStatus === "compiling" ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="spinner h-3 w-3" aria-hidden="true" />
                          Preparing PDF…
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[#4f7a58]">
                          <CheckIcon className="h-3.5 w-3.5" />
                          PDF ready
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3">
                  <span className="hidden items-center gap-1 text-[11px] text-muted md:inline-flex">
                    <kbd className="rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink/80">
                      {modifierKey}
                    </kbd>
                    <kbd className="rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink/80">
                      ↵
                    </kbd>
                    <span className="ml-1">to compile</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleView}
                    className="press group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-auto"
                  >
                    Compile
                    <ArrowRightIcon className="arrow-nudge h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {visibleError && (
            <p
              role="alert"
              className="alert-in mx-auto mt-4 flex max-w-140 items-start gap-2.5 rounded-2xl border border-[#ecc9bb] bg-[#fff8f4] px-4 py-3 text-left text-[13px] leading-5 text-[#954027]"
            >
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{visibleError}</span>
            </p>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".tex"
            className="hidden"
            onChange={handleFileChange}
            aria-label="Choose a .tex file"
          />
        </section>
      </main>

      <footer className="border-t border-ink/[0.07] px-5 py-4 text-center text-[11px] text-muted">
        A simple, local viewer for your LaTeX source. Typeset by TeX Live.
      </footer>
    </div>
  );
}
