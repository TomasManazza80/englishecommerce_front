import React, { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function PdfCanvasPage({ pdfDoc, pageNumber, totalPages, scale, allowDownload }) {
  const canvasRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let renderTask = null;

    const renderPage = async () => {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const cssWidth = Math.max(1, Math.floor(viewport.width));
        const cssHeight = Math.max(1, Math.floor(viewport.height));
        setDimensions({ width: cssWidth, height: cssHeight });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        context.setTransform(1, 0, 0, 1, 0, 0);
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
          background: "#ffffff"
        });
        await renderTask.promise;
        if (!cancelled) setRendering(false);
      } catch (err) {
        if (err?.name !== "RenderingCancelledException") {
          console.warn(`Error renderizando página ${pageNumber}:`, err);
          if (!cancelled) setRendering(false);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch (_) {}
    };
  }, [pdfDoc, pageNumber, scale]);

  const blockProtectedAction = (e) => {
    if (!allowDownload) e.preventDefault();
  };

  return (
    <div
      onContextMenu={blockProtectedAction}
      onDragStart={blockProtectedAction}
      className="shrink-0 mx-auto flex flex-col items-center gap-2 select-none"
    >
      <div
        style={
          dimensions.width > 0 && dimensions.height > 0
            ? { width: `${dimensions.width}px`, height: `${dimensions.height}px` }
            : { minWidth: "320px", minHeight: "420px" }
        }
        className="relative shrink-0 bg-white rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] ring-1 ring-white/15 overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          onContextMenu={blockProtectedAction}
          className="block pointer-events-none select-none"
        />
        {rendering && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
      <span className="text-[11px] font-medium text-white/45 select-none">
        Página {pageNumber} de {totalPages}
      </span>
    </div>
  );
}

export default function ProtectedPdfViewer({
  src,
  fallbackUrl = "",
  title = "Documento PDF",
  authToken = null,
  allowDownload = false,
  allowPrint = false
}) {
  const scrollContainerRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [basePageWidth, setBasePageWidth] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [fitMode, setFitMode] = useState("width");
  const [customScale, setCustomScale] = useState(1.1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = el.clientWidth || 0;
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const computeFitWidthScale = useCallback(() => {
    if (!basePageWidth || !containerWidth) return 1.1;
    const horizontalPadding = containerWidth < 640 ? 32 : 56;
    const available = Math.max(240, containerWidth - horizontalPadding);
    const ratio = available / basePageWidth;
    return Number(Math.min(2.0, Math.max(0.5, ratio)).toFixed(2));
  }, [basePageWidth, containerWidth]);

  const effectiveScale = fitMode === "width" ? computeFitWidthScale() : customScale;

  useEffect(() => {
    if (!src && !fallbackUrl) {
      setError("URL del documento no disponible.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    let loadedDoc = null;
    const controller = new AbortController();

    const loadPdf = async () => {
      setLoading(true);
      setError("");
      setPdfDoc(null);
      setNumPages(0);
      setBasePageWidth(0);
      setFitMode("width");

      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
        scrollContainerRef.current.scrollLeft = 0;
      }

      const cleanTarget = (u) => String(u || "").split("#")[0];
      const candidates = [cleanTarget(src), cleanTarget(fallbackUrl)].filter(Boolean);

      let buffer = null;
      let lastError = "No se pudo cargar el documento PDF.";

      for (const target of candidates) {
        try {
          const res = await fetch(target, {
            signal: controller.signal,
            headers:
              authToken && target.includes("/api/auth/imagekit/")
                ? { Authorization: `Bearer ${authToken}` }
                : undefined
          });
          if (res.status === 403) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.error || "Visualización deshabilitada por el administrador.");
          }
          if (!res.ok) {
            lastError = `Error HTTP ${res.status} al cargar el PDF.`;
            continue;
          }
          buffer = await res.arrayBuffer();
          break;
        } catch (err) {
          if (err?.name === "AbortError") return;
          lastError = err?.message || lastError;
          if (lastError.includes("deshabilitada")) break;
        }
      }

      if (cancelled) return;
      if (!buffer) {
        setError(lastError);
        setLoading(false);
        return;
      }

      try {
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          loadedDoc.destroy?.();
          return;
        }
        const firstPage = await loadedDoc.getPage(1);
        if (cancelled) {
          loadedDoc.destroy?.();
          return;
        }
        const baseViewport = firstPage.getViewport({ scale: 1 });
        setBasePageWidth(baseViewport.width || 612);
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages || 0);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          console.error("Error procesando PDF protegido:", err);
          setError("No se pudo renderizar el documento PDF.");
          setLoading(false);
        }
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      controller.abort();
      if (loadedDoc) {
        loadedDoc.destroy?.();
      }
    };
  }, [src, fallbackUrl, authToken]);

  const handleZoomOut = () => {
    setFitMode("custom");
    setCustomScale(Math.max(0.5, Number((effectiveScale - 0.15).toFixed(2))));
  };

  const handleZoomIn = () => {
    setFitMode("custom");
    setCustomScale(Math.min(2.5, Number((effectiveScale + 0.15).toFixed(2))));
  };

  const handleFitWidth = () => {
    setFitMode("width");
  };

  const blockProtectedEvent = (e) => {
    if (!allowDownload) e.preventDefault();
  };

  return (
    <div
      aria-label={title}
      data-allow-download={allowDownload ? "true" : "false"}
      onContextMenu={blockProtectedEvent}
      onDragStart={blockProtectedEvent}
      onCopy={blockProtectedEvent}
      className={`relative w-full h-full rounded-2xl overflow-hidden border border-white/10 bg-[#141122] flex flex-col select-none ${
        allowPrint ? "" : "print:hidden"
      }`}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#1c1730] border-b border-white/10 text-xs text-white/80 shrink-0 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold truncate">
            {numPages > 0 ? `${numPages} ${numPages === 1 ? "página" : "páginas"}` : "Visor PDF"}
          </span>
          {!allowDownload && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold text-amber-300/90">
              <span className="material-symbols-outlined text-[12px]">lock</span>
              <span>Descarga bloqueada</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center transition-colors"
            title="Alejar"
          >
            −
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            className={`min-w-[52px] h-7 px-2 rounded-lg font-bold text-[11px] transition-colors ${
              fitMode === "width"
                ? "bg-primary/30 text-white border border-primary/40"
                : "bg-white/5 hover:bg-white/15 text-white"
            }`}
            title="Ajustar al ancho"
          >
            {Math.round(effectiveScale * 100)}%
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center transition-colors"
            title="Acercar"
          >
            +
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            className="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/90 text-[11px] font-semibold transition-colors"
            title="Ajustar página al ancho del visor"
          >
            Ajustar
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        data-lenis-prevent
        className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex flex-col gap-6"
      >
        {loading ? (
          <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center gap-3 text-white/70 text-xs">
            <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span>Cargando documento...</span>
          </div>
        ) : error ? (
          <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center gap-2 text-center px-6">
            <span className="material-symbols-outlined text-[36px] text-amber-400">error</span>
            <p className="text-sm font-bold text-white">{error}</p>
          </div>
        ) : (
          Array.from({ length: numPages }, (_, idx) => (
            <PdfCanvasPage
              key={`${idx + 1}`}
              pdfDoc={pdfDoc}
              pageNumber={idx + 1}
              totalPages={numPages}
              scale={effectiveScale}
              allowDownload={allowDownload}
            />
          ))
        )}
      </div>
    </div>
  );
}
