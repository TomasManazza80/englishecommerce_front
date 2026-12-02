const express = require("express");
const visitController = require("../controller/visitController");
const { requireAdmin } = require("../controller/diagnosticController");

const visitPublicRouter = express.Router();
visitPublicRouter.post("/track", visitController.track);

const visitAdminRouter = express.Router();
visitAdminRouter.get("/summary", requireAdmin, visitController.summary);

module.exports = { visitPublicRouter, visitAdminRouter };
