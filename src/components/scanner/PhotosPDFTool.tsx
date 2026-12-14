import { lazy, Suspense, useRef, useState } from "react";
import { ArrowDownToLine, ArrowLeft, ArrowRight, Crop, Eye, ImagePlus, Loader2, RotateCw, Save, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBackButton } from "@/hooks/use-back-button";
import { imageFromFile, makeThumbnail, processImage, type ScanPage } from "@/lib/scanner/document";
import { generatePDF } from "@/lib/scanner/pdf";
import { pdfFilename } from "@/lib/scanner/pdf-tools";
import { downloadPDF, saveDocument, sharePDF, type SavedPDF } from "@/lib/scanner/storage";
import { vibrate } from "@/lib/scanner/feedback";
import type { ImagesPerPage, PhotoPDFOptions } from "@/lib/scanner/page-layout";
import { SortableArea, SortableItem, moveTo } from "./Sortable";
import { ToolGuide } from "./ToolGuide";

const CropEditor = lazy(() => import("./CropEditor").then((m) => ({ default: m.CropEditor })));
const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));

export function PhotosPDFTool({ onBack, onSaved }: { onBack: () => void; onSaved: (doc: SavedPDF) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const cache = useRef<Blob | null>(null);
  const saved = useRef<SavedPDF | null>(null);
  const [photos, setPhotos] = useState<ScanPage[]>([]);
  const [name, setName] = useState("Fotos em PDF");
  const [perPage, setPerPage] = useState<ImagesPerPage>(1);
  const [options, setOptions] = useState<PhotoPDFOptions>({ margin: 10, orientation: "auto" });
  const [busy, setBusy] = useState(false);
  const [crop, setCrop] = useState<ScanPage | null>(null);
  const [preview, setPreview] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const count = Math.ceil(photos.length / perPage);
  function report(text: string, error = false) { setMessage(text); setFailed(error); }
  function invalidate() { cache.current = null; report(""); }
  function clear() { setPhotos([]); saved.current = null; invalidate(); }
  useBackButton(photos.length > 0, clear);

  async function choose(files: File[]) {
    if (busy) return;
    setBusy(true); invalidate();
    let failures = 0;
    const added: ScanPage[] = [];
    for (const file of files) {
      try {
        const image = await imageFromFile(file);
        added.push({ id: crypto.randomUUID(), source: image, base: image, image, filter: "original" });
      } catch { failures++; }
    }
    setPhotos((old) => [...old, ...added]);
    if (failures) report(`${failures} ${failures === 1 ? "foto não pôde ser aberta" : "fotos não puderam ser abertas"}. Use JPG, PNG ou WebP.`, true);
    setBusy(false);
  }
  function move(from: number, to: number) { if (!busy) { setPhotos((old) => moveTo(old, from, to)); invalidate(); } }
  async function rotate(photo: ScanPage) {
    if (busy) return;
    setBusy(true); report("");
    try {
      const source = await processImage(photo.source, "original", true);
      const base = photo.base === photo.source ? source : await processImage(photo.base, "original", true);
      setPhotos((old) => old.map((p) => p.id === photo.id ? { ...p, source, base, image: base } : p));
      invalidate();
    } catch { report("Não foi possível girar a foto. Tente novamente.", true); }
    finally { setBusy(false); }
  }
  async function output(action: "preview" | "save" | "share" | "download") {
    if (busy || !photos.length) return;
    setBusy(true); report("");
    try {
      const blob = cache.current ?? await generatePDF(photos, perPage, options);
      cache.current = blob;
      const filename = pdfFilename(name || "Fotos em PDF");
      if (action === "preview") { setPreview(new File([blob], `${filename}.pdf`, { type: "application/pdf" })); return; }
      if (action === "save") {
        if (saved.current?.blob === blob && saved.current.name === filename) {
          report("Este PDF já está salvo em Arquivos. As fotos continuam aqui para você editar."); return;
        }
        const doc: SavedPDF = { id: crypto.randomUUID(), name: filename, blob, pages: count, created: Date.now(), thumbnail: photos[0] ? await makeThumbnail(photos[0].image).catch(() => "") : "", folder: "Fotos em PDF" };
        await saveDocument(doc); saved.current = doc; onSaved(doc); vibrate(18);
        report("PDF salvo em Arquivos › Fotos em PDF. As fotos continuam aqui para você editar.");
      } else if (action === "share") {
        await sharePDF(blob, filename); report("Compartilhamento concluído.");
      } else { downloadPDF(blob, filename); report("Download solicitado."); }
    } catch (cause) { report(cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente.", true); }
    finally { setBusy(false); }
  }

  return <section className="pdf-tool photos-pdf" aria-label="Fotos em PDF">
    <div className="tool-section-heading">
      <div className="tool-title"><Button variant="ghost" size="icon" title="Voltar" aria-label="Voltar à etapa anterior" disabled={busy} onClick={() => photos.length ? clear() : onBack()}><ArrowLeft /></Button><h2>Fotos em PDF</h2></div>
      <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}Adicionar fotos</Button>
    </div>
    <ToolGuide tool="images" />
    <input ref={input} type="file" multiple accept="image/*" className="hidden" aria-label="Selecionar fotos" onChange={(e) => { if (e.target.files) void choose(Array.from(e.target.files)); e.target.value = ""; }} />
    {message && <p role={failed ? "alert" : "status"} className={`form-message ${failed ? "error-message" : ""}`}>{message}</p>}
    {!photos.length ? <div className="empty-history"><ImagePlus /><p>Nenhuma foto selecionada.</p></div> : <>
      <div className="photos-count"><strong>{photos.length} {photos.length === 1 ? "foto" : "fotos"}</strong><span>{count} {count === 1 ? "página no PDF" : "páginas no PDF"}</span></div>
      <SortableArea ids={photos.map((p) => p.id)} onMove={move} disabled={busy}>
        <div className="photos-pdf-grid" aria-label="Fotos do documento">
          {photos.map((photo, i) => <SortableItem key={photo.id} id={photo.id} label={`foto ${i + 1}`} className="photos-pdf-tile" handle>
            <img src={photo.image} alt={`Foto ${i + 1}`} draggable={false} />
            <div className="photos-pdf-caption"><strong>Foto {i + 1}</strong><span>Pág. {Math.floor(i / perPage) + 1}</span></div>
            <div className="photos-pdf-actions">
              <Button variant="ghost" size="icon" title="Mover para antes" aria-label={`Mover foto ${i + 1} para antes`} disabled={busy || i === 0} onClick={() => move(i, i - 1)}><ArrowLeft /></Button>
              <Button variant="ghost" size="icon" title="Girar foto" aria-label={`Girar foto ${i + 1}`} disabled={busy} onClick={() => void rotate(photo)}><RotateCw /></Button>
              <Button variant="ghost" size="icon" title="Recortar foto" aria-label={`Recortar foto ${i + 1}`} disabled={busy} onClick={() => setCrop(photo)}><Crop /></Button>
              <Button variant="ghost" size="icon" title="Remover foto" aria-label={`Remover foto ${i + 1}`} disabled={busy} onClick={() => { setPhotos((old) => old.filter((p) => p.id !== photo.id)); invalidate(); }}><Trash2 /></Button>
              <Button variant="ghost" size="icon" title="Mover para depois" aria-label={`Mover foto ${i + 1} para depois`} disabled={busy || i === photos.length - 1} onClick={() => move(i, i + 1)}><ArrowRight /></Button>
            </div>
          </SortableItem>)}
        </div>
      </SortableArea>
      <section className="photos-pdf-settings" aria-label="Ajuste de página"><h3>Ajuste de página</h3>
        <div className="per-page-row" role="group" aria-label="Fotos por página"><span>Por página</span><div className="per-page-choices">{([1, 2, 3] as const).map((value) => <Button key={value} variant="outline" className={`per-page-btn ${perPage === value ? "selected" : ""}`} aria-pressed={perPage === value} aria-label={`${value} ${value === 1 ? "foto" : "fotos"} por página`} disabled={busy} onClick={() => { setPerPage(value); invalidate(); }}>{value} {value === 1 ? "foto" : "fotos"}</Button>)}</div></div>
        <div className="photos-pdf-fields">
          <label className="field"><span>Orientação</span><select aria-label="Orientação do PDF" value={options.orientation} disabled={busy} onChange={(e) => { const value = e.target.value; if (value === "auto" || value === "portrait" || value === "landscape") { setOptions((old) => ({ ...old, orientation: value })); invalidate(); } }}><option value="auto">Automática</option><option value="portrait">Retrato</option><option value="landscape">Paisagem</option></select></label>
          <label className="field"><span>Margem</span><select aria-label="Margem do PDF" value={options.margin} disabled={busy} onChange={(e) => { setOptions((old) => ({ ...old, margin: Number(e.target.value) })); invalidate(); }}><option value="0">Sem margem</option><option value="5">Estreita · 5 mm</option><option value="10">Normal · 10 mm</option><option value="20">Ampla · 20 mm</option></select></label>
        </div>
      </section>
      <section className="photos-pdf-settings" aria-label="Nome do arquivo"><h3>Nome do arquivo</h3><label className="editor-name"><input aria-label="Nome do novo PDF" value={name} disabled={busy} onChange={(e) => { setName(e.target.value); report(""); }} /><span>.pdf</span></label></section>
      <section className="photos-pdf-settings" aria-label="Finalize seu documento"><h3>Finalize seu documento</h3><div className="scan-final-actions">
        <Button variant="outline" disabled={busy} onClick={() => void output("preview")}><Eye />Prévia</Button>
        <Button variant="outline" disabled={busy} onClick={() => void output("save")}><Save />Salvar</Button>
        <Button variant="outline" disabled={busy} onClick={() => void output("share")}><Share2 />Compartilhar</Button>
        <Button disabled={busy} onClick={() => void output("download")}><ArrowDownToLine />Baixar</Button>
      </div></section>
    </>}
    <Suspense fallback={<p className="form-message" role="status">Abrindo…</p>}>
      {crop && <CropEditor source={crop.source} onClose={() => setCrop(null)} onApply={(image, source) => { setPhotos((old) => old.map((p) => p.id === crop.id ? { ...p, source, base: image, image } : p)); invalidate(); setCrop(null); }} />}
      {preview && <PDFReader viewerOnly initialFile={preview} onBack={() => setPreview(null)} />}
    </Suspense>
  </section>;
}