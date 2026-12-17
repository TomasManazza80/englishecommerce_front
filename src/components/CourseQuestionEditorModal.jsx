import React, { useState, useEffect } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import Swal from "sweetalert2";

/**
 * Admin modal to edit scenarios, material questions, hints, and key vocabulary
 * for a course, persisting via PUT /products/:id.
 */
export default function CourseQuestionEditorModal({
  isOpen,
  courseId,
  courseName,
  scenarios,
  initialScenarioIdx = 0,
  token,
  apiUrl,
  onClose,
  onSaved
}) {
  const [editingScenarios, setEditingScenarios] = useState([]);
  const [editorScenarioIdx, setEditorScenarioIdx] = useState(0);
  const [editorQuestionIdx, setEditorQuestionIdx] = useState(0);
  const [savingQuestions, setSavingQuestions] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const cloned = JSON.parse(JSON.stringify(scenarios || []));
    setEditingScenarios(cloned);
    setEditorScenarioIdx(Math.min(initialScenarioIdx || 0, Math.max(0, cloned.length - 1)));
    setEditorQuestionIdx(0);
  }, [isOpen, scenarios, initialScenarioIdx]);

  const handleSaveEditedQuestions = async () => {
    if (!courseId || savingQuestions) return;

    const cleaned = (editingScenarios || [])
      .map((sc, sIdx) => ({
        num: String(sIdx + 1).padStart(2, "0"),
        emoji: String(sc.emoji || "🗣️").trim() || "🗣️",
        title: String(sc.title || `Scenario ${sIdx + 1}`).trim(),
        topics: Array.isArray(sc.topics)
          ? sc.topics.map((t) => String(t).trim()).filter(Boolean)
          : [],
        questions: (Array.isArray(sc.questions) ? sc.questions : [])
          .map((qItem) => ({
            q: String(qItem?.q || "").trim(),
            hint:
              String(qItem?.hint || "").trim() ||
              "Use complete sentences and clear pronunciation.",
            vocab: Array.isArray(qItem?.vocab)
              ? qItem.vocab.map((v) => String(v).trim()).filter(Boolean)
              : []
          }))
          .filter((qItem) => qItem.q.length > 0)
      }))
      .filter((sc) => sc.title && sc.questions.length > 0);

    if (cleaned.length === 0) {
      Swal.fire({
        icon: "warning",
        title: "Agrega al menos una pregunta",
        text: "Cada escenario guardado debe tener título y al menos una pregunta en inglés.",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed"
      });
      return;
    }

    setSavingQuestions(true);
    try {
      await axios.put(
        `${apiUrl}/products/${courseId}`,
        { speakingActivities: cleaned },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }
      );

      onSaved?.(cleaned);
      onClose?.();

      Swal.fire({
        icon: "success",
        title: "Preguntas guardadas",
        text: `Se actualizaron ${cleaned.length} escenario(s) para "${courseName}".`,
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed",
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      console.error("Error guardando preguntas del curso:", err);
      Swal.fire({
        icon: "error",
        title: "No se pudieron guardar las preguntas",
        text: err.response?.data?.error || err.message || "Intenta nuevamente.",
        background: "#1e192b",
        color: "#e8def9",
        confirmButtonColor: "#7c3aed"
      });
    } finally {
      setSavingQuestions(false);
    }
  };

  const curSc = editingScenarios[editorScenarioIdx] || editingScenarios[0];
  const curQ = curSc?.questions?.[editorQuestionIdx] || curSc?.questions?.[0];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[7000] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            initial={{ scale: 0.96, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 16 }}
            className="bg-surface-container-low border border-white/10 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="bg-surface-container-lowest/90 px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-widest text-secondary block">
                  Modo Administrador
                </span>
                <h3 className="text-base font-bold text-on-surface truncate">
                  Editar Preguntas del Material • {courseName}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-surface-container-high text-on-surface-variant hover:text-white flex items-center justify-center transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div data-lenis-prevent className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Escenarios */}
              <div className="md:col-span-4 flex flex-col gap-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Escenarios ({editingScenarios.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = editingScenarios.length;
                      setEditingScenarios((prev) => [
                        ...prev,
                        {
                          num: String(nextIdx + 1).padStart(2, "0"),
                          emoji: "💬",
                          title: `${courseName || "Material"} — Escenario ${nextIdx + 1}`,
                          topics: ["speaking", "vocabulary"],
                          questions: [
                            {
                              q: "",
                              hint: "Use complete sentences and clear pronunciation.",
                              vocab: []
                            }
                          ]
                        }
                      ]);
                      setEditorScenarioIdx(nextIdx);
                      setEditorQuestionIdx(0);
                    }}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    + Nuevo
                  </button>
                </div>

                <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-1">
                  {editingScenarios.map((scItem, sIdx) => (
                    <div
                      key={sIdx}
                      onClick={() => {
                        setEditorScenarioIdx(sIdx);
                        setEditorQuestionIdx(0);
                      }}
                      className={`p-3 rounded-2xl border cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                        sIdx === editorScenarioIdx
                          ? "bg-primary-container/25 border-primary text-white"
                          : "bg-surface-container border-white/5 text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span>{scItem.emoji || "🗣️"}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            {scItem.title || `Escenario ${sIdx + 1}`}
                          </p>
                          <p className="text-[10px] opacity-75">
                            {scItem.questions?.length || 0} pregunta(s)
                          </p>
                        </div>
                      </div>
                      {editingScenarios.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingScenarios((prev) => prev.filter((_, i) => i !== sIdx));
                            setEditorScenarioIdx(0);
                            setEditorQuestionIdx(0);
                          }}
                          className="text-xs text-error/80 hover:text-error px-1.5"
                          title="Eliminar escenario"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Preguntas del escenario seleccionado */}
              {curSc && (
                <div className="md:col-span-8 bg-surface-container rounded-2xl p-4 border border-white/10 flex flex-col gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[10px] uppercase tracking-wider text-on-surface-variant font-bold block mb-1">
                        Emoji
                      </label>
                      <input
                        type="text"
                        value={curSc.emoji || "🗣️"}
                        onChange={(e) =>
                          setEditingScenarios((prev) =>
                            prev.map((item, i) =>
                              i === editorScenarioIdx ? { ...item, emoji: e.target.value } : item
                            )
                          )
                        }
                        className="w-full h-9 px-2 rounded-xl bg-surface-container-lowest border border-white/10 text-center text-sm text-white"
                      />
                    </div>
                    <div className="sm:col-span-10">
                      <label className="text-[10px] uppercase tracking-wider text-on-surface-variant font-bold block mb-1">
                        Título del Escenario
                      </label>
                      <input
                        type="text"
                        value={curSc.title || ""}
                        onChange={(e) =>
                          setEditingScenarios((prev) =>
                            prev.map((item, i) =>
                              i === editorScenarioIdx ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        className="w-full h-9 px-3 rounded-xl bg-surface-container-lowest border border-white/10 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(curSc.questions || []).map((_, qIdx) => (
                        <button
                          key={qIdx}
                          type="button"
                          onClick={() => setEditorQuestionIdx(qIdx)}
                          className={`h-8 px-3 rounded-xl text-xs font-semibold transition-colors ${
                            qIdx === editorQuestionIdx
                              ? "bg-primary-container text-white"
                              : "bg-surface-container-lowest text-on-surface-variant border border-white/10"
                          }`}
                        >
                          Pregunta {qIdx + 1}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const nextQIdx = (curSc.questions || []).length;
                          setEditingScenarios((prev) =>
                            prev.map((item, i) =>
                              i === editorScenarioIdx
                                ? {
                                    ...item,
                                    questions: [
                                      ...(item.questions || []),
                                      {
                                        q: "",
                                        hint: "Use complete sentences and clear pronunciation.",
                                        vocab: []
                                      }
                                    ]
                                  }
                                : item
                            )
                          );
                          setEditorQuestionIdx(nextQIdx);
                        }}
                        className="h-8 px-3 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
                      >
                        + Pregunta
                      </button>
                    </div>

                    {(curSc.questions || []).length > 1 && curQ && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingScenarios((prev) =>
                            prev.map((item, i) =>
                              i === editorScenarioIdx
                                ? {
                                    ...item,
                                    questions: item.questions.filter((_, qi) => qi !== editorQuestionIdx)
                                  }
                                : item
                            )
                          );
                          setEditorQuestionIdx(0);
                        }}
                        className="text-xs text-error hover:underline"
                      >
                        Eliminar pregunta
                      </button>
                    )}
                  </div>

                  {curQ && (
                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] uppercase tracking-wider text-on-surface-variant font-bold block mb-1">
                          Pregunta en Inglés (relacionada al material)
                        </label>
                        <textarea
                          rows={3}
                          value={curQ.q || ""}
                          placeholder="Escribe la pregunta en inglés sobre este material..."
                          onChange={(e) =>
                            setEditingScenarios((prev) =>
                              prev.map((item, i) =>
                                i === editorScenarioIdx
                                  ? {
                                      ...item,
                                      questions: item.questions.map((qObj, qi) =>
                                        qi === editorQuestionIdx ? { ...qObj, q: e.target.value } : qObj
                                      )
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full p-3 rounded-xl bg-surface-container-lowest border border-white/10 text-xs text-white placeholder:text-outline"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase tracking-wider text-on-surface-variant font-bold block mb-1">
                          Sugerencia / Hint para el Estudiante
                        </label>
                        <input
                          type="text"
                          value={curQ.hint || ""}
                          onChange={(e) =>
                            setEditingScenarios((prev) =>
                              prev.map((item, i) =>
                                i === editorScenarioIdx
                                  ? {
                                      ...item,
                                      questions: item.questions.map((qObj, qi) =>
                                        qi === editorQuestionIdx ? { ...qObj, hint: e.target.value } : qObj
                                      )
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full h-9 px-3 rounded-xl bg-surface-container-lowest border border-white/10 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] uppercase tracking-wider text-on-surface-variant font-bold block mb-1">
                          Vocabulario Clave (separado por comas)
                        </label>
                        <input
                          type="text"
                          value={Array.isArray(curQ.vocab) ? curQ.vocab.join(", ") : ""}
                          onChange={(e) =>
                            setEditingScenarios((prev) =>
                              prev.map((item, i) =>
                                i === editorScenarioIdx
                                  ? {
                                      ...item,
                                      questions: item.questions.map((qObj, qi) =>
                                        qi === editorQuestionIdx
                                          ? {
                                              ...qObj,
                                              vocab: e.target.value
                                                .split(",")
                                                .map((v) => v.trim())
                                                .filter(Boolean)
                                            }
                                          : qObj
                                      )
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full h-9 px-3 rounded-xl bg-surface-container-lowest border border-white/10 text-xs text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="bg-surface-container-lowest/90 px-6 py-4 border-t border-white/10 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface-variant hover:text-white transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingQuestions}
                onClick={handleSaveEditedQuestions}
                className="px-5 py-2 rounded-full bg-primary-container text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 transition-all"
              >
                {savingQuestions ? "Guardando..." : "Guardar Preguntas del Material"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
