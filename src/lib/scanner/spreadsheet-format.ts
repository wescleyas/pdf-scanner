import type { Border, Cell, Color, Fill, Font, Worksheet } from "exceljs";

export type SpreadsheetRGB = [number, number, number];
export type SpreadsheetCellFormat = {
  fillColor?: SpreadsheetRGB;
  textColor?: SpreadsheetRGB;
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
  font?: "helvetica" | "times" | "courier";
  halign?: "left" | "center" | "right" | "justify";
  valign?: "top" | "middle" | "bottom";
  wrapText?: boolean;
  rotation?: number;
  lineColor?: SpreadsheetRGB;
  lineWidth?: { top: number; right: number; bottom: number; left: number };
};
export type SpreadsheetMerge = { row: number; col: number; rowSpan: number; colSpan: number };
export type SpreadsheetVisuals = {
  formats: (SpreadsheetCellFormat | null)[][];
  columnWidths: number[];
  rowHeights: number[];
  hasImages: boolean;
  /** Ranges of Excel's named tables, relative to the sheet's first used row and column. */
  tables?: SpreadsheetMerge[];
};
export type SpreadsheetFormatRequest = {
  name: string;
  startRow: number;
  startColumn: number;
  rowCount: number;
  columnCount: number;
};

const themeColours = ["FFFFFFFF", "FF000000", "FFEEECE1", "FF1F497D", "FF4F81BD", "FFC0504D", "FF9BBB59", "FF8064A2", "FF4BACC6", "FFF79646"];
function channel(value: number) { return Math.max(0, Math.min(255, Math.round(value))); }
function tint([r, g, b]: SpreadsheetRGB, amount = 0): SpreadsheetRGB {
  return amount < 0
    ? [channel(r * (1 + amount)), channel(g * (1 + amount)), channel(b * (1 + amount))]
    : [channel(r + (255 - r) * amount), channel(g + (255 - g) * amount), channel(b + (255 - b) * amount)];
}
function rgb(color?: Partial<Color>): SpreadsheetRGB | undefined {
  if (!color) return undefined;
  const value = color.argb ?? (color.theme !== undefined ? themeColours[color.theme] : undefined);
  if (!value || !/^(?:[0-9a-f]{8}|[0-9a-f]{6})$/i.test(value)) return undefined;
  const hex = value.length === 8 ? value.slice(2) : value;
  const parsed: SpreadsheetRGB = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16)) as SpreadsheetRGB;
  return tint(parsed, (color as Partial<Color> & { tint?: number }).tint ?? 0);
}
function borderWidth(border?: Partial<Border>) {
  if (!border?.style) return 0;
  if (["medium", "mediumDashed", "mediumDashDot", "mediumDashDotDot", "double"].includes(border.style)) return 0.8;
  if (border.style === "thick") return 1.2;
  if (["hair", "dotted"].includes(border.style)) return 0.2;
  return 0.4;
}
function fontName(font: Partial<Font>): NonNullable<SpreadsheetCellFormat["font"]> {
  const name = font.name?.toLowerCase() ?? "";
  if (name.includes("times") || name.includes("georgia") || name.includes("serif")) return "times";
  if (name.includes("courier") || name.includes("mono")) return "courier";
  return "helvetica";
}
function cellFormat(cell: Cell): SpreadsheetCellFormat | null {
  const font = cell.font ?? {};
  const alignment = cell.alignment ?? {};
  const fill = cell.fill as Fill | undefined;
  const fillColor = fill?.type === "pattern" && fill.pattern !== "none"
    ? rgb(fill.fgColor)
    : fill?.type === "gradient" ? rgb(fill.stops[0]?.color) : undefined;
  const textColor = rgb(font.color);
  const borders = [cell.border?.top, cell.border?.right, cell.border?.bottom, cell.border?.left];
  const widths = borders.map(borderWidth) as [number, number, number, number];
  const borderColour = borders.map((border) => rgb(border?.color)).find((color) => color !== undefined);
  const horizontal = alignment.horizontal === "centerContinuous" ? "center" : alignment.horizontal === "distributed" ? "justify" : alignment.horizontal;
  const numeric = typeof cell.value === "number" || cell.value instanceof Date || (typeof cell.value === "object" && cell.value !== null && "result" in cell.value && typeof cell.value.result === "number");
  const halign = horizontal === "left" || horizontal === "center" || horizontal === "right" || horizontal === "justify" ? horizontal : numeric ? "right" : undefined;
  const valign = alignment.vertical === "top" || alignment.vertical === "middle" || alignment.vertical === "bottom" ? alignment.vertical : undefined;
  const format: SpreadsheetCellFormat = {
    ...(fillColor ? { fillColor } : {}),
    ...(textColor ? { textColor } : {}),
    ...(font.bold ? { bold: true } : {}),
    ...(font.italic ? { italic: true } : {}),
    ...(font.size ? { fontSize: Math.max(6, Math.min(36, font.size)) } : {}),
    ...(font.name ? { font: fontName(font) } : {}),
    ...(halign ? { halign } : {}),
    ...(valign ? { valign } : {}),
    ...(alignment.wrapText ? { wrapText: true } : {}),
    ...(typeof alignment.textRotation === "number" ? { rotation: alignment.textRotation } : {}),
    ...(borderColour ? { lineColor: borderColour } : {}),
    ...(widths.some(Boolean) ? { lineWidth: { top: widths[0], right: widths[1], bottom: widths[2], left: widths[3] } } : {}),
  };
  return Object.keys(format).length ? format : null;
}
function namedTables(sheet: Worksheet): string[] {
  const tables = (sheet as unknown as { tables?: Record<string, { model?: { tableRef?: string }; table?: { tableRef?: string } }> }).tables ?? {};
  return Object.values(tables).flatMap((table) => { const ref = table.model?.tableRef ?? table.table?.tableRef; return ref ? [ref] : []; });
}
function visualsFor(sheet: Worksheet, request: SpreadsheetFormatRequest): SpreadsheetVisuals {
  const formats = Array.from({ length: request.rowCount }, (_, row) =>
    Array.from({ length: request.columnCount }, (_, column) =>
      cellFormat(sheet.getRow(request.startRow + row + 1).getCell(request.startColumn + column + 1))));
  const columnWidths = Array.from({ length: request.columnCount }, (_, column) => sheet.getColumn(request.startColumn + column + 1).width ?? sheet.properties.defaultColWidth ?? 8.43);
  const rowHeights = Array.from({ length: request.rowCount }, (_, row) => sheet.getRow(request.startRow + row + 1).height ?? sheet.properties.defaultRowHeight ?? 15);
  const tables = namedTables(sheet).flatMap((ref) => {
    const match = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/i.exec(ref);
    if (!match) return [];
    const column = (letters: string) => [...letters.toUpperCase()].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;
    const row = Number(match[2]) - 1 - request.startRow, col = column(match[1]!) - request.startColumn;
    return [{ row, col, rowSpan: Number(match[4]) - Number(match[2]) + 1, colSpan: column(match[3]!) - column(match[1]!) + 1 }];
  });
  return { formats, columnWidths, rowHeights, hasImages: sheet.getImages().length > 0, ...(tables.length ? { tables } : {}) };
}

/** Browser-invoked XLSX style reader. Values and formatted numbers remain SheetJS's responsibility. */
export async function readExcelVisuals(bytes: ArrayBuffer, requests: SpreadsheetFormatRequest[]): Promise<Map<string, SpreadsheetVisuals>> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  // ExcelJS's browser bundle accepts ArrayBuffer; its public typing names Node's Buffer.
  const data = bytes as unknown as Parameters<typeof workbook.xlsx.load>[0];
  await workbook.xlsx.load(data);
  return new Map(requests.map((request) => {
    const sheet = workbook.getWorksheet(request.name);
    return [request.name, sheet ? visualsFor(sheet, request) : {
      formats: [], columnWidths: [], rowHeights: [], hasImages: false,
    }];
  }));
}
