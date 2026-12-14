import type { PDFRawStream as RawStream, PDFDict as Dict } from "pdf-lib";
// Invoked by browser actions only; document bytes never leave the device.
export async function countPDFPages(file: Blob): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  return pdf.getPageCount();
}

export type PDFPageSelection = { index: number; rotation: number };
export type PDFSource = { file: Blob; pages: PDFPageSelection[] };

export async function mergePDFDocuments(files: (Blob | PDFSource)[]): Promise<{ blob: Blob; pages: number }> {
  if (!files.length) throw new Error("Selecione pelo menos um PDF.");
  const { PDFDocument } = await import("pdf-lib");
  const output = await PDFDocument.create();
  for (const source of files) {
    const file = source instanceof Blob ? source : source.file;
    const input = await PDFDocument.load(await file.arrayBuffer());
    const selected = source instanceof Blob ? input.getPageIndices().map((index) => ({ index, rotation: 0 })) : source.pages;
    for (const selection of selected) {
      if (!Number.isInteger(selection.index) || selection.index < 0 || selection.index >= input.getPageCount())
        throw new Error("Página inválida.");
    }
    const pages = await output.copyPages(input, selected.map((page) => page.index));
    const { degrees } = await import("pdf-lib");
    for (const [index, page] of pages.entries()) {
      const selection = selected[index];
      if (!selection) continue;
      page.setRotation(degrees(((page.getRotation().angle + selection.rotation) % 360 + 360) % 360));
      output.addPage(page);
    }
  }
  if (!output.getPageCount()) throw new Error("Mantenha pelo menos uma página no PDF.");
  const bytes = await output.save();
  return { blob: new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), pages: output.getPageCount() };
}

export function pdfFilename(value: string): string {
  return value.trim().replace(/[<>:"/\\|?*]/g, "_").replace(/(\s*\.pdf)+\s*$/i, "").trim() || "PDF unido";
}

export function movePDF<T>(files: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  const item = files[index];
  if (item === undefined || target < 0 || target >= files.length) return files;
  const result = [...files];
  result.splice(index, 1);
  result.splice(target, 0, item);
  return result;
}
/** Parses "1-3, 5" into zero-based page indices, in the typed order, without duplicates. */
export function parsePageRanges(text: string, total: number): number[] {
  const result: number[] = [];
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!match) throw new Error(`Intervalo inválido: ${part}`);
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < 1 || start > total || end > total) throw new Error(`O PDF tem ${total} páginas.`);
    const step = start <= end ? 1 : -1;
    for (let page = start; page !== end + step; page += step) if (!result.includes(page - 1)) result.push(page - 1);
  }
  if (!result.length) throw new Error("Informe as páginas.");
  return result;
}

async function openWithPDFJS(file: Blob) {
  const [engine, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  engine.GlobalWorkerOptions.workerSrc = worker.default;
  return engine.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

/** Renders each page to a canvas sequentially (bounded memory) and hands it to the callback. */
export async function renderPDFPages(file: Blob, scale: number, each: (canvas: HTMLCanvasElement, index: number, total: number, size: { width: number; height: number }) => Promise<void> | void) {
  const pdf = await openWithPDFJS(file);
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (context) { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
      await page.render({ canvas, viewport }).promise;
      await each(canvas, n - 1, pdf.numPages, { width: base.width, height: base.height });
      canvas.width = 0; canvas.height = 0;
    }
  } finally { void pdf.cleanup(); }
}

export const compressionLevels = {
  baixa: { dpi: 150, quality: 0.8, label: "Leve" },
  media: { dpi: 135, quality: 0.76, label: "Equilibrada" },
  alta: { dpi: 120, quality: 0.72, label: "Máxima" },
} as const;
export type CompressionLevel = keyof typeof compressionLevels;

/** Longest side, in pixels, an image may keep when displayed at most across the largest page at `dpi`. */
export function targetImageSide(pageSidePoints: number, dpi: number) {
  return Math.max(1, Math.ceil((pageSidePoints / 72) * dpi));
}
/** Keeps the original when compression saved less than 3%. */
export function pickSmaller(originalSize: number, compressedSize: number) {
  return compressedSize < originalSize * 0.97;
}

function decodeAscii85(input: Uint8Array) {
  const out: number[] = [];
  let group: number[] = [];
  const flush = (n: number) => {
    while (group.length < 5) group.push(84);
    const v = group.reduce((acc, c) => acc * 85 + c, 0);
    [24, 16, 8, 0].slice(0, n).forEach((shift) => out.push(Math.floor(v / 2 ** shift) & 255));
    group = [];
  };
  let i = input[0] === 60 && input[1] === 126 ? 2 : 0;
  for (; i < input.length; i++) {
    const c = input[i] ?? 0;
    if (c === 126) break;
    if (c <= 32) continue;
    if (c === 122 && group.length === 0) { out.push(0, 0, 0, 0); continue; }
    group.push(c - 33);
    if (group.length === 5) flush(4);
  }
  if (group.length) flush(group.length - 1);
  return new Uint8Array(out);
}

async function inflate(bytes: Uint8Array) {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export type CompressionResult = { blob: Blob; pages: number; originalSize: number; finalSize: number; reduced: number; minimal: boolean };

/**
 * Recompresses embedded images as JPEG (downsampled to the level's DPI) while text and vectors
 * stay untouched, strips metadata and packs objects into compressed streams.
 */
export async function compressPDF(file: Blob, level: CompressionLevel, onProgress?: (done: number, total: number) => void): Promise<CompressionResult> {
  const lib = await import("pdf-lib");
  const { PDFDocument, PDFName, PDFRawStream, PDFNumber, PDFArray } = lib;
  const { dpi, quality } = compressionLevels[level];
  const pdf = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  const pageSide = Math.max(...pdf.getPages().map((p) => Math.max(p.getWidth(), p.getHeight())), 1);
  const limit = targetImageSide(pageSide, dpi);
  const images = pdf.context.enumerateIndirectObjects().filter(([, obj]) =>
    obj instanceof PDFRawStream && obj.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"));
  let done = 0;
  for (const [ref, obj] of images) {
    onProgress?.(++done, images.length);
    const stream = obj as RawStream;
    const dict = stream.dict;
    try {
      const n = (key: string) => { const v = dict.lookup(PDFName.of(key)); return v instanceof PDFNumber ? v.asNumber() : 0; };
      const width = n("Width"), height = n("Height");
      if (!width || !height || dict.has(PDFName.of("ImageMask")) || dict.has(PDFName.of("Decode")) || dict.has(PDFName.of("Mask"))) continue;
      const filterObj = dict.lookup(PDFName.of("Filter"));
      let contents = stream.contents;
      let filter = filterObj instanceof PDFArray ? (filterObj.size() === 1 ? filterObj.lookup(0) : null) : filterObj;
      if (filterObj instanceof PDFArray && filterObj.size() === 2 && filterObj.lookup(0) === PDFName.of("ASCII85Decode")) {
        contents = decodeAscii85(contents); filter = filterObj.lookup(1);
      }
      const cs = dict.lookup(PDFName.of("ColorSpace"));
      let channels = 0;
      if (cs === PDFName.of("DeviceRGB")) channels = 3;
      else if (cs === PDFName.of("DeviceGray")) channels = 1;
      else if (cs instanceof PDFArray && cs.lookup(0) === PDFName.of("ICCBased")) {
        const icc = cs.lookup(1); const nComp = icc && "dict" in icc ? (icc as { dict: Dict }).dict.lookup(PDFName.of("N")) : null;
        channels = nComp instanceof PDFNumber ? nComp.asNumber() : 0;
      }
      if (channels !== 1 && channels !== 3) continue;
      let bitmap: ImageBitmap;
      if (filter === PDFName.of("DCTDecode")) {
        bitmap = await createImageBitmap(new Blob([contents as BlobPart], { type: "image/jpeg" }));
      } else if (filter === PDFName.of("FlateDecode") && n("BitsPerComponent") === 8 && !dict.has(PDFName.of("DecodeParms"))) {
        const raw = await inflate(contents);
        if (raw.length < width * height * channels) continue;
        const rgba = new Uint8ClampedArray(width * height * 4);
        for (let i = 0, j = 0; i < width * height; i++, j += channels) {
          const r = raw[j] ?? 0;
          rgba[i * 4] = r; rgba[i * 4 + 1] = channels === 3 ? raw[j + 1] ?? 0 : r; rgba[i * 4 + 2] = channels === 3 ? raw[j + 2] ?? 0 : r; rgba[i * 4 + 3] = 255;
        }
        bitmap = await createImageBitmap(new ImageData(rgba, width, height));
      } else continue;
      const scale = Math.min(1, limit / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h); bitmap.close();
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      canvas.width = 0; canvas.height = 0;
      if (!jpeg) continue;
      const bytes = new Uint8Array(await jpeg.arrayBuffer());
      if (bytes.length >= stream.contents.length) continue;
      const entries: Record<string, unknown> = { Type: "XObject", Subtype: "Image", Width: w, Height: h, ColorSpace: "DeviceRGB", BitsPerComponent: 8, Filter: "DCTDecode" };
      const replacement = pdf.context.stream(bytes, entries as never);
      const smask = dict.get(PDFName.of("SMask"));
      if (smask) replacement.dict.set(PDFName.of("SMask"), smask);
      pdf.context.assign(ref, replacement);
    } catch { /* unsupported image: keep it as is */ }
  }
  // Drop document metadata.
  pdf.catalog.delete(PDFName.of("Metadata"));
  delete pdf.context.trailerInfo.Info;
  const bytes = await pdf.save({ useObjectStreams: true });
  const out = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const pages = pdf.getPageCount();
  const minimal = !pickSmaller(file.size, out.size);
  const blob = minimal ? new Blob([file], { type: "application/pdf" }) : out;
  return { blob, pages, originalSize: file.size, finalSize: blob.size, reduced: Math.max(0, Math.round((1 - blob.size / file.size) * 100)), minimal };
}

export type SignaturePosition = "bottom-right" | "bottom-left" | "bottom-center";
/** Stamps a PNG signature on the chosen pages with pdf-lib, keeping the rest of the PDF intact. */
export async function signPDF(file: Blob, signature: Uint8Array, pageIndices: number[], position: SignaturePosition) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const image = await pdf.embedPng(signature);
  for (const index of pageIndices) {
    const page = pdf.getPage(index);
    const { width, height } = page.getSize();
    const w = Math.min(width * 0.32, 200);
    const h = (image.height / image.width) * w;
    const margin = Math.min(width, height) * 0.06;
    const x = position === "bottom-left" ? margin : position === "bottom-center" ? (width - w) / 2 : width - w - margin;
    page.drawImage(image, { x, y: margin, width: w, height: h });
  }
  const bytes = await pdf.save();
  return { blob: new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), pages: pdf.getPageCount() };
}
