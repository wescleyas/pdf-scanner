import { loadImage, type ScanPage } from "./document";
import { chunkScanPages, layoutScanPage, PAGE_MARGIN, IMAGE_GAP, type ImagesPerPage, type PhotoPDFOptions } from "./page-layout";
export async function generatePDF(pages: ScanPage[], perPage: ImagesPerPage = 1, options?: PhotoPDFOptions) {
  if (!pages.length) throw new Error("Adicione pelo menos uma página.");
  const { jsPDF } = await import("jspdf");
  const groups = chunkScanPages(pages, perPage);
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const group of groups) {
    const loaded = await Promise.all(group.map((page) => loadImage(page.image)));
    const layout = layoutScanPage(loaded.map((img) => ({ width: img.width, height: img.height })), options?.margin ?? PAGE_MARGIN, IMAGE_GAP, options?.orientation ?? "auto");
    if (!pdf) pdf = new jsPDF({ orientation: layout.orientation, unit: "mm", format: "a4", compress: true });
    else pdf.addPage("a4", layout.orientation);
    for (const [i, page] of group.entries()) {
      const rect = layout.rects[i];
      // Keep the reviewed JPEG bytes intact; grouping must not recompress them.
      if (rect) pdf.addImage(page.image, "JPEG", rect.x, rect.y, rect.width, rect.height, undefined, "NONE");
    }
  }
  if (!pdf) throw new Error("Adicione pelo menos uma página.");
  return pdf.output("blob");
}
