// #genai - Extract structured question data from rendered pages via Gemini 2.5 Pro.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error("GEMINI_API_KEY is required");
}

const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: "gemini-2.5-pro" });
const pagesDir = path.join(process.cwd(), "data/pages");
const outputPath = path.join(process.cwd(), "data/questions.json");
const perPagePath = path.join(process.cwd(), "data/questions-by-page.json");
const questionPageStart = Number(process.env.QUESTION_PAGE_START || 2);
const questionPageEnd = Number(process.env.QUESTION_PAGE_END || 79);
const maxQuestions = Number(process.env.MAX_QUESTIONS || 180);

const files = (await readdir(pagesDir))
  .filter((name) => name.endsWith(".png"))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const questionFiles = files.filter((name) => {
  const pageNum = Number(name.match(/(\d+)/)?.[1] ?? 0);
  return pageNum >= questionPageStart && pageNum <= questionPageEnd;
});

/** @type {any[]} */
const perPage = [];
/** @type {any[]} */
const allQuestions = [];
let globalQuestionCounter = 0;
const optionLabels = ["A", "B", "C", "D"];

for (const file of questionFiles) {
  const fullPath = path.join(pagesDir, file);
  const bytes = await readFile(fullPath);
  const response = await model.generateContent({
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: "image/png",
              data: bytes.toString("base64"),
            },
          },
          {
            text: `
You are extracting NEET UG 2025 (Code-45) questions from one exam page.
Return ONLY valid JSON.

Rules:
- Include only MCQ question blocks visible in this page image.
- Preserve option ordering exactly as shown.
- Subject must be one of: Physics, Chemistry, Botany, Zoology.
- Use concise chapter names.
- Use LaTeX only where needed in question_text/options and ALWAYS wrap math in $...$ or $$...$$.
- Never emit bare \\frac, \\sqrt, \\left, \\right, _, or ^ outside math delimiters.
- Set has_visual=true only when the question has an actual non-text visual (diagram, table/list match block, graph, chemical structure, or labelled image).
- Set visual_type as one of: diagram, table, graph, structure, image, or null.
- confidence is your extraction confidence between 0 and 1.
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
          page: { type: "STRING" },
          questions: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                question_number: { type: "NUMBER" },
                subject: { type: "STRING" },
                chapter: { type: "STRING" },
                question_text: { type: "STRING" },
                options: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      label: { type: "STRING" },
                      text: { type: "STRING" },
                    },
                    required: ["label", "text"],
                  },
                },
                has_visual: { type: "BOOLEAN" },
                visual_type: { type: "STRING", nullable: true },
                confidence: { type: "NUMBER" },
              },
              required: [
                "question_number",
                "subject",
                "chapter",
                "question_text",
                "options",
                "has_visual",
                "visual_type",
                "confidence",
              ],
            },
          },
        },
        required: ["page", "questions"],
      },
    }
  });

  const text = response.response.text().trim();
  try {
    const parsed = JSON.parse(text);
    parsed.page = file;
    perPage.push(parsed);
    for (const question of parsed.questions ?? []) {
      if (globalQuestionCounter >= maxQuestions) {
        break;
      }
      globalQuestionCounter += 1;
      const normalizedOptions = (question.options ?? [])
        .slice(0, 4)
        .map((option, index) => ({
          label: optionLabels[index] ?? "A",
          text: String(option.text ?? "").trim(),
        }));

      allQuestions.push({
        ...question,
        question_number: globalQuestionCounter,
        source_question_number: Number(question.question_number),
        options: normalizedOptions,
        page_file: file,
        has_visual: Boolean(question.has_visual),
        visual_type: question.visual_type ? String(question.visual_type) : null,
        confidence: Number(question.confidence ?? 0.5),
      });
    }
    if (globalQuestionCounter >= maxQuestions) {
      break;
    }
    // eslint-disable-next-line no-console
    console.log(`Extracted ${parsed.questions?.length ?? 0} questions from ${file}`);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Failed to parse JSON for ${file}`, error);
  }
}

await writeFile(perPagePath, JSON.stringify(perPage, null, 2), "utf8");
await writeFile(outputPath, JSON.stringify(allQuestions, null, 2), "utf8");
// eslint-disable-next-line no-console
console.log(`Saved extraction to ${outputPath} and ${perPagePath}`);
