const { DiagnosticQuestion, DiagnosticAttempt, product, user } = require("../models/index");
const { seedDiagnosticQuestions } = require("../seed_diagnostic_questions");

const TOTAL_QUESTIONS = 15;

const TARGET_SKILL_QUOTA = {
  grammar: 5,
  vocabulary: 4,
  reading: 3,
  listening: 3,
};

const SKILL_LABELS_ES = {
  grammar: "Gramática en Contexto",
  vocabulary: "Vocabulario y Modismos",
  reading: "Lectura Comprensiva",
  listening: "Comprensión Auditiva",
};

const SELF_ASSESSED_MAP = {
  principiante: 1.5,
  basico: 2.0,
  "básico": 2.0,
  intermedio: 3.0,
  avanzado: 4.0,
};

const CEFR_PROFILES = {
  A1: {
    code: "A1",
    name: "Principiante",
    tagline: "Estás dando tus primeros pasos sólidos en el idioma",
    description:
      "Comprendés palabras y frases cotidianas muy básicas para presentarte, pedir información simple y resolver situaciones concretas si te hablan despacio.",
    nextMilestone:
      "Tu próximo salto hacia A2 es ganar seguridad en pasado simple, conectores diarios y comprensión auditiva a ritmo natural.",
  },
  A2: {
    code: "A2",
    name: "Elemental",
    tagline: "Ya podés comunicarte en situaciones rutinarias y viajes",
    description:
      "Lográs describir experiencias pasadas, planes inmediatos y tareas simples del día a día, aunque todavía necesitás traducir mentalmente estructuras intermedias.",
    nextMilestone:
      "Tu próximo salto hacia B1 es dominar Present Perfect, condicionales reales y vocabulario laboral sin depender de traducciones literales.",
  },
  B1: {
    code: "B1",
    name: "Intermedio",
    tagline: "Tenés base funcional para desenvolverte con autonomía",
    description:
      "Comprendés los puntos principales de textos laborales, emails y conversaciones cotidianas, y podés expresar opiniones o justificar decisiones con claridad.",
    nextMilestone:
      "Tu próximo salto hacia B2 es ganar fluidez en reuniones, reducir falsos amigos y usar phrasal verbs e hipótesis complejas con naturalidad.",
  },
  B2: {
    code: "B2",
    name: "Intermedio Alto",
    tagline: "Te comunicás con fluidez y criterio profesional",
    description:
      "Entendés textos complejos, captás matices en charlas técnicas o de negocios y defendés tus ideas con argumentación fluida frente a hablantes nativos.",
    nextMilestone:
      "Tu próximo salto hacia C1 es incorporar lenguaje idiomático preciso, inversión formal y matices retóricos para liderazgo o certificaciones.",
  },
  C1: {
    code: "C1",
    name: "Avanzado",
    tagline: "Dominás el inglés con precisión, matiz y alto nivel estratégico",
    description:
      "Comprendés discursos implícitos, textos extensos exigentes y estructuras avanzadas con naturalidad, adaptando tu registro al contexto académico o ejecutivo.",
    nextMilestone:
      "Tu próximo enfoque es perfeccionar matices estilísticos, reducción de acento y vocabulario especializado de alto impacto.",
  },
};

function normalizeSelfAssessed(raw) {
  const key = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (key in SELF_ASSESSED_MAP) {
    return { key, initialScore: SELF_ASSESSED_MAP[key] };
  }
  return { key: "basico", initialScore: 2.0 };
}

function scoreToCefr(score) {
  const s = Number(score) || 1.0;
  if (s < 1.8) return "A1";
  if (s < 2.6) return "A2";
  if (s < 3.5) return "B1";
  if (s < 4.3) return "B2";
  return "C1";
}

function clampScore(val) {
  const clamped = Math.max(1.0, Math.min(5.0, val));
  return Math.round(clamped * 100) / 100;
}

function computeNextScore(currentScore, questionDifficulty, answeredCountBefore, outcome) {
  let baseStep = 0.2;
  if (answeredCountBefore < 5) baseStep = 0.5;
  else if (answeredCountBefore < 10) baseStep = 0.35;

  const diff = Number(questionDifficulty) || currentScore;

  if (outcome === "correct") {
    const multiplier = diff >= currentScore ? 1.05 : 0.92;
    return clampScore(currentScore + baseStep * multiplier);
  }

  if (outcome === "skipped") {
    // Error leve sin penalizar en exceso, pero permite descender a A1 si se saltea todo
    return clampScore(currentScore - baseStep * 0.62);
  }

  // outcome === "wrong"
  const penaltyMultiplier = diff <= currentScore ? 1.05 : 0.95;
  return clampScore(currentScore - baseStep * penaltyMultiplier);
}

function buildEffectiveQuota(answers, listeningDisabled) {
  const quota = { ...TARGET_SKILL_QUOTA };
  if (!listeningDisabled) return quota;

  const answeredListening = answers.filter((a) => a.skill === "listening").length;
  const unusedListening = Math.max(0, quota.listening - answeredListening);
  quota.listening = answeredListening;

  // Redistribuir las preguntas de listening pendientes entre reading y vocabulary
  for (let i = 0; i < unusedListening; i++) {
    if (i % 2 === 0) quota.reading += 1;
    else quota.vocabulary += 1;
  }
  return quota;
}

function selectNextQuestion(allQuestions, answers, askedQuestionIds, targetScore, listeningDisabled) {
  const askedSet = new Set((askedQuestionIds || []).map(Number));
  let unasked = allQuestions.filter((q) => !askedSet.has(Number(q.id)));

  if (listeningDisabled) {
    const nonListening = unasked.filter((q) => q.skill !== "listening");
    if (nonListening.length > 0) unasked = nonListening;
  }

  if (unasked.length === 0) return null;

  const quota = buildEffectiveQuota(answers || [], listeningDisabled);
  const counts = { grammar: 0, vocabulary: 0, reading: 0, listening: 0 };
  for (const ans of answers || []) {
    if (counts[ans.skill] !== undefined) counts[ans.skill] += 1;
  }

  const lastSkill = answers && answers.length > 0 ? answers[answers.length - 1].skill : null;

  const remainingBySkill = Object.keys(quota)
    .map((skill) => ({
      skill,
      remaining: Math.max(0, quota[skill] - counts[skill]),
      ratio: quota[skill] > 0 ? Math.max(0, quota[skill] - counts[skill]) / quota[skill] : 0,
    }))
    .filter((item) => item.remaining > 0 && unasked.some((q) => q.skill === item.skill));

  let candidatePool = unasked;

  if (remainingBySkill.length > 0) {
    // Evitar repetir la misma habilidad seguida si hay otras pendientes
    const nonRepeating = remainingBySkill.filter((s) => s.skill !== lastSkill);
    const skillPool = nonRepeating.length > 0 ? nonRepeating : remainingBySkill;
    skillPool.sort((a, b) => b.ratio - a.ratio || b.remaining - a.remaining);
    const chosenSkill = skillPool[0].skill;
    candidatePool = unasked.filter((q) => q.skill === chosenSkill);
  }

  candidatePool.sort((a, b) => {
    const distA = Math.abs(Number(a.difficultyScore) - Number(targetScore));
    const distB = Math.abs(Number(b.difficultyScore) - Number(targetScore));
    if (Math.abs(distA - distB) > 0.001) return distA - distB;
    return Number(b.difficultyScore) - Number(a.difficultyScore);
  });

  return candidatePool[0];
}

function sanitizeQuestion(question) {
  if (!question) return null;
  const plain = typeof question.toJSON === "function" ? question.toJSON() : question;
  return {
    id: plain.id,
    level: plain.level,
    difficultyScore: plain.difficultyScore,
    skill: plain.skill,
    skillLabel: SKILL_LABELS_ES[plain.skill] || plain.skill,
    contextText: plain.contextText || null,
    prompt: plain.prompt,
    options: Array.isArray(plain.options) ? plain.options : [],
  };
}

function computeSkillScores(answers) {
  const stats = {
    grammar: { correct: 0, total: 0, percentage: 0, label: SKILL_LABELS_ES.grammar },
    vocabulary: { correct: 0, total: 0, percentage: 0, label: SKILL_LABELS_ES.vocabulary },
    reading: { correct: 0, total: 0, percentage: 0, label: SKILL_LABELS_ES.reading },
    listening: { correct: 0, total: 0, percentage: 0, label: SKILL_LABELS_ES.listening },
  };

  for (const ans of answers || []) {
    const bucket = stats[ans.skill];
    if (!bucket) continue;
    bucket.total += 1;
    if (ans.isCorrect) bucket.correct += 1;
  }

  Object.values(stats).forEach((bucket) => {
    bucket.percentage = bucket.total > 0 ? Math.round((bucket.correct / bucket.total) * 100) : null;
  });

  return stats;
}

const LEVEL_KEYWORDS = {
  A1: ["a1", "desde cero", "principiante", "inicial", "fundamentos", "masterclass"],
  A2: ["a2", "elemental", "viajes", "turismo", "aeropuertos", "conversacional"],
  B1: ["b1", "intermedio", "conversacional", "fluidez", "dialogos", "role-play"],
  B2: ["b2", "intermedio alto", "negocios", "entrevistas", "corporativo", "profesional"],
  C1: ["c1", "c2", "avanzado", "ielts", "toefl", "intensivo", "docente", "docentes"],
};

const LEVEL_RECOMMENDATION_REASONS = {
  A1: "Ideal para comenzar desde cero con bases sólidas, material descargable y práctica guiada.",
  A2: "Perfecto para consolidar vocabulario práctico y comunicarte con seguridad en situaciones reales.",
  B1: "Diseñado para destrabar tu fluidez oral con diálogos reales, role-plays y corrección en tiempo real.",
  B2: "Enfocado en llevar tu inglés al ámbito profesional: reuniones, presentaciones y entrevistas.",
  C1: "Ideal para perfeccionar tu precisión avanzada y prepararte para certificaciones internacionales.",
};

function normalizeSearchStr(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function isPlaceholderTestProduct(item) {
  const name = normalizeSearchStr(item.nombre);
  const desc = normalizeSearchStr(item.descripcion);
  if (name.includes("impresora") || name.includes("programacion") || name.includes("ejmplo")) {
    return true;
  }
  if (name === "englis" && !desc) return true;
  return false;
}

async function findRecommendedCourseForLevel(cefrLevel) {
  const allProducts = await product.findAll({
    order: [["id", "ASC"]],
  });

  if (!allProducts || allProducts.length === 0) {
    return null;
  }

  const infoproducts = allProducts.filter((p) => p.esInfoproducto && !isPlaceholderTestProduct(p));
  const cleanAll = allProducts.filter((p) => !isPlaceholderTestProduct(p));
  const candidates = infoproducts.length > 0 ? infoproducts : cleanAll.length > 0 ? cleanAll : allProducts;

  const normalizedLevel = String(cefrLevel || "B1").toUpperCase();
  const keywords = LEVEL_KEYWORDS[normalizedLevel] || LEVEL_KEYWORDS.B1;
  const levelLower = normalizedLevel.toLowerCase();

  let bestCourse = candidates[0];
  let bestScore = -999;

  for (const item of candidates) {
    const subStr = normalizeSearchStr(item.subcategoria);
    const nameStr = normalizeSearchStr(item.nombre);
    const catStr = normalizeSearchStr(item.categoria);
    const descStr = normalizeSearchStr(item.descripcion);
    const fullText = `${subStr} ${nameStr} ${catStr} ${descStr}`;

    let score = 0;

    // Coincidencia explícita de código MCER en subcategoría o título
    if (subStr.includes(levelLower)) score += 20;
    if (nameStr.includes(levelLower)) score += 12;

    // Bonus si es curso explícito de inglés
    if (fullText.includes("ingles") || fullText.includes("english") || catStr.includes("curso")) {
      score += 6;
    }

    // Coincidencia por palabras clave pedagógicas ponderadas por prioridad de nivel
    keywords.forEach((kw, idx) => {
      if (nameStr.includes(kw)) {
        score += Math.max(4, 14 - idx * 2);
      } else if (fullText.includes(kw)) {
        score += Math.max(2, 8 - idx);
      }
    });

    // Ajustes finos para evitar que "desde cero a avanzado" gane en niveles altos
    if ((normalizedLevel === "B2" || normalizedLevel === "C1") && nameStr.includes("masterclass")) {
      score -= 6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCourse = item;
    }
  }

  const plain = typeof bestCourse.toJSON === "function" ? bestCourse.toJSON() : bestCourse;
  const variantes = Array.isArray(plain.variantes) ? plain.variantes : [];
  const primaryVariant = variantes.find((v) => Number(v.stock) > 0) || variantes[0] || {};
  const coverImage = Array.isArray(plain.imagenes) && plain.imagenes.length > 0 ? plain.imagenes[0] : null;

  return {
    id: plain.id,
    nombre: plain.nombre,
    categoria: plain.categoria,
    subcategoria: plain.subcategoria || `${normalizedLevel} • Ruta Recomendada`,
    recommendationReason:
      LEVEL_RECOMMENDATION_REASONS[normalizedLevel] || LEVEL_RECOMMENDATION_REASONS.B1,
    descripcion: plain.descripcion || "Programa estructurado con acompañamiento y práctica interactiva.",
    coverImage,
    precioVenta: Number(primaryVariant.precioAlPublico || 0),
    variantes,
    esInfoproducto: Boolean(plain.esInfoproducto),
  };
}

let tablesEnsured = false;

async function ensureDiagnosticTables() {
  if (tablesEnsured) return;
  await DiagnosticQuestion.sync();
  await DiagnosticAttempt.sync();
  tablesEnsured = true;
}

async function ensureQuestionsSeeded() {
  await ensureDiagnosticTables();
  const count = await DiagnosticQuestion.count({ where: { isActive: true } });
  if (count < TOTAL_QUESTIONS) {
    await seedDiagnosticQuestions();
  }
  return DiagnosticQuestion.findAll({
    where: { isActive: true },
    order: [["difficultyScore", "ASC"], ["id", "ASC"]],
  });
}

async function startDiagnosticAttempt({ selfAssessedLevel, userId = null, leadName = null, leadEmail = null }) {
  const { key, initialScore } = normalizeSelfAssessed(selfAssessedLevel);
  const questions = await ensureQuestionsSeeded();

  const firstQuestion = selectNextQuestion(questions, [], [], initialScore, false);
  if (!firstQuestion) {
    throw new Error("No hay preguntas disponibles para iniciar el diagnóstico.");
  }

  const attempt = await DiagnosticAttempt.create({
    userId,
    leadName,
    leadEmail,
    selfAssessedLevel: key,
    status: "in_progress",
    listeningDisabled: false,
    currentEstimatedScore: initialScore,
    skillScores: {},
    answers: [],
    askedQuestionIds: [firstQuestion.id],
    currentQuestionId: firstQuestion.id,
  });

  return {
    attemptId: attempt.id,
    totalQuestions: TOTAL_QUESTIONS,
    questionNumber: 1,
    estimatedLevelHint: scoreToCefr(initialScore),
    question: sanitizeQuestion(firstQuestion),
  };
}

async function submitDiagnosticAnswer({ attemptId, questionId, selectedOptionId, skipped = false, timeSpentMs = 0 }) {
  const attempt = await DiagnosticAttempt.findByPk(attemptId);
  if (!attempt) {
    const err = new Error("Intento de diagnóstico no encontrado.");
    err.status = 404;
    throw err;
  }

  if (attempt.status === "completed") {
    const err = new Error("Este diagnóstico ya fue finalizado.");
    err.status = 400;
    throw err;
  }

  const answers = [...(attempt.answers || [])];
  if (answers.length >= TOTAL_QUESTIONS) {
    return {
      isCompleted: true,
      answeredCount: answers.length,
      totalQuestions: TOTAL_QUESTIONS,
      nextQuestion: null,
    };
  }

  const qId = Number(questionId);
  if (attempt.currentQuestionId && Number(attempt.currentQuestionId) !== qId) {
    const err = new Error("La pregunta enviada no coincide con la pregunta activa del intento.");
    err.status = 400;
    throw err;
  }

  if (answers.some((a) => Number(a.questionId) === qId)) {
    const err = new Error("Esta pregunta ya fue respondida en el intento actual.");
    err.status = 409;
    throw err;
  }

  const question = await DiagnosticQuestion.findByPk(qId);
  if (!question) {
    const err = new Error("Pregunta no encontrada.");
    err.status = 404;
    throw err;
  }

  const isSkipped = Boolean(skipped) || !selectedOptionId;
  const isCorrect = !isSkipped && String(selectedOptionId) === String(question.correctOptionId);
  const outcome = isSkipped ? "skipped" : isCorrect ? "correct" : "wrong";

  const nextScore = computeNextScore(
    attempt.currentEstimatedScore,
    question.difficultyScore,
    answers.length,
    outcome
  );

  answers.push({
    questionId: question.id,
    level: question.level,
    skill: question.skill,
    difficultyScore: question.difficultyScore,
    selectedOptionId: isSkipped ? null : String(selectedOptionId),
    skipped: isSkipped,
    isCorrect,
    timeSpentMs: Math.max(0, Number(timeSpentMs) || 0),
  });

  const isCompleted = answers.length >= TOTAL_QUESTIONS;
  let nextQuestion = null;
  const askedQuestionIds = [...(attempt.askedQuestionIds || [])];

  if (!isCompleted) {
    const allQuestions = await ensureQuestionsSeeded();
    nextQuestion = selectNextQuestion(
      allQuestions,
      answers,
      askedQuestionIds,
      nextScore,
      attempt.listeningDisabled
    );
    if (nextQuestion && !askedQuestionIds.includes(nextQuestion.id)) {
      askedQuestionIds.push(nextQuestion.id);
    }
  }

  await attempt.update({
    currentEstimatedScore: nextScore,
    answers,
    askedQuestionIds,
    currentQuestionId: nextQuestion ? nextQuestion.id : null,
  });

  return {
    isCompleted: isCompleted || !nextQuestion,
    questionNumber: Math.min(TOTAL_QUESTIONS, answers.length + 1),
    answeredCount: answers.length,
    totalQuestions: TOTAL_QUESTIONS,
    nextQuestion: nextQuestion ? sanitizeQuestion(nextQuestion) : null,
  };
}

async function replaceListeningQuestion({ attemptId, questionId, disableAllListening = true }) {
  const attempt = await DiagnosticAttempt.findByPk(attemptId);
  if (!attempt) {
    const err = new Error("Intento de diagnóstico no encontrado.");
    err.status = 404;
    throw err;
  }
  if (attempt.status === "completed") {
    const err = new Error("Este diagnóstico ya fue finalizado.");
    err.status = 400;
    throw err;
  }

  const qId = Number(questionId);
  const currentQ = await DiagnosticQuestion.findByPk(qId);
  if (!currentQ || currentQ.skill !== "listening") {
    const err = new Error("Solo se pueden sustituir preguntas de comprensión auditiva.");
    err.status = 400;
    throw err;
  }

  const answers = attempt.answers || [];
  if (answers.some((a) => Number(a.questionId) === qId)) {
    const err = new Error("La pregunta ya fue respondida.");
    err.status = 409;
    throw err;
  }

  const listeningDisabled = Boolean(disableAllListening);
  const allQuestions = await ensureQuestionsSeeded();
  const askedSet = new Set((attempt.askedQuestionIds || []).map(Number));

  // Elegir equivalente de reading o vocabulary cercano al nivel actual
  const replacementCandidates = allQuestions.filter(
    (q) => !askedSet.has(Number(q.id)) && (q.skill === "reading" || q.skill === "vocabulary")
  );

  replacementCandidates.sort((a, b) => {
    const distA = Math.abs(Number(a.difficultyScore) - Number(attempt.currentEstimatedScore));
    const distB = Math.abs(Number(b.difficultyScore) - Number(attempt.currentEstimatedScore));
    return distA - distB;
  });

  const replacement = replacementCandidates[0];
  if (!replacement) {
    const err = new Error("No hay preguntas alternativas disponibles.");
    err.status = 404;
    throw err;
  }

  const updatedAsked = [...(attempt.askedQuestionIds || [])];
  if (!updatedAsked.includes(replacement.id)) {
    updatedAsked.push(replacement.id);
  }

  await attempt.update({
    listeningDisabled,
    askedQuestionIds: updatedAsked,
    currentQuestionId: replacement.id,
  });

  return {
    listeningDisabled,
    questionNumber: answers.length + 1,
    totalQuestions: TOTAL_QUESTIONS,
    question: sanitizeQuestion(replacement),
  };
}

async function completeDiagnosticAttempt({ attemptId, leadName, leadEmail, leadWhatsapp, authUser = null }) {
  const attempt = await DiagnosticAttempt.findByPk(attemptId);
  if (!attempt) {
    const err = new Error("Intento de diagnóstico no encontrado.");
    err.status = 404;
    throw err;
  }

  let resolvedUser = null;
  if (authUser && (authUser.userId || authUser.email)) {
    resolvedUser = await user.findOne({
      where: authUser.userId ? { id: authUser.userId } : { email: authUser.email },
      attributes: ["id", "name", "email", "number"],
    });
  }

  const finalName = (leadName || resolvedUser?.name || attempt.leadName || "").trim();
  const finalEmail = (leadEmail || resolvedUser?.email || attempt.leadEmail || "").trim();
  const finalWhatsapp = (leadWhatsapp || resolvedUser?.number || attempt.leadWhatsapp || "").trim() || null;

  if (!finalName || !finalEmail) {
    const err = new Error("Ingresá tu nombre y email para ver tu diagnóstico completo.");
    err.status = 400;
    throw err;
  }

  const answers = attempt.answers || [];
  const finalCefrLevel = attempt.finalCefrLevel || scoreToCefr(attempt.currentEstimatedScore);
  const skillScores = computeSkillScores(answers);

  const recommendedCourse = await findRecommendedCourseForLevel(finalCefrLevel);

  if (attempt.status !== "completed") {
    await attempt.update({
      userId: resolvedUser ? resolvedUser.id : attempt.userId,
      leadName: finalName,
      leadEmail: finalEmail,
      leadWhatsapp: finalWhatsapp,
      status: "completed",
      finalCefrLevel,
      skillScores,
      recommendedCourseId: recommendedCourse ? recommendedCourse.id : null,
      completedAt: new Date(),
    });
  } else if (!attempt.leadEmail || !attempt.leadName) {
    await attempt.update({
      leadName: finalName,
      leadEmail: finalEmail,
      leadWhatsapp: finalWhatsapp,
    });
  }

  // Cargar preguntas respondidas para armar las explicaciones didácticas
  const questionIds = answers.map((a) => a.questionId);
  const questions = questionIds.length
    ? await DiagnosticQuestion.findAll({ where: { id: questionIds } })
    : [];
  const qMap = new Map(questions.map((q) => [Number(q.id), q]));

  const reviewItems = [];
  let totalCorrect = 0;

  for (const ans of answers) {
    if (ans.isCorrect) {
      totalCorrect += 1;
      continue;
    }
    const q = qMap.get(Number(ans.questionId));
    if (!q) continue;
    const opts = Array.isArray(q.options) ? q.options : [];
    const selectedOpt = opts.find((o) => o.id === ans.selectedOptionId);
    const correctOpt = opts.find((o) => o.id === q.correctOptionId);

    reviewItems.push({
      questionId: q.id,
      level: q.level,
      skill: q.skill,
      skillLabel: SKILL_LABELS_ES[q.skill] || q.skill,
      contextText: q.contextText,
      prompt: q.prompt,
      skipped: Boolean(ans.skipped),
      userAnswerText: ans.skipped ? "Salteada (No estaba seguro)" : selectedOpt?.text || ans.selectedOptionId,
      correctAnswerText: correctOpt?.text || q.correctOptionId,
      didacticExplanation: q.didacticExplanation,
    });
  }

  const profile = CEFR_PROFILES[finalCefrLevel] || CEFR_PROFILES.B1;
  const courseNameText = recommendedCourse ? recommendedCourse.nombre : "el curso recomendado";
  const waText = encodeURIComponent(
    `Hola! Hice el test de nivel en English Bloom y obtuve ${finalCefrLevel} (${profile.name}). Quiero info sobre el curso recomendado: ${courseNameText}`
  );

  return {
    attemptId: attempt.id,
    leadName: finalName,
    leadEmail: finalEmail,
    finalCefrLevel,
    cefrProfile: profile,
    estimatedScore: attempt.currentEstimatedScore,
    totalQuestions: answers.length,
    totalCorrect,
    skillScores,
    reviewItems,
    recommendedCourse,
    whatsappUrl: `https://wa.me/+5493425466816?text=${waText}`,
    completedAt: attempt.completedAt || new Date(),
  };
}

async function listAttemptsForAdmin() {
  await ensureDiagnosticTables();
  const attempts = await DiagnosticAttempt.findAll({
    include: [
      {
        model: product,
        as: "recommendedCourse",
        attributes: ["id", "nombre", "subcategoria", "categoria"],
        required: false,
      },
      {
        model: user,
        attributes: ["id", "name", "email"],
        required: false,
      },
    ],
    order: [["createdAt", "DESC"]],
  });

  return attempts.map((a) => {
    const plain = typeof a.toJSON === "function" ? a.toJSON() : a;
    const answers = Array.isArray(plain.answers) ? plain.answers : [];
    const correctCount = answers.filter((x) => x.isCorrect).length;
    return {
      id: plain.id,
      userId: plain.userId,
      leadName: plain.leadName || plain.user?.name || "Visitante anónimo",
      leadEmail: plain.leadEmail || plain.user?.email || "Sin email",
      leadWhatsapp: plain.leadWhatsapp || null,
      selfAssessedLevel: plain.selfAssessedLevel,
      status: plain.status,
      currentEstimatedScore: plain.currentEstimatedScore,
      finalCefrLevel: plain.finalCefrLevel || scoreToCefr(plain.currentEstimatedScore),
      skillScores: plain.skillScores || {},
      answeredCount: answers.length,
      correctCount,
      recommendedCourse: plain.recommendedCourse || null,
      createdAt: plain.createdAt,
      completedAt: plain.completedAt,
    };
  });
}

module.exports = {
  TOTAL_QUESTIONS,
  TARGET_SKILL_QUOTA,
  SKILL_LABELS_ES,
  CEFR_PROFILES,
  normalizeSelfAssessed,
  scoreToCefr,
  computeNextScore,
  selectNextQuestion,
  sanitizeQuestion,
  computeSkillScores,
  findRecommendedCourseForLevel,
  startDiagnosticAttempt,
  submitDiagnosticAnswer,
  replaceListeningQuestion,
  completeDiagnosticAttempt,
  listAttemptsForAdmin,
};
