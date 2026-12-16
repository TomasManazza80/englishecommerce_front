import axios from "axios";

export const TUTOR_VOICE_STORAGE_KEY = "bloom_tutor_tts_voice";
export const DEFAULT_TUTOR_VOICE = "en-US-AvaMultilingualNeural";

export const TUTOR_VOICES = [
  { id: "en-US-AvaMultilingualNeural", label: "Ava (US • Natural)", publicVoice: "en_us_002" },
  { id: "en-US-EmmaMultilingualNeural", label: "Emma (US • Cálida)", publicVoice: "en_us_001" },
  { id: "en-US-AndrewMultilingualNeural", label: "Andrew (US • Masculina)", publicVoice: "en_us_006" },
  { id: "en-US-BrianMultilingualNeural", label: "Brian (US • Profesional)", publicVoice: "en_male_narration" },
  { id: "en-GB-HollieNeural", label: "Hollie (UK • Británica)", publicVoice: "en_au_001" },
  { id: "en-GB-OliverNeural", label: "Oliver (UK • Británico)", publicVoice: "en_uk_001" }
];

const MAX_CLIENT_TTS_CACHE = 60;
const CLOUD_TTS_COOLDOWN_MS = 2 * 60 * 1000;

const audioUrlCache = new Map();
const inFlightTtsRequests = new Map();
let activeAbortController = null;
let cloudTtsCooldownUntil = 0;

export function getSavedTutorVoice() {
  try {
    const saved = localStorage.getItem(TUTOR_VOICE_STORAGE_KEY);
    if (saved && TUTOR_VOICES.some((v) => v.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access failures
  }
  return DEFAULT_TUTOR_VOICE;
}

export function cleanTextForTts(text = "") {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function storeAudioUrlInCache(cacheKey, objectUrl) {
  if (audioUrlCache.size >= MAX_CLIENT_TTS_CACHE) {
    const oldestKey = audioUrlCache.keys().next().value;
    const oldestUrl = audioUrlCache.get(oldestKey);
    audioUrlCache.delete(oldestKey);
    if (oldestUrl) {
      try {
        URL.revokeObjectURL(oldestUrl);
      } catch {
        // Ignore revocation errors
      }
    }
  }
  audioUrlCache.set(cacheKey, objectUrl);
}

export function cancelPendingTts() {
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // Ignore abort errors
    }
    activeAbortController = null;
  }
}

function splitTextForPublicTts(text, maxChars = 220) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) || [clean];
  const chunks = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const words = sentence.split(/\s+/);
      let line = "";
      for (const word of words) {
        if ((line ? `${line} ${word}` : word).length <= maxChars) {
          line = line ? `${line} ${word}` : word;
        } else {
          if (line) chunks.push(line);
          line = word.slice(0, maxChars);
        }
      }
      if (line) chunks.push(line);
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function stripId3Bytes(bytes) {
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const size =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const offset = 10 + size;
    if (offset < bytes.length) {
      return bytes.subarray(offset);
    }
  }
  return bytes;
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function fetchFromPublicNeuralFallback({ text, voiceId, signal }) {
  const profile = TUTOR_VOICES.find((v) => v.id === voiceId);
  const publicVoice = profile?.publicVoice || "en_us_002";
  const chunks = splitTextForPublicTts(text, 220).slice(0, 6);
  if (chunks.length === 0) return null;

  const byteParts = [];
  for (let i = 0; i < chunks.length; i++) {
    const response = await fetch("https://tiktok-tts.weilnet.workers.dev/api/generation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        text: chunks[i],
        voice: publicVoice
      })
    });
    if (!response.ok) {
      throw new Error(`Public neural TTS HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data?.success || !data?.data) {
      throw new Error(data?.error || "Public neural TTS returned no audio");
    }
    const raw = base64ToUint8Array(data.data);
    byteParts.push(i === 0 ? raw : stripId3Bytes(raw));
  }

  const blob = new Blob(byteParts, { type: "audio/mpeg" });
  if (blob.size === 0) throw new Error("Empty public neural MP3 blob");
  return URL.createObjectURL(blob);
}

export function fetchNeuralTtsUrl({
  apiUrl,
  text,
  voice = DEFAULT_TUTOR_VOICE,
  rate = 0.98,
  onStatus
}) {
  const cleanedText = cleanTextForTts(text);
  if (!cleanedText) return Promise.resolve(null);

  const safeVoice = TUTOR_VOICES.some((v) => v.id === voice)
    ? voice
    : DEFAULT_TUTOR_VOICE;
  const cacheKey = `${safeVoice}|${rate}|${cleanedText}`;

  if (audioUrlCache.has(cacheKey)) {
    return Promise.resolve(audioUrlCache.get(cacheKey));
  }
  if (inFlightTtsRequests.has(cacheKey)) {
    return inFlightTtsRequests.get(cacheKey);
  }

  cancelPendingTts();
  const controller = new AbortController();
  activeAbortController = controller;
  onStatus?.("Cargando voz...");

  const reqPromise = (async () => {
    const canTryBackend = Boolean(apiUrl) && Date.now() >= cloudTtsCooldownUntil;

    if (canTryBackend) {
      try {
        const res = await axios.post(
          `${apiUrl}/api/tts`,
          { text: cleanedText, voice: safeVoice, rate },
          {
            responseType: "blob",
            timeout: 22000,
            signal: controller.signal
          }
        );
        const blob = res.data;
        if (!blob || blob.size === 0) {
          throw new Error("Empty TTS audio blob");
        }
        if (blob.type && blob.type.includes("application/json")) {
          throw new Error("TTS API returned JSON instead of audio");
        }
        const objectUrl = URL.createObjectURL(blob);
        storeAudioUrlInCache(cacheKey, objectUrl);
        return objectUrl;
      } catch (err) {
        if (err?.code === "ERR_CANCELED" || err?.name === "CanceledError" || err?.name === "AbortError") {
          const abortErr = new Error("TTS cancelled");
          abortErr.name = "AbortError";
          throw abortErr;
        }
        console.warn("[NeuralTTS] Backend /api/tts unavailable, using neural cloud backup:", err?.message || err);
        cloudTtsCooldownUntil = Date.now() + CLOUD_TTS_COOLDOWN_MS;
      }
    }

    // Lightweight zero-key neural fallback (no WASM, no GPU, runs in cloud)
    const fallbackUrl = await fetchFromPublicNeuralFallback({
      text: cleanedText,
      voiceId: safeVoice,
      signal: controller.signal
    });
    if (fallbackUrl) {
      storeAudioUrlInCache(cacheKey, fallbackUrl);
    }
    return fallbackUrl;
  })()
    .catch((err) => {
      if (err?.name === "AbortError" || err?.code === "ERR_CANCELED" || err?.name === "CanceledError") {
        const abortErr = new Error("TTS cancelled");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      throw err;
    })
    .finally(() => {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      inFlightTtsRequests.delete(cacheKey);
    });

  inFlightTtsRequests.set(cacheKey, reqPromise);
  return reqPromise;
}

export function playBrowserFallbackSpeech({
  text,
  voiceId = DEFAULT_TUTOR_VOICE,
  rate = 0.98,
  onEnd,
  onError
}) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onError?.();
    return false;
  }

  const cleanedText = cleanTextForTts(text);
  if (!cleanedText) {
    onEnd?.();
    return false;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanedText);
  const targetLang = voiceId.startsWith("en-GB") ? "en-GB" : "en-US";
  const voices = window.speechSynthesis.getVoices() || [];
  const englishVoices = voices.filter((v) => v.lang && v.lang.startsWith("en"));

  const preferredVoice =
    englishVoices.find(
      (v) =>
        /natural|online|neural|premium|enhanced|siri|google|samantha|ava|serena|daniel|arthur/i.test(v.name) &&
        v.lang === targetLang
    ) ||
    englishVoices.find((v) =>
      /natural|online|neural|premium|enhanced|siri|google|samantha|ava|serena|daniel|arthur/i.test(v.name)
    ) ||
    englishVoices.find((v) => v.lang === targetLang) ||
    englishVoices[0];

  if (preferredVoice) {
    utterance.voice = preferredVoice;
    utterance.lang = preferredVoice.lang;
  } else {
    utterance.lang = targetLang;
  }

  utterance.rate = rate;
  utterance.pitch = 1.0;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onError?.();
  window.speechSynthesis.speak(utterance);
  return true;
}
