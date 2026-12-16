import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import Swal from "sweetalert2";
import {
  FiX,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiCheck,
  FiEye,
  FiEyeOff,
  FiLayers
} from "react-icons/fi";
import {
  HOME_CATEGORY_ICONS,
  HOME_CATEGORY_EMOJIS,
  LAYOUT_STYLE_OPTIONS
} from "../../utils/homeCategoryUtils";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3003";

const EMPTY_FORM = {
  title: "",
  badge: "",
  description: "",
  icon: "school",
  emoji: "📚",
  pillLabel: "",
  ctaLabel: "Ver todos",
  layoutStyle: "student",
  sortOrder: 4,
  isActive: true
};

const HomeCategoryManagerModal = ({
  isOpen,
  onClose,
  homeCategories = [],
  courseCountsBySlug = {},
  onSaved,
  onSelectCreated
}) => {
  const [editingCategory, setEditingCategory] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setEditingCategory(null);
    const maxOrder = homeCategories.reduce(
      (max, c) => Math.max(max, Number(c.sortOrder || 0)),
      0
    );
    setForm({ ...EMPTY_FORM, sortOrder: maxOrder + 1 });
  }, [isOpen, homeCategories.length]);

  if (!isOpen) return null;

  const startCreate = () => {
    setEditingCategory(null);
    const maxOrder = homeCategories.reduce(
      (max, c) => Math.max(max, Number(c.sortOrder || 0)),
      0
    );
    setForm({ ...EMPTY_FORM, sortOrder: maxOrder + 1 });
  };

  const startEdit = (cat) => {
    setEditingCategory(cat);
    setForm({
      title: cat.title || "",
      badge: cat.badge || "",
      description: cat.description || "",
      icon: cat.icon || "school",
      emoji: cat.emoji || "📚",
      pillLabel: cat.pillLabel || cat.title || "",
      ctaLabel: cat.ctaLabel || "Ver todos",
      layoutStyle: cat.layoutStyle || "student",
      sortOrder: Number(cat.sortOrder ?? 0),
      isActive: cat.isActive !== undefined ? Boolean(cat.isActive) : true
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      Swal.fire({
        title: "Título obligatorio",
        text: "Escribe un nombre para la categoría del inicio (ej: Exámenes Internacionales).",
        icon: "warning",
        confirmButtonColor: "#19191B"
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        title: trimmedTitle,
        pillLabel: form.pillLabel.trim() || trimmedTitle,
        ctaLabel: form.ctaLabel.trim() || "Ver todos",
        sortOrder: Number(form.sortOrder || 0)
      };

      let savedItem;
      if (editingCategory && !String(editingCategory.id).startsWith("default-")) {
        const res = await axios.put(
          `${API_URL}/api/home-categories/${editingCategory.id}`,
          payload
        );
        savedItem = res.data;
      } else {
        const res = await axios.post(`${API_URL}/api/home-categories`, payload);
        savedItem = res.data;
        if (!editingCategory && onSelectCreated && savedItem?.slug) {
          onSelectCreated(savedItem.slug);
        }
      }

      if (onSaved) await onSaved(savedItem);
      startCreate();
      Swal.fire({
        title: editingCategory ? "Categoría actualizada" : "¡Categoría creada!",
        text: editingCategory
          ? `Se actualizó "${trimmedTitle}".`
          : `"${trimmedTitle}" ya está disponible para asignarle cursos y mostrarlos en el Inicio.`,
        icon: "success",
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire({
        title: "Error",
        text: err.response?.data?.message || "No se pudo guardar la categoría del inicio.",
        icon: "error",
        confirmButtonColor: "#19191B"
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat) => {
    if (String(cat.id).startsWith("default-")) return;
    setBusyId(cat.id);
    try {
      await axios.put(`${API_URL}/api/home-categories/${cat.id}`, {
        isActive: !cat.isActive
      });
      if (onSaved) await onSaved();
    } catch (err) {
      Swal.fire({
        title: "Error",
        text: err.response?.data?.message || "No se pudo actualizar la visibilidad.",
        icon: "error",
        confirmButtonColor: "#19191B"
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cat) => {
    const count = courseCountsBySlug[cat.slug] || 0;
    const confirm = await Swal.fire({
      title: `¿Eliminar "${cat.title}"?`,
      text:
        count > 0
          ? `Tiene ${count} curso(s) asignado(s); pasarán automáticamente a "Para estudiantes".`
          : "Esta sección dejará de mostrarse en el Inicio y en los formularios.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar"
    });
    if (!confirm.isConfirmed) return;

    setBusyId(cat.id);
    try {
      await axios.delete(`${API_URL}/api/home-categories/${cat.id}`);
      if (editingCategory?.id === cat.id) startCreate();
      if (onSaved) await onSaved();
    } catch (err) {
      Swal.fire({
        title: "No se pudo eliminar",
        text: err.response?.data?.message || "Ocurrió un error al eliminar.",
        icon: "error",
        confirmButtonColor: "#19191B"
      });
    } finally {
      setBusyId(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF9F6] border border-[#D8D6CE] rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden text-neutral-900 font-['Inter',sans-serif]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-white border-b border-[#ECECE6] px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#19191B] text-white flex items-center justify-center">
              <FiLayers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-neutral-900">
                Categorías / Secciones del Inicio
              </h2>
              <p className="text-xs text-neutral-500">
                Crea nuevas categorías como &quot;Para estudiantes&quot; o &quot;Para docentes&quot; y luego asigna tus cursos para que aparezcan en el Inicio.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-neutral-500 hover:bg-[#F3F2EE] hover:text-neutral-900 transition-colors"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div
          data-lenis-prevent
          className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#E8E6DF]"
        >
          {/* Lista de Categorías Existentes */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Categorías configuradas ({homeCategories.length})
              </h3>
              {editingCategory && (
                <button
                  type="button"
                  onClick={startCreate}
                  className="text-xs font-medium text-neutral-800 hover:underline inline-flex items-center gap-1"
                >
                  <FiPlus className="w-3.5 h-3.5" /> Crear nueva
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {homeCategories.map((cat) => {
                const count = courseCountsBySlug[cat.slug] || 0;
                const isEditingThis = editingCategory?.id === cat.id;
                const isVirtualDefault = String(cat.id).startsWith("default-");
                return (
                  <div
                    key={cat.id || cat.slug}
                    className={`bg-white rounded-2xl border p-4 transition-all ${
                      isEditingThis
                        ? "border-neutral-900 ring-2 ring-neutral-900/10"
                        : "border-[#ECECE6] hover:border-[#D5D5CF]"
                    } ${cat.isActive === false ? "opacity-65" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#F3F2EE] border border-[#ECECE6] flex items-center justify-center text-lg shrink-0">
                          {cat.emoji || "📚"}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-neutral-900 truncate">
                              {cat.title}
                            </span>
                            {cat.badge && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F3F2EE] text-neutral-700 border border-[#ECECE6]">
                                {cat.badge}
                              </span>
                            )}
                            {cat.isDefault && (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#EDF9F0] text-[#29974D] border border-[#DCF3E3]">
                                Base
                              </span>
                            )}
                          </div>
                          {cat.description && (
                            <p className="text-xs text-neutral-500 mt-1 line-clamp-2">
                              {cat.description}
                            </p>
                          )}
                          <div className="flex items-center gap-2 mt-2 text-[11px] text-neutral-500">
                            <span className="font-medium text-neutral-700">
                              {count} curso(s) asignado(s)
                            </span>
                            <span>•</span>
                            <span>Orden: {cat.sortOrder ?? 0}</span>
                            {count === 0 && (
                              <>
                                <span>•</span>
                                <span className="text-amber-700">
                                  Asigna al menos 1 curso para mostrarla en el Inicio
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!isVirtualDefault && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === cat.id}
                              onClick={() => handleToggleActive(cat)}
                              className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-neutral-500 hover:bg-[#F3F2EE] hover:text-neutral-900 transition-colors"
                              title={cat.isActive !== false ? "Ocultar en Inicio" : "Mostrar en Inicio"}
                            >
                              {cat.isActive !== false ? (
                                <FiEye className="w-4 h-4" />
                              ) : (
                                <FiEyeOff className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === cat.id}
                              onClick={() => startEdit(cat)}
                              className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-neutral-500 hover:bg-[#F3F2EE] hover:text-neutral-900 transition-colors"
                              title="Editar"
                            >
                              <FiEdit2 className="w-4 h-4" />
                            </button>
                            {!cat.isDefault && (
                              <button
                                type="button"
                                disabled={busyId === cat.id}
                                onClick={() => handleDelete(cat)}
                                className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-neutral-500 hover:bg-red-50 hover:text-red-700 transition-colors"
                                title="Eliminar"
                              >
                                <FiTrash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Formulario Crear / Editar */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 bg-[#F6F5F0] rounded-2xl border border-[#D8D6CE] p-5 space-y-4 self-start"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E4DF]">
              <h3 className="text-sm font-semibold text-neutral-900">
                {editingCategory
                  ? `Editando: ${editingCategory.title}`
                  : "Crear Nueva Categoría del Inicio"}
              </h3>
              {editingCategory && (
                <button
                  type="button"
                  onClick={startCreate}
                  className="text-xs text-neutral-500 hover:text-neutral-900"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1">
                  Título de la sección *
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Ej: Exámenes Internacionales, Inglés para Empresas..."
                  className="w-full h-10 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1">
                  Etiqueta / Badge (opcional)
                </label>
                <input
                  type="text"
                  value={form.badge}
                  onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
                  placeholder="Ej: Nivel A1-C2, Corporate..."
                  className="w-full h-10 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1">
                  Orden en el Inicio
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.sortOrder}
                  onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                  className="w-full h-10 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1">
                  Descripción corta (debajo del título)
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Ej: Programas estratégicos para preparar IELTS, TOEFL y Cambridge con simulacros reales."
                  className="w-full p-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 resize-none"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1">
                  Texto del filtro superior
                </label>
                <input
                  type="text"
                  value={form.pillLabel}
                  onChange={(e) => setForm((f) => ({ ...f, pillLabel: e.target.value }))}
                  placeholder={form.title || "Igual al título"}
                  className="w-full h-10 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1">
                  Estilo de tarjetas
                </label>
                <select
                  value={form.layoutStyle}
                  onChange={(e) => setForm((f) => ({ ...f, layoutStyle: e.target.value }))}
                  className="w-full h-10 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                >
                  {LAYOUT_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selector de Emoji */}
            <div>
              <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1.5">
                Emoji en el Admin
              </label>
              <div className="flex flex-wrap gap-1.5">
                {HOME_CATEGORY_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, emoji: em }))}
                    className={`w-9 h-9 rounded-xl border text-base flex items-center justify-center transition-colors ${
                      form.emoji === em
                        ? "bg-[#19191B] border-neutral-900 ring-2 ring-neutral-900/20"
                        : "bg-white border-[#E2E2DC] hover:bg-[#F3F2EE]"
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            {/* Selector de Ícono para el Inicio */}
            <div>
              <label className="text-xs font-medium text-neutral-600 uppercase tracking-wider block mb-1.5">
                Ícono visual en el Inicio
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {HOME_CATEGORY_ICONS.map((item) => {
                  const active = form.icon === item.icon;
                  return (
                    <button
                      key={item.icon}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, icon: item.icon }))}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-0.5 text-[10px] transition-colors ${
                        active
                          ? "bg-[#19191B] text-white border-neutral-900"
                          : "bg-white text-neutral-700 border-[#E2E2DC] hover:bg-[#F3F2EE]"
                      }`}
                      title={item.label}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {item.icon}
                      </span>
                      <span className="truncate w-full text-center">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-[#19191B] hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                {editingCategory ? <FiCheck className="w-4 h-4" /> : <FiPlus className="w-4 h-4" />}
                <span>
                  {saving
                    ? "Guardando..."
                    : editingCategory
                    ? "Guardar Cambios"
                    : "Crear Categoría del Inicio"}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default HomeCategoryManagerModal;
