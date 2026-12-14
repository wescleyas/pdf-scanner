import { loadImage, type Point } from "./document";
import { isConvex, orderCorners, perspectiveSize, polygonArea, quadsFromSegments, touchesFrame, validCropQuad } from "./quad";
export { touchesFrame } from "./quad";
import opencvUrl from "@techstark/opencv-js/dist/opencv.js?url";
type OpenCV = typeof import("@techstark/opencv-js");
// Holder object: the OpenCV module/promise must never be returned from an async function or
// a .then callback directly, because promise resolution would call its broken `then`.
type Holder = { cv: OpenCV };
let cvPromise: Promise<Holder> | undefined;
// The OpenCV runtime (~10 MB) can take long to start on phones. Wait by polling for cv.Mat
// instead of relying only on onRuntimeInitialized, which never fires if it was missed.
function waitForRuntime(cv: OpenCV, timeoutMs = 90000) {
  return new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const previous = cv.onRuntimeInitialized;
    cv.onRuntimeInitialized = () => {
      previous?.();
      if (cv.Mat) resolve();
    };
    const tick = () => {
      if (cv.Mat) return resolve();
      if (Date.now() - started > timeoutMs)
        return reject(new Error("Detecção indisponível. Ajuste as quinas manualmente."));
      setTimeout(tick, 100);
    };
    tick();
  });
}
// Loads the UMD build through a <script> tag. Bundling it via import() wraps the module in an
// object inheriting Promise.prototype, which throws "incompatible receiver" in production.
function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-opencv]");
    if (existing?.dataset["loaded"]) return resolve();
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => {
      script.dataset["loaded"] = "1";
      resolve();
    });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error("Detecção indisponível. Ajuste as quinas manualmente."));
    });
    if (!existing) {
      script.src = opencvUrl;
      script.async = true;
      script.dataset["opencv"] = "1";
      document.head.appendChild(script);
    }
  });
}
function unwrap(value: unknown): Promise<Holder> {
  return new Promise((resolve, reject) => {
    if (value instanceof Promise) value.then((cv: OpenCV) => resolve({ cv }), reject);
    else resolve({ cv: value as OpenCV });
  });
}
async function getHolder(): Promise<Holder> {
  cvPromise ??= (async () => {
    await loadScript();
    const holder = await unwrap((globalThis as unknown as { cv?: unknown }).cv);
    if (!holder.cv?.Mat) await waitForRuntime(holder.cv);
    return holder;
  })();
  try {
    return await cvPromise;
  } catch (error) {
    cvPromise = undefined;
    throw error;
  }
}
/** Starts loading the detector early so it is ready when the first photo arrives. */
export function preloadVision() {
  void getHolder().catch(() => undefined);
}
// Fraction of the quad outline that lies on detected edges (0..1); a real sheet scores high.
function edgeSupport(map: Uint8Array, W: number, H: number, quad: Point[]) {
  let hits = 0, samples = 0;
  for (let i = 0; i < 4; i++) {
    const p = quad[i], q = quad[(i + 1) % 4];
    if (!p || !q) continue;
    for (let t = 0; t < 1; t += 1 / 60) {
      const x = Math.round((p.x + (q.x - p.x) * t) * (W - 1));
      const y = Math.round((p.y + (q.y - p.y) * t) * (H - 1));
      samples++;
      if ((map[y * W + x] ?? 0) > 0) hits++;
    }
  }
  return samples ? hits / samples : 0;
}
// Collects document candidates from straight lines and from outlines, then keeps the one with
// the best mix of size and edge support that lies inside the photo (not the table or floor).
export async function detectCorners(source: string): Promise<Point[] | null> {
  const { cv } = await getHolder();
  const image = await loadImage(source);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 800 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  const W = canvas.width, H = canvas.height;
  const mats: { delete(): void }[] = [];
  const mat = () => {
    const m = new cv.Mat();
    mats.push(m);
    return m;
  };
  const candidates: Point[][] = [];
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));
  mats.push(kernel);
  const fromContours = (bin: InstanceType<OpenCV["Mat"]>, mode: number) => {
    const contours = new cv.MatVector(), hierarchy = new cv.Mat();
    try {
      cv.findContours(bin, contours, hierarchy, mode, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i), hull = new cv.Mat();
        try {
          if (cv.contourArea(contour) < W * H * 0.08) continue;
          cv.convexHull(contour, hull, false, true);
          const peri = cv.arcLength(hull, true);
          for (const eps of [0.02, 0.03, 0.05, 0.08]) {
            const approx = new cv.Mat();
            try {
              cv.approxPolyDP(hull, approx, eps * peri, true);
              if (approx.rows !== 4) continue;
              const pts: Point[] = [];
              for (let j = 0; j < 4; j++)
                pts.push({ x: (approx.data32S[j * 2] ?? 0) / W, y: (approx.data32S[j * 2 + 1] ?? 0) / H });
              const ordered = orderCorners(pts);
              if (ordered) candidates.push(ordered);
              break;
            } finally { approx.delete(); }
          }
        } finally { contour.delete(); hull.delete(); }
      }
    } finally { contours.delete(); hierarchy.delete(); }
  };
  try {
    const src = cv.imread(canvas); mats.push(src);
    const gray = mat(), blur = mat(), rgb = mat(), hsv = mat(), satBlur = mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);
    // Paper is grey/white while wood and coloured desks are saturated, so saturation edges
    // complete the outline where brightness barely changes.
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    const channels = new cv.MatVector();
    cv.split(hsv, channels);
    const sat = channels.get(1);
    cv.GaussianBlur(sat, satBlur, new cv.Size(7, 7), 0);
    sat.delete(); channels.delete();
    const edges = mat(), satEdges = mat(), support = mat();
    cv.Canny(blur, edges, 30, 90);
    cv.Canny(satBlur, satEdges, 30, 90);
    cv.bitwise_or(edges, satEdges, edges);
    cv.dilate(edges, support, kernel);
    const map = support.data;
    // 1) Straight lines: robust when the sheet's outline is broken or touches other lines.
    const lines = mat();
    const minSide = Math.min(W, H);
    cv.HoughLinesP(edges, lines, 1, Math.PI / 180, 50, minSide * 0.15, minSide * 0.04);
    const segments = [];
    const d = lines.data32S;
    for (let i = 0; i < Math.floor(d.length / 4); i++) {
      segments.push({ x1: d[i * 4] ?? 0, y1: d[i * 4 + 1] ?? 0, x2: d[i * 4 + 2] ?? 0, y2: d[i * 4 + 3] ?? 0 });
    }
    segments.sort((a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
    candidates.push(...quadsFromSegments(segments.slice(0, 60), W, H));
    // 2) Closed outlines from several edge and threshold strategies.
    for (const [lo, hi] of [[30, 90], [50, 150], [75, 200]] as const) {
      const e = mat();
      cv.Canny(blur, e, lo, hi);
      cv.morphologyEx(e, e, cv.MORPH_CLOSE, kernel);
      cv.dilate(e, e, kernel);
      fromContours(e, cv.RETR_LIST);
    }
    const closed = mat();
    cv.morphologyEx(support, closed, cv.MORPH_CLOSE, kernel, new cv.Point(-1, -1), 2);
    fromContours(closed, cv.RETR_LIST);
    const otsu = mat();
    cv.threshold(blur, otsu, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    cv.morphologyEx(otsu, otsu, cv.MORPH_CLOSE, kernel);
    fromContours(otsu, cv.RETR_EXTERNAL);
    let best: Point[] | null = null, bestScore = 0;
    for (const quad of candidates) {
      const area = polygonArea(quad);
      if (area < 0.08 || area > 0.95 || touchesFrame(quad) || !isConvex(quad)) continue;
      const fit = edgeSupport(map, W, H, quad);
      if (fit < 0.6) continue;
      const score = area * fit ** 4;
      if (score > bestScore) { best = quad; bestScore = score; }
    }
    return best;
  } finally {
    mats.forEach((m) => m.delete());
  }
}
export async function perspectiveCrop(source: string, points: Point[]) {
  if (!validCropQuad(points)) throw new Error("Ajuste os quatro cantos sem cruzar as bordas.");
  const { cv } = await getHolder(),
    image = await loadImage(source);
  const { width, height } = perspectiveSize(points, image.width, image.height);
  const src = cv.imread(image),
    dst = new cv.Mat();
  const from = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    points.flatMap((p) => [p.x * image.width, p.y * image.height]),
  );
  const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width, 0, width, height, 0, height]);
  const transform = cv.getPerspectiveTransform(from, to);
  try {
    cv.warpPerspective(
      src,
      dst,
      transform,
      new cv.Size(width, height),
      cv.INTER_LINEAR,
      cv.BORDER_REPLICATE,
    );
    const canvas = document.createElement("canvas");
    cv.imshow(canvas, dst);
    return canvas.toDataURL("image/jpeg", 0.92);
  } finally {
    src.delete();
    dst.delete();
    from.delete();
    to.delete();
    transform.delete();
  }
}
