import React from "react";
import { FiClock, FiCheck } from "react-icons/fi";
import {
  ACCESS_DURATION_PRESETS,
  ACCESS_DURATION_UNITS,
  formatAccessDurationLabel,
  normalizeAccessDurationValue
} from "../../utils/accessDurationUtils";

const PackAccessDurationField = ({
  durationValue,
  durationUnit = "days",
  onChange,
  variant = "light"
}) => {
  const normalizedVal = normalizeAccessDurationValue(durationValue);
  const currentUnit = durationUnit || "days";

  const handlePresetClick = (preset) => {
    onChange(preset.value, preset.unit);
  };

  const containerBg =
    variant === "warm"
      ? "bg-[#ECEAE2] border-[#D8D6CE]"
      : "bg-[#FAF9F6] border-[#ECECE6]";

  return (
    <div className={`md:col-span-12 border rounded-2xl p-4 sm:p-5 space-y-3 ${containerBg}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider flex items-center gap-1.5">
            <FiClock className="w-4 h-4 text-neutral-500" />
            Tiempo Límite de Acceso al Pack (Cuenta Regresiva)
          </label>
          <p className="text-xs text-neutral-500 mt-0.5">
            Al darle permiso al alumno se inicia la cuenta regresiva; al finalizar, el curso se bloquea automáticamente.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-xl border text-xs font-medium self-start sm:self-center shrink-0 ${
            normalizedVal
              ? "bg-amber-50 text-amber-800 border-amber-200"
              : "bg-[#EDF9F0] text-[#29974D] border-[#DCF3E3]"
          }`}
        >
          {normalizedVal
            ? `⏱ Límite: ${formatAccessDurationLabel(normalizedVal, currentUnit)}`
            : "♾️ Sin límite de tiempo"}
        </span>
      </div>

      {/* Presets rápidos */}
      <div className="flex flex-wrap gap-2">
        {ACCESS_DURATION_PRESETS.map((preset) => {
          const isSelected =
            (preset.value === null && normalizedVal === null) ||
            (preset.value !== null &&
              normalizedVal === preset.value &&
              currentUnit === preset.unit);
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className={`h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                isSelected
                  ? "bg-[#19191B] border-neutral-900 text-white"
                  : "bg-white border-[#E2E2DC] text-neutral-700 hover:bg-[#F3F2EE]"
              }`}
            >
              <span>{preset.label}</span>
              {isSelected && <FiCheck className="w-3.5 h-3.5" />}
            </button>
          );
        })}
      </div>

      {/* Valor personalizado */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider shrink-0">
          O duración personalizada:
        </span>
        <input
          type="number"
          min="1"
          placeholder="Sin límite"
          aria-label="Duración límite de acceso"
          value={normalizedVal ?? ""}
          onChange={(e) => {
            const nextVal = normalizeAccessDurationValue(e.target.value);
            onChange(nextVal, currentUnit);
          }}
          className="w-28 h-9 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400"
        />
        <select
          aria-label="Unidad de tiempo límite"
          value={currentUnit}
          onChange={(e) => onChange(normalizedVal, e.target.value)}
          className="h-9 px-3 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
        >
          {ACCESS_DURATION_UNITS.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
        {normalizedVal !== null && (
          <button
            type="button"
            onClick={() => onChange(null, "days")}
            className="h-9 px-3 text-xs font-medium rounded-xl bg-white border border-[#E2E2DC] text-neutral-600 hover:text-neutral-900 hover:bg-[#F3F2EE] transition-colors"
          >
            Quitar límite
          </button>
        )}
      </div>
    </div>
  );
};

export default PackAccessDurationField;
