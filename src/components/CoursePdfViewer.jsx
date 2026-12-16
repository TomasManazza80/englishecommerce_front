import React, { useEffect, useRef, useState, useCallback } from "react";

/**
 * Renderiza una página individual de un documento PDF con dimensiones exactas
 * (sin recorte ni aplastamiento por flexbox) y soporte HiDPI.
 */
function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  numPages,
  containerWidth,
  zoom,
  allowDownload,
  registerPageRef
}) {
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [isRendered, setIsRendered] = useState(false);

  const setRefs = useCallback(
    (node) => {
      wrapperRef.current = node;
      if (registerPageRef) {
        registerPageRef(pageNumber, node);
      }
    },
    [pageNumber, registerPageRef]
  );

  useEffect(() => {
    if (!pdfDoc || containerWidth <= 0) return;

    let cancelled = false;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const availableW = Math.max(260, containerWidth - 32);
        const fitScale = Math.min(2.2, Math.max(0.35, availableW / baseViewport.width));
        const cssScale = fitScale * (zoom / 100);
        const cssViewport = page.getViewport({ scale: cssScale });

        const cssW = Math.floor(cssViewport.width);
        const cssH = Math.floor(cssViewport.height);
        setDimensions({ width: cssW, height: cssH });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch (_) {}
        }

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;

        const task = page.render({
          canvasContext: ctx,
          viewport: renderViewport
        });
        renderTaskRef.current = task;

        await task.promise;
        if (!cancelled) {
          setIsRendered(true);
        }
      } catch (err) {
        if (err?.name !== "RenderingCancelledException" && !cancelled) {
          console.warn(`[CoursePdfViewer] Error rendering page ${pageNumber}:`, err);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (_) {}
      }
    };
  }, [pdfDoc, pageNumber, containerWidth, zoom]);

  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div
        ref={setRefs}
        data-page-number={pageNumber}
        style={
          dimensions.width > 0 && dimensions.height > 0
            ? { width: `${dimensions.width}px`, height: `${dimensions.height}px` }
            : { width: "100%", minHeight: "420px" }
        }
        className="relative shrink-0 bg-white rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] overflow-hidden border border-white/10"
      >
        <canvas
          ref={canvasRef}
          draggable={false}
          onContextMenu={(e) => {
            if (!allowDownload) e.preventDefault();
          }}
          className="block select-none"
        />

        {!isRendered && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/90 text-slate-500 text-xs font-medium">
            Cargando página {pageNumber}...
          </div>
        )}

        {!allowDownload && (
          <div
            aria-hidden="true"
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
            className="absolute inset-0 z-10 bg-transparent select-none"
          />
        )}
      </div>

      <span className="text-[11px] font-semibold text-on-surface-variant/80 select-none">
        Página {pageNumber} de {numPages}
      </span>
    </div>
  );
}

/**
 * Visor completo de PDFs para el módulo de cursos usando pdfjs-dist,
 * respetando la configuración de descarga del administrador.
 */
export default function CoursePdfViewer({
  url,
  fileName = "Documento.pdf",
  allowDownload = false,
  allowPrint = false,
  onPrint = null,
  isExpanded = false
}) {
  const scrollViewportRef = useRef(null);
  const pageRefsMap = useRef(new Map());

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [activePage, setActivePage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [containerWidth, setContainerWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fallbackIframe, setFallbackIframe] = useState(false);

  const registerPageRef = useCallback((pageNum, node) => {
    if (node) {
      pageRefsMap.current.set(pageNum, node);
    } else {
      pageRefsMap.current.delete(pageNum);
    }
  }, []);

  // Medir ancho disponible del visor (se actualiza en resize y pantalla completa)
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };

    updateWidth();

    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateWidth);
      observer.observe(el);
    }
    window.addEventListener("resize", updateWidth);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", updateWidth);
    };
  }, [isExpanded, fallbackIframe, loading]);

  // Cargar documento PDF con pdfjs-dist
  useEffect(() => {
    if (!url) return;

    let cancelled = false;
    let loadingTask = null;
    let loadedDoc = null;

    setLoading(true);
    setFallbackIframe(false);
    setPdfDoc(null);
    setNumPages(0);
    setActivePage(1);
    setZoom(100);
    pageRefsMap.current.clear();

    const loadPdf = async () => {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        const workerMod = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        if (pdfjsLib?.GlobalWorkerOptions && workerMod?.default) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
        }

        loadingTask = pdfjsLib.getDocument({
          url,
          withCredentials: false
        });

        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          loadedDoc.destroy().catch(() => {});
          return;
        }

        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages || 1);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.warn("[CoursePdfViewer] No se pudo cargar PDF vía PDF.js, usando visor fallback:", err);
        setFallbackIframe(true);
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
      if (loadedDoc) {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [url]);

  const handleScroll = () => {
    const viewport = scrollViewportRef.current;
    if (!viewport || numPages <= 1) return;

    const viewportTop = viewport.getBoundingClientRect().top;
    let closestPage = 1;
    let minDist = Infinity;

    pageRefsMap.current.forEach((node, pageNum) => {
      const rect = node.getBoundingClientRect();
      const dist = Math.abs(rect.top - viewportTop - 24);
      if (dist < minDist) {
        minDist = dist;
        closestPage = pageNum;
      }
    });

    setActivePage(closestPage);
  };

  const scrollToPage = (targetPage) => {
    const clamped = Math.max(1, Math.min(numPages || 1, targetPage));
    const node = pageRefsMap.current.get(clamped);
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      setActivePage(clamped);
    }
  };

  if (fallbackIframe) {
    const iframeSrc = allowDownload
      ? url
      : `${url}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`;

    return (
      <div className="relative w-full h-full rounded-2xl overflow-hidden border border-white/10 bg-white">
        <iframe src={iframeSrc} className="w-full h-full border-0" title={fileName} />
        {!allowDownload && (
          <div
            onContextMenu={(e) => e.preventDefault()}
            className="absolute top-0 left-0 right-4 h-11 z-20 bg-transparent"
          />
        )}
      </div>
    );
  }

  return (
    <div
      aria-label={fileName}
      data-allow-download={String(Boolean(allowDownload))}
      data-allow-print={String(Boolean(allowPrint))}
      onContextMenu={(e) => {
        if (!allowDownload) e.preventDefault();
      }}
      className="w-full h-full flex flex-col min-h-0 rounded-2xl overflow-hidden border border-white/10 bg-[#120d20]"
    >
      {/* Barra superior del visor PDF */}
      <div className="shrink-0 px-4 py-2.5 bg-surface-container-low/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 text-on-surface-variant">
          <span className="font-semibold text-white">
            {numPages > 0 ? `${numPages} ${numPages === 1 ? "página" : "páginas"}` : "Cargando PDF..."}
          </span>

          {numPages > 1 && (
            <div className="flex items-center gap-1 bg-surface-container-high rounded-full px-2 py-0.5 border border-white/10">
              <button
                type="button"
                onClick={() => scrollToPage(activePage - 1)}
                disabled={activePage <= 1}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-35 transition-colors text-white"
                title="Página anterior"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>
              <span className="px-1.5 text-[11px] font-semibold text-white">
                {activePage} / {numPages}
              </span>
              <button
                type="button"
                onClick={() => scrollToPage(activePage + 1)}
                disabled={activePage >= numPages}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-35 transition-colors text-white"
                title="Página siguiente"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          )}
        </div>

        {/* Controles de zoom */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            disabled={zoom <= 50}
            className="w-7 h-7 rounded-lg bg-surface-container-high hover:bg-white/15 disabled:opacity-40 text-white font-bold flex items-center justify-center border border-white/10 transition-colors"
            title="Alejar"
          >
            -
          </button>
          <span className="min-w-[46px] text-center font-bold text-white text-[11px]">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(250, z + 25))}
            disabled={zoom >= 250}
            className="w-7 h-7 rounded-lg bg-surface-container-high hover:bg-white/15 disabled:opacity-40 text-white font-bold flex items-center justify-center border border-white/10 transition-colors"
            title="Acercar"
          >
            +
          </button>
          {zoom !== 100 && (
            <button
              type="button"
              onClick={() => setZoom(100)}
              className="ml-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors"
              title="Ajustar al ancho"
            >
              Ajustar
            </button>
          )}
          {allowPrint && typeof onPrint === "function" && (
            <button
              type="button"
              onClick={(e) => onPrint(e)}
              className="ml-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[11px] font-semibold text-sky-200 inline-flex items-center gap-1 transition-colors"
              title="Imprimir PDF"
            >
              <span className="material-symbols-outlined text-[14px]">print</span>
              <span>Imprimir</span>
            </button>
          )}
        </div>
      </div>

      {/* Área scrollable con páginas completas */}
      <div
        ref={scrollViewportRef}
        onScroll={handleScroll}
        data-lenis-prevent
        className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 bg-[#0d0917]"
      >
        {loading ? (
          <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center gap-3 text-on-surface-variant">
            <span className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <span className="text-xs font-medium">Renderizando páginas del PDF...</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-6 min-w-full w-fit mx-auto pb-4">
            {Array.from({ length: numPages }, (_, idx) => (
              <PdfPageCanvas
                key={`${url}-page-${idx + 1}`}
                pdfDoc={pdfDoc}
                pageNumber={idx + 1}
                numPages={numPages}
                containerWidth={containerWidth}
                zoom={zoom}
                allowDownload={allowDownload}
                registerPageRef={registerPageRef}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
