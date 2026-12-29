import React, { useEffect, useRef, useState } from "react";
import { stripAttachmentParams } from "../utils/mapPrintPolicy";

const formatSeconds = (sec) => {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const pauseOtherSlideMedia = (currentEl) => {
  if (typeof document === "undefined") return;
  document.querySelectorAll("[data-slide-media-el='true']").forEach((el) => {
    if (el !== currentEl && typeof el.pause === "function" && !el.paused) {
      try {
        el.pause();
      } catch (_) {}
    }
  });
};

/**
 * Reproductor de audio compacto para superponer exactamente sobre la caja de PowerPoint
 * sin recortar controles aunque el recuadro sea angosto.
 */
export function SlideAudioOverlay({ item, allowDownload = false }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);

  const src = stripAttachmentParams(item?.url || "");

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => {
      pauseOtherSlideMedia(audio);
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setHasError(false);
    };
    const onError = () => {
      setIsPlaying(false);
      setHasError(true);
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("error", onError);
    };
  }, [src]);

  const togglePlay = async (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    try {
      if (audio.paused) {
        await audio.play();
      } else {
        audio.pause();
      }
    } catch (_) {
      setHasError(true);
    }
  };

  const handleSeek = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const next = Number(e.target.value);
    audio.currentTime = next;
    setCurrentTime(next);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        if (!allowDownload) e.preventDefault();
      }}
      title={item?.title || "Audio de la diapositiva"}
      className="w-full h-full min-h-[30px] rounded-lg bg-[#161124]/92 backdrop-blur-sm border border-purple-400/40 shadow-lg px-2 py-1 flex items-center gap-1.5 text-white select-none"
    >
      <audio
        ref={audioRef}
        data-slide-media-el="true"
        src={src}
        preload="metadata"
        controlsList={allowDownload ? undefined : "nodownload noplaybackrate"}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? `Pausar ${item?.title || "audio"}` : `Reproducir ${item?.title || "audio"}`}
        className="w-6 h-6 rounded-full bg-primary-container hover:bg-primary text-white flex items-center justify-center shrink-0 shadow transition-colors"
      >
        <span className="material-symbols-outlined text-[15px]">
          {hasError ? "refresh" : isPlaying ? "pause" : "play_arrow"}
        </span>
      </button>

      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.05}
        value={Math.min(currentTime, duration || 1)}
        onChange={handleSeek}
        aria-label={`Progreso de ${item?.title || "audio"}`}
        className="flex-1 min-w-0 h-1.5 accent-purple-400 cursor-pointer"
      />

      <span className="text-[9px] font-mono text-white/80 shrink-0 hidden sm:inline">
        {formatSeconds(currentTime)}
        {duration > 0 ? `/${formatSeconds(duration)}` : ""}
      </span>
    </div>
  );
}

/**
 * Reproductor de video incrustado sobre la diapositiva con opción de ampliar.
 */
export function SlideVideoOverlay({ item, allowDownload = false, onExpand = null }) {
  const videoRef = useRef(null);
  const src = stripAttachmentParams(item?.url || "");

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        if (!allowDownload) e.preventDefault();
      }}
      className="relative w-full h-full rounded-lg overflow-hidden bg-black border border-white/20 shadow-lg group"
    >
      <video
        ref={videoRef}
        data-slide-media-el="true"
        src={src}
        controls
        playsInline
        preload="metadata"
        controlsList={allowDownload ? undefined : "nodownload noremoteplayback"}
        disablePictureInPicture={!allowDownload}
        onPlay={(e) => pauseOtherSlideMedia(e.currentTarget)}
        onContextMenu={(e) => {
          if (!allowDownload) e.preventDefault();
        }}
        className="w-full h-full object-contain bg-black"
      />
      {typeof onExpand === "function" && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand(item);
          }}
          title="Ampliar video"
          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-black/70 hover:bg-black/90 text-white border border-white/20 flex items-center justify-center opacity-80 group-hover:opacity-100 transition-opacity"
        >
          <span className="material-symbols-outlined text-[14px]">open_in_full</span>
        </button>
      )}
    </div>
  );
}

/**
 * Lista de audios y videos de una diapositiva o presentación completa
 * para garantizar reproducción nítida y sin cortes en cualquier pantalla.
 */
export function SlideMediaStrip({
  items = [],
  allowDownload = false,
  heading = "Audio y video de esta diapositiva"
}) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div
      onContextMenu={(e) => {
        if (!allowDownload) e.preventDefault();
      }}
      className="w-full rounded-2xl bg-surface-container-low/90 border border-white/10 p-3 sm:p-4 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-secondary">
        <span className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[15px]">play_circle</span>
          <span>{heading}</span>
        </span>
        <span className="text-on-surface-variant">{items.length}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((item, idx) => {
          const src = stripAttachmentParams(item?.url || "");
          if (!src) return null;
          const isVideo = item.type === "video";
          return (
            <div
              key={item.id || `${src}-${idx}`}
              className="rounded-xl bg-[#161124] border border-white/10 p-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-white/90 font-semibold">
                <span className="truncate flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-primary">
                    {isVideo ? "smart_display" : "volume_up"}
                  </span>
                  <span className="truncate">{item.title || `${isVideo ? "Video" : "Audio"} ${idx + 1}`}</span>
                </span>
                {item.pageNumber && (
                  <span className="text-[10px] text-on-surface-variant shrink-0">
                    Diap. {item.pageNumber}
                  </span>
                )}
              </div>

              {isVideo ? (
                <video
                  data-slide-media-el="true"
                  src={src}
                  controls
                  playsInline
                  preload="metadata"
                  controlsList={allowDownload ? undefined : "nodownload noremoteplayback"}
                  disablePictureInPicture={!allowDownload}
                  onPlay={(e) => pauseOtherSlideMedia(e.currentTarget)}
                  onContextMenu={(e) => {
                    if (!allowDownload) e.preventDefault();
                  }}
                  className="w-full max-h-48 rounded-lg bg-black object-contain"
                />
              ) : (
                <audio
                  data-slide-media-el="true"
                  src={src}
                  controls
                  preload="metadata"
                  controlsList={allowDownload ? undefined : "nodownload noplaybackrate"}
                  onPlay={(e) => pauseOtherSlideMedia(e.currentTarget)}
                  onContextMenu={(e) => {
                    if (!allowDownload) e.preventDefault();
                  }}
                  className="w-full h-9"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
