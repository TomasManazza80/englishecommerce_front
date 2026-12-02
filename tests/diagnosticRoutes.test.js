const express = require("express");
const request = require("supertest");

jest.mock("../services/diagnosticService", () => ({
  startDiagnosticAttempt: jest.fn(),
  submitDiagnosticAnswer: jest.fn(),
  replaceListeningQuestion: jest.fn(),
  completeDiagnosticAttempt: jest.fn(),
  listAttemptsForAdmin: jest.fn(),
}));

jest.mock("../services/auth/auth", () => ({
  verifyToken: jest.fn(),
}));

jest.mock("../models/index", () => ({
  user: { findOne: jest.fn() },
}));

const diagnosticService = require("../services/diagnosticService");
const { verifyToken } = require("../services/auth/auth");
const { user } = require("../models/index");
const { diagnosticRouter, diagnosticAdminRouter } = require("../routes/diagnosticRoutes");

const app = express();
app.use(express.json());
app.use("/api/diagnostic", diagnosticRouter);
app.use("/api/admin/diagnostic", diagnosticAdminRouter);

describe("Diagnostic API Routes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("POST /api/diagnostic/start returns sanitized question without correctOptionId", async () => {
    diagnosticService.startDiagnosticAttempt.mockResolvedValue({
      attemptId: 101,
      totalQuestions: 15,
      questionNumber: 1,
      question: {
        id: 1,
        level: "A2",
        skill: "grammar",
        prompt: "Choose the right verb",
        options: [{ id: "a", text: "went" }],
      },
    });

    const res = await request(app)
      .post("/api/diagnostic/start")
      .send({ selfAssessedLevel: "basico" });

    expect(res.status).toBe(201);
    expect(res.body.attemptId).toBe(101);
    expect(res.body.question.correctOptionId).toBeUndefined();
    expect(res.body.question.didacticExplanation).toBeUndefined();
  });

  test("POST /api/diagnostic/answer validates required fields and delegates to service", async () => {
    const badRes = await request(app).post("/api/diagnostic/answer").send({ attemptId: 101 });
    expect(badRes.status).toBe(400);

    diagnosticService.submitDiagnosticAnswer.mockResolvedValue({
      isCompleted: false,
      questionNumber: 2,
      answeredCount: 1,
      totalQuestions: 15,
      nextQuestion: { id: 2, prompt: "Next", options: [] },
    });

    const okRes = await request(app)
      .post("/api/diagnostic/answer")
      .send({ attemptId: 101, questionId: 1, selectedOptionId: "a", timeSpentMs: 1200 });

    expect(okRes.status).toBe(200);
    expect(okRes.body.questionNumber).toBe(2);
    expect(okRes.body.nextQuestion.correctOptionId).toBeUndefined();
  });

  test("GET /api/admin/diagnostic/attempts rejects missing token (401) and non-admin (403)", async () => {
    const unauth = await request(app).get("/api/admin/diagnostic/attempts");
    expect(unauth.status).toBe(401);

    verifyToken.mockResolvedValue({ userId: 5, email: "student@test.com", role: "user" });
    user.findOne.mockResolvedValue({ id: 5, email: "student@test.com", role: "user" });

    const forbidden = await request(app)
      .get("/api/admin/diagnostic/attempts")
      .set("Authorization", "Bearer student-jwt");
    expect(forbidden.status).toBe(403);

    verifyToken.mockResolvedValue({ userId: 1, email: "admin@test.com", role: "admin" });
    user.findOne.mockResolvedValue({ id: 1, email: "admin@test.com", role: "admin" });
    diagnosticService.listAttemptsForAdmin.mockResolvedValue([{ id: 101, finalCefrLevel: "B1" }]);

    const adminRes = await request(app)
      .get("/api/admin/diagnostic/attempts")
      .set("Authorization", "Bearer admin-jwt");
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toHaveLength(1);
  });
});
