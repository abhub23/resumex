"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { findTechnologyMatches, type Technology } from "@/lib/techstack";
import { ExternalLinkIcon, FitIcon, MinusIcon, PlusIcon } from "./icons";

const ZOOM_STEPS = [0.5, 0.65, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
const DEFAULT_ZOOM_INDEX = ZOOM_STEPS.indexOf(1);

type PdfViewerProps = {
  data: ArrayBuffer;
  downloadUrl: string;
  downloadName: string;
  onPageCount: (count: number) => void;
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
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(false);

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
      page.cleanup();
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
    const container = textLayerRef.current;
    if (!container) return;

    let cancelled = false;
    let textLayer: {
      cancel: () => void;
      render: () => Promise<unknown>;
      textDivs: HTMLElement[];
    } | null = null;
    container.replaceChildren();
    if (technologies.length === 0) return;

    const renderHighlights = async () => {
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: width / base.width });
      const [textContent, pdfjs] = await Promise.all([
        page.getTextContent(),
        import("pdfjs-dist"),
      ]);
      if (cancelled) return;

      textLayer = new pdfjs.TextLayer({
        textContentSource: textContent,
        container,
        viewport,
      });
      await textLayer.render();
      if (cancelled || !textLayer) return;

      textLayer.textDivs.forEach((textDiv) => {
        const textNode = textDiv.firstChild;
        const text = textDiv.textContent ?? "";
        if (!text || !textNode || textNode.nodeType !== Node.TEXT_NODE) return;

        const matches = findTechnologyMatches(text, technologies);
        if (matches.length === 0) return;

        const highlightedText = document.createDocumentFragment();
        let lastIndex = 0;
        for (const match of matches) {
          highlightedText.append(document.createTextNode(text.slice(lastIndex, match.start)));
          const mark = document.createElement("mark");
          mark.className = "pdf-tech-highlight";
          mark.textContent = text.slice(match.start, match.end);
          highlightedText.append(mark);
          lastIndex = match.end;
        }
        highlightedText.append(document.createTextNode(text.slice(lastIndex)));
        textDiv.replaceChildren(highlightedText);
      });
    };

    void renderHighlights().catch((error: unknown) => {
      if (!cancelled) {
        console.error(`Could not highlight technologies on page ${pageNumber}`, error);
      }
    });

    return () => {
      cancelled = true;
      textLayer?.cancel();
      container.replaceChildren();
    };
  }, [pdf, pageNumber, width, technologies]);

  return (
    <figure className="flex flex-col items-center gap-2.5">
      <div
        className="pdf-page relative w-full overflow-hidden rounded-[3px] bg-white"
        style={{ width, aspectRatio: String(aspect) }}
      >
        <canvas
          ref={canvasRef}
          data-rendered={rendered}
          className="page-canvas absolute inset-0 h-full w-full"
          aria-label={`Page ${pageNumber} of ${pageCount}`}
        />
        <div
          ref={textLayerRef}
          aria-hidden="true"
          className="pdf-text-layer pointer-events-none absolute inset-0 z-2"
        />
        {!rendered && <div className="paper-shimmer absolute inset-0 bg-white" aria-hidden="true" />}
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
  onPageCount,
  highlightTechnologies = NO_TECHNOLOGIES,
}: PdfViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aspect, setAspect] = useState(8.5 / 11);
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        // Always hand PDF.js a fresh copy: the worker takes ownership of the buffer.
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
        const document = await loadingTask.promise;
        if (cancelled) return;

        const firstPage = await document.getPage(1);
        const viewport = firstPage.getViewport({ scale: 1 });
        if (cancelled) return;

        setAspect(viewport.width / viewport.height);
        setPdf(document);
        onPageCount(document.numPages);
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
          <div className="mx-auto flex w-fit min-w-full flex-col items-center gap-7 px-3.5 pb-28 pt-6 sm:px-8 sm:pt-9">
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

      {isReady && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3 sm:bottom-6">
          <div className="toolbar-in pointer-events-auto flex items-center gap-0.5 rounded-full border border-white/80 bg-surface/95 p-1.5 shadow-[0_18px_45px_-16px_rgba(43,30,15,0.5)] backdrop-blur">
            <button
              type="button"
              onClick={() => setZoomIndex((index) => Math.max(0, index - 1))}
              disabled={zoomIndex === 0}
              aria-label="Zoom out"
              title="Zoom out"
              className="press-sm flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <MinusIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomIndex(DEFAULT_ZOOM_INDEX)}
              title="Reset to fit width"
              aria-label={`Zoom ${Math.round(zoom * 100)} percent. Reset to fit width`}
              className="press-sm min-w-14 rounded-full px-2 py-1.5 text-center font-mono text-xs font-medium tabular-nums text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoomIndex((index) => Math.min(ZOOM_STEPS.length - 1, index + 1))}
              disabled={zoomIndex === ZOOM_STEPS.length - 1}
              aria-label="Zoom in"
              title="Zoom in"
              className="press-sm flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
            <span className="mx-1.5 h-5 w-px bg-line" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setZoomIndex(DEFAULT_ZOOM_INDEX)}
              title="Fit page to width"
              className="press-sm flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink hover:bg-black/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            >
              <FitIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Fit width</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
