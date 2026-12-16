import { describe, it, expect } from "vitest";
import {
  DEFAULT_HOME_CATEGORIES,
  normalizeCourseAudienceSlug,
  resolveCourseHomeCategorySlug,
  findHomeCategoryByCourse,
} from "../utils/homeCategoryUtils";

describe("homeCategoryUtils", () => {
  const customCategories = [
    ...DEFAULT_HOME_CATEGORIES,
    {
      id: 10,
      slug: "ingles-para-empresas",
      title: "Inglés para Empresas",
      emoji: "💼",
      isDefault: false,
      isActive: true,
    },
  ];

  it("matches explicit custom home category slug without falling back to heuristics", () => {
    const course = {
      nombre: "Reading & Speaking for Companies",
      categoria: "Reading",
      audience: "ingles-para-empresas",
    };

    expect(normalizeCourseAudienceSlug(course.audience, customCategories)).toBe(
      "ingles-para-empresas"
    );
    expect(resolveCourseHomeCategorySlug(course, customCategories)).toBe(
      "ingles-para-empresas"
    );
    expect(findHomeCategoryByCourse(course, customCategories).title).toBe(
      "Inglés para Empresas"
    );
  });

  it("maps legacy aliases (students, teachers, profesionales, reading) to default slugs", () => {
    expect(normalizeCourseAudienceSlug("students", customCategories)).toBe("estudiantes");
    expect(normalizeCourseAudienceSlug("teachers", customCategories)).toBe("docentes");
    expect(normalizeCourseAudienceSlug("profesionales", customCategories)).toBe("docentes");
    expect(normalizeCourseAudienceSlug("reading", customCategories)).toBe("lectura");
  });

  it("respects explicit audience=estudiantes even if name contains reading", () => {
    const course = {
      nombre: "Reading Comprehension for Students",
      categoria: "Práctica",
      audience: "estudiantes",
    };
    expect(resolveCourseHomeCategorySlug(course, customCategories)).toBe("estudiantes");
  });

  it("falls back to keyword heuristics only when audience is empty", () => {
    expect(
      resolveCourseHomeCategorySlug(
        { nombre: "Historia en Inglés", categoria: "Lectura", audience: "" },
        customCategories
      )
    ).toBe("lectura");
    expect(
      resolveCourseHomeCategorySlug(
        { nombre: "Curso Docente B2", categoria: "General", audience: "" },
        customCategories
      )
    ).toBe("docentes");
    expect(
      resolveCourseHomeCategorySlug(
        { nombre: "Grammar Maps", categoria: "Gramática", audience: "" },
        customCategories
      )
    ).toBe("estudiantes");
  });
});
