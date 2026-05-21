// #genai - Render source PDF into page PNG files using pdfjs + canvas.
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(process.cwd());
const inputPdf = path.join(root, "data/pdf/NEET_2025_paper.pdf");
const outputDir = path.join(root, "data/pages");
const targetWidth = 2200;

await mkdir(outputDir, { recursive: true });

// Clean old pages so downstream scripts only process latest render.
const existing = await readdir(outputDir);
for (const fileName of existing) {
  if (fileName.endsWith(".png")) {
    await rm(path.join(outputDir, fileName), { force: true });
  }
}

const pdfBytes = await readFile(inputPdf);
const loadingTask = getDocument({
  data: new Uint8Array(pdfBytes.buffer, pdfBytes.byteOffset, pdfBytes.byteLength),
});
const pdf = await loadingTask.promise;

for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
  const page = await pdf.getPage(pageNum);
  const viewport = page.getViewport({ scale: 1.0 });
  const scale = targetWidth / viewport.width;
  const scaledViewport = page.getViewport({ scale });
  const canvas = createCanvas(
    Math.ceil(scaledViewport.width),
    Math.ceil(scaledViewport.height)
  );

  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: context,
    viewport: scaledViewport,
  }).promise;

  const outPath = path.join(outputDir, `page-${String(pageNum).padStart(3, "0")}.png`);
  await writeFile(outPath, canvas.toBuffer("image/png"));
  if (pageNum % 5 === 0 || pageNum === pdf.numPages) {
    // eslint-disable-next-line no-console
    console.log(`Rendered ${pageNum}/${pdf.numPages} pages`);
  }
}

// eslint-disable-next-line no-console
console.log(`Rendered ${pdf.numPages} pages into data/pages`);
