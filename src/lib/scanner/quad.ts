import type { Point } from "./document";
export type Segment = { x1: number; y1: number; x2: number; y2: number };
type Line = { a: number; b: number; c: number; angle: number; length: number; mid: Point };
// Corners hugging the photo frame usually mean the table or floor was found, not the paper.
export function touchesFrame(points: Point[], margin = 0.02) {
  const onEdge = (p: Point) => p.x < margin || p.y < margin || p.x > 1 - margin || p.y > 1 - margin;
  return points.some(onEdge);
}
export function orderCorners(points: Point[]): Point[] | null {
  if (points.length !== 4 || points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
  const center = points.reduce((sum, p) => ({ x: sum.x + p.x / 4, y: sum.y + p.y / 4 }), { x: 0, y: 0 });
  const ordered = [...points].sort((a, b) => Math.atan2(a.y - center.y, a.x - center.x) - Math.atan2(b.y - center.y, b.x - center.x));
  const first = ordered.reduce((best, p, i) => {
    const current = ordered[best];
    return current && (p.x + p.y < current.x + current.y || (p.x + p.y === current.x + current.y && p.y < current.y)) ? i : best;
  }, 0);
  const result = [...ordered.slice(first), ...ordered.slice(0, first)];
  return isConvex(result) ? result : null;
}
/** Keep the user's corner order; crossing corners must never silently flip the document. */
export function validCropQuad(points: Point[]) {
  return points.length === 4 && points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) && isConvex(points) && polygonArea(points) >= 0.0001;
}
export function perspectiveSize(points: Point[], imageWidth: number, imageHeight: number) {
  if (!validCropQuad(points)) throw new Error("Ajuste os quatro cantos sem cruzar as bordas.");
  const [tl, tr, br, bl] = points;
  if (!tl || !tr || !br || !bl) throw new Error("Selecione as quatro quinas.");
  const distance = (a: Point, b: Point) => Math.hypot((a.x - b.x) * imageWidth, (a.y - b.y) * imageHeight);
  const width = Math.round(Math.max(distance(tl, tr), distance(bl, br)));
  const height = Math.round(Math.max(distance(tl, bl), distance(tr, br)));
  if (width < 20 || height < 20) throw new Error("A área de recorte é muito pequena.");
  return { width, height };
}
export function polygonArea(points: Point[]) {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    sum += p.x * q.y - q.x * p.y;
  });
  return Math.abs(sum) / 2;
}
export function isConvex(points: Point[]) {
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], c = points[(i + 2) % points.length];
    if (!a || !b || !c) return false;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}
function toLine(s: Segment): Line {
  const a = s.y2 - s.y1, b = s.x1 - s.x2;
  const length = Math.hypot(a, b);
  return {
    a: a / length,
    b: b / length,
    c: -(a * s.x1 + b * s.y1) / length,
    angle: Math.atan2(s.y2 - s.y1, s.x2 - s.x1),
    length,
    mid: { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 },
  };
}
function intersect(l: Line, m: Line): Point | null {
  const det = l.a * m.b - m.a * l.b;
  if (Math.abs(det) < 1e-6) return null;
  return { x: (l.b * m.c - m.b * l.c) / det, y: (m.a * l.c - l.a * m.c) / det };
}
// Keeps the longest line among nearly identical ones (same direction, a few pixels apart).
function dedupe(lines: Line[], minDistance: number) {
  const kept: Line[] = [];
  for (const line of [...lines].sort((p, q) => q.length - p.length)) {
    const duplicate = kept.some((k) => {
      const da = Math.abs(Math.sin(k.angle - line.angle));
      return da < 0.09 && Math.abs(k.a * line.mid.x + k.b * line.mid.y + k.c) < minDistance;
    });
    if (!duplicate) kept.push(line);
  }
  return kept;
}
/**
 * Builds document candidates from straight line segments (pixel coordinates): two mostly
 * horizontal lines and two mostly vertical lines whose intersections form a convex quad.
 * Corners are returned normalised to 0..1.
 */
export function quadsFromSegments(segments: Segment[], width: number, height: number, perGroup = 8) {
  const lines = segments.map(toLine).filter((l) => l.length > 0);
  const horizontal = (l: Line) => Math.abs(Math.cos(l.angle)) >= Math.SQRT1_2;
  const minDistance = Math.min(width, height) * 0.03;
  const hs = dedupe(lines.filter(horizontal), minDistance).slice(0, perGroup);
  const vs = dedupe(lines.filter((l) => !horizontal(l)), minDistance).slice(0, perGroup);
  const quads: Point[][] = [];
  for (let i = 0; i < hs.length; i++)
    for (let j = i + 1; j < hs.length; j++)
      for (let k = 0; k < vs.length; k++)
        for (let m = k + 1; m < vs.length; m++) {
          const [h1, h2, v1, v2] = [hs[i], hs[j], vs[k], vs[m]];
          if (!h1 || !h2 || !v1 || !v2) continue;
          const corners = [intersect(h1, v1), intersect(h1, v2), intersect(h2, v2), intersect(h2, v1)];
          if (corners.some((c) => !c)) continue;
          const normalised = (corners as Point[]).map((c) => ({ x: c.x / width, y: c.y / height }));
          const ordered = orderCorners(normalised);
          if (!ordered || !isConvex(ordered)) continue;
          if (ordered.some((p) => p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1)) continue;
          quads.push(ordered);
        }
  return quads;
}
