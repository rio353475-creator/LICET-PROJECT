import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Download, Loader2, X, ZoomIn, ZoomOut } from "lucide-react";
import { fetchAuthorizedPdfBytes } from "../lib/api";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type PdfViewerModalProps = {
  paperId: number;
  title: string;
  subtitle?: string;
  downloading?: boolean;
  onDownload: () => void;
  onClose: () => void;
};

export function PdfViewerModal({
  paperId,
  title,
  subtitle,
  downloading = false,
  onDownload,
  onClose,
}: PdfViewerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    setLoading(true);
    setError("");
    setPdfDoc(null);
    setNumPages(0);

    (async () => {
      try {
        const bytes = await fetchAuthorizedPdfBytes(paperId);
        if (cancelled) return;
        const loadingTask = pdfjsLib.getDocument({ data: bytes });
        activeTask = loadingTask;
        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not render PDF.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.cleanup();
      } else if (activeTask) {
        void activeTask.destroy();
      }
    };
  }, [paperId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!pdfDoc || !container) return;

    let cancelled = false;
    setRendering(true);

    (async () => {
      try {
        container.innerHTML = "";
        const availableWidth = Math.max(280, (container.clientWidth || 720) - 24);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        for (let pageNo = 1; pageNo <= pdfDoc.numPages; pageNo++) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNo);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = Math.min(1.65, availableWidth / baseViewport.width);
          const displayScale = Math.max(0.55, fitScale * zoom);
          const viewport = page.getViewport({ scale: displayScale });

          const pageWrap = document.createElement("div");
          pageWrap.className = "flex flex-col items-center gap-1.5 w-full";

          const label = document.createElement("div");
          label.className = "text-[11px] font-mono-tabular text-white/60";
          label.textContent = `Page ${pageNo} of ${pdfDoc.numPages}`;

          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = "rounded-lg shadow-xl bg-white max-w-full h-auto";

          const ctx = canvas.getContext("2d");
          if (!ctx) continue;

          const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
          await page.render({
            canvasContext: ctx,
            canvas,
            viewport,
            transform,
          }).promise;

          if (cancelled) return;
          pageWrap.appendChild(label);
          pageWrap.appendChild(canvas);
          container.appendChild(pageWrap);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not render PDF pages.");
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, zoom]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Viewing PDF ${title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[90dvh] app-surface gold rounded-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 sm:px-5 py-3 border-b app-divider flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold truncate">{title}</h3>
            <p className="text-[11px] app-muted truncate">
              {subtitle ? `${subtitle} · ` : ""}
              {numPages > 0 ? `${numPages} ${numPages === 1 ? "page" : "pages"}` : "Loading document..."}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center rounded-lg border app-divider app-subtle">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={loading || zoom <= 0.7}
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                className="p-2 hover:text-[var(--gold)] disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-mono-tabular">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={loading || zoom >= 1.9}
                onClick={() => setZoom((z) => Math.min(1.9, Number((z + 0.15).toFixed(2))))}
                className="p-2 hover:text-[var(--gold)] disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={onDownload}
              className="app-btn-primary px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF"
              className="w-9 h-9 grid place-items-center rounded-lg app-btn-secondary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#0e0b1a] p-3 sm:p-5">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-2.5 text-sm text-white/80">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--gold)]" />
              Rendering question paper PDF...
            </div>
          ) : error ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-4">
              <p className="text-sm text-[var(--danger)] font-medium">{error}</p>
              <button
                type="button"
                onClick={onDownload}
                className="app-btn-primary px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF instead
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {rendering && (
                <div className="flex items-center justify-center gap-2 text-xs text-white/75">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--gold)]" />
                  Rendering pages...
                </div>
              )}
              <div ref={containerRef} className="flex flex-col items-center gap-5" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
