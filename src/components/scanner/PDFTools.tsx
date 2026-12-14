import { useBackButton } from "@/hooks/use-back-button";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { FileSpreadsheet, Minimize2, Scissors, Images, ArrowDownToLine, ArrowDown, ArrowUp, ArrowLeft, ArrowRight, BookOpen, FilePlus2, FileText, Layers, Loader2, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { countPDFPages, mergePDFDocuments, movePDF, pdfFilename, type PDFPageSelection } from "@/lib/scanner/pdf-tools";
import { downloadPDF, saveDocument, sharePDF, type SavedPDF } from "@/lib/scanner/storage";
const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));
const PDFPageEditor = lazy(() => import("./PDFPageEditor").then((m) => ({ default: m.PDFPageEditor })));
const PDFExtraTool = lazy(() => import("./PDFExtraTools").then((m) => ({ default: m.PDFExtraTool })));
import { ToolGuide, TOOL_SUMMARY } from "./ToolGuide";
import { vibrate } from "@/lib/scanner/feedback";
import { SortableArea, SortableItem, moveTo } from "./Sortable";
import { ProductivityScreen, productivityChoices, type ProductivityTool } from "./ProductivityTools";

type Entry = { id: string; file: File; pages: PDFPageSelection[] };
const SpreadsheetTool = lazy(() => import("./SpreadsheetTool").then((m) => ({ default: m.SpreadsheetTool })));
type Tool = (typeof toolChoices)[number]["id"];
const originalChoices = [
  { id: "merge", title: "Juntar", subtitle: "Junte PDFs ou transforme fotos em PDF", icon: Layers, category: "PDF" },
  { id: "reader", title: "Leitor de PDF", subtitle: TOOL_SUMMARY.reader, icon: BookOpen, category: "PDF" },
  { id: "compress", title: "Comprimir PDF", subtitle: TOOL_SUMMARY.compress, icon: Minimize2, category: "PDF" },
  { id: "split", title: "Dividir PDF", subtitle: TOOL_SUMMARY.split, icon: Scissors, category: "PDF" },
  { id: "spreadsheet", title: "Excel para PDF", subtitle: "Converta planilhas em PDF", icon: FileSpreadsheet, category: "PDF" },
] as const;
export const toolChoices = [...originalChoices, ...productivityChoices];
const isProductivityTool = (tool: Tool): tool is ProductivityTool => productivityChoices.some((item) => item.id === tool);
export function PDFTools({ onSaved, onToolChange }: { onSaved: (document: SavedPDF) => void; onToolChange?: (open: boolean) => void }) {
  const [tool, setToolState] = useState<Tool | null>(null);
  const [mergeMode, setMergeMode] = useState<"pdf" | "images" | null>(null);
  useBackButton(tool === "merge" && mergeMode !== null, () => setMergeMode(null));
  const [category, setCategory] = useState("Todas");
  function setTool(next: Tool | null) { setMergeMode(null); setToolState(next); onToolChange?.(next !== null); }
  useBackButton(tool !== null, () => setTool(null));
  const input = useRef<HTMLInputElement>(null);
  const [launched, setLaunched] = useState<File | null>(null);
  useEffect(() => {
    // PDFs opened from the device (installed app as PDF handler) arrive through launchQueue.
    const queue = (window as unknown as { launchQueue?: { setConsumer: (fn: (params: { files: { getFile: () => Promise<File> }[] }) => void) => void } }).launchQueue;
    queue?.setConsumer(async ({ files }) => {
      const handle = files[0];
      if (!handle) return;
      setLaunched(await handle.getFile()); setToolState("reader"); onToolChange?.(true);
    });
  }, []);
  const [files, setFiles] = useState<Entry[]>([]);
  const [name, setName] = useState("PDF unido");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<SavedPDF | null>(null);
  useBackButton(tool === "merge" && files.length > 0, () => { setFiles([]); setMessage(""); });
  useBackButton(tool === "merge" && !!result, () => { setResult(null); setMessage(""); });
  function backMerge() {
    if (result) { setResult(null); setMessage(""); }
    else if (files.length) { setFiles([]); setMessage(""); }
    else setMergeMode(null);
  }

  async function addFiles(selected: File[]) {
    setBusy(true); setMessage(""); setFailed(false); setResult(null);
    const added: Entry[] = [];
    const rejected: string[] = [];
    for (const file of selected) {
      try {
        const pages = await countPDFPages(file);
        if (pages < 1) throw new Error("empty");
        added.push({ id: crypto.randomUUID(), file, pages: Array.from({ length: pages }, (_, index) => ({ index, rotation: 0 })) });
      } catch { rejected.push(file.name); }
    }
    setFiles((old) => [...old, ...added]);
    if (rejected.length) { setFailed(true); setMessage(`Não foi possível abrir: ${rejected.join(", ")}. Use PDFs válidos e sem senha.`); }
    setBusy(false);
  }
  async function merge(): Promise<SavedPDF | null> {
    if (result) return result;
    setBusy(true); setMessage(""); setFailed(false);
    try {
      const merged = await mergePDFDocuments(files.map((entry) => ({ file: entry.file, pages: entry.pages })));
      const document: SavedPDF = { ...merged, id: crypto.randomUUID(), name: pdfFilename(name), created: Date.now(), thumbnail: "", folder: "Juntar PDF" };
      setResult(document);
      try { await saveDocument(document); vibrate(18); onSaved(document); setMessage("PDF pronto e salvo em Arquivos."); }
      catch { setMessage("PDF pronto. Não foi possível salvar em Arquivos; você ainda pode baixar ou compartilhar."); }
      return document;
    } catch { setFailed(true); setMessage("Não foi possível juntar os PDFs. Verifique os arquivos e tente novamente."); return null; }
    finally { setBusy(false); }
  }
  const total = files.reduce((sum, entry) => sum + entry.pages.length, 0);
  return <>
    {tool === null ? <>
      <div className="tool-categories" role="group" aria-label="Categorias de ferramentas">{["Todas", "PDF", "Imagem", "Vídeo", "Leitura", "Captura"].map((item) => <Button key={item} variant={category === item ? "secondary" : "ghost"} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</Button>)}</div>
      <div className="tools-grid">{toolChoices.filter((item) => category === "Todas" || item.category === category).map(({ id, title, subtitle, icon: Icon }) => <Button key={id} variant="outline" className="tool-choice" onClick={() => setTool(id)}><Icon /><span className="tool-choice-text">{title}<small>{subtitle}</small></span><ArrowRight /></Button>)}</div>
    </> : <Suspense fallback={<div className="lazy-fallback" aria-busy="true" />}>
      {isProductivityTool(tool) ? <ProductivityScreen tool={tool} onSaved={onSaved} onBack={() => setTool(null)} /> : tool === "spreadsheet" ? <Suspense fallback={<div className="lazy-fallback" aria-busy="true" />}><SpreadsheetTool onSaved={onSaved} onBack={() => setTool(null)} /></Suspense> : tool !== "merge" && tool !== "reader" ? <PDFExtraTool key={tool} tool={tool} onSaved={onSaved} onBack={() => setTool(null)} /> : tool === "reader" ? <PDFReader initialFile={launched} onBack={() => { setLaunched(null); setTool(null); }} /> : mergeMode === "images" ? <PDFExtraTool tool="images" onSaved={onSaved} onBack={() => setMergeMode(null)} /> : mergeMode === null ? <section className="pdf-tool" aria-label="Juntar"><div className="tool-title"><Button variant="ghost" size="icon" title="Voltar" aria-label="Voltar à etapa anterior" onClick={() => setTool(null)}><ArrowLeft /></Button><h2>Juntar</h2></div><div className="tools-grid join-options"><Button variant="outline" className="tool-choice" onClick={() => setMergeMode("pdf")}><Layers /><span className="tool-choice-text">Juntar PDF<small>{TOOL_SUMMARY.merge}</small></span><ArrowRight /></Button><Button variant="outline" className="tool-choice" onClick={() => setMergeMode("images")}><Images /><span className="tool-choice-text">Fotos em PDF<small>{TOOL_SUMMARY.images}</small></span><ArrowRight /></Button></div></section> : <section className="pdf-tool" aria-label="Juntar PDF">
        <div className="tool-section-heading"><div className="tool-title"><Button variant="ghost" size="icon" aria-label="Voltar à etapa anterior" title="Voltar" disabled={busy} onClick={backMerge}><ArrowLeft /></Button><h2>Juntar PDF</h2></div><Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <FilePlus2 />}Adicionar PDFs</Button></div>
        <ToolGuide tool="merge" />
        <input ref={input} type="file" multiple accept="application/pdf,.pdf" className="hidden" aria-label="Selecionar PDFs para juntar"
          onChange={(event) => { if (event.target.files) void addFiles(Array.from(event.target.files)); event.target.value = ""; }} />
        {message && <p role={failed ? "alert" : "status"} className={`form-message ${failed ? "error-message" : ""}`}>{message}</p>}
        {result ? <div className="merge-result"><p><strong>{result.name}</strong><span>{result.pages} {result.pages === 1 ? "página" : "páginas"} · {Math.max(1, Math.round(result.blob.size / 1024))} KB</span></p></div> : files.length === 0 ? <div className="empty-history"><FileText /><p>Nenhum PDF selecionado.</p></div> : <SortableArea ids={files.map((entry) => entry.id)} disabled={busy} onMove={(from, to) => { setFiles((old) => moveTo(old, from, to)); setResult(null); setMessage(""); }}><ol className="merge-list">
          {files.map((entry, index) => <li key={entry.id}>
            <SortableItem id={entry.id} handle className="merge-sortable-file" label={`PDF ${index + 1}: ${entry.file.name}`}>
            <div className="merge-sortable-content">
            <div className="merge-row">
            <span className="merge-order">{index + 1}</span>
            <div className="merge-file"><strong title={entry.file.name}>{entry.file.name}</strong><span>{entry.pages.length} {entry.pages.length === 1 ? "página" : "páginas"} · {(entry.file.size / 1024).toFixed(0)} KB</span></div>
            <div className="reader-controls">
              <Button variant="ghost" size="icon" title="Mover para cima" aria-label={`Mover PDF ${index + 1} para cima`} disabled={busy || index === 0} onClick={() => { setFiles((old) => movePDF(old, index, -1)); setResult(null); }}><ArrowUp /></Button>
              <Button variant="ghost" size="icon" title="Mover para baixo" aria-label={`Mover PDF ${index + 1} para baixo`} disabled={busy || index === files.length - 1} onClick={() => { setFiles((old) => movePDF(old, index, 1)); setResult(null); }}><ArrowDown /></Button>
              <Button variant="ghost" size="icon" title="Remover PDF" aria-label={`Remover PDF ${index + 1}`} disabled={busy} onClick={() => { setFiles((old) => old.filter((item) => item.id !== entry.id)); setResult(null); }}><Trash2 /></Button>
            </div>
            </div>
            <PDFPageEditor file={entry.file} pages={entry.pages} disabled={busy} onChange={(pages) => {
              setFiles((old) => old.map((item) => item.id === entry.id ? { ...item, pages } : item));
              setResult(null); setMessage("");
            }} />
            </div></SortableItem>
          </li>)}
        </ol></SortableArea>}
        <div className="merge-final">
          <label className="editor-name"><FileText /><input aria-label="Nome do PDF unido" value={name} disabled={busy} onChange={(event) => { setName(event.target.value); setResult(null); }} /></label>
          <Button variant="outline" size="icon" title="Juntar PDF" aria-label="Juntar PDF" disabled={busy || total === 0 || !!result} onClick={() => void merge()}>{busy ? <Loader2 className="animate-spin" /> : <Layers />}</Button>
          <Button variant="outline" size="icon" title="Compartilhar PDF" aria-label="Compartilhar PDF" disabled={busy || total === 0} onClick={() => void merge().then((doc) => doc && sharePDF(doc.blob, doc.name)).catch(() => { setFailed(true); setMessage("Não foi possível compartilhar. Baixe o PDF e tente novamente."); })}>{busy ? <Loader2 className="animate-spin" /> : <Share2 />}</Button>
          <Button size="icon" title="Baixar PDF" aria-label="Baixar PDF" disabled={busy || total === 0} onClick={() => void merge().then((doc) => { if (doc) downloadPDF(doc.blob, doc.name); })}>{busy ? <Loader2 className="animate-spin" /> : <ArrowDownToLine />}</Button>
        </div>
      </section>}
    </Suspense>}
  </>;
}