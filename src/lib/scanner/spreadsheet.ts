import type { CellDef, Styles } from "jspdf-autotable";
import type { SpreadsheetCellFormat, SpreadsheetMerge, SpreadsheetRGB, SpreadsheetVisuals } from "./spreadsheet-format";

export type SpreadsheetSheet = {
  name: string;
  headers: string[];
  rows: string[][];
  visual?: SpreadsheetVisuals;
  merges?: SpreadsheetMerge[];
  /** Title and introduction rows found above the column header; printed across the table's full width. */
  titles?: SpreadsheetTitle[];
  /** Names shown in the column picker when they differ from the printed header. */
  labels?: string[];
  /** Original multi-row header, retained when a merge crosses the column-label row. */
  headerRows?: string[][];
  origin?: { row: number; column: number };
  range?: string;
  /** Unmodified cell rectangle, including introduction rows and blank cells, for faithful export. */
  original?: SpreadsheetSheet;
};
export type SpreadsheetTitle = { text: string; format: SpreadsheetCellFormat | null; height: number };
export type SpreadsheetOptions = {
  orientation: "auto" | "portrait" | "landscape";
  paper: "a4" | "letter";
  margin: "normal" | "narrow";
  onePage: boolean;
  skipEmpty: boolean;
  numbering: boolean;
  headings: boolean;
  centerH: boolean;
  centerV: boolean;
};
/** Parts sharing a `group` (one sheet tab) are packed together on as few pages as possible. */
export type SpreadsheetPart = { sheet: SpreadsheetSheet; columns: number[]; heading?: string; group?: string | number };
export type SelectedSpreadsheetCell = {
  content: string;
  format: SpreadsheetCellFormat | null;
  colSpan: number;
  rowSpan: number;
  covered: boolean;
};
export type SelectedSpreadsheetTable = {
  headers: string[];
  rows: string[][];
  head: SelectedSpreadsheetCell[];
  headRows: SelectedSpreadsheetCell[][];
  body: SelectedSpreadsheetCell[][];
  columnWidths: number[];
  rowHeights: number[];
};
export const defaultSpreadsheetOptions: SpreadsheetOptions = {
  orientation: "auto", paper: "a4", margin: "normal", onePage: true,
  skipEmpty: false, numbering: false, headings: false, centerH: false, centerV: false,
};

const isBlank = (value?: string) => !(value ?? "").trim();
const looksNumeric = (value: string) => /\d/.test(value) && !/[A-Za-zÀ-ÿ]{3,}/.test(value);
const isPlain = (colour?: SpreadsheetRGB) => !colour || colour.every((channel) => channel > 250);
function columnName(index: number) {
  let n = index + 1, name = "";
  while (n > 0) { name = String.fromCharCode(65 + (n - 1) % 26) + name; n = Math.floor((n - 1) / 26); }
  return name;
}

type Range = { r0: number; r1: number; c0: number; c1: number };
const sameColumns = (a: Range, b: Range) => a.c0 <= b.c1 && b.c0 <= a.c1;
const touches = (a: Range, b: Range) => sameColumns(a, b) && a.r0 <= b.r1 && b.r0 <= a.r1;
const union = (a: Range, b: Range): Range => ({ r0: Math.min(a.r0, b.r0), r1: Math.max(a.r1, b.r1), c0: Math.min(a.c0, b.c0), c1: Math.max(a.c1, b.c1) });

/**
 * Recognises the tables of one sheet from its values and formatting together.
 * Cells joined by content, borders, fills, merges or an Excel named table form one block; a title, subtitle,
 * totals or notes one blank row away join the table they belong to. Leading title rows leave the column header.
 */
export function spreadsheetTables(sheet: SpreadsheetSheet): SpreadsheetSheet[] {
  const grid = [sheet.headers.map((header) => /^Coluna [A-Z]+$/.test(header) ? "" : header), ...sheet.rows];
  const height = grid.length;
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  if (!width) return [sheet];
  const formats = sheet.visual?.formats;
  const value = (r: number, c: number) => (grid[r]?.[c] ?? "").trim();
  // 0 empty, 1 formatting only, 2 content (a value or the area of a merge that holds one)
  const cells = new Uint8Array(height * width);
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    if (value(r, c)) { cells[r * width + c] = 2; continue; }
    const format = formats?.[r]?.[c];
    const sides = format?.lineWidth ? Object.values(format.lineWidth).filter(Boolean).length : 0;
    // One border side usually belongs to the neighbouring table, so it does not bridge a blank column.
    if (format && (!isPlain(format.fillColor) || sides >= 2)) cells[r * width + c] = 1;
  }
  const paint = (area: SpreadsheetMerge, state: number) => {
    for (let r = Math.max(0, area.row); r < Math.min(height, area.row + area.rowSpan); r++)
      for (let c = Math.max(0, area.col); c < Math.min(width, area.col + area.colSpan); c++)
        cells[r * width + c] = Math.max(cells[r * width + c] ?? 0, state);
  };
  for (const merge of sheet.merges ?? []) if (value(merge.row, merge.col)) paint(merge, 2);
  for (const named of sheet.visual?.tables ?? []) paint(named, 1);
  const filled = (r: number, range: Range) => {
    const found: number[] = [];
    for (let c = range.c0; c <= range.c1; c++) if (value(r, c)) found.push(c);
    return found;
  };
  const covered = (r: number, range: Range) => {
    let count = 0;
    for (let c = range.c0; c <= range.c1; c++) if (cells[r * width + c] === 2) count++;
    return count;
  };
  const numeric = (r: number, range: Range) => filled(r, range).some((c) => looksNumeric(value(r, c)));
  const emphasised = (r: number, c: number) => { const format = formats?.[r]?.[c]; return !!format && (!!format.bold || !isPlain(format.fillColor)); };

  let blocks: Range[] = [];
  const seen = new Uint8Array(height * width);
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start] || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let box: Range | undefined;
    let hasContent = false;
    while (stack.length) {
      const at = stack.pop();
      if (at === undefined) break;
      const r = Math.floor(at / width), c = at % width;
      hasContent ||= cells[at] === 2;
      box = box ? union(box, { r0: r, r1: r, c0: c, c1: c }) : { r0: r, r1: r, c0: c, c1: c };
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= height || nc >= width) continue;
        const next = nr * width + nc;
        if (cells[next] && !seen[next]) { seen[next] = 1; stack.push(next); }
      }
    }
    if (box && hasContent) blocks.push(box);
  }

  /** A header of names over its own data: a table by itself, never an attachment of a neighbour. */
  const tableLike = (range: Range) => {
    if (range.r1 === range.r0) return false;
    const head = filled(range.r0, range);
    if (head.length < 2 || head.some((c) => looksNumeric(value(range.r0, c)))) return false;
    const rows = Array.from({ length: range.r1 - range.r0 + 1 }, (_, i) => ({ r: range.r0 + i, at: filled(range.r0 + i, range) })).filter((row) => row.at.length);
    // "Cliente: | ACME" pairs, or a bold label beside a plain value, describe a table; they are not one.
    if (rows.every((row) => row.at.length <= 2)) {
      if (rows.some((row) => value(row.r, row.at[0]!).endsWith(":"))) return false;
      if (formats && rows.every((row) => row.at.length === 2 && emphasised(row.r, row.at[0]!) && !emphasised(row.r, row.at[1]!))) return false;
    }
    const next = filled(range.r0 + 1, range);
    if (formats && head.every((c) => emphasised(range.r0, c)) && next.length > 0 && !next.every((c) => emphasised(range.r0 + 1, c))) return true;
    for (let r = range.r0 + 1; r <= range.r1; r++) if (numeric(r, range)) return true;
    return false;
  };
  /** Titles, subtitles, labelled pairs, totals and notes: a few rows of one or two cells. */
  const small = (range: Range) => {
    if (range.r1 - range.r0 >= 6 || tableLike(range)) return false;
    for (let r = range.r0; r <= range.r1; r++) if (filled(r, range).length > 2) return false;
    return true;
  };
  for (let changed = true; changed;) {
    changed = false;
    blocks.sort((a, b) => a.r0 - b.r0 || a.c0 - b.c0);
    join: for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
      if (!touches(blocks[i]!, blocks[j]!)) continue;
      blocks[i] = union(blocks[i]!, blocks[j]!);
      blocks.splice(j, 1);
      changed = true;
      break join;
    }
    if (changed) continue;
    for (const block of blocks) {
      const shared = (other: Range) => Math.min(other.c1, block.c1) - Math.max(other.c0, block.c0);
      // At most one blank row may separate a table from what belongs to it.
      const neighbour = (above: boolean) => blocks
        .filter((other) => other !== block && sameColumns(other, block) && (above ? other.r1 < block.r0 && block.r0 - other.r1 <= 2 : other.r0 > block.r1 && other.r0 - block.r1 <= 2))
        .sort((a, b) => shared(b) - shared(a))[0];
      const above = neighbour(true), below = neighbour(false);
      const tiny = small(block), continues = numeric(block.r0, block);
      const up = above && above.c0 <= block.c0 && above.c1 >= block.c1 && !tableLike(block) && (continues || tiny) && (tiny || (above.c0 === block.c0 && above.c1 === block.c1)) ? above : undefined;
      // A shared sheet-wide heading must not bridge independent side-by-side tables.
      const down = below && tiny && below.c0 <= block.c0 && below.c1 >= block.c1 ? below : undefined;
      const target = up && continues ? up : down ?? up;
      if (!target) continue;
      blocks = blocks.filter((other) => other !== block && other !== target).concat(union(target, block));
      changed = true;
      break;
    }
  }
  if (!blocks.length) return [sheet];

  const tables = blocks.map((block, index): SpreadsheetSheet => {
    const { r1, c0, c1 } = block;
    let most = 0;
    for (let r = block.r0; r <= r1; r++) most = Math.max(most, covered(r, block));
    const limit = Math.min(r1, block.r0 + 7);
    // Labels can sit below metadata while a side label spans the entire header.
    const headerFloor = (sheet.merges ?? []).reduce((floor, merge) => merge.row === block.r0 && merge.rowSpan > 1 && merge.row + merge.rowSpan - 1 <= limit ? Math.max(floor, merge.row + merge.rowSpan - 1) : floor, block.r0);
    // Narrow rows above a blank row, over a wider table, are all introduction.
    let from = block.r0;
    for (let r = block.r0 + 1; r < limit; r++) {
      if (filled(r, block).length) continue;
      let narrow = true, wider = false;
      for (let before = block.r0; before < r; before++) if (filled(before, block).length > 2) narrow = false;
      for (let after = r + 1; after <= r1; after++) if (covered(after, block) > 2) wider = true;
      if (narrow && wider) from = r + 1;
    }
    let head = -1;
    const titles: SpreadsheetTitle[] = [];
    if (c1 > c0) for (let r = block.r0; r <= limit; r++) {
      const row = filled(r, block);
      if (!row.length) continue;
      if (r >= Math.max(from, headerFloor) && row.length > 1 && covered(r, block) >= Math.max(2, most * 0.6)) { head = r; break; }
      titles.push({ text: row.map((c) => value(r, c)).join(" "), format: formats?.[r]?.[row[0]!] ?? null, height: sheet.visual?.rowHeights[r] ?? 0 });
    }
    if (head < 0) { head = block.r0; titles.length = 0; }
    const structuredHeader = (sheet.merges ?? []).some((merge) => merge.row >= block.r0 && merge.row < head && merge.row + merge.rowSpan > head && merge.col >= c0 && merge.col + merge.colSpan - 1 <= c1);
    const start = structuredHeader ? block.r0 : head;
    if (structuredHeader) titles.length = 0;
    const cols = Array.from({ length: c1 - c0 + 1 }, (_, i) => c0 + i);
    const merges = (sheet.merges ?? [])
      .filter((merge) => merge.row >= start && merge.row + merge.rowSpan - 1 <= r1 && merge.col >= c0 && merge.col + merge.colSpan - 1 <= c1)
      .map((merge) => ({ ...merge, row: merge.row - start, col: merge.col - c0 }));
    const headers = cols.map((c) => {
      const spanning = (sheet.merges ?? []).find((merge) => merge.row < head && merge.row + merge.rowSpan > head && merge.col <= c && merge.col + merge.colSpan > c);
      return value(head, c) || (spanning ? value(spanning.row, spanning.col) : "") || `Coluna ${columnName(c + (sheet.origin?.column ?? 0))}`;
    });
    // A grouped header ("Vendas" over "Jan" and "Fev") names each of its columns in the picker.
    const labels = [...headers];
    const nextIsSubheader = head < r1 && filled(head + 1, block).length > 0 && !numeric(head + 1, block);
    for (const merge of merges) {
      const group = headers[merge.col];
      if (merge.row !== head - start || merge.colSpan < 2 || !group || !value(head, c0 + merge.col)) continue;
      for (let i = 0; i < merge.colSpan; i++) {
        const below = merge.rowSpan === 1 && nextIsSubheader ? value(head + 1, c0 + merge.col + i) : "";
        labels[merge.col + i] = below && !looksNumeric(below) ? `${group} · ${below}` : `${group} (${i + 1})`;
      }
    }
    const visual = sheet.visual;
    const origin = { row: (sheet.origin?.row ?? 0) + block.r0, column: (sheet.origin?.column ?? 0) + c0 };
    return {
      name: titles[0]?.text.slice(0, 60) ?? (blocks.length === 1 ? sheet.name : `Tabela ${index + 1}`),
      headers,
      rows: grid.slice(head + 1, r1 + 1).map((row) => cols.map((c) => row[c] ?? "")),
      origin,
      range: `${columnName(origin.column)}${origin.row + 1}:${columnName((sheet.origin?.column ?? 0) + c1)}${(sheet.origin?.row ?? 0) + r1 + 1}`,
      original: {
        name: sheet.name,
        headers: cols.map((c) => grid[block.r0]?.[c] ?? ""),
        rows: grid.slice(block.r0 + 1, r1 + 1).map((row) => cols.map((c) => row[c] ?? "")),
        merges: (sheet.merges ?? []).filter((m) => m.row >= block.r0 && m.row + m.rowSpan <= r1 + 1 && m.col >= c0 && m.col + m.colSpan <= c1 + 1).map((m) => ({ ...m, row: m.row - block.r0, col: m.col - c0 })),
        ...(visual ? { visual: { formats: visual.formats.slice(block.r0, r1 + 1).map((row) => cols.map((c) => row[c] ?? null)), columnWidths: cols.map((c) => visual.columnWidths[c] ?? 8.43), rowHeights: visual.rowHeights.slice(block.r0, r1 + 1), hasImages: visual.hasImages } } : {}),
      },
      ...(structuredHeader ? { headerRows: grid.slice(start, head + 1).map((row) => cols.map((c) => row[c] ?? "")) } : {}),
      ...(titles.length ? { titles } : {}),
      ...(labels.some((label, i) => label !== headers[i]) ? { labels } : {}),
      ...(visual ? { visual: {
        formats: visual.formats.slice(start, r1 + 1).map((row) => cols.map((c) => row[c] ?? null)),
        columnWidths: cols.map((c) => visual.columnWidths[c] ?? 0),
        rowHeights: visual.rowHeights.slice(start, r1 + 1),
        hasImages: visual.hasImages,
      } } : {}),
      ...(merges.length ? { merges } : {}),
    };
  });
  const only = blocks[0];
  if (!only) return [sheet];
  if (tables.length === 1 && !tables[0]?.titles && !tables[0]?.labels && only.r0 === 0 && only.c0 === 0 && only.c1 === sheet.headers.length - 1) return [sheet];
  return tables;
}

function estimatedWidth(content: string) {
  return Math.max(40, Math.min(180, content.length * 5 + 12));
}

/** Only called from a browser file action. Formatted cell values use cached formula results. */
export async function readSpreadsheet(file: File): Promise<SpreadsheetSheet[]> {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error("Escolha um arquivo .xlsx, .xls ou .csv.");
  const XLSX = await import("xlsx");
  const bytes = await file.arrayBuffer();
  const workbook = /\.csv$/i.test(file.name)
    ? XLSX.read(new TextDecoder("utf-8").decode(bytes), { type: "string", raw: true })
    : XLSX.read(bytes, { type: "array", cellStyles: true });
  const requests: { name: string; startRow: number; startColumn: number; rowCount: number; columnCount: number }[] = [];
  const sheets = workbook.SheetNames.map((name): SpreadsheetSheet => {
    const sheet = workbook.Sheets[name];
    const grid = sheet ? XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: "", blankrows: true }) : [];
    const first = grid.findIndex((row) => row.some((cell) => String(cell).trim()));
    if (first < 0 || !sheet) return { name, headers: [], rows: [] };
    const used = grid.slice(first);
    while (used.length > 1 && !used[used.length - 1]?.some((cell) => String(cell).trim())) used.pop();
    const width = used.reduce((max, row) => Math.max(max, row.length), 0);
    // Trailing padding is invisible in Excel but would wrap into blank lines and push the text out of its cell.
    const normalized = used.map((row) => Array.from({ length: width }, (_, i) => String(row[i] ?? "").replace(/\s+$/, "")));
    const range = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]) : { s: { r: first, c: 0 } };
    const headers = (normalized[0] ?? []).map((cell, i) => cell.trim() || `Coluna ${XLSX.utils.encode_col(range.s.c + i)}`);
    requests.push({ name, startRow: range.s.r + first, startColumn: range.s.c, rowCount: normalized.length, columnCount: width });
    const merges = (sheet["!merges"] ?? []).flatMap((merge) => {
      const row = merge.s.r - range.s.r - first;
      const col = merge.s.c - range.s.c;
      if (row < 0 || col < 0 || row >= normalized.length || col >= width) return [];
      return [{
        row, col,
        rowSpan: Math.min(merge.e.r - merge.s.r + 1, normalized.length - row),
        colSpan: Math.min(merge.e.c - merge.s.c + 1, width - col),
      }];
    }).filter((merge) => merge.rowSpan > 1 || merge.colSpan > 1);
    return { name, headers, rows: normalized.slice(1), origin: { row: range.s.r + first, column: range.s.c }, ...(merges.length ? { merges } : {}) };
  });
  if (!sheets.length) throw new Error("Nenhuma aba encontrada.");
  if (/\.xlsx$/i.test(file.name)) {
    const { readExcelVisuals } = await import("./spreadsheet-format");
    const visuals = await readExcelVisuals(bytes, requests);
    return sheets.map((sheet) => {
      const visual = visuals.get(sheet.name);
      return visual ? { ...sheet, visual } : sheet;
    });
  }
  return sheets;
}

export function selectSpreadsheetColumns(sheet: SpreadsheetSheet, columns: number[], skipEmpty: boolean) {
  if (columns.some((i) => !Number.isInteger(i) || i < 0 || i >= sheet.headers.length)) throw new Error("Coluna inválida.");
  const headers = columns.map((i) => sheet.headers[i] ?? "");
  const rows = sheet.rows.map((row) => columns.map((i) => row[i] ?? ""));
  return { headers, rows: skipEmpty ? rows.filter((row) => row.some((cell) => cell.trim())) : rows };
}

/** Selects values and their matching visual metadata, including only fully retained merges. */
export function selectSpreadsheetTable(sheet: SpreadsheetSheet, columns: number[], skipEmpty: boolean): SelectedSpreadsheetTable {
  const selected = selectSpreadsheetColumns(sheet, columns, skipEmpty);
  const headerGrid = sheet.headerRows ?? [sheet.headers];
  const headerCount = headerGrid.length;
  const sourceRows = sheet.rows.flatMap((row, index) =>
    !skipEmpty || columns.some((column) => (row[column] ?? "").trim()) ? [index] : []);
  const makeCell = (content: string, sourceRow: number, sourceColumn: number): SelectedSpreadsheetCell => ({
    content,
    format: sheet.visual?.formats[sourceRow]?.[sourceColumn] ?? null,
    colSpan: 1,
    rowSpan: 1,
    covered: false,
  });
  const headRows = headerGrid.map((row, sourceRow) => columns.map((column) => makeCell(/^Coluna [A-Z]+$/.test(row[column] ?? "") ? "" : row[column] ?? "", sourceRow, column)));
  const head = headRows.at(-1) ?? [];
  const body = sourceRows.map((sourceRow) => columns.map((column) => makeCell(sheet.rows[sourceRow]?.[column] ?? "", sourceRow + headerCount, column)));
  const outputRows = [...headRows, ...body];
  const rowPositions = new Map([...headerGrid.map((_, row) => row), ...sourceRows.map((row) => row + headerCount)].map((sourceRow, index) => [sourceRow, index]));
  const columnPositions = new Map(columns.map((sourceColumn, index) => [sourceColumn, index]));
  for (const merge of sheet.merges ?? []) {
    const rowIndices = Array.from({ length: merge.rowSpan }, (_, index) => merge.row + index);
    const columnIndices = Array.from({ length: merge.colSpan }, (_, index) => merge.col + index);
    const outputRowIndices = rowIndices.map((row) => rowPositions.get(row));
    const outputColumnIndices = columnIndices.map((column) => columnPositions.get(column));
    if (outputRowIndices.some((row) => row === undefined) || outputColumnIndices.some((column) => column === undefined)) continue;
    const rows = outputRowIndices as number[];
    const cols = outputColumnIndices as number[];
    // AutoTable cannot span from a repeated header into the body.
    if (merge.row < headerCount && merge.row + merge.rowSpan > headerCount) continue;
    if (!rows.every((row, index) => index === 0 || row === (rows[index - 1] ?? -2) + 1)) continue;
    if (!cols.every((column, index) => index === 0 || column === (cols[index - 1] ?? -2) + 1)) continue;
    const firstRow = rows[0], firstColumn = cols[0];
    if (firstRow === undefined || firstColumn === undefined) continue;
    const origin = outputRows[firstRow]?.[firstColumn];
    if (!origin) continue;
    origin.rowSpan = merge.rowSpan;
    origin.colSpan = merge.colSpan;
    for (const row of rows) for (const column of cols) {
      const cell = outputRows[row]?.[column];
      if (cell && cell !== origin) cell.covered = true;
    }
  }
  const columnWidths = columns.map((sourceColumn, index) => {
    const original = sheet.visual?.columnWidths[sourceColumn] ?? 0;
    if (original > 0) return original * 7;
    return estimatedWidth([selected.headers[index] ?? "", ...selected.rows.slice(0, 200).map((row) => row[index] ?? "")]
      .reduce((longest, value) => value.length > longest.length ? value : longest, ""));
  });
  const rowHeights = sourceRows.map((sourceRow) => sheet.visual?.rowHeights[sourceRow + headerCount] ?? 0);
  return { ...selected, head, headRows, body, columnWidths, rowHeights };
}

function pdfCellStyle(format: SpreadsheetCellFormat | null, fontSize: number, minCellHeight: number): Partial<Styles> {
  const fontStyle = format?.bold && format.italic ? "bolditalic" : format?.bold ? "bold" : format?.italic ? "italic" : "normal";
  return {
    font: format?.font ?? "helvetica",
    fontStyle,
    fontSize: Math.max(9, (format?.fontSize ?? 10) * fontSize / 10),
    ...(format?.fillColor ? { fillColor: format.fillColor } : {}),
    ...(format?.textColor ? { textColor: format.textColor } : {}),
    ...(format?.halign ? { halign: format.halign } : {}),
    ...(format?.valign ? { valign: format.valign } : {}),
    ...(format?.lineColor ? { lineColor: format.lineColor } : {}),
    ...(format?.lineWidth ? { lineWidth: format.lineWidth } : {}),
    ...(minCellHeight > 0 ? { minCellHeight: minCellHeight * fontSize / 10 } : {}),
  };
}

/** Fixed proportional columns and vertical wrapping: horizontal pagination is never used. */
export function spreadsheetPDF(sheet: SpreadsheetSheet, columns: number[], options: SpreadsheetOptions) {
  return spreadsheetDocumentPDF([{ sheet, columns }], options);
}

/** Writes every part that has columns, one table after another, into a single PDF. */
export async function spreadsheetDocumentPDF(parts: SpreadsheetPart[], options: SpreadsheetOptions) {
  const tables = parts.filter((part) => part.columns.length).map((part) => ({ ...part, table: selectSpreadsheetTable(part.sheet, part.columns, options.skipEmpty) }));
  if (!tables.length) throw new Error("Marque pelo menos uma coluna.");
  const { jsPDF } = await import("jspdf");
  const margin = options.margin === "normal" ? 36 : 18;
  const portraitWidth = options.paper === "a4" ? 595.28 : 612;
  const total = (values: number[]) => values.reduce((sum, n) => sum + n, 0);
  const orientation = options.orientation === "auto"
    ? (tables.every(({ table }) => total(table.columnWidths) <= portraitWidth - margin * 2) ? "portrait" : "landscape")
    : options.orientation;
  const create = () => new jsPDF({ orientation, unit: "pt", format: options.paper });
  let pdf = create();
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight();
  const minimum = 28;
  const named = options.headings && tables.length > 1;
  if (tables.every(({ sheet }) => sheet.visual)) {
    const { drawSpreadsheetBlock, drawSpreadsheetLayout, packSpreadsheetTables, spreadsheetLayout } = await import("./spreadsheet-layout");
    // Formatted XLSX uses fixed coordinates, never AutoTable's reflow or minimum column sizes.
    const layouts = tables.map(({ sheet, columns }) => spreadsheetLayout(sheet, columns));
    // Consecutive tables of the same tab share pages; anything else keeps one table per page.
    const groups: number[][] = [];
    for (const [i, part] of tables.entries()) {
      const previous = tables[i - 1];
      if (i > 0 && part.group !== undefined && previous?.group === part.group) groups.at(-1)!.push(i); else groups.push([i]);
    }
    const grouped = groups.some((group) => group.length > 1);
    // Shared pages trade part of the margin for room, keeping a comfortable border.
    const edge = grouped ? (options.margin === "normal" ? 24 : 14) : margin;
    const footer = options.numbering ? 14 : 0;
    const measure = new jsPDF({ unit: "pt", format: options.paper });
    measure.setFont("helvetica", "bold"); measure.setFontSize(12);
    const boxes = tables.map((part, i) => ({ width: layouts[i]!.x.at(-1) ?? 1, height: layouts[i]!.y.at(-1) ?? 1, ...(named && part.heading ? { labelWidth: measure.getTextWidth(part.heading), labelHeight: 22 } : {}) }));
    const paper = { portrait: [measure.internal.pageSize.getWidth(), measure.internal.pageSize.getHeight()], landscape: [measure.internal.pageSize.getHeight(), measure.internal.pageSize.getWidth()] } as const;
    const plan = (direction: "portrait" | "landscape") => groups.map((group) => packSpreadsheetTables(group.map((i) => boxes[i]!), { width: paper[direction][0] - edge * 2, height: paper[direction][1] - edge * 2 - footer }, options));
    const count = (direction: "portrait" | "landscape") => plan(direction).reduce((sum, pages) => sum + pages.length, 0);
    const natural = layouts.every((l) => (l.x.at(-1) ?? 0) <= portraitWidth - edge * 2) ? "portrait" : "landscape";
    const other = natural === "portrait" ? "landscape" : "portrait";
    // Automatic orientation turns the paper only when that groups the tables on fewer pages.
    const faithfulOrientation = options.orientation !== "auto" ? options.orientation : grouped && count(other) < count(natural) ? other : natural;
    pdf = new jsPDF({ orientation: faithfulOrientation, unit: "pt", format: options.paper });
    const label = (text: string, x: number, y: number) => { pdf.setFont("helvetica", "bold"); pdf.setFontSize(12); pdf.setTextColor(0, 0, 0); pdf.text(text, x, y + 12); };
    let first = true;
    for (const [g, packed] of plan(faithfulOrientation).entries()) for (const entry of packed) {
      if (!first) pdf.addPage();
      first = false;
      if ("alone" in entry) {
        const i = groups[g]![entry.alone]!, part = tables[i]!;
        let top = edge;
        if (named && part.heading) { label(part.heading, edge, top); top += 22; }
        drawSpreadsheetLayout(pdf, layouts[i]!, { left: edge, top, width: pdf.internal.pageSize.getWidth() - edge * 2, height: pdf.internal.pageSize.getHeight() - edge - top - footer, onePage: options.onePage, centerH: options.centerH, centerV: options.centerV });
        continue;
      }
      for (const item of entry.items) {
        const i = groups[g]![item.index]!, part = tables[i]!, box = boxes[i]!;
        if (box.labelHeight && part.heading) label(part.heading, edge + item.x, edge + item.y);
        drawSpreadsheetBlock(pdf, layouts[i]!, edge + item.x, edge + item.y + (box.labelHeight ?? 0), entry.scale);
      }
    }
    const pages = pdf.getNumberOfPages();
    if (options.numbering) for (let i = 1; i <= pages; i++) { pdf.setPage(i); pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(0, 0, 0); pdf.text(`${i} / ${pages}`, pdf.internal.pageSize.getWidth() / 2, pdf.internal.pageSize.getHeight() - edge / 2, { align: "center" }); }
    return { blob: pdf.output("blob"), pages };
  }
  // AutoTable is only needed for unformatted files; keep it out of formatted XLSX exports.
  const { autoTable } = await import("jspdf-autotable");
  const sized = tables.map((part) => {
    if (part.columns.length * minimum > width) throw new Error(`Colunas demais${tables.length > 1 && part.heading ? ` em ${part.heading}` : ""} para manter a leitura. Use Paisagem, margem Estreita ou marque menos colunas.`);
    const remaining = width - part.columns.length * minimum;
    const weight = total(part.table.columnWidths);
    return { ...part, widths: part.table.columnWidths.map((n) => minimum + remaining * n / weight) };
  });
  const pageBottoms = new Map<number, number>();
  function render(fontSize: number) {
    pageBottoms.clear();
    let y = margin;
    sized.forEach(({ sheet, table, widths, heading }, index) => {
      if (index > 0) {
        y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
        if (y > pageHeight - margin - 80) { pdf.addPage(); y = margin; }
      }
      const titles = sheet.titles ?? [];
      if (named && heading && !titles.length) {
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.setTextColor(25, 35, 30);
        const lines: string[] = pdf.splitTextToSize(heading, width);
        pdf.text(lines.slice(0, 2), margin, y + 10);
        y += Math.min(lines.length, 2) * 14 + 6;
      }
      const toCell = (cell: SelectedSpreadsheetCell, rowHeight = 0): CellDef => ({
        content: cell.covered ? "" : cell.content,
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
        styles: pdfCellStyle(cell.format, fontSize, rowHeight),
      });
      if (titles.length) {
        autoTable(pdf, {
          body: titles.map((line): CellDef[] => [{ content: line.text, colSpan: widths.length, styles: { fontStyle: "bold", halign: "center", ...pdfCellStyle(line.format, fontSize, line.height) } }]),
          startY: y,
          margin: { top: margin, right: margin, left: margin, bottom: margin + (options.numbering ? 14 : 0) },
          tableWidth: width, theme: "plain", styles: { font: "helvetica", fontSize, cellPadding: 4, overflow: "linebreak", lineWidth: 0 },
          columnStyles: Object.fromEntries(widths.map((cellWidth, i) => [i, { cellWidth }])),
        });
        y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
      }
      autoTable(pdf, {
        didDrawCell: (data) => { const page = pdf.getCurrentPageInfo().pageNumber; pageBottoms.set(page, Math.max(pageBottoms.get(page) ?? margin, data.cell.y + data.cell.height)); },
        head: table.headRows.map((row, rowIndex) => row.filter((cell) => !cell.covered).map((cell) => toCell(cell, sheet.visual?.rowHeights[rowIndex] ?? 0))),
        body: table.body.map((row, rowIndex) => row.filter((cell) => !cell.covered).map((cell) => toCell(cell, table.rowHeights[rowIndex] ?? 0))),
        startY: y,
        margin: { top: margin, right: margin, left: margin, bottom: margin + (options.numbering ? 14 : 0) },
        tableWidth: width, horizontalPageBreak: false, showHead: "everyPage",
        theme: "grid", styles: { font: "helvetica", fontSize, cellPadding: 4, overflow: "linebreak", lineWidth: 0.3 },
        headStyles: sheet.visual
          ? { fillColor: false, textColor: [0, 0, 0], fontStyle: "normal" }
          : { fillColor: [232, 238, 235], textColor: [25, 35, 30], fontStyle: "bold" },
        columnStyles: Object.fromEntries(widths.map((cellWidth, i) => [i, { cellWidth }])),
      });
    });
  }
  render(10);
  if (options.onePage && pdf.getNumberOfPages() > 1) {
    pdf = create();
    render(9);
  }
  const pages = pdf.getNumberOfPages();
  if (options.centerV) {
    // Unformatted tables already fill the printable width; center each page vertically.
    const { PDFDocument, StandardFonts } = await import("pdf-lib");
    const centered = await PDFDocument.load(pdf.output("arraybuffer"));
    const font = options.numbering ? await centered.embedFont(StandardFonts.Helvetica) : undefined;
    centered.getPages().forEach((page, i) => {
      const bottom = pageBottoms.get(i + 1) ?? margin;
      const offset = Math.max(0, (page.getHeight() - margin - (options.numbering ? 14 : 0) - bottom) / 2);
      page.translateContent(0, -offset);
      if (font) { const text = `${i + 1} / ${pages}`; page.drawText(text, { x: (page.getWidth() - font.widthOfTextAtSize(text, 9)) / 2, y: margin / 2, size: 9, font }); }
    });
    return { blob: new Blob([new Uint8Array(await centered.save())], { type: "application/pdf" }), pages };
  }
  if (options.numbering) for (let i = 1; i <= pages; i++) {
    pdf.setPage(i); pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(0, 0, 0);
    pdf.text(`${i} / ${pages}`, pdf.internal.pageSize.getWidth() / 2, pdf.internal.pageSize.getHeight() - margin / 2, { align: "center" });
  }
  return { blob: pdf.output("blob"), pages };
}
