import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { toast } from "sonner";
import { isNativeApp, saveFileToDevice } from "@/lib/native-files";
import { pdfFilename } from "./pdf-tools";

export type PNGResolution = "original" | "300" | "600";
type Matrix = [number, number, number, number, number, number];
const identity = (): Matrix => [1, 0, 0, 1, 0, 0];
function multiply(a: Matrix, b: number[]): Matrix {
  const [a0, a1, a2, a3, a4, a5] = a;
  const [b0 = 1, b1 = 0, b2 = 0, b3 = 1, b4 = 0, b5 = 0] = b;
  return [a0 * b0 + a2 * b1, a1 * b0 + a3 * b1, a0 * b2 + a2 * b3, a1 * b2 + a3 * b3, a0 * b4 + a2 * b5 + a4, a1 * b4 + a3 * b5 + a5];
}

/** Image pixels per PDF point, including small placed images and skewed transforms. */
export function imagePixelScale(width: number, height: number, matrix: number[]) {
  const [a = 0, b = 0, c = 0, d = 0] = matrix;
  if (width <= 0 || height <= 0) return 0;
  const x = a / width, y = b / width, z = c / height, w = d / height;
  const sum = x * x + y * y + z * z + w * w;
  const det = x * w - y * z;
  const largest = Math.sqrt((sum + Math.sqrt(Math.max(0, sum * sum - 4 * det * det))) / 2);
  const smallest = largest > 0 ? Math.abs(det) / largest : 0;
  return smallest > 0 ? 1 / smallest : 0;
}

export function pngDimensions(width: number, height: number, scale: number) {
  // Avoid adding a spurious pixel for floating-point products such as 900 × (300 / 72).
  const dimensions = { width: Math.ceil(width * scale - 1e-8), height: Math.ceil(height * scale - 1e-8) };
  if (!Number.isFinite(scale) || scale <= 0 || dimensions.width < 1 || dimensions.height < 1) throw new Error("Resolução inválida.");
  // Refuse instead of silently reducing the requested or original image resolution.
  if (dimensions.width > 16384 || dimensions.height > 16384 || dimensions.width * dimensions.height > 64000000)
    throw new Error("A resolução desta página excede o limite de memória. Escolha 300 dpi ou uma resolução menor no PDF original.");
  return dimensions;
}

async function originalScale(page: PDFPageProxy) {
  const { OPS } = await import("pdfjs-dist");
  const list = await page.getOperatorList();
  let matrix = identity();
  const stack: Matrix[] = [];
  let scale = 300 / 72;
  async function inspect(image: unknown, transform = matrix) {
    if (typeof image === "string") {
      const store = image.startsWith("g_") ? page.commonObjs : page.objs;
      image = await new Promise<unknown>((resolve) => store.get(image as string, resolve));
    }
    if (image && typeof image === "object" && "width" in image && "height" in image) {
      const width = Number(image.width), height = Number(image.height);
      if (Number.isFinite(width) && Number.isFinite(height)) scale = Math.max(scale, imagePixelScale(width, height, transform));
    }
  }
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i];
    const args = list.argsArray[i] as unknown[] | undefined;
    if (!args) continue;
    if (op === OPS.save) stack.push([...matrix]);
    else if (op === OPS.restore) matrix = stack.pop() ?? identity();
    else if (op === OPS.transform) matrix = multiply(matrix, args.map(Number));
    else if (op === OPS.paintImageXObject) {
      // Operator dimensions are original pixels, even if PDF.js decoded a smaller bitmap.
      if (Number(args[1]) > 0 && Number(args[2]) > 0) await inspect({ width: args[1], height: args[2] });
      else await inspect(args[0]);
    }
    else if (op === OPS.paintInlineImageXObject) await inspect(args[0]);
    else if (op === OPS.paintImageXObjectRepeat) await inspect(args[0], multiply(matrix, [Number(args[1]), 0, 0, Number(args[2]), 0, 0]));
    else if (op === OPS.paintInlineImageXObjectGroup && Array.isArray(args[1])) {
      for (const entry of args[1] as { transform: number[] }[]) await inspect(args[0], multiply(matrix, entry.transform));
    }
  }
  return scale;
}

/** Render original pages, never the reader's preview canvas. PNG encoding is lossless. */
export async function exportPDFImages(pdf: PDFDocumentProxy, indices: number[], name: string, resolution: PNGResolution, rotation = 0, progress?: (done: number, total: number) => void) {
  if (!indices.length) throw new Error("Selecione pelo menos uma página.");
  if (indices.some((index) => !Number.isInteger(index) || index < 0 || index >= pdf.numPages)) throw new Error("Página inválida.");
  const entries: Record<string, Uint8Array> = {};
  let single: Blob | undefined;
  let singleName = "";
  for (const [position, index] of indices.entries()) {
    const page = await pdf.getPage(index + 1);
    const scale = resolution === "original" ? await originalScale(page) : Number(resolution) / 72;
    const viewport = page.getViewport({ scale, rotation: (page.rotate + rotation) % 360 });
    const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
    const dimensions = pngDimensions(base.width, base.height, scale);
    const canvas = document.createElement("canvas");
    canvas.width = dimensions.width; canvas.height = dimensions.height;
    try {
      await page.render({ canvas, viewport, background: "rgb(255,255,255)" }).promise;
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Não foi possível gerar a imagem PNG.")), "image/png"));
      const filename = `${pdfFilename(name)} - página ${String(index + 1).padStart(3, "0")}.png`;
      if (indices.length === 1) { single = blob; singleName = filename; }
      else entries[filename] = new Uint8Array(await blob.arrayBuffer());
    } finally { canvas.width = 0; canvas.height = 0; }
    progress?.(position + 1, indices.length);
  }
  if (single) return { blob: single, name: singleName };
  const { zip } = await import("fflate");
  const bytes = await new Promise<Uint8Array>((resolve, reject) => zip(entries, { level: 0 }, (error, result) => error ? reject(error) : resolve(result)));
  return { blob: new Blob([new Uint8Array(bytes)], { type: "application/zip" }), name: `${pdfFilename(name)} - páginas PNG.zip` };
}

export async function downloadImages(blob: Blob, name: string) {
  // No APK, grava em Downloads do aparelho em vez de depender do download do WebView.
  if (isNativeApp()) {
    try {
      const path = await saveFileToDevice(blob, name);
      toast("Imagens salvas no celular", { description: path ?? name, duration: 8000 });
    } catch {
      toast("Não foi possível salvar as imagens", {
        description: "Tente compartilhar o arquivo.",
        duration: 8000,
      });
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}