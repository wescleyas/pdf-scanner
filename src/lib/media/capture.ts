import { loadImage, type ScanPage } from "@/lib/scanner/document";
export type CaptureMode = "photo" | "duplex";
export type CaptureOrientation = "portrait" | "landscape";
export const captureTitles: Record<CaptureMode, string> = {
  photo: "Foto 3 × 4",
  duplex: "Frente e verso",
};
export function captureLabel(mode: CaptureMode, index: number) {
  return mode === "photo"
    ? `Foto 3 × 4 ${index + 1}`
    : index % 2 === 0
      ? `Frente ${Math.floor(index / 2) + 1}`
      : `Verso ${Math.floor(index / 2) + 1}`;
}
export function canExportCapture(mode: CaptureMode, pages: number) {
  return pages > 0 && (mode === "photo" || pages % 2 === 0);
}
export function capturePairLayout(orientation: CaptureOrientation) {
  return orientation === "portrait"
    ? [{ x: 10, y: 10, width: 190, height: 136 }, { x: 10, y: 151, width: 190, height: 136 }]
    : [{ x: 10, y: 10, width: 136, height: 190 }, { x: 151, y: 10, width: 136, height: 190 }];
}
type Size = { width: number; height: number };
/** Above this ratio between the two sides, matching them trims edges instead of reshaping. */
export const CAPTURE_RESHAPE_LIMIT = 1.3;
/**
 * Both sides of one document are physically the same size, so they share one shape:
 * the verso is turned when it was photographed sideways and both take the mean proportion.
 */
export function capturePairFit(front: Size, back: Size) {
  const frontAspect = front.width / front.height, backAspect = back.width / back.height;
  const distance = (value: number) => Math.abs(Math.log(frontAspect / value));
  const rotateBack = distance(1 / backAspect) < distance(backAspect) - 1e-9;
  const turned = rotateBack ? 1 / backAspect : backAspect;
  const aspect = Math.sqrt(frontAspect * turned);
  const trim = Math.max(frontAspect, turned) / Math.min(frontAspect, turned) > CAPTURE_RESHAPE_LIMIT;
  return { aspect, rotateBack, trim };
}
/** Two equal boxes of the shared proportion, each anchored towards the central gap. */
export function capturePairBoxes(orientation: CaptureOrientation, aspect: number) {
  return capturePairLayout(orientation).map((slot, side) => {
    const width = Math.min(slot.width, slot.height * aspect), height = width / aspect;
    const x = orientation === "landscape" ? (side === 0 ? slot.x + slot.width - width : slot.x) : slot.x + (slot.width - width) / 2;
    const y = orientation === "portrait" ? (side === 0 ? slot.y + slot.height - height : slot.y) : slot.y + (slot.height - height) / 2;
    return { x, y, width, height };
  });
}
function fittedSide(image: HTMLImageElement, source: string, aspect: number, rotate: boolean, trim: boolean) {
  if (!rotate && !trim) return source;
  let width = rotate ? image.height : image.width, height = rotate ? image.width : image.height;
  if (trim) {
    if (width / height > aspect) width = Math.round(height * aspect);
    else height = Math.round(width / aspect);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return source;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.translate(width / 2, height / 2);
  if (rotate) context.rotate(Math.PI / 2);
  context.drawImage(image, -image.width / 2, -image.height / 2);
  return canvas.toDataURL("image/jpeg", 0.92);
}
export async function capturePDF(pages: ScanPage[], mode: CaptureMode, orientation: CaptureOrientation) {
  if (!canExportCapture(mode, pages.length)) throw new Error("Complete a frente e o verso.");
  if (mode === "photo") return (await import("@/lib/scanner/pdf")).generatePDF(pages);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation, unit: "mm", format: "a4", compress: true });
  for (let index = 0; index < pages.length; index += 2) {
    if (index) pdf.addPage("a4", orientation);
    const front = pages[index], back = pages[index + 1];
    if (!front || !back) continue;
    const images = [await loadImage(front.image), await loadImage(back.image)] as const;
    const fit = capturePairFit(images[0], images[1]);
    const boxes = capturePairBoxes(orientation, fit.aspect);
    [front, back].forEach((page, side) => {
      const image = images[side], box = boxes[side];
      if (!image || !box) return;
      const data = fittedSide(image, page.image, fit.aspect, side === 1 && fit.rotateBack, fit.trim);
      pdf.addImage(data, "JPEG", box.x, box.y, box.width, box.height, undefined, "FAST");
    });
  }
  return pdf.output("blob");
}
