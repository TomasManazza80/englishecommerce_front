import { canDownloadFile, withDefaultFilePermissions } from "./mapPrintPolicy";

/**
 * Helpers compartidos para detección de tipos, permisos de descarga y descarga
 * segura de archivos de cursos (`archivosInfoproducto`).
 */

const getNameAndType = (file) => {
  if (!file) return { nm: "", ft: "", badge: "", url: "" };
  const url = String(file.url || "").toLowerCase();
  const nm = String(file.name || file.nombre || url).toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return { nm, ft, badge, url };
};

export const isWordFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  return (
    /\.(docx?|rtf)(\?|$|#)/.test(nm) ||
    /\.(docx?|rtf)(\?|$|#)/.test(url) ||
    ft.includes("word") ||
    ft.includes("msword") ||
    ft.includes("officedocument.wordprocessingml") ||
    badge === "word"
  );
};

export const isPdfFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  return (
    /\.(pdf)(\?|$|#)/.test(nm) ||
    /\.(pdf)(\?|$|#)/.test(url) ||
    ft.includes("pdf") ||
    badge === "pdf"
  );
};

export const isVideoFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  return (
    /\.(mp4|webm|mov|m4v)(\?|$|#)/.test(nm) ||
    /\.(mp4|webm|mov|m4v)(\?|$|#)/.test(url) ||
    ft.includes("video") ||
    badge === "video" ||
    badge === "vid"
  );
};

export const isAudioFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  return (
    /\.(mp3|wav|ogg|m4a)(\?|$|#)/.test(nm) ||
    /\.(mp3|wav|ogg|m4a)(\?|$|#)/.test(url) ||
    ft.includes("audio") ||
    badge === "audio" ||
    badge === "aud"
  );
};

export const isImageFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  return (
    ft.startsWith("image/") ||
    ["img", "image", "imagen"].includes(badge) ||
    /\.(png|jpe?g|gif|webp|svg)(\?|$|#)/.test(nm) ||
    /\.(png|jpe?g|gif|webp|svg)(\?|$|#)/.test(url)
  );
};

export const isPowerPointFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  return (
    /\.(pptx?|ppsx?|pptm|potx?|odp|pps)(\?|$|#)/.test(nm) ||
    /\.(pptx?|ppsx?|pptm|potx?|odp|pps)(\?|$|#)/.test(url) ||
    ft.includes("presentation") ||
    ft.includes("powerpoint") ||
    ["ppt", "pptx", "ppsx", "powerpoint"].includes(badge)
  );
};

/**
 * Solicita al backend la conversión de un PowerPoint a PDF vectorial sin pérdida (HD)
 * almacenado en ImageKit/storage. Nunca lanza excepción si el conversor no está disponible.
 */
export const convertPowerPointToHqPreview = async (source, apiUrl = "") => {
  if (!apiUrl || !source) return null;
  const baseUrl = String(apiUrl).replace(/\/$/, "");

  try {
    let response;
    if (typeof File !== "undefined" && source instanceof File) {
      const fd = new FormData();
      fd.append("file", source);
      fd.append("folder", "/products/materials/previews");
      response = await fetch(`${baseUrl}/api/convert/pptx-to-hq`, {
        method: "POST",
        body: fd
      });
    } else if (source?.url) {
      response = await fetch(`${baseUrl}/api/convert/pptx-to-hq`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: source.url,
          fileName: source.name || source.nombre || "Presentacion.pptx",
          folder: "/products/materials/previews"
        })
      });
    } else {
      return null;
    }

    if (!response?.ok) return null;
    const data = await response.json();
    if (
      (data?.converted && data?.previewPdfUrl) ||
      (Array.isArray(data?.slideMedia) && data.slideMedia.length > 0)
    ) {
      return data;
    }
    return null;
  } catch (err) {
    console.warn("[convertPowerPointToHqPreview] Fallback a visor estándar:", err.message);
    return null;
  }
};

/**
 * Sube un archivo de curso a la nube y, si es PowerPoint, genera y almacena
 * en paralelo su versión PDF sin pérdida (HD) para visualización nítida en Mis Cursos.
 */
export const uploadAndPrepareCourseFile = async (
  file,
  { apiUrl = "", uploadFileToCloud, detectFileMetadata, course = null, includeNombre = false }
) => {
  const meta = detectFileMetadata(file.name, file.type);
  const isPpt = isPowerPointFile({ name: file.name, fileType: file.type, badge: meta.badge });

  const [url, hqPreview] = await Promise.all([
    uploadFileToCloud(file, "/products/materials"),
    isPpt ? convertPowerPointToHqPreview(file, apiUrl) : Promise.resolve(null)
  ]);

  const sizeMB = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

  let pdfBase64 = null;
  if (meta.badge === "PDF") {
    pdfBase64 = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || "").split(",")[1] || null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(file);
    });
  }

  const baseItem = {
    name: file.name,
    ...(includeNombre ? { nombre: file.name } : {}),
    url,
    ...(hqPreview?.previewPdfUrl
      ? {
          previewPdfUrl: hqPreview.previewPdfUrl,
          previewEngine: hqPreview.engine || "hq-pdf"
        }
      : {}),
    ...(Array.isArray(hqPreview?.slideMedia) && hqPreview.slideMedia.length > 0
      ? {
          slideMedia: hqPreview.slideMedia,
          slideCount: hqPreview.slideCount || undefined
        }
      : {}),
    fileType: meta.fileType,
    badge: meta.badge,
    size: sizeMB,
    _pdfBase64: pdfBase64
  };

  return withDefaultFilePermissions(baseItem, course);
};

export const isOfficeFile = (file) => {
  if (!file) return false;
  const { nm, ft, badge, url } = getNameAndType(file);
  const officeExtRegex = /\.(pptx?|ppsx?|docx?|xlsx?)(\?|$|#)/;
  return (
    officeExtRegex.test(nm) ||
    officeExtRegex.test(url) ||
    ft.includes("presentation") ||
    ft.includes("powerpoint") ||
    ft.includes("word") ||
    ft.includes("excel") ||
    ft.includes("spreadsheet") ||
    ["word", "powerpoint", "ppt", "excel"].includes(badge)
  );
};

/**
 * Consulta si el administrador permitió o no la descarga del archivo.
 * - Si existe `allowDownload` / `descargable` / `canDownload` explícito, se respeta.
 * - Para archivos heredados sin el campo definido, mantiene el comportamiento previo
 *   (Word descargable por defecto, el resto solo lectura en web).
 */
export const isFileDownloadAllowed = (file) => {
  if (!file) return false;
  if (typeof file.allowDownload === "boolean") return file.allowDownload;
  if (typeof file.descargable === "boolean") return file.descargable;
  if (typeof file.canDownload === "boolean") return file.canDownload;
  if (file.allowDownload === "true" || file.allowDownload === 1) return true;
  if (file.allowDownload === "false" || file.allowDownload === 0) return false;
  return isWordFile(file);
};

export const getDefaultAllowDownload = (fileName = "", mime = "") => {
  return isWordFile({ name: fileName, fileType: mime });
};

export const downloadCourseFile = async (e, file, course = null) => {
  if (e) e.stopPropagation();
  const allowed = course ? canDownloadFile(file, course) : isFileDownloadAllowed(file);
  if (!allowed || !file?.url) return;

  const fallbackName = file.name || file.nombre || "Material_Curso";

  try {
    const response = await fetch(file.url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fallbackName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  } catch {
    const link = document.createElement("a");
    link.href = file.url;
    link.download = fallbackName;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};
