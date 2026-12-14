import type { jsPDF } from "jspdf";
import type { SpreadsheetSheet, SelectedSpreadsheetCell } from "./spreadsheet";

export type SpreadsheetLayout = ReturnType<typeof spreadsheetLayout>;
import { selectSpreadsheetTable } from "./spreadsheet";

/** Fixed Excel coordinates: no inferred padding, minimum column widths or expanded rows. */
export function spreadsheetLayout(sheet: SpreadsheetSheet, columns: number[]) {
  const original = sheet.original ?? sheet;
  // Treat the rectangle as one section so merges may cross the inferred header/body boundary.
  const table = selectSpreadsheetTable({ ...original, headerRows: original.headerRows ? [...original.headerRows, ...original.rows] : [original.headers, ...original.rows], rows: [] }, columns, false);
  const widths = columns.map((c) => {
    const chars = original.visual?.columnWidths[c] ?? 8.43;
    return (chars * 7 + 5) * 0.75;
  });
  const rows = [...table.headRows, ...table.body];
  const heights = rows.map((_, r) => original.visual?.rowHeights[r] ?? 15);
  const offsets = (sizes: number[]) => { const out = [0]; for (const size of sizes) out.push((out.at(-1) ?? 0) + size); return out; };
  return { rows, widths, heights, x: offsets(widths), y: offsets(heights) };
}

export function spreadsheetPlacement(width: number, height: number, contentWidth: number, contentHeight: number, horizontal: boolean, vertical: boolean) {
  return { x: horizontal ? Math.max(0, (width - contentWidth) / 2) : 0, y: vertical ? Math.max(0, (height - contentHeight) / 2) : 0 };
}

export type SpreadsheetBox = { width: number; height: number; labelWidth?: number; labelHeight?: number };
export type SpreadsheetPackedPage =
  | { alone: number }
  | { scale: number; items: { index: number; x: number; y: number }[] };
const PACK_FLOOR = 0.6, PACK_STEPS = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7];

/**
 * Groups tables on as few pages as possible with one shared scale, stacking them or placing them side by side.
 * Tables that cannot share a page legibly are returned as `alone` and keep their own fit and pagination.
 */
export function packSpreadsheetTables(boxes: SpreadsheetBox[], page: { width: number; height: number }, options: { onePage: boolean; centerH: boolean; centerV: boolean; gap?: number }): SpreadsheetPackedPage[] {
  const gap = options.gap ?? 18, eps = 0.01;
  const fits = boxes.map((box) => Math.min(1, page.width / box.width, options.onePage ? (page.height - (box.labelHeight ?? 0)) / box.height : 1));
  const shared = fits.filter((fit) => fit >= PACK_FLOOR);
  if (boxes.length < 2 || !shared.length) return boxes.map((_, index) => ({ alone: index }));
  const base = Math.min(...shared);
  type Shelf = { width: number; height: number; items: { index: number; x: number }[] };
  const arrange = (scale: number, sideBySide: boolean) => {
    const pages: ({ alone: number } | Shelf[])[] = [];
    let shelves: Shelf[] | null = null, used = 0;
    for (const [index, box] of boxes.entries()) {
      const width = Math.max(box.width * scale, box.labelWidth ?? 0), height = box.height * scale + (box.labelHeight ?? 0);
      if (width > page.width + eps || height > page.height + eps) { shelves = null; pages.push({ alone: index }); continue; }
      const last = shelves?.at(-1);
      if (sideBySide && last && last.width + gap + width <= page.width + eps && used - last.height + Math.max(last.height, height) <= page.height + eps) {
        used += Math.max(last.height, height) - last.height;
        last.items.push({ index, x: last.width + gap }); last.width += gap + width; last.height = Math.max(last.height, height);
      } else if (shelves && used + gap + height <= page.height + eps) {
        shelves.push({ width, height, items: [{ index, x: 0 }] }); used += gap + height;
      } else {
        shelves = [{ width, height, items: [{ index, x: 0 }] }]; used = height; pages.push(shelves);
      }
    }
    return pages;
  };
  let best: { pages: ReturnType<typeof arrange>; scale: number } | null = null;
  for (const step of PACK_STEPS) {
    const scale = base * step;
    if (step < 1 && scale < PACK_FLOOR) break;
    // Fewest pages first, then the largest scale, then plain stacking over side by side.
    for (const sideBySide of [false, true]) {
      const pages = arrange(scale, sideBySide);
      if (!best || pages.length < best.pages.length) best = { pages, scale };
    }
  }
  const chosen = best!;
  return chosen.pages.map((entry) => {
    if (!Array.isArray(entry)) return entry;
    const total = entry.reduce((sum, shelf) => sum + shelf.height, 0) + gap * (entry.length - 1);
    let y = options.centerV ? Math.max(0, (page.height - total) / 2) : 0;
    const items: { index: number; x: number; y: number }[] = [];
    for (const shelf of entry) {
      const left = options.centerH ? Math.max(0, (page.width - shelf.width) / 2) : 0;
      for (const item of shelf.items) items.push({ index: item.index, x: left + item.x, y });
      y += shelf.height + gap;
    }
    return { scale: chosen.scale, items };
  });
}

/** Draws a whole table at a fixed position and scale; used when several tables share a page. */
export function drawSpreadsheetBlock(pdf: jsPDF, layout: SpreadsheetLayout, left: number, top: number, scale: number) {
  for (const [r, row] of layout.rows.entries()) for (const [c, cell] of row.entries()) {
    if (cell.covered) continue;
    const y = layout.y[r] ?? 0, bottom = layout.y[r + cell.rowSpan] ?? y, x = layout.x[c] ?? 0, right = layout.x[c + cell.colSpan] ?? x;
    drawCell(pdf, cell, left + x * scale, top + y * scale, (right - x) * scale, (bottom - y) * scale, scale);
  }
}

export function drawSpreadsheetLayout(pdf: jsPDF, layout: SpreadsheetLayout, bounds: { left: number; top: number; width: number; height: number; onePage: boolean; centerH: boolean; centerV: boolean }) {
  const totalWidth = layout.x.at(-1) ?? 1, totalHeight = layout.y.at(-1) ?? 1;
  const scale = Math.min(1, bounds.width / totalWidth, bounds.onePage ? bounds.height / totalHeight : 1);
  const pageSpan = bounds.height / scale;
  let start = 0;
  while (start < totalHeight) {
    let end = Math.min(totalHeight, start + pageSpan);
    if (end < totalHeight) {
      end = layout.y.filter((y) => y > start && y <= end).at(-1) ?? end;
      // Keep vertical merges on a single page whenever their original height fits.
      for (const [r, row] of layout.rows.entries()) for (const cell of row) {
        if (cell.covered || cell.rowSpan < 2) continue;
        const top = layout.y[r] ?? 0, bottom = layout.y[r + cell.rowSpan] ?? top;
        if (top > start && top < end && bottom > end && bottom - top <= pageSpan) end = top;
      }
    }
    const offset = spreadsheetPlacement(bounds.width, bounds.height, totalWidth * scale, (end - start) * scale, bounds.centerH, bounds.centerV);
    pdf.saveGraphicsState();
    pdf.rect(bounds.left, bounds.top, bounds.width, bounds.height, null); pdf.clip(); pdf.discardPath();
    for (const [r, row] of layout.rows.entries()) for (const [c, cell] of row.entries()) {
      if (cell.covered) continue;
      const top = layout.y[r] ?? 0, bottom = layout.y[r + cell.rowSpan] ?? top;
      if (bottom <= start || top >= end) continue;
      const left = layout.x[c] ?? 0, right = layout.x[c + cell.colSpan] ?? left;
      drawCell(pdf, cell, bounds.left + offset.x + left * scale, bounds.top + offset.y + (top - start) * scale, (right - left) * scale, (bottom - top) * scale, scale);
    }
    pdf.restoreGraphicsState();
    start = end;
    if (start < totalHeight) pdf.addPage();
  }
}

function drawCell(pdf: jsPDF, cell: SelectedSpreadsheetCell, x: number, y: number, w: number, h: number, scale: number) {
  const f = cell.format;
  if (f?.fillColor) { pdf.setFillColor(...f.fillColor); pdf.rect(x, y, w, h, "F"); }
  const sides = [[x, y, x + w, y, f?.lineWidth?.top], [x + w, y, x + w, y + h, f?.lineWidth?.right], [x, y + h, x + w, y + h, f?.lineWidth?.bottom], [x, y, x, y + h, f?.lineWidth?.left]];
  pdf.setDrawColor(...(f?.lineColor ?? [0, 0, 0]));
  for (const side of sides) {
    const [a, b, c, d, weight] = side;
    if (weight && a !== undefined && b !== undefined && c !== undefined && d !== undefined) { pdf.setLineWidth(weight * scale); pdf.line(a, b, c, d); }
  }
  const content = cellText(cell.content);
  if (!content || !w || !h) return;
  pdf.saveGraphicsState(); pdf.rect(x, y, w, h, null); pdf.clip(); pdf.discardPath();
  const size = (f?.fontSize ?? 11) * scale, pad = 1.5 * scale;
  pdf.setFont(f?.font ?? "helvetica", f?.bold ? (f.italic ? "bolditalic" : "bold") : f?.italic ? "italic" : "normal");
  pdf.setFontSize(size); pdf.setTextColor(...(f?.textColor ?? [0, 0, 0]));
  const lines: string[] = f?.wrapText ? pdf.splitTextToSize(content, Math.max(1, w - pad * 2)) : content.split("\n");
  const textHeight = lines.length * size * 1.15;
  const vertical = f?.valign ?? "bottom";
  // Text taller than its cell starts at the top, so its first lines are never clipped away.
  const baseline = vertical === "top" || textHeight > h - pad * 2 ? y + pad + size : vertical === "middle" ? y + (h - textHeight) / 2 + size : y + h - pad - textHeight + size;
  const align = f?.halign === "center" || f?.halign === "right" ? f.halign : "left";
  const anchor = align === "center" ? x + w / 2 : align === "right" ? x + w - pad : x + pad;
  pdf.text(lines, anchor, baseline, { align, lineHeightFactor: 1.15, ...(f?.rotation ? { angle: f.rotation } : {}) });
  pdf.restoreGraphicsState();
}

/** Excel never shows padding after the text: remove it from every line and drop the blank lines it leaves. */
export function cellText(content: string) {
  return content.split(/\r?\n/).map((line) => line.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");
}
