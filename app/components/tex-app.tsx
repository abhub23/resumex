"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { VIEW_DOCUMENT_STORAGE_KEY } from "@/lib/document";
import { ArrowRightIcon, FileTexIcon, UploadIcon } from "./icons";

export function TexApp() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState("");
  const [fileName, setFileName] = useState("pasted.tex");
  const [error, setError] = useState<string | null>(null);
  const lineCount = source ? source.split(/\r\n|\r|\n/).length : 4;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".tex")) {
      setError("Please choose a file with the .tex extension.");
      return;
    }

    try {
      const text = (await file.text()).replace(/^\uFEFF/, "");
      setSource(text);
      setFileName(file.name);
      setError(null);
    } catch {
      setError("We couldn't read that file. Please try choosing it again.");
    }
  };

  const handleView = () => {
    if (!source.trim()) {
      setError("Paste some LaTeX or choose a .tex file before viewing.");
      return;
    }

    try {
      sessionStorage.setItem(
        VIEW_DOCUMENT_STORAGE_KEY,
        JSON.stringify({ name: fileName, source }),
      );
      router.push("/view");
    } catch {
      setError("We couldn't open the viewer. Please check your browser's storage settings.");
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="flex h-16 shrink-0 items-center px-5 sm:px-8">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-ink font-display text-[23px] leading-none text-paper shadow-sm">
            T
          </span>
          <span className="font-display text-[26px] leading-none tracking-[-0.01em]">
            texview
          </span>
          <span className="ml-1 hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-muted sm:inline">
            LaTeX source viewer
          </span>
        </div>
      </header>

      <main className="landing-bg flex flex-1 flex-col items-center px-5 pb-12 pt-10 sm:px-8 sm:pt-16">
        <section className="w-full max-w-4xl">
          <div className="text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              A clearer look at your source
            </p>
            <h1 className="mt-4 font-display text-5xl leading-[0.98] tracking-[-0.02em] sm:text-6xl">
              Your LaTeX, in full.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-muted sm:text-base">
              Paste your LaTeX below or open a <code className="font-mono text-ink">.tex</code>{" "}
              file to render the finished document.
            </p>
          </div>

          <div className="mt-9 overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-[0_28px_70px_-38px_rgba(55,38,18,0.42)]">
            <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileTexIcon className="h-4 w-4 shrink-0 text-accent" />
                <span className="truncate text-sm font-medium text-ink">{fileName}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-ink transition hover:border-ink/25 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <UploadIcon className="h-4 w-4" />
                  Choose .tex file
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSource("");
                    setFileName("pasted.tex");
                    setError(null);
                  }}
                  aria-label="Clear LaTeX source"
                  disabled={!source && fileName === "pasted.tex" && !error}
                  className="inline-flex h-9 items-center rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-ink transition hover:border-ink/25 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="relative">
              <div
                ref={lineNumbersRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-12 overflow-hidden border-r border-white/[0.08] py-5 text-right font-mono text-[13px] leading-6 text-[#81786b] sm:w-14"
              >
                {Array.from({ length: lineCount }, (_, index) => (
                  <span key={index} className="block pr-3">
                    {index + 1}
                  </span>
                ))}
              </div>
              <textarea
                value={source}
                onChange={(event) => {
                  setSource(event.target.value);
                  setError(null);
                  if (fileName !== "pasted.tex") setFileName("pasted.tex");
                }}
                onScroll={(event) => {
                  if (lineNumbersRef.current) {
                    lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
                  }
                }}
                aria-label="Paste LaTeX source"
                placeholder={
                  "\\documentclass{article}\n\\begin{document}\nPaste your LaTeX source here…\n\\end{document}"
                }
                spellCheck={false}
                wrap="off"
                className="source-scroll block min-h-[360px] w-full resize-y overflow-auto bg-[#211e19] py-5 pl-16 pr-5 font-mono text-[13px] leading-6 whitespace-pre text-[#e9e1d4] outline-none placeholder:text-[#81786b] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:min-h-[440px] sm:pl-[4.5rem] sm:pr-6"
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-line bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs leading-5 text-muted">
                Rendering sends your source to{" "}
                <a
                  href="https://texlive.net"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-ink underline decoration-ink/30 underline-offset-2 hover:text-accent"
                >
                  TeX Live
                </a>
                .
              </p>
              <button
                type="button"
                onClick={handleView}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-white shadow-[0_12px_24px_-12px_rgba(194,81,44,0.85)] transition hover:bg-[#aa431f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                View document
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-[#ecc9bb] bg-[#fff8f4] px-4 py-3 text-sm text-[#954027]"
            >
              {error}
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
        A simple, local viewer for your LaTeX source.
      </footer>
    </div>
  );
}
