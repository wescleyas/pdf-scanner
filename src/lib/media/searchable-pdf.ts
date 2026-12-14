import { openLocalPDF, pageCanvas } from "./pdf-edit";
import { canvasBlob } from "./files";
export type OCRWord = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } };
export function wordPlacement(
  word: OCRWord,
  canvasWidth: number,
  canvasHeight: number,
  pageWidth: number,
  pageHeight: number,
) {
  return {
    x: (word.bbox.x0 / canvasWidth) * pageWidth,
    y: pageHeight - (word.bbox.y1 / canvasHeight) * pageHeight,
    width: ((word.bbox.x1 - word.bbox.x0) / canvasWidth) * pageWidth,
    size: Math.max(1, ((word.bbox.y1 - word.bbox.y0) / canvasHeight) * pageHeight * 0.9),
  };
}
export async function searchablePDF(
  file: Blob,
  progress: (stage: string, done: number, total: number) => void,
) {
  const [
    { PDFDocument, TextRenderingMode, setTextRenderingMode, setCharacterSqueeze },
    { default: fontkit },
    { createWorker },
  ] = await Promise.all([import("pdf-lib"), import("@pdf-lib/fontkit"), import("tesseract.js")]);
  const fontResponse = await fetch("/fonts/NotoSans-Regular.ttf", { credentials: "omit" });
  if (!fontResponse.ok)
    throw new Error("Não foi possível carregar a fonte local. Tente novamente.");
  const output = await PDFDocument.create();
  output.registerFontkit(fontkit);
  const font = await output.embedFont(await fontResponse.arrayBuffer(), { subset: true });
  progress("Preparando reconhecimento", 0, 1);
  const worker = await createWorker("por", 1, {
    logger: (info) => {
      if (info.status.includes("loading"))
        progress("Preparando idioma", Math.round(info.progress * 100), 100);
    },
  });
  let source: Awaited<ReturnType<typeof openLocalPDF>> | undefined;
  const texts: string[] = [];
  try {
    source = await openLocalPDF(file);
    for (let index = 0; index < source.numPages; index++) {
      progress("Reconhecendo página", index, source.numPages);
      const { canvas, size } = await pageCanvas(source, index);
      try {
        const { data } = await worker.recognize(canvas, {}, { blocks: true });
        texts.push(data.text.trim());
        const image = await output.embedPng(await (await canvasBlob(canvas)).arrayBuffer());
        const page = output.addPage([size.width, size.height]);
        page.drawImage(image, { x: 0, y: 0, ...size });
        page.setFont(font);
        page.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible));
        const words =
          data.blocks?.flatMap((block) =>
            block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)),
          ) || [];
        for (const word of words) {
          if (!word.text.trim()) continue;
          const position = wordPlacement(
            word,
            canvas.width,
            canvas.height,
            size.width,
            size.height,
          );
          const naturalWidth = font.widthOfTextAtSize(word.text, position.size);
          if (!naturalWidth || !position.width) continue;
          page.pushOperators(setCharacterSqueeze((position.width / naturalWidth) * 100));
          page.drawText(word.text, { x: position.x, y: position.y, size: position.size });
        }
        page.pushOperators(setCharacterSqueeze(100), setTextRenderingMode(TextRenderingMode.Fill));
        progress("Página reconhecida", index + 1, source.numPages);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    if (!texts.some((text) => text.trim()))
      throw new Error(
        "Não foi encontrado texto. Tente um documento mais nítido e com letras maiores.",
      );
    return {
      blob: new Blob([new Uint8Array(await output.save())], { type: "application/pdf" }),
      pages: output.getPageCount(),
      text: texts.join("\n\n"),
    };
  } finally {
    await worker.terminate();
    await source?.loadingTask.destroy();
  }
}
