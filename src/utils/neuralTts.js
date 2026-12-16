import axios from "axios";

export const TUTOR_VOICE_STORAGE_KEY = "bloom_tutor_tts_voice";
export const DEFAULT_TUTOR_VOICE = "en-US-AvaMultilingualNeural";

export const TUTOR_VOICES = [
  { id: "en-US-AvaMultilingualNeural", label: "Ava (US • Natural)", gender: "female", accent: "en-US" },
  { id: "en-US-EmmaMultilingualNeural", label: "Emma (US • Cálida)", gender: "female", accent: "en-US" },
  { id: "en-US-AndrewMultilingualNeural", label: "Andrew (US • Masculina)", gender: "male", accent: "en-US" },
  { id: "en-US-BrianMultilingualNeural", label: "Brian (US • Profesional)", gender: "male", accent: "en-US" },
  { id: "en-GB-SoniaNeural", label: "Sonia (UK • Británica)", gender: "female", accent: "en-GB" },
  { id: "en-GB-RyanNeural", label: "Ryan (UK • Británico)", gender: "male", accent: "en-GB" }
];

const NOVELTY_VOICE_REGEX =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;

const MAX_CLIENT_TTS_CACHE = 60;
const audioUrlCache = new Map();
const inFlightTtsRequests = new Map();
let activeAbortController = null;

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

  const reqPromise = axios
    .post(
      `${apiUrl}/api/tts`,
      { text: cleanedText, voice: safeVoice, rate },
      {
        responseType: "blob",
        timeout: 22000,
        signal: controller.signal
      }
    )
    .then((res) => {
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
    })
    .catch((err) => {
      if (err?.code === "ERR_CANCELED" || err?.name === "CanceledError" || err?.name === "AbortError") {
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

function loadSpeechVoicesAsync() {
  return new Promise((resolve) => {
    const existing = window.speechSynthesis.getVoices() || [];
    if (existing.length > 0) {
      resolve(existing);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.("voiceschanged", onChange);
      resolve(window.speechSynthesis.getVoices() || []);
    };
    const onChange = () => finish();
    window.speechSynthesis.addEventListener?.("voiceschanged", onChange);
    setTimeout(finish, 400);
  });
}

function selectBestBrowserVoice(voices, voiceId) {
  const profile = TUTOR_VOICES.find((v) => v.id === voiceId);
  const targetLang = profile?.accent || (voiceId.startsWith("en-GB") ? "en-GB" : "en-US");
  const isMale = profile?.gender === "male";

  const cleanEnglish = (voices || []).filter(
    (v) => v.lang && v.lang.startsWith("en") && !NOVELTY_VOICE_REGEX.test(v.name || "")
  );

  // 1. Online Neural browser voices (Microsoft Edge / Windows Natural voices)
  const onlineNeural = cleanEnglish.find(
    (v) => /online.*natural|natural.*online|neural/i.test(v.name) && v.lang === targetLang
  ) || cleanEnglish.find((v) => /online.*natural|natural.*online|neural/i.test(v.name));
  if (onlineNeural) return onlineNeural;

  // 2. Chrome Google WaveNet voices (Google US English, Google UK English Female/Male)
  if (targetLang === "en-GB") {
    const googleUk = cleanEnglish.find((v) =>
      isMale ? /google uk english male/i.test(v.name) : /google uk english female/i.test(v.name)
    );
    if (googleUk) return googleUk;
  }
  const googleVoice =
    cleanEnglish.find((v) =>
      targetLang === "en-GB" ? /google uk english/i.test(v.name) : /google us english/i.test(v.name)
    ) || cleanEnglish.find((v) => /^google /i.test(v.name));
  if (googleVoice) return googleVoice;

  // 3. macOS/iOS Premium/Enhanced/Siri/Samantha/Daniel voices (never novelty voices)
  const premiumLocal = cleanEnglish.find((v) => {
    const nameMatch = isMale
      ? /daniel|arthur|oliver|ryan|aaron|alex|siri/i.test(v.name)
      : /ava|samantha|serena|allison|kate|karen|siri|premium|enhanced/i.test(v.name);
    return nameMatch && v.lang === targetLang;
  }) || cleanEnglish.find((v) => /ava|samantha|daniel|serena|siri|premium|enhanced/i.test(v.name));

  return premiumLocal || cleanEnglish.find((v) => v.lang === targetLang) || cleanEnglish[0] || null;
}

export async function playBrowserFallbackSpeech({
  text,
  voiceId = DEFAULT_TUTOR_VOICE,
  rate = 0.96,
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

  const voices = await loadSpeechVoicesAsync();
  const preferredVoice = selectBestBrowserVoice(voices, voiceId);
  const targetLang = voiceId.startsWith("en-GB") ? "en-GB" : "en-US";

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanedText);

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
