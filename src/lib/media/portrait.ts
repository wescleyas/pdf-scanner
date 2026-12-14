import { loadImage } from "@/lib/scanner/document";
import { adjustPixels, initialEdits } from "./image-editor";
import { canvasBlob } from "./files";

export type PortraitSettings = { rotation: number; zoom: number; x: number; y: number; brightness: number; contrast: number; background: "original" | "white" | "gray" };
export const portraitDefaults: PortraitSettings = { rotation: 0, zoom: 1, x: 0, y: 0, brightness: 0, contrast: 0, background: "original" };
export function portraitPlacement(width: number, height: number, settings: PortraitSettings, outputWidth = 900) {
  const outputHeight = outputWidth * 4 / 3;
  const rotated = settings.rotation % 180 !== 0;
  const w = rotated ? height : width, h = rotated ? width : height;
  const scale = Math.max(outputWidth / w, outputHeight / h) * Math.max(1, Math.min(4, settings.zoom));
  const limitX = (w * scale - outputWidth) / 2, limitY = (h * scale - outputHeight) / 2;
  return { width: outputWidth, height: outputHeight, scale,
    x: outputWidth / 2 + Math.max(-limitX, Math.min(limitX, settings.x * outputWidth)),
    y: outputHeight / 2 + Math.max(-limitY, Math.min(limitY, settings.y * outputHeight)) };
}
// Only replace similar, edge-connected background pixels; never a central subject mask.
export function neutralBackground(data: Uint8ClampedArray, width: number, height: number, value: number) {
  const seen = new Uint8Array(width * height), queue = new Int32Array(width * height);
  const samples = [0, width - 1, (height - 1) * width, width * height - 1].map((p) => [data[p * 4] ?? 0, data[p * 4 + 1] ?? 0, data[p * 4 + 2] ?? 0]);
  let start = 0, end = 0;
  function add(p: number) {
    if (p < 0 || p >= seen.length || seen[p]) return;
    seen[p] = 1;
    if (!samples.some((s) => Math.abs((data[p * 4] ?? 0) - (s[0] ?? 0)) + Math.abs((data[p * 4 + 1] ?? 0) - (s[1] ?? 0)) + Math.abs((data[p * 4 + 2] ?? 0) - (s[2] ?? 0)) < 65)) return;
    queue[end++] = p;
  }
  for (let x = 0; x < width; x++) { add(x); add((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { add(y * width); add(y * width + width - 1); }
  while (start < end) {
    const p = queue[start++];
    if (p === undefined) break;
    if (p % width) add(p - 1);
    if (p % width < width - 1) add(p + 1);
    add(p - width); add(p + width);
    data[p * 4] = value; data[p * 4 + 1] = value; data[p * 4 + 2] = value;
  }
}
let whiteSource = "";
let whitePromise: Promise<HTMLCanvasElement> | null = null;
function whitePortrait(source: string, image: HTMLImageElement) {
  if (whiteSource !== source || !whitePromise) {
    whiteSource = source;
    whitePromise = import("./portrait-background").then((module) => module.portraitOnWhite(image)).catch((cause) => {
      whitePromise = null;
      throw cause;
    });
  }
  return whitePromise;
}
export async function renderPortrait(source: string, settings: PortraitSettings, width = 900) {
  const image = await loadImage(source);
  const drawable = settings.background === "white" ? await whitePortrait(source, image) : image;
  const placement = portraitPlacement(image.width, image.height, settings, width);
  const canvas = document.createElement("canvas");
  canvas.width = placement.width; canvas.height = placement.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível ajustar a foto.");
  ctx.translate(placement.x, placement.y);
  ctx.rotate(settings.rotation * Math.PI / 180);
  ctx.scale(placement.scale, placement.scale);
  ctx.drawImage(drawable, -image.width / 2, -image.height / 2, image.width, image.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  if (settings.background === "gray") neutralBackground(pixels.data, canvas.width, canvas.height, 225);
  adjustPixels(pixels.data, { ...initialEdits, brightness: settings.brightness, contrast: settings.contrast });
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
export type PortraitPaper = "a4" | "10x15";
export function portraitBoard(paper: PortraitPaper, count: number) {
  const width = paper === "a4" ? 210 : 100, height = paper === "a4" ? 297 : 150;
  const margin = paper === "a4" ? 10 : 5, gap = 3;
  const cols = Math.floor((width - margin * 2 + gap) / 33), rows = Math.floor((height - margin * 2 + gap) / 43);
  const positions = Array.from({ length: Math.max(1, Math.min(Math.floor(count), cols * rows)) }, (_, i) => ({ x: (width - (cols * 33 - gap)) / 2 + (i % cols) * 33, y: margin + Math.floor(i / cols) * 43, width: 30, height: 40 }));
  return { width, height, capacity: cols * rows, positions };
}
export async function portraitPrintPDF(source: string, paper: PortraitPaper, count: number) {
  const { jsPDF } = await import("jspdf");
  const board = portraitBoard(paper, count);
  const pdf = new jsPDF({ unit: "mm", format: [board.width, board.height], compress: true });
  pdf.setDrawColor(170); pdf.setLineWidth(0.1);
  for (const rect of board.positions) {
    pdf.addImage(source, "PNG", rect.x, rect.y, rect.width, rect.height);
    pdf.rect(rect.x, rect.y, rect.width, rect.height);
  }
  return pdf.output("blob");
}
export async function portraitBlob(source: string, settings: PortraitSettings, format: "image/png" | "image/jpeg") {
  return canvasBlob(await renderPortrait(source, settings), format, 0.98);
}