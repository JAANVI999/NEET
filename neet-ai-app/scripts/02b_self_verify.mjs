// #genai - Self-verify extracted questions page-by-page against source images.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error("GEMINI_API_KEY is required");
}

const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: "gemini-2.5-flash" });
const root = process.cwd();
const questionsByPagePath = path.join(root, "data/questions-by-page.json");
const pagesDir = path.join(root, "data/pages");
const outputPath = path.join(root, "data/questions-verified.json");

/** @type {any[]} */
const pageBlocks = JSON.parse(await readFile(questionsByPagePath, "utf8"));
/** @type {any[]} */
const verified = [];
const optionLabels = ["A", "B", "C", "D"];
let globalNumber = 0;

async function sleep(ms) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function verifyPageWithRetry(imageBase64, questions, maxAttempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await model.generateContent({
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: "image/png",
                  data: imageBase64,
                },
              },
              {
                text: `
Validate all extracted questions against this page image.
Question JSON array:
${JSON.stringify(questions)}

Return JSON with corrected questions:
{
  "verified_questions": [
    {
      "question_number": 1,
      "subject": "Physics|Chemistry|Botany|Zoology",
      "chapter": "...",
      "question_text": "...",
      "options": [{"label":"A","text":"..."},{"label":"B","text":"..."},{"label":"C","text":"..."},{"label":"D","text":"..."}],
      "has_visual": true|false,
      "visual_type": "diagram|table|graph|structure|image|null",
      "confidence": 0.91,
      "needs_review": true|false,
      "notes": "..."
    }
  ]
}

Additional rules:
- Wrap all mathematical expressions in $...$ or $$...$$.
- Never emit bare \\frac, \\sqrt, \\left, \\right, _, or ^ outside math delimiters.
`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              verified_questions: { type: "ARRAY", items: { type: "OBJECT" } },
            },
            required: ["verified_questions"],
          },
        },
      });
      return JSON.parse(response.response.text().trim());
    } catch (error) {
      lastError = error;
      await sleep(1200 * attempt);
    }
  }
  throw lastError;
}

for (const block of pageBlocks) {
  if (!block.questions?.length) continue;
  const pagePath = path.join(pagesDir, block.page);
  const image = await readFile(pagePath);
  const originalBySourceNo = new Map(
    block.questions.map((question, index) => [Number(question.question_number ?? index + 1), question])
  );
  let parsed;
  try {
    parsed = await verifyPageWithRetry(image.toString("base64"), block.questions);
    const verifiedQuestions = Array.isArray(parsed.verified_questions) ? parsed.verified_questions : [];
    const hardCap = Math.max(block.questions.length * 2, 8);
    if (verifiedQuestions.length === 0 || verifiedQuestions.length > hardCap) {
      parsed = {
        verified_questions: block.questions.map((question) => ({
          ...question,
          needs_review: true,
          notes: "Fallback used because verification response size was invalid.",
        })),
      };
    }
  } catch {
    parsed = {
      verified_questions: block.questions.map((question) => ({
        ...question,
        needs_review: true,
        notes: "Auto-fallback used because verification API call failed.",
      })),
    };
  }
  for (const [index, question] of (parsed.verified_questions ?? []).entries()) {
    const sourceQuestionNumber = Number(question.question_number ?? index + 1);
    const original = originalBySourceNo.get(sourceQuestionNumber) ?? block.questions[index] ?? {};
    const rawOptions = Array.isArray(question.options) && question.options.length > 0
      ? question.options
      : Array.isArray(original.options)
        ? original.options
        : [];

    globalNumber += 1;
    verified.push({
      ...question,
      question_number: globalNumber,
      source_question_number: sourceQuestionNumber,
      subject: String(question.subject || original.subject || "Physics"),
      chapter: String(question.chapter || original.chapter || "Unmapped chapter"),
      question_text: String(question.question_text || original.question_text || "").trim(),
      page_file: block.page,
      options: rawOptions.slice(0, 4).map((option, index) => ({
        label: optionLabels[index] ?? "A",
        text: String(option.text ?? "").trim(),
      })),
      has_visual: typeof question.has_visual === "boolean" ? question.has_visual : Boolean(original.has_visual),
      visual_type: question.visual_type ? String(question.visual_type) : original.visual_type ?? null,
      confidence: Number(question.confidence ?? 0.5),
      needs_review: Boolean(question.needs_review),
      verification_notes: String(question.notes ?? ""),
    });
  }
  // eslint-disable-next-line no-console
  console.log(`Verified page ${block.page} (${parsed.verified_questions?.length ?? 0} questions)`);
}

await writeFile(outputPath, JSON.stringify(verified, null, 2), "utf8");
// eslint-disable-next-line no-console
console.log(`Saved ${verified.length} verified questions to ${outputPath}`);
