import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import Swal from "sweetalert2";
import {
  FiGrid,
  FiSave,
  FiRotateCcw,
  FiArrowUp,
  FiArrowDown,
  FiArrowLeft,
  FiArrowRight,
  FiEye,
  FiEyeOff,
  FiLayers,
  FiExternalLink,
  FiMove,
  FiLoader,
  FiAlertCircle,
  FiCheckCircle
} from "react-icons/fi";
import HomeCategoryManagerModal from "./HomeCategoryManagerModal";
import {
  DEFAULT_HOME_CATEGORIES,
  resolveCourseHomeCategorySlug,
  resolveSectionDesktopCols,
  sortCoursesForHomeGrid
} from "../../utils/homeCategoryUtils";
import { formatCourseLevelShort } from "../../utils/englishLevels";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3003";

const DESKTOP_GRID_CLASS = {
  2: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-1 sm:grid-cols-3 lg:grid-cols-5"
};

const LAYOUT_OPTIONS = [
  { value: "student", label: "Tarjetas completas" },
  { value: "teacher", label: "Tarjetas compactas" },
  { value: "reading", label: "Tarjetas de lectura" }
];

const getThumbnail = (course) => {
  if (Array.isArray(course?.imagenes) && course.imagenes.length > 0) {
    const first = course.imagenes[0];
    if (typeof first === "string" && first.trim()) return first;
    if (first?.url || first?.src) return first.url || first.src;
  }
  return null;
};

const getPriceText = (course) => {
  const raw = course?.variantes?.[0]?.precioAlPublico ?? course?.precioVenta ?? course?.precio;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return "Consultar";
  return `$${num.toLocaleString("es-AR")} ARS`;
};

const buildOrganizedState = (rawProducts = [], rawCategories = []) => {
  const categories = (
    Array.isArray(rawCategories) && rawCategories.length > 0
      ? rawCategories
      : DEFAULT_HOME_CATEGORIES
  )
    .map((c, idx) => ({
      ...c,
      sortOrder: Number.isFinite(Number(c.sortOrder)) ? Number(c.sortOrder) : idx + 1,
      gridCols:
        c.gridCols !== null && c.gridCols !== undefined && Number(c.gridCols) >= 2
          ? Number(c.gridCols)
          : null,
      layoutStyle: c.layoutStyle || "student",
      isActive: c.isActive !== undefined ? Boolean(c.isActive) : true
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || Number(a.id || 0) - Number(b.id || 0));

  const validCourses = (Array.isArray(rawProducts) ? rawProducts : []).filter(
    (p) => p?.nombre && !String(p.nombre).toLowerCase().includes("impresora")
  );
  const infoproductos = validCourses.filter((p) => p.esInfoproducto);
  const pool = infoproductos.length > 0 ? infoproductos : validCourses;

  const grouped = {};
  categories.forEach((cat) => {
    grouped[cat.slug] = [];
  });
  const hidden = [];

  sortCoursesForHomeGrid(pool).forEach((course) => {
    const slug = resolveCourseHomeCategorySlug(course, categories);
    const normalized = {
      ...course,
      audience: slug,
      showInHome: course.showInHome !== false,
      homeOrder: Number.isFinite(Number(course.homeOrder)) ? Number(course.homeOrder) : 0
    };
    if (!normalized.showInHome) {
      hidden.push(normalized);
    } else {
      if (!grouped[slug]) grouped[slug] = [];
      grouped[slug].push(normalized);
    }
  });

  // Normalize sequential 0..n indices inside each section so moves are predictable
  Object.keys(grouped).forEach((slug) => {
    grouped[slug] = grouped[slug].map((item, idx) => ({ ...item, homeOrder: idx }));
  });

  return { categories, grouped, hidden };
};

const HomeGridOrganizer = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [rawProducts, setRawProducts] = useState([]);
  const [rawCategories, setRawCategories] = useState([]);

  const [categories, setCategories] = useState([]);
  const [groupedCourses, setGroupedCourses] = useState({});
  const [hiddenCourses, setHiddenCourses] = useState([]);
  const [isDirty, setIsDirty] = useState(false);

  const [dragState, setDragState] = useState(null); // { courseId, fromSlug }
  const [dragOverTarget, setDragOverTarget] = useState(null); // { slug, courseId? }
  const [showCatModal, setShowCatModal] = useState(false);

  const applyFromRaw = useCallback((prods, cats) => {
    const organized = buildOrganizedState(prods, cats);
    setCategories(organized.categories);
    setGroupedCourses(organized.grouped);
    setHiddenCourses(organized.hidden);
    setIsDirty(false);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [prodRes, catRes] = await Promise.all([
        axios.get(`${API_URL}/products`),
        axios.get(`${API_URL}/api/home-categories?includeInactive=true`)
      ]);
      const prods = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products || [];
      const cats = Array.isArray(catRes.data) ? catRes.data : [];
      setRawProducts(prods);
      setRawCategories(cats);
      applyFromRaw(prods, cats);
    } catch (err) {
      console.error("Error cargando organizador de grilla:", err);
      setError("No se pudieron cargar los cursos y secciones del Inicio.");
    } finally {
      setLoading(false);
    }
  }, [applyFromRaw]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const countsBySlug = useMemo(() => {
    const counts = {};
    categories.forEach((c) => {
      counts[c.slug] = (groupedCourses[c.slug] || []).length;
    });
    return counts;
  }, [categories, groupedCourses]);

  const totalVisibleCourses = useMemo(
    () =>
      Object.values(groupedCourses).reduce(
        (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
        0
      ),
    [groupedCourses]
  );

  // Move a course within the same section by delta (-1 or +1)
  const handleStepCourse = (slug, index, delta) => {
    setGroupedCourses((prev) => {
      const list = [...(prev[slug] || [])];
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= list.length) return prev;
      const [moved] = list.splice(index, 1);
      list.splice(nextIndex, 0, moved);
      return {
        ...prev,
        [slug]: list.map((c, idx) => ({ ...c, homeOrder: idx }))
      };
    });
    setIsDirty(true);
  };

  // Move a course to a target section and optional target card index
  const handleMoveCourse = (courseId, fromSlug, toSlug, insertIndex = null) => {
    if (!courseId || !toSlug) return;
    setGroupedCourses((prev) => {
      const next = { ...prev };
      const sourceList = [...(next[fromSlug] || [])];
      const fromIdx = sourceList.findIndex((c) => c.id === courseId);
      if (fromIdx === -1) return prev;

      const [moving] = sourceList.splice(fromIdx, 1);
      next[fromSlug] = sourceList.map((c, idx) => ({ ...c, homeOrder: idx }));

      const destList = fromSlug === toSlug ? next[fromSlug] : [...(next[toSlug] || [])];
      let targetIdx = insertIndex === null ? destList.length : insertIndex;
      if (fromSlug === toSlug && fromIdx < insertIndex) {
        targetIdx = Math.max(0, insertIndex);
      }
      targetIdx = Math.max(0, Math.min(targetIdx, destList.length));

      destList.splice(targetIdx, 0, {
        ...moving,
        audience: toSlug,
        showInHome: true
      });
      next[toSlug] = destList.map((c, idx) => ({ ...c, homeOrder: idx }));
      return next;
    });
    setIsDirty(true);
  };

  const handleHideCourse = (slug, courseId) => {
    let targetCourse = null;
    setGroupedCourses((prev) => {
      const list = [...(prev[slug] || [])];
      const idx = list.findIndex((c) => c.id === courseId);
      if (idx === -1) return prev;
      targetCourse = { ...list[idx], showInHome: false };
      list.splice(idx, 1);
      return {
        ...prev,
        [slug]: list.map((c, i) => ({ ...c, homeOrder: i }))
      };
    });
    setHiddenCourses((prev) => {
      if (!targetCourse) return prev;
      if (prev.some((c) => c.id === targetCourse.id)) return prev;
      return [...prev, targetCourse];
    });
    setIsDirty(true);
  };

  const handleRestoreCourse = (courseId, targetSlug) => {
    const found = hiddenCourses.find((c) => c.id === courseId);
    if (!found) return;
    const destSlug = targetSlug || found.audience || categories[0]?.slug || "estudiantes";
    setHiddenCourses((prev) => prev.filter((c) => c.id !== courseId));
    setGroupedCourses((prev) => {
      const destList = [...(prev[destSlug] || [])];
      destList.push({
        ...found,
        audience: destSlug,
        showInHome: true,
        homeOrder: destList.length
      });
      return {
        ...prev,
        [destSlug]: destList
      };
    });
    setIsDirty(true);
  };

  // Section-level updates (order, columns, layout, visibility)
  const handleMoveSection = (index, delta) => {
    setCategories((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy.map((cat, idx) => ({ ...cat, sortOrder: idx + 1 }));
    });
    setIsDirty(true);
  };

  const handleUpdateSectionProp = (slug, prop, value) => {
    setCategories((prev) =>
      prev.map((cat) => (cat.slug === slug ? { ...cat, [prop]: value } : cat))
    );
    setIsDirty(true);
  };

  // Drag & Drop handlers
  const handleDragStart = (e, courseId, fromSlug) => {
    setDragState({ courseId, fromSlug });
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(courseId));
    }
  };

  const handleDragEnd = () => {
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleDropOnCard = (e, toSlug, toIndex) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragState) return;
    const { courseId, fromSlug } = dragState;
    if (fromSlug === toSlug) {
      const currentList = groupedCourses[toSlug] || [];
      const fromIndex = currentList.findIndex((c) => c.id === courseId);
      if (fromIndex !== -1 && fromIndex !== toIndex) {
        setGroupedCourses((prev) => {
          const list = [...(prev[toSlug] || [])];
          const [moved] = list.splice(fromIndex, 1);
          list.splice(toIndex, 0, moved);
          return {
            ...prev,
            [toSlug]: list.map((c, idx) => ({ ...c, homeOrder: idx }))
          };
        });
        setIsDirty(true);
      }
    } else {
      handleMoveCourse(courseId, fromSlug, toSlug, toIndex);
    }
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleDropOnSectionEnd = (e, toSlug) => {
    e.preventDefault();
    if (!dragState) return;
    const { courseId, fromSlug } = dragState;
    if (fromSlug !== toSlug) {
      handleMoveCourse(courseId, fromSlug, toSlug, null);
    }
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const productPayload = [];
      Object.entries(groupedCourses).forEach(([slug, list]) => {
        list.forEach((course, idx) => {
          productPayload.push({
            id: course.id,
            homeOrder: idx,
            audience: slug,
            showInHome: true
          });
        });
      });

      hiddenCourses.forEach((course, idx) => {
        productPayload.push({
          id: course.id,
          homeOrder: 1000 + idx,
          audience: course.audience || "estudiantes",
          showInHome: false
        });
      });

      const categoryPayload = categories
        .filter((cat) => !String(cat.id).startsWith("default-"))
        .map((cat, idx) => ({
          id: cat.id,
          sortOrder: idx + 1,
          gridCols: cat.gridCols ?? null,
          layoutStyle: cat.layoutStyle || "student",
          isActive: cat.isActive !== false
        }));

      await Promise.all([
        axios.put(`${API_URL}/products/home-order`, { items: productPayload }),
        categoryPayload.length > 0
          ? axios.put(`${API_URL}/api/home-categories/reorder`, {
              categories: categoryPayload
            })
          : Promise.resolve()
      ]);

      await fetchData();
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "¡Grilla del Inicio guardada correctamente!",
        showConfirmButton: false,
        timer: 2400
      });
    } catch (err) {
      Swal.fire({
        title: "No se pudo guardar",
        text: err.response?.data?.message || "Ocurrió un error al guardar el orden del Inicio.",
        icon: "error",
        confirmButtonColor: "#19191B"
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] bg-[#FAF9F6] font-['Inter',sans-serif]">
        <FiLoader className="animate-spin text-neutral-600 w-5 h-5 mb-3" />
        <span className="font-medium text-xs text-neutral-500 tracking-wider uppercase">
          Cargando organizador visual del Inicio...
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-neutral-900 font-['Inter',sans-serif]">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* ── HEADER & BARRA DE GUARDADO ── */}
        <div className="bg-white rounded-2xl border border-[#ECECE6] p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#19191B] text-white flex items-center justify-center shrink-0">
              <FiGrid className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-neutral-900 tracking-tight">
                  Organizador de la Grilla del Inicio
                </h1>
                {isDirty ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                    <FiAlertCircle className="w-3 h-3" /> Cambios sin guardar
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EDF9F0] text-[#29974D] border border-[#DCF3E3]">
                    <FiCheckCircle className="w-3 h-3" /> Sincronizado con el Inicio
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Arrastrá las tarjetas o usá las flechas para ordenar los cursos, movelos entre secciones y definí cuántas columnas muestra cada bloque.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCatModal(true)}
              className="h-10 px-3.5 text-xs font-medium rounded-xl inline-flex items-center gap-2 bg-white border border-[#E2E2DC] text-neutral-700 hover:bg-[#FAF9F6] transition-colors"
            >
              <FiLayers className="w-3.5 h-3.5" />
              <span>Categorías</span>
            </button>

            <Link
              to="/"
              target="_blank"
              rel="noreferrer"
              className="h-10 px-3.5 text-xs font-medium rounded-xl inline-flex items-center gap-2 bg-white border border-[#E2E2DC] text-neutral-700 hover:bg-[#FAF9F6] transition-colors"
            >
              <FiExternalLink className="w-3.5 h-3.5" />
              <span>Ver Inicio</span>
            </Link>

            {isDirty && (
              <button
                type="button"
                disabled={saving}
                onClick={() => applyFromRaw(rawProducts, rawCategories)}
                className="h-10 px-3.5 text-xs font-medium rounded-xl inline-flex items-center gap-2 bg-white border border-[#E2E2DC] text-neutral-700 hover:bg-neutral-50 transition-colors disabled:opacity-50"
              >
                <FiRotateCcw className="w-3.5 h-3.5" />
                <span>Descartar</span>
              </button>
            )}

            <button
              type="button"
              disabled={saving || !isDirty}
              onClick={handleSaveAll}
              className={`h-10 px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition-all ${
                isDirty
                  ? "bg-[#19191B] hover:bg-neutral-800 text-white shadow-sm"
                  : "bg-neutral-200 text-neutral-500 cursor-not-allowed"
              }`}
            >
              {saving ? (
                <>
                  <FiLoader className="w-3.5 h-3.5 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <FiSave className="w-3.5 h-3.5" />
                  <span>Guardar Organización</span>
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
            <FiAlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {/* ── RESUMEN RÁPIDO ── */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 px-1">
          <span className="bg-white border border-[#ECECE6] px-3 py-1 rounded-full font-medium">
            Secciones: <strong>{categories.length}</strong>
          </span>
          <span className="bg-white border border-[#ECECE6] px-3 py-1 rounded-full font-medium">
            Cursos visibles en Inicio: <strong>{totalVisibleCourses}</strong>
          </span>
          {hiddenCourses.length > 0 && (
            <span className="bg-white border border-[#ECECE6] px-3 py-1 rounded-full font-medium text-neutral-500">
              Ocultos del Inicio: <strong>{hiddenCourses.length}</strong>
            </span>
          )}
        </div>

        {/* ── BLOQUES / SECCIONES DEL INICIO ── */}
        <div className="space-y-6">
          {categories.map((cat, catIdx) => {
            const list = groupedCourses[cat.slug] || [];
            const effectiveCols = resolveSectionDesktopCols(cat);
            const gridClass = DESKTOP_GRID_CLASS[effectiveCols] || DESKTOP_GRID_CLASS[4];
            const hasLoneCard = list.length > 1 && list.length % effectiveCols === 1;
            const isSectionDropHover =
              dragOverTarget?.slug === cat.slug && !dragOverTarget?.courseId;

            return (
              <section
                key={cat.slug}
                onDragOver={(e) => {
                  if (!dragState) return;
                  e.preventDefault();
                  setDragOverTarget({ slug: cat.slug });
                }}
                onDragLeave={() => {
                  if (dragOverTarget?.slug === cat.slug && !dragOverTarget?.courseId) {
                    setDragOverTarget(null);
                  }
                }}
                onDrop={(e) => handleDropOnSectionEnd(e, cat.slug)}
                className={`rounded-3xl border transition-all overflow-hidden ${
                  isSectionDropHover
                    ? "border-violet-500 ring-2 ring-violet-300/60"
                    : "border-[#ECECE6]"
                } ${cat.isActive === false ? "opacity-70" : ""} bg-white shadow-xs`}
              >
                {/* Header de Controles de la Sección */}
                <div className="px-5 py-4 bg-[#F7F6F2] border-b border-[#ECECE6] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={catIdx === 0}
                        onClick={() => handleMoveSection(catIdx, -1)}
                        className="w-6 h-6 rounded-lg bg-white border border-[#E2E2DC] flex items-center justify-center text-neutral-600 hover:bg-neutral-900 hover:text-white disabled:opacity-35 transition-colors"
                        title="Subir sección en el Inicio"
                      >
                        <FiArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={catIdx === categories.length - 1}
                        onClick={() => handleMoveSection(catIdx, 1)}
                        className="w-6 h-6 rounded-lg bg-white border border-[#E2E2DC] flex items-center justify-center text-neutral-600 hover:bg-neutral-900 hover:text-white disabled:opacity-35 transition-colors"
                        title="Bajar sección en el Inicio"
                      >
                        <FiArrowDown className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="w-10 h-10 rounded-xl bg-white border border-[#ECECE6] flex items-center justify-center text-lg shrink-0">
                      {cat.emoji || "📚"}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
                          Sección #{catIdx + 1}
                        </span>
                        <h2 className="text-base font-semibold text-neutral-900 truncate">
                          {cat.title}
                        </h2>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border border-[#E2E2DC] text-neutral-700">
                          {list.length} curso{list.length === 1 ? "" : "s"}
                        </span>
                        {cat.isActive === false && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-600">
                            Sección oculta
                          </span>
                        )}
                      </div>
                      {cat.description && (
                        <p className="text-xs text-neutral-500 truncate max-w-xl mt-0.5">
                          {cat.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Selector intuitivo de columnas + diseño + visibilidad */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="inline-flex items-center gap-1 bg-white border border-[#E2E2DC] rounded-xl p-1">
                      <span className="text-[11px] font-medium text-neutral-500 px-2 whitespace-nowrap">
                        Columnas:
                      </span>
                      {[
                        { label: "Auto", value: null },
                        { label: "2", value: 2 },
                        { label: "3", value: 3 },
                        { label: "4", value: 4 },
                        { label: "5", value: 5 }
                      ].map((opt) => {
                        const selected = (cat.gridCols ?? null) === opt.value;
                        return (
                          <button
                            key={String(opt.value)}
                            type="button"
                            onClick={() =>
                              handleUpdateSectionProp(cat.slug, "gridCols", opt.value)
                            }
                            className={`h-7 px-2.5 rounded-lg text-xs font-medium transition-colors ${
                              selected
                                ? "bg-[#19191B] text-white"
                                : "text-neutral-600 hover:bg-[#F3F2EE]"
                            }`}
                            title={
                              opt.value === null
                                ? "Cantidad automática según estilo de tarjetas"
                                : `Mostrar ${opt.label} cursos por fila en PC`
                            }
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <select
                      aria-label={`Estilo de tarjetas para ${cat.title}`}
                      value={cat.layoutStyle || "student"}
                      onChange={(e) =>
                        handleUpdateSectionProp(cat.slug, "layoutStyle", e.target.value)
                      }
                      className="h-9 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-800 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                    >
                      {LAYOUT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          Diseño: {opt.label}
                        </option>
                      ))}
                    </select>

                    {!String(cat.id).startsWith("default-") && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSectionProp(cat.slug, "isActive", cat.isActive === false)
                        }
                        className={`h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                          cat.isActive !== false
                            ? "bg-white border-[#E2E2DC] text-neutral-700 hover:bg-[#F3F2EE]"
                            : "bg-neutral-900 text-white border-neutral-900"
                        }`}
                        title={
                          cat.isActive !== false
                            ? "Ocultar toda esta sección del Inicio"
                            : "Volver a mostrar esta sección en el Inicio"
                        }
                      >
                        {cat.isActive !== false ? (
                          <>
                            <FiEye className="w-3.5 h-3.5" /> Visible
                          </>
                        ) : (
                          <>
                            <FiEyeOff className="w-3.5 h-3.5" /> Oculta
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Vista previa interactiva fiel de la grilla (fondo oscuro estilo Home) */}
                <div className="p-4 sm:p-5 bg-[#151023] text-white">
                  {list.length === 0 ? (
                    <div className="border-2 border-dashed border-white/20 rounded-2xl p-8 text-center text-xs text-slate-300">
                      No hay cursos asignados en esta sección. Arrastrá un curso hasta aquí o cambiale la sección desde su tarjeta.
                    </div>
                  ) : (
                    <>
                      <div className={`grid ${gridClass} gap-3.5`}>
                        {list.map((course, idx) => {
                          const thumb = getThumbnail(course);
                          const levelShort = formatCourseLevelShort(course.subcategoria);
                          const isDragging = dragState?.courseId === course.id;
                          const isDropTarget =
                            dragOverTarget?.slug === cat.slug &&
                            dragOverTarget?.courseId === course.id;
                          const isLoneLast =
                            hasLoneCard && idx === list.length - 1;

                          return (
                            <article
                              key={course.id}
                              draggable
                              onDragStart={(e) => handleDragStart(e, course.id, cat.slug)}
                              onDragEnd={handleDragEnd}
                              onDragOver={(e) => {
                                if (!dragState || dragState.courseId === course.id) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOverTarget({ slug: cat.slug, courseId: course.id });
                              }}
                              onDrop={(e) => handleDropOnCard(e, cat.slug, idx)}
                              className={`bg-white text-slate-900 rounded-2xl overflow-hidden flex flex-col justify-between shadow-lg transition-all select-none ${
                                isDragging ? "opacity-45 scale-[0.98]" : "opacity-100"
                              } ${
                                isDropTarget
                                  ? "ring-4 ring-violet-400 scale-[1.01]"
                                  : "hover:ring-2 hover:ring-violet-300"
                              }`}
                            >
                              {/* Imagen + badge posición + drag grip */}
                              <div>
                                <div className="relative h-28 bg-slate-100 overflow-hidden cursor-grab active:cursor-grabbing">
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={course.nombre}
                                      draggable={false}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                                      Sin portada
                                    </div>
                                  )}

                                  <div className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-900/90 text-white text-[11px] font-bold shadow-xs">
                                    <FiMove className="w-3 h-3 text-violet-300" />
                                    <span>#{idx + 1}</span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleHideCourse(cat.slug, course.id)}
                                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 hover:bg-red-50 text-neutral-700 hover:text-red-600 flex items-center justify-center shadow-xs transition-colors"
                                    title="Ocultar este curso del Inicio"
                                  >
                                    <FiEyeOff className="w-3.5 h-3.5" />
                                  </button>

                                  {levelShort && (
                                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold bg-violet-700/95 text-white">
                                      {levelShort}
                                    </span>
                                  )}
                                  {isLoneLast && (
                                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500 text-white">
                                      Última fila destacada
                                    </span>
                                  )}
                                </div>

                                <div className="p-3 space-y-1">
                                  <h3
                                    className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug"
                                    title={course.nombre}
                                  >
                                    {course.nombre}
                                  </h3>
                                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                                    <span className="truncate">{course.categoria || "Curso"}</span>
                                    <span className="font-bold text-slate-900 shrink-0">
                                      {getPriceText(course)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Controles rápidos de posición y sección */}
                              <div className="px-3 pb-3 pt-2 border-t border-slate-100 space-y-2 bg-slate-50/70">
                                <div className="flex items-center justify-between gap-1.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleStepCourse(cat.slug, idx, -1)}
                                    aria-label={`Mover antes ${course.nombre}`}
                                    className="flex-1 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-neutral-900 hover:text-white disabled:opacity-35 inline-flex items-center justify-center gap-1 text-[11px] font-medium transition-colors"
                                  >
                                    <FiArrowLeft className="w-3 h-3" />
                                    <span>Antes</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === list.length - 1}
                                    onClick={() => handleStepCourse(cat.slug, idx, 1)}
                                    aria-label={`Mover después ${course.nombre}`}
                                    className="flex-1 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-neutral-900 hover:text-white disabled:opacity-35 inline-flex items-center justify-center gap-1 text-[11px] font-medium transition-colors"
                                  >
                                    <span>Después</span>
                                    <FiArrowRight className="w-3 h-3" />
                                  </button>
                                </div>

                                <select
                                  aria-label={`Cambiar sección de ${course.nombre}`}
                                  value={cat.slug}
                                  onChange={(e) =>
                                    handleMoveCourse(course.id, cat.slug, e.target.value, null)
                                  }
                                  className="w-full h-7 px-2 text-[11px] font-medium rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-violet-400"
                                >
                                  {categories.map((destCat) => (
                                    <option key={destCat.slug} value={destCat.slug}>
                                      {destCat.emoji || "📚"} {destCat.title}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </article>
                          );
                        })}
                      </div>

                      {hasLoneCard && (
                        <p className="mt-3 text-[11px] text-violet-200/80 flex items-center gap-1.5">
                          <FiAlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                          <span>
                            Con {list.length} cursos en {effectiveCols} columnas, el último curso queda solo en su fila y el Inicio lo muestra destacado a ancho completo. Podés ajustar la cantidad de columnas arriba para equilibrar la grilla.
                          </span>
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {/* ── BANDEJA DE CURSOS OCULTOS DEL INICIO ── */}
        {hiddenCourses.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#ECECE6] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <FiEyeOff className="w-4 h-4 text-neutral-500" />
                  <span>Cursos ocultos del Inicio ({hiddenCourses.length})</span>
                </h3>
                <p className="text-xs text-neutral-500">
                  Siguen activos en el catálogo, pero no se muestran en las grillas de la página de Inicio.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {hiddenCourses.map((course) => (
                <div
                  key={course.id}
                  className="p-3 rounded-xl border border-[#ECECE6] bg-[#FAF9F6] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-neutral-900 truncate">
                      {course.nombre}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      {getPriceText(course)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreCourse(course.id, course.audience)}
                    className="h-8 px-3 rounded-lg bg-[#19191B] hover:bg-neutral-800 text-white text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <FiEye className="w-3.5 h-3.5" />
                    <span>Mostrar</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <HomeCategoryManagerModal
        isOpen={showCatModal}
        onClose={() => setShowCatModal(false)}
        homeCategories={categories}
        courseCountsBySlug={countsBySlug}
        onSaved={fetchData}
      />
    </div>
  );
};

export default HomeGridOrganizer;
