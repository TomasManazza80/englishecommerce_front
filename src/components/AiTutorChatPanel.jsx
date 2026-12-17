import React from "react";
import { Link } from "react-router-dom";
import { TUTOR_VOICES } from "../utils/neuralTts";

/**
 * Shared dark-themed AI Tutor conversation interface used both in the
 * MisCursos modal (variant="modal") and the expanded fullscreen /chat view (variant="fullscreen").
 */
export default function AiTutorChatPanel({
  variant = "modal",
  courseName,
  scenarios = [],
  currentSc = 0,
  currentQ = 0,
  activeQuestionObj = null,
  messages = [],
  input = "",
  onInputChange,
  onSend,
  isResponding = false,
  isListening = false,
  onToggleVoiceInput,
  tutorVoice,
  onChangeTutorVoice,
  isAutoSpeakEnabled = true,
  onToggleAutoSpeak,
  playingAudioKey = null,
  loadingAudioKey = null,
  loadingAudioStatus = "Cargando voz...",
  onSpeakMessage,
  onSelectQuestion,
  onNextQuestion,
  canEditQuestions = false,
  onOpenQuestionEditor,
  messagesEndRef,
  expandLinkTo = "/chat",
  expandLinkState = null,
  onBeforeExpand,
  onCollapse,
  onBack,
  onClose,
  showAutoModeToggle = false,
  isAutoMode = false,
  onToggleAutoMode,
  inputAutoFocus = false
}) {
  const isFullscreen = variant === "fullscreen";
  const headerPadding = isFullscreen ? "px-4 sm:px-8 py-3.5 sm:py-4" : "px-6 py-4";
  const barPadding = isFullscreen ? "px-4 sm:px-8 py-2.5" : "px-4 sm:px-6 py-2.5";
  const bodyPadding = isFullscreen ? "p-4 sm:p-6 lg:p-8" : "p-4 sm:p-6";
  const wideWrapperClass = isFullscreen ? "max-w-6xl mx-auto w-full" : "w-full";
  const chatWrapperClass = isFullscreen ? "max-w-4xl mx-auto w-full" : "w-full";

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-[5000] bg-surface-container-low text-on-surface flex flex-col overflow-hidden font-sans antialiased selection:bg-primary-container selection:text-on-primary-container"
          : "bg-surface-container-low border border-white/10 rounded-3xl w-full max-w-2xl h-[85vh] max-h-[700px] flex flex-col shadow-2xl overflow-hidden"
      }
    >
      {/* Header */}
      <div className={`shrink-0 bg-surface-container-lowest/90 ${headerPadding} border-b border-white/10`}>
        <div className={`${wideWrapperClass} flex items-center justify-between gap-3 sm:gap-4`}>
          <div className="flex items-center gap-3 min-w-0">
            {isFullscreen && onBack && (
              <button
                type="button"
                onClick={onBack}
                title="Volver"
                aria-label="Volver"
                className="w-9 h-9 rounded-full bg-surface-container-high border border-white/10 text-on-surface-variant hover:text-white hover:bg-surface-container-highest flex items-center justify-center transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              </button>
            )}
            <div className="w-10 h-10 rounded-full bg-primary-container text-white flex items-center justify-center shrink-0 shadow-md">
              <span className="material-symbols-outlined text-[22px]">psychology</span>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-bold text-on-surface truncate">
                  Tutor IA • {courseName || "Práctica Oral"}
                </span>
                <span className="w-2 h-2 rounded-full bg-secondary animate-pulse shrink-0"></span>
              </div>
              <span className="text-[11px] text-on-surface-variant truncate">
                Powered by Google Gemini • Voz Neural Humana HD
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <select
              value={tutorVoice}
              onChange={(e) => onChangeTutorVoice?.(e.target.value)}
              aria-label="Seleccionar voz del Tutor IA"
              title="Elegir voz humana del Tutor IA"
              className={`${
                isFullscreen ? "max-w-[130px] sm:max-w-none" : "hidden sm:block"
              } h-8 px-2.5 rounded-full bg-surface-container-high border border-white/10 text-[11px] font-medium text-on-surface outline-none focus:border-primary/50 cursor-pointer`}
            >
              {TUTOR_VOICES.map((v) => (
                <option key={v.id} value={v.id} className="bg-[#1b1528] text-white">
                  {v.label}
                </option>
              ))}
            </select>

            {showAutoModeToggle && onToggleAutoMode && (
              <button
                type="button"
                onClick={onToggleAutoMode}
                title={isAutoMode ? "Modo manos libres activado" : "Activar modo manos libres continuo"}
                aria-pressed={isAutoMode}
                className={`h-8 px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold border transition-colors ${
                  isAutoMode
                    ? "bg-primary/20 border-primary/40 text-primary"
                    : "bg-surface-container-high border-white/10 text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px]">headphones</span>
                <span className="hidden md:inline">{isAutoMode ? "Auto: ON" : "Auto: OFF"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleAutoSpeak}
              title={isAutoSpeakEnabled ? "Silenciar lectura automática" : "Activar lectura automática"}
              aria-label={isAutoSpeakEnabled ? "Silenciar lectura automática" : "Activar lectura automática"}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                isAutoSpeakEnabled
                  ? "bg-primary/20 text-primary hover:bg-primary/30"
                  : "bg-surface-container-high text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isAutoSpeakEnabled ? "volume_up" : "volume_off"}
              </span>
            </button>

            {isFullscreen ? (
              onCollapse && (
                <button
                  type="button"
                  onClick={onCollapse}
                  title="Salir de pantalla completa"
                  aria-label="Salir de pantalla completa"
                  className="w-8 h-8 rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">close_fullscreen</span>
                </button>
              )
            ) : (
              <Link
                to={expandLinkTo}
                state={expandLinkState}
                onClick={onBeforeExpand}
                title="Abrir en pantalla completa"
                aria-label="Abrir en pantalla completa"
                className="w-8 h-8 rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">open_in_full</span>
              </Link>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="Cerrar"
                aria-label="Cerrar"
                className="w-8 h-8 rounded-full bg-surface-container-high text-on-surface-variant hover:text-white hover:bg-surface-container-highest flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Preguntas del Material (Selector rápido + Edición Admin) */}
      {scenarios.length > 0 && (
        <div className={`shrink-0 bg-surface-container/80 ${barPadding} border-b border-white/10`}>
          <div className={`${wideWrapperClass} flex flex-col gap-1.5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-secondary shrink-0">
                  Pregunta del material:
                </span>
                <select
                  value={`${currentSc}:${currentQ}`}
                  onChange={(e) => {
                    const [sIdx, qIdx] = e.target.value.split(":").map(Number);
                    onSelectQuestion?.(sIdx, qIdx);
                  }}
                  aria-label="Seleccionar pregunta del material"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-surface-container-lowest border border-white/10 text-xs text-on-surface outline-none focus:border-primary/50 truncate cursor-pointer"
                >
                  {scenarios.map((scItem, sIdx) =>
                    (scItem.questions || []).map((qItem, qIdx) => (
                      <option
                        key={`${sIdx}:${qIdx}`}
                        value={`${sIdx}:${qIdx}`}
                        className="bg-[#1b1528] text-white"
                      >
                        {scItem.num || sIdx + 1}.{qIdx + 1} · {scItem.title} — {qItem.q}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="h-8 px-3 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                  title="Practicar la siguiente pregunta del material"
                >
                  <span>Siguiente</span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </button>
                {canEditQuestions && (
                  <button
                    type="button"
                    onClick={onOpenQuestionEditor}
                    className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    title="Editar preguntas del material como administrador"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[14px]">edit</span>
                    <span>Editar</span>
                  </button>
                )}
              </div>
            </div>

            {activeQuestionObj?.hint && (
              <p className={`text-[11px] text-on-surface-variant ${isFullscreen ? "line-clamp-2 sm:truncate" : "truncate"}`}>
                <span className="text-primary font-semibold">Tip:</span> {activeQuestionObj.hint}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Chat Messages Body */}
      <div data-lenis-prevent className={`flex-1 min-h-0 overflow-y-auto cart-modal-scroll ${bodyPadding}`}>
        <div className={`${chatWrapperClass} flex flex-col gap-4`}>
          {messages.map((msg, idx) => {
            const isAi = msg.role === "ai";
            const msgAudioKey = `ai-msg-${idx}`;
            const isLoadingThis = loadingAudioKey === msgAudioKey;
            const isPlayingThis = playingAudioKey === msgAudioKey;

            return (
              <div
                key={idx}
                className={`flex flex-col ${isAi ? "items-start" : "items-end"} gap-1.5 max-w-[85%] ${
                  isAi ? "self-start" : "self-end"
                }`}
              >
                <div className="flex items-center gap-2 text-[10px] text-outline px-1">
                  <span>{isAi ? "Tutor IA" : "Tú"}</span>
                  {isAi && !msg.isError && (
                    <button
                      type="button"
                      onClick={() => onSpeakMessage?.(msg.content, msgAudioKey)}
                      title={isPlayingThis ? "Detener audio" : "Escuchar pronunciación con voz humana HD"}
                      className={`transition-colors flex items-center gap-1 ${
                        isPlayingThis || isLoadingThis
                          ? "text-primary font-semibold"
                          : "hover:text-primary"
                      }`}
                    >
                      <span aria-hidden="true" className={`material-symbols-outlined text-[14px] ${isLoadingThis ? "animate-pulse" : ""}`}>
                        {isPlayingThis ? "stop_circle" : isLoadingThis ? "graphic_eq" : "volume_up"}
                      </span>
                      <span>
                        {isLoadingThis ? loadingAudioStatus : isPlayingThis ? "Detener" : "Escuchar"}
                      </span>
                    </button>
                  )}
                </div>

                <div
                  className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    isAi
                      ? msg.isError
                        ? "bg-error-container/30 text-error border border-error/30 rounded-tl-sm"
                        : "bg-surface-container text-on-surface border border-white/5 rounded-tl-sm"
                      : "bg-primary-container text-white rounded-tr-sm shadow-md"
                  }`}
                >
                  {msg.content}
                </div>

                {msg.corrections && msg.corrections.length > 0 && (
                  <div className="mt-1 w-full bg-surface-container-lowest/80 border border-secondary/20 rounded-xl p-3 flex flex-col gap-2 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-secondary flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
                      Corrección y Recomendación:
                    </span>
                    {msg.corrections.map((corr, cIdx) => (
                      <div key={cIdx} className="flex flex-col gap-1 text-[11px]">
                        {corr.incorrect && (
                          <div className="text-error flex items-start gap-1">
                            <span className="shrink-0">✕</span>
                            <span className="line-through">{corr.incorrect}</span>
                          </div>
                        )}
                        {corr.correct && (
                          <div className="text-emerald-400 font-bold flex items-start gap-1">
                            <span className="shrink-0">✓</span>
                            <span>{corr.correct}</span>
                          </div>
                        )}
                        {corr.explanation && (
                          <p className="text-on-surface-variant italic mt-0.5">{corr.explanation}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {isResponding && (
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-surface-container text-on-surface-variant text-xs w-fit border border-white/5 self-start">
              <span className="w-2 h-2 rounded-full bg-primary animate-ping"></span>
              <span>El tutor IA está formulando la respuesta...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Area */}
      <div className="shrink-0 p-3 sm:p-4 bg-surface-container-lowest border-t border-white/10">
        <div className={`${chatWrapperClass} flex items-center gap-2`}>
          <button
            type="button"
            onClick={onToggleVoiceInput}
            title={isListening ? "Detener grabación" : "Hablar con micrófono"}
            aria-label={isListening ? "Detener grabación" : "Hablar con micrófono"}
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all ${
              isListening
                ? "bg-error text-white animate-pulse shadow-[0_0_16px_rgba(239,68,68,0.6)]"
                : "bg-surface-container-high hover:bg-surface-container-highest text-primary"
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">
              {isListening ? "mic_off" : "mic"}
            </span>
          </button>

          <input
            type="text"
            value={input}
            autoFocus={inputAutoFocus}
            onChange={(e) => onInputChange?.(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend?.();
              }
            }}
            placeholder={
              isListening
                ? "Escuchando tu voz... habla en inglés"
                : "Escribe tu respuesta o presiona el micro para hablar..."
            }
            className="flex-1 bg-surface-container text-on-surface text-xs sm:text-sm rounded-full px-4 py-2.5 outline-none placeholder:text-outline border border-white/5 focus:border-primary/50 transition-colors"
          />

          <button
            type="button"
            onClick={() => onSend?.()}
            disabled={!input.trim() || isResponding}
            aria-label="Enviar mensaje"
            className="w-11 h-11 rounded-full bg-primary-container disabled:opacity-40 text-white flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-all shadow-md"
          >
            <span className="material-symbols-outlined text-[18px]">send</span>
          </button>
        </div>
      </div>
    </div>
  );
}
