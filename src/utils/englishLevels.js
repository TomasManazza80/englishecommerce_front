export const ENGLISH_LEVELS = [
  { code: "A1", label: "A1 · Principiante (Beginner)", short: "A1 · Principiante" },
  { code: "A2", label: "A2 · Elemental (Elementary)", short: "A2 · Elemental" },
  { code: "A1 / A2", label: "A1 / A2 · Básico Inicial", short: "A1 / A2 · Básico" },
  { code: "B1", label: "B1 · Intermedio (Intermediate)", short: "B1 · Intermedio" },
  { code: "B2", label: "B2 · Intermedio Alto (Upper-Intermediate)", short: "B2 · Intermedio Alto" },
  { code: "B1 / B2", label: "B1 / B2 · Intermedio a Intermedio Alto", short: "B1 / B2 · Intermedio" },
  { code: "C1", label: "C1 · Avanzado (Advanced)", short: "C1 · Avanzado" },
  { code: "C2", label: "C2 · Dominio / Bilingüe (Proficiency)", short: "C2 · Dominio" },
  { code: "Todos los niveles", label: "Todos los niveles (A1 – C2)", short: "Todos los niveles" }
];

export const formatCourseLevelShort = (subcategoria = "") => {
  const raw = String(subcategoria || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const matched = ENGLISH_LEVELS.find(
    (lvl) =>
      lvl.label.toLowerCase() === lower ||
      lvl.code.toLowerCase() === lower ||
      lvl.short.toLowerCase() === lower
  );
  if (matched) return matched.short;
  return raw;
};

export const extractPrimaryCefrCode = (subcategoria = "", fallback = "b2") => {
  const lower = String(subcategoria || "").toLowerCase();
  const match = lower.match(/\b(a1|a2|b1|b2|c1|c2)\b/);
  return match ? match[1] : String(fallback || "b2").toLowerCase();
};

export const matchesCefrLevelFilter = (course, selectedCefr = "") => {
  const target = String(selectedCefr || "").trim().toLowerCase();
  if (!target) return true;

  const sub = String(course?.subcategoria || "").toLowerCase();
  const lbl = String(course?.levelLabel || "").toLowerCase();
  const lvl = String(course?.level || "").toLowerCase();
  const combined = `${sub} ${lbl}`.trim();

  if (combined.includes("todos los niveles")) return true;
  if (lvl === target) return true;
  const regex = new RegExp(`\\b${target}\\b`, "i");
  return regex.test(combined);
};
