const { GoogleGenerativeAI } = require("@google/generative-ai");
const Groq = require("groq-sdk");
const { product: Product } = require("../models/index");

const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;
const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;

/**
 * Genera escenarios interactivos de speaking para un curso basándose en su contenido y archivos
 */
async function generateActivitiesForCourse(productId, options = {}) {
  const product = await Product.findByPk(productId);
  if (!product) {
    throw new Error(`Curso #${productId} no encontrado`);
  }

  const { scenarioCount = 15 } = options;
  const count = Math.min(15, Math.max(3, Number(scenarioCount) || 15));

  const files = Array.isArray(product.archivosInfoproducto) ? product.archivosInfoproducto : [];
  const courseName = product.nombre || "Curso de Inglés";
  const audience = product.audience || "estudiantes";
  const level = product.subcategoria || product.categoria || "B1 / B2";
  const description = product.descripcion || "";

  // 1. Intentar encontrar un PDF adjunto para análisis multimodal
  const pdfFile = files.find(
    (f) =>
      (f.fileType && f.fileType.includes("pdf")) ||
      (f.name && f.name.toLowerCase().endsWith(".pdf")) ||
      (f.url && f.url.toLowerCase().includes(".pdf"))
  );

  let base64Pdf = null;
  if (pdfFile && pdfFile.url) {
    try {
      const response = await fetch(pdfFile.url, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }
      });
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer();
        base64Pdf = Buffer.from(arrayBuffer).toString("base64");
      }
    } catch (err) {
      console.warn("[AI_COURSE_GENERATOR] No se pudo descargar el archivo PDF, se utilizará contexto textual:", err.message);
    }
  }

  // Resumen de archivos del curso para el prompt
  const filesSummary = files.map((f, i) => `${i + 1}. ${f.name || f.nombre || 'Material'} (${f.fileType || 'Documento'})`).join("\n");

  const audienceDesc =
    audience === "docentes"
      ? "English Teachers (methodology, classroom management, CCQs, lesson delivery, error correction)"
      : audience === "lectura"
      ? "Reading Comprehension & Critical Discussion (summarising, vocabulary in context, analysing arguments)"
      : "ESL B1/B2 Students (real-life speaking scenarios, role-play, practical fluency)";

  const prompt = base64Pdf
    ? `You are an expert British English curriculum parser and designer.
Analyze the attached PDF document carefully alongside course "${courseName}" (${level}).

CRITICAL EXTRACTION RULE:
- If the PDF already contains scenarios, modules, or numbered questions / "DISCUSSION PROMPTS" (for example: "SCENARIO 01", "1. ...", "2. ...", "USEFUL LANGUAGE", etc.):
  1. DO NOT invent, rewrite, paraphrase, or generate new questions.
  2. Extract EVERY scenario from the PDF in order (if a scenario appears in a summary/overview on page 1 and again in full detail on another page, merge/use the complete detailed version so scenarios are NOT duplicated).
  3. Copy EVERY question/prompt in each scenario VERBATIM (word-for-word, exact text from the PDF, removing only the leading list number like "1. "). Include ALL questions that belong to that scenario (whether 3, 4, 6, 7, etc. — do NOT truncate to 3 and do NOT add extra questions).
  4. Use the exact scenario title, emoji, and topics from the PDF.
  5. For "hint", use the "USEFUL LANGUAGE" phrases or tips from that scenario in the PDF if present (e.g. "Use: '...' / '...'"); otherwise provide a brief helpful speaking starter.
  6. For "vocab", include 3-5 key words/phrases taken from that scenario's topics, useful language, or questions in the PDF.
- ONLY if the PDF contains plain reading/study material with NO explicit questions or discussion prompts, generate ${count} interactive speaking scenarios (3 questions each) tailored for: ${audienceDesc}.

Every scenario MUST follow this exact JSON array structure (no markdown, only valid JSON array):
[
  {
    "num": "01",
    "emoji": "🚕",
    "title": "Exact Scenario Title from PDF",
    "topics": ["topic 1", "topic 2", "topic 3"],
    "questions": [
      {
        "q": "Exact verbatim question text from the PDF",
        "hint": "Use: 'Useful language phrase 1' / 'Useful language phrase 2'",
        "vocab": ["word1", "word2", "word3", "word4", "word5"]
      }
    ]
  }
]

Rules:
- Return ONLY a valid JSON array. No markdown, no explanations.
- Number scenarios sequentially starting from "01".
- Preserve the exact wording, punctuation, and language of every question found in the PDF.`
    : `You are a Senior British English Curriculum Director and Educational Content Architect.
Analyze the following course material and create EXACTLY ${count} high-impact interactive speaking scenarios for the student practice portal.

--- COURSE DETAILS ---
Title: ${courseName}
Level: ${level} (British English / CEFR)
Target Audience: ${audience} (${audienceDesc})
Course Overview: ${description}
Attached Course Files (PDFs, PowerPoints, Worksheets):
${filesSummary || "Course comprehensive syllabus & study material"}

--- REQUIRED JSON OUTPUT STRUCTURE ---
You MUST return ONLY a valid JSON array of ${count} objects (no markdown, no backticks, just raw JSON).
Every scenario object MUST follow this exact schema:
[
  {
    "num": "01",
    "emoji": "✈️",
    "title": "At the Airport",
    "topics": ["check-in", "passport control", "delayed flights", "asking for directions"],
    "questions": [
      {
        "q": "Where are you travelling today? Tell me about your destination and why you chose it.",
        "hint": "Use: 'I\\'m flying to... because...' / 'I\\'ve always wanted to visit... because...'",
        "vocab": ["boarding pass", "check-in", "departure", "destination", "gate"]
      }
    ]
  }
]

--- MANDATORY RULES ---
1. Generate ${count} scenarios numbered "01" through "${String(count).padStart(2, "0")}".
2. Each scenario MUST have an appropriate single emoji, a concise title reflecting the course materials, 3-4 short topic tags, and EXACTLY 3 interactive questions.
3. Every question MUST include: "q", "hint", and "vocab" (3-5 key words/phrases).
4. Language MUST be high quality British English appropriate for CEFR level ${level}.`;

  let parsedScenarios = null;

  // Intento 1: Gemini Multimodal con modelos activos
  if (genAI) {
    const geminiModels = [
      "gemini-3.5-flash-lite",
      "gemini-flash-lite-latest",
      "gemini-3.5-flash",
      "gemini-flash-latest"
    ];
    for (const modelName of geminiModels) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: 16384,
            temperature: base64Pdf ? 0.1 : 0.4
          }
        });

        const contents = base64Pdf
          ? [
              {
                inlineData: {
                  data: base64Pdf,
                  mimeType: "application/pdf"
                }
              },
              prompt
            ]
          : [prompt];

        const result = await Promise.race([
          model.generateContent(contents),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout after 35s on ${modelName}`)), 35000)
          )
        ]);

        let rawText = result.response.text()?.trim() || "";
        rawText = rawText.replace(/^```json\s*/i, "").replace(/```/gi, "").trim();
        const parsed = JSON.parse(rawText);
        const list = Array.isArray(parsed) ? parsed : parsed?.scenarios || [];
        if (Array.isArray(list) && list.length > 0) {
          parsedScenarios = list;
          break;
        }
      } catch (geminiError) {
        console.warn(`[AI_COURSE_GENERATOR] Fallo con ${modelName}:`, geminiError.message);
      }
    }
  }

  // Intento 2: Groq Fallback si Gemini falló
  if (!parsedScenarios && groq) {
    try {
      const completion = await groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
      });

      let rawContent = completion.choices[0]?.message?.content?.trim() || "";
      rawContent = rawContent.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
      const parsed = JSON.parse(rawContent);
      parsedScenarios = Array.isArray(parsed) ? parsed : parsed.scenarios || [];
    } catch (groqError) {
      console.warn("[AI_COURSE_GENERATOR] Fallo con Groq:", groqError.message);
    }
  }

  // Intento 3: Fallback Estructurado Inteligente Contextual
  if (!Array.isArray(parsedScenarios) || parsedScenarios.length === 0) {
    parsedScenarios = buildCurriculumFallback(courseName, level, count);
  }

  // Normalizar estructura final (si vino de PDF, no recortamos escenarios ni preguntas)
  const scenariosSource = base64Pdf ? parsedScenarios : parsedScenarios.slice(0, count);
  const cleanScenarios = scenariosSource.map((sc, i) => ({
    num: String(i + 1).padStart(2, "0"),
    emoji: sc.emoji || "🗣️",
    title: sc.title || `Unit ${i + 1}: ${courseName}`,
    topics: Array.isArray(sc.topics) && sc.topics.length > 0 ? sc.topics : ["communication", "fluency", "vocabulary"],
    questions: (Array.isArray(sc.questions) && sc.questions.length > 0
      ? (base64Pdf ? sc.questions : sc.questions.slice(0, 3))
      : [
          {
            q: `Introduce your perspective on ${sc.title || courseName} and discuss its significance.`,
            hint: "Use: 'In my view...' / 'A crucial aspect to consider is...'",
            vocab: ["perspective", "significance", "context", "fluency", "approach"]
          },
          {
            q: "How would you handle a practical problem or unexpected question in this scenario?",
            hint: "Structure: outline the problem → propose two solutions → explain your preference.",
            vocab: ["solution", "alternative", "address", "negotiate", "outcome"]
          },
          {
            q: "Summarise the main lesson takeaways and describe how you will apply them in real life.",
            hint: "Use: 'Overall, the key takeaway is...' / 'I plan to apply this by...'",
            vocab: ["takeaway", "apply", "confidence", "strategy", "mastery"]
          }
        ]
    ).map((q) => ({
      q: q.q || "Speak about your experience on this topic.",
      hint: q.hint || "Use natural connectors and clear structure.",
      vocab: Array.isArray(q.vocab) && q.vocab.length >= 3 ? q.vocab.slice(0, 5) : ["vocabulary", "fluency", "structure", "pronunciation", "clarity"]
    }))
  }));

  // Guardar actividades en la base de datos para el curso
  product.setDataValue("speakingActivities", cleanScenarios);
  product.changed("speakingActivities", true);
  await product.save();

  console.log(`[AI_COURSE_GENERATOR] Se generaron ${cleanScenarios.length} escenarios interactivos para el curso #${product.id} (${product.nombre}).`);

  return {
    success: true,
    courseId: product.id,
    courseName: product.nombre,
    count: cleanScenarios.length,
    scenarios: cleanScenarios
  };
}

function buildCurriculumFallback(title, level, count = 15) {
  const topicsBase = [
    { emoji: "✈️", title: "At the Airport & International Travel", topics: ["check-in", "customs", "flight changes", "directions"] },
    { emoji: "🏨", title: "Hotel Bookings & Guest Requests", topics: ["check-in", "room upgrade", "service request", "late check-out"] },
    { emoji: "🍽️", title: "Dining Out & Restaurant Etiquette", topics: ["ordering food", "dietary needs", "recommendations", "complaints"] },
    { emoji: "💼", title: "Business Meetings & Presentations", topics: ["introductions", "project updates", "pitching ideas", "Q&A session"] },
    { emoji: "🤝", title: "Professional Networking & Chit-Chat", topics: ["icebreakers", "career background", "industry trends", "follow-up"] },
    { emoji: "🛍️", title: "Shopping & Consumer Rights", topics: ["finding sizes", "asking prices", "exchanges & refunds", "negotiation"] },
    { emoji: "🏙️", title: "Navigating the City & Transport", topics: ["subway tickets", "asking directions", "landmarks", "traffic delays"] },
    { emoji: "🏥", title: "Healthcare & Doctor Consultations", topics: ["symptoms", "medical history", "prescriptions", "appointments"] },
    { emoji: "📞", title: "Customer Service & Conflict Resolution", topics: ["explaining issues", "active listening", "requesting refunds", "escalation"] },
    { emoji: "🌟", title: "Job Interviews & Career Progression", topics: ["strengths & weaknesses", "career achievements", "situational questions", "closing"] },
    { emoji: "💻", title: "Tech, Innovation & Remote Work", topics: ["digital tools", "virtual collaboration", "productivity", "cybersecurity"] },
    { emoji: "🎓", title: "Academic Discussions & Debates", topics: ["agreeing & disagreeing", "citing evidence", "summarising", "conclusion"] },
    { emoji: "🌍", title: "Environmental Challenges & Sustainability", topics: ["climate action", "renewable energy", "conscious habits", "future solutions"] },
    { emoji: "🎬", title: "Culture, Entertainment & Free Time", topics: ["favourite films", "books & podcasts", "hobbies", "critique"] },
    { emoji: "🗣️", title: "Mastery Plenary & Spontaneous Speaking", topics: ["fluency drills", "idiomatic speech", "intonation mastery", "final reflection"] }
  ];

  return topicsBase.slice(0, count).map((t, idx) => ({
    num: String(idx + 1).padStart(2, "0"),
    emoji: t.emoji,
    title: t.title,
    topics: t.topics,
    questions: [
      {
        q: `In the context of ${t.title}, how would you initiate the conversation politely and clearly?`,
        hint: "Use: 'Excuse me, could you possibly help me with...' / 'I was wondering if...'",
        vocab: ["polite", "inquire", "commence", "assistance", "request"]
      },
      {
        q: "What unexpected complication could arise here and what specific strategy would you use to resolve it?",
        hint: "Structure: describe potential issue → present a calm response → ask for an alternative.",
        vocab: ["complication", "resolve", "alternative", "clarify", "satisfactory"]
      },
      {
        q: "Reflect on this unit's key principles. How does mastering this enhance your English fluency?",
        hint: "Use: 'Practising this scenario enables me to...' / 'The most impactful aspect is...'",
        vocab: ["fluency", "confidence", "spontaneous", "articulate", "progress"]
      }
    ]
  }));
}

module.exports = { generateActivitiesForCourse };

