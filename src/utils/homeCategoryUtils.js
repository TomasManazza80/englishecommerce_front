export const DEFAULT_HOME_CATEGORIES = [
  {
    id: "default-estudiantes",
    slug: "estudiantes",
    title: "Para estudiantes",
    badge: "Nivel A1-C2",
    description:
      "Recursos prácticos, interactivos y motivadores con tutor IA para aprender y mejorar tu fluidez a tu ritmo.",
    icon: "school",
    emoji: "🎓",
    pillLabel: "Para Estudiantes",
    ctaLabel: "Ver todos",
    ctaLink: "/products?audience=students",
    layoutStyle: "student",
    sortOrder: 1,
    isDefault: true,
    isActive: true
  },
  {
    id: "default-docentes",
    slug: "docentes",
    title: "Para docentes",
    badge: "Teacher Ready",
    description:
      "Materiales listos para usar en el aula o clases online que ahorran horas de preparación y potencian tus clases.",
    icon: "groups",
    emoji: "👩‍🏫",
    pillLabel: "Para Docentes",
    ctaLabel: "Ver packs docentes",
    ctaLink: "/products?audience=teachers",
    layoutStyle: "teacher",
    sortOrder: 2,
    isDefault: true,
    isActive: true
  },
  {
    id: "default-lectura",
    slug: "lectura",
    title: "Reading for Pleasure",
    badge: "Audiobooks + Glosario",
    description:
      "Historias fascinantes para disfrutar de la lectura en inglés, enriquecer tu vocabulario natural y sumergirte en nuevos mundos.",
    icon: "auto_stories",
    emoji: "📖",
    pillLabel: "Reading for Pleasure & Historias",
    ctaLabel: "Ver biblioteca completa",
    ctaLink: "/mis-cursos",
    layoutStyle: "reading",
    sortOrder: 3,
    isDefault: true,
    isActive: true
  }
];

export const HOME_CATEGORY_ICONS = [
  { icon: "school", label: "Estudiantes" },
  { icon: "groups", label: "Docentes" },
  { icon: "auto_stories", label: "Lectura" },
  { icon: "business_center", label: "Empresas" },
  { icon: "workspace_premium", label: "Exámenes" },
  { icon: "flight_takeoff", label: "Viajes" },
  { icon: "record_voice_over", label: "Speaking" },
  { icon: "psychology", label: "IA / Mental" },
  { icon: "child_care", label: "Kids" },
  { icon: "menu_book", label: "Guías" },
  { icon: "star", label: "Destacados" },
  { icon: "public", label: "Global" }
];

export const HOME_CATEGORY_EMOJIS = [
  "🎓",
  "👩‍🏫",
  "📖",
  "💼",
  "✈️",
  "🏆",
  "🧠",
  "🎤",
  "🌱",
  "🚀",
  "🌟",
  "📚"
];

export const LAYOUT_STYLE_OPTIONS = [
  { value: "student", label: "Tarjetas completas (4 cols — con precio y métricas)" },
  { value: "teacher", label: "Tarjetas compactas (5 cols — ideal para packs)" },
  { value: "reading", label: "Tarjetas de lectura (4 cols — con audio y nivel)" }
];

const AUDIENCE_ALIASES = {
  students: "estudiantes",
  estudiante: "estudiantes",
  estudiantes: "estudiantes",
  teachers: "docentes",
  teacher: "docentes",
  docente: "docentes",
  docentes: "docentes",
  profesionales: "docentes",
  professionals: "docentes",
  reading: "lectura",
  lectura: "lectura"
};

export const normalizeCourseAudienceSlug = (
  rawAudience,
  homeCategories = DEFAULT_HOME_CATEGORIES
) => {
  const aud = String(rawAudience || "").trim().toLowerCase();
  if (!aud) return null;

  const list = Array.isArray(homeCategories) && homeCategories.length > 0
    ? homeCategories
    : DEFAULT_HOME_CATEGORIES;

  const exactMatch = list.find((c) => String(c.slug || "").toLowerCase() === aud);
  if (exactMatch) return exactMatch.slug;

  const aliased = AUDIENCE_ALIASES[aud];
  if (aliased) {
    const aliasMatch = list.find((c) => String(c.slug || "").toLowerCase() === aliased);
    return aliasMatch ? aliasMatch.slug : aliased;
  }

  return null;
};

export const resolveCourseHomeCategorySlug = (
  course,
  homeCategories = DEFAULT_HOME_CATEGORIES
) => {
  const explicit = normalizeCourseAudienceSlug(course?.audience, homeCategories);
  if (explicit) return explicit;

  const catLower = String(course?.categoria || "").toLowerCase();
  const nameLower = String(course?.nombre || "").toLowerCase();
  const descLower = String(course?.descripcion || "").toLowerCase();
  const combined = `${catLower} ${nameLower} ${descLower}`;

  if (
    catLower.includes("reading") ||
    catLower.includes("lectura") ||
    combined.includes("reading for pleasure") ||
    nameLower.includes("reading") ||
    nameLower.includes("audiobook") ||
    nameLower.includes("historia")
  ) {
    return "lectura";
  }

  if (
    catLower.includes("docente") ||
    catLower.includes("profesor") ||
    catLower.includes("especialización docente") ||
    nameLower.includes("docente") ||
    nameLower.includes("teaching") ||
    nameLower.includes("negocios") ||
    nameLower.includes("corporate") ||
    nameLower.includes("entrevistas")
  ) {
    return "docentes";
  }

  return "estudiantes";
};

export const findHomeCategoryByCourse = (
  course,
  homeCategories = DEFAULT_HOME_CATEGORIES
) => {
  const list = Array.isArray(homeCategories) && homeCategories.length > 0
    ? homeCategories
    : DEFAULT_HOME_CATEGORIES;
  const slug = resolveCourseHomeCategorySlug(course, list);
  return (
    list.find((c) => String(c.slug || "").toLowerCase() === slug) ||
    list[0] ||
    DEFAULT_HOME_CATEGORIES[0]
  );
};

export const GRID_COLS_OPTIONS = [
  { value: "", label: "Automático" },
  { value: "2", label: "2 columnas" },
  { value: "3", label: "3 columnas" },
  { value: "4", label: "4 columnas" },
  { value: "5", label: "5 columnas" }
];

export const resolveSectionDesktopCols = (category = {}) => {
  const explicit = Number(category?.gridCols);
  if (Number.isInteger(explicit) && explicit >= 2 && explicit <= 5) {
    return explicit;
  }
  return category?.layoutStyle === "teacher" ? 5 : 4;
};

export const resolveSectionGridCols = (category = {}, breakpoint = "lg") => {
  if (breakpoint === "base") return 2;
  const desktopCols = resolveSectionDesktopCols(category);
  if (breakpoint === "sm") {
    if (desktopCols === 2) return 2;
    if (desktopCols === 3 || category?.layoutStyle === "teacher") return 3;
    return 2;
  }
  return desktopCols;
};

export const getSectionCardBasisClass = (category = {}) => {
  const desktopCols = resolveSectionDesktopCols(category);
  if (desktopCols === 2) {
    return "basis-[calc(50%-0.35rem)] sm:basis-[calc(50%-0.55rem)] lg:basis-[calc(50%-0.75rem)]";
  }
  if (desktopCols === 3) {
    return "basis-[calc(50%-0.35rem)] sm:basis-[calc(33.333%-0.7rem)] lg:basis-[calc(33.333%-0.9rem)]";
  }
  if (desktopCols === 5) {
    return "basis-[calc(50%-0.35rem)] sm:basis-[calc(33.333%-0.7rem)] lg:basis-[calc(20%-0.85rem)]";
  }
  return "basis-[calc(50%-0.35rem)] sm:basis-[calc(50%-0.55rem)] lg:basis-[calc(25%-1rem)]";
};

export const sortCoursesForHomeGrid = (courses = []) => {
  if (!Array.isArray(courses)) return [];
  return [...courses].sort((a, b) => {
    const orderA = Number.isFinite(Number(a?.homeOrder)) ? Number(a.homeOrder) : 0;
    const orderB = Number.isFinite(Number(b?.homeOrder)) ? Number(b.homeOrder) : 0;
    if (orderA !== orderB) return orderA - orderB;
    return Number(a?.id || 0) - Number(b?.id || 0);
  });
};
