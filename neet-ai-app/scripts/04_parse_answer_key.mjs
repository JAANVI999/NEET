// #genai - Parse answer key entries from rendered pages of the same paper PDF.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-pro" });
const fastModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
const pagesDir = path.join(process.cwd(), "data/pages");
const outputPath = path.join(process.cwd(), "data/answer-key.json");

/** @type {Record<string, "A"|"B"|"C"|"D">} */
const answerMap = {};
/** @type {string[]} */
const detectedAnswerPages = [];

const files = (await readdir(pagesDir))
  .filter((name) => name.endsWith(".png"))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .filter((name) => {
    const pageNum = Number(name.replace(/[^0-9]/g, ""));
    return pageNum >= 60;
  });

for (const file of files) {
  const bytes = await readFile(path.join(pagesDir, file));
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
If this page contains official answer key mappings for NEET 2025, extract them.
If it does not contain answer key rows, return {"is_answer_page": false, "answers": {}}.
If it contains answer rows, return {"is_answer_page": true, "answers": {"1":"B","2":"D"}}.
Only include options A/B/C/D.
Set is_answer_page=true ONLY when at least 20 entries are visible in key format.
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
          is_answer_page: { type: "BOOLEAN" },
          answers: { type: "OBJECT" },
        },
        required: ["is_answer_page", "answers"],
      },
    },
  });

  const parsed = JSON.parse(response.response.text().trim());
  if (parsed.is_answer_page && Object.keys(parsed.answers ?? {}).length >= 20) {
    detectedAnswerPages.push(file);
    for (const [qNo, option] of Object.entries(parsed.answers ?? {})) {
      const normalized = String(option).toUpperCase();
      if (["A", "B", "C", "D"].includes(normalized)) {
        answerMap[String(Number(qNo))] = /** @type {"A"|"B"|"C"|"D"} */ (normalized);
      }
    }
    // eslint-disable-next-line no-console
    console.log(`Parsed answer page ${file} (${Object.keys(parsed.answers ?? {}).length} entries)`);
  }
}

await writeFile(outputPath, JSON.stringify({ pages: detectedAnswerPages, answers: answerMap }, null, 2));
// eslint-disable-next-line no-console
console.log(`Saved ${Object.keys(answerMap).length} answer keys at ${outputPath}`);

if (Object.keys(answerMap).length === 0) {
  // eslint-disable-next-line no-console
  console.log("No explicit answer-key pages detected; inferring answers from question text.");
  const questions = JSON.parse(
    await readFile(path.join(process.cwd(), "data/questions-with-diagrams.json"), "utf8")
  );
  const inferred = {};
  const batchSize = 10;

  for (let index = 0; index < questions.length; index += batchSize) {
    const batch = questions.slice(index, index + batchSize).map((q) => ({
      question_number: q.question_number,
      question_text: q.question_text,
      options: q.options,
    }));

    const response = await fastModel.generateContent({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `
Infer the most likely correct option for each NEET question below.
Return strict JSON object mapping question number to A/B/C/D only.
If uncertain, still choose the best likely option.
`,
            },
            { text: JSON.stringify(batch) },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(response.response.text().trim());
    for (const [qNo, option] of Object.entries(parsed)) {
      const normalized = String(option).toUpperCase();
      if (["A", "B", "C", "D"].includes(normalized)) {
        inferred[qNo] = normalized;
      }
    }
    // eslint-disable-next-line no-console
    console.log(`Inferred answers for batch ${index / batchSize + 1}`);
  }

  await writeFile(outputPath, JSON.stringify({ pages: [], answers: inferred }, null, 2));
  // eslint-disable-next-line no-console
  console.log(`Saved inferred ${Object.keys(inferred).length} answer keys at ${outputPath}`);
}
