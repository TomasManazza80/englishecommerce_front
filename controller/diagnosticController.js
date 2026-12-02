const diagnosticService = require("../services/diagnosticService");
const { verifyToken } = require("../services/auth/auth");
const { user } = require("../models/index");

async function extractOptionalAuthUser(req) {
  const header = req.headers?.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return await verifyToken(token);
  } catch {
    return null;
  }
}

async function requireAdmin(req, res, next) {
  try {
    const header = req.headers?.authorization || "";
    if (!header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Autenticación requerida." });
    }
    const token = header.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: "Token requerido." });
    }

    const decoded = await verifyToken(token);
    const dbUser = await user.findOne({
      where: decoded.userId ? { id: decoded.userId } : { email: decoded.email },
      attributes: ["id", "email", "role"],
    });

    if (!dbUser || dbUser.role !== "admin") {
      return res.status(403).json({ error: "Acceso denegado: se requiere rol de administrador." });
    }

    req.authUser = decoded;
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Token inválido o expirado." });
  }
}

const diagnosticController = {
  async start(req, res) {
    try {
      const { selfAssessedLevel, leadName, leadEmail } = req.body || {};
      if (!selfAssessedLevel) {
        return res.status(400).json({ error: "Indicá tu nivel inicial percibido para comenzar." });
      }

      const authUser = await extractOptionalAuthUser(req);
      let resolvedUserId = null;
      let resolvedName = leadName || null;
      let resolvedEmail = leadEmail || null;

      if (authUser) {
        const dbUser = await user.findOne({
          where: authUser.userId ? { id: authUser.userId } : { email: authUser.email },
          attributes: ["id", "name", "email"],
        });
        if (dbUser) {
          resolvedUserId = dbUser.id;
          resolvedName = resolvedName || dbUser.name;
          resolvedEmail = resolvedEmail || dbUser.email;
        }
      }

      const payload = await diagnosticService.startDiagnosticAttempt({
        selfAssessedLevel,
        userId: resolvedUserId,
        leadName: resolvedName,
        leadEmail: resolvedEmail,
      });

      return res.status(201).json(payload);
    } catch (error) {
      console.error("DIAGNOSTIC_START_ERROR:", error);
      return res.status(error.status || 500).json({ error: error.message || "Error al iniciar el diagnóstico." });
    }
  },

  async answer(req, res) {
    try {
      const { attemptId, questionId, selectedOptionId, skipped, timeSpentMs } = req.body || {};
      if (!attemptId || !questionId) {
        return res.status(400).json({ error: "attemptId y questionId son obligatorios." });
      }
      if (!skipped && !selectedOptionId) {
        return res.status(400).json({ error: "Seleccioná una opción o indicá que preferís pasar." });
      }

      const result = await diagnosticService.submitDiagnosticAnswer({
        attemptId,
        questionId,
        selectedOptionId,
        skipped,
        timeSpentMs,
      });

      return res.status(200).json(result);
    } catch (error) {
      console.error("DIAGNOSTIC_ANSWER_ERROR:", error);
      return res.status(error.status || 500).json({ error: error.message || "Error al procesar la respuesta." });
    }
  },

  async replaceListening(req, res) {
    try {
      const { attemptId, questionId, disableAllListening = true } = req.body || {};
      if (!attemptId || !questionId) {
        return res.status(400).json({ error: "attemptId y questionId son obligatorios." });
      }

      const result = await diagnosticService.replaceListeningQuestion({
        attemptId,
        questionId,
        disableAllListening,
      });

      return res.status(200).json(result);
    } catch (error) {
      console.error("DIAGNOSTIC_REPLACE_LISTENING_ERROR:", error);
      return res.status(error.status || 500).json({ error: error.message || "Error al reemplazar la pregunta de audio." });
    }
  },

  async complete(req, res) {
    try {
      const { attemptId, leadName, leadEmail, leadWhatsapp } = req.body || {};
      if (!attemptId) {
        return res.status(400).json({ error: "attemptId es obligatorio." });
      }

      const authUser = await extractOptionalAuthUser(req);
      const report = await diagnosticService.completeDiagnosticAttempt({
        attemptId,
        leadName,
        leadEmail,
        leadWhatsapp,
        authUser,
      });

      return res.status(200).json(report);
    } catch (error) {
      console.error("DIAGNOSTIC_COMPLETE_ERROR:", error);
      return res.status(error.status || 500).json({ error: error.message || "Error al completar el diagnóstico." });
    }
  },

  async getAdminAttempts(req, res) {
    try {
      const attempts = await diagnosticService.listAttemptsForAdmin();
      return res.status(200).json(attempts);
    } catch (error) {
      console.error("DIAGNOSTIC_ADMIN_LIST_ERROR:", error);
      return res.status(500).json({ error: "Error al obtener los leads del diagnóstico." });
    }
  },
};

module.exports = { diagnosticController, requireAdmin };
