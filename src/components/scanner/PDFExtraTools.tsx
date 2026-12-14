import { ToolGuide } from "./ToolGuide";
import { lazy, Suspense, useRef, useState } from "react";
import { ArrowDownToLine, ArrowLeft, BookOpen, Check, FilePlus2, FileText, Loader2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compressPDF, compressionLevels, countPDFPages, mergePDFDocuments, parsePageRanges, pdfFilename, type CompressionLevel, type CompressionResult, type PDFPageSelection } from "@/lib/scanner/pdf-tools";
import { PDFPageEditor } from "./PDFPageEditor";
import { downloadPDF, saveDocument, sharePDF, type SavedPDF } from "@/lib/scanner/storage";
import { vibrate } from "@/lib/scanner/feedback";
import { useBackButton } from "@/hooks/use-back-button";

const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));
const PhotosPDFTool = lazy(() => import("./PhotosPDFTool").then((m) => ({ default: m.PhotosPDFTool })));

export type ExtraTool = "compress" | "split" | "images";
const titles: Record<ExtraTool, string> = { compress: "Comprimir PDF", split: "Dividir PDF", images: "Fotos em PDF" };

function useResult(folder: string, onSaved: (doc: SavedPDF) => void) {
  const [result, setResult] = useState<SavedPDF | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function keep(blob: Blob, pages: number, name: string, thumbnail = "", note = "") {
    const doc: SavedPDF = { id: crypto.randomUUID(), name: pdfFilename(name), blob, pages, created: Date.now(), thumbnail, folder };
    setResult(doc);
    try { await saveDocument(doc); vibrate(18); onSaved(doc); setFailed(false); setMessage(`${note}PDF pronto e salvo em Arquivos › ${folder}.`); }
    catch { setFailed(false); setMessage(`${note}PDF pronto. Não foi possível salvar em Arquivos.`); }
    return doc;
  }
  function fail(text: string) { setFailed(true); setMessage(text); setResult(null); }
  return { result, setResult, message, setMessage, failed, keep, fail };
}

export function PDFExtraTool({ tool, onBack, onSaved }: { tool: ExtraTool; onBack: () => void; onSaved: (doc: SavedPDF) => void }) {
  if (tool === "images") return <Suspense fallback={<p role="status">Abrindo Fotos em PDF…</p>}><PhotosPDFTool onBack={onBack} onSaved={onSaved} /></Suspense>;
  return <PDFDocumentTool tool={tool} onBack={onBack} onSaved={onSaved} />;
}

function PDFDocumentTool({ tool, onBack, onSaved }: { tool: Exclude<ExtraTool, "images">; onBack: () => void; onSaved: (doc: SavedPDF) => void }) {
  const folder = titles[tool].replace(" PDF", "").replace("Fotos em", "Fotos em PDF");
  const { result, setResult, message, setMessage, failed, keep, fail } = useResult(folder, onSaved);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [total, setTotal] = useState(0);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [level, setLevel] = useState<CompressionLevel>("media");
  const [stats, setStats] = useState<CompressionResult | null>(null);
  const [ranges, setRanges] = useState("");
  const [splitPages, setSplitPages] = useState<PDFPageSelection[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  useBackButton(previewFile !== null, () => setPreviewFile(null));
  const [rangeError, setRangeError] = useState("");
  function selectIndices(indices: number[]) {
    setSelectedIndices(indices); setRanges(indices.map((index) => index + 1).join(", ")); setRangeError(""); setResult(null);
  }
  function editRanges(value: string) {
    setRanges(value); setResult(null);
    try {
      const indices = parsePageRanges(value, total);
      setSelectedIndices(indices);
      setSplitPages((pages) => [...indices.flatMap((index) => { const page = pages.find((page) => page.index === index); return page ? [page] : []; }), ...pages.filter((page) => !indices.includes(page.index))]);
      setRangeError("");
    }
    catch (cause) { setRangeError(cause instanceof Error ? cause.message : "Páginas inválidas."); }
  }
  function clearSelection() { setFile(null); setTotal(0); setMessage(""); }
  useBackButton(!!file, clearSelection);
  useBackButton(!!result, () => { setResult(null); setMessage(""); });
  function back() {
    if (result) { setResult(null); setMessage(""); }
    else if (file) clearSelection();
    else onBack();
  }

  async function choose(files: File[]) {
    setMessage(""); setResult(null);
    const chosen = files[0];
    if (!chosen) return;
    try {
      const pages = await countPDFPages(chosen);
      setFile(chosen); setTotal(pages);
      const base = chosen.name.replace(/\.pdf$/i, "");
      setName(tool === "compress" ? `${base} comprimido` : `${base} páginas`);
      setSplitPages(Array.from({ length: pages }, (_, index) => ({ index, rotation: 0 })));
      selectIndices(Array.from({ length: pages }, (_, index) => index));
    } catch { fail("Não foi possível abrir este PDF. Use um PDF válido e sem senha."); }
  }

  async function splitAction(action: "preview" | "split" | "share" | "download") {
    if (!file || busy || rangeError || !selectedIndices.length) return;
    setBusy(true); setMessage("");
    try {
      let doc = result;
      if (!doc) {
        const out = await mergePDFDocuments([{ file, pages: splitPages.filter((page) => selectedIndices.includes(page.index)) }]);
        if (action === "preview") {
          doc = { ...out, id: crypto.randomUUID(), name: pdfFilename(name), created: Date.now(), thumbnail: "", folder };
        } else doc = await keep(out.blob, out.pages, name);
      }
      if (action === "preview") setPreviewFile(new File([doc.blob], `${doc.name}.pdf`, { type: "application/pdf" }));
      if (action === "share") await sharePDF(doc.blob, doc.name);
      if (action === "download") downloadPDF(doc.blob, doc.name);
    } catch (cause) { fail(cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente."); }
    finally { setBusy(false); }
  }

  async function run() {
    setBusy(true); setMessage(""); setResult(null); setProgress("");
    try {
      if (file && tool === "compress") {
        const out = await compressPDF(file, level, (done, all) => setProgress(`Imagem ${done} de ${all}`));
        setStats(out);
        await keep(out.blob, out.pages, name, "", out.minimal ? "Ganho mínimo: este PDF já estava otimizado, mantido o original. " : "");
      } else if (file && tool === "split") {
        if (rangeError) throw new Error(rangeError);
        const out = await mergePDFDocuments([{ file, pages: splitPages.filter((page) => selectedIndices.includes(page.index)) }]);
        await keep(out.blob, out.pages, name);

      }
    } catch (cause) { fail(cause instanceof Error && cause.message ? cause.message : "Não foi possível concluir. Tente novamente."); }
    finally { setBusy(false); setProgress(""); }
  }

  const ready = !!file;
  return <section className="pdf-tool" aria-label={titles[tool]}>
    <div className="tool-section-heading">
      <div className="tool-title"><Button variant="ghost" size="icon" aria-label="Voltar à etapa anterior" title="Voltar" disabled={busy} onClick={back}><ArrowLeft /></Button><h2>{titles[tool]}</h2></div>
      <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><FilePlus2 />{file ? "Trocar PDF" : "Escolher PDF"}</Button>
    </div>
    <ToolGuide tool={tool} />
    <input ref={input} type="file" className="hidden" accept="application/pdf,.pdf" aria-label="Selecionar PDF"
      onChange={(e) => { if (e.target.files) void choose(Array.from(e.target.files)); e.target.value = ""; }} />
    {message && <p role={failed ? "alert" : "status"} className={`form-message ${failed ? "error-message" : ""}`}>{message}</p>}
    {result && tool !== "split" ? null : !ready ? <div className="empty-history"><FileText /><p>Nenhum PDF selecionado.</p></div> : <>
      {file && <div className="merge-row tool-file"><FileText /><div className="merge-file"><strong title={file.name}>{file.name}</strong><span>{total} {total === 1 ? "página" : "páginas"} · {kb(file.size)}</span></div></div>}
      {tool === "compress" && <fieldset className="choice-row"><legend>Compressão</legend>{(Object.keys(compressionLevels) as CompressionLevel[]).map((key) =>
        <label key={key} className={level === key ? "selected" : ""}><input type="radio" name="level" checked={level === key} onChange={() => { setLevel(key); setResult(null); }} />{compressionLevels[key].label}</label>)}</fieldset>}
      {tool !== "split" && <><label className="editor-name"><FileText /><input aria-label="Nome do novo PDF" value={name} disabled={busy} onChange={(e) => { setName(e.target.value); setResult(null); }} /><span>.pdf</span></label>
      <div className="merge-summary"><span>{progress || "Processado no seu dispositivo"}</span>
        <Button disabled={busy} onClick={() => void run()}>{busy ? <Loader2 className="animate-spin" /> : <Check />}{busy ? "Processando…" : titles[tool].split(" ")[0]}</Button></div></>}
    </>}
    {tool === "split" && <>
      <div className="split-fields">
        <label className="field"><span>Páginas</span><input aria-label="Páginas" placeholder="1-3, 5" value={ranges} disabled={busy || !file} aria-invalid={!!rangeError} onChange={(e) => editRanges(e.target.value)} /></label>
        <label className="field"><span>Nome do arquivo</span><input aria-label="Nome do novo PDF" value={name} disabled={busy || !file} onChange={(e) => { setName(e.target.value); setResult(null); }} /></label>
      </div>
      <div className="split-actions">
        <Button variant="outline" disabled={busy || !file || !!rangeError || !selectedIndices.length} onClick={() => void splitAction("preview")}><BookOpen /><span>Ver prévia</span></Button>
        <Button variant="outline" disabled={busy || !file || !!rangeError || !selectedIndices.length} onClick={() => void splitAction("split")}><Check /><span>Dividir</span></Button>
        <Button variant="outline" aria-label="Compartilhar" title="Compartilhar" disabled={busy || !file || !!rangeError || !selectedIndices.length} onClick={() => void splitAction("share")}><Share2 /><span>Compartilhar</span></Button>
        <Button disabled={busy || !file || !!rangeError || !selectedIndices.length} onClick={() => void splitAction("download")}><ArrowDownToLine /><span>Baixar PDF</span></Button>
      </div>
      {tool === "split" && file && <>
        <PDFPageEditor key={file.name + file.lastModified} file={file} pages={splitPages} disabled={busy} initiallyExpanded selectedIndices={selectedIndices} onSelectionChange={selectIndices} onChange={(pages) => { setSplitPages(pages); selectIndices(selectedIndices.filter((index) => pages.some((page) => page.index === index))); }} />

        {rangeError && <p className="error-message" role="alert">{rangeError}</p>}
      </>}
      {previewFile && <Suspense fallback={<p role="status">Abrindo prévia…</p>}><PDFReader viewerOnly initialFile={previewFile} onBack={() => setPreviewFile(null)} /></Suspense>}
    </>}
    {result && tool !== "split" && <div className="merge-result"><p><Check size={18} /><strong>{result.name}</strong><span>{result.pages} {result.pages === 1 ? "página" : "páginas"} · {kb(result.blob.size)}</span></p>
      {tool === "compress" && stats && <dl className="compress-stats"><div><dt>Original</dt><dd>{kb(stats.originalSize)}</dd></div><div><dt>Final</dt><dd>{kb(stats.finalSize)}</dd></div><div><dt>Redução</dt><dd>{stats.reduced}%</dd></div></dl>}<div className="tool-actions">
      <Button variant="outline" onClick={() => void sharePDF(result.blob, result.name).catch(() => fail("Não foi possível compartilhar. Baixe o PDF."))}><Share2 />Compartilhar</Button>
      <Button onClick={() => downloadPDF(result.blob, result.name)}><ArrowDownToLine />Baixar PDF</Button>
    </div></div>}
  </section>;
}
function kb(size: number) { return size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`; }
