const express = require("express");
const { diagnosticController, requireAdmin } = require("../controller/diagnosticController");

const diagnosticRouter = express.Router();
diagnosticRouter.post("/start", diagnosticController.start);
diagnosticRouter.post("/answer", diagnosticController.answer);
diagnosticRouter.post("/replace-listening", diagnosticController.replaceListening);
diagnosticRouter.post("/complete", diagnosticController.complete);

const diagnosticAdminRouter = express.Router();
diagnosticAdminRouter.get("/attempts", requireAdmin, diagnosticController.getAdminAttempts);

module.exports = { diagnosticRouter, diagnosticAdminRouter };
