import React, { useState, useEffect, useRef, useContext, useCallback } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { jwtDecode } from "jwt-decode";
import Swal from "sweetalert2";
import authContext from "../../store/store";
import { Add } from "../../store/redux/cart/CartAction";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3003";

const SELF_ASSESSMENT_OPTIONS = [
  {
    key: "principiante",
    title: "Principiante",
    cefrHint: "A1",
    subtitle: "Conozco palabras sueltas o frases muy básicas.",
    icon: "eco",
  },
  {
    key: "basico",
    title: "Básico",
    cefrHint: "A2",
    subtitle: "Puedo presentarme y resolver situaciones simples de viaje.",
    icon: "directions_walk",
  },
  {
    key: "intermedio",
    title: "Intermedio",
    cefrHint: "B1",
    subtitle: "Mantengo charlas cotidianas o de trabajo, pero dudo al hablar rápido.",
    icon: "trending_up",
  },
  {
    key: "avanzado",
    title: "Avanzado",
    cefrHint: "B2+",
    subtitle: "Me comunico con fluidez y quiero afinar precisión y matices.",
    icon: "workspace_premium",
  },
];

const SKILL_META = {
  grammar: { label: "Gramática en Contexto", icon: "spellcheck", badgeClass: "text-primary bg-primary-container/20 border-primary/25" },
  vocabulary: { label: "Vocabulario y Modismos", icon: "translate", badgeClass: "text-secondary bg-secondary-container/25 border-secondary/25" },
  reading: { label: "Lectura Comprensiva", icon: "menu_book", badgeClass: "text-tertiary bg-tertiary-container/25 border-tertiary/25" },
  listening: { label: "Comprensión Auditiva", icon: "headphones", badgeClass: "text-emerald-300 bg-emerald-500/15 border-emerald-400/25" },
};

const OPTION_LETTERS = ["A", "B", "C", "D"];
const MAX_LISTENING_PLAYS = 2;

const COURSE_TYPE_STYLES = {
  estudiantes: {
    label: "Para Estudiantes",
    icon: "school",
    badgeClass: "bg-primary-container/25 text-primary border-primary/35",
  },
  lectura: {
    label: "Material de Lectura",
    icon: "menu_book",
    badgeClass: "bg-tertiary-container/25 text-tertiary border-tertiary/35",
  },
  docentes: {
    label: "Para Docentes",
    icon: "co_present",
    badgeClass: "bg-secondary-container/25 text-secondary border-secondary/35",
  },
};

function buildCourseWhatsappUrl(course, finalCefrLevel, profileName) {
  const msg = encodeURIComponent(
    `Hola! Hice el test de nivel en English Bloom y obtuve ${finalCefrLevel} (${profileName || ""}). Quiero info sobre: ${course.nombre}`
  );
  return `https://wa.me/+5493425466816?text=${msg}`;
}

function selectNaturalVoiceForQuestion(question) {
  const text = `${question?.contextText || ""} ${question?.prompt || ""}`.toLowerCase();
  if (
    /\b(manchester|london|platform|british|tube|underground|queue|lorry)\b/.test(text)
  ) {
    return /\b(david|mark|tom|john|oliver|his|he )\b/.test(text)
      ? "en-GB-OliverNeural"
      : "en-GB-HollieNeural";
  }
  if (/\b(david|mark|tom|john|michael|andrew|my name is david|this is mark)\b/.test(text)) {
    return "en-US-AndrewMultilingualNeural";
  }
  return "en-US-AvaMultilingualNeural";
}

export default function DiagnosticTest() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { token, setToken } = useContext(authContext);

  // Fase: 'welcome' | 'question' | 'lead' | 'results'
  const [phase, setPhase] = useState("welcome");
  const [selfAssessedLevel, setSelfAssessedLevel] = useState("basico");
  const [starting, setStarting] = useState(false);

  // Estado del intento activo
  const [attemptId, setAttemptId] = useState(null);
  const [totalQuestions, setTotalQuestions] = useState(15);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Estado de audio (Voz Neural HD vía /api/tts con fallback a Web Speech API)
  const [playsUsed, setPlaysUsed] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [englishVoices, setEnglishVoices] = useState([]);
  const [swappingListening, setSwappingListening] = useState(false);

  const audioElementRef = useRef(null);
  const audioCacheRef = useRef(new Map());
  const inFlightTtsRef = useRef(new Map());

  // Registro / Login para desbloquear resultados
  const [authTab, setAuthTab] = useState("register"); // 'register' | 'login'
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [completing, setCompleting] = useState(false);

  // Reporte final
  const [report, setReport] = useState(null);
  const [openAccordionIdx, setOpenAccordionIdx] = useState(0);
  const [failedCourseImgs, setFailedCourseImgs] = useState({});

  const questionStartRef = useRef(Date.now());

  const isAuthenticated = Boolean(token);

  // Cargar voces de respaldo del navegador (solo si /api/tts fallara)
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      const en = voices.filter(
        (v) =>
          v.lang &&
          (v.lang.startsWith("en-US") || v.lang.startsWith("en-GB") || v.lang.startsWith("en"))
      );
      setEnglishVoices(en);
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      window.speechSynthesis.cancel();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Liberar URLs de audio cacheadas al desmontar
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
      cache.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      });
      cache.clear();
    };
  }, []);

  // Detener audio al cambiar de pregunta o salir
  const stopAudio = useCallback(() => {
    if (audioElementRef.current) {
      try {
        audioElementRef.current.pause();
        audioElementRef.current.currentTime = 0;
      } catch {}
      audioElementRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsLoadingAudio(false);
  }, []);

  const fetchNeuralAudioUrl = useCallback(async (question, rate) => {
    const text = question?.contextText?.trim();
    if (!text) return null;
    const voice = selectNaturalVoiceForQuestion(question);
    const cacheKey = `${question.id || text}|${voice}|${rate}`;

    if (audioCacheRef.current.has(cacheKey)) {
      return audioCacheRef.current.get(cacheKey);
    }
    if (inFlightTtsRef.current.has(cacheKey)) {
      return inFlightTtsRef.current.get(cacheKey);
    }

    const reqPromise = axios
      .post(
        `${API_URL}/api/tts`,
        { text, voice, rate },
        { responseType: "blob", timeout: 20000 }
      )
      .then((res) => {
        const blob = res.data;
        if (!blob || blob.size === 0) throw new Error("Empty audio");
        const objectUrl = URL.createObjectURL(blob);
        audioCacheRef.current.set(cacheKey, objectUrl);
        return objectUrl;
      })
      .finally(() => {
        inFlightTtsRef.current.delete(cacheKey);
      });

    inFlightTtsRef.current.set(cacheKey, reqPromise);
    return reqPromise;
  }, []);

  // Precargar audio natural cuando aparece una pregunta de Comprensión Auditiva
  useEffect(() => {
    if (currentQuestion?.skill === "listening" && currentQuestion?.contextText) {
      fetchNeuralAudioUrl(currentQuestion, 1.0).catch(() => {});
    }
  }, [currentQuestion, fetchNeuralAudioUrl]);

  useEffect(() => {
    stopAudio();
    setPlaysUsed(0);
    setSelectedOptionId(null);
    questionStartRef.current = Date.now();
  }, [currentQuestion?.id, stopAudio]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [phase]);

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const handleStartTest = async () => {
    try {
      setStarting(true);
      const res = await axios.post(
        `${API_URL}/api/diagnostic/start`,
        { selfAssessedLevel },
        { headers: authHeaders }
      );
      setAttemptId(res.data.attemptId);
      setTotalQuestions(res.data.totalQuestions || 15);
      setQuestionNumber(res.data.questionNumber || 1);
      setCurrentQuestion(res.data.question);
      setPhase("question");
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No pudimos iniciar el test",
        text: err.response?.data?.error || "Verificá tu conexión e intentá nuevamente.",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed",
      });
    } finally {
      setStarting(false);
    }
  };

  const playFallbackWebSpeech = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      Swal.fire({
        icon: "info",
        title: "Audio no disponible en este navegador",
        text: "Podés usar el botón 'No puedo escuchar audio ahora' para continuar con una pregunta equivalente de lectura.",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed",
      });
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentQuestion.contextText);
    const preferredVoice =
      englishVoices.find((v) => /natural|online|google/i.test(v.name) && v.lang.startsWith("en")) ||
      englishVoices.find((v) => v.lang === "en-US") ||
      englishVoices.find((v) => v.lang === "en-GB") ||
      englishVoices[0];

    if (preferredVoice) {
      utterance.voice = preferredVoice;
      utterance.lang = preferredVoice.lang;
    } else {
      utterance.lang = "en-US";
    }

    utterance.rate = playbackRate;
    utterance.pitch = 1.0;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setPlaysUsed((prev) => prev + 1);
    window.speechSynthesis.speak(utterance);
  };

  const handlePlayAudio = async () => {
    if (!currentQuestion?.contextText || isLoadingAudio) return;

    if (isSpeaking) {
      stopAudio();
      return;
    }

    if (playsUsed >= MAX_LISTENING_PLAYS) return;

    try {
      setIsLoadingAudio(true);
      const audioUrl = await fetchNeuralAudioUrl(currentQuestion, playbackRate);
      if (!audioUrl) throw new Error("Audio unavailable");

      const audio = new Audio(audioUrl);
      audioElementRef.current = audio;

      audio.onended = () => {
        if (audioElementRef.current === audio) {
          audioElementRef.current = null;
        }
        setIsSpeaking(false);
      };
      audio.onerror = () => {
        if (audioElementRef.current === audio) {
          audioElementRef.current = null;
        }
        setIsSpeaking(false);
      };

      setIsLoadingAudio(false);
      setIsSpeaking(true);
      setPlaysUsed((prev) => prev + 1);
      await audio.play();
    } catch (err) {
      console.warn("Neural TTS fallback to Web Speech:", err?.message || err);
      setIsLoadingAudio(false);
      setIsSpeaking(false);
      playFallbackWebSpeech();
    }
  };

  const handleCannotListen = async () => {
    if (!attemptId || !currentQuestion) return;
    stopAudio();
    try {
      setSwappingListening(true);
      const res = await axios.post(`${API_URL}/api/diagnostic/replace-listening`, {
        attemptId,
        questionId: currentQuestion.id,
        disableAllListening: true,
      });
      setCurrentQuestion(res.data.question);
      setQuestionNumber(res.data.questionNumber || questionNumber);
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error al sustituir pregunta",
        text: err.response?.data?.error || "Intentá nuevamente.",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed",
      });
    } finally {
      setSwappingListening(false);
    }
  };

  const finalizeDiagnostic = async (
    customLead = {},
    overrideToken = null,
    { fallbackToAuthOnError = false } = {}
  ) => {
    const activeToken = overrideToken || token;
    const headers = activeToken ? { Authorization: `Bearer ${activeToken}` } : {};
    try {
      setCompleting(true);
      const res = await axios.post(
        `${API_URL}/api/diagnostic/complete`,
        {
          attemptId,
          leadName: customLead.name,
          leadEmail: customLead.email,
          leadWhatsapp: customLead.whatsapp,
        },
        { headers }
      );
      setFailedCourseImgs({});
      setReport(res.data);
      setPhase("results");
      return true;
    } catch (err) {
      if (fallbackToAuthOnError && (!err.response || err.response.status === 400 || err.response.status === 401)) {
        if (customLead.email && !authEmail) {
          setAuthEmail(customLead.email);
        }
        setAuthTab("login");
        setAuthError("");
        setPhase("lead");
        return false;
      }
      setAuthError(
        err.response?.data?.error || "No pudimos generar tu diagnóstico. Intentá nuevamente."
      );
      return false;
    } finally {
      setCompleting(false);
    }
  };

  const handleSubmitAnswer = async ({ skipped = false } = {}) => {
    if (!attemptId || !currentQuestion || submitting) return;
    if (!skipped && !selectedOptionId) return;

    stopAudio();
    const timeSpentMs = Math.max(0, Date.now() - questionStartRef.current);

    try {
      setSubmitting(true);
      const res = await axios.post(`${API_URL}/api/diagnostic/answer`, {
        attemptId,
        questionId: currentQuestion.id,
        selectedOptionId: skipped ? null : selectedOptionId,
        skipped,
        timeSpentMs,
      });

      if (res.data.isCompleted) {
        if (isAuthenticated) {
          let decoded = null;
          try {
            decoded = jwtDecode(token);
          } catch {
            decoded = null;
          }
          if (decoded?.email) {
            await finalizeDiagnostic(
              { email: decoded.email, name: decoded.name || "" },
              token,
              { fallbackToAuthOnError: true }
            );
            return;
          }
        }
        setAuthError("");
        setPhase("lead");
        return;
      }

      setQuestionNumber(res.data.questionNumber);
      setCurrentQuestion(res.data.nextQuestion);
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error al guardar respuesta",
        text: err.response?.data?.error || "Por favor intentá nuevamente.",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");

    const cleanEmail = authEmail.trim();
    const cleanName = authName.trim();
    const cleanPhone = authPhone.trim();

    if (!cleanEmail || !authPassword) {
      setAuthError("Completá tu email y contraseña para continuar.");
      return;
    }

    if (authTab === "register") {
      if (cleanName.length < 2) {
        setAuthError("Ingresá tu nombre y apellido.");
        return;
      }
      if (cleanPhone.replace(/\D/g, "").length < 8) {
        setAuthError("Ingresá un número de WhatsApp / teléfono válido (mínimo 8 dígitos).");
        return;
      }
      if (authPassword.length < 6) {
        setAuthError("La contraseña debe tener al menos 6 caracteres.");
        return;
      }
    }

    try {
      setCompleting(true);

      if (authTab === "register") {
        try {
          await axios.post(`${API_URL}/createuser`, {
            name: cleanName,
            number: cleanPhone,
            email: cleanEmail,
            password: authPassword,
          });
        } catch (regErr) {
          if (regErr.response?.status === 409) {
            setAuthTab("login");
            setAuthError(
              "Este email ya tiene una cuenta registrada. Ingresá tu contraseña para iniciar sesión y ver tu resultado."
            );
            setCompleting(false);
            return;
          }
          throw regErr;
        }
      }

      const loginRes = await axios.post(`${API_URL}/login`, {
        email: cleanEmail,
        password: authPassword,
      });

      const newToken = loginRes.data?.token;
      if (!newToken) {
        throw new Error("No se recibió el token de sesión.");
      }

      localStorage.setItem("token", newToken);
      if (setToken) setToken(newToken);

      await finalizeDiagnostic(
        {
          name: authTab === "register" ? cleanName : undefined,
          email: cleanEmail,
          whatsapp: authTab === "register" ? cleanPhone : undefined,
        },
        newToken
      );
    } catch (err) {
      const status = err.response?.status;
      const rawMsg = typeof err.response?.data === "string"
        ? err.response.data
        : err.response?.data?.error || err.response?.data?.message;

      if (status === 401) {
        setAuthError("Email o contraseña incorrectos. Revisá tus datos e intentá nuevamente.");
      } else {
        setAuthError(rawMsg || err.message || "Ocurrió un error al autenticar. Intentá nuevamente.");
      }
      setCompleting(false);
    }
  };

  const handleEnrollRecommended = (course) => {
    if (!course) return;
    dispatch(
      Add({
        ...course,
        image: course.coverImage,
        precioVenta: course.precioVenta,
      })
    );
    Swal.fire({
      title: "¡Curso agregado al carrito!",
      text: `${course.nombre} ya está listo para tu inscripción.`,
      icon: "success",
      background: "#151023",
      color: "#e8def9",
      confirmButtonColor: "#7c3aed",
      confirmButtonText: "Ir al Carrito",
      showCancelButton: true,
      cancelButtonText: "Seguir viendo resultados",
      cancelButtonColor: "#373246",
      customClass: {
        popup: "bloom-swal-popup"
      },
    }).then((res) => {
      if (res.isConfirmed) navigate("/cart");
    });
  };

  const handleRestart = () => {
    stopAudio();
    setAttemptId(null);
    setCurrentQuestion(null);
    setReport(null);
    setSelectedOptionId(null);
    setQuestionNumber(1);
    setPhase("welcome");
  };

  const progressPct = Math.round(((questionNumber - 1) / totalQuestions) * 100);
  const currentSkillMeta = SKILL_META[currentQuestion?.skill] || SKILL_META.grammar;

  return (
    <div className="min-h-screen bg-background font-sans text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container relative overflow-x-hidden pt-24 sm:pt-32 pb-20">
      {/* Glows animados idénticos al sistema visual de la web */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-24 left-1/3 w-[640px] h-[380px] bg-bloom-800/45 rounded-full blur-[120px] blob-wander-a"></div>
        <div className="absolute top-[360px] -right-24 w-[500px] h-[500px] bg-primary-container/30 rounded-full blur-[120px] blob-wander-b"></div>
        <div className="absolute bottom-10 -left-24 w-[520px] h-[520px] bg-bloom-700/30 rounded-full blur-[130px] blob-wander-c"></div>
        <div className="absolute top-[220px] left-12 w-[380px] h-[340px] bg-bloom-900/55 rounded-full blur-[100px] blob-wander-d"></div>
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          {/* ============================================================== */}
          {/* FASE 1: BIENVENIDA + CALIBRACIÓN INICIAL (PASO 0)              */}
          {/* ============================================================== */}
          {phase === "welcome" && (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.4 }}
              className="space-y-8"
            >
              <div className="text-center space-y-4">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-container-high/80 backdrop-blur-md border border-white/10">
                  <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse shadow-[0_0_8px_rgba(123,208,255,0.9)]"></span>
                  <span className="text-[11px] font-bold tracking-widest text-primary uppercase">
                    Diagnóstico Adaptativo MCER • A1 a C1
                  </span>
                </div>

                <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-on-surface">
                  Descubrí tu nivel exacto de inglés{" "}
                  <span className="bg-gradient-to-r from-primary via-secondary to-tertiary bg-clip-text text-transparent">
                    en 5 minutos
                  </span>
                </h1>

                <p className="text-sm sm:text-base text-on-surface-variant max-w-2xl mx-auto leading-relaxed">
                  Nuestro motor adaptativo ajusta cada pregunta en tiempo real según tus respuestas para darte un diagnóstico preciso sin cuestionarios eternos.
                </p>
              </div>

              {/* 3 Puntos rápidos de valor */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    icon: "psychology",
                    title: "15 preguntas adaptativas",
                    desc: "Evalúa Gramática, Vocabulario, Lectura y Audio con dificultad progresiva.",
                  },
                  {
                    icon: "timer",
                    title: "Solo 5 a 7 minutos",
                    desc: "Sin registro previo obligatorio. Si estás en un lugar público, podés omitir el audio.",
                  },
                  {
                    icon: "school",
                    title: "Reporte + Ruta ideal",
                    desc: "Recibís tu nivel MCER, correcciones explicadas en español y tu curso recomendado.",
                  },
                ].map((item, idx) => (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 * (idx + 1) }}
                    className="rounded-2xl bg-surface-container-low/90 backdrop-blur-md border border-white/5 p-5 shadow-lg"
                  >
                    <div className="w-11 h-11 rounded-xl bg-primary-container/25 border border-primary/20 flex items-center justify-center text-primary mb-3">
                      <span className="material-symbols-outlined text-[24px]">{item.icon}</span>
                    </div>
                    <h2 className="text-sm font-bold text-on-surface mb-1">{item.title}</h2>
                    <p className="text-xs text-on-surface-variant leading-relaxed">{item.desc}</p>
                  </motion.div>
                ))}
              </div>

              {/* Calibración Paso 0 */}
              <div className="rounded-3xl bg-surface-container-low/95 backdrop-blur-xl border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-tertiary">
                    Calibración inicial (Paso 0)
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                    ¿Cómo describís tu inglés hoy?
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Esto nos ayuda a elegir el punto de partida más cómodo para vos.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {SELF_ASSESSMENT_OPTIONS.map((opt) => {
                    const active = selfAssessedLevel === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSelfAssessedLevel(opt.key)}
                        className={`text-left p-4 rounded-2xl border transition-all duration-200 flex items-start gap-3.5 ${
                          active
                            ? "bg-primary-container/25 border-primary shadow-[0_0_24px_rgba(124,58,237,0.3)]"
                            : "bg-surface-container border-white/5 hover:bg-surface-container-high hover:border-white/15"
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            active ? "bg-primary-container text-white" : "bg-surface-container-high text-primary"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[20px]">{opt.icon}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-on-surface">{opt.title}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-container-highest text-tertiary">
                              ~{opt.cefrHint}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                            {opt.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => navigate("/products")}
                    className="text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                    Volver al catálogo de cursos
                  </button>

                  <button
                    type="button"
                    onClick={handleStartTest}
                    disabled={starting}
                    className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-primary-container to-secondary-container hover:from-primary-container/90 hover:to-secondary-container/90 text-on-primary-container text-sm sm:text-base font-bold shadow-[0_0_30px_rgba(124,58,237,0.45)] hover:shadow-[0_0_40px_rgba(124,58,237,0.65)] hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 transition-all flex items-center justify-center gap-2.5"
                  >
                    <span className="material-symbols-outlined text-[22px]">
                      {starting ? "hourglass_top" : "auto_awesome"}
                    </span>
                    <span>{starting ? "Preparando tu test..." : "Empezar Test Ahora"}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ============================================================== */}
          {/* FASE 2: INTERFAZ DE PREGUNTA (1 PREGUNTA POR PANTALLA)         */}
          {/* ============================================================== */}
          {phase === "question" && currentQuestion && (
            <motion.div
              key={`q-${currentQuestion.id}`}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.28 }}
              className="space-y-6"
            >
              {/* Header de progreso y habilidad */}
              <div className="rounded-2xl bg-surface-container-low/90 backdrop-blur-md border border-white/5 p-4 sm:p-5 shadow-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${currentSkillMeta.badgeClass}`}
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        {currentSkillMeta.icon}
                      </span>
                      {currentSkillMeta.label}
                    </span>
                  </div>

                  <span className="text-xs font-bold text-on-surface-variant">
                    Pregunta <span className="text-on-surface">{questionNumber}</span> de{" "}
                    {totalQuestions}
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-primary-container via-secondary to-tertiary"
                    initial={{ width: `${Math.max(4, progressPct)}%` }}
                    animate={{ width: `${Math.max(6, Math.round((questionNumber / totalQuestions) * 100))}%` }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  />
                </div>
              </div>

              {/* Tarjeta principal de pregunta */}
              <div className="rounded-3xl bg-surface-container-low/95 backdrop-blur-xl border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
                {/* Bloque de contexto: Reading / Grammar / Vocabulary vs Listening Player */}
                {currentQuestion.skill === "listening" ? (
                  <div className="rounded-2xl bg-gradient-to-br from-surface-container to-surface-container-high border border-primary/25 p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-primary-container/30 border border-primary/30 flex items-center justify-center text-primary">
                          <span className="material-symbols-outlined text-[26px]">
                            {isSpeaking ? "graphic_eq" : "volume_up"}
                          </span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-on-surface">
                              Audio en inglés ({playbackRate === 0.85 ? "Velocidad lenta 0.85x" : "Velocidad natural"})
                            </p>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-container/30 text-primary border border-primary/25">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                              Voz Neural HD
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant">
                            Reproducciones restantes:{" "}
                            <span className="font-bold text-tertiary">
                              {Math.max(0, MAX_LISTENING_PLAYS - playsUsed)} de {MAX_LISTENING_PLAYS}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Ecualizador animado */}
                      <div className="flex items-center gap-1 h-8 px-3 rounded-xl bg-surface-container-low/80 border border-white/5 self-start sm:self-center">
                        {[0.5, 0.9, 0.65, 1, 0.75, 0.85, 0.55].map((h, i) => (
                          <motion.span
                            key={i}
                            className="w-1 rounded-full bg-gradient-to-t from-primary to-tertiary"
                            animate={
                              isSpeaking
                                ? { height: ["8px", `${Math.round(h * 24)}px`, "8px"] }
                                : { height: "6px" }
                            }
                            transition={
                              isSpeaking
                                ? { repeat: Infinity, duration: 0.65, delay: i * 0.08 }
                                : { duration: 0.2 }
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handlePlayAudio}
                        disabled={isLoadingAudio || (!isSpeaking && playsUsed >= MAX_LISTENING_PLAYS)}
                        className="px-5 py-2.5 rounded-full bg-primary-container hover:bg-primary-container/90 disabled:opacity-45 text-white text-xs sm:text-sm font-bold shadow-[0_0_20px_rgba(124,58,237,0.4)] transition-all flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isLoadingAudio ? "hourglass_top" : isSpeaking ? "stop" : "play_arrow"}
                        </span>
                        <span>
                          {isLoadingAudio
                            ? "Preparando voz..."
                            : isSpeaking
                            ? "Detener audio"
                            : playsUsed === 0
                            ? "Escuchar audio"
                            : playsUsed < MAX_LISTENING_PLAYS
                            ? "Escuchar de nuevo (última vez)"
                            : "Límite de reproducciones alcanzado"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isSpeaking || isLoadingAudio}
                        onClick={() => setPlaybackRate((r) => (r === 1.0 ? 0.85 : 1.0))}
                        className={`px-4 py-2.5 rounded-full text-xs font-semibold border transition-all flex items-center gap-1.5 disabled:opacity-50 ${
                          playbackRate === 0.85
                            ? "bg-tertiary-container/40 text-tertiary border-tertiary/40"
                            : "bg-surface-container-low text-on-surface-variant border-white/10 hover:text-on-surface"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">speed</span>
                        <span>{playbackRate === 0.85 ? "Velocidad 0.85x activa" : "Escuchar más lento (0.85x)"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCannotListen}
                        disabled={swappingListening}
                        className="ml-auto px-4 py-2.5 rounded-full bg-surface-container-low hover:bg-surface-bright text-on-surface-variant hover:text-on-surface text-xs font-semibold border border-white/10 transition-all flex items-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">volume_off</span>
                        <span>{swappingListening ? "Cambiando..." : "No puedo escuchar audio ahora"}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  currentQuestion.contextText && (
                    <div className="rounded-2xl bg-surface-container border border-white/5 p-4 sm:p-5">
                      <p className="text-sm sm:text-base text-on-surface whitespace-pre-line leading-relaxed font-medium">
                        {currentQuestion.contextText}
                      </p>
                    </div>
                  )
                )}

                {/* Consigna */}
                <h2 className="text-lg sm:text-xl font-bold text-on-surface leading-snug">
                  {currentQuestion.prompt}
                </h2>

                {/* 4 Opciones */}
                <div className="grid grid-cols-1 gap-3">
                  {(currentQuestion.options || []).map((opt, idx) => {
                    const isSelected = selectedOptionId === opt.id;
                    return (
                      <motion.button
                        key={opt.id}
                        type="button"
                        whileTap={{ scale: 0.99 }}
                        onClick={() => setSelectedOptionId(opt.id)}
                        className={`w-full text-left p-4 rounded-2xl border transition-all duration-200 flex items-center gap-3.5 ${
                          isSelected
                            ? "bg-primary-container/25 border-primary shadow-[0_0_22px_rgba(124,58,237,0.3)]"
                            : "bg-surface-container border-white/5 hover:bg-surface-container-high hover:border-white/15"
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? "bg-primary-container text-white"
                              : "bg-surface-container-high text-on-surface-variant"
                          }`}
                        >
                          {OPTION_LETTERS[idx] || idx + 1}
                        </span>
                        <span className="text-sm sm:text-base font-medium text-on-surface flex-1">
                          {opt.text}
                        </span>
                        {isSelected && (
                          <span className="material-symbols-outlined text-primary text-[20px]">
                            check_circle
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                {/* Acciones inferiores */}
                <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => handleSubmitAnswer({ skipped: true })}
                    disabled={submitting}
                    className="w-full sm:w-auto px-5 py-3 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface text-xs sm:text-sm font-semibold border border-white/5 transition-all flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[17px]">help_outline</span>
                    <span>No estoy seguro / Saltear</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSubmitAnswer({ skipped: false })}
                    disabled={!selectedOptionId || submitting}
                    className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-gradient-to-r from-primary-container to-secondary-container hover:from-primary-container/90 hover:to-secondary-container/90 disabled:opacity-45 text-white text-sm font-bold shadow-[0_0_24px_rgba(124,58,237,0.4)] transition-all flex items-center justify-center gap-2"
                  >
                    <span>
                      {submitting
                        ? "Evaluando..."
                        : questionNumber === totalQuestions
                        ? "Finalizar Test"
                        : "Siguiente Pregunta"}
                    </span>
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ============================================================== */}
          {/* FASE 3: REGISTRO O LOGIN PARA VER RESULTADOS FINALES           */}
          {/* ============================================================== */}
          {phase === "lead" && (
            <motion.div
              key="lead"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="max-w-xl mx-auto rounded-3xl bg-surface-container-low/95 backdrop-blur-xl border border-white/10 p-6 sm:p-10 shadow-2xl space-y-6"
            >
              <div className="text-center space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-primary-container/30 border border-primary/30 flex items-center justify-center text-primary mx-auto shadow-[0_0_28px_rgba(124,58,237,0.35)]">
                  <span className="material-symbols-outlined text-[34px]">verified</span>
                </div>
                <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-tertiary">
                  ¡Evaluación completada!
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-on-surface leading-tight">
                  ¡Listo! Ya calculamos tu nivel de inglés
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  Creá tu cuenta gratuita o iniciá sesión para ver tu diagnóstico completo, el desglose por habilidad, todas las indicaciones y tus cursos recomendados.
                </p>
              </div>

              {/* Tabs Registro / Iniciar sesión */}
              <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-surface-container border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("register");
                    setAuthError("");
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    authTab === "register"
                      ? "bg-primary-container text-white shadow-[0_0_16px_rgba(124,58,237,0.35)]"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Crear cuenta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("login");
                    setAuthError("");
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    authTab === "login"
                      ? "bg-primary-container text-white shadow-[0_0_16px_rgba(124,58,237,0.35)]"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Ya tengo cuenta
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authTab === "register" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                        Nombre y apellido *
                      </label>
                      <input
                        type="text"
                        required
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="Ej: Sofía Martínez"
                        className="w-full px-4 py-3 rounded-xl bg-surface-container border border-white/10 focus:border-primary focus:outline-none text-sm text-on-surface placeholder:text-outline"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                        WhatsApp / Teléfono *
                      </label>
                      <input
                        type="tel"
                        required
                        value={authPhone}
                        onChange={(e) => setAuthPhone(e.target.value)}
                        placeholder="Ej: 3425123456"
                        className="w-full px-4 py-3 rounded-xl bg-surface-container border border-white/10 focus:border-primary focus:outline-none text-sm text-on-surface placeholder:text-outline"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="tuemail@ejemplo.com"
                    className="w-full px-4 py-3 rounded-xl bg-surface-container border border-white/10 focus:border-primary focus:outline-none text-sm text-on-surface placeholder:text-outline"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                    Contraseña * {authTab === "register" && <span className="font-normal text-outline">(mínimo 6 caracteres)</span>}
                  </label>
                  <div className="relative">
                    <input
                      type={showAuthPassword ? "text" : "password"}
                      required
                      minLength={authTab === "register" ? 6 : undefined}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-3 pr-12 rounded-xl bg-surface-container border border-white/10 focus:border-primary focus:outline-none text-sm text-on-surface placeholder:text-outline"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                      tabIndex={-1}
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {showAuthPassword ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="rounded-xl bg-red-500/10 border border-red-400/30 px-4 py-3 text-xs font-semibold text-red-200 flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] text-red-400 shrink-0">error</span>
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={completing}
                  className="w-full py-4 rounded-full bg-gradient-to-r from-primary-container to-secondary-container hover:from-primary-container/90 hover:to-secondary-container/90 disabled:opacity-60 text-white text-sm sm:text-base font-bold shadow-[0_0_28px_rgba(124,58,237,0.45)] transition-all flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {completing ? "hourglass_top" : "insights"}
                  </span>
                  <span>
                    {completing
                      ? authTab === "register"
                        ? "Creando cuenta y generando diagnóstico..."
                        : "Iniciando sesión y generando diagnóstico..."
                      : authTab === "register"
                      ? "Registrarme y Ver Mi Diagnóstico"
                      : "Iniciar Sesión y Ver Mi Diagnóstico"}
                  </span>
                </button>
              </form>
            </motion.div>
          )}

          {/* ============================================================== */}
          {/* FASE 4: PANTALLA DE RESULTADOS DIDÁCTICA                       */}
          {/* ============================================================== */}
          {phase === "results" && report && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="space-y-8"
            >
              {/* Insignia CEFR + Resumen Humano */}
              <div className="rounded-3xl bg-gradient-to-br from-surface-container-low via-surface-container to-surface-container-low border border-white/10 p-6 sm:p-10 shadow-2xl relative overflow-hidden">
                <div className="absolute -right-16 -top-16 w-64 h-64 bg-primary-container/25 rounded-full blur-[80px] pointer-events-none"></div>

                <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-br from-primary-container to-secondary-container flex flex-col items-center justify-center shrink-0 shadow-[0_0_40px_rgba(124,58,237,0.5)] border border-white/20">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">
                      Nivel MCER
                    </span>
                    <span className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
                      {report.finalCefrLevel}
                    </span>
                  </div>

                  <div className="flex-1 text-center md:text-left space-y-3">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-high border border-white/10 text-xs font-bold text-tertiary">
                      <span>{report.leadName ? `Hola, ${report.leadName}` : "Resultado listo"}</span>
                      <span>•</span>
                      <span>
                        {report.totalCorrect}/{report.totalQuestions} aciertos (Puntaje {report.estimatedScore}/5.0)
                      </span>
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
                      {report.finalCefrLevel} — {report.cefrProfile?.name}
                    </h1>

                    <p className="text-sm font-semibold text-secondary">
                      {report.cefrProfile?.tagline}
                    </p>

                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                      {report.cefrProfile?.description}
                    </p>

                    <div className="p-3.5 rounded-2xl bg-surface-container-low/80 border border-tertiary/20 text-xs text-on-surface leading-relaxed flex items-start gap-2.5 text-left">
                      <span className="material-symbols-outlined text-tertiary text-[18px] shrink-0 mt-0.5">
                        rocket_launch
                      </span>
                      <span>{report.cefrProfile?.nextMilestone}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Desglose visual por habilidad */}
              <div className="rounded-3xl bg-surface-container-low/95 border border-white/5 p-6 sm:p-8 shadow-xl space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-on-surface">
                      Desglose por habilidad
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      Tus fortalezas actuales y las áreas con mayor potencial de mejora
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {Object.entries(report.skillScores || {}).map(([skillKey, data]) => {
                    const meta = SKILL_META[skillKey] || SKILL_META.grammar;
                    const hasData = data.total > 0 && data.percentage !== null;
                    const pct = hasData ? data.percentage : 0;
                    return (
                      <div
                        key={skillKey}
                        className="p-4 rounded-2xl bg-surface-container border border-white/5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-primary text-[18px]">
                              {meta.icon}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-on-surface">
                              {data.label || meta.label}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-tertiary">
                            {hasData ? `${pct}% (${data.correct}/${data.total})` : "No evaluada"}
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-primary-container to-tertiary"
                            initial={{ width: 0 }}
                            animate={{ width: `${hasData ? Math.max(6, pct) : 0}%` }}
                            transition={{ duration: 0.7, ease: "easeOut" }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tarjetas de Recomendación por Tipo de Curso (uno de cada tipo) */}
              {(() => {
                const recommendedCourses =
                  Array.isArray(report.recommendedCourses) && report.recommendedCourses.length > 0
                    ? report.recommendedCourses
                    : report.recommendedCourse
                    ? [report.recommendedCourse]
                    : [];

                if (recommendedCourses.length === 0) return null;

                const isSingle = recommendedCourses.length === 1;
                const gridClass = isSingle
                  ? "grid-cols-1"
                  : recommendedCourses.length === 2
                  ? "grid-cols-1 md:grid-cols-2"
                  : "grid-cols-1 md:grid-cols-3";

                return (
                  <div className="rounded-3xl bg-gradient-to-br from-primary-container/20 via-surface-container to-secondary-container/20 border border-primary/35 p-6 sm:p-8 shadow-2xl space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-white text-[11px] font-bold uppercase tracking-wider">
                          <span className="material-symbols-outlined text-[14px]">star</span>
                          {isSingle
                            ? `Curso Recomendado para tu Nivel ${report.finalCefrLevel}`
                            : `Recomendaciones para tu Nivel ${report.finalCefrLevel}`}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-on-surface">
                          {isSingle
                            ? "Tu próximo paso recomendado"
                            : "Elegí tu próximo curso según tu objetivo"}
                        </h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                          {isSingle
                            ? "Seleccionamos el curso que mejor se adapta a tu diagnóstico."
                            : "Seleccionamos una opción ideal de cada tipo de material para que puedas adquirir la que mejor se adapte a vos."}
                        </p>
                      </div>

                      {report.whatsappUrl && (
                        <a
                          href={report.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-bold border border-emerald-400/30 transition-all shrink-0"
                        >
                          <i className="fa-brands fa-whatsapp text-sm"></i>
                          <span>Asesoramiento por WhatsApp</span>
                        </a>
                      )}
                    </div>

                    <div className={`grid ${gridClass} gap-5`}>
                      {recommendedCourses.map((course) => {
                        const typeKey = String(course.audience || "estudiantes").toLowerCase();
                        const typeStyle = COURSE_TYPE_STYLES[typeKey] || {
                          label: course.audienceLabel || "Curso Recomendado",
                          icon: "auto_stories",
                          badgeClass: "bg-primary-container/25 text-primary border-primary/35",
                        };
                        const imgBroken = Boolean(failedCourseImgs[course.id]);
                        const courseWaUrl = buildCourseWhatsappUrl(
                          course,
                          report.finalCefrLevel,
                          report.cefrProfile?.name
                        );

                        return (
                          <div
                            key={`${typeKey}-${course.id}`}
                            className={`rounded-2xl bg-surface-container-low/95 border border-white/10 hover:border-primary/40 transition-all overflow-hidden flex ${
                              isSingle ? "flex-col lg:flex-row items-center gap-6 p-5" : "flex-col"
                            }`}
                          >
                            {course.coverImage && !imgBroken ? (
                              <img
                                src={course.coverImage}
                                alt={course.nombre}
                                onError={() =>
                                  setFailedCourseImgs((prev) => ({ ...prev, [course.id]: true }))
                                }
                                className={
                                  isSingle
                                    ? "w-full lg:w-56 h-44 object-cover rounded-xl border border-white/10 shrink-0"
                                    : "w-full h-40 object-cover border-b border-white/10 shrink-0"
                                }
                              />
                            ) : (
                              <div
                                className={
                                  isSingle
                                    ? "w-full lg:w-56 h-44 rounded-xl bg-gradient-to-br from-primary-container/30 via-surface-container-high to-secondary-container/30 border border-white/10 flex flex-col items-center justify-center text-primary shrink-0"
                                    : "w-full h-40 bg-gradient-to-br from-primary-container/30 via-surface-container-high to-secondary-container/30 border-b border-white/10 flex flex-col items-center justify-center text-primary shrink-0"
                                }
                              >
                                <span className="material-symbols-outlined text-[42px]">
                                  {typeStyle.icon}
                                </span>
                                <span className="text-[11px] font-bold mt-1.5 text-on-surface">
                                  {report.finalCefrLevel} • {course.audienceLabel || typeStyle.label}
                                </span>
                              </div>
                            )}

                            <div className={`flex-1 flex flex-col justify-between gap-3 ${isSingle ? "text-center lg:text-left" : "p-5"}`}>
                              <div className="space-y-2">
                                <div className={`flex flex-wrap items-center gap-1.5 ${isSingle ? "justify-center lg:justify-start" : ""}`}>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${typeStyle.badgeClass}`}
                                  >
                                    <span className="material-symbols-outlined text-[13px]">
                                      {typeStyle.icon}
                                    </span>
                                    <span>{course.audienceLabel || typeStyle.label}</span>
                                  </span>
                                  {course.subcategoria && (
                                    <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[10px] font-semibold border border-white/5 line-clamp-1">
                                      {course.subcategoria}
                                    </span>
                                  )}
                                </div>

                                <h3 className="text-base sm:text-lg font-extrabold text-on-surface leading-snug">
                                  {course.nombre}
                                </h3>

                                {course.recommendationReason && (
                                  <p className="text-xs font-semibold text-tertiary leading-relaxed">
                                    {course.recommendationReason}
                                  </p>
                                )}

                                <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-3">
                                  {course.descripcion}
                                </p>
                              </div>

                              <div className="space-y-2.5 pt-1">
                                {Number(course.precioVenta) > 0 && (
                                  <p className="text-base font-extrabold text-on-surface">
                                    ${Number(course.precioVenta).toLocaleString("en-US")}{" "}
                                    <span className="text-xs font-normal text-outline">USD</span>
                                  </p>
                                )}

                                <div className={isSingle ? "flex flex-col sm:flex-row items-center gap-2.5" : "flex flex-col gap-2"}>
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/product/${course.id}`)}
                                    className="w-full px-4 py-2.5 rounded-full bg-gradient-to-r from-primary-container to-secondary-container hover:opacity-95 text-white text-xs font-bold shadow-[0_0_20px_rgba(124,58,237,0.35)] transition-all flex items-center justify-center gap-1.5"
                                  >
                                    <span>Ver Curso e Inscribirme</span>
                                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                                  </button>

                                  {Number(course.precioVenta) > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleEnrollRecommended(course)}
                                      className="w-full px-4 py-2.5 rounded-full bg-surface-container-high hover:bg-surface-bright text-on-surface text-xs font-bold border border-white/10 transition-all flex items-center justify-center gap-1.5"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">shopping_bag</span>
                                      <span>Agregar al Carrito</span>
                                    </button>
                                  )}

                                  <a
                                    href={courseWaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full px-4 py-2 rounded-full bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 text-[11px] font-bold border border-emerald-400/25 transition-all flex items-center justify-center gap-1.5"
                                  >
                                    <i className="fa-brands fa-whatsapp text-sm"></i>
                                    <span>Consultar por WhatsApp</span>
                                  </a>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Acordeón didáctico: Revisá tus oportunidades de mejora */}
              <div className="rounded-3xl bg-surface-container-low/95 border border-white/5 p-6 sm:p-8 shadow-xl space-y-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-secondary">
                    Retroalimentación personalizada
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-on-surface mt-1">
                    Revisá tus oportunidades de mejora
                  </h2>
                </div>

                {(!report.reviewItems || report.reviewItems.length === 0) ? (
                  <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 text-center space-y-2">
                    <span className="material-symbols-outlined text-emerald-300 text-[36px]">
                      emoji_events
                    </span>
                    <p className="text-sm font-bold text-on-surface">
                      ¡Puntaje perfecto en las 15 preguntas!
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      No tuviste errores ni preguntas salteadas. Estás listo para desafíos de nivel {report.finalCefrLevel}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {report.reviewItems.map((item, idx) => {
                      const isOpen = openAccordionIdx === idx;
                      return (
                        <div
                          key={`${item.questionId}-${idx}`}
                          className="rounded-2xl bg-surface-container border border-white/5 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenAccordionIdx(isOpen ? -1 : idx)}
                            className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 hover:bg-surface-container-high/60 transition-colors"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded-md bg-primary-container/25 text-primary text-[10px] font-bold">
                                  {item.level} • {item.skillLabel}
                                </span>
                                {item.skipped && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                                    Salteada
                                  </span>
                                )}
                              </div>
                              <p className="text-xs sm:text-sm font-bold text-on-surface line-clamp-2">
                                {item.prompt}
                              </p>
                            </div>
                            <span className="material-symbols-outlined text-on-surface-variant shrink-0">
                              {isOpen ? "expand_less" : "expand_more"}
                            </span>
                          </button>

                          <AnimatePresence initial={false}>
                            {isOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.22 }}
                                className="overflow-hidden"
                              >
                                <div className="px-4 sm:px-5 pb-5 pt-1 space-y-3 border-t border-white/5">
                                  {item.contextText && (
                                    <p className="text-xs text-on-surface-variant bg-surface-container-low p-3 rounded-xl whitespace-pre-line">
                                      {item.contextText}
                                    </p>
                                  )}

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                    <div className="p-3 rounded-xl bg-error-container/20 border border-error/25">
                                      <span className="block text-[10px] font-bold uppercase text-error mb-0.5">
                                        Tu respuesta
                                      </span>
                                      <span className="font-semibold text-on-surface">
                                        {item.userAnswerText}
                                      </span>
                                    </div>
                                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
                                      <span className="block text-[10px] font-bold uppercase text-emerald-300 mb-0.5">
                                        Respuesta correcta
                                      </span>
                                      <span className="font-semibold text-on-surface">
                                        {item.correctAnswerText}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="p-3.5 rounded-xl bg-primary-container/15 border border-primary/25 text-xs text-on-surface leading-relaxed">
                                    <span className="font-bold text-primary block mb-1">
                                      💡 Regla y truco práctico:
                                    </span>
                                    {item.didacticExplanation}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Acciones finales */}
              <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => navigate("/products")}
                  className="px-6 py-3 rounded-full bg-surface-container-high hover:bg-surface-bright text-on-surface text-xs font-bold border border-white/10 transition-all"
                >
                  Explorar todos los cursos
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="px-6 py-3 rounded-full bg-transparent hover:bg-surface-container text-on-surface-variant hover:text-on-surface text-xs font-semibold border border-white/10 transition-all"
                >
                  Volver a hacer el diagnóstico
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
