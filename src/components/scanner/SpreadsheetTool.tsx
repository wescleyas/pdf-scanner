import { lazy, Suspense, useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowDownToLine, ArrowLeft, ArrowUp, ArrowDown, Check, CheckCheck, ExternalLink, Eye, FileSpreadsheet, FileText, ImageDown, Link2, Loader2, Save, Square, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBackButton } from "@/hooks/use-back-button";
import { defaultSpreadsheetOptions, readSpreadsheet, spreadsheetDocumentPDF, spreadsheetTables, type SpreadsheetOptions, type SpreadsheetSheet } from "@/lib/scanner/spreadsheet";
import type { SpreadsheetCellFormat, SpreadsheetRGB } from "@/lib/scanner/spreadsheet-format";
import { downloadPDF, saveDocument, type SavedPDF } from "@/lib/scanner/storage";
import type { SpreadsheetImageOutput } from "@/lib/scanner/spreadsheet-images";
import { pdfFilename } from "@/lib/scanner/pdf-tools";
import { vibrate } from "@/lib/scanner/feedback";
import { SortableArea, SortableItem, moveTo } from "./Sortable";
import { oneDriveDownloadURL, readPublicOneDriveFile } from "@/lib/scanner/onedrive";

const PDFReader = lazy(() => import("./PDFReader").then((module) => ({ default: module.PDFReader })));

type ColumnPick = { order: number[]; selected: number[] };
type Tri = boolean | "indeterminate";
const tri = (selected: number, total: number): Tri => selected === 0 ? false : selected >= total ? true : "indeterminate";
const allColumns = (table: SpreadsheetSheet): ColumnPick => { const order = table.headers.map((_, i) => i); return { order, selected: order }; };
const cssColour = (colour: SpreadsheetRGB) => `rgb(${colour[0]} ${colour[1]} ${colour[2]})`;
function sampleStyle(format: SpreadsheetCellFormat | null | undefined): CSSProperties {
  return {
    ...(format?.fillColor ? { backgroundColor: cssColour(format.fillColor) } : {}),
    ...(format?.textColor ? { color: cssColour(format.textColor) } : {}),
    ...(format?.bold ? { fontWeight: 700 } : {}),
    ...(format?.italic ? { fontStyle: "italic" } : {}),
    ...(format?.halign ? { textAlign: format.halign } : {}),
  };
}

function Choice({ label, value, items, disabled, onChange }: { label: string; value: string; items: [string, string][]; disabled: boolean; onChange: (value: string) => void }) {
  return <div className="grid min-w-0 gap-2"><span className="text-xs text-muted-foreground">{label}</span><Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent>{items.map(([id, text]) => <SelectItem key={id} value={id}>{text}</SelectItem>)}</SelectContent></Select></div>;
}

/** One table of a sheet: tap a column in the sample to include or leave it out. */
function TableCard({ title, table, pick, busy, onChange }: { title: string; table: SpreadsheetSheet; pick: ColumnPick; busy: boolean; onChange: (next: ColumnPick) => void }) {
  const total = table.headers.length;
  const headerCount = table.headerRows?.length ?? 1;
  const filled = useMemo(() => table.rows.flatMap((row, index) => row.some((cell) => cell.trim()) ? [{ row, index }] : []), [table.rows]);
  const toggle = (index: number) => onChange({ ...pick, selected: pick.selected.includes(index) ? pick.selected.filter((i) => i !== index) : [...pick.selected, index] });
  const reorder = (from: number, to: number) => onChange({ ...pick, order: moveTo(pick.order, from, to) });
  return <article className="sheet-table" aria-label={title}>
    <header className="sheet-table-head">
      <label className="flex min-w-0 items-center gap-3"><Checkbox className="sheet-check" aria-label={`Marcar ${title}`} disabled={busy} checked={tri(pick.selected.length, total)} onCheckedChange={(value) => onChange({ ...pick, selected: value === true ? [...pick.order] : [] })} /><span className="truncate text-sm font-semibold">{title}</span></label>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{pick.selected.length}/{total} colunas · {filled.length} linhas</span>
    </header>
    {table.range && <p className="text-xs tabular-nums text-muted-foreground">{table.range}</p>}
    {table.titles && table.titles.length > 1 && <p className="sheet-titles" title="Linhas reconhecidas acima das colunas">{table.titles.slice(1).map((line, index) => <span key={index}>{line.text}</span>)}</p>}
    <div className="sheet-sample" role="group" aria-label={`Colunas de ${title}`}>
      <table>
        <thead><tr>{pick.order.map((index) => { const on = pick.selected.includes(index); const header = table.labels?.[index] ?? table.headers[index] ?? ""; return <th key={index} className={on ? "" : "is-off"}><button type="button" role="checkbox" aria-checked={on} aria-label={`Coluna ${header}`} title={header} disabled={busy} onClick={() => toggle(index)}><span className="sheet-tick" aria-hidden="true">{on && <Check />}</span><span className="truncate">{header}</span></button></th>; })}</tr></thead>
        <tbody>{filled.slice(0, 4).map(({ row, index: source }) => <tr key={source}>{pick.order.map((index) => { const on = pick.selected.includes(index); return <td key={index} className={on ? "" : "is-off"} style={on ? sampleStyle(table.visual?.formats[source + headerCount]?.[index]) : undefined}>{row[index] || "\u00a0"}</td>; })}</tr>)}</tbody>
      </table>
    </div>
    {filled.length > 4 && <p className="text-xs text-muted-foreground">Amostra de 4 das {filled.length} linhas. O PDF leva todas.</p>}
    {total > 1 && <details className="sheet-reorder"><summary>Ordem das colunas</summary>
      <SortableArea ids={pick.order.map(String)} disabled={busy} onMove={reorder}><div className="grid max-h-64 gap-1 overflow-y-auto pr-1">{pick.order.map((index, position) => <SortableItem key={index} id={String(index)} handle label={`coluna ${table.labels?.[index] ?? table.headers[index] ?? index + 1}`} className="flex min-w-0 items-center gap-2 border-b py-1 [&>.file-drag-handle]:mt-0"><span className={`min-w-0 flex-1 break-all text-sm ${pick.selected.includes(index) ? "" : "text-muted-foreground line-through"}`}>{table.labels?.[index] ?? table.headers[index]}</span><div className="flex shrink-0"><Button variant="ghost" size="icon" title="Mover para cima" aria-label={`Mover coluna ${position + 1} para cima`} disabled={busy || position === 0} onClick={() => reorder(position, position - 1)}><ArrowUp /></Button><Button variant="ghost" size="icon" title="Mover para baixo" aria-label={`Mover coluna ${position + 1} para baixo`} disabled={busy || position === pick.order.length - 1} onClick={() => reorder(position, position + 1)}><ArrowDown /></Button></div></SortableItem>)}</div></SortableArea>
    </details>}
  </article>;
}

export function SpreadsheetTool({ onBack, onSaved }: { onBack: () => void; onSaved: (doc: SavedPDF) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [filename, setFilename] = useState("");
  const [picks, setPicks] = useState<Record<string, ColumnPick>>({});
  const [joined, setJoined] = useState<number[]>([]);
  const [marked, setMarked] = useState<number[]>([]);
  const [options, setOptions] = useState<SpreadsheetOptions>({ ...defaultSpreadsheetOptions });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [reader, setReader] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [linkFallback, setLinkFallback] = useState(false);
  const [choosing, setChoosing] = useState(false);
  // Only names the file; it is never written into the document, so renaming keeps the prepared PDF.
  const [name, setName] = useState("");
  const savedBlob = useRef<Blob | null>(null);
  function clear() { pdfCache.current = null; imageCache.current = null; setSheets([]); setFilename(""); setPicks({}); setJoined([]); setMarked([]); setSheetIndex(0); setReader(null); setMessage(""); setLink(""); setLinkFallback(false); setChoosing(false); setName(""); }
  useBackButton(sheets.length > 0, clear);
  const detectedSheets = useMemo(() => sheets.map(spreadsheetTables), [sheets]);
  const groups = useMemo(() => sheets.map((sheet, index) => {
    const detected = detectedSheets[index] ?? [];
    const whole = joined.includes(index);
    return { sheet, found: detected.length, splittable: detected.length > 1 || detected[0] !== sheet, tables: (whole ? [sheet] : detected).map((table, position) => ({ table, key: `${index}:${whole ? "all" : position}` })) };
  }), [sheets, detectedSheets, joined]);
  const pickOf = useCallback((key: string, table: SpreadsheetSheet) => picks[key] ?? allColumns(table), [picks]);
  const every = useMemo(() => groups.flatMap((group, index) => group.tables.map(({ table, key }) => {
    const pick = pickOf(key, table);
    return { index, group: index, sheet: table, columns: pick.order.filter((i) => pick.selected.includes(i)), heading: group.tables.length > 1 ? `${group.sheet.name} · ${table.name}` : group.sheet.name };
  })), [groups, pickOf]);
  // Only marked tabs go to the PDF, and only a marked tab shows its tables.
  const parts = useMemo(() => every.filter((part) => marked.includes(part.index)), [every, marked]);
  const chosen = useMemo(() => parts.filter((part) => part.columns.length), [parts]);
  // Reuse the exact same PDF for preview and both downloads; retain only one selection.
  const pdfCache = useRef<{ parts: typeof chosen; options: SpreadsheetOptions; result: ReturnType<typeof spreadsheetDocumentPDF> } | null>(null);
  const imageCache = useRef<{ source: Blob; result: Promise<SpreadsheetImageOutput> } | null>(null);
  function preparedPDF() {
    if (pdfCache.current?.parts === chosen && pdfCache.current.options === options) return pdfCache.current.result;
    const result = spreadsheetDocumentPDF(chosen, options);
    pdfCache.current = { parts: chosen, options, result };
    imageCache.current = null;
    void result.catch(() => { if (pdfCache.current?.result === result) { pdfCache.current = null; imageCache.current = null; } });
    return result;
  }
  async function preparedImages(progress: (done: number, total: number) => void) {
    const pdf = await preparedPDF();
    let cache = imageCache.current;
    if (!cache || cache.source !== pdf.blob) {
      const result = import("@/lib/scanner/spreadsheet-images").then(({ createSpreadsheetImages }) => createSpreadsheetImages(pdf.blob, outputName(), progress));
      cache = { source: pdf.blob, result };
      imageCache.current = cache;
      void result.catch(() => { if (imageCache.current?.result === result) imageCache.current = null; });
    }
    return cache.result;
  }
  const columnCount = chosen.reduce((sum, part) => sum + part.columns.length, 0);
  const columnTotal = every.reduce((sum, part) => sum + part.sheet.headers.length, 0);
  const shown = marked.includes(sheetIndex) ? sheetIndex : marked[marked.length - 1];
  const group = shown === undefined ? undefined : groups[shown];
  const sheetState = (index: number) => {
    const tables = groups[index]?.tables ?? [];
    return { selected: tables.reduce((sum, { table, key }) => sum + pickOf(key, table).selected.length, 0), total: tables.reduce((sum, { table }) => sum + table.headers.length, 0) };
  };
  function fill(indices: number[], on: boolean) {
    setPicks((old) => {
      const next = { ...old };
      for (const index of indices) for (const { table, key } of groups[index]?.tables ?? []) {
        const pick = old[key] ?? allColumns(table);
        next[key] = { ...pick, selected: on ? [...pick.order] : [] };
      }
      return next;
    });
    setMessage("");
  }
  function markAll(on: boolean) {
    const indices = groups.map((_, i) => i);
    // A single-tab workbook has no tab to choose, so it stays open with its columns cleared.
    setMarked(on || sheets.length === 1 ? indices : []);
    fill(indices, on);
  }
  function openSheet(index: number) {
    if (!marked.includes(index)) {
      setMarked((old) => [...old, index]);
      if (!sheetState(index).selected) fill([index], true);
    }
    setSheetIndex(index); setMessage("");
  }
  function toggleSheet(index: number, value: boolean) {
    if (!marked.includes(index)) openSheet(index);
    else if (value) fill([index], true);
    else { setMarked((old) => old.filter((i) => i !== index)); setMessage(""); }
  }
  function update<K extends keyof SpreadsheetOptions>(key: K, value: SpreadsheetOptions[K]) { setOptions((old) => ({ ...old, [key]: value })); setMessage(""); }
  function load(next: SpreadsheetSheet[], name: string) {
    pdfCache.current = null; imageCache.current = null; setName("");
    // With several tabs the user marks one first; a single tab needs no choice.
    setSheets(next); setFilename(name); setPicks({}); setJoined([]); setMarked(next.length === 1 ? [0] : []); setSheetIndex(0); setReader(null);
    setOptions({ ...defaultSpreadsheetOptions });
  }
  async function open(file: File) {
    setBusy(true); setMessage("Lendo planilha e formatação…"); setFailed(false); setLinkFallback(false);
    try {
      const next = await readSpreadsheet(file);
      load(next, file.name); setMessage("");
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível abrir a planilha."); }
    finally { setBusy(false); }
  }
  async function openLink() {
    setBusy(true); setMessage("Abrindo o link sem alterar a planilha…"); setFailed(false); setLinkFallback(false);
    try {
      const file = await readPublicOneDriveFile(link);
      setMessage("Lendo planilha e formatação…");
      const next = await readSpreadsheet(file);
      load(next, file.name); setMessage("");
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível abrir o link.");
      try { oneDriveDownloadURL(link); setLinkFallback(true); } catch { /* invalid links cannot be opened */ }
    } finally { setBusy(false); }
  }
  const outputName = () => pdfFilename(name.trim() || filename.replace(/\.(xlsx|xls|csv)$/i, ""));
  async function preview() {
    setBusy(true); setFailed(false); setMessage("Montando a prévia…");
    try {
      const result = await preparedPDF();
      setReader(new File([result.blob], `${outputName()}.pdf`, { type: "application/pdf" }));
      setMessage("");
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível montar a prévia. Tente novamente."); }
    finally { setBusy(false); }
  }
  async function saveToFiles() {
    setBusy(true); setFailed(false); setMessage("Gerando PDF com a formatação…");
    try {
      const result = await preparedPDF();
      if (savedBlob.current === result.blob) { setMessage("Este PDF já está salvo em Arquivos."); return; }
      const doc: SavedPDF = { ...result, id: crypto.randomUUID(), created: Date.now(), thumbnail: "", folder: "Excel para PDF", name: outputName() };
      await saveDocument(doc);
      savedBlob.current = result.blob; onSaved(doc); vibrate(18); setMessage("PDF salvo em Arquivos.");
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente."); }
    finally { setBusy(false); }
  }
  async function downloadDocument() {
    setBusy(true); setFailed(false); setMessage("Gerando PDF com a formatação…");
    try {
      const result = await preparedPDF();
      downloadPDF(result.blob, outputName());
      setMessage("PDF baixado. Use “Salvar” para guardá-lo em Arquivos.");
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível converter. Tente novamente."); }
    finally { setBusy(false); }
  }
  async function downloadImage() {
    setBusy(true); setFailed(false); setMessage("Preparando imagens…");
    try {
      const output = await preparedImages((done, total) => setMessage(`Gerando PNG: ${done} / ${total}`));
      const { downloadSpreadsheetImageOutput } = await import("@/lib/scanner/spreadsheet-images");
      const pages = downloadSpreadsheetImageOutput(output);
      setMessage(pages === 1 ? "pagina.png baixado sem perdas a 600 dpi." : `${pages} PNGs soltos baixados, sem ZIP.`);
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível gerar a imagem."); }
    finally { setBusy(false); }
  }
  function openChoice() {
    setChoosing(true); setFailed(false); setMessage("");
    // Start the work while the format is being chosen: the PDF serves both formats.
    void preparedPDF().catch(() => undefined);
    void import("@/lib/scanner/spreadsheet-images").then(({ preloadSpreadsheetImages }) => preloadSpreadsheetImages()).catch(() => undefined);
  }
  function chooseFormat(format: "pdf" | "image") {
    if (!choosing || busy) return;
    setChoosing(false);
    if (format === "pdf") void downloadDocument(); else void downloadImage();
  }
  return <section className="pdf-tool" aria-label="Excel para PDF">
    <div className="tool-section-heading"><div className="tool-title"><Button variant="ghost" size="icon" aria-label="Voltar à etapa anterior" title="Voltar" disabled={busy} onClick={() => sheets.length ? clear() : onBack()}><ArrowLeft /></Button><h2>Excel para PDF</h2></div><FileSpreadsheet className="size-6 shrink-0 text-primary" /></div>
    <ToolGuide tool="spreadsheet" />
    <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Selecionar planilha" onChange={(event) => { const file = event.target.files?.[0]; if (file) void open(file); event.target.value = ""; }} />
    <div className="grid gap-6">
      <section className="grid gap-3 border-b pb-5" aria-label="Arquivo"><h3 className="text-sm font-semibold">Arquivo</h3><div className="flex flex-wrap items-end gap-3"><Button disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}Enviar</Button><span className="min-w-0 flex-1 basis-36 break-all text-xs text-muted-foreground">{filename}</span><Button variant="outline" size="icon" title="Limpar" aria-label="Limpar" disabled={busy || !sheets.length} onClick={clear}><X /></Button></div></section>
      <section className="grid gap-3 border-b pb-5" aria-label="Link público do OneDrive"><h3 className="text-sm font-semibold">OneDrive · somente leitura</h3><form className="flex min-w-0 items-center gap-2" onSubmit={(event) => { event.preventDefault(); void openLink(); }}><Input className="min-w-0 flex-1" type="url" aria-label="Link público da planilha do OneDrive" placeholder="https://1drv.ms/x/…" value={link} disabled={busy} onChange={(event) => { setLink(event.target.value); setLinkFallback(false); }} /><Button type="submit" variant="outline" size="icon" title="Abrir planilha do link" aria-label="Abrir planilha do link" disabled={busy || !link.trim()}>{busy ? <Loader2 className="animate-spin" /> : <Link2 />}</Button></form>{linkFallback && <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => { try { oneDriveDownloadURL(link); window.open(link.trim(), "_blank", "noopener,noreferrer"); } catch { /* link validated before opening */ } }}><ExternalLink />Abrir no OneDrive</Button><Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Upload />Selecionar arquivo</Button></div>}</section>
      {sheets.length > 0 && <>
        <section className="grid min-w-0 gap-4 border-b pb-5" aria-label="Seleção">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">O que vai para o PDF</h3><p className="text-xs tabular-nums text-muted-foreground" role="status">{chosen.length} de {every.length} {every.length === 1 ? "tabela" : "tabelas"} · {columnCount} de {columnTotal} colunas</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy || columnCount === columnTotal} onClick={() => markAll(true)}><CheckCheck />Marcar tudo</Button><Button variant="outline" size="sm" disabled={busy || (columnCount === 0 && (sheets.length === 1 || !marked.length))} onClick={() => markAll(false)}><Square />Desmarcar tudo</Button></div></div>
          {groups.length > 1 && <div className="sheet-tabs" role="group" aria-label="Abas">{groups.map((item, index) => { const state = sheetState(index); const on = marked.includes(index); return <div key={index} className={`sheet-tab ${index === shown ? "is-active" : ""}`}><Checkbox className="sheet-check" aria-label={`Marcar aba ${item.sheet.name}`} disabled={busy || !state.total} checked={on ? (state.selected >= state.total ? true : "indeterminate") : false} onCheckedChange={(value) => toggleSheet(index, value === true)} /><button type="button" aria-current={index === shown ? "true" : undefined} aria-label={`Abrir aba ${item.sheet.name}`} disabled={busy || !state.total} onClick={() => openSheet(index)}><span className="truncate">{item.sheet.name}</span><small>{on ? `${state.selected}/${state.total}` : "–"}</small></button></div>; })}</div>}
          {group?.splittable && shown !== undefined && <label className="flex items-center justify-between gap-3 text-sm"><span>Reconhecer tabelas{group.found > 1 ? ` · ${group.found}` : ""}</span><Switch aria-label="Reconhecer tabelas desta aba" checked={!joined.includes(shown)} disabled={busy} onCheckedChange={(value) => setJoined((old) => value ? old.filter((i) => i !== shown) : [...old, shown])} /></label>}
          {group && shown !== undefined && <div className="flex flex-wrap items-center justify-between gap-2" role="group" aria-label="Selecionar tabelas desta aba"><h4 className="text-sm font-semibold">Tabelas de {group.sheet.name}</h4><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy || sheetState(shown).selected === sheetState(shown).total} onClick={() => fill([shown], true)}><CheckCheck />Marcar todas</Button><Button variant="outline" size="sm" disabled={busy || !sheetState(shown).selected} onClick={() => fill([shown], false)}><Square />Desmarcar todas</Button></div></div>}
          {!group ? <p role="status" className="text-sm text-muted-foreground">Marque uma aba para ver as tabelas.</p> : group.sheet.headers.length ? <div className="grid min-w-0 gap-4">{group.tables.map(({ table, key }) => <TableCard key={key} title={table.name} table={table} pick={pickOf(key, table)} busy={busy} onChange={(next) => { setPicks((old) => ({ ...old, [key]: next })); setMessage(""); }} />)}</div> : <p role="status" className="text-sm text-muted-foreground">Esta aba está vazia.</p>}
          <p className="format-note">{sheets.some((item) => item.visual) ? "XLSX: disposição original, mesclas, alinhamento e proporções preservados. Fontes são substituídas por equivalentes; imagens e gráficos não entram. Para manter a posição original, mantenha todas as colunas na ordem original." : "Toque no nome de uma coluna para marcar ou desmarcar."}</p>
        </section>
        <div className="sheet-settings">
          <section className="sheet-settings-panel" aria-label="Ajuste de página">
            <div className="sheet-settings-heading">
              <h3 className="text-sm font-semibold">Ajuste de página</h3>
            </div>
            <div className="page-fit">
              <Choice label="Orientação" value={options.orientation} disabled={busy} items={[["auto", "Auto"], ["portrait", "Retrato"], ["landscape", "Paisagem"]]} onChange={(value) => { if (value === "auto" || value === "portrait" || value === "landscape") update("orientation", value); }} />
              <fieldset className="sheet-center-select">
                <legend>Centralizar</legend>
                <div className="sheet-center-list">
                  <label><Checkbox aria-label="Horizontal" checked={options.centerH} disabled={busy} onCheckedChange={(value) => update("centerH", value === true)} />Horizontal</label>
                  <label><Checkbox aria-label="Vertical" checked={options.centerV} disabled={busy} onCheckedChange={(value) => update("centerV", value === true)} />Vertical</label>
                </div>
              </fieldset>
              <Choice label="Margem" value={options.margin} disabled={busy} items={[["normal", "Normal"], ["narrow", "Estreita"]]} onChange={(value) => { if (value === "normal" || value === "narrow") update("margin", value); }} />
              <label className="grid gap-2"><span className="text-xs text-muted-foreground">1 página</span><span className="flex h-9 items-center"><Switch aria-label="1 página" checked={options.onePage} disabled={busy} onCheckedChange={(value) => update("onePage", value)} /></span></label>
            </div>
          </section>
          <section className="sheet-settings-panel sheet-document-options" aria-label="Opções do documento">
            <div className="sheet-settings-heading"><h3 className="text-sm font-semibold">Nome do arquivo</h3><FileText className="size-4 text-primary" /></div>
            <div className="sheet-title-row">
              <label className="sheet-title-field"><span>Nome do PDF</span><Input aria-label="Nome do arquivo" placeholder={filename.replace(/\.(xlsx|xls|csv)$/i, "")} value={name} disabled={busy} onChange={(event) => setName(event.target.value)} /></label>
            </div>
            <div className="sheet-secondary-options sheet-name-options">
              {chosen.length > 1 && <label className="sheet-option"><Checkbox aria-label="Nomes das tabelas" disabled={busy} checked={options.headings} onCheckedChange={(value) => update("headings", value === true)} />Nomes das tabelas</label>}
              <label className="sheet-option"><Checkbox aria-label="Numeração" disabled={busy} checked={options.numbering} onCheckedChange={(value) => update("numbering", value === true)} />Numeração</label>
            </div>
            {!sheets.some((sheet) => sheet.visual) && <div className="sheet-secondary-options"><label className="sheet-option"><Checkbox aria-label="Sem vazios" disabled={busy} checked={options.skipEmpty} onCheckedChange={(value) => update("skipEmpty", value === true)} />Sem vazios</label></div>}
          </section>
        </div>
      </>}
      {!sheets.length && <div className="empty-history"><FileSpreadsheet /><div><p>Nenhuma planilha selecionada.</p><small>Envie um arquivo ou use um link público.</small></div></div>}
      {message && <p role={failed ? "alert" : "status"} className={`form-message ${failed ? "error-message" : ""}`}>{message}</p>}
      {group && !columnCount && <p role="status" className="text-sm text-muted-foreground">Marque pelo menos uma coluna.</p>}
      <section className="sheet-export" aria-label="Finalizar documento">
        <div className="sheet-export-heading"><div><h3>Finalize seu documento</h3><p>Confira, salve em Arquivos ou baixe.</p></div><span>100% local</span></div>
        <div className="sheet-actions" role="group" aria-label="Prévia e exportação"><Button variant="outline" aria-label="Ver prévia" disabled={busy || !columnCount} onClick={() => void preview()}>{busy ? <Loader2 className="animate-spin" /> : <Eye />}<span className="sheet-action-wide">Ver prévia</span><span className="sheet-action-compact">Prévia</span></Button><Button variant="outline" aria-label="Salvar" title="Salvar o PDF em Arquivos" disabled={busy || !columnCount} onClick={() => void saveToFiles()}><Save />Salvar</Button><Button aria-label="Baixar" disabled={busy || !columnCount} onClick={openChoice}><ArrowDownToLine />Baixar</Button></div>
      </section>
    </div>
    <Dialog open={choosing} onOpenChange={(open) => { if (!open) setChoosing(false); }}>
      {choosing && <DialogContent className="sheet-format-dialog">
        <DialogHeader><DialogTitle>Baixar resultado</DialogTitle><DialogDescription>Escolha o formato. A seleção e a formatação serão mantidas.</DialogDescription></DialogHeader>
        <div className="sheet-format-options">
          <button type="button" className="sheet-format-option" aria-label="Baixar PDF" disabled={busy} onClick={() => chooseFormat("pdf")}><span className="sheet-format-icon"><FileText /></span><span><strong>PDF</strong><small>Documento pronto para ler, imprimir ou enviar.</small></span></button>
          <button type="button" className="sheet-format-option" aria-label="Baixar imagem" disabled={busy} onClick={() => chooseFormat("image")}><span className="sheet-format-icon"><ImageDown /></span><span><strong>Imagem</strong><small>PNGs soltos, sem perdas a 600 dpi e sem ZIP.</small></span></button>
        </div>
      </DialogContent>}
    </Dialog>
    {reader && <Suspense fallback={null}><PDFReader viewerOnly initialFile={reader} onBack={() => setReader(null)} /></Suspense>}
  </section>;
}
