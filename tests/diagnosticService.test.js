const DIAGNOSTIC_QUESTIONS_BANK = require("../data/diagnosticQuestionsBank");

// Mock models for deterministic pure unit tests without DB side effects
jest.mock("../models/index", () => ({
  DiagnosticQuestion: { count: jest.fn(), findAll: jest.fn(), findByPk: jest.fn() },
  DiagnosticAttempt: { create: jest.fn(), findByPk: jest.fn(), findAll: jest.fn() },
  product: { findAll: jest.fn() },
  user: { findOne: jest.fn() },
}));

const {
  TOTAL_QUESTIONS,
  normalizeSelfAssessed,
  scoreToCefr,
  computeNextScore,
  selectNextQuestion,
  sanitizeQuestion,
  computeSkillScores,
  findRecommendedCourseForLevel,
} = require("../services/diagnosticService");
const { product } = require("../models/index");

const MOCK_QUESTIONS = DIAGNOSTIC_QUESTIONS_BANK.map((q, idx) => ({
  id: idx + 1,
  ...q,
}));

describe("Adaptive Diagnostic Engine", () => {
  test("Question bank has at least 50 questions covering A1-C1 and all 4 skills", () => {
    expect(MOCK_QUESTIONS.length).toBeGreaterThanOrEqual(50);
    const levels = ["A1", "A2", "B1", "B2", "C1"];
    const skills = ["grammar", "vocabulary", "reading", "listening"];
    for (const lvl of levels) {
      const byLvl = MOCK_QUESTIONS.filter((q) => q.level === lvl);
      expect(byLvl.length).toBeGreaterThanOrEqual(10);
      for (const sk of skills) {
        expect(byLvl.some((q) => q.skill === sk)).toBe(true);
      }
    }
  });

  test("Initial calibration maps self-assessed levels accurately", () => {
    expect(normalizeSelfAssessed("Principiante").initialScore).toBe(1.5);
    expect(normalizeSelfAssessed("Básico").initialScore).toBe(2.0);
    expect(normalizeSelfAssessed("Intermedio").initialScore).toBe(3.0);
    expect(normalizeSelfAssessed("Avanzado").initialScore).toBe(4.0);
  });

  test("Adaptive engine reaches C1 when starting at Principiante (1.5) and answering all 15 right", () => {
    let score = 1.5;
    const answers = [];
    const askedIds = [];

    for (let i = 0; i < TOTAL_QUESTIONS; i++) {
      const q = selectNextQuestion(MOCK_QUESTIONS, answers, askedIds, score, false);
      expect(q).not.toBeNull();
      askedIds.push(q.id);
      score = computeNextScore(score, q.difficultyScore, answers.length, "correct");
      answers.push({
        questionId: q.id,
        skill: q.skill,
        isCorrect: true,
        skipped: false,
      });
    }

    expect(answers).toHaveLength(15);
    expect(scoreToCefr(score)).toBe("C1");
    expect(score).toBeGreaterThanOrEqual(4.3);

    // Verifica distribución equilibrada 5/4/3/3
    const counts = answers.reduce((acc, a) => {
      acc[a.skill] = (acc[a.skill] || 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ grammar: 5, vocabulary: 4, reading: 3, listening: 3 });
  });

  test("Adaptive engine drops to A1 when starting at Avanzado (4.0) and failing all 15", () => {
    let score = 4.0;
    const answers = [];
    const askedIds = [];

    for (let i = 0; i < TOTAL_QUESTIONS; i++) {
      const q = selectNextQuestion(MOCK_QUESTIONS, answers, askedIds, score, false);
      askedIds.push(q.id);
      score = computeNextScore(score, q.difficultyScore, answers.length, "wrong");
      answers.push({ questionId: q.id, skill: q.skill, isCorrect: false, skipped: false });
    }

    expect(scoreToCefr(score)).toBe("A1");
    expect(score).toBeLessThan(1.8);
  });

  test("Adaptive engine drops to A1 when starting at Avanzado (4.0) and skipping all 15", () => {
    let score = 4.0;
    const answers = [];
    const askedIds = [];

    for (let i = 0; i < TOTAL_QUESTIONS; i++) {
      const q = selectNextQuestion(MOCK_QUESTIONS, answers, askedIds, score, false);
      askedIds.push(q.id);
      score = computeNextScore(score, q.difficultyScore, answers.length, "skipped");
      answers.push({ questionId: q.id, skill: q.skill, isCorrect: false, skipped: true });
    }

    expect(scoreToCefr(score)).toBe("A1");
    expect(score).toBeLessThan(1.8);
  });

  test("Listening disabled redistributes slots to reading and vocabulary without repeating questions", () => {
    let score = 3.0;
    const answers = [];
    const askedIds = [];

    for (let i = 0; i < TOTAL_QUESTIONS; i++) {
      const q = selectNextQuestion(MOCK_QUESTIONS, answers, askedIds, score, true);
      expect(q).not.toBeNull();
      expect(q.skill).not.toBe("listening");
      expect(askedIds).not.toContain(q.id);
      askedIds.push(q.id);
      answers.push({ questionId: q.id, skill: q.skill, isCorrect: i % 2 === 0, skipped: false });
    }

    expect(new Set(askedIds).size).toBe(15);
  });

  test("sanitizeQuestion never leaks correctOptionId or didacticExplanation", () => {
    const sanitized = sanitizeQuestion(MOCK_QUESTIONS[0]);
    expect(sanitized.correctOptionId).toBeUndefined();
    expect(sanitized.didacticExplanation).toBeUndefined();
    expect(sanitized.options).toHaveLength(4);
    expect(sanitized.skillLabel).toBeDefined();
  });

  test("computeSkillScores returns per-skill percentages", () => {
    const scores = computeSkillScores([
      { skill: "grammar", isCorrect: true },
      { skill: "grammar", isCorrect: false },
      { skill: "vocabulary", isCorrect: true },
    ]);
    expect(scores.grammar.percentage).toBe(50);
    expect(scores.vocabulary.percentage).toBe(100);
    expect(scores.listening.percentage).toBeNull();
  });

  test("findRecommendedCourseForLevel matches best course per CEFR level A1-C1", async () => {
    product.findAll.mockResolvedValue([
      { id: 1, nombre: "curso de programacion", categoria: "VIAJE", subcategoria: "B1 / B2", esInfoproducto: true, descripcion: "complejo", imagenes: [], variantes: [] },
      { id: 10, nombre: "CURSO VIP: MASTERCLASS DE INGLÉS COMPLETO", categoria: "Cursos de Inglés", esInfoproducto: true, descripcion: "Domina el inglés desde cero a avanzado.", imagenes: [], variantes: [] },
      { id: 11, nombre: "INGLÉS PARA NEGOCIOS Y ENTREVISTAS", categoria: "Cursos de Inglés", esInfoproducto: true, descripcion: "Vocabulario profesional y entrevistas.", imagenes: [], variantes: [] },
      { id: 12, nombre: "INGLÉS CONVERSACIONAL - FLUIDEZ RÁPIDA", categoria: "Cursos de Inglés", esInfoproducto: true, descripcion: "Diálogos y role-play para fluidez.", imagenes: [], variantes: [] },
      { id: 13, nombre: "PREPARACIÓN IELTS / TOEFL INTENSIVO", categoria: "Cursos de Inglés", esInfoproducto: true, descripcion: "Preparación intensiva IELTS y TOEFL.", imagenes: [], variantes: [] },
      { id: 14, nombre: "INGLÉS PARA VIAJES Y TURISMO", categoria: "Cursos de Inglés", esInfoproducto: true, descripcion: "Vocabulario esencial para viajar.", imagenes: [], variantes: [] },
    ]);

    expect((await findRecommendedCourseForLevel("A1")).id).toBe(10);
    expect((await findRecommendedCourseForLevel("A2")).id).toBe(14);
    expect((await findRecommendedCourseForLevel("B1")).id).toBe(12);
    expect((await findRecommendedCourseForLevel("B2")).id).toBe(11);
    expect((await findRecommendedCourseForLevel("C1")).id).toBe(13);
  });
});
