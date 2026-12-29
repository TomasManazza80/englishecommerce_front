const MAP_MATERIAL_REGEX =
  /(?:\bmapas?\b|\bmaps?\b|(?:gramma(?:r)?|vocab(?:ulary)?|mind|visual)\s*maps?|mapas?(?:gramat|mental|visual))/i;

const PRINTABLE_MAP_DESC_REGEX =
  /(?:\b\d+\s*mapas?\b|\bmapas?\s+(?:de|gramatical\w*|visual\w*|mental\w*)|\bgramma(?:r)?\s*maps?\b|\bdisponibles?\s+para\s+imprimir\b|\baptos?\s+para\s+imprimir\b|\bpara\s+imprimir\b)/i;

export const normalizeMatchText = (value = "") =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_\-./]+/g, " ")
    .trim();

export const stripAttachmentParams = (rawUrl = "") => {
  const str = String(rawUrl || "").trim();
  if (!str || str.startsWith("data:") || str.startsWith("blob:")) return str;
  try {
    const parsed = new URL(str);
    parsed.searchParams.delete("ik-attachment");
    parsed.searchParams.delete("download");
    parsed.searchParams.delete("dl");
    return parsed.toString();
  } catch {
    return str;
  }
};

export const isWordDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || "").toLowerCase();
  const url = String(file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return (
    /\.(docx?|docm|rtf|odt)(\?|$|#)/.test(nm) ||
    /\.(docx?|docm|rtf|odt)(\?|$|#)/.test(url) ||
    ft.includes("word") ||
    ft.includes("msword") ||
    ft.includes("officedocument.wordprocessingml") ||
    badge === "word"
  );
};

export const isPdfDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || "").toLowerCase();
  const url = String(file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return (
    ft.includes("pdf") ||
    badge === "pdf" ||
    /\.pdf(\?|$|#)/.test(nm) ||
    /\.pdf(\?|$|#)/.test(url)
  );
};

export const isImageDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || "").toLowerCase();
  const url = String(file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return (
    ft.startsWith("image/") ||
    badge === "imagen" ||
    badge === "image" ||
    badge === "img" ||
    /\.(png|jpe?g|gif|webp|svg)(\?|$|#)/.test(nm) ||
    /\.(png|jpe?g|gif|webp|svg)(\?|$|#)/.test(url)
  );
};

export const isMediaDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || "").toLowerCase();
  const url = String(file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return (
    ft.includes("video") ||
    ft.includes("audio") ||
    ["video", "vid", "audio", "aud"].includes(badge) ||
    /\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a)(\?|$|#)/.test(nm) ||
    /\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a)(\?|$|#)/.test(url)
  );
};

export const isOfficeDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || "").toLowerCase();
  const url = String(file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  const officeExtRegex = /\.(pptx?|ppsx?|pptm|potx?|docx?|docm|xlsx?|xlsm|rtf|odp|odt|ods)(\?|$|#)/;
  return (
    officeExtRegex.test(nm) ||
    officeExtRegex.test(url) ||
    ft.includes("presentation") ||
    ft.includes("powerpoint") ||
    ft.includes("word") ||
    ft.includes("msword") ||
    ft.includes("excel") ||
    ft.includes("spreadsheet") ||
    ft.includes("opendocument") ||
    ["ppt", "pptx", "ppsx", "powerpoint", "word", "excel"].includes(badge)
  );
};

export const supportsOfficeWebViewer = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || "").toLowerCase();
  const url = String(file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();

  if (/\.(rtf|odp|odt|ods)(\?|$|#)/.test(nm) || /\.(rtf|odp|odt|ods)(\?|$|#)/.test(url)) {
    return false;
  }

  const officeWebRegex = /\.(pptx?|ppsx?|pptm|potx?|docx?|docm|xlsx?|xlsm)(\?|$|#)/;
  return (
    officeWebRegex.test(nm) ||
    officeWebRegex.test(url) ||
    ft.includes("presentation") ||
    ft.includes("powerpoint") ||
    ft.includes("wordprocessingml") ||
    ft.includes("msword") ||
    ft.includes("spreadsheetml") ||
    ft.includes("ms-excel") ||
    ["ppt", "pptx", "ppsx", "powerpoint", "word", "excel"].includes(badge)
  );
};

export const hasHqPdfPreview = (file) =>
  Boolean(file && typeof file.previewPdfUrl === "string" && file.previewPdfUrl.trim());

export const getSafeWebPreviewUrl = (file, apiUrl = "") => {
  if (!file?.url && !hasHqPdfPreview(file)) return null;

  if (hasHqPdfPreview(file)) {
    const cleanPdfUrl = stripAttachmentParams(file.previewPdfUrl);
    if (cleanPdfUrl.startsWith("blob:")) return cleanPdfUrl;
    const base = apiUrl
      ? `${String(apiUrl).replace(/\/$/, "")}/api/auth/imagekit/print-proxy?url=${encodeURIComponent(cleanPdfUrl)}`
      : cleanPdfUrl;
    return base.includes("#")
      ? base
      : `${base}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`;
  }

  const cleanUrl = stripAttachmentParams(file.url);
  if (!cleanUrl || cleanUrl.startsWith("data:")) return null;

  const isLocalUrl = /^(https?:\/\/)?(localhost|127\.0\.0\.1|192\.168\.|10\.)/i.test(cleanUrl);
  const isHttpUrl = /^https?:\/\//i.test(cleanUrl);

  if (isOfficeDocument(file)) {
    if (!supportsOfficeWebViewer(file) || !isHttpUrl || isLocalUrl || cleanUrl.startsWith("blob:")) {
      return null;
    }
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(cleanUrl)}`;
  }

  if (isPdfDocument(file)) {
    if (cleanUrl.startsWith("blob:")) return cleanUrl;
    const base = apiUrl
      ? `${String(apiUrl).replace(/\/$/, "")}/api/auth/imagekit/print-proxy?url=${encodeURIComponent(cleanUrl)}`
      : cleanUrl;
    return base.includes("#")
      ? base
      : `${base}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`;
  }

  if (isImageDocument(file) || isMediaDocument(file)) {
    return cleanUrl;
  }

  return null;
};

export const isMapCourse = (course) => {
  if (!course) return false;
  const primary = normalizeMatchText(
    [course.nombre, course.categoria, course.subcategoria].filter(Boolean).join(" ")
  );
  if (MAP_MATERIAL_REGEX.test(primary)) return true;

  const desc = normalizeMatchText(course.descripcion || "");
  return PRINTABLE_MAP_DESC_REGEX.test(desc);
};

export const supportsDirectPrintFormat = (file) => {
  if (!file || isMediaDocument(file)) return false;
  return isPdfDocument(file) || hasHqPdfPreview(file) || isImageDocument(file) || !isOfficeDocument(file);
};

export const canPrintFile = (file, course = null) => {
  if (!supportsDirectPrintFormat(file)) return false;

  if (typeof file.allowPrint === "boolean") return file.allowPrint;
  if (file.viewOnly === true) return false;

  const isExplicitMap = Boolean(
    file.printable === true ||
      file.esMapa === true ||
      file.isMap === true
  );

  if (isExplicitMap) return true;

  const fileText = normalizeMatchText(
    [file.name, file.nombre, file.badge, file.tipo, file.category].filter(Boolean).join(" ")
  );

  return MAP_MATERIAL_REGEX.test(fileText) || isMapCourse(course);
};

export const isPrintableMapFile = (file, course = null) => canPrintFile(file, course);

export const canViewFile = (file) => {
  if (!file) return false;
  if (typeof file.allowView === "boolean") return file.allowView;
  return true;
};

export const canDownloadFile = (file, course = null) => {
  if (!file) return false;

  if (typeof file.allowDownload === "boolean") return file.allowDownload;
  if (typeof file.descargable === "boolean") return file.descargable;
  if (typeof file.canDownload === "boolean") return file.canDownload;
  if (file.allowDownload === "true" || file.allowDownload === 1) return true;
  if (file.allowDownload === "false" || file.allowDownload === 0) return false;
  if (file.viewOnly === true) return false;

  return isWordDocument(file) && !canPrintFile(file, course);
};

export const isViewOnlyFile = (file, course = null) =>
  canViewFile(file) && !canDownloadFile(file, course) && !canPrintFile(file, course);

export const getFilePermissions = (file, course = null) => {
  const canSupportPrint = supportsDirectPrintFormat(file);
  const allowView = canViewFile(file);
  const allowDownload = canDownloadFile(file, course);
  const allowPrint = canPrintFile(file, course);
  return {
    allowView,
    allowDownload,
    allowPrint,
    viewOnly: allowView && !allowDownload && !allowPrint,
    canSupportPrint
  };
};

export const withDefaultFilePermissions = (file, course = null) => {
  const perms = getFilePermissions(file, course);
  return {
    ...file,
    allowView: perms.allowView,
    allowDownload: perms.allowDownload,
    allowPrint: perms.allowPrint,
    viewOnly: perms.viewOnly,
    esMapa: perms.allowPrint
  };
};

export const buildUpdatedFilePermissions = (file, action, course = null) => {
  const current = getFilePermissions(file, course);
  let nextView = current.allowView;
  let nextDownload = current.allowDownload;
  let nextPrint = current.allowPrint;

  if (action?.toggle === "view") {
    nextView = !current.allowView;
  } else if (action?.toggle === "download") {
    nextDownload = !current.allowDownload;
  } else if (action?.toggle === "print") {
    if (current.canSupportPrint) {
      nextPrint = !current.allowPrint;
    }
  } else {
    if (typeof action?.allowView === "boolean") nextView = action.allowView;
    if (typeof action?.allowDownload === "boolean") nextDownload = action.allowDownload;
    if (typeof action?.allowPrint === "boolean") {
      nextPrint = current.canSupportPrint ? action.allowPrint : false;
    }
  }

  const nextViewOnly = nextView && !nextDownload && !nextPrint;

  return {
    ...file,
    allowView: nextView,
    allowDownload: nextDownload,
    allowPrint: nextPrint,
    viewOnly: nextViewOnly,
    esMapa: nextPrint
  };
};

export const getFilePermissionBadgeMeta = (file, course = null) => {
  const { allowView, allowDownload, allowPrint } = getFilePermissions(file, course);

  if (allowView && allowDownload && allowPrint) {
    return {
      label: "Ver • Descargar • Imprimir",
      shortLabel: "Ver + Descargar + Imprimir",
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200"
    };
  }
  if (allowView && allowDownload) {
    return {
      label: "Ver • Descargar",
      shortLabel: "Ver + Descargar",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200"
    };
  }
  if (allowView && allowPrint) {
    return {
      label: "Ver • Imprimir",
      shortLabel: "Ver + Imprimir",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200"
    };
  }
  if (allowView) {
    return {
      label: "Solo ver en web",
      shortLabel: "Solo ver",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200"
    };
  }
  if (allowDownload && allowPrint) {
    return {
      label: "Descargar • Imprimir",
      shortLabel: "Descargar + Imprimir",
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200"
    };
  }
  if (allowDownload) {
    return {
      label: "Solo descargar",
      shortLabel: "Descargable",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200"
    };
  }
  if (allowPrint) {
    return {
      label: "Solo imprimir",
      shortLabel: "Imprimible",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200"
    };
  }
  return {
    label: "Sin acceso",
    shortLabel: "Bloqueado",
    badgeClass: "bg-neutral-100 text-neutral-600 border-neutral-200"
  };
};

export const summarizeCourseFilePermissions = (files = [], course = null) => {
  const list = Array.isArray(files) ? files : [];
  let viewable = 0;
  let downloadable = 0;
  let printable = 0;
  let viewOnly = 0;

  list.forEach((file) => {
    const perms = getFilePermissions(file, course);
    if (perms.allowView) viewable += 1;
    if (perms.allowDownload) downloadable += 1;
    if (perms.allowPrint) printable += 1;
    if (perms.viewOnly) viewOnly += 1;
  });

  return {
    total: list.length,
    viewable,
    downloadable,
    printable,
    viewOnly
  };
};
