export type ImagesPerPage = 1 | 2 | 3;
export type ImageSize = { width: number; height: number };
export type PageRect = { x: number; y: number; width: number; height: number };
export type PageOrientation = "portrait" | "landscape";
export type PhotoPDFOptions = { margin: number; orientation: PageOrientation | "auto" };
export type PageLayout = {
  orientation: PageOrientation;
  width: number;
  height: number;
  rects: PageRect[];
};

export const A4_SHORT = 210;
export const A4_LONG = 297;
export const PAGE_MARGIN = 10;
export const IMAGE_GAP = 10;

export function chunkScanPages<T>(items: T[], perPage: ImagesPerPage): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) groups.push(items.slice(i, i + perPage));
  return groups;
}

function aspect(size: ImageSize) {
  return Math.max(0.05, size.width / Math.max(1, size.height));
}

function fitBox(size: ImageSize, x: number, y: number, w: number, h: number): PageRect {
  const scale = Math.min(w / Math.max(1, size.width), h / Math.max(1, size.height));
  const width = size.width * scale;
  const height = size.height * scale;
  return { x: x + (w - width) / 2, y: y + (h - height) / 2, width, height };
}

type Candidate = { rects: PageRect[]; aligned: boolean };
type Triple = [ImageSize, ImageSize, ImageSize];

function placeVertical(sizes: ImageSize[], x: number, y: number, w: number, h: number, gap: number): PageRect[] {
  const aspects = sizes.map(aspect);
  const availH = h - gap * (sizes.length - 1);
  const fullH = aspects.reduce((sum, a) => sum + w / a, 0);
  const imgW = w * Math.min(1, availH / fullH);
  const heights = aspects.map((a) => imgW / a);
  const usedH = heights.reduce((sum, item) => sum + item, 0) + gap * (sizes.length - 1);
  let cursor = y + (h - usedH) / 2;
  return heights.map((height) => {
    const rect = { x: x + (w - imgW) / 2, y: cursor, width: imgW, height };
    cursor += height + gap;
    return rect;
  });
}

function placeHorizontal(sizes: ImageSize[], x: number, y: number, w: number, h: number, gap: number): PageRect[] {
  const aspects = sizes.map(aspect);
  const availW = w - gap * (sizes.length - 1);
  const fullW = aspects.reduce((sum, a) => sum + h * a, 0);
  const imgH = h * Math.min(1, availW / fullW);
  const widths = aspects.map((a) => imgH * a);
  const usedW = widths.reduce((sum, item) => sum + item, 0) + gap * (sizes.length - 1);
  let cursor = x + (w - usedW) / 2;
  return widths.map((width) => {
    const rect = { x: cursor, y: y + (h - imgH) / 2, width, height: imgH };
    cursor += width + gap;
    return rect;
  });
}

// Larger images win, but uneven sizes and ragged outlines are penalised so the page reads as one composed block.
function layoutScore({ rects, aligned }: Candidate, orientation: PageOrientation) {
  const areas = rects.map((r) => Math.max(1, r.width * r.height));
  const geo = Math.pow(areas.reduce((acc, a) => acc * a, 1), 1 / areas.length);
  const balance = Math.pow(Math.min(...areas) / Math.max(...areas), 0.35);
  return geo * balance * (aligned ? 1.06 : 1) * (orientation === "portrait" ? 1.02 : 1);
}

/** Two images share a row and the third sits above or below; `justified` makes both rows span the same width. */
function splitRowsThree(sizes: Triple, singleFirst: boolean, justified: boolean, x: number, y: number, w: number, h: number, gap: number): Candidate {
  const pair = singleFirst ? [sizes[1], sizes[2]] : [sizes[0], sizes[1]];
  const single = aspect(singleFirst ? sizes[0] : sizes[2]);
  const [a, b] = [aspect(pair[0]!), aspect(pair[1]!)];
  let pairH: number;
  let singleH: number;
  if (justified) {
    const blockW = Math.min(w, (h - gap + gap / (a + b)) / (1 / (a + b) + 1 / single));
    pairH = (blockW - gap) / (a + b);
    singleH = blockW / single;
  } else {
    pairH = singleH = Math.min((h - gap) / 2, (w - gap) / (a + b), w / single);
  }
  const pairW = pairH * (a + b) + gap;
  const singleW = singleH * single;
  const top = y + (h - pairH - gap - singleH) / 2;
  const pairTop = singleFirst ? top + singleH + gap : top;
  const pairLeft = x + (w - pairW) / 2;
  const first = { x: pairLeft, y: pairTop, width: pairH * a, height: pairH };
  const second = { x: pairLeft + pairH * a + gap, y: pairTop, width: pairH * b, height: pairH };
  const alone = { x: x + (w - singleW) / 2, y: singleFirst ? top : top + pairH + gap, width: singleW, height: singleH };
  return { rects: singleFirst ? [alone, first, second] : [first, second, alone], aligned: Math.abs(pairW - singleW) < 0.5 };
}

/** Two images share a column and the third sits beside them; `justified` makes both columns span the same height. */
function splitColsThree(sizes: Triple, singleFirst: boolean, justified: boolean, x: number, y: number, w: number, h: number, gap: number): Candidate {
  const pair = singleFirst ? [sizes[1], sizes[2]] : [sizes[0], sizes[1]];
  const single = 1 / aspect(singleFirst ? sizes[0] : sizes[2]);
  const [a, b] = [1 / aspect(pair[0]!), 1 / aspect(pair[1]!)];
  let pairW: number;
  let singleW: number;
  if (justified) {
    const blockH = Math.min(h, (w - gap + gap / (a + b)) / (1 / (a + b) + 1 / single));
    pairW = (blockH - gap) / (a + b);
    singleW = blockH / single;
  } else {
    pairW = singleW = Math.min((w - gap) / 2, (h - gap) / (a + b), h / single);
  }
  const pairH = pairW * (a + b) + gap;
  const singleH = singleW * single;
  const left = x + (w - pairW - gap - singleW) / 2;
  const pairLeft = singleFirst ? left + singleW + gap : left;
  const pairTop = y + (h - pairH) / 2;
  const first = { x: pairLeft, y: pairTop, width: pairW, height: pairW * a };
  const second = { x: pairLeft, y: pairTop + pairW * a + gap, width: pairW, height: pairW * b };
  const alone = { x: singleFirst ? left : left + pairW + gap, y: y + (h - singleH) / 2, width: singleW, height: singleH };
  return { rects: singleFirst ? [alone, first, second] : [first, second, alone], aligned: Math.abs(pairH - singleH) < 0.5 };
}

export function layoutScanPage(sizes: ImageSize[], margin = PAGE_MARGIN, gap = IMAGE_GAP, orientation: PhotoPDFOptions["orientation"] = "auto"): PageLayout {
  if (!Number.isFinite(margin) || margin < 0 || margin > 30) throw new Error("Escolha uma margem entre 0 e 30 mm.");
  if (!sizes.length) return { orientation: "portrait", width: A4_SHORT, height: A4_LONG, rects: [] };
  if (sizes.length === 1) {
    const first = sizes[0];
    if (!first) throw new Error("Adicione uma foto.");
    const landscape = orientation === "landscape";
    const width = landscape ? A4_LONG : A4_SHORT;
    const height = landscape ? A4_SHORT : A4_LONG;
    return {
      orientation: landscape ? "landscape" : "portrait",
      width,
      height,
      rects: [fitBox(first, margin, margin, width - 2 * margin, height - 2 * margin)],
    };
  }
  const orientations: { orientation: PageOrientation; width: number; height: number }[] = [
    { orientation: "portrait", width: A4_SHORT, height: A4_LONG },
    { orientation: "landscape", width: A4_LONG, height: A4_SHORT },
  ];
  let best: PageLayout | null = null;
  let bestScore = -1;
  for (const page of orientations) {
    if (orientation !== "auto" && page.orientation !== orientation) continue;
    const w = page.width - 2 * margin;
    const h = page.height - 2 * margin;
    const candidates: Candidate[] = [
      { rects: placeVertical(sizes, margin, margin, w, h, gap), aligned: true },
      { rects: placeHorizontal(sizes, margin, margin, w, h, gap), aligned: true },
    ];
    if (sizes.length === 3) {
      const triple = sizes as Triple;
      for (const singleFirst of [false, true]) for (const justified of [true, false]) {
        candidates.push(
          splitRowsThree(triple, singleFirst, justified, margin, margin, w, h, gap),
          splitColsThree(triple, singleFirst, justified, margin, margin, w, h, gap),
        );
      }
    }
    for (const candidate of candidates) {
      const score = layoutScore(candidate, page.orientation);
      if (score > bestScore) {
        bestScore = score;
        best = { ...page, rects: candidate.rects };
      }
    }
  }
  if (!best) throw new Error("Não foi possível organizar as fotos.");
  return best;
}
