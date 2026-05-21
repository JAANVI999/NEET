// #genai - Crop visual question blocks using PDF text markers.
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const questionsPath = path.join(root, "data/questions-verified.json");
const pagesDir = path.join(root, "data/pages");
const pdfPath = path.join(root, "data/pdf/NEET_2025_paper.pdf");
const outDir = path.join(root, "data/diagrams");
const padding = 12;
const targetWidth = 2200;

await mkdir(outDir, { recursive: true });

const extracted = JSON.parse(await readFile(questionsPath, "utf8"));
const enriched = [];
const pdfBytes = await readFile(pdfPath);
const pdf = await getDocument({
  data: new Uint8Array(pdfBytes.buffer, pdfBytes.byteOffset, pdfBytes.byteLength),
}).promise;

/**
 * Build a map of source question number -> y-coordinate for a single page.
 * @param {number} pageNum
 */
async function readQuestionStartMap(pageNum) {
  const page = await pdf.getPage(pageNum);
  const rawViewport = page.getViewport({ scale: 1.0 });
  const scale = targetWidth / rawViewport.width;
  const viewport = page.getViewport({ scale });
  const textContent = await page.getTextContent();
  const startByQuestion = new Map();

  for (const item of textContent.items) {
    if (!("str" in item)) continue;
    const text = String(item.str || "").trim();
    const marker = text.match(/^(\d{1,3})[\.)]?$/);
    if (!marker) continue;
    const sourceQuestion = Number(marker[1]);
    if (sourceQuestion < 1 || sourceQuestion > 200) continue;
    const [, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    const yTop = Math.max(0, Math.round(y - 18));
    if (!startByQuestion.has(sourceQuestion) || yTop < (startByQuestion.get(sourceQuestion) ?? yTop)) {
      startByQuestion.set(sourceQuestion, yTop);
    }
  }

  return startByQuestion;
}

const pageQuestionMap = new Map();

for (const q of extracted) {
  const pageFile = q.page_file;
  if (!pageFile || !q.has_visual) {
    enriched.push({ ...q, diagram_local_path: null });
    continue;
  }

  const pageNum = Number(String(pageFile).match(/(\d+)/)?.[1] ?? 0);
  if (!pageNum) {
    enriched.push({ ...q, diagram_local_path: null });
    continue;
  }

  if (!pageQuestionMap.has(pageNum)) {
    pageQuestionMap.set(pageNum, await readQuestionStartMap(pageNum));
  }

  const startMap = pageQuestionMap.get(pageNum);
  const sourceQ = Number(q.source_question_number ?? q.question_number);
  const startY = startMap?.get(sourceQ);
  if (typeof startY !== "number") {
    enriched.push({ ...q, diagram_local_path: null });
    continue;
  }

  const nextStarts = [...(startMap?.entries() ?? [])]
    .filter(([qNo]) => qNo > sourceQ)
    .map(([, y]) => y)
    .sort((a, b) => a - b);

  const pagePath = path.join(pagesDir, pageFile);
  const image = sharp(pagePath);
  const metadata = await image.metadata();
  const maxWidth = metadata.width ?? 0;
  const maxHeight = metadata.height ?? 0;
  const left = Math.max(0, padding);
  const top = Math.max(0, Math.round(startY - padding));
  const right = Math.min(maxWidth, Math.round(maxWidth - padding));
  const bottom = Math.min(maxHeight, Math.round((nextStarts[0] ?? maxHeight) + padding));
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  const outName = `q${q.question_number}.png`;
  const outPath = path.join(outDir, outName);

  await image.extract({ left, top, width, height }).toFile(outPath);

  enriched.push({ ...q, diagram_local_path: `data/diagrams/${outName}` });
}

await writeFile(path.join(root, "data/questions-with-diagrams.json"), JSON.stringify(enriched, null, 2));
// eslint-disable-next-line no-console
console.log("Cropped diagram assets into data/diagrams");
