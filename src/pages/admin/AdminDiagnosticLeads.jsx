import React, { useState, useEffect, useMemo, useCallback } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import {
  FiUsers,
  FiSearch,
  FiRefreshCw,
  FiCheckCircle,
  FiClock,
  FiMail,
  FiPhone,
  FiExternalLink,
  FiAward,
} from "react-icons/fi";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3003";

const LEVEL_BADGE_STYLES = {
  A1: "bg-slate-100 text-slate-700 border-slate-200",
  A2: "bg-sky-50 text-sky-700 border-sky-200",
  B1: "bg-violet-50 text-violet-700 border-violet-200",
  B2: "bg-indigo-50 text-indigo-700 border-indigo-200",
  C1: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function AdminDiagnosticLeads() {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [levelFilter, setLevelFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const fetchAttempts = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(`${API_URL}/api/admin/diagnostic/attempts`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setAttempts(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Error fetching diagnostic leads:", err);
      Swal.fire({
        icon: "error",
        title: "Error de autorización o conexión",
        text: err.response?.data?.error || "No se pudo cargar el listado de diagnósticos.",
        background: "#19191B",
        color: "#FFFFFF",
        confirmButtonColor: "#7C3AED",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAttempts();
  }, [fetchAttempts]);

  const filteredAttempts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return attempts.filter((item) => {
      if (levelFilter !== "ALL" && item.finalCefrLevel !== levelFilter) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(item.leadName || "").toLowerCase().includes(q) ||
        String(item.leadEmail || "").toLowerCase().includes(q) ||
        String(item.recommendedCourse?.nombre || "").toLowerCase().includes(q) ||
        (Array.isArray(item.recommendedCourses) &&
          item.recommendedCourses.some((c) => String(c.nombre || "").toLowerCase().includes(q)))
      );
    });
  }, [attempts, searchTerm, levelFilter, statusFilter]);

  const stats = useMemo(() => {
    const completed = attempts.filter((a) => a.status === "completed");
    const withLeads = completed.filter((a) => a.leadEmail && a.leadEmail !== "Sin email");
    return {
      total: attempts.length,
      completed: completed.length,
      leads: withLeads.length,
      inProgress: attempts.filter((a) => a.status === "in_progress").length,
    };
  }, [attempts]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-900">
            Leads del Test de Diagnóstico Adaptativo
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Seguimiento comercial de visitantes evaluados, su nivel MCER y el curso recomendado automáticamente.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAttempts}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E4E4DF] text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-all shadow-2xs self-start sm:self-auto"
        >
          <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#EAEAE5] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-neutral-400 block">Intentos Totales</span>
          <span className="text-2xl font-bold text-neutral-900 mt-1 block">{stats.total}</span>
        </div>
        <div className="bg-white border border-[#EAEAE5] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-neutral-400 block">Tests Completados</span>
          <span className="text-2xl font-bold text-emerald-600 mt-1 block">{stats.completed}</span>
        </div>
        <div className="bg-white border border-[#EAEAE5] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-neutral-400 block">Leads Calificados</span>
          <span className="text-2xl font-bold text-violet-600 mt-1 block">{stats.leads}</span>
        </div>
        <div className="bg-white border border-[#EAEAE5] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-neutral-400 block">En Progreso</span>
          <span className="text-2xl font-bold text-amber-600 mt-1 block">{stats.inProgress}</span>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white border border-[#EAEAE5] rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <FiSearch className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre, email o curso recomendado..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F8F8F5] border border-[#E4E4DF] text-xs text-neutral-900 focus:outline-none focus:border-violet-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F8F8F5] border border-[#E4E4DF] text-xs font-medium text-neutral-700 focus:outline-none"
          >
            <option value="ALL">Todos los niveles</option>
            {["A1", "A2", "B1", "B2", "C1"].map((lvl) => (
              <option key={lvl} value={lvl}>
                Nivel {lvl}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F8F8F5] border border-[#E4E4DF] text-xs font-medium text-neutral-700 focus:outline-none"
          >
            <option value="ALL">Todos los estados</option>
            <option value="completed">Completados</option>
            <option value="in_progress">En progreso</option>
          </select>
        </div>
      </div>

      {/* Tabla */}
      <div className="bg-white border border-[#EAEAE5] rounded-2xl overflow-hidden shadow-2xs">
        {loading ? (
          <div className="p-10 text-center text-xs text-neutral-500">
            Cargando leads del diagnóstico...
          </div>
        ) : filteredAttempts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FiUsers className="w-8 h-8 text-neutral-300 mx-auto" />
            <p className="text-sm font-semibold text-neutral-700">
              No hay diagnósticos que coincidan con el filtro
            </p>
            <p className="text-xs text-neutral-400">
              Cuando los visitantes completen el test en /test-de-nivel aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F8F5] border-b border-[#EAEAE5] text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Lead / Visitante</th>
                  <th className="py-3 px-4">Nivel MCER</th>
                  <th className="py-3 px-4">Desempeño</th>
                  <th className="py-3 px-4">Cursos Recomendados</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4 text-right">Contacto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0EB] text-xs">
                {filteredAttempts.map((item) => {
                  const badgeClass =
                    LEVEL_BADGE_STYLES[item.finalCefrLevel] || LEVEL_BADGE_STYLES.B1;
                  const waClean = String(item.leadWhatsapp || "").replace(/\D/g, "");
                  const recCourses =
                    Array.isArray(item.recommendedCourses) && item.recommendedCourses.length > 0
                      ? item.recommendedCourses
                      : item.recommendedCourse
                      ? [item.recommendedCourse]
                      : [];
                  const waCourseSummary =
                    recCourses.length > 0
                      ? recCourses.map((c) => c.nombre).join(", ")
                      : "nuestros cursos";
                  const waMessage = encodeURIComponent(
                    `Hola ${item.leadName || ""}! Vi tu resultado ${item.finalCefrLevel} en el test de inglés de English Bloom y quería asesorarte sobre ${waCourseSummary}.`
                  );

                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F6] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-neutral-900">{item.leadName}</div>
                        <div className="text-[11px] text-neutral-500 flex items-center gap-1 mt-0.5">
                          <FiMail className="w-3 h-3" />
                          <span>{item.leadEmail}</span>
                        </div>
                        {item.leadWhatsapp && (
                          <div className="text-[11px] text-emerald-700 flex items-center gap-1 mt-0.5">
                            <FiPhone className="w-3 h-3" />
                            <span>{item.leadWhatsapp}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass}`}
                        >
                          <FiAward className="w-3 h-3" />
                          {item.finalCefrLevel} ({Number(item.currentEstimatedScore || 0).toFixed(2)})
                        </span>
                        <div className="text-[10px] text-neutral-400 mt-1 capitalize">
                          Inicial: {item.selfAssessedLevel}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-neutral-800">
                          {item.correctCount}/{item.answeredCount} aciertos
                        </div>
                        {item.skillScores && Object.keys(item.skillScores).length > 0 && (
                          <div className="text-[10px] text-neutral-500 mt-0.5">
                            G:{item.skillScores.grammar?.percentage ?? "-"}% · V:
                            {item.skillScores.vocabulary?.percentage ?? "-"}% · R:
                            {item.skillScores.reading?.percentage ?? "-"}% · L:
                            {item.skillScores.listening?.percentage ?? "-"}%
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-[260px]">
                        {recCourses.length > 0 ? (
                          <div className="space-y-1">
                            {recCourses.map((course, idx) => (
                              <div key={`${item.id}-rec-${course.id || idx}`} className="flex items-start gap-1.5">
                                {course.audienceLabel && (
                                  <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-semibold shrink-0">
                                    {course.audienceLabel}
                                  </span>
                                )}
                                <span className="font-medium text-neutral-800 line-clamp-1">
                                  {course.nombre}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="font-medium text-neutral-400">Sin curso asignado</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {item.status === "completed" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <FiCheckCircle className="w-3 h-3" />
                            Completado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <FiClock className="w-3 h-3" />
                            En progreso
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-neutral-500 whitespace-nowrap">
                        {new Date(item.completedAt || item.createdAt).toLocaleString("es-AR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        {waClean ? (
                          <a
                            href={`https://wa.me/${waClean}?text=${waMessage}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-[11px] border border-emerald-200 transition-colors"
                          >
                            WhatsApp
                            <FiExternalLink className="w-3 h-3" />
                          </a>
                        ) : item.leadEmail && item.leadEmail !== "Sin email" ? (
                          <a
                            href={`mailto:${item.leadEmail}?subject=${encodeURIComponent(
                              `Tu resultado ${item.finalCefrLevel} en English Bloom`
                            )}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 font-semibold text-[11px] border border-violet-200 transition-colors"
                          >
                            Email
                            <FiExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-neutral-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
