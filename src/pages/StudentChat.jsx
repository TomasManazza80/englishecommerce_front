import React, { useState, useRef, useEffect, useContext, useMemo, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import Swal from "sweetalert2";
import authContext from "../store/store";
import { resolveCourseScenarios } from "../utils/courseQuestions";
import { useTutorSpeech } from "../hooks/useTutorSpeech";
import AiTutorChatPanel from "../components/AiTutorChatPanel";
import CourseQuestionEditorModal from "../components/CourseQuestionEditorModal";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3003";
const CHAT_CONTEXT_STORAGE_KEY = "bloom_student_chat_context";

function readStoredChatContext() {
  try {
    const raw = sessionStorage.getItem(CHAT_CONTEXT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStoredChatContext(ctx) {
  try {
    if (!ctx?.courseName) return;
    sessionStorage.setItem(CHAT_CONTEXT_STORAGE_KEY, JSON.stringify(ctx));
  } catch {
    // Ignore storage quota/access errors
  }
}

function findInitialIndices(scenarios, initialScIdx, initialQIdx, initialActiveQuestion, initialActiveScenario) {
  if (
    Number.isInteger(initialScIdx) &&
    initialScIdx >= 0 &&
    initialScIdx < scenarios.length
  ) {
    const sc = scenarios[initialScIdx];
    const safeQ =
      Number.isInteger(initialQIdx) && initialQIdx >= 0 && initialQIdx < (sc?.questions?.length || 0)
        ? initialQIdx
        : 0;
    return { scIdx: initialScIdx, qIdx: safeQ };
  }

  const targetQ = typeof initialActiveQuestion === "string" ? initialActiveQuestion.trim() : "";
  if (targetQ) {
    for (let sIdx = 0; sIdx < scenarios.length; sIdx++) {
      const qs = scenarios[sIdx]?.questions || [];
      const qIdx = qs.findIndex((item) => item?.q === targetQ);
      if (qIdx >= 0) return { scIdx: sIdx, qIdx };
    }
  }

  if (initialActiveScenario?.title) {
    const sIdx = scenarios.findIndex((sc) => sc.title === initialActiveScenario.title);
    if (sIdx >= 0) return { scIdx: sIdx, qIdx: 0 };
  }

  return { scIdx: 0, qIdx: 0 };
}

const StudentChat = () => {
  const authCtx = useContext(authContext);
  const location = useLocation();
  const navigate = useNavigate();

  const initialChatState = useMemo(() => {
    const fromRouter = location.state && location.state.courseName ? location.state : null;
    if (fromRouter) return fromRouter;
    return readStoredChatContext() || {};
  }, [location.state]);

  const {
    courseId = null,
    speakingActivities: initialRawActivities = [],
    courseName = "",
    courseCategory = "",
    courseLevel = "",
    courseAudience = "estudiantes",
    courseInfo = "",
    courseFiles = [],
    activeScenario: initialActiveScenario = null,
    activeQuestion: initialActiveQuestion = null,
    initialScenarioIdx = null,
    initialQuestionIdx = null,
    initialMessages = null,
    initialAutoSpeak = true,
    returnPath = "/mis-cursos"
  } = initialChatState;

  const [courseActivities, setCourseActivities] = useState(initialRawActivities);

  useEffect(() => {
    if (location.state?.courseName) {
      setCourseActivities(location.state.speakingActivities || []);
      writeStoredChatContext({
        courseId: location.state.courseId ?? null,
        courseName: location.state.courseName,
        courseCategory: location.state.courseCategory || "",
        courseLevel: location.state.courseLevel || "",
        courseAudience: location.state.courseAudience || "estudiantes",
        courseInfo: location.state.courseInfo || "",
        courseFiles: location.state.courseFiles || [],
        speakingActivities: location.state.speakingActivities || [],
        activeScenario: location.state.activeScenario || null,
        activeQuestion: location.state.activeQuestion || null,
        initialScenarioIdx: location.state.initialScenarioIdx ?? null,
        initialQuestionIdx: location.state.initialQuestionIdx ?? null,
        returnPath: location.state.returnPath || "/mis-cursos"
      });
    }
  }, [location.state]);

  const { scenarios } = useMemo(
    () =>
      resolveCourseScenarios({
        id: courseId,
        nombre: courseName || "English Speaking Practice",
        categoria: courseCategory,
        descripcion: courseInfo,
        archivos: courseFiles,
        speakingActivities: courseActivities
      }),
    [courseId, courseName, courseCategory, courseInfo, courseFiles, courseActivities]
  );

  const resolvedInitialIndices = useMemo(
    () =>
      findInitialIndices(
        scenarios,
        initialScenarioIdx,
        initialQuestionIdx,
        initialActiveQuestion,
        initialActiveScenario
      ),
    [scenarios, initialScenarioIdx, initialQuestionIdx, initialActiveQuestion, initialActiveScenario]
  );

  const [currentSc, setCurrentSc] = useState(resolvedInitialIndices.scIdx);
  const [currentQ, setCurrentQ] = useState(resolvedInitialIndices.qIdx);
  const [messages, setMessages] = useState(() =>
    Array.isArray(initialMessages) && initialMessages.length > 0 ? initialMessages : []
  );
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isAutoSpeakEnabled, setIsAutoSpeakEnabled] = useState(() =>
    typeof initialAutoSpeak === "boolean" ? initialAutoSpeak : true
  );
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [isQuestionEditorOpen, setIsQuestionEditorOpen] = useState(false);

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const accumulatedTranscriptRef = useRef("");
  const transcriptSentRef = useRef(false);

  const isAutoModeRef = useRef(isAutoMode);
  const isAutoSpeakRef = useRef(isAutoSpeakEnabled);
  const messagesRef = useRef(messages);
  const currentScRef = useRef(currentSc);
  const currentQRef = useRef(currentQ);
  const scenariosRef = useRef(scenarios);

  const token = authCtx.token || localStorage.getItem("token");

  const {
    playingDialogueIdx,
    loadingAudioIdx,
    loadingAudioStatus,
    tutorVoice,
    speakText,
    stopSpeaking,
    handleChangeTutorVoice
  } = useTutorSpeech(API_URL);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    currentScRef.current = currentSc;
  }, [currentSc]);

  useEffect(() => {
    currentQRef.current = currentQ;
  }, [currentQ]);

  useEffect(() => {
    scenariosRef.current = scenarios;
  }, [scenarios]);

  useEffect(() => {
    isAutoModeRef.current = isAutoMode;
  }, [isAutoMode]);

  useEffect(() => {
    isAutoSpeakRef.current = isAutoSpeakEnabled;
  }, [isAutoSpeakEnabled]);

  const activeScenario = scenarios[currentSc] || scenarios[0];
  const activeQuestionObj = activeScenario?.questions?.[currentQ] || activeScenario?.questions?.[0] || null;
  const canEditCourseQuestions = authCtx.role === "admin" && Boolean(courseId);

  const stopVoiceRecording = useCallback(() => {
    clearTimeout(silenceTimerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(silenceTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const handleSendInternal = useCallback(
    async (userMsg, currentMsgs) => {
      const cleanMsg = String(userMsg || "").trim();
      if (!cleanMsg || isTyping) return;
      setInput("");

      const newMessages = [...currentMsgs, { role: "user", content: cleanMsg }];
      setMessages(newMessages);
      setIsTyping(true);

      const curScenarios = scenariosRef.current;
      const sc = curScenarios[currentScRef.current] || curScenarios[0];
      const qObj = sc?.questions?.[currentQRef.current] || sc?.questions?.[0];

      try {
        const res = await axios.post(
          `${API_URL}/api/pronunciation/chat`,
          {
            history: newMessages,
            courseId,
            courseName: courseName || "General English",
            courseCategory,
            courseLevel,
            courseAudience,
            courseInfo,
            courseFiles,
            speakingActivities: curScenarios,
            activeScenario: sc
              ? {
                  num: sc.num,
                  title: sc.title,
                  topics: sc.topics,
                  hint: qObj?.hint || "",
                  vocab: qObj?.vocab || []
                }
              : null,
            activeQuestion: qObj?.q || ""
          },
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {}
          }
        );

        if (res.data?.reply) {
          const replyMsg = {
            role: "ai",
            content: res.data.reply,
            corrections: res.data.corrections || []
          };
          const updated = [...newMessages, replyMsg];
          setMessages(updated);

          if (isAutoSpeakRef.current) {
            speakText(res.data.reply, `ai-msg-${updated.length - 1}`, null, () => {
              if (isAutoModeRef.current) {
                startVoiceRecordingRef.current?.();
              }
            });
          } else if (isAutoModeRef.current) {
            startVoiceRecordingRef.current?.();
          }
        }
      } catch (err) {
        console.error("Chat error:", err);
        setMessages((prev) => [
          ...prev,
          {
            role: "ai",
            content:
              err?.response?.data?.error ||
              "Lo siento, tuve un problema al conectar con el Tutor IA. Intenta nuevamente.",
            isError: true
          }
        ]);
        if (isAutoModeRef.current) {
          startVoiceRecordingRef.current?.();
        }
      } finally {
        setIsTyping(false);
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    },
    [
      isTyping,
      courseId,
      courseName,
      courseCategory,
      courseLevel,
      courseAudience,
      courseInfo,
      courseFiles,
      token,
      speakText
    ]
  );

  const startVoiceRecordingRef = useRef(null);

  const startVoiceRecording = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      Swal.fire({
        title: "Micrófono no soportado",
        text: "Tu navegador no tiene activado el reconocimiento de voz nativo. Puedes escribir tus respuestas en el chat.",
        icon: "info",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed"
      });
      return;
    }

    try {
      clearTimeout(silenceTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore prior session stop error
        }
      }

      const rec = new SpeechRecognition();
      rec.continuous = isAutoModeRef.current;
      rec.interimResults = true;
      rec.lang = "en-US";
      accumulatedTranscriptRef.current = "";
      transcriptSentRef.current = false;

      rec.onstart = () => {
        setIsRecording(true);
      };

      rec.onresult = (event) => {
        let fullTranscript = "";
        for (let i = 0; i < event.results.length; i++) {
          fullTranscript += event.results[i][0].transcript + " ";
        }
        accumulatedTranscriptRef.current = fullTranscript.trim();

        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          const spoken = accumulatedTranscriptRef.current;
          if (spoken && !transcriptSentRef.current) {
            transcriptSentRef.current = true;
            accumulatedTranscriptRef.current = "";
            try {
              rec.stop();
            } catch {
              // Ignore stop errors
            }
            handleSendInternal(spoken, messagesRef.current);
          }
        }, 2200);
      };

      rec.onerror = (event) => {
        console.error("Speech recognition error", event.error);
        setIsRecording(false);
        clearTimeout(silenceTimerRef.current);
        if (isAutoModeRef.current && event.error !== "not-allowed" && event.error !== "service-not-allowed") {
          setTimeout(() => startVoiceRecordingRef.current?.(), 1000);
        }
      };

      rec.onend = () => {
        setIsRecording(false);
        clearTimeout(silenceTimerRef.current);
        const remaining = accumulatedTranscriptRef.current;
        if (remaining && !transcriptSentRef.current) {
          transcriptSentRef.current = true;
          accumulatedTranscriptRef.current = "";
          handleSendInternal(remaining, messagesRef.current);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (e) {
      console.error("Mic access denied or already started", e);
      setIsRecording(false);
    }
  }, [handleSendInternal]);

  useEffect(() => {
    startVoiceRecordingRef.current = startVoiceRecording;
  }, [startVoiceRecording]);

  const handleToggleVoiceInput = () => {
    if (isRecording) {
      stopVoiceRecording();
    } else {
      stopSpeaking();
      startVoiceRecording();
    }
  };

  useEffect(() => {
    if (!courseName) return;

    const hasActiveModalConversation =
      Array.isArray(initialMessages) &&
      (initialMessages.length > 1 || initialMessages.some((m) => m.role === "user"));

    if (hasActiveModalConversation) {
      return;
    }

    let cancelled = false;
    let greetingTimer = null;

    const buildDefaultGreeting = () => {
      const sc = scenariosRef.current[resolvedInitialIndices.scIdx] || scenariosRef.current[0];
      const qObj = sc?.questions?.[resolvedInitialIndices.qIdx] || sc?.questions?.[0];
      if (qObj?.q) {
        return `Hello! I am your AI Conversation Tutor for "${courseName}". Let's practice "${sc.title}":\n\n"${qObj.q}"`;
      }
      return `Hello! I am your AI Conversation Tutor for "${courseName}". How would you like to practice today? You can speak using your microphone or type your questions or responses.`;
    };

    const fetchHistory = async () => {
      try {
        const res = await axios.get(
          `${API_URL}/api/pronunciation/chat-history/${encodeURIComponent(courseName)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {}
          }
        );
        if (cancelled) return;

        if (res.data?.history && res.data.history.length > 0) {
          setMessages((prev) => (prev.some((m) => m.role === "user") ? prev : res.data.history));
          return;
        }

        const initialGreeting = buildDefaultGreeting();
        setMessages((prev) =>
          prev.some((m) => m.role === "user") ? prev : [{ role: "ai", content: initialGreeting }]
        );
        if (isAutoSpeakRef.current) {
          greetingTimer = setTimeout(() => {
            if (!cancelled) speakText(initialGreeting, "ai-msg-0");
          }, 350);
        }
      } catch (err) {
        if (cancelled) return;
        console.warn("Notice: Starting new conversation", err.message);
        const initialGreeting =
          Array.isArray(initialMessages) && initialMessages.length > 0
            ? initialMessages[0].content
            : buildDefaultGreeting();
        setMessages((prev) =>
          prev.some((m) => m.role === "user") ? prev : [{ role: "ai", content: initialGreeting }]
        );
      }
    };

    fetchHistory();

    return () => {
      cancelled = true;
      if (greetingTimer) clearTimeout(greetingTimer);
      stopSpeaking();
    };
  }, [courseName, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSelectMaterialQuestionInTutor = (scIdx, qIdx) => {
    const sc = scenarios[scIdx];
    const qObj = sc?.questions?.[qIdx];
    if (!sc || !qObj?.q) return;

    setCurrentSc(scIdx);
    setCurrentQ(qIdx);

    const promptMessage = `Let's practice "${sc.title}" (Question ${qIdx + 1}):\n\n"${qObj.q}"`;
    const nextMsgIdx = messagesRef.current.length;
    setMessages((prev) => [...prev, { role: "ai", content: promptMessage }]);
    if (isAutoSpeakRef.current) {
      speakText(promptMessage, `ai-msg-${nextMsgIdx}`);
    }

    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 80);
  };

  const handleAdvanceMaterialQuestionInTutor = () => {
    const curSc = scenarios[currentSc] || scenarios[0];
    const totalQsInSc = curSc?.questions?.length || 0;
    if (currentQ + 1 < totalQsInSc) {
      handleSelectMaterialQuestionInTutor(currentSc, currentQ + 1);
      return;
    }
    const nextSc = (currentSc + 1) % scenarios.length;
    handleSelectMaterialQuestionInTutor(nextSc, 0);
  };

  const handleSavedEditedQuestions = (cleaned) => {
    setCourseActivities(cleaned);
    setCurrentSc(0);
    setCurrentQ(0);

    writeStoredChatContext({
      courseId,
      courseName,
      courseCategory,
      courseLevel,
      courseAudience,
      courseInfo,
      courseFiles,
      speakingActivities: cleaned,
      initialScenarioIdx: 0,
      initialQuestionIdx: 0,
      returnPath
    });

    const firstSc = cleaned[0];
    const firstQ = firstSc?.questions?.[0];
    if (firstQ?.q) {
      const updatedGreeting = `I updated our practice questions for "${courseName}". Let's practice "${firstSc.title}":\n\n"${firstQ.q}"`;
      const nextMsgIdx = messagesRef.current.length;
      setMessages((prev) => [...prev, { role: "ai", content: updatedGreeting }]);
      if (isAutoSpeakRef.current) {
        speakText(updatedGreeting, `ai-msg-${nextMsgIdx}`);
      }
    }
  };

  const handleReturnToCourse = (openModal = false) => {
    stopVoiceRecording();
    stopSpeaking();

    if (returnPath === "/mis-cursos" && courseName) {
      navigate("/mis-cursos", {
        state: {
          resumeCourseId: courseId,
          resumeCourseName: courseName,
          resumeScenarioIdx: currentScRef.current,
          resumeQuestionIdx: currentQRef.current,
          resumeMessages: messagesRef.current,
          resumeAutoSpeak: isAutoSpeakRef.current,
          resumeScenarios: scenariosRef.current,
          resumeAiModal: openModal
        }
      });
      return;
    }

    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/mis-cursos");
    }
  };

  if (!courseName) {
    return (
      <div className="fixed inset-0 z-[5000] bg-surface text-on-surface flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-surface-container-low border border-white/10 rounded-3xl p-8 text-center shadow-2xl space-y-4">
          <div className="w-14 h-14 rounded-full bg-primary-container/25 border border-primary/30 text-primary flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[28px]">psychology</span>
          </div>
          <h1 className="text-lg font-bold text-on-surface">No hay una práctica activa</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            Seleccioná un curso en Mis Cursos para iniciar una sesión personalizada con el Tutor IA.
          </p>
          <button
            type="button"
            onClick={() => navigate("/mis-cursos")}
            className="px-6 py-2.5 rounded-full bg-primary-container text-white text-xs font-bold hover:brightness-110 transition-all shadow-md"
          >
            Ir a Mis Cursos
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <AiTutorChatPanel
        variant="fullscreen"
        courseName={courseName}
        scenarios={scenarios}
        currentSc={currentSc}
        currentQ={currentQ}
        activeQuestionObj={activeQuestionObj}
        messages={messages}
        input={input}
        onInputChange={setInput}
        onSend={() => handleSendInternal(input, messagesRef.current)}
        isResponding={isTyping}
        isListening={isRecording}
        onToggleVoiceInput={handleToggleVoiceInput}
        tutorVoice={tutorVoice}
        onChangeTutorVoice={handleChangeTutorVoice}
        isAutoSpeakEnabled={isAutoSpeakEnabled}
        onToggleAutoSpeak={() => {
          const next = !isAutoSpeakEnabled;
          setIsAutoSpeakEnabled(next);
          if (!next) stopSpeaking();
        }}
        playingAudioKey={playingDialogueIdx}
        loadingAudioKey={loadingAudioIdx}
        loadingAudioStatus={loadingAudioStatus}
        onSpeakMessage={(content, msgAudioKey) => speakText(content, msgAudioKey)}
        onSelectQuestion={handleSelectMaterialQuestionInTutor}
        onNextQuestion={handleAdvanceMaterialQuestionInTutor}
        canEditQuestions={canEditCourseQuestions}
        onOpenQuestionEditor={() => setIsQuestionEditorOpen(true)}
        messagesEndRef={messagesEndRef}
        onCollapse={() => handleReturnToCourse(true)}
        onBack={() => handleReturnToCourse(false)}
        onClose={() => handleReturnToCourse(false)}
        showAutoModeToggle
        isAutoMode={isAutoMode}
        onToggleAutoMode={() => {
          const nextMode = !isAutoMode;
          setIsAutoMode(nextMode);
          isAutoModeRef.current = nextMode;
          if (nextMode && !isRecording) {
            stopSpeaking();
            startVoiceRecording();
          } else if (!nextMode && isRecording) {
            stopVoiceRecording();
          }
        }}
        inputAutoFocus
      />

      <CourseQuestionEditorModal
        isOpen={isQuestionEditorOpen}
        courseId={courseId}
        courseName={courseName}
        scenarios={scenarios}
        initialScenarioIdx={currentSc}
        token={token}
        apiUrl={API_URL}
        onClose={() => setIsQuestionEditorOpen(false)}
        onSaved={handleSavedEditedQuestions}
      />
    </>
  );
};

export default StudentChat;
