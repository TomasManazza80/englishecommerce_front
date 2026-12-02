import { GoogleGenerativeAI } from "@google/generative-ai";
import Groq from "groq-sdk";
import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import models from "../models/index.js";
import { Op } from "sequelize";
import {
  GEMINI_FAST_MODELS,
  buildCourseContextPrompt,
  clampInt,
  generateJsonWithGemini,
  generateJsonWithGroq,
  generateStructuredJson,
  normalizeActiveQuestionText,
  transcribeAudioWithGroq
} from "../services/aiFeedbackHelper.js";

const __controllerDirname = path.dirname(fileURLToPath(import.meta.url));

const { PronunciationActivity, PronunciationTask, StudentAttempt, Order, ChatSession, user } = models;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const FREE_TRIAL_LIMIT = 2;

/**
 * Shared helper: resolves access level for a user + activity.
 * Returns { hasAccess, accessType, attemptsUsed, attemptsLeft }
 *   accessType: 'course' | 'direct' | 'trial' | 'locked'
 */
const resolvePackAccess = async (activityId, userEmail) => {
  // 1. Check for direct pack purchase (ai-{activityId})
  if (userEmail) {
    const allUserOrders = await Order.findAll({
      where: { userEmail, status: 'paid' }
    });

    for (const order of allUserOrders) {
      const items = Array.isArray(order.items) ? order.items : JSON.parse(order.items || '[]');
      for (const item of items) {
        // Direct pack purchase: ProductId = 'ai-{id}' or id contains 'ai-pack-{id}'
        const productIdStr = (item.ProductId || item.id || '').toString();
        if (productIdStr === `ai-${activityId}` || productIdStr === `ai-pack-${activityId}`) {
          return { hasAccess: true, accessType: 'direct', attemptsUsed: 0, attemptsLeft: Infinity };
        }

        // Course access: the item's product (by numeric id) has speakingActivities containing this activityId
        const numericId = productIdStr.split('-')[0];
        if (numericId && !isNaN(numericId)) {
          try {
            const product = await models.product.findByPk(numericId, { attributes: ['speakingActivities'] });
            if (product && Array.isArray(product.speakingActivities) && product.speakingActivities.includes(Number(activityId))) {
              return { hasAccess: true, accessType: 'course', attemptsUsed: 0, attemptsLeft: Infinity };
            }
          } catch (_) { /* skip */ }
        }
      }
    }
  }

  // 2. Count free-trial attempts by email (or fallback: any attempts if no email)
  const tasksInActivity = await PronunciationTask.findAll({
    where: { activity_id: activityId },
    attributes: ['id']
  });
  const taskIds = tasksInActivity.map(t => t.id);

  let attemptsUsed = 0;
  if (taskIds.length > 0 && userEmail) {
    attemptsUsed = await StudentAttempt.count({
      where: { student_email: userEmail, task_id: taskIds }
    });
  }

  if (attemptsUsed >= FREE_TRIAL_LIMIT) {
    return { hasAccess: false, accessType: 'locked', attemptsUsed, attemptsLeft: 0 };
  }

  return {
    hasAccess: true,
    accessType: 'trial',
    attemptsUsed,
    attemptsLeft: FREE_TRIAL_LIMIT - attemptsUsed
  };
};

/**
 * GET /api/pronunciation/activities/:id/access?user_email=...
 * Returns the access level for a given user + activity.
 */
const checkPackAccess = async (req, res) => {
  try {
    const { id } = req.params;
    const { user_email } = req.query;

    const activity = await PronunciationActivity.findByPk(id, { attributes: ['id', 'price'] });
    if (!activity) return res.status(404).json({ error: 'Activity not found' });

    // Free activities are always accessible
    if (!activity.price || activity.price <= 0) {
      return res.json({ hasAccess: true, accessType: 'free', attemptsUsed: 0, attemptsLeft: Infinity });
    }

    const access = await resolvePackAccess(id, user_email);
    return res.json({ ...access, freeTrialLimit: FREE_TRIAL_LIMIT });
  } catch (error) {
    console.error('checkPackAccess error:', error);
    res.status(500).json({ error: 'Failed to check pack access' });
  }
};

const createActivity = async (req, res) => {
  try {
    const { title, description, assigned_date, price, is_pack, pack_category } = req.body;
    const activity = await PronunciationActivity.create({
      title,
      description,
      assigned_date: assigned_date || null,
      price: price || 0,
      is_pack: is_pack !== undefined ? is_pack : true,
      pack_category: pack_category || 'SPEAKING PRACTICE'
    });
    res.status(201).json(activity);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create activity" });
  }
};

const updateActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, price, pack_category, is_pack } = req.body;
    const activity = await PronunciationActivity.findByPk(id);
    if (!activity) return res.status(404).json({ error: "Activity not found" });

    await activity.update({
      title,
      price: price !== undefined ? price : activity.price,
      pack_category: pack_category !== undefined ? pack_category : activity.pack_category,
      is_pack: is_pack !== undefined ? is_pack : activity.is_pack
    });
    res.status(200).json(activity);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to update activity" });
  }
};

const getActivities = async (req, res) => {
  try {
    const { date, pack_category } = req.query;
    const query = {};
    if (date) {
      query.where = { assigned_date: date };
    }
    if (pack_category) {
      query.where = { ...query.where, pack_category };
    }

    // Include nested tasks when fetching activities
    query.include = [{ model: PronunciationTask }];
    query.order = [['id', 'DESC']];

    const activities = await PronunciationActivity.findAll(query);
    res.status(200).json(activities);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch activities" });
  }
};

const createTask = async (req, res) => {
  try {
    const { title, instruction, expected_text, activity_id, task_type, useful_words, order } = req.body;
    const task = await PronunciationTask.create({
      title,
      instruction,
      expected_text: expected_text || [],
      activity_id,
      task_type: task_type || 'pronunciation',
      useful_words: useful_words || [],
      order: order || 0
    });
    res.status(201).json(task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create task" });
  }
};

const getTasks = async (req, res) => {
  try {
    const { activity_id } = req.query;
    const query = activity_id ? { where: { activity_id } } : {};
    const tasks = await PronunciationTask.findAll(query);
    res.status(200).json(tasks);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch tasks" });
  }
};

const updateTask = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, instruction, expected_text, task_type, useful_words, order } = req.body;
    const task = await PronunciationTask.findByPk(id);
    if (!task) return res.status(404).json({ error: "Task not found" });

    await task.update({
      title,
      instruction,
      expected_text: expected_text !== undefined ? expected_text : task.expected_text,
      task_type: task_type !== undefined ? task_type : task.task_type,
      useful_words: useful_words !== undefined ? useful_words : task.useful_words,
      order: order !== undefined ? order : task.order
    });
    res.status(200).json(task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to update task" });
  }
};

const deleteTask = async (req, res) => {
  try {
    const { id } = req.params;
    const task = await PronunciationTask.findByPk(id);
    if (!task) return res.status(404).json({ error: "Task not found" });

    await task.destroy();
    res.status(200).json({ message: "Task deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to delete task" });
  }
};

const evaluateAttempt = async (req, res) => {
  try {
    const { task_id, transcribed_text, audio_base64, mime_type, student_id, user_email, sentence_index, has_listened } = req.body;

    const task = await PronunciationTask.findByPk(task_id, {
      include: [{ model: PronunciationActivity }]
    });
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    const activity = task.PronunciationActivity;
    if (activity && activity.price > 0) {
      const access = await resolvePackAccess(activity.id, user_email);
      if (!access.hasAccess) {
        return res.status(402).json({
          error: "payment_required",
          message: "Has superado el límite de prueba gratuita. Desbloquea este Pack para continuar.",
          accessType: access.accessType
        });
      }
    }

    let expectedText = task.expected_text;

    // Ensure expectedText is parsed if it was stringified
    if (typeof expectedText === 'string') {
      try {
        const parsed = JSON.parse(expectedText);
        if (Array.isArray(parsed)) {
          expectedText = parsed;
        }
      } catch (e) { }
    }

    // If expected_text is an array and a sentence_index is provided, evaluate only that sentence
    if (Array.isArray(expectedText)) {
      if (sentence_index !== undefined && expectedText[sentence_index]) {
        expectedText = expectedText[sentence_index];
      } else {
        expectedText = expectedText.join(' ');
      }
    }

    // Optimization: If the transcription perfectly matches the expected text (ignoring case and punctuation), skip AI call and return 100%.
    const cleanExpected = (expectedText || "").toString().replace(/[^\w\s]|_/g, "").replace(/\s+/g, " ").trim().toLowerCase();
    const cleanTranscribed = (transcribed_text || "").toString().replace(/[^\w\s]|_/g, "").replace(/\s+/g, " ").trim().toLowerCase();

    let evaluationResult;
    let finalTranscribedText = transcribed_text || "";

    if (!audio_base64 && cleanExpected && cleanExpected === cleanTranscribed) {
      evaluationResult = {
        score: 100,
        errors: [],
        feedback_text: `¡Excelente! Pronunciaste con precisión toda la frase de "${task.title || activity?.title || "esta actividad"}".`,
        companionMessage: "¡Pronunciación perfecta en esta frase!",
        companionAnimation: "dancing"
      };
    } else {
      const activityContext = [
        activity?.title ? `Course/Activity: "${activity.title}"` : null,
        activity?.description ? `Activity focus: "${activity.description}"` : null,
        task?.title ? `Exercise: "${task.title}"` : null,
        task?.instruction ? `Instruction: "${task.instruction}"` : null,
        Array.isArray(task?.useful_words) && task.useful_words.length
          ? `Key words: ${JSON.stringify(task.useful_words)}`
          : null
      ]
        .filter(Boolean)
        .join("\n");

      const prompt = audio_base64
        ? `You are an expert English pronunciation coach giving individualized feedback.
${activityContext}
Expected target sentence: "${expectedText}"
${transcribed_text ? `Browser speech hint (may be imperfect; trust the audio first): "${transcribed_text}"` : ""}

Task:
1. Listen to the attached audio and transcribe VERBATIM what the student actually said (if silent or unintelligible, return "").
2. Compare their actual spoken sentence word-by-word against the Expected target sentence (ignoring punctuation/capitalization).
3. Identify ONLY real errors:
   - "omitted": word from Expected missing in what the student said.
   - "mispronounced as '<what they said>'": word from Expected mispronounced.
   - "added": extra word spoken that is not in Expected.
4. Score strictly 0-100 based on accuracy and clarity (0-15 if silent/empty/unrelated).
5. Write "feedback_text" in clear, personalized Spanish (1-2 sentences) referencing the SPECIFIC words they got right or need to improve in this exact sentence and activity context. NEVER give generic copy-paste praise.
6. Write "companionMessage" in Spanish (max 10 words) directly tailored to this attempt.
7. Choose "companionAnimation" from: ['happy', 'sad', 'dancing', 'pointing', 'waving', 'thinking', 'excited'].

Return ONLY valid JSON:
{
  "transcribed_text": "exact words heard",
  "score": 0,
  "errors": [{"word": "word", "reason": "omitted | added | mispronounced as '...'"}],
  "feedback_text": "personalized Spanish feedback citing specific words from this attempt",
  "companionMessage": "short Spanish reaction",
  "companionAnimation": "happy"
}`
        : `You are an expert English pronunciation coach giving individualized feedback.
${activityContext}
Expected target sentence: "${expectedText}"
Heard from student: "${transcribed_text || ""}"

Compare Heard against Expected (ignoring punctuation/capitalization).
Identify real errors: omitted, added, or mispronounced words.
Score strictly 0-100 (0-15 if empty or unrelated).
Write "feedback_text" in clear, personalized Spanish (1-2 sentences) referencing the SPECIFIC words they succeeded on or missed in this sentence and activity context.
Write "companionMessage" in Spanish (max 10 words) tailored to this attempt, and choose "companionAnimation" from: ['happy', 'sad', 'dancing', 'pointing', 'waving', 'thinking', 'excited'].

Return ONLY valid JSON:
{
  "transcribed_text": "${String(transcribed_text || "").replace(/"/g, '\\"')}",
  "score": 0,
  "errors": [{"word": "word", "reason": "omitted | added | mispronounced as '...'"}],
  "feedback_text": "personalized Spanish feedback citing specific words",
  "companionMessage": "short Spanish reaction",
  "companionAnimation": "happy"
}`;

      try {
        const { parsed, transcript } = await generateStructuredJson({
          prompt,
          audioBase64: audio_base64 || null,
          mimeType: mime_type || "audio/webm",
          existingTranscript: transcribed_text || "",
          temperature: 0.25,
          maxOutputTokens: 700
        });

        evaluationResult = {
          transcribed_text: parsed.transcribed_text || transcript || finalTranscribedText,
          score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0))),
          errors: Array.isArray(parsed.errors) ? parsed.errors : [],
          feedback_text: parsed.feedback_text || parsed.companionMessage || "",
          companionMessage: parsed.companionMessage || parsed.feedback_text || "",
          companionAnimation: parsed.companionAnimation || (Number(parsed.score) >= 80 ? "happy" : "thinking")
        };
        if (evaluationResult.transcribed_text) {
          finalTranscribedText = evaluationResult.transcribed_text;
        }
      } catch (apiError) {
        console.error("AI Error in evaluateAttempt (word-diff fallback):", apiError.message);
        const expectedWords = cleanExpected.split(" ").filter((w) => w);
        const transcribedWords = cleanTranscribed.split(" ").filter((w) => w);

        let matches = 0;
        const errors = [];

        expectedWords.forEach((w) => {
          if (transcribedWords.includes(w)) {
            matches++;
          } else {
            errors.push({ word: w, reason: "omitted" });
          }
        });

        transcribedWords.forEach((w) => {
          if (!expectedWords.includes(w)) {
            errors.push({ word: w, reason: "added" });
          }
        });

        const fallbackScore =
          expectedWords.length > 0 ? Math.round((matches / expectedWords.length) * 100) : 0;
        const missedWords = errors
          .filter((e) => e.reason === "omitted")
          .slice(0, 3)
          .map((e) => `"${e.word}"`);

        const detailedFallbackMsg =
          transcribedWords.length === 0
            ? "No detectamos voz clara en el audio. Intenta acercarte al micrófono y repetir la frase."
            : missedWords.length > 0
            ? `Acertaste ${matches} de ${expectedWords.length} palabras. Practica pronunciar con más claridad: ${missedWords.join(", ")}.`
            : `Muy bien: pronunciaste las ${expectedWords.length} palabras clave de esta frase.`;

        evaluationResult = {
          score: fallbackScore,
          errors,
          feedback_text: detailedFallbackMsg,
          companionMessage:
            missedWords.length > 0
              ? `Repasa ${missedWords[0]} y vuelve a intentarlo.`
              : fallbackScore >= 80
              ? "¡Muy buena precisión en esta frase!"
              : "Intenta pronunciar más despacio y claro.",
          companionAnimation: fallbackScore >= 80 ? "happy" : "thinking"
        };
      }
    }

    if (has_listened && evaluationResult.score > 0) {
      // Apply a penalty (e.g., subtract 20 points, minimum 0)
      evaluationResult.score = Math.max(0, evaluationResult.score - 20);
    }

    const attempt = await StudentAttempt.create({
      student_id: student_id || null,
      student_email: user_email || null,
      task_id,
      sentence_index,
      transcribed_text: finalTranscribedText,
      score: evaluationResult.score,
      feedback_json: evaluationResult.errors
    });

    res.status(200).json({ attempt, evaluation: evaluationResult });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to evaluate attempt" });
  }
};

const evaluateOpenAnswer = async (req, res) => {
  try {
    const { task_id, transcribed_text, audio_base64, mime_type, student_id, user_email } = req.body;

    const task = await PronunciationTask.findByPk(task_id, {
      include: [{ model: PronunciationActivity }]
    });
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    const activity = task.PronunciationActivity;
    if (activity && activity.price > 0) {
      const access = await resolvePackAccess(activity.id, user_email);
      if (!access.hasAccess) {
        return res.status(402).json({
          error: "payment_required",
          message: "Has superado el límite de prueba gratuita. Desbloquea este Pack para continuar.",
          accessType: access.accessType
        });
      }
    }

    const instruction = task.instruction || "Responde a la pregunta libremente.";
    const usefulWords = Array.isArray(task.useful_words) ? task.useful_words : [];
    const activityContext = [
      activity?.title ? `- Course/Activity: "${activity.title}"` : null,
      activity?.description ? `- Activity content/objectives: "${activity.description}"` : null,
      task?.title ? `- Specific exercise: "${task.title}"` : null,
      `- Question/Instruction given to the student: "${instruction}"`,
      `- Target useful words for this question: ${JSON.stringify(usefulWords)}`
    ]
      .filter(Boolean)
      .join("\n");

    const systemPrompt = `You are an expert English tutor giving strictly INDIVIDUALIZED feedback on a student's open-ended answer.
Course & Exercise Context:
${activityContext}
${!audio_base64 ? `\nStudent's written/transcribed answer: "${transcribed_text || ""}"` : transcribed_text ? `\nBrowser speech hint (trust the audio first): "${transcribed_text}"` : ""}

Strict Evaluation Rules:
1. Transcribe VERBATIM what the student actually said in "transcribed_text" (if silent/empty/unintelligible, return "" and score 0-15 explaining no clear answer was captured).
2. Evaluate how well THEIR SPECIFIC answer addresses THIS exact question and the course/activity topic. If off-topic, incomplete, or mostly in Spanish, reflect that honestly in the score (0-45).
3. Quote or directly reference actual phrases the student used in "feedback_text" (in warm, specific Spanish). Point out concrete grammar/vocabulary strengths and exact improvements grounded in this course activity, and mention specific unused words from 'useful words' they could naturally add. NEVER write generic template feedback.
4. List concrete grammatical, lexical, or phrasing mistakes from their actual sentence in "mistakes" (format: "'<what they said>' -> '<better version>' (<brief Spanish reason>)"). Empty array only if truly accurate.
5. In "used_words", include ONLY words from the provided useful words array that actually appeared in the student's answer.

Return ONLY strictly valid JSON:
{
  "transcribed_text": "exact transcription of what the student said",
  "feedback_text": "personalized Spanish feedback referencing the student's actual answer and this exercise's content",
  "score": 0,
  "mistakes": [],
  "used_words": []
}`;

    let evaluationResult;
    try {
      const { parsed, transcript } = await generateStructuredJson({
        prompt: systemPrompt,
        audioBase64: audio_base64 || null,
        mimeType: mime_type || "audio/webm",
        existingTranscript: transcribed_text || "",
        temperature: 0.3,
        maxOutputTokens: 900
      });

      evaluationResult = {
        transcribed_text: parsed.transcribed_text || transcript || transcribed_text || "",
        feedback_text: parsed.feedback_text || "",
        score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0))),
        mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
        used_words: Array.isArray(parsed.used_words) ? parsed.used_words : []
      };
    } catch (apiError) {
      console.error("AI Error in evaluateOpenAnswer:", apiError.message);
      return res.status(503).json({
        error: "No pudimos evaluar tu respuesta con IA en este momento. Intenta nuevamente en unos segundos.",
        details: apiError.message
      });
    }

    const finalTranscribedText = evaluationResult.transcribed_text || transcribed_text || "";

    const attempt = await StudentAttempt.create({
      student_id: student_id || null,
      student_email: user_email || null,
      task_id,
      sentence_index: -1, // Indicates open question, no specific sentence
      transcribed_text: finalTranscribedText,
      score: evaluationResult.score,
      feedback_json: {
        feedback_text: evaluationResult.feedback_text,
        mistakes: evaluationResult.mistakes,
        used_words: evaluationResult.used_words
      }
    });

    res.status(200).json({ attempt, evaluation: evaluationResult });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to evaluate open answer attempt" });
  }
};

const getLeaderboard = async (req, res) => {
  try {
    const { Op } = require("sequelize");
    const sequelize = models.StudentAttempt.sequelize;
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const leaderboard = await StudentAttempt.findAll({
      attributes: [
        'student_id',
        [sequelize.fn('SUM', sequelize.col('score')), 'total_score']
      ],
      where: {
        createdAt: {
          [Op.gte]: startOfMonth
        },
        student_id: {
          [Op.ne]: null
        }
      },
      group: ['student_id', 'user.id'],
      include: [{
        model: models.user,
        attributes: ['name', 'email']
      }],
      order: [[sequelize.literal('total_score'), 'DESC']],
      limit: 10
    });

    res.status(200).json(leaderboard);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to fetch leaderboard" });
  }
};

const getCompanionContext = async (req, res) => {
  try {
    const { text, activityTitle, taskTitle, taskType } = req.body || {};
    if (!text) {
      return res.status(400).json({ error: "Text is required" });
    }

    const prompt = `You are a warm, encouraging English practice companion helping a student prepare to speak.
${activityTitle ? `Course/Pack: "${activityTitle}"` : ""}
${taskTitle ? `Exercise: "${taskTitle}" (${taskType || "speaking"})` : ""}
Prompt the student is about to answer or read: "${text}"

Generate a short, personalized, encouraging phrase in Spanish (max 8 words) specifically tied to this prompt's topic.
Choose exactly one animation from: ['idle', 'dancing', 'yawning', 'waving', 'thinking', 'excited', 'stretching'].

Return ONLY valid JSON: {"message": "...", "animation": "waving"}`;

    try {
      const { parsed } = await generateStructuredJson({
        prompt,
        temperature: 0.4,
        maxOutputTokens: 150,
        timeoutMs: 9000
      });
      res.json({
        message: parsed?.message || "¡Tú puedes con esta pregunta!",
        animation: parsed?.animation || "excited"
      });
    } catch (apiError) {
      console.warn("AI Error in getCompanionContext:", apiError.message);
      res.json({ message: "¡Adelante, tú puedes!", animation: "excited" });
    }
  } catch (error) {
    console.error("Error in getCompanionContext:", error);
    res.status(500).json({ error: "Server error", details: error.message });
  }
};

const completeActivity = async (req, res) => {
  try {
    const { student_id, activity_id, average_score, time_spent } = req.body;

    // Log this attempt in StudentAttempt with null task_id to represent activity total, 
    // or just return success if we don't have a specific schema for activities yet.
    const attempt = await models.StudentAttempt.create({
      student_id: student_id || null,
      task_id: null,
      sentence_index: -1,
      transcribed_text: `Activity Completed (Time: ${time_spent}s)`,
      score: average_score,
      feedback_json: []
    });

    res.status(200).json({ success: true, attempt });
  } catch (error) {
    console.error("Error in completeActivity:", error);
    res.status(500).json({ error: "Failed to save activity completion" });
  }
};

const generateTasks = async (req, res) => {
  try {
    const { topic, courseLevel = "B1/B2", taskCount = 3, sentenceCount = 3 } = req.body;
    if (!topic) return res.status(400).json({ error: "Topic is required" });

    const prompt = `Eres un Experto Diseñador de Currículo de Inglés (Nivel ${courseLevel}). Tu tarea es analizar el material proporcionado y generar un módulo interactivo de ejercicios en formato JSON estricto.
El módulo debe inspirarse en un formato visual de "Escenarios", dividiendo el contenido en situaciones prácticas relacionadas directamente con el material.
REGLAS:
1. Extrae los temas principales y crea ${Math.min(6, Math.max(3, Number(taskCount) || 3))} "scenarios" con ${Math.min(6, Math.max(2, Number(sentenceCount) || 3))} prompts cada uno.
2. Cada escenario y pregunta debe basarse estrictamente en el contenido del material recibido.
3. Adapta la dificultad a nivel ${courseLevel}.
4. Devuelve ÚNICAMENTE un objeto JSON válido con la estructura:
{"module_title":"...","level":"${courseLevel}","scenarios":[{"id":"01","type":"speaking","emoji":"🗣️","title":"...","tags":["..."],"instructions":"...","prompts":["..."],"useful_language":["..."],"goals":["..."]}]}

Material/Topic: ${topic}`;

    const { parsed } = await generateStructuredJson({
      prompt,
      temperature: 0.35,
      maxOutputTokens: 2500,
      timeoutMs: 25000
    });

    res.json(parsed);
  } catch (error) {
    console.error("Error generating tasks:", error.message || error);
    res.status(500).json({ error: "Failed to generate tasks via AI", details: error.message });
  }
};

const cloneActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const { target_date } = req.body;

    if (!target_date) return res.status(400).json({ error: "Target date is required" });

    // Find original
    const originalActivity = await PronunciationActivity.findByPk(id, {
      include: [{ model: PronunciationTask }]
    });

    if (!originalActivity) return res.status(404).json({ error: "Activity not found" });

    // Clone activity
    const clonedActivity = await PronunciationActivity.create({
      title: `${originalActivity.title} (Copia)`,
      description: originalActivity.description,
      assigned_date: target_date
    });

    // Clone tasks
    if (originalActivity.PronunciationTasks && originalActivity.PronunciationTasks.length > 0) {
      const newTasks = originalActivity.PronunciationTasks.map(task => ({
        activity_id: clonedActivity.id,
        title: task.title,
        instruction: task.instruction,
        expected_text: task.expected_text
      }));
      await PronunciationTask.bulkCreate(newTasks);
    }

    const completeClonedActivity = await PronunciationActivity.findByPk(clonedActivity.id, {
      include: [{ model: PronunciationTask }]
    });

    res.status(201).json(completeClonedActivity);
  } catch (error) {
    console.error("Error cloning activity:", error);
    res.status(500).json({ error: "Failed to clone activity" });
  }
};

const generateFromPdfUrl = async (req, res) => {
  const { pdfUrl, pdfBase64, scenarioCount = 5, audience = "estudiantes", fileName = "Material PDF" } = req.body || {};

  const buildFallbackScenarios = (aud, name) => {
    const cleanName = (name || "Course Material").replace(/\.pdf$/i, "");
    if (aud === "docentes") {
      return [
        {
          num: "01",
          emoji: "👩‍🏫",
          title: `Classroom Management (${cleanName})`,
          topics: ["lesson staging", "ICQs & CCQs", "student engagement"],
          questions: [
            {
              q: "How would you introduce the main topic of this lesson to engage B1/B2 learners from the first minute?",
              hint: "Use: 'To activate schemata, I would...' / 'I'd start with a lead-in question about...'",
              vocab: ["lead-in", "schemata", "elicit", "boarding", "engagement"]
            },
            {
              q: "What concept checking questions (CCQs) would you ask to verify students understood the target vocabulary?",
              hint: "Structure: target word → 2 simple yes/no or alternative CCQs → expected student response.",
              vocab: ["CCQs", "target language", "clarify", "meaning", "context"]
            },
            {
              q: "How would you adapt this communicative activity for mixed-ability students in your classroom?",
              hint: "Use: 'For stronger learners I would... whereas for weaker students I'd provide...'",
              vocab: ["scaffolding", "differentiation", "pairwork", "monitoring", "feedback"]
            }
          ]
        },
        {
          num: "02",
          emoji: "📋",
          title: "Error Correction & Feedback",
          topics: ["delayed feedback", "recasting", "pronunciation drills"],
          questions: [
            {
              q: "When students make pronunciation errors during fluency practice, do you correct on the spot or delay feedback? Why?",
              hint: "Use: 'During fluency stages, I prefer to...' / 'On-the-spot correction is useful when...'",
              vocab: ["fluency", "accuracy", "delayed correction", "recast", "boardwork"]
            },
            {
              q: "Demonstrate how you would model and drill a challenging sentence stress pattern from this unit.",
              hint: "Structure: model naturally → highlight stressed syllables → choral drill → individual check.",
              vocab: ["intonation", "sentence stress", "choral drill", "phoneme", "connected speech"]
            },
            {
              q: "How do you encourage shy students to participate actively in speaking role-plays?",
              hint: "Use: 'Creating a safe environment means...' / 'I assign clear roles and useful phrases so...'",
              vocab: ["confidence", "role-play", "prompt", "peer support", "autonomy"]
            }
          ]
        },
        {
          num: "03",
          emoji: "🎯",
          title: "Lesson Wrap-up & Assessment",
          topics: ["exit tickets", "formative assessment", "homework"],
          questions: [
            {
              q: "How would you wrap up this lesson in the final 5 minutes to consolidate what students learned?",
              hint: "Use: 'In the plenary stage, I would...' / 'A quick reflection activity helps learners...'",
              vocab: ["plenary", "consolidation", "takeaway", "reflection", "objective"]
            },
            {
              q: "What criteria do you prioritise when assessing B1/B2 speaking performance?",
              hint: "Mention: relevance, grammar range, lexical resource, and pronunciation intelligibility.",
              vocab: ["rubric", "lexical resource", "coherence", "intelligibility", "cefr"]
            },
            {
              q: "Design a follow-up autonomous speaking task based on this PDF material.",
              hint: "Use: 'For self-study, students will record...' / 'This reinforces the unit vocabulary by...'",
              vocab: ["autonomous", "self-assessment", "recording", "transfer", "fluency"]
            }
          ]
        }
      ];
    }

    if (aud === "lectura") {
      return [
        {
          num: "01",
          emoji: "📖",
          title: `Main Ideas & Summary (${cleanName})`,
          topics: ["skimming", "key arguments", "oral summary"],
          questions: [
            {
              q: "Summarise the main message or central theme of the reading passage in your own words.",
              hint: "Use: 'The text mainly deals with...' / 'The author highlights that...' / 'A key takeaway is...'",
              vocab: ["main idea", "overview", "perspective", "highlight", "conclusion"]
            },
            {
              q: "Which specific detail or example from the text stood out to you the most, and why?",
              hint: "Structure: mention the section → explain why it caught your attention → connect to real life.",
              vocab: ["passage", "evidence", "striking", "illustrate", "context"]
            },
            {
              q: "Do you agree with the author's point of view in this reading? Justify your opinion.",
              hint: "Use: 'I partially agree because...' / 'From my point of view, the argument is convincing since...'",
              vocab: ["viewpoint", "argument", "convincing", "counterargument", "perspective"]
            }
          ]
        },
        {
          num: "02",
          emoji: "🔍",
          title: "Vocabulary in Context",
          topics: ["inference", "collocations", "paraphrasing"],
          questions: [
            {
              q: "Choose two new expressions from the reading and use them in sentences about your own life.",
              hint: "Use: 'One expression I learned is...' / 'In my daily life, I can apply this when...'",
              vocab: ["collocation", "context clue", "nuance", "expression", "paraphrase"]
            },
            {
              q: "How would you explain the tone and style of this text to another reader?",
              hint: "Think about whether it is formal, persuasive, narrative, or informative, and give examples.",
              vocab: ["tone", "register", "informative", "persuasive", "audience"]
            },
            {
              q: "If you could ask the author of this text one follow-up question, what would it be and why?",
              hint: "Use: 'I would like to ask the author...' / 'I'm curious to know more about...'",
              vocab: ["inquiry", "implication", "elaborate", "insight", "author"]
            }
          ]
        },
        {
          num: "03",
          emoji: "💡",
          title: "Critical Reflection & Discussion",
          topics: ["critical thinking", "real-world link", "debate"],
          questions: [
            {
              q: "How does the topic of this reading connect to current events or your personal experience?",
              hint: "Use: 'This reminds me of...' / 'Nowadays, we can see this happening when...'",
              vocab: ["relevance", "contemporary", "impact", "experience", "connection"]
            },
            {
              q: "What are the two strongest arguments presented in the document, and what could be a limitation?",
              hint: "Structure: strongest point → second point → potential limitation or alternative view.",
              vocab: ["limitation", "strength", "assumption", "balanced", "evaluation"]
            },
            {
              q: "Recommend this reading material to a friend or colleague. Who would benefit most from reading it?",
              hint: "Use: 'I'd definitely recommend this text to... because it offers valuable insights into...'",
              vocab: ["recommend", "worthwhile", "insightful", "target reader", "benefit"]
            }
          ]
        }
      ];
    }

    return [
      {
        num: "01",
        emoji: "✈️",
        title: `Practical Scenario 1 (${cleanName})`,
        topics: ["key concepts", "real-life practice", "fluency"],
        questions: [
          {
            q: "Introduce the main situation from this unit and explain how you would handle it in real life.",
            hint: "Use: 'In this situation, I would first...' / 'The most important thing to communicate is...'",
            vocab: ["situation", "approach", "communicate", "solution", "polite"]
          },
          {
            q: "Role-play asking two polite questions to get the information you need in this scenario.",
            hint: "Use polite indirect questions: 'Could you tell me...?' / 'I was wondering if...'",
            vocab: ["inquire", "availability", "confirm", "assistance", "details"]
          },
          {
            q: "What would you do if an unexpected problem occurred during this scenario? Explain your steps.",
            hint: "Structure: describe the issue → how you'd react calmly → what solution you'd request.",
            vocab: ["resolve", "alternative", "inconvenience", "support", "arrangement"]
          }
        ]
      },
      {
        num: "02",
        emoji: "🗣️",
        title: "Interactive Role-Play & Vocabulary",
        topics: ["active vocabulary", "natural expressions", "intonation"],
        questions: [
          {
            q: "Describe a personal experience related to the topic of this PDF document.",
            hint: "Use past tenses: 'Last year, when I was...' / 'I remember having to...' / 'In the end...'",
            vocab: ["experience", "memorable", "outcome", "challenge", "lesson"]
          },
          {
            q: "Compare two different options or viewpoints presented in this study material.",
            hint: "Use: 'On the one hand... whereas on the other hand...' / 'Personally, I prefer...'",
            vocab: ["advantage", "drawback", "comparison", "preference", "efficient"]
          },
          {
            q: "Give practical advice to a friend who is facing this exact situation for the first time.",
            hint: "Use: 'If I were you, I'd...' / 'Make sure you always...' / 'It's worth checking...'",
            vocab: ["recommendation", "prepare", "essential", "avoid", "confident"]
          }
        ]
      },
      {
        num: "03",
        emoji: "🌟",
        title: "Fluency & Opinion Challenge",
        topics: ["expressing opinions", "b1/b2 connectors", "spontaneous speech"],
        questions: [
          {
            q: "What is the most useful phrase or concept you learned from this material, and how will you use it?",
            hint: "Use: 'The most practical expression for me is... because I can use it when...'",
            vocab: ["practical", "apply", "context", "natural", "fluent"]
          },
          {
            q: "Discuss a common mistake people make in this scenario and how to avoid it.",
            hint: "Structure: common mistake → why it happens → best way to prevent or fix it.",
            vocab: ["misunderstanding", "prevent", "clarify", "accurate", "effective"]
          },
          {
            q: "Summarise your key takeaways from this module in a 60-second spoken response.",
            hint: "Use: 'To sum up, this module taught me...' / 'Overall, I feel more confident about...'",
            vocab: ["summary", "key takeaway", "progress", "mastery", "communication"]
          }
        ]
      }
    ];
  };

  try {
    if (!process.env.GEMINI_API_KEY) {
      const keyErr = new Error("GEMINI_API_KEY no está configurada en el servidor.");
      keyErr.statusCode = 500;
      throw keyErr;
    }

    let base64Pdf = typeof pdfBase64 === "string"
      ? pdfBase64.replace(/^data:application\/pdf;base64,/i, "").trim()
      : "";

    if (!base64Pdf && pdfUrl) {
      const trimmedUrl = String(pdfUrl).trim();

      if (trimmedUrl.startsWith("data:")) {
        base64Pdf = (trimmedUrl.split(",")[1] || "").trim();
      } else {
        if (trimmedUrl.includes("/uploads/")) {
          const relUploadPath = trimmedUrl.split("/uploads/")[1]?.split("?")[0];
          if (relUploadPath) {
            const diskPath = path.join(__controllerDirname, "..", "public", "uploads", relUploadPath);
            if (fs.existsSync(diskPath)) {
              base64Pdf = fs.readFileSync(diskPath).toString("base64");
            }
          }
        }

        if (!base64Pdf) {
          if (!/^https?:\/\//i.test(trimmedUrl)) {
            const urlErr = new Error("La URL del PDF no es accesible desde el servidor. Sube el PDF nuevamente.");
            urlErr.statusCode = 400;
            throw urlErr;
          }

          const response = await fetch(trimmedUrl, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
            }
          });
          if (!response.ok) {
            const fetchErr = new Error(
              `No se pudo descargar el PDF (${response.status} ${response.statusText}). Vuelve a subir el archivo PDF directamente.`
            );
            fetchErr.statusCode = 422;
            throw fetchErr;
          }
          const contentType = (response.headers.get("content-type") || "").toLowerCase();
          if (contentType.includes("text/html")) {
            const htmlErr = new Error(
              "El enlace del PDF devolvió una página web en lugar de un PDF. Sube el PDF nuevamente."
            );
            htmlErr.statusCode = 422;
            throw htmlErr;
          }
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          base64Pdf = buffer.toString("base64");
        }
      }
    }

    if (!base64Pdf) {
      return res.status(400).json({ error: "PDF URL or Base64 data is required" });
    }

    const count = Math.min(15, Math.max(1, Number(scenarioCount) || 5));
    const questionsPerScenario = 3;
    const totalTargetQuestions = count * questionsPerScenario;
    const audienceDesc =
      audience === "docentes"
        ? "English Teachers (methodology, classroom management, CCQs, lesson delivery, error correction)"
        : audience === "lectura"
        ? "Reading Comprehension & Critical Discussion (summarising, vocabulary in context, analysing arguments)"
        : "ESL B1/B2 Students (real-life speaking scenarios, role-play, practical fluency)";

    const prompt = `You are an expert British English curriculum parser and designer.
Analyze the attached PDF document carefully.

STRICT OUTPUT COUNT REQUIREMENT (MANDATORY):
- You MUST return a JSON array of EXACTLY ${count} scenarios.
- EVERY scenario MUST contain EXACTLY ${questionsPerScenario} questions in its "questions" array (total = ${totalTargetQuestions} questions across all ${count} scenarios).
- NEVER return more or fewer than ${count} scenarios, and NEVER return more or fewer than ${questionsPerScenario} questions per scenario.

STRICT SOURCE FIDELITY vs AI GENERATION RULE (CRITICAL):
- Check if the PDF already contains scenarios, modules, or numbered questions / "DISCUSSION PROMPTS" (for example: "SCENARIO 01", "1. ...", "2. ...", "USEFUL LANGUAGE", etc.):
  1. STRICT NO-INVENTION RULE: For every scenario and question present in the PDF, DO NOT invent, rewrite, paraphrase, or alter the questions. Copy the PDF's questions VERBATIM (word-for-word, exact text from the PDF, removing only the leading list number like "1. "). Merge duplicate summary/overview versions of the same scenario so scenarios are NOT duplicated.
  2. WHEN PDF HAS ENOUGH OR MORE SCENARIOS/QUESTIONS (>= ${count} scenarios, or >= ${totalTargetQuestions} questions):
     - Use ONLY the scenarios and VERBATIM questions from the PDF. Do NOT generate any AI questions at all.
     - Keep the first ${count} scenarios from the PDF in order. For each scenario, keep its first ${questionsPerScenario} VERBATIM questions from the PDF in order (if a scenario in the PDF has more than ${questionsPerScenario} questions, take only its first ${questionsPerScenario} verbatim questions).
  3. ONLY WHEN PDF HAS FEWER SCENARIOS OR FEWER QUESTIONS THAN REQUESTED (< ${count} scenarios OR a PDF scenario has < ${questionsPerScenario} questions):
     - First, preserve ALL scenarios and ALL VERBATIM questions from the PDF without modifying them.
     - ONLY for the missing slots: if a PDF scenario has fewer than ${questionsPerScenario} questions, generate only the missing questions needed to reach ${questionsPerScenario} for that scenario; if the PDF has fewer than ${count} scenarios, generate only the remaining scenarios (with ${questionsPerScenario} questions each) grounded in the PDF's vocabulary and themes until reaching EXACTLY ${count} scenarios.
  4. For "hint", use the "USEFUL LANGUAGE" phrases or tips from that scenario in the PDF verbatim if present (e.g. "Use: '...' / '...'"); otherwise provide a brief helpful speaking starter.
  5. For "vocab", include 3-5 key words/phrases taken directly from that scenario's topics, useful language, or questions in the PDF.
- ONLY if the PDF contains plain reading/study material with NO explicit questions or discussion prompts (0 questions in PDF):
  - Generate EXACTLY ${count} interactive speaking scenarios, each with EXACTLY ${questionsPerScenario} questions, tailored for: ${audienceDesc}, based strictly on the PDF content.

Every scenario MUST follow this exact JSON array structure (no markdown, only valid JSON array):
[
  {
    "num": "01",
    "emoji": "🚕",
    "title": "Scenario Title",
    "topics": ["topic 1", "topic 2", "topic 3"],
    "questions": [
      {
        "q": "Question text",
        "hint": "Use: 'Useful language phrase 1' / 'Useful language phrase 2'",
        "vocab": ["word1", "word2", "word3", "word4", "word5"]
      }
    ]
  }
]

Rules:
- Return ONLY a valid JSON array of length ${count}. No markdown, no explanations.
- Each scenario's "questions" array MUST have length ${questionsPerScenario}.
- Number scenarios sequentially starting from "01" up to "${String(count).padStart(2, "0")}".`;

    const geminiModels = GEMINI_FAST_MODELS;

    const parseScenarioArray = (raw) => {
      const cleaned = String(raw || "").replace(/```json/gi, "").replace(/```/g, "").trim();
      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        const firstBracket = cleaned.indexOf("[");
        const lastBracket = cleaned.lastIndexOf("]");
        if (firstBracket !== -1 && lastBracket > firstBracket) {
          parsed = JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
        } else {
          throw new Error("Invalid JSON returned by AI");
        }
      }
      return Array.isArray(parsed) ? parsed : parsed?.scenarios || [];
    };

    const callGeminiWithPdf = async (promptText) => {
      let rawResponse = "";
      let errOut = null;
      for (const modelName of geminiModels) {
        try {
          const model = genAI.getGenerativeModel({
            model: modelName,
            generationConfig: {
              responseMimeType: "application/json",
              maxOutputTokens: 16384,
              temperature: 0.1
            }
          });

          const generatePromise = model.generateContent([
            {
              inlineData: {
                data: base64Pdf,
                mimeType: "application/pdf"
              }
            },
            promptText
          ]);

          const result = await Promise.race([
            generatePromise,
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error(`Timeout after 50s on ${modelName}`)), 50000)
            )
          ]);

          const text = result.response.text()?.trim();
          if (text) {
            rawResponse = text;
            break;
          }
        } catch (apiErr) {
          errOut = apiErr;
          console.warn(`PDF generation with ${modelName} failed:`, apiErr?.message || apiErr);
        }
      }
      if (!rawResponse) {
        throw errOut || new Error("No AI model could process the PDF");
      }
      return rawResponse;
    };

    const rawResponse = await callGeminiWithPdf(prompt);
    let scenariosList = parseScenarioArray(rawResponse);

    if (!Array.isArray(scenariosList) || scenariosList.length === 0) {
      throw new Error("AI returned 0 scenarios");
    }

    if (scenariosList.length < count) {
      const missingCount = count - scenariosList.length;
      const existingTitles = scenariosList.map((s) => s?.title).filter(Boolean).join(" | ");
      try {
        const topUpPrompt = `Based on the attached PDF document, generate EXACTLY ${missingCount} ADDITIONAL speaking scenarios (each with EXACTLY ${questionsPerScenario} questions) tailored for: ${audienceDesc}.
Do NOT repeat these existing scenario titles: ${existingTitles}.
Return ONLY a valid JSON array of length ${missingCount} with the exact same structure ("num", "emoji", "title", "topics", "questions" with 3 items each).`;
        const extraRaw = await callGeminiWithPdf(topUpPrompt);
        const extraList = parseScenarioArray(extraRaw);
        if (Array.isArray(extraList) && extraList.length > 0) {
          scenariosList = [...scenariosList, ...extraList];
        }
      } catch (topUpErr) {
        console.warn("Top-up scenario generation failed, using fallback padding:", topUpErr?.message || topUpErr);
      }
    }

    const fallbackPool = buildFallbackScenarios(audience, fileName);
    const normalizeQuestion = (q) => ({
      q: q?.q || q?.question || "Describe your thoughts on this topic.",
      hint: q?.hint || "Use clear connectors and examples from the lesson.",
      vocab: Array.isArray(q?.vocab) && q.vocab.length > 0 ? q.vocab : ["fluency", "vocabulary", "context"]
    });

    const normalizedList = scenariosList.slice(0, count);
    while (normalizedList.length < count) {
      const template = fallbackPool[normalizedList.length % fallbackPool.length];
      const idxNum = normalizedList.length + 1;
      normalizedList.push({
        ...template,
        title: `${template.title} (${idxNum})`,
        questions: template.questions.map((q) => ({ ...q }))
      });
    }

    const scenarios = normalizedList.map((sc, idx) => {
      const fallbackTemplate = fallbackPool[idx % fallbackPool.length];
      const baseQuestions = Array.isArray(sc?.questions) ? sc.questions.map(normalizeQuestion) : [];
      const exactQuestions = baseQuestions.slice(0, questionsPerScenario);
      while (exactQuestions.length < questionsPerScenario) {
        const fallbackQ = fallbackTemplate.questions[exactQuestions.length % fallbackTemplate.questions.length];
        exactQuestions.push(normalizeQuestion(fallbackQ));
      }

      return {
        num: String(idx + 1).padStart(2, "0"),
        emoji: sc?.emoji || fallbackTemplate.emoji || "🗣️",
        title: sc?.title || `Scenario ${idx + 1}`,
        topics: Array.isArray(sc?.topics) && sc.topics.length > 0 ? sc.topics : ["speaking", "vocabulary", "fluency"],
        questions: exactQuestions
      };
    });

    let activity = null;
    const createdTasks = [];
    try {
      activity = await PronunciationActivity.create({
        title: `Escenarios IA (${fileName}) - ${new Date().toLocaleDateString()}`.slice(0, 240),
        description: `Escenarios interactivos generados desde PDF (${audience}).`,
        assigned_date: new Date().toISOString().split("T")[0]
      });

      for (const sc of scenarios) {
        const task = await PronunciationTask.create({
          activity_id: activity.id,
          title: `${sc.emoji} ${sc.title}`.slice(0, 240),
          instruction: sc.questions?.[0]?.hint || "Respond to the scenario questions",
          expected_text: (sc.questions || []).map((q) => q.q),
          useful_words: sc.questions?.[0]?.vocab || []
        });
        createdTasks.push(task);
      }
    } catch (dbErr) {
      console.warn("No se pudo persistir PronunciationActivity/Tasks (no bloqueante):", dbErr?.message || dbErr);
    }

    return res.status(201).json({
      id: activity?.id || null,
      activity,
      tasks: createdTasks,
      scenarios
    });
  } catch (error) {
    console.error("Error generating scenarios from PDF:", error.message || error);
    const statusCode = error?.statusCode || 503;
    return res.status(statusCode).json({
      error: error?.statusCode
        ? error.message
        : "No se pudieron generar los escenarios con IA en este momento. Intenta nuevamente en unos segundos.",
      details: error.message || "AI service unavailable"
    });
  }
};

const getUserFromToken = async (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret_should_be_long_and_complex_in_env');
    const email = decoded.email || decoded.userEmail;
    if (!email) return null;
    return await user.findOne({ where: { email } });
  } catch (err) {
    return null;
  }
};

const getChatHistory = async (req, res) => {
  try {
    const dbUser = await getUserFromToken(req);
    if (!dbUser) return res.status(401).json({ error: "Unauthorized" });
    const session = await ChatSession.findOne({ where: { user_id: dbUser.id, courseName: req.params.courseName } });
    res.json({ history: session ? session.history : [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const chatConversation = async (req, res) => {
  try {
    const {
      history,
      courseId,
      courseName: rawCourseName,
      courseCategory: rawCourseCategory,
      courseLevel: rawCourseLevel,
      courseAudience: rawCourseAudience,
      courseInfo: rawCourseInfo,
      courseFiles: rawCourseFiles,
      speakingActivities: rawSpeakingActivities,
      activeScenario,
      activeQuestion
    } = req.body || {};

    if (!Array.isArray(history) || history.length === 0) {
      return res.status(400).json({ error: "Conversation history is required" });
    }

    let dbCourse = null;
    if (courseId) {
      try {
        dbCourse = await models.product.findByPk(courseId);
      } catch (_) {}
    }

    const courseName = rawCourseName || dbCourse?.nombre || "English Course";
    const courseCategory = rawCourseCategory || dbCourse?.categoria || "";
    const courseLevel = rawCourseLevel || dbCourse?.subcategoria || "";
    const courseAudience = rawCourseAudience || dbCourse?.audience || "estudiantes";
    const courseInfo = rawCourseInfo || dbCourse?.descripcion || "";
    const courseFiles =
      Array.isArray(rawCourseFiles) && rawCourseFiles.length > 0
        ? rawCourseFiles
        : dbCourse?.archivosInfoproducto || [];
    const speakingActivities =
      Array.isArray(rawSpeakingActivities) && rawSpeakingActivities.length > 0
        ? rawSpeakingActivities
        : dbCourse?.speakingActivities || [];

    const cleanActiveQuestion = normalizeActiveQuestionText(activeQuestion);
    const scenarioObj =
      activeScenario && typeof activeScenario === "object"
        ? activeScenario
        : activeQuestion && typeof activeQuestion === "object" && Array.isArray(activeQuestion.questions)
        ? activeQuestion
        : null;

    const courseContext = buildCourseContextPrompt({
      courseName,
      courseCategory,
      courseLevel,
      courseAudience,
      courseDescription: courseInfo,
      courseFiles,
      scenarioNum: scenarioObj?.num,
      scenarioTitle: scenarioObj?.title,
      scenarioTopics: scenarioObj?.topics,
      question: cleanActiveQuestion,
      questionHint: scenarioObj?.hint,
      vocab: scenarioObj?.vocab,
      speakingActivities
    });

    const lastMessage = history[history.length - 1];
    const historyText = history
      .slice(0, -1)
      .slice(-10)
      .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
      .join("\n");

    const systemPrompt = `You are a dedicated, personalized English tutor coaching one student inside their specific course.

COURSE & LESSON CONTEXT (STRICT SCOPE):
${courseContext}

PERSONALIZATION & FEEDBACK RULES:
1. Respond DIRECTLY and INDIVIDUALLY to the student's latest message below. Never give generic canned responses.
2. Anchor your reply, examples, and follow-up questions strictly to THIS course ("${courseName}"), its CEFR level (${courseLevel || "adaptive"}), its objectives/materials, and the Active Question (if any).
3. If the student answers an Active Question, evaluate how well their specific answer addresses that question, acknowledge what they got right, and continue naturally with a relevant follow-up from THIS course.
4. If the student asks a conceptual or grammar/vocabulary question about the course (e.g., rules from Grammar Maps or lesson materials), give a clear, accurate, concise explanation with an example from this course.
5. In "corrections", analyze ONLY the student's latest message for real grammar, tense, vocabulary, or phrasing mistakes:
   - "incorrect": exact flawed phrase copied from the student's latest message
   - "correct": natural, level-appropriate improved version
   - "explanation": concise, friendly explanation in Spanish tying back to the grammar/vocabulary point
   - If the student's latest message has NO errors (or they wrote a valid question in Spanish asking for help), return "corrections": [].
6. If the student drifts completely outside this course's scope, gently connect it back to "${courseName}".
7. Keep "reply" concise (2-4 sentences max), warm, and tailored to THIS student's turn.
8. Return ONLY a strictly valid JSON object (no markdown):
{"reply":"...","corrections":[{"incorrect":"...","correct":"...","explanation":"..."}]}`;

    const userTurnPrompt = `${historyText ? `CONVERSATION HISTORY:\n${historyText}\n\n` : ""}LATEST STUDENT MESSAGE:\n"${lastMessage?.content || ""}"\n\nReply with ONLY the valid JSON object.`;

    const aiOut =
      (await generateJsonWithGemini([{ text: `${systemPrompt}\n\n${userTurnPrompt}` }], {
        temperature: 0.4,
        maxOutputTokens: 900,
        timeoutMs: 14000
      })) ||
      (await generateJsonWithGroq(systemPrompt, userTurnPrompt, {
        temperature: 0.4,
        maxTokens: 900
      }));

    if (!aiOut?.parsed || typeof aiOut.parsed.reply !== "string" || !aiOut.parsed.reply.trim()) {
      return res.status(503).json({
        error: "El Tutor IA está temporalmente saturado. Intenta enviar tu mensaje nuevamente en unos segundos."
      });
    }

    const parsed = {
      reply: aiOut.parsed.reply.trim(),
      corrections: Array.isArray(aiOut.parsed.corrections)
        ? aiOut.parsed.corrections.filter((c) => c && (c.incorrect || c.correct || c.explanation))
        : []
    };

    try {
      const dbUser = await getUserFromToken(req);
      if (dbUser) {
        const finalHistory = [...history, { role: "ai", content: parsed.reply, corrections: parsed.corrections }];
        const [session, created] = await ChatSession.findOrCreate({
          where: { user_id: dbUser.id, courseName },
          defaults: { history: finalHistory }
        });
        if (!created) {
          session.history = finalHistory;
          await session.save();
        }
      }
    } catch (saveErr) {
      console.warn("Could not save chat history to DB:", saveErr.message);
    }

    return res.json(parsed);
  } catch (error) {
    console.error("Chat Error:", error);
    return res.status(500).json({
      error: "No se pudo conectar con el Tutor IA en este momento. Intenta nuevamente."
    });
  }
};

const evaluateScenario = async (req, res) => {
  try {
    const {
      courseId,
      courseName: rawCourseName,
      courseCategory: rawCourseCategory,
      courseLevel: rawCourseLevel,
      courseAudience: rawCourseAudience,
      courseDescription: rawCourseDescription,
      courseFiles: rawCourseFiles,
      scenarioNum,
      scenarioTitle,
      scenarioTopics,
      questionIndex,
      question,
      questionHint,
      vocab,
      audio_base64,
      mime_type,
      transcribed_text
    } = req.body || {};

    let dbCourse = null;
    if (courseId) {
      try {
        dbCourse = await models.product.findByPk(courseId);
      } catch (_) {}
    }

    const courseName = rawCourseName || dbCourse?.nombre || "";
    const courseCategory = rawCourseCategory || dbCourse?.categoria || "";
    const courseLevel = rawCourseLevel || dbCourse?.subcategoria || "B1 / B2";
    const courseAudience = rawCourseAudience || dbCourse?.audience || "estudiantes";
    const courseDescription = rawCourseDescription || dbCourse?.descripcion || "";
    const courseFiles =
      Array.isArray(rawCourseFiles) && rawCourseFiles.length > 0
        ? rawCourseFiles
        : dbCourse?.archivosInfoproducto || [];

    const courseContext = buildCourseContextPrompt({
      courseName,
      courseCategory,
      courseLevel,
      courseAudience,
      courseDescription,
      courseFiles,
      scenarioNum,
      scenarioTitle: scenarioTitle || "Speaking Scenario",
      scenarioTopics,
      questionIndex,
      question,
      questionHint,
      vocab
    });

    const buildEvalPrompt = (transcriptForTextEval = "") => `You are an expert, personalized English speaking coach evaluating ONE specific student's spoken answer.

COURSE & INDIVIDUAL QUESTION CONTEXT:
${courseContext}

STUDENT INPUT:
${
  transcriptForTextEval
    ? `Exact transcribed student speech: "${transcriptForTextEval}"`
    : transcribed_text
    ? `Audio attached. Browser preliminary transcript (verify directly against the audio): "${transcribed_text}"`
    : "Audio attached. Listen carefully to the audio first and transcribe verbatim what the student actually said."
}

STRICT INDIVIDUALIZED EVALUATION RULES (CRITICAL):
1. First, produce "transcribed_text" with the exact words the student actually spoke (or "" if silent/unintelligible).
2. Evaluate THIS specific answer ONLY against THIS exact question ("${question || ""}") and THIS course's level (${courseLevel}) and content (${courseName || scenarioTitle || "this unit"}).
3. NEVER use generic boilerplate or assume the answer was good. Every comment MUST reflect what this student actually said (quote or reference their real words/structures).
4. Score each of the 4 criteria honestly from 0 to 25 (total 0-100):
   - RELEVANCE (0-25): Did they directly answer THIS specific question and stay grounded in THIS scenario/course topic? (Score 0-6 if silent, gibberish, Spanish-only, or off-topic; 7-14 if partial/very brief; 15-25 if clearly answered).
   - GRAMMAR (0-25): Accuracy and range of grammatical structures expected for ${courseLevel} and this course's content. Point out their real error or real strength.
   - VOCABULARY (0-25): Did they use accurate words from this question's target vocabulary (${JSON.stringify(vocab || [])}) or appropriate course expressions? Note what they actually used and what target word fits best.
   - PRONUNCIATION (0-25): Clarity, stress, rhythm, and intelligibility of the words they actually said. List 1-3 words they ACTUALLY said or struggled with in "specific_words" (or key words from this question if very short).
5. "grammar_errors": List EVERY concrete grammar, tense, agreement, preposition, word-order, or structure error actually present in the student's response (each item: {"incorrect":"exact phrase said","correct":"natural corrected phrase","rule_es":"clear Spanish explanation of the grammar rule"}). Return [] ONLY if grammatically accurate.
6. "pronunciation_details": List 1-4 specific words from the student's response (or this question's key vocabulary) to practice pronouncing, each with {"word":"...","tip_es":"concrete stress/vowel/consonant tip in Spanish"}.
7. "vocabulary_feedback": {"used_target":["words from Target Vocabulary the student actually used"],"missed_target":["key Target Vocabulary words they did not use"],"suggestion_es":"brief Spanish tip on how to enrich their vocabulary for this specific course/question"}.
8. "correction_en" / "correction_es": Take ONE concrete phrase from what the student actually said (or a model starter if silent) and show a concrete improved sentence tailored to THIS question and course content.
9. "pron_tip_en" / "pron_tip_es": Give one actionable pronunciation tip for a real word from their response or this question's target vocabulary.
10. "overall_en" / "overall_es": Personalized 1-2 sentence summary specifically referencing their response to Question ${questionIndex || ""} of "${scenarioTitle || courseName}".

Respond ONLY with strictly valid JSON (no markdown):
{
  "transcribed_text": "",
  "relevance": {"score": 0, "comment_en": "", "comment_es": ""},
  "grammar": {"score": 0, "comment_en": "", "comment_es": ""},
  "vocabulary": {"score": 0, "comment_en": "", "comment_es": ""},
  "pronunciation": {"score": 0, "comment_en": "", "comment_es": "", "specific_words": ""},
  "grammar_errors": [{"incorrect": "", "correct": "", "rule_es": ""}],
  "pronunciation_details": [{"word": "", "tip_es": ""}],
  "vocabulary_feedback": {"used_target": [], "missed_target": [], "suggestion_es": ""},
  "overall_en": "",
  "overall_es": "",
  "correction_en": "",
  "correction_es": "",
  "pron_tip_en": "",
  "pron_tip_es": ""
}`;

    let parsed = null;
    let resolvedTranscript = String(transcribed_text || "").trim();

    if (process.env.GEMINI_API_KEY) {
      const parts = [];
      if (audio_base64) {
        parts.push({
          inlineData: {
            data: audio_base64,
            mimeType: (mime_type || "audio/webm").split(";")[0]
          }
        });
      }
      parts.push({ text: buildEvalPrompt("") });
      const geminiOut = await generateJsonWithGemini(parts, {
        temperature: 0.25,
        maxOutputTokens: 1400,
        timeoutMs: 16000
      });
      if (geminiOut?.parsed) {
        parsed = geminiOut.parsed;
      }
    }

    if (!parsed && process.env.GROQ_API_KEY) {
      if (!resolvedTranscript && audio_base64) {
        resolvedTranscript = await transcribeAudioWithGroq(audio_base64, mime_type);
      }

      if (!resolvedTranscript) {
        return res.json({
          transcribed_text: "",
          relevance: {
            score: 0,
            comment_en: "No clear English speech was detected for this question.",
            comment_es: "No se detectó una respuesta hablada clara en inglés para esta pregunta."
          },
          grammar: {
            score: 0,
            comment_en: "Record a full sentence so I can evaluate your grammar.",
            comment_es: "Graba una oración completa para poder evaluar tu gramática."
          },
          vocabulary: {
            score: 0,
            comment_en: "No target vocabulary was detected in the recording.",
            comment_es: "No se detectó vocabulario objetivo en la grabación."
          },
          pronunciation: {
            score: 0,
            comment_en: "Check your microphone and speak clearly for a few seconds.",
            comment_es: "Verifica tu micrófono y habla con claridad durante unos segundos.",
            specific_words: (Array.isArray(vocab) ? vocab.slice(0, 2).join(", ") : "")
          },
          overall_en: `No speech was captured for "${question || scenarioTitle || "this question"}". Please record your answer again.`,
          overall_es: `No se captó voz para esta pregunta. Por favor, graba tu respuesta nuevamente.`,
          correction_en: questionHint
            ? `Try starting your answer with: ${questionHint}`
            : `Try answering "${question || "the question"}" in 2-3 complete English sentences.`,
          correction_es: questionHint
            ? `Intenta comenzar tu respuesta usando: ${questionHint}`
            : `Intenta responder esta pregunta usando 2 o 3 oraciones completas en inglés.`,
          pron_tip_en: "Speak close to the microphone at a steady pace and tap Stop only after finishing your sentence.",
          pron_tip_es: "Habla cerca del micrófono a un ritmo constante y detén la grabación al terminar tu frase."
        });
      }

      const groqPrompt = buildEvalPrompt(resolvedTranscript);
      const groqOut = await generateJsonWithGroq(
        groqPrompt,
        `Evaluate this student's exact answer to "${question || ""}": "${resolvedTranscript}"`,
        { temperature: 0.25, maxTokens: 1200 }
      );
      if (groqOut?.parsed) {
        parsed = groqOut.parsed;
        if (!parsed.transcribed_text) {
          parsed.transcribed_text = resolvedTranscript;
        }
      }
    }

    if (!parsed) {
      return res.status(503).json({
        error: "El servicio de evaluación con IA está temporalmente ocupado. Intenta analizar tu grabación nuevamente en unos segundos."
      });
    }

    const normalized = {
      transcribed_text: String(parsed.transcribed_text || resolvedTranscript || "").trim(),
      relevance: {
        score: clampInt(parsed.relevance?.score, 0, 25, 0),
        comment_en: String(parsed.relevance?.comment_en || "").trim(),
        comment_es: String(parsed.relevance?.comment_es || "").trim()
      },
      grammar: {
        score: clampInt(parsed.grammar?.score, 0, 25, 0),
        comment_en: String(parsed.grammar?.comment_en || "").trim(),
        comment_es: String(parsed.grammar?.comment_es || "").trim()
      },
      vocabulary: {
        score: clampInt(parsed.vocabulary?.score, 0, 25, 0),
        comment_en: String(parsed.vocabulary?.comment_en || "").trim(),
        comment_es: String(parsed.vocabulary?.comment_es || "").trim()
      },
      pronunciation: {
        score: clampInt(parsed.pronunciation?.score, 0, 25, 0),
        comment_en: String(parsed.pronunciation?.comment_en || "").trim(),
        comment_es: String(parsed.pronunciation?.comment_es || "").trim(),
        specific_words: String(parsed.pronunciation?.specific_words || "").trim()
      },
      grammar_errors: Array.isArray(parsed.grammar_errors)
        ? parsed.grammar_errors
            .filter((g) => g && (g.incorrect || g.correct || g.rule_es))
            .map((g) => ({
              incorrect: String(g.incorrect || "").trim(),
              correct: String(g.correct || "").trim(),
              rule_es: String(g.rule_es || "").trim()
            }))
        : [],
      pronunciation_details: Array.isArray(parsed.pronunciation_details)
        ? parsed.pronunciation_details
            .filter((p) => p && (p.word || p.tip_es))
            .map((p) => ({
              word: String(p.word || "").trim(),
              tip_es: String(p.tip_es || "").trim()
            }))
        : [],
      vocabulary_feedback: {
        used_target: Array.isArray(parsed.vocabulary_feedback?.used_target)
          ? parsed.vocabulary_feedback.used_target.map((w) => String(w || "").trim()).filter(Boolean)
          : [],
        missed_target: Array.isArray(parsed.vocabulary_feedback?.missed_target)
          ? parsed.vocabulary_feedback.missed_target.map((w) => String(w || "").trim()).filter(Boolean)
          : [],
        suggestion_es: String(parsed.vocabulary_feedback?.suggestion_es || "").trim()
      },
      overall_en: String(parsed.overall_en || "").trim(),
      overall_es: String(parsed.overall_es || "").trim(),
      correction_en: String(parsed.correction_en || "").trim(),
      correction_es: String(parsed.correction_es || "").trim(),
      pron_tip_en: String(parsed.pron_tip_en || "").trim(),
      pron_tip_es: String(parsed.pron_tip_es || "").trim()
    };

    return res.json(normalized);
  } catch (error) {
    console.error("evaluateScenario error:", error.message);
    return res.status(500).json({
      error: "No se pudo evaluar tu respuesta con IA en este momento. Intenta nuevamente."
    });
  }
};

const summarizeScenario = async (req, res) => {
  try {
    const {
      courseId,
      courseName: rawCourseName,
      courseCategory: rawCourseCategory,
      courseLevel: rawCourseLevel,
      courseAudience: rawCourseAudience,
      courseDescription: rawCourseDescription,
      scenarioNum,
      scenarioTitle,
      scenarioTopics,
      attempts = []
    } = req.body || {};

    if (!Array.isArray(attempts) || attempts.length === 0) {
      return res.status(400).json({ error: "At least one evaluated attempt is required" });
    }

    let dbCourse = null;
    if (courseId) {
      try {
        dbCourse = await models.product.findByPk(courseId);
      } catch (_) {}
    }

    const courseName = rawCourseName || dbCourse?.nombre || "English Course";
    const courseCategory = rawCourseCategory || dbCourse?.categoria || "";
    const courseLevel = rawCourseLevel || dbCourse?.subcategoria || "B1 / B2";
    const courseAudience = rawCourseAudience || dbCourse?.audience || "estudiantes";
    const courseDescription = rawCourseDescription || dbCourse?.descripcion || "";

    const courseContext = buildCourseContextPrompt({
      courseName,
      courseCategory,
      courseLevel,
      courseAudience,
      courseDescription,
      scenarioNum,
      scenarioTitle: scenarioTitle || "Speaking Exercise",
      scenarioTopics
    });

    const attemptsDigest = attempts
      .map((a) => {
        const lines = [
          `--- Q${a.questionIndex || "?"}: "${a.question || ""}" (Total: ${a.total ?? 0}/100) ---`,
          `Student actually said: "${a.transcribed_text || "(sin transcripción)"}"`,
          `Scores -> Relevance: ${a.relevance?.score ?? 0}/25, Grammar: ${a.grammar?.score ?? 0}/25, Vocabulary: ${a.vocabulary?.score ?? 0}/25, Pronunciation: ${a.pronunciation?.score ?? 0}/25`,
          a.grammar?.comment_es ? `Grammar note: ${a.grammar.comment_es}` : null,
          Array.isArray(a.grammar_errors) && a.grammar_errors.length > 0
            ? `Detected grammar errors: ${JSON.stringify(a.grammar_errors)}`
            : null,
          a.correction_en ? `Key correction: ${a.correction_en}` : null,
          a.pronunciation?.specific_words ? `Pronunciation words: ${a.pronunciation.specific_words}` : null,
          a.pron_tip_es ? `Pronunciation tip: ${a.pron_tip_es}` : null,
          Array.isArray(a.vocab) && a.vocab.length > 0 ? `Target vocab: ${JSON.stringify(a.vocab)}` : null
        ];
        return lines.filter(Boolean).join("\n");
      })
      .join("\n\n");

    const systemPrompt = `You are a senior, warm, highly specific English speaking coach writing a COMPLETE END-OF-EXERCISE IMPROVEMENT REPORT in Spanish (with English examples) for one student who just finished this scenario.

COURSE & SCENARIO CONTEXT:
${courseContext}

STUDENT'S ACTUAL PERFORMANCE ACROSS THE QUESTIONS:
${attemptsDigest}

MANDATORY REPORT RULES:
1. Synthesize ALL evaluated questions into a truly useful, deeply individualized coaching report — NEVER generic advice.
2. Reference the student's ACTUAL phrases, recurring grammar mistakes, exact pronunciation difficulties, and vocabulary gaps from the attempts above.
3. "priority_focus": pick the single weakest area from ["pronunciation", "grammar", "vocabulary", "relevance"].
4. "grammar_issues": list concrete grammar/tense/structure errors found across Q1..Qn (with question_ref like "Q1", exact "incorrect" quote, "correct" improved English phrase, and concise "rule_es" in Spanish).
5. "pronunciation_focus": list 2-6 specific English words the student needs to practice from these attempts, each with a concrete Spanish phonetic/stress/intonation tip ("phonetic_tip_es").
6. "vocabulary_upgrades": list 2-4 concrete vocabulary upgrades (basic or missing words vs stronger natural expressions for ${courseLevel} and "${courseName}"), each with an English example sentence and brief Spanish tip.
7. "coherence_tips_es": 1-2 specific notes on how well they answered the exact prompts and structured their answers.
8. "action_plan_es": 3 concrete, actionable steps the student can apply immediately on their next attempt.

Respond ONLY with strictly valid JSON (no markdown):
{
  "executive_summary_es": "",
  "strengths_es": ["", ""],
  "priority_focus": "grammar",
  "grammar_issues": [{"question_ref": "Q1", "incorrect": "", "correct": "", "rule_es": ""}],
  "pronunciation_focus": [{"word": "", "phonetic_tip_es": ""}],
  "vocabulary_upgrades": [{"basic_or_missing": "", "upgrade_en": "", "example_en": "", "tip_es": ""}],
  "coherence_tips_es": [""],
  "action_plan_es": ["", "", ""]
}`;

    const aiOut =
      (await generateJsonWithGemini([{ text: systemPrompt }], {
        temperature: 0.3,
        maxOutputTokens: 1600,
        timeoutMs: 16000
      })) ||
      (await generateJsonWithGroq(
        "You are an expert English coach returning strictly valid JSON.",
        systemPrompt,
        { temperature: 0.3, maxTokens: 1500 }
      ));

    if (!aiOut?.parsed) {
      return res.status(503).json({ error: "No se pudo generar el resumen completo con IA en este momento." });
    }

    const p = aiOut.parsed;
    return res.json({
      executive_summary_es: String(p.executive_summary_es || "").trim(),
      strengths_es: Array.isArray(p.strengths_es) ? p.strengths_es.map((s) => String(s || "").trim()).filter(Boolean) : [],
      priority_focus: ["pronunciation", "grammar", "vocabulary", "relevance"].includes(p.priority_focus)
        ? p.priority_focus
        : "grammar",
      grammar_issues: Array.isArray(p.grammar_issues)
        ? p.grammar_issues
            .filter((g) => g && (g.incorrect || g.correct || g.rule_es))
            .map((g) => ({
              question_ref: String(g.question_ref || "").trim(),
              incorrect: String(g.incorrect || "").trim(),
              correct: String(g.correct || "").trim(),
              rule_es: String(g.rule_es || "").trim()
            }))
        : [],
      pronunciation_focus: Array.isArray(p.pronunciation_focus)
        ? p.pronunciation_focus
            .filter((item) => item && item.word)
            .map((item) => ({
              word: String(item.word || "").trim(),
              phonetic_tip_es: String(item.phonetic_tip_es || "").trim()
            }))
        : [],
      vocabulary_upgrades: Array.isArray(p.vocabulary_upgrades)
        ? p.vocabulary_upgrades
            .filter((v) => v && (v.upgrade_en || v.basic_or_missing))
            .map((v) => ({
              basic_or_missing: String(v.basic_or_missing || "").trim(),
              upgrade_en: String(v.upgrade_en || "").trim(),
              example_en: String(v.example_en || "").trim(),
              tip_es: String(v.tip_es || "").trim()
            }))
        : [],
      coherence_tips_es: Array.isArray(p.coherence_tips_es)
        ? p.coherence_tips_es.map((c) => String(c || "").trim()).filter(Boolean)
        : [],
      action_plan_es: Array.isArray(p.action_plan_es)
        ? p.action_plan_es.map((a) => String(a || "").trim()).filter(Boolean)
        : []
    });
  } catch (error) {
    console.error("summarizeScenario error:", error.message);
    return res.status(500).json({ error: "No se pudo generar el reporte final del escenario." });
  }
};

export default {
  createActivity,
  getActivities,
  updateActivity,
  checkPackAccess,
  cloneActivity,
  createTask,
  getTasks,
  updateTask,
  deleteTask,
  evaluateAttempt,
  evaluateOpenAnswer,
  evaluateScenario,
  summarizeScenario,
  completeActivity,
  getCompanionContext,
  generateTasks,
  chatConversation,
  getChatHistory,
  getLeaderboard,
  generateFromPdfUrl
};
