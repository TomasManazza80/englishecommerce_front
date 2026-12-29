import { describe, it, expect } from "vitest";
import {
  DEFAULT_HOME_CATEGORIES,
  normalizeCourseAudienceSlug,
  resolveCourseHomeCategorySlug,
  findHomeCategoryByCourse,
  resolveSectionDesktopCols,
  resolveSectionGridCols,
  getSectionCardBasisClass,
  sortCoursesForHomeGrid,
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

  it("resolves section grid columns, card basis classes, and sorts courses by homeOrder then id", () => {
    expect(resolveSectionDesktopCols({ layoutStyle: "student", gridCols: null })).toBe(4);
    expect(resolveSectionDesktopCols({ layoutStyle: "teacher", gridCols: null })).toBe(5);
    expect(resolveSectionDesktopCols({ layoutStyle: "student", gridCols: 3 })).toBe(3);

    expect(resolveSectionGridCols({ layoutStyle: "student", gridCols: 3 }, "lg")).toBe(3);
    expect(resolveSectionGridCols({ layoutStyle: "student", gridCols: 3 }, "sm")).toBe(3);
    expect(resolveSectionGridCols({ layoutStyle: "student", gridCols: 3 }, "base")).toBe(2);

    expect(getSectionCardBasisClass({ gridCols: 2 })).toContain("lg:basis-[calc(50%-0.75rem)]");
    expect(getSectionCardBasisClass({ gridCols: 3 })).toContain("lg:basis-[calc(33.333%-0.9rem)]");
    expect(getSectionCardBasisClass({ gridCols: 5 })).toContain("lg:basis-[calc(20%-0.85rem)]");

    const sorted = sortCoursesForHomeGrid([
      { id: 5, homeOrder: 2 },
      { id: 3, homeOrder: 0 },
      { id: 2, homeOrder: 0 },
      { id: 9, homeOrder: 1 },
    ]);
    expect(sorted.map((c) => c.id)).toEqual([2, 3, 9, 5]);
  });
});
