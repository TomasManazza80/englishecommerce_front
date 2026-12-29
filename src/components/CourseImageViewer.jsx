import React, { useState } from "react";
import { stripAttachmentParams } from "../utils/mapPrintPolicy";

/**
 * Visor de alta resolución para imágenes y mapas del curso (PNG, JPG, WEBP, SVG).
 * Permite ajustar al ancho completo con scroll vertical o hacer zoom hasta 300%,
 * manteniendo la nitidez original sin encoger textos pequeños.
 */
export default function CourseImageViewer({
  url,
  fileName = "Imagen del curso",
  allowDownload = false,
  allowPrint = false,
  onPrint = null,
  onDownload = null
}) {
  const [zoom, setZoom] = useState(100);
  const [fitMode, setFitMode] = useState("width"); // 'width' | 'contain'
  const [hasError, setHasError] = useState(false);

  const cleanUrl = stripAttachmentParams(url || "");

  if (hasError || !cleanUrl) {
    return (
      <div
        aria-label={fileName}
        className="w-full h-full flex flex-col items-center justify-center gap-4 text-center p-6 rounded-2xl border border-white/10 bg-[#120d20] text-on-surface-variant"
      >
        <span className="material-symbols-outlined text-[42px] text-primary">broken_image</span>
        <p className="text-sm font-bold text-white">No se pudo cargar la imagen</p>
        {allowDownload && typeof onDownload === "function" && (
          <button
            type="button"
            onClick={(e) => onDownload(e)}
            className="px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Descargar Imagen</span>
          </button>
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
      {/* Barra de controles */}
      <div className="shrink-0 px-4 py-2.5 bg-surface-container-low/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-on-surface-variant">
          <span className="material-symbols-outlined text-[16px] text-primary">image</span>
          <span className="font-semibold text-white truncate max-w-[220px] sm:max-w-sm">
            {fileName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setFitMode((m) => (m === "width" ? "contain" : "width"))}
            className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white transition-colors"
            title={fitMode === "width" ? "Ver imagen completa" : "Ajustar al ancho para leer textos"}
          >
            {fitMode === "width" ? "Ver completa" : "Ajustar al ancho"}
          </button>

          <button
            type="button"
            onClick={() => {
              setFitMode("width");
              setZoom((z) => Math.max(50, z - 25));
            }}
            disabled={zoom <= 50}
            className="w-7 h-7 rounded-lg bg-surface-container-high hover:bg-white/15 disabled:opacity-40 text-white font-bold flex items-center justify-center border border-white/10 transition-colors"
            title="Alejar"
          >
            -
          </button>
          <span className="min-w-[46px] text-center font-bold text-white text-[11px]">{zoom}%</span>
          <button
            type="button"
            onClick={() => {
              setFitMode("width");
              setZoom((z) => Math.min(300, z + 25));
            }}
            disabled={zoom >= 300}
            className="w-7 h-7 rounded-lg bg-surface-container-high hover:bg-white/15 disabled:opacity-40 text-white font-bold flex items-center justify-center border border-white/10 transition-colors"
            title="Acercar"
          >
            +
          </button>

          {zoom !== 100 && (
            <button
              type="button"
              onClick={() => {
                setZoom(100);
                setFitMode("width");
              }}
              className="ml-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors"
            >
              100%
            </button>
          )}

          {allowPrint && typeof onPrint === "function" && (
            <button
              type="button"
              onClick={(e) => onPrint(e)}
              className="ml-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[11px] font-semibold text-sky-200 inline-flex items-center gap-1 transition-colors"
              title="Imprimir imagen"
            >
              <span className="material-symbols-outlined text-[14px]">print</span>
              <span>Imprimir</span>
            </button>
          )}
        </div>
      </div>

      {/* Área scrollable */}
      <div
        data-lenis-prevent
        className="flex-1 min-h-0 overflow-auto p-2 sm:p-4 bg-[#0d0917] flex justify-center items-start"
      >
        <div
          className={`relative ${
            fitMode === "contain" && zoom === 100
              ? "w-full h-full flex items-center justify-center"
              : "shrink-0 flex justify-center"
          }`}
          style={
            fitMode === "contain" && zoom === 100
              ? undefined
              : { width: `${zoom}%`, minWidth: zoom > 100 ? `${zoom}%` : "100%" }
          }
        >
          <img
            src={cleanUrl}
            alt={fileName}
            decoding="sync"
            loading="eager"
            draggable={allowDownload}
            onError={() => setHasError(true)}
            onContextMenu={(e) => {
              if (!allowDownload) e.preventDefault();
            }}
            className={`rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] select-none ${
              fitMode === "contain" && zoom === 100
                ? "max-w-full max-h-full object-contain"
                : "w-full h-auto object-contain"
            }`}
          />

          {!allowDownload && (
            <div
              aria-hidden="true"
              onContextMenu={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              className="absolute inset-0 z-10 bg-transparent select-none"
            />
          )}
        </div>
      </div>
    </div>
  );
}
