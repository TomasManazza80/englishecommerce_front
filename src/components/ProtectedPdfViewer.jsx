import React, { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function PdfCanvasPage({ pdfDoc, pageNumber, scale }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (err) {
        if (err?.name !== "RenderingCancelledException") {
          console.warn(`Error renderizando página ${pageNumber}:`, err);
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

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="relative bg-white rounded-xl shadow-lg overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => e.preventDefault()}
        className="block max-w-full h-auto pointer-events-none select-none"
      />
    </div>
  );
}

export default function ProtectedPdfViewer({ src, fallbackUrl = "", title = "Documento PDF", authToken = null }) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

      const cleanTarget = (u) => String(u || "").split("#")[0];
      const candidates = [cleanTarget(src), cleanTarget(fallbackUrl)].filter(Boolean);

      let buffer = null;
      let lastError = "No se pudo cargar el documento PDF.";

      for (const target of candidates) {
        try {
          const res = await fetch(target, {
            signal: controller.signal,
            headers: authToken && target.includes("/api/auth/imagekit/")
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

  return (
    <div
      aria-label={title}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="relative w-full h-full rounded-2xl overflow-hidden border border-white/10 bg-[#141122] flex flex-col select-none"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#1c1730] border-b border-white/10 text-xs text-white/80 shrink-0">
        <span className="font-semibold truncate">
          {numPages > 0 ? `${numPages} ${numPages === 1 ? "página" : "páginas"}` : "Visor protegido"}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.65, Number((s - 0.15).toFixed(2))))}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center transition-colors"
            title="Alejar"
          >
            −
          </button>
          <span className="min-w-[46px] text-center font-bold text-[11px] text-white">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center transition-colors"
            title="Acercar"
          >
            +
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex flex-col items-center gap-5">
        {loading ? (
          <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center gap-3 text-white/70 text-xs">
            <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span>Cargando documento protegido...</span>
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
              scale={scale}
            />
          ))
        )}
      </div>
    </div>
  );
}
