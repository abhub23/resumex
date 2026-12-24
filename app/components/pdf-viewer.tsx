"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { computePageHighlights, type HighlightRect } from "@/lib/pdf-highlights";
import { loadPdfJs } from "@/lib/pdfjs";
import type { Technology } from "@/lib/techstack";
import { ExternalLinkIcon } from "./icons";

export const ZOOM_STEPS = [0.5, 0.65, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
export const DEFAULT_ZOOM_INDEX = ZOOM_STEPS.indexOf(1);

type PdfViewerProps = {
  data: ArrayBuffer;
  downloadUrl: string;
  downloadName: string;
  zoomIndex: number;
  onPageCount?: (count: number) => void;
  highlightTechnologies?: readonly Technology[];
};

type PdfPageProps = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  pageCount: number;
  width: number;
  aspect: number;
  technologies: readonly Technology[];
};

function PdfPage({ pdf, pageNumber, pageCount, width, aspect, technologies }: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);
  const techKey = technologies.map((technology) => technology.name).join("|");
  const highlightKey = `${pageNumber}:${width}:${techKey}`;
  const [highlightState, setHighlightState] = useState<{ key: string; rects: HighlightRect[] }>({
    key: "",
    rects: [],
  });
  const highlights = highlightState.key === highlightKey ? highlightState.rects : [];

  useEffect(() => {
    let cancelled = false;
    let task: RenderTask | undefined;

    (async () => {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const base = page.getViewport({ scale: 1 });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (width / base.width) * pixelRatio });

      // Render off-screen first, then copy across, so zooming doesn't flash blank pages.
      const offscreen = document.createElement("canvas");
      offscreen.width = Math.max(1, Math.floor(viewport.width));
      offscreen.height = Math.max(1, Math.floor(viewport.height));
      const offscreenContext = offscreen.getContext("2d", { alpha: false });
      if (!offscreenContext) return;

      offscreenContext.fillStyle = "#ffffff";
      offscreenContext.fillRect(0, 0, offscreen.width, offscreen.height);

      task = page.render({
        canvas: offscreen,
        canvasContext: offscreenContext,
        viewport,
        background: "#ffffff",
      });
      await task.promise;
      if (cancelled) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = offscreen.width;
      canvas.height = offscreen.height;
      const visibleContext = canvas.getContext("2d", { alpha: false });
      if (!visibleContext) return;
      visibleContext.drawImage(offscreen, 0, 0);
      setRendered(true);
    })().catch((error: unknown) => {
      if (cancelled) return;
      if (error instanceof Error && error.name === "RenderingCancelledException") return;
      console.error(`Could not render page ${pageNumber}`, error);
    });

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNumber, width]);

  useEffect(() => {
    if (technologies.length === 0) return;
    let cancelled = false;

    const compute = async () => {
      const pdfjs = await loadPdfJs();
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: width / base.width });
      const rects = await computePageHighlights(page, pdfjs, viewport, technologies);
      if (!cancelled) setHighlightState({ key: highlightKey, rects });
    };

    void compute().catch((error: unknown) => {
      if (!cancelled) {
        console.error(`Could not highlight technologies on page ${pageNumber}`, error);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber, width, technologies, highlightKey]);

  return (
    <figure className="flex flex-col items-center gap-2.5">
      <div
        className="pdf-page relative isolate w-full overflow-hidden rounded-[3px] bg-white"
        style={{ width, aspectRatio: String(aspect) }}
      >
        <canvas
          ref={canvasRef}
          data-rendered={rendered}
          className="page-canvas absolute inset-0 h-full w-full"
          aria-label={`Page ${pageNumber} of ${pageCount}`}
        />
        {highlights.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-1" aria-hidden="true">
            {highlights.map((rect, index) => (
              <span
                key={index}
                className="pdf-tech-highlight"
                style={{
                  transform: rect.transform,
                  width: rect.width,
                  height: rect.height,
                }}
              />
            ))}
          </div>
        )}
        {!rendered && (
          <div className="paper-shimmer absolute inset-0 z-2 bg-white" aria-hidden="true" />
        )}
      </div>
      <figcaption className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8b8172]">
        {pageNumber} / {pageCount}
      </figcaption>
    </figure>
  );
}

const NO_TECHNOLOGIES: readonly Technology[] = [];

export function PdfViewer({
  data,
  downloadUrl,
  downloadName,
  zoomIndex,
  onPageCount,
  highlightTechnologies = NO_TECHNOLOGIES,
}: PdfViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aspect, setAspect] = useState(8.5 / 11);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;

    (async () => {
      try {
        const pdfjs = await loadPdfJs();

        // Always hand PDF.js a fresh copy: the worker takes ownership of the buffer.
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
        const document = await loadingTask.promise;
        if (cancelled) return;

        const firstPage = await document.getPage(1);
        const viewport = firstPage.getViewport({ scale: 1 });
        if (cancelled) return;

        setAspect(viewport.width / viewport.height);
        setPdf(document);
        onPageCount?.(document.numPages);
      } catch (error) {
        if (cancelled) return;
        console.error("Could not load the generated PDF", error);
        setLoadError("The PDF was generated, but it couldn't be displayed in the preview.");
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [data, onPageCount]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const measure = () => setContainerWidth(element.clientWidth);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const zoom = ZOOM_STEPS[zoomIndex];
  const gutter = containerWidth < 640 ? 28 : 80;
  const fitWidth = Math.max(240, Math.min(containerWidth - gutter, 860));
  const pageWidth = Math.round(fitWidth * zoom);
  const pages = pdf ? Array.from({ length: pdf.numPages }, (_, index) => index + 1) : [];
  const isReady = pdf !== null && containerWidth > 0;

  return (
    <div className="relative h-full w-full">
      <div ref={scrollRef} className="preview-grid h-full w-full overflow-auto">
        {isReady && (
          <div className="mx-auto flex w-fit min-w-full flex-col items-center gap-7 px-3.5 pb-10 pt-6 sm:px-8 sm:pb-12 sm:pt-9">
            {pages.map((pageNumber) => (
              <PdfPage
                key={`${pageNumber}-${pageWidth}`}
                pdf={pdf}
                pageNumber={pageNumber}
                pageCount={pages.length}
                width={pageWidth}
                aspect={aspect}
                technologies={highlightTechnologies}
              />
            ))}
          </div>
        )}
      </div>

      {!pdf && !loadError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="alert-in flex items-center gap-3 rounded-full border border-white/70 bg-surface/95 px-4 py-2.5 text-xs font-medium text-ink shadow-[0_12px_35px_-15px_rgba(43,30,15,0.4)] backdrop-blur">
            <span className="spinner h-3.5 w-3.5" aria-hidden="true" />
            Rendering pages…
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center p-5">
          <div className="alert-in w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-center shadow-[0_24px_60px_-30px_rgba(43,30,15,0.45)]">
            <p className="font-display text-3xl leading-tight text-ink">Almost there.</p>
            <p className="mt-2 text-sm leading-6 text-muted">{loadError}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <a
                href={downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="press inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-paper hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <ExternalLinkIcon className="h-4 w-4" />
                Open PDF
              </a>
              <a
                href={downloadUrl}
                download={downloadName}
                className="press inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-black/4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Download instead
              </a>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
