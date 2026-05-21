// #genai - Generate explanation, subtopic, difficulty, and canonical chapter tags.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error("GEMINI_API_KEY is required");
}

const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: "gemini-2.5-flash" });
const root = process.cwd();
const answerKeyPath = path.join(root, "data/answer-key.json");
const canonicalPath = path.join(root, "data/canonical-chapters.json");
const outputPath = path.join(root, "data/questions-final.json");
const partialOutputPath = path.join(root, "data/questions-final.partial.json");

const sourceCandidates = [
  path.join(root, "data/questions-with-diagrams.json"),
  path.join(root, "data/questions-verified.json"),
];

let sourcePath = sourceCandidates[1];
for (const candidate of sourceCandidates) {
  try {
    await access(candidate);
    sourcePath = candidate;
    break;
  } catch {
    // Continue probing.
  }
}

const questions = JSON.parse(await readFile(sourcePath, "utf8"));
const answerPayload = JSON.parse(await readFile(answerKeyPath, "utf8"));
const canonical = JSON.parse(await readFile(canonicalPath, "utf8"));
const answerMap = answerPayload.answers ?? {};
const validOptions = new Set(["A", "B", "C", "D"]);
const validDifficulty = new Set(["easy", "medium", "hard"]);

const subjectFromId = {
  1: "Physics",
  2: "Chemistry",
  3: "Botany",
  4: "Zoology",
};

/** @type {any[]} */
let finalRows = [];
const enableResume = process.env.ENABLE_RESUME === "true";
if (enableResume) {
  try {
    const partial = JSON.parse(await readFile(partialOutputPath, "utf8"));
    if (Array.isArray(partial)) {
      finalRows = partial;
    }
  } catch {
    finalRows = [];
  }
}

const allowedQuestionNumbers = new Set(questions.map((q) => q.question_number));
const dedupedRows = new Map();
for (const row of finalRows) {
  if (allowedQuestionNumbers.has(row.question_number)) {
    dedupedRows.set(row.question_number, row);
  }
}
finalRows = [...dedupedRows.values()].sort((a, b) => a.question_number - b.question_number);
const completedByQuestion = new Map(finalRows.map((row) => [row.question_number, row]));

function parseModelJson(rawText) {
  try {
    return JSON.parse(rawText);
  } catch {
    const objectMatch = rawText.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      return JSON.parse(objectMatch[0]);
    }
    throw new Error("Model response was not valid JSON.");
  }
}

async function sleep(ms) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function generateExplanationWithRetry(payload, allowedChapters, maxAttempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await model.generateContent(payload);
      return parseModelJson(response.response.text().trim());
    } catch (error) {
      lastError = error;
      await sleep(attempt * 1000);
    }
  }
  throw lastError;
}

for (const q of questions) {
  if (completedByQuestion.has(q.question_number)) {
    // eslint-disable-next-line no-console
    console.log(`Skipped Q${q.question_number}; already generated.`);
    continue;
  }

  const subject = q.subject || subjectFromId[q.subject_id] || "Physics";
  const allowedChapters = canonical[subject] ?? [];
  const answerFromKey = String(answerMap[String(q.question_number)] || "").toUpperCase();
  const computedCorrect = validOptions.has(answerFromKey) ? answerFromKey : "A";

  const requestPayload = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `
Return strict JSON:
{
  "canonical_chapter": "...",
  "subtopic": "...",
  "difficulty": "easy|medium|hard",
  "explanation": "2-4 sentence concise reasoning for why the correct option is correct."
}

Rules:
- canonical_chapter must be exactly one from this list:
${JSON.stringify(allowedChapters)}
- Use the provided correct option.
- No markdown.
`,
          },
          {
            text: JSON.stringify({
              subject,
              question_number: q.question_number,
              question_text: q.question_text,
              options: q.options,
              correct_option: computedCorrect,
            }),
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
    },
  };

  let parsed;
  try {
    parsed = await generateExplanationWithRetry(requestPayload, allowedChapters);
  } catch {
    parsed = {
      canonical_chapter: q.chapter || allowedChapters[0] || "Unmapped chapter",
      subtopic: q.chapter || "Unmapped subtopic",
      difficulty: "medium",
      explanation: "Explanation unavailable. Please review this question manually.",
    };
  }
  const chapter = allowedChapters.includes(parsed.canonical_chapter)
    ? parsed.canonical_chapter
    : allowedChapters.includes(q.chapter)
      ? q.chapter
      : allowedChapters[0] ?? q.chapter ?? "Unmapped chapter";

  const difficulty = validDifficulty.has(String(parsed.difficulty || "").toLowerCase())
    ? String(parsed.difficulty).toLowerCase()
    : "medium";

  const enriched = {
    ...q,
    subject,
    correct_option: computedCorrect,
    canonical_chapter: chapter,
    subtopic: String(parsed.subtopic || "").trim() || chapter,
    difficulty,
    explanation:
      String(parsed.explanation || "").trim() ||
      "Explanation unavailable. Please review this question manually.",
  };
  finalRows.push(enriched);
  completedByQuestion.set(q.question_number, enriched);
  await writeFile(partialOutputPath, JSON.stringify(finalRows, null, 2), "utf8");
  // eslint-disable-next-line no-console
  console.log(`Generated explanation for Q${q.question_number}`);
}

await writeFile(outputPath, JSON.stringify(finalRows, null, 2), "utf8");
// eslint-disable-next-line no-console
console.log(`Saved enriched questions to ${outputPath}`);
