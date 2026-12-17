import { useState, useRef, useEffect, useCallback } from "react";
import {
  TUTOR_VOICE_STORAGE_KEY,
  getSavedTutorVoice,
  fetchNeuralTtsUrl,
  cancelPendingTts,
  playBrowserFallbackSpeech
} from "../utils/neuralTts";

/**
 * Shared Neural TTS + browser fallback speech playback hook for the AI Tutor
 * and speaking practice views.
 */
export function useTutorSpeech(apiUrl, initialVoice = null) {
  const [playingDialogueIdx, setPlayingDialogueIdx] = useState(null);
  const [loadingAudioIdx, setLoadingAudioIdx] = useState(null);
  const [loadingAudioStatus, setLoadingAudioStatus] = useState("Cargando voz...");
  const [tutorVoice, setTutorVoice] = useState(() => initialVoice || getSavedTutorVoice());

  const ttsAudioRef = useRef(null);
  const ttsRequestSeqRef = useRef(0);
  const tutorVoiceRef = useRef(tutorVoice);

  useEffect(() => {
    tutorVoiceRef.current = tutorVoice;
  }, [tutorVoice]);

  const stopSpeaking = useCallback(() => {
    ttsRequestSeqRef.current += 1;
    cancelPendingTts();
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.currentTime = 0;
      } catch {
        // Ignore audio reset errors
      }
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setLoadingAudioIdx(null);
    setPlayingDialogueIdx(null);
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const speakText = useCallback(
    async (text, idx = null, voiceOverride = null, onEnded = null) => {
      if (idx !== null && (playingDialogueIdx === idx || loadingAudioIdx === idx)) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      const requestId = ttsRequestSeqRef.current;
      const targetVoice = voiceOverride || tutorVoiceRef.current;

      if (!String(text || "").trim()) {
        onEnded?.();
        return;
      }

      setLoadingAudioIdx(idx);
      setLoadingAudioStatus("Cargando voz...");

      try {
        const audioUrl = await fetchNeuralTtsUrl({
          apiUrl,
          text,
          voice: targetVoice,
          rate: 0.98,
          onStatus: (statusText) => {
            if (requestId === ttsRequestSeqRef.current && statusText) {
              setLoadingAudioStatus(statusText);
            }
          }
        });

        if (requestId !== ttsRequestSeqRef.current) return;
        if (!audioUrl) throw new Error("Audio URL unavailable");

        const audio = new Audio(audioUrl);
        audio.preload = "auto";
        audio.volume = 0.92;
        ttsAudioRef.current = audio;

        audio.onended = () => {
          if (ttsAudioRef.current === audio) {
            ttsAudioRef.current = null;
          }
          if (requestId === ttsRequestSeqRef.current) {
            setPlayingDialogueIdx(null);
            onEnded?.();
          }
        };

        audio.onerror = () => {
          if (ttsAudioRef.current === audio) {
            ttsAudioRef.current = null;
          }
          if (requestId === ttsRequestSeqRef.current) {
            setPlayingDialogueIdx(null);
            onEnded?.();
          }
        };

        setLoadingAudioIdx(null);
        setPlayingDialogueIdx(idx);
        await audio.play();
      } catch (err) {
        if (requestId !== ttsRequestSeqRef.current) return;
        setLoadingAudioIdx(null);

        if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
          setPlayingDialogueIdx(null);
          return;
        }

        console.warn("Neural TTS fallback to browser speech:", err?.message || err);
        setPlayingDialogueIdx(idx);
        playBrowserFallbackSpeech({
          text,
          voiceId: targetVoice,
          rate: 0.98,
          onEnd: () => {
            if (requestId === ttsRequestSeqRef.current) {
              setPlayingDialogueIdx(null);
              onEnded?.();
            }
          },
          onError: () => {
            if (requestId === ttsRequestSeqRef.current) {
              setPlayingDialogueIdx(null);
              onEnded?.();
            }
          }
        });
      }
    },
    [apiUrl, playingDialogueIdx, loadingAudioIdx, stopSpeaking]
  );

  const handleChangeTutorVoice = useCallback(
    (nextVoice) => {
      setTutorVoice(nextVoice);
      try {
        localStorage.setItem(TUTOR_VOICE_STORAGE_KEY, nextVoice);
      } catch {
        // Ignore storage write errors
      }
      stopSpeaking();
    },
    [stopSpeaking]
  );

  return {
    playingDialogueIdx,
    loadingAudioIdx,
    loadingAudioStatus,
    tutorVoice,
    speakText,
    stopSpeaking,
    handleChangeTutorVoice
  };
}
