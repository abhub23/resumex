"use client";

import Image from "next/image";
import { useRef, useState, type DragEvent } from "react";
import { AlertIcon, ArrowRightIcon, UploadIcon } from "./icons";

type LandingProps = {
  onBrowse: () => void;
  onSample: () => void;
  onFile: (file: File) => void;
  fileError: string | null;
};

function NotesCard() {
  return (
    <div className="pointer-events-none absolute left-[max(1rem,calc(50%-640px))] top-1/2 z-0 hidden w-[220px] -translate-y-[52%] -rotate-[6deg] xl:block 2xl:left-[max(2rem,calc(50%-700px))] 2xl:w-[250px]">
      <div className="relative rounded-[4px] bg-[#fffdf8] p-6 text-left shadow-[0_30px_60px_-28px_rgba(55,38,18,0.45),0_2px_6px_rgba(55,38,18,0.08)] ring-1 ring-black/[0.06] 2xl:p-7">
        <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.2em] text-[#9a8e7d]">
          <span>Math 104</span>
          <span>Notes 03</span>
        </div>
        <div className="mt-3 h-px bg-[#e9e0d2]" />
        <p className="mt-5 font-display text-[27px] leading-[1.02] tracking-[-0.01em] text-ink 2xl:text-[31px]">
          On the quiet beauty of an integral
        </p>
        <div className="mt-4 space-y-1.5" aria-hidden="true">
          <div className="h-[3px] w-full rounded-full bg-[#e4dbce]" />
          <div className="h-[3px] w-[88%] rounded-full bg-[#e4dbce]" />
          <div className="h-[3px] w-[62%] rounded-full bg-[#e4dbce]" />
        </div>
        <div className="my-6 text-center font-display text-[24px] italic leading-none text-ink 2xl:text-[28px]">
          ∫<sub className="text-[11px] not-italic">0</sub>
          <sup className="text-[11px] not-italic">∞</sup> e<sup className="text-[12px]">−x²</sup> dx = √π ⁄ 2
        </div>
        <div className="border-l-2 border-accent/70 pl-3 font-display text-[15px] italic leading-[1.35] text-[#5f574c]">
          “Mathematics is the art of giving the same name to different things.”
        </div>
        <div className="mt-5 space-y-1.5" aria-hidden="true">
          <div className="h-[3px] w-full rounded-full bg-[#e4dbce]" />
          <div className="h-[3px] w-[82%] rounded-full bg-[#e4dbce]" />
          <div className="h-[3px] w-[94%] rounded-full bg-[#e4dbce]" />
          <div className="h-[3px] w-[48%] rounded-full bg-[#e4dbce]" />
        </div>
        <div className="mt-6 flex items-center gap-2 border-t border-[#eee6d9] pt-3 font-mono text-[8px] uppercase tracking-[0.18em] text-[#9a8e7d]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#6b9070]" />
          notes.tex
        </div>
      </div>
    </div>
  );
}

function SampleCard() {
  return (
    <div className="pointer-events-none absolute right-[max(1rem,calc(50%-640px))] top-1/2 z-0 hidden w-[224px] -translate-y-[52%] rotate-[5deg] xl:block 2xl:right-[max(2rem,calc(50%-700px))] 2xl:w-[254px]">
      <div className="relative rounded-[4px] bg-white p-2 shadow-[0_30px_60px_-28px_rgba(55,38,18,0.45),0_2px_6px_rgba(55,38,18,0.08)] ring-1 ring-black/[0.06]">
        <div className="overflow-hidden rounded-[2px] bg-white">
          <Image
            src="/sample-preview.png"
            alt=""
            width={850}
            height={1100}
            priority
            className="h-auto w-full"
          />
        </div>
        <div className="absolute -bottom-3 -right-2 flex rotate-[2deg] items-center gap-1.5 rounded-full border border-white bg-white px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-ink shadow-[0_10px_25px_-10px_rgba(43,30,15,0.45)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5f8a68]" />
          compiled.pdf
        </div>
      </div>
    </div>
  );
}

export function Landing({ onBrowse, onSample, onFile, fileError }: LandingProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  const handleDragEnter = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  return (
    <main className="landing-bg relative flex flex-1 flex-col overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-paper to-transparent"
        aria-hidden="true"
      />
      <NotesCard />
      <SampleCard />

      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 pb-9 pt-8 text-center sm:px-8 sm:pb-11 sm:pt-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-ink/[0.09] bg-white/65 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted shadow-[0_2px_10px_rgba(55,38,18,0.04)] backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          LaTeX viewer
        </div>

        <h1 className="mt-6 font-display text-[3.4rem] leading-[0.96] tracking-[-0.022em] text-ink sm:text-[4.6rem] lg:text-[5.25rem]">
          Your LaTeX,
          <br />
          <em className="text-accent">beautifully typeset.</em>
        </h1>

        <p className="mt-6 max-w-[34rem] text-[15px] leading-7 text-muted sm:text-base">
          Drop in a <code className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.82em] text-ink">.tex</code>{" "}
          file and see the finished document in seconds. Real TeX Live typesetting, a clean PDF
          preview, and nothing to install.
        </p>

        <button
          type="button"
          onClick={onBrowse}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-label="Upload a .tex file. Drop it here or press Enter to browse your files."
          className={`group relative mt-9 flex w-full max-w-[620px] flex-col items-center rounded-[28px] border-2 border-dashed px-5 py-8 backdrop-blur-sm transition duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20 sm:px-8 sm:py-9 ${
            isDragging
              ? "scale-[1.015] border-accent bg-[#fffaf6] shadow-[0_34px_70px_-34px_rgba(160,64,27,0.55)] ring-4 ring-accent/10"
              : "border-[#cbbfa9] bg-white/80 shadow-[0_30px_65px_-38px_rgba(60,40,20,0.4)] hover:-translate-y-0.5 hover:border-accent/70 hover:bg-white hover:shadow-[0_34px_70px_-36px_rgba(60,40,20,0.45)]"
          }`}
        >
          <div className="relative flex h-[68px] w-[68px] items-center justify-center">
            <div
              className={`absolute left-2 top-2 h-12 w-10 rounded-[9px] border border-[#d8ccb8] bg-[#fffaf3] transition duration-300 ${
                isDragging ? "-rotate-[14deg]" : "-rotate-[7deg] group-hover:-rotate-[11deg]"
              }`}
              aria-hidden="true"
            />
            <div
              className={`absolute right-1.5 top-1.5 h-12 w-10 rounded-[9px] border border-[#d8ccb8] bg-white transition duration-300 ${
                isDragging ? "rotate-[14deg]" : "rotate-[6deg] group-hover:rotate-[10deg]"
              }`}
              aria-hidden="true"
            />
            <div
              className={`relative flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_12px_24px_-10px_rgba(194,81,44,0.8)] transition duration-300 ${
                isDragging ? "-translate-y-1.5 scale-110" : "group-hover:-translate-y-1"
              }`}
            >
              <UploadIcon className="h-6 w-6" strokeWidth={2} />
            </div>
          </div>

          <p className="mt-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">
            {isDragging ? "Let it go — we've got it" : "Drop your .tex file here"}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            or{" "}
            <span className="font-medium text-accent underline decoration-accent/30 underline-offset-4 transition group-hover:decoration-accent">
              browse your files
            </span>
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] font-medium uppercase tracking-[0.15em] text-muted/80">
            <span>.tex only</span>
            <span className="h-1 w-1 rounded-full bg-muted/35" aria-hidden="true" />
            <span>up to 300 KB</span>
            <span className="h-1 w-1 rounded-full bg-muted/35" aria-hidden="true" />
            <span>PDF preview</span>
          </div>
        </button>

        {fileError && (
          <p
            role="alert"
            className="mt-4 flex max-w-[560px] items-start gap-2.5 rounded-2xl border border-[#ecc9bb] bg-[#fff8f4] px-4 py-3 text-left text-[13px] leading-5 text-[#954027]"
          >
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{fileError}</span>
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted">
          <span>No file handy?</span>
          <button
            type="button"
            onClick={onSample}
            className="group inline-flex items-center gap-1.5 rounded-full font-semibold text-ink underline decoration-ink/25 underline-offset-4 transition hover:text-accent hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            Try the sample resume
            <ArrowRightIcon className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
        </div>

        <div className="mt-9 grid w-full max-w-[620px] grid-cols-3 gap-3 border-t border-ink/[0.08] pt-5 text-left sm:gap-6">
          <div>
            <span className="font-mono text-[10px] font-medium text-accent">01</span>
            <p className="mt-1 text-[12px] font-semibold leading-5 text-ink sm:text-[13px]">
              Drop a .tex file
            </p>
            <p className="mt-0.5 hidden text-[11px] leading-4 text-muted sm:block">
              Or pick one from your computer
            </p>
          </div>
          <div>
            <span className="font-mono text-[10px] font-medium text-accent">02</span>
            <p className="mt-1 text-[12px] font-semibold leading-5 text-ink sm:text-[13px]">
              TeX Live typesets it
            </p>
            <p className="mt-0.5 hidden text-[11px] leading-4 text-muted sm:block">
              We pick pdfLaTeX or XeLaTeX for you
            </p>
          </div>
          <div>
            <span className="font-mono text-[10px] font-medium text-accent">03</span>
            <p className="mt-1 text-[12px] font-semibold leading-5 text-ink sm:text-[13px]">
              Read, zoom, download
            </p>
            <p className="mt-0.5 hidden text-[11px] leading-4 text-muted sm:block">
              Keep the source a click away
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
