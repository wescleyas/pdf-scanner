import { canvasBlob, checkPixels } from "./files";

export type Point = { x: number; y: number };
export type CropRect = Point & { width: number; height: number };
export type ImageFilter = "original" | "bw" | "sepia" | "contrast";
export type ImageEdits = { rotation: number; flipH: boolean; flipV: boolean; brightness: number; contrast: number; saturation: number; sharpness: number; filter: ImageFilter };
export type TextMark = { kind: "text"; point: Point; text: string; color: string; size: number };
export type ImageMark = { kind: "pen"; points: Point[]; color: string; size: number } | TextMark;
export const initialEdits: ImageEdits = { rotation: 0, flipH: false, flipV: false, brightness: 0, contrast: 0, saturation: 0, sharpness: 0, filter: "original" };
export function editedSize(width: number, height: number, rotation: number, outputWidth?: number) {
  const rotated = Math.abs(rotation % 180) === 90;
  const w = rotated ? height : width, h = rotated ? width : height;
  const requested = outputWidth ?? w;
  if (!Number.isFinite(requested) || requested < 1) throw new Error("Informe uma largura válida.");
  const result = { width: Math.round(requested), height: Math.max(1, Math.round(h * requested / w)) };
  checkPixels(result.width, result.height);
  return result;
}
export function cropSelection(a: Point, b: Point, ratio: number | null, width: number, height: number): CropRect {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  let w = Math.abs(clamp(b.x) - clamp(a.x)), h = Math.abs(clamp(b.y) - clamp(a.y));
  if (ratio) { const normalized = ratio * height / width; if (w / Math.max(h, 0.0001) > normalized) w = h * normalized; else h = w / normalized; }
  return { x: b.x >= a.x ? clamp(a.x) : clamp(a.x) - w, y: b.y >= a.y ? clamp(a.y) : clamp(a.y) - h, width: w, height: h };
}
export type CropHandle = "nw" | "ne" | "sw" | "se";
export type CropInteraction = CropHandle | "move";
export function moveCrop(crop: CropRect, dx: number, dy: number): CropRect {
  const x = Math.max(0, Math.min(1 - crop.width, crop.x + dx));
  const y = Math.max(0, Math.min(1 - crop.height, crop.y + dy));
  return { ...crop, x, y };
}
export function resizeCrop(crop: CropRect, handle: CropHandle, point: Point): CropRect {
  const anchor = {
    x: handle === "nw" || handle === "sw" ? crop.x + crop.width : crop.x,
    y: handle === "nw" || handle === "ne" ? crop.y + crop.height : crop.y,
  };
  return cropSelection(anchor, point, null, 1, 1);
}
export function cropInteractionAt(crop: CropRect, point: Point, tolerance = 0.045): CropInteraction | null {
  const handles: [CropHandle, Point][] = [
    ["nw", { x: crop.x, y: crop.y }],
    ["ne", { x: crop.x + crop.width, y: crop.y }],
    ["sw", { x: crop.x, y: crop.y + crop.height }],
    ["se", { x: crop.x + crop.width, y: crop.y + crop.height }],
  ];
  const handle = handles.find(([, corner]) => Math.hypot(corner.x - point.x, corner.y - point.y) <= tolerance)?.[0];
  if (handle) return handle;
  return point.x >= crop.x && point.x <= crop.x + crop.width && point.y >= crop.y && point.y <= crop.y + crop.height ? "move" : null;
}
export function textMarkBounds(mark: TextMark, width: number, height: number): CropRect {
  const normalizedWidth = Math.max(mark.size * 0.7, mark.text.length * mark.size * 0.58);
  return {
    x: mark.point.x,
    y: mark.point.y,
    width: normalizedWidth,
    height: mark.size * 1.25 * width / Math.max(1, height),
  };
}
export function textMarkAt(marks: ImageMark[], point: Point, width: number, height: number) {
  for (let index = marks.length - 1; index >= 0; index--) {
    const mark = marks[index];
    if (mark?.kind !== "text") continue;
    const box = textMarkBounds(mark, width, height);
    if (point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height) return index;
  }
  return -1;
}
export function moveTextMark(mark: TextMark, point: Point, width: number, height: number): TextMark {
  const box = textMarkBounds(mark, width, height);
  return { ...mark, point: {
    x: Math.max(0, Math.min(1 - Math.min(1, box.width), point.x)),
    y: Math.max(0, Math.min(1 - Math.min(1, box.height), point.y)),
  } };
}
export function adjustPixels(data: Uint8ClampedArray, edits: ImageEdits) {
  const contrast = (100 + edits.contrast + (edits.filter === "contrast" ? 45 : 0)) / 100;
  const saturation = (100 + edits.saturation) / 100;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] ?? 0, g = data[i + 1] ?? 0, b = data[i + 2] ?? 0;
    if (edits.filter === "bw") { r = g = b = r * .299 + g * .587 + b * .114; }
    if (edits.filter === "sepia") { const rr = r * .393 + g * .769 + b * .189, gg = r * .349 + g * .686 + b * .168; b = r * .272 + g * .534 + b * .131; r = Math.min(255, rr); g = Math.min(255, gg); }
    const gray = r * .299 + g * .587 + b * .114;
    for (const [j, v] of [r, g, b].entries()) data[i + j] = ((gray + (v - gray) * saturation) - 128) * contrast + 128 + edits.brightness * 2.55;
  }
}
export function sharpenPixels(data: Uint8ClampedArray, width: number, height: number, amount: number) {
  if (amount <= 0) return;
  const original = data.slice(), strength = amount / 100;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = (y * width + x) * 4;
    for (let c = 0; c < 3; c++) {
      const center = original[i + c] ?? 0;
      const neighbors = (original[i - 4 + c] ?? 0) + (original[i + 4 + c] ?? 0) + (original[i - width * 4 + c] ?? 0) + (original[i + width * 4 + c] ?? 0);
      data[i + c] = center + strength * (4 * center - neighbors);
    }
  }
}
export function transformMarks(marks: ImageMark[], action: "rotate" | "flipH" | "flipV") {
  const point = (p: Point): Point => action === "rotate" ? { x: 1 - p.y, y: p.x } : action === "flipH" ? { x: 1 - p.x, y: p.y } : { x: p.x, y: 1 - p.y };
  return marks.map((m): ImageMark => m.kind === "pen" ? { ...m, points: m.points.map(point) } : { ...m, point: point(m.point) });
}
export async function renderEditedImage(blob: Blob, edits: ImageEdits, marks: ImageMark[], width?: number, background = "transparent", maxPixels = 16_000_000) {
  const bitmap = await createImageBitmap(blob);
  try {
    const size = editedSize(bitmap.width, bitmap.height, edits.rotation, width);
    const scale = Math.min(1, Math.sqrt(maxPixels / (size.width * size.height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(size.width * scale)); canvas.height = Math.max(1, Math.round(size.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Não foi possível editar esta imagem.");
    ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2); ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1); ctx.rotate(edits.rotation * Math.PI / 180);
    const rotated = Math.abs(edits.rotation % 180) === 90;
    const w = rotated ? canvas.height : canvas.width, h = rotated ? canvas.width : canvas.height;
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(bitmap, -w / 2, -h / 2, w, h); ctx.restore();
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    adjustPixels(pixels.data, edits); sharpenPixels(pixels.data, canvas.width, canvas.height, edits.sharpness); ctx.putImageData(pixels, 0, 0);
    for (const mark of marks) {
      ctx.strokeStyle = mark.color; ctx.fillStyle = mark.color; ctx.lineWidth = Math.max(1, mark.size * canvas.width); ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (mark.kind === "text") { ctx.font = `${mark.size * canvas.width}px sans-serif`; ctx.textBaseline = "top"; ctx.fillText(mark.text, mark.point.x * canvas.width, mark.point.y * canvas.height); }
      else {
        const first = mark.points[0]; if (!first) continue;
        ctx.beginPath(); ctx.moveTo(first.x * canvas.width, first.y * canvas.height);
        if (mark.points.length === 1) ctx.lineTo(first.x * canvas.width + .1, first.y * canvas.height);
        for (const p of mark.points.slice(1)) ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
        ctx.stroke();
      }
    }
    if (background !== "transparent") { ctx.save(); ctx.globalCompositeOperation = "destination-over"; ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
    return canvas;
  } finally { bitmap.close(); }
}
export async function croppedBlob(canvas: HTMLCanvasElement, crop: CropRect) {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(crop.width * canvas.width)); out.height = Math.max(1, Math.round(crop.height * canvas.height));
  const ctx = out.getContext("2d"); if (!ctx) throw new Error("Não foi possível recortar.");
  try { ctx.drawImage(canvas, crop.x * canvas.width, crop.y * canvas.height, crop.width * canvas.width, crop.height * canvas.height, 0, 0, out.width, out.height); return { blob: await canvasBlob(out), width: out.width, height: out.height }; }
  finally { out.width = 0; out.height = 0; }
}
export function mediaSize(bytes: number) { return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }