export type Filter = "original" | "magic" | "bw" | "gray";
export type Point = { x: number; y: number };
// source: photo as captured (used to re-crop); base: cropped/rotated page before filters;
// image: base with the current filter applied (what is shown and exported).
export type ScanPage = { id: string; source: string; base: string; image: string; filter: Filter };
export function defaultName(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Scan_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}
export function fitA4(width: number, height: number) {
  const scale = Math.min(190 / width, 277 / height);
  return {
    width: width * scale,
    height: height * scale,
    x: (210 - width * scale) / 2,
    y: (297 - height * scale) / 2,
  };
}
export function movePage<T>(pages: T[], index: number, delta: number): T[] {
  const next = index + delta;
  if (next < 0 || next >= pages.length) return pages;
  const result = [...pages];
  const [page] = result.splice(index, 1);
  if (page === undefined) return pages;
  result.splice(next, 0, page);
  return result;
}
// Index to keep selected after removing a page, so the same page stays selected when possible.
export function selectionAfterRemove(selected: number, removed: number, length: number) {
  const remaining = length - 1;
  if (remaining <= 0) return 0;
  const next = removed < selected ? selected - 1 : selected;
  return Math.max(0, Math.min(next, remaining - 1));
}
export function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Não foi possível abrir esta imagem."));
    image.src = source;
  });
}
export async function imageFromFile(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Selecione arquivos de imagem.");
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível processar a imagem.");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.92);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function processImage(source: string, filter: Filter, rotate = false) {
  const img = await loadImage(source);
  const canvas = document.createElement("canvas");
  canvas.width = rotate ? img.height : img.width;
  canvas.height = rotate ? img.width : img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  if (rotate) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(img, 0, 0);
  if (filter !== "original") {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const r = pixels.data[i] ?? 0,
        g = pixels.data[i + 1] ?? 0,
        b = pixels.data[i + 2] ?? 0;
      const gray = r * 0.299 + g * 0.587 + b * 0.114;
      if (filter === "magic") {
        for (let j = 0; j < 3; j++)
          pixels.data[i + j] = Math.max(
            0,
            Math.min(255, ((pixels.data[i + j] ?? 0) - 100) * 1.65 + 135),
          );
      } else {
        const value = filter === "bw" ? (gray > 155 ? 255 : 0) : gray;
        pixels.data[i] = value;
        pixels.data[i + 1] = value;
        pixels.data[i + 2] = value;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }
  return canvas.toDataURL("image/jpeg", 0.92);
}
export async function makeThumbnail(source: string, size = 240) {
  const img = await loadImage(source);
  const scale = Math.min(1, size / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}
