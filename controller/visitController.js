const { Op } = require("sequelize");
const { SiteVisit, user } = require("../models/index");

let visitTableReady = false;
async function ensureVisitTable() {
  if (visitTableReady) return;
  await SiteVisit.sync();
  visitTableReady = true;
}

const visitController = {
  async track(req, res) {
    try {
      await ensureVisitTable();
      const { visitorKey, entryPath } = req.body || {};
      const safeKey = String(visitorKey || "").trim().slice(0, 120);
      if (!safeKey) {
        return res.status(400).json({ error: "visitorKey requerido." });
      }
      await SiteVisit.create({
        visitorKey: safeKey,
        entryPath: String(entryPath || "/").slice(0, 200),
      });
      return res.status(201).json({ tracked: true });
    } catch (error) {
      console.error("VISIT_TRACK_ERROR:", error);
      return res.status(500).json({ error: "Error registrando ingreso." });
    }
  },

  async summary(req, res) {
    try {
      await ensureVisitTable();
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const [totalEntries, uniqueVisitors, todayEntries, registeredUsers] = await Promise.all([
        SiteVisit.count(),
        SiteVisit.count({ distinct: true, col: "visitorKey" }),
        SiteVisit.count({ where: { createdAt: { [Op.gte]: startOfToday } } }),
        user.count(),
      ]);

      return res.status(200).json({
        totalEntries,
        uniqueVisitors,
        todayEntries,
        registeredUsers,
      });
    } catch (error) {
      console.error("VISIT_SUMMARY_ERROR:", error);
      return res.status(500).json({ error: "Error obteniendo resumen de ingresos." });
    }
  },
};

module.exports = visitController;
