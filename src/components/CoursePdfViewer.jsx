import React, { useEffect, useRef, useState, useCallback } from "react";
import { stripAttachmentParams } from "../utils/mapPrintPolicy";
import { SlideAudioOverlay, SlideVideoOverlay, SlideMediaStrip } from "./SlideMediaPlayers";

const safeDestroyResource = (resource) => {
  if (!resource) return;
  try {
    if (typeof resource.destroy === "function") {
      Promise.resolve(resource.destroy()).catch(() => {});
      return;
    }
    if (typeof resource.cleanup === "function") {
      Promise.resolve(resource.cleanup()).catch(() => {});
    }
    if (typeof resource.loadingTask?.destroy === "function") {
      Promise.resolve(resource.loadingTask.destroy()).catch(() => {});
    }
  } catch (_) {}
};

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
  registerPageRef,
  pageMedia = [],
  onExpandVideo = null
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
        const availableW = Math.max(280, containerWidth - 16);
        const fitScale = Math.min(3.0, Math.max(0.35, availableW / baseViewport.width));
        const cssScale = fitScale * (zoom / 100);
        const cssViewport = page.getViewport({ scale: cssScale });

        const cssW = Math.floor(cssViewport.width);
        const cssH = Math.floor(cssViewport.height);
        setDimensions({ width: cssW, height: cssH });

        const canvas = canvasRef.current;
        if (!canvas) return;

        // Renderizado HiDPI de ultra alta definición: mínimo 2.5x de oversampling en pantallas 1x
        // y hasta 3.5x en Retina, acotado por dimensión máxima y presupuesto seguro de píxeles.
        const deviceDpr = Math.max(1, window.devicePixelRatio || 1);
        const targetOversample = Math.min(3.5, Math.max(2.5, deviceDpr * 1.75));
        const maxCanvasDim = 6144;
        const maxCanvasPixels = 16777216;
        const maxScaleByW = maxCanvasDim / Math.max(1, baseViewport.width);
        const maxScaleByH = maxCanvasDim / Math.max(1, baseViewport.height);
        const maxScaleByArea = Math.sqrt(
          maxCanvasPixels / Math.max(1, baseViewport.width * baseViewport.height)
        );
        const renderScale = Math.max(
          cssScale,
          Math.min(cssScale * targetOversample, maxScaleByW, maxScaleByH, maxScaleByArea)
        );
        const renderViewport = page.getViewport({ scale: renderScale });

        if (renderTaskRef.current && typeof renderTaskRef.current.cancel === "function") {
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
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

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
      if (renderTaskRef.current && typeof renderTaskRef.current.cancel === "function") {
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

        {isRendered &&
          pageMedia.map((mediaItem, mIdx) => {
            const hasCoords =
              Number.isFinite(mediaItem?.leftPct) &&
              Number.isFinite(mediaItem?.topPct) &&
              Number(mediaItem?.widthPct) > 0 &&
              Number(mediaItem?.heightPct) > 0;
            if (!hasCoords) return null;

            return (
              <div
                key={mediaItem.id || `${pageNumber}-media-${mIdx}`}
                style={{
                  left: `${mediaItem.leftPct}%`,
                  top: `${mediaItem.topPct}%`,
                  width: `${mediaItem.widthPct}%`,
                  height: `${mediaItem.heightPct}%`
                }}
                className="absolute z-20"
              >
                {mediaItem.type === "video" ? (
                  <SlideVideoOverlay
                    item={mediaItem}
                    allowDownload={allowDownload}
                    onExpand={onExpandVideo}
                  />
                ) : (
                  <SlideAudioOverlay item={mediaItem} allowDownload={allowDownload} />
                )}
              </div>
            );
          })}
      </div>

      {pageMedia.length > 0 && (
        <div
          style={dimensions.width > 0 ? { width: `${dimensions.width}px`, maxWidth: "100%" } : { width: "100%" }}
          className="mt-1"
        >
          <SlideMediaStrip
            items={pageMedia}
            allowDownload={allowDownload}
            heading={`Audios y videos — Diapositiva ${pageNumber}`}
          />
        </div>
      )}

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
  onDownload = null,
  apiUrl = "",
  courseId = null,
  isExpanded = false,
  slideMedia = []
}) {
  const scrollViewportRef = useRef(null);
  const pageRefsMap = useRef(new Map());

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [activePage, setActivePage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [containerWidth, setContainerWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [previewError, setPreviewError] = useState(false);
  const [expandedVideoItem, setExpandedVideoItem] = useState(null);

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
  }, [isExpanded, previewError, loading]);

  // Cargar documento PDF con pdfjs-dist (sin descargas automáticas ni iframes con raw URL)
  useEffect(() => {
    if (!url) return;

    let cancelled = false;
    let loadingTask = null;
    let loadedDoc = null;

    setLoading(true);
    setPreviewError(false);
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

        const cleanUrl = stripAttachmentParams(url);
        const isInlineSource = cleanUrl.startsWith("data:") || cleanUrl.startsWith("blob:");
        const proxyUrl =
          !isInlineSource && apiUrl
            ? `${String(apiUrl).replace(/\/$/, "")}/api/auth/imagekit/print-proxy?url=${encodeURIComponent(
                cleanUrl
              )}&mode=view${courseId ? `&courseId=${encodeURIComponent(courseId)}` : ""}`
            : null;

        try {
          loadingTask = pdfjsLib.getDocument({
            url: cleanUrl,
            withCredentials: false
          });
          loadedDoc = await loadingTask.promise;
        } catch (directErr) {
          if (cancelled) return;
          safeDestroyResource(loadingTask);
          loadingTask = null;
          if (!proxyUrl) throw directErr;

          loadingTask = pdfjsLib.getDocument({
            url: proxyUrl,
            withCredentials: false
          });
          loadedDoc = await loadingTask.promise;
        }

        if (cancelled) {
          safeDestroyResource(loadedDoc);
          safeDestroyResource(loadingTask);
          return;
        }

        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages || 1);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.warn("[CoursePdfViewer] No se pudo cargar PDF vía PDF.js:", err);
        setPreviewError(true);
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      safeDestroyResource(loadedDoc);
      safeDestroyResource(loadingTask);
    };
  }, [url, apiUrl, courseId]);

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

  if (previewError) {
    return (
      <div
        aria-label={fileName}
        data-allow-download={String(Boolean(allowDownload))}
        data-allow-print={String(Boolean(allowPrint))}
        onContextMenu={(e) => {
          if (!allowDownload) e.preventDefault();
        }}
        className="w-full h-full flex flex-col items-center justify-center gap-4 text-center p-6 rounded-2xl border border-white/10 bg-[#120d20] text-on-surface-variant"
      >
        <span className="material-symbols-outlined text-[42px] text-primary">picture_as_pdf</span>
        <div className="space-y-1 max-w-md">
          <h3 className="text-sm sm:text-base font-bold text-white">
            No se pudo mostrar la vista previa web de este PDF
          </h3>
          <p className="text-xs text-on-surface-variant">
            {allowDownload
              ? "Para evitar descargas automáticas, el archivo no se descarga solo. Si lo deseas, puedes descargarlo manualmente."
              : "La vista previa directa falló y el administrador mantiene deshabilitada la descarga de este archivo."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {allowDownload && typeof onDownload === "function" && (
            <button
              type="button"
              onClick={(e) => onDownload(e)}
              className="px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              <span>Descargar PDF</span>
            </button>
          )}
          {allowPrint && typeof onPrint === "function" && (
            <button
              type="button"
              onClick={(e) => onPrint(e)}
              className="px-5 py-2.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>Imprimir</span>
            </button>
          )}
        </div>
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
            onClick={() => setZoom((z) => Math.min(300, z + 25))}
            disabled={zoom >= 300}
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
        className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-2 sm:p-3.5 bg-[#0d0917]"
      >
        {loading ? (
          <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center gap-3 text-on-surface-variant">
            <span className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <span className="text-xs font-medium">Renderizando páginas del PDF...</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-6 min-w-full w-fit mx-auto pb-4">
            {Array.from({ length: numPages }, (_, idx) => {
              const pageNumber = idx + 1;
              const pageMedia = Array.isArray(slideMedia)
                ? slideMedia.filter((m) => Number(m?.pageNumber) === pageNumber)
                : [];
              return (
                <PdfPageCanvas
                  key={`${url}-page-${pageNumber}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNumber}
                  numPages={numPages}
                  containerWidth={containerWidth}
                  zoom={zoom}
                  allowDownload={allowDownload}
                  registerPageRef={registerPageRef}
                  pageMedia={pageMedia}
                  onExpandVideo={setExpandedVideoItem}
                />
              );
            })}
          </div>
        )}
      </div>

      {expandedVideoItem && (
        <div
          onClick={() => setExpandedVideoItem(null)}
          className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-[#120d20] border border-white/15 rounded-2xl p-4 flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-white truncate">
                {expandedVideoItem.title || "Video de la diapositiva"}
              </span>
              <button
                type="button"
                onClick={() => setExpandedVideoItem(null)}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
              >
                Cerrar
              </button>
            </div>
            <video
              src={stripAttachmentParams(expandedVideoItem.url)}
              controls
              autoPlay
              playsInline
              controlsList={allowDownload ? undefined : "nodownload noremoteplayback"}
              disablePictureInPicture={!allowDownload}
              onContextMenu={(e) => {
                if (!allowDownload) e.preventDefault();
              }}
              className="w-full max-h-[75vh] rounded-xl bg-black object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
