import type { ImageSegmenter } from "@mediapipe/tasks-vision";

const MODEL_PATH = "/models/selfie_segmenter.tflite";
const WASM_PATH = "/mediapipe";
const MAX_SOURCE_SIZE = 2048;
let segmenterPromise: Promise<ImageSegmenter> | null = null;

export function portraitBackgroundConfidence(value: number, maskCount: number) {
  const confidence = Math.max(0, Math.min(1, value));
  return maskCount === 1 ? 1 - confidence : confidence;
}

/** A soft transition avoids the jagged, cut-paper edge of a binary mask. */
export function portraitForegroundAlpha(backgroundConfidence: number) {
  const foreground = 1 - Math.max(0, Math.min(1, backgroundConfidence));
  const t = Math.max(0, Math.min(1, (foreground - 0.08) / 0.72));
  return t * t * (3 - 2 * t);
}

/** Soft, neutral illumination resembles a snow-white wall rather than flat paper. */
export function snowWallTone(x: number, y: number, width: number, height: number) {
  const nx = width > 1 ? x / (width - 1) : 0.5;
  const ny = height > 1 ? y / (height - 1) : 0.5;
  const light = Math.exp(-1.5 * (((nx - 0.44) / 0.85) ** 2 + ((ny - 0.32) / 1.1) ** 2));
  return Math.max(248, Math.min(255, Math.round(248 + 7 * light - ny)));
}

export function compositePortraitOnWhite(pixels: Uint8ClampedArray, alpha: Uint8ClampedArray, width = alpha.length, height = 1) {
  for (let p = 0; p < alpha.length; p++) {
    const a = (alpha[p] ?? 0) / 255;
    const i = p * 4;
    const wall = snowWallTone(p % width, Math.floor(p / width), width, height);
    pixels[i] = Math.round(wall - (wall - (pixels[i] ?? 0)) * a);
    pixels[i + 1] = Math.round(wall - (wall - (pixels[i + 1] ?? 0)) * a);
    pixels[i + 2] = Math.round(wall - (wall - (pixels[i + 2] ?? 0)) * a);
    pixels[i + 3] = 255;
  }
}

export function portraitSubjectCoverage(background: Float32Array) {
  let subject = 0;
  for (const confidence of background) if (portraitForegroundAlpha(confidence) > 0.35) subject++;
  return background.length ? subject / background.length : 0;
}

async function createSegmenter(delegate: "GPU" | "CPU") {
  const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  return ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "IMAGE",
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  });
}

function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = createSegmenter("GPU").catch(() => createSegmenter("CPU")).catch((cause) => {
      segmenterPromise = null;
      throw cause;
    });
  }
  return segmenterPromise;
}

function canvas2d(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Não foi possível preparar o fundo da foto.");
  return { canvas, context };
}

/**
 * Segments a bounded local copy; no image data leaves the browser. Only the
 * background class is removed, retaining hair, face, neck, clothes and shoulders.
 */
export async function portraitOnWhite(image: HTMLImageElement) {
  const segmenter = await getSegmenter();
  const scale = Math.min(1, MAX_SOURCE_SIZE / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const { canvas: source, context } = canvas2d(width, height);
  context.drawImage(image, 0, 0, width, height);

  let background: Float32Array | undefined;
  let maskWidth = 0;
  let maskHeight = 0;
  segmenter.segment(source, (result) => {
    try {
      const mask = result.confidenceMasks?.[0];
      if (!mask) return;
      const values = mask.getAsFloat32Array();
      const maskCount = result.confidenceMasks?.length ?? 0;
      background = new Float32Array(values.length);
      for (let p = 0; p < values.length; p++) background[p] = portraitBackgroundConfidence(values[p] ?? 1, maskCount);
      maskWidth = mask.width;
      maskHeight = mask.height;
    } finally {
      result.close();
    }
  });
  if (!background || !maskWidth || !maskHeight) throw new Error("Não foi possível identificar o fundo. Tente outra foto.");
  if (portraitSubjectCoverage(background) < 0.015) throw new Error("Não encontrei uma pessoa com clareza. Aproxime a câmera ou escolha outra foto.");

  const { canvas: maskCanvas, context: maskContext } = canvas2d(maskWidth, maskHeight);
  const maskPixels = maskContext.createImageData(maskWidth, maskHeight);
  for (let p = 0; p < background.length; p++) {
    const i = p * 4;
    const alpha = Math.round(portraitForegroundAlpha(background[p] ?? 1) * 255);
    maskPixels.data[i] = 255;
    maskPixels.data[i + 1] = 255;
    maskPixels.data[i + 2] = 255;
    maskPixels.data[i + 3] = alpha;
  }
  maskContext.putImageData(maskPixels, 0, 0);

  const { canvas: scaledMask, context: scaledContext } = canvas2d(width, height);
  scaledContext.imageSmoothingEnabled = true;
  scaledContext.imageSmoothingQuality = "high";
  scaledContext.drawImage(maskCanvas, 0, 0, width, height);
  const alpha = scaledContext.getImageData(0, 0, width, height).data;
  const pixels = context.getImageData(0, 0, width, height);
  const alphaOnly = new Uint8ClampedArray(width * height);
  for (let p = 0; p < alphaOnly.length; p++) alphaOnly[p] = alpha[p * 4 + 3] ?? 0;
  compositePortraitOnWhite(pixels.data, alphaOnly, width, height);
  context.putImageData(pixels, 0, 0);
  return source;
}
