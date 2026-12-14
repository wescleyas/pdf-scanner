// Browser-only, lazily loaded. Recognition runs on the device; only the language model is downloaded.
import { renderPDFPages } from "./pdf-tools";

export async function recognizePDF(file: Blob, onProgress?: (done: number, total: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("por");
  const parts: string[] = [];
  try {
    await renderPDFPages(file, 2, async (canvas, index, total) => {
      const { data } = await worker.recognize(canvas);
      parts.push(data.text.trim());
      onProgress?.(index + 1, total);
    });
  } finally { await worker.terminate(); }
  return parts.map((text, i) => (parts.length > 1 ? `— Página ${i + 1} —\n${text}` : text)).join("\n\n").trim();
}
