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

export const isWordDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return (
    /\.(docx?|rtf)(\?|$|#)/.test(nm) ||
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
    badge === "video" ||
    badge === "audio" ||
    /\.(mp4|webm|mov|mp3|wav|ogg|m4a)(\?|$|#)/.test(nm) ||
    /\.(mp4|webm|mov|mp3|wav|ogg|m4a)(\?|$|#)/.test(url)
  );
};

export const isOfficeDocument = (file) => {
  if (!file) return false;
  const nm = String(file.name || file.nombre || file.url || "").toLowerCase();
  const ft = String(file.fileType || file.tipo || "").toLowerCase();
  const badge = String(file.badge || "").toLowerCase();
  return (
    /\.(pptx?|docx?|xlsx?|rtf)(\?|$|#)/.test(nm) ||
    ft.includes("presentation") ||
    ft.includes("powerpoint") ||
    ft.includes("word") ||
    ft.includes("msword") ||
    ft.includes("excel") ||
    ft.includes("spreadsheet") ||
    ["ppt", "pptx", "powerpoint", "word", "excel"].includes(badge)
  );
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
  return isPdfDocument(file) || isImageDocument(file) || !isOfficeDocument(file);
};

export const isPrintableMapFile = (file, course = null) => {
  if (!supportsDirectPrintFormat(file)) return false;

  if (file.allowPrint === false) return false;

  const isExplicitMap = Boolean(
    file.allowPrint === true ||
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
