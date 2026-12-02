import express from 'express';
import pronunciationController from '../controller/pronunciationController.js';

const router = express.Router();

// Admin routes for managing tasks
router.post("/activities", pronunciationController.createActivity);
router.get("/activities", pronunciationController.getActivities);
router.put("/activities/:id", pronunciationController.updateActivity);
router.get("/activities/:id/access", pronunciationController.checkPackAccess);
router.post("/activities/:id/clone", pronunciationController.cloneActivity);
router.post("/tasks", pronunciationController.createTask);
router.get("/tasks", pronunciationController.getTasks);
router.put("/tasks/:id", pronunciationController.updateTask);
router.delete("/tasks/:id", pronunciationController.deleteTask);

// Student route for evaluating pronunciation
router.post("/evaluate", pronunciationController.evaluateAttempt);
router.post("/evaluate-open", pronunciationController.evaluateOpenAnswer);
router.post("/evaluate-scenario", pronunciationController.evaluateScenario);
router.post("/summarize-scenario", pronunciationController.summarizeScenario);
router.post("/activity-complete", pronunciationController.completeActivity);
router.post('/companion-context', pronunciationController.getCompanionContext);
router.post("/generate-tasks", pronunciationController.generateTasks);
router.post("/chat", pronunciationController.chatConversation);
router.get("/chat-history/:courseName", pronunciationController.getChatHistory);

// Leaderboard route
router.get("/leaderboard", pronunciationController.getLeaderboard);

// Generate from PDF route
router.post("/generate-from-pdf", pronunciationController.generateFromPdfUrl);

export default router;
