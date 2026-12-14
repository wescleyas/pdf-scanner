import type { PDFDocumentProxy } from "pdfjs-dist";
import { canvasBlob } from "./files";
export type Dot = { x: number; y: number };
export type Mark =
  | { kind: "highlight" | "redact"; x: number; y: number; width: number; height: number }
  | { kind: "ink"; points: Dot[] }
  | { kind: "note"; x: number; y: number; text: string };
export function normalizedRect(a: Dot, b: Dot) {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const x = Math.min(clamp(a.x), clamp(b.x)),
    y = Math.min(clamp(a.y), clamp(b.y));
  return {
    x,
    y,
    width: Math.abs(clamp(a.x) - clamp(b.x)),
    height: Math.abs(clamp(a.y) - clamp(b.y)),
  };
}
export async function openLocalPDF(file: Blob) {
  const [engine, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  engine.GlobalWorkerOptions.workerSrc = worker.default;
  return engine.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}
export async function pageCanvas(pdf: PDFDocumentProxy, index: number, desiredScale = 2) {
  const page = await pdf.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(desiredScale, Math.sqrt(16_000_000 / (base.width * base.height)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  try {
    await page.render({ canvas, viewport, background: "white", annotationMode: 0 }).promise;
    return { canvas, size: { width: base.width, height: base.height } };
  } catch (error) {
    canvas.width = 0;
    canvas.height = 0;
    throw error;
  }
}
export function paintMarks(
  canvas: HTMLCanvasElement,
  marks: Mark[],
  colours: { ink: string; highlight: string; redact: string },
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível editar a página.");
  const w = canvas.width,
    h = canvas.height;
  for (const mark of marks) {
    ctx.save();
    if (mark.kind === "redact" || mark.kind === "highlight") {
      ctx.fillStyle = mark.kind === "redact" ? colours.redact : colours.highlight;
      ctx.globalAlpha = mark.kind === "highlight" ? 0.35 : 1;
      ctx.fillRect(
        Math.floor(mark.x * w),
        Math.floor(mark.y * h),
        Math.ceil(mark.width * w) + (mark.kind === "redact" ? 2 : 0),
        Math.ceil(mark.height * h) + (mark.kind === "redact" ? 2 : 0),
      );
    } else if (mark.kind === "ink") {
      ctx.strokeStyle = colours.ink;
      ctx.lineWidth = Math.max(2, w / 250);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      mark.points.forEach((point, i) =>
        i === 0 ? ctx.moveTo(point.x * w, point.y * h) : ctx.lineTo(point.x * w, point.y * h),
      );
      ctx.stroke();
    } else if (mark.kind === "note") {
      ctx.fillStyle = colours.ink;
      ctx.font = `${Math.max(12, w / 45)}px sans-serif`;
      const maxWidth = Math.max(20, (1 - mark.x) * w);
      const words = mark.text.split(/\s+/);
      let line = "",
        y = mark.y * h;
      for (const word of words) {
        const next = `${line} ${word}`.trim();
        if (ctx.measureText(next).width > maxWidth && line) {
          ctx.fillText(line, mark.x * w, y, maxWidth);
          y += w / 35;
          line = word;
        } else line = next;
      }
      ctx.fillText(line, mark.x * w, y, maxWidth);
    }
    ctx.restore();
  }
}
/** Rebuilds from visible pixels only. No original text, attachments, layers or metadata survive. */
export async function flattenPDF(
  file: Blob,
  marks: Record<number, Mark[]>,
  colours: { ink: string; highlight: string; redact: string },
  progress: (done: number, total: number) => void,
) {
  const { PDFDocument } = await import("pdf-lib");
  const output = await PDFDocument.create();
  const source = await openLocalPDF(file);
  try {
    for (let index = 0; index < source.numPages; index++) {
      const { canvas, size } = await pageCanvas(source, index);
      try {
        paintMarks(canvas, marks[index] || [], colours);
        const image = await output.embedPng(await (await canvasBlob(canvas)).arrayBuffer());
        const page = output.addPage([size.width, size.height]);
        page.drawImage(image, { x: 0, y: 0, ...size });
        progress(index + 1, source.numPages);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    return {
      blob: new Blob([new Uint8Array(await output.save())], { type: "application/pdf" }),
      pages: output.getPageCount(),
    };
  } finally {
    await source.loadingTask.destroy();
  }
}
