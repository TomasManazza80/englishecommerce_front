import React from "react";
import { FiDownload, FiPrinter, FiEye } from "react-icons/fi";
import {
  getFilePermissions,
  summarizeCourseFilePermissions
} from "../../utils/mapPrintPolicy";

const TogglePill = ({ checked, activeTrackClass, disabled = false }) => (
  <span
    aria-hidden="true"
    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
      disabled
        ? "bg-neutral-200"
        : checked
        ? activeTrackClass
        : "bg-neutral-300"
    }`}
  >
    <span
      className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? "translate-x-3" : "translate-x-0"
      }`}
    />
  </span>
);

export const FilePermissionsSummaryBar = ({ files = [], course = null }) => {
  const summary = summarizeCourseFilePermissions(files, course);
  if (summary.total === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border bg-amber-50 text-amber-800 border-amber-200">
        <FiEye className="w-3 h-3" />
        {summary.viewable} visibles
      </span>
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border bg-emerald-50 text-emerald-700 border-emerald-200">
        <FiDownload className="w-3 h-3" />
        {summary.downloadable} descargable{summary.downloadable === 1 ? "" : "s"}
      </span>
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border bg-sky-50 text-sky-700 border-sky-200">
        <FiPrinter className="w-3 h-3" />
        {summary.printable} imprimible{summary.printable === 1 ? "" : "s"}
      </span>
    </div>
  );
};

const FilePermissionSwitches = ({
  file,
  course = null,
  onToggle,
  disabled = false,
  compact = false
}) => {
  const perms = getFilePermissions(file, course);
  const fileLabel = file?.name || file?.nombre || "archivo";

  const handleClick = (e, toggleType) => {
    e.stopPropagation();
    if (disabled) return;
    if (toggleType === "print" && !perms.canSupportPrint) return;
    onToggle?.({ toggle: toggleType });
  };

  const baseBtnClass = compact
    ? "h-8 px-2.5 rounded-xl border text-[11px] font-medium inline-flex items-center justify-between gap-2 transition-all select-none whitespace-nowrap"
    : "h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-between gap-2 transition-all select-none whitespace-nowrap flex-1 min-w-[112px]";

  const viewLabel = !perms.allowDownload && !perms.allowPrint ? "Solo ver" : "Ver";
  const printLabel = !perms.allowView && !perms.allowDownload ? "Solo imprimir" : "Imprimir";

  return (
    <div className="flex flex-wrap items-center gap-2 w-full">
      {/* Interruptor: Ver / Solo ver */}
      <button
        type="button"
        role="switch"
        aria-checked={perms.allowView}
        aria-label={`Permitir ver ${fileLabel}`}
        disabled={disabled}
        onClick={(e) => handleClick(e, "view")}
        title={
          perms.allowView
            ? "Visualización en web habilitada — clic para desactivar"
            : "Visualización en web deshabilitada — clic para permitir ver este archivo"
        }
        className={`${baseBtnClass} ${
          disabled ? "opacity-60 cursor-wait" : "cursor-pointer"
        } ${
          perms.allowView
            ? "bg-amber-50/90 border-amber-200 text-amber-900 hover:bg-amber-100/70"
            : "bg-white border-[#E2E2DC] text-neutral-600 hover:bg-[#FAF9F6]"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <FiEye
            className={`w-3.5 h-3.5 shrink-0 ${
              perms.allowView ? "text-amber-600" : "text-neutral-400"
            }`}
          />
          <span>{viewLabel}</span>
        </span>
        <TogglePill
          checked={perms.allowView}
          activeTrackClass="bg-amber-500"
          disabled={disabled}
        />
      </button>

      {/* Interruptor: Descargar */}
      <button
        type="button"
        role="switch"
        aria-checked={perms.allowDownload}
        aria-label={`Permitir descargar ${fileLabel}`}
        disabled={disabled}
        onClick={(e) => handleClick(e, "download")}
        title={
          perms.allowDownload
            ? "Descarga habilitada — clic para desactivar"
            : "Descarga bloqueada — clic para permitir descargar este archivo"
        }
        className={`${baseBtnClass} ${
          disabled ? "opacity-60 cursor-wait" : "cursor-pointer"
        } ${
          perms.allowDownload
            ? "bg-emerald-50/90 border-emerald-200 text-emerald-900 hover:bg-emerald-100/70"
            : "bg-white border-[#E2E2DC] text-neutral-600 hover:bg-[#FAF9F6]"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <FiDownload
            className={`w-3.5 h-3.5 shrink-0 ${
              perms.allowDownload ? "text-emerald-600" : "text-neutral-400"
            }`}
          />
          <span>Descargar</span>
        </span>
        <TogglePill
          checked={perms.allowDownload}
          activeTrackClass="bg-emerald-600"
          disabled={disabled}
        />
      </button>

      {/* Interruptor: Imprimir / Solo imprimir */}
      <button
        type="button"
        role="switch"
        aria-checked={perms.allowPrint}
        aria-label={`Permitir imprimir ${fileLabel}`}
        disabled={disabled || !perms.canSupportPrint}
        onClick={(e) => handleClick(e, "print")}
        title={
          !perms.canSupportPrint
            ? "Impresión directa disponible para archivos PDF e imágenes"
            : perms.allowPrint
            ? "Impresión habilitada — clic para desactivar"
            : "Impresión bloqueada — clic para permitir imprimir este archivo"
        }
        className={`${baseBtnClass} ${
          !perms.canSupportPrint
            ? "opacity-55 cursor-not-allowed bg-[#F8F8F5] border-[#E6E6E0] text-neutral-400"
            : disabled
            ? "opacity-60 cursor-wait"
            : perms.allowPrint
            ? "cursor-pointer bg-sky-50/90 border-sky-200 text-sky-900 hover:bg-sky-100/70"
            : "cursor-pointer bg-white border-[#E2E2DC] text-neutral-600 hover:bg-[#FAF9F6]"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <FiPrinter
            className={`w-3.5 h-3.5 shrink-0 ${
              !perms.canSupportPrint
                ? "text-neutral-400"
                : perms.allowPrint
                ? "text-sky-600"
                : "text-neutral-400"
            }`}
          />
          <span>{printLabel}</span>
        </span>
        <TogglePill
          checked={perms.allowPrint}
          activeTrackClass="bg-sky-600"
          disabled={disabled || !perms.canSupportPrint}
        />
      </button>
    </div>
  );
};

export default FilePermissionSwitches;
