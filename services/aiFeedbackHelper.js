import { GoogleGenerativeAI } from "@google/generative-ai";
import Groq, { toFile } from "groq-sdk";

export const GEMINI_FAST_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-latest"
];

export const GROQ_JSON_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b"
];

export const GROQ_WHISPER_MODELS = [
  "whisper-large-v3-turbo",
  "whisper-large-v3"
];

const getGenAI = () =>
  process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;

const getGroq = () =>
  process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY, timeout: 25000 }) : null;

export const extractJsonFromText = (rawText = "") => {
  const cleaned = String(rawText || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  if (!cleaned) return null;

  try {
    return JSON.parse(cleaned);
  } catch (_) {}

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    } catch (_) {}
  }

  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    try {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
    } catch (_) {}
  }

  return null;
};

export const normalizeActiveQuestionText = (activeQuestion) => {
  if (!activeQuestion) return "";
  if (typeof activeQuestion === "string") return activeQuestion.trim();
  if (typeof activeQuestion === "object") {
    if (typeof activeQuestion.q === "string") return activeQuestion.q.trim();
    if (typeof activeQuestion.prompt === "string") return activeQuestion.prompt.trim();
    if (typeof activeQuestion.question === "string") return activeQuestion.question.trim();
    if (Array.isArray(activeQuestion.questions) && activeQuestion.questions[0]?.q) {
      return `${activeQuestion.title || "Scenario"}: ${activeQuestion.questions[0].q}`.trim();
    }
    if (typeof activeQuestion.title === "string") return activeQuestion.title.trim();
  }
  return "";
};

export const summarizeCourseScenarios = (speakingActivities = [], limit = 10) => {
  if (!Array.isArray(speakingActivities) || speakingActivities.length === 0) return "";
  return speakingActivities
    .slice(0, limit)
    .map((item, idx) => {
      if (typeof item === "string") return `${idx + 1}. ${item}`;
      if (!item || typeof item !== "object") return "";
      const title = item.title || item.prompt || `Unit ${idx + 1}`;
      const topics = Array.isArray(item.topics) && item.topics.length > 0 ? ` [${item.topics.join(", ")}]` : "";
      const qs = Array.isArray(item.questions)
        ? item.questions
            .slice(0, 3)
            .map((q) => (typeof q === "string" ? q : q?.q || ""))
            .filter(Boolean)
            .join(" | ")
        : "";
      return `${idx + 1}. ${title}${topics}${qs ? ` -> Questions: ${qs}` : ""}`;
    })
    .filter(Boolean)
    .join("\n");
};

export const buildCourseContextPrompt = ({
  courseName,
  courseCategory,
  courseLevel,
  courseAudience,
  courseDescription,
  courseFiles,
  scenarioNum,
  scenarioTitle,
  scenarioTopics,
  questionIndex,
  question,
  questionHint,
  vocab,
  speakingActivities
} = {}) => {
  const audienceLabel =
    courseAudience === "docentes"
      ? "English Teachers (pedagogy, classroom delivery, methodology)"
      : courseAudience === "lectura"
      ? "Reading Comprehension & Critical Analysis learners"
      : "ESL Students practicing spoken English";

  const lines = [];
  if (courseName) lines.push(`Course Title: "${courseName}"`);
  if (courseCategory) lines.push(`Course Category: "${courseCategory}"`);
  if (courseLevel) lines.push(`CEFR / Target Level: "${courseLevel}"`);
  if (courseAudience) lines.push(`Audience Profile: ${audienceLabel}`);
  if (courseDescription) {
    lines.push(`Course Objectives & Content:\n${String(courseDescription).trim().slice(0, 1500)}`);
  }
  if (Array.isArray(courseFiles) && courseFiles.length > 0) {
    lines.push(
      `Course Study Materials: ${courseFiles
        .map((f) => (typeof f === "string" ? f : f?.name || f?.nombre || ""))
        .filter(Boolean)
        .slice(0, 12)
        .join(", ")}`
    );
  }
  if (scenarioTitle) {
    lines.push(
      `Current Scenario: ${scenarioNum ? `#${scenarioNum} ` : ""}"${scenarioTitle}"${
        Array.isArray(scenarioTopics) && scenarioTopics.length > 0
          ? ` (Topics: ${scenarioTopics.join(", ")})`
          : ""
      }`
    );
  }
  const cleanQ = normalizeActiveQuestionText(question);
  if (cleanQ) {
    lines.push(`Exact Question${questionIndex ? ` #${questionIndex}` : ""}: "${cleanQ}"`);
  }
  if (questionHint) {
    lines.push(`Suggested Structure / Useful Language: "${questionHint}"`);
  }
  if (Array.isArray(vocab) && vocab.length > 0) {
    lines.push(`Target Vocabulary for this question: ${JSON.stringify(vocab)}`);
  }
  const summary = summarizeCourseScenarios(speakingActivities, 8);
  if (summary) {
    lines.push(`Course Curriculum / Speaking Scenarios:\n${summary}`);
  }
  return lines.join("\n");
};

export const transcribeAudioWithGroq = async (audioBase64, mimeType = "audio/webm") => {
  const groq = getGroq();
  if (!groq || !audioBase64) return "";

  const cleanMime = String(mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
  const ext = cleanMime.includes("mp4")
    ? "mp4"
    : cleanMime.includes("ogg")
    ? "ogg"
    : cleanMime.includes("wav")
    ? "wav"
    : cleanMime.includes("mpeg") || cleanMime.includes("mp3")
    ? "mp3"
    : "webm";

  const buffer = Buffer.isBuffer(audioBase64)
    ? audioBase64
    : Buffer.from(String(audioBase64).replace(/^data:[^;]+;base64,/i, ""), "base64");

  if (!buffer || buffer.length < 256) return "";

  for (const modelName of GROQ_WHISPER_MODELS) {
    try {
      const file = await toFile(buffer, `student_speech.${ext}`, { type: cleanMime });
      const result = await groq.audio.transcriptions.create({
        file,
        model: modelName,
        response_format: "json",
        temperature: 0
      });
      const text = String(result?.text || "").trim();
      if (text) return text;
    } catch (err) {
      console.warn(`[AI_HELPER] Groq Whisper ${modelName} failed:`, err.message);
    }
  }
  return "";
};

export const generateJsonWithGemini = async (
  parts,
  { temperature = 0.25, maxOutputTokens = 1400, timeoutMs = 15000, models = GEMINI_FAST_MODELS } = {}
) => {
  const genAI = getGenAI();
  if (!genAI) return null;

  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature,
          maxOutputTokens
        }
      });

      const result = await Promise.race([
        model.generateContent(parts),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms on ${modelName}`)), timeoutMs)
        )
      ]);

      const raw = result?.response?.text?.()?.trim() || "";
      const parsed = extractJsonFromText(raw);
      if (parsed && typeof parsed === "object") {
        return { parsed, provider: "gemini", model: modelName };
      }
    } catch (err) {
      console.warn(`[AI_HELPER] Gemini ${modelName} failed:`, err.message);
    }
  }
  return null;
};

export const generateJsonWithGroq = async (
  systemPrompt,
  userMessage,
  { temperature = 0.3, maxTokens = 1200, models = GROQ_JSON_MODELS } = {}
) => {
  const groq = getGroq();
  if (!groq) return null;

  for (const modelName of models) {
    try {
      const completion = await groq.chat.completions.create({
        model: modelName,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage }
        ],
        response_format: { type: "json_object" },
        temperature,
        max_tokens: maxTokens
      });

      const raw = completion?.choices?.[0]?.message?.content?.trim() || "";
      const parsed = extractJsonFromText(raw);
      if (parsed && typeof parsed === "object") {
        return { parsed, provider: "groq", model: modelName };
      }
    } catch (err) {
      console.warn(`[AI_HELPER] Groq ${modelName} failed:`, err.message);
    }
  }
  return null;
};

export const generateStructuredJson = async ({
  prompt,
  systemPrompt = "",
  userPrompt = "",
  audioBase64 = null,
  mimeType = "audio/webm",
  existingTranscript = "",
  temperature = 0.25,
  maxOutputTokens = 1200,
  timeoutMs = 15000
}) => {
  const combinedPrompt = prompt || [systemPrompt, userPrompt].filter(Boolean).join("\n\n");
  const cleanMime = String(mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";

  const geminiParts = [];
  if (audioBase64) {
    geminiParts.push({
      inlineData: {
        data: Buffer.isBuffer(audioBase64)
          ? audioBase64.toString("base64")
          : String(audioBase64).replace(/^data:[^;]+;base64,/i, ""),
        mimeType: cleanMime
      }
    });
  }
  geminiParts.push({ text: combinedPrompt });

  const geminiOut = await generateJsonWithGemini(geminiParts, {
    temperature,
    maxOutputTokens,
    timeoutMs
  });
  if (geminiOut?.parsed) {
    return { ...geminiOut, transcript: String(existingTranscript || "").trim() };
  }

  let resolvedTranscript = String(existingTranscript || "").trim();
  if (audioBase64 && !resolvedTranscript) {
    resolvedTranscript = await transcribeAudioWithGroq(audioBase64, cleanMime);
  }

  const audioNote = audioBase64
    ? resolvedTranscript
      ? `\n\n[VERBATIM TRANSCRIPTION OF STUDENT AUDIO]: "${resolvedTranscript}"\nEvaluate strictly based on this actual transcription.`
      : `\n\n[AUDIO NOTICE]: No intelligible speech was captured (silence/empty audio). Score honestly very low and ask the student to re-record.`
    : "";

  const sysMsg =
    systemPrompt ||
    "You are an expert English tutor and evaluator. Always respond strictly with a single valid JSON object.";
  const usrMsg = (userPrompt || prompt || "") + audioNote;

  const groqOut = await generateJsonWithGroq(sysMsg, usrMsg, {
    temperature,
    maxTokens: maxOutputTokens
  });
  if (groqOut?.parsed) {
    return { ...groqOut, transcript: resolvedTranscript };
  }

  throw new Error("No AI provider available");
};

export const clampInt = (val, min = 0, max = 25, fallback = 0) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};
