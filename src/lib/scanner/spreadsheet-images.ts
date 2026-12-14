import { downloadImages, exportPDFImages } from "./pdf-images";

export type SpreadsheetImage = { blob: Blob; name: string };
export type SpreadsheetImageOutput = { images: SpreadsheetImage[] };

/** Loads the PDF.js engine ahead of the first export, so the choice of format does not wait for it. */
export function preloadSpreadsheetImages() {
  return Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
}

/** Browser-only: loose, lossless 600 dpi PNGs from the exact pages used by preview/PDF download. */
export async function createSpreadsheetImages(blob: Blob, name: string, progress: (done: number, total: number) => void): Promise<SpreadsheetImageOutput> {
  const [engine, worker] = await preloadSpreadsheetImages();
  engine.GlobalWorkerOptions.workerSrc = worker.default;
  const task = engine.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const images: SpreadsheetImage[] = [];
    for (let index = 0; index < pdf.numPages; index++) {
      const result = await exportPDFImages(pdf, [index], name, "600", 0, () => progress(index + 1, pdf.numPages));
      images.push({ blob: result.blob, name: pdf.numPages === 1 ? "pagina.png" : `pagina-${index + 1}.png` });
    }
    return { images };
  } finally { await task.destroy(); }
}

export function downloadSpreadsheetImageOutput(output: SpreadsheetImageOutput) {
  for (const image of output.images) downloadImages(image.blob, image.name);
  return output.images.length;
}

export async function downloadSpreadsheetImages(blob: Blob, name: string, progress: (done: number, total: number) => void) {
  return downloadSpreadsheetImageOutput(await createSpreadsheetImages(blob, name, progress));
}
