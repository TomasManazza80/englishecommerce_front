export function normalizeCourseScenarios(rawActivities) {
  let list = rawActivities;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];

  const validScenarios = list.filter(
    (item) =>
      item &&
      typeof item === "object" &&
      (Array.isArray(item.questions) || item.title || item.prompt)
  );

  return validScenarios.map((sc, idx) => {
    const normalizedQuestions =
      Array.isArray(sc.questions) && sc.questions.length > 0
        ? sc.questions
            .map((qItem) => {
              if (typeof qItem === "string") {
                return {
                  q: qItem.trim(),
                  hint: "Use complete sentences and clear pronunciation.",
                  vocab: ["fluency", "vocabulary"]
                };
              }
              return {
                q: String(qItem?.q || qItem?.prompt || "").trim(),
                hint:
                  String(qItem?.hint || "").trim() ||
                  "Use complete sentences and clear pronunciation.",
                vocab: Array.isArray(qItem?.vocab)
                  ? qItem.vocab.filter(Boolean)
                  : typeof qItem?.vocab === "string"
                  ? qItem.vocab
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : ["vocabulary", "fluency"]
              };
            })
            .filter((qItem) => qItem.q.length > 0)
        : [];

    const fallbackPrompt = String(sc.prompt || "").trim();

    return {
      num: sc.num || String(idx + 1).padStart(2, "0"),
      emoji: sc.emoji || "🗣️",
      title: String(sc.title || `Scenario ${idx + 1}`).trim(),
      topics: Array.isArray(sc.topics)
        ? sc.topics.filter(Boolean)
        : typeof sc.topics === "string"
        ? sc.topics
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : ["speaking practice", "fluency"],
      questions:
        normalizedQuestions.length > 0
          ? normalizedQuestions
          : [
              {
                q:
                  fallbackPrompt ||
                  `Discuss the key ideas from "${sc.title || `Scenario ${idx + 1}`}" in English.`,
                hint: "Use: 'In my opinion...' / 'For example...'",
                vocab: ["context", "example", "fluency"]
              }
            ]
    };
  });
}

export function buildMaterialFallbackScenarios(course) {
  const courseName = String(course?.nombre || "this study module").trim();
  const category = String(course?.categoria || "").trim();
  const descriptionLines = String(course?.descripcion || "")
    .split("\n")
    .map((line) => line.replace(/^[-•✅\s]+/, "").trim())
    .filter(Boolean);
  const fileNames = Array.isArray(course?.archivos)
    ? course.archivos
        .map((f) =>
          String(f?.name || f?.nombre || "")
            .replace(/\.(pdf|pptx?|docx?|mp4|mp3)$/i, "")
            .trim()
        )
        .filter(Boolean)
    : [];

  const mainObjective = descriptionLines[0] || courseName;
  const secondaryTopic = descriptionLines[1] || category || courseName;
  const firstMaterial = fileNames[0] || courseName;

  return [
    {
      num: "01",
      emoji: "📘",
      title: `${courseName} — Key Concepts`,
      topics: [courseName, category || "core ideas", "comprehension"].filter(Boolean),
      questions: [
        {
          q: `Based on "${courseName}", how would you explain the main theme of this material in your own words?`,
          hint: `Use: 'The main idea of ${courseName} is...' / 'It focuses on...'`,
          vocab: [courseName.toLowerCase(), "main idea", "for example", "important"]
        },
        {
          q: `What key vocabulary or expressions from "${firstMaterial}" did you find most useful, and how would you use one in a sentence?`,
          hint: "Try giving a real sentence using a phrase or concept from the material.",
          vocab: ["expression", "meaning", "in context", "sentence"]
        },
        {
          q: `How does "${secondaryTopic}" connect to real-life situations you might experience?`,
          hint: "Structure: explain the concept → give a concrete personal or real-world example.",
          vocab: ["real life", "situation", "experience", "connection"]
        }
      ]
    },
    {
      num: "02",
      emoji: "💬",
      title: `${courseName} — Real-Life Conversation`,
      topics: ["dialogue", "communication", "fluency"],
      questions: [
        {
          q: `Imagine you are talking with a friend or colleague about "${courseName}". What question would you ask them to start the conversation?`,
          hint: "Use natural conversation starters: 'Have you ever thought about...?' / 'What do you think of...?'",
          vocab: ["conversation", "opinion", "agree", "perspective"]
        },
        {
          q: `Role-play a short situation related to "${courseName}". What would you say and how would you express your feelings or point of view politely?`,
          hint: "Use: 'I feel that...' / 'From my point of view...' / 'I really appreciate...'",
          vocab: ["point of view", "honestly", "express", "communication"]
        },
        {
          q: `What common misunderstanding or challenge can happen around "${mainObjective}", and how would you talk through it in English?`,
          hint: "Explain the situation clearly and suggest a constructive way to respond.",
          vocab: ["misunderstanding", "clarify", "resolve", "empathy"]
        }
      ]
    },
    {
      num: "03",
      emoji: "🎯",
      title: `${courseName} — Reflection & Practice`,
      topics: ["speaking fluency", "reflection", "storytelling"],
      questions: [
        {
          q: `Share a short story, movie example, or personal opinion connected to "${courseName}".`,
          hint: "Include: setting/context → what happened → why it matters.",
          vocab: ["story", "remember", "meaningful", "lesson"]
        },
        {
          q: `If someone asked you for advice related to "${courseName}", what three things would you recommend in English?`,
          hint: "Use: 'First, I would suggest...' / 'It also helps to...' / 'Finally...'",
          vocab: ["recommend", "advice", "should", "trust"]
        },
        {
          q: `Summarize the most important takeaway you learned from "${courseName}" in 3 clear sentences.`,
          hint: "Keep it clear, natural, and well-structured.",
          vocab: ["takeaway", "summary", "in conclusion", "practice"]
        }
      ]
    }
  ];
}

export function isTeacherPackAudience(audience = "") {
  const normalized = String(audience || "").trim().toLowerCase();
  return ["docentes", "docente", "teachers", "teacher"].includes(normalized);
}

export function resolveCourseScenarios(course) {
  // Si el curso tiene una audiencia definida que NO es para docentes, no debe exponer escenarios
  if (course?.audience && !isTeacherPackAudience(course.audience)) {
    return {
      scenarios: [],
      hasCustomQuestions: false
    };
  }

  const custom = normalizeCourseScenarios(course?.speakingActivities);
  if (custom.length > 0) {
    return {
      scenarios: custom,
      hasCustomQuestions: true
    };
  }

  return {
    scenarios: [],
    hasCustomQuestions: false
  };
}
