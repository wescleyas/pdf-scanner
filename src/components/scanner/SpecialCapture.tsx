import { lazy, Suspense, useRef, useState } from "react";
import { ArrowLeft, Camera, Check, Crop, Eye, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToolGuide } from "./ToolGuide";
import { useBackButton } from "@/hooks/use-back-button";
import { imageFromFile, type ScanPage } from "@/lib/scanner/document";
import {
  captureLabel,
  captureTitles,
  canExportCapture,
  capturePDF,
  type CaptureOrientation,
  type CaptureMode,
} from "@/lib/media/capture";
import { type SavedPDF } from "@/lib/scanner/storage";
import { keepPDF, LocalPDFResult } from "./LocalPDFResult";
import { SortableArea, SortableItem, moveTo } from "./Sortable";
const CameraCapture = lazy(() => import("./Camera").then((m) => ({ default: m.CameraCapture })));
const CropEditor = lazy(() => import("./CropEditor").then((m) => ({ default: m.CropEditor })));
const PortraitStudio = lazy(() => import("./PortraitStudio").then((m) => ({ default: m.PortraitStudio })));
const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));
export function SpecialCapture({
  onBack,
  onSaved,
}: {
  onBack: () => void;
  onSaved: (doc: SavedPDF) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<CaptureMode>("photo");
  const [orientation, setOrientation] = useState<CaptureOrientation>("portrait");
  const [portrait, setPortrait] = useState<string | null>(null);
  const [preview, setPreview] = useState<File | null>(null);
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [camera, setCamera] = useState(false);
  const [crop, setCrop] = useState<ScanPage | null>(null);
  const [result, setResult] = useState<SavedPDF | null>(null);
  const [name, setName] = useState("Foto 3x4");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // With a front waiting for its verso, keep the same simple capture screen as the front step.
  const pending = mode !== "photo" && pages.length % 2 === 1 ? pages[pages.length - 1] : undefined;
  const pairs = Math.floor(pages.length / 2);
  useBackButton(pages.length > 0, () => setPages([]));
  useBackButton(!!result, () => setResult(null));
  useBackButton(!!preview, () => setPreview(null));
  function addImages(images: string[]) {
    if (mode === "photo") {
      const first = images[0];
      if (first) setPortrait(first);
      setCamera(false);
      return;
    }
    appendImages(images);
  }
  function appendImages(images: string[]) {
    setPages((old) => [
      ...old,
      ...images.map((image) => ({
        id: crypto.randomUUID(),
        source: image,
        base: image,
        image,
        filter: "original" as const,
      })),
    ]);
    setCamera(false);
    setResult(null);
  }
  async function importFiles(files: File[]) {
    setBusy(true);
    setError("");
    try {
      const images = [];
      for (const file of files) images.push(await imageFromFile(file));
      addImages(images);
    } catch {
      setError("Uma imagem não pôde ser aberta. Escolha JPG, PNG ou WebP e tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  async function save(previewOnly = false) {
    if (!canExportCapture(mode, pages.length)) return;
    setBusy(true);
    setError("");
    try {
      const blob = await capturePDF(pages, mode, orientation);
      if (previewOnly) { setPreview(new File([blob], `${name || "Documento"}.pdf`, { type: "application/pdf" })); return; }
      const kept = await keepPDF(blob, mode === "photo" ? pages.length : pages.length / 2, name, captureTitles[mode], onSaved);
      setResult(kept.doc);
      setNotice(
        kept.saved
          ? "Documento salvo em Arquivos."
          : "Documento pronto. Baixe uma cópia para guardá-lo.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Não foi possível gerar o PDF. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pdf-tool" aria-label="Digitalização especializada">
      <div className="tool-section-heading">
        <div className="tool-title">
          <Button
            variant="ghost"
            size="icon"
            title="Voltar"
            aria-label="Voltar à etapa anterior"
            disabled={busy}
            onClick={() => (result ? setResult(null) : pages.length ? setPages([]) : onBack())}
          >
            <ArrowLeft />
          </Button>
          <h2>Captura especializada</h2>
        </div>
      </div>
      <ToolGuide tool="capture" />
      {!result && (
        <>
          <fieldset className="choice-row">
            <legend>Documento</legend>
            {(Object.keys(captureTitles) as CaptureMode[]).map((value) => (
              <label key={value} className={mode === value ? "selected" : ""}>
                <input
                  type="radio"
                  name="capture-mode"
                  checked={mode === value}
                  disabled={busy}
                  onChange={() => {
                    setMode(value);
                    setName(captureTitles[value]);
                    setPages([]);
                    setError("");
                  }}
                />
                {captureTitles[value]}
              </label>
            ))}
          </fieldset>
          <div className="media-toolbar capture-actions">
            <Button disabled={busy} onClick={() => setCamera(true)}>
              <Camera />
              {mode === "photo" ? "Tirar foto" : `Capturar ${pages.length % 2 === 0 ? "frente" : "verso"}`}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
              <ImagePlus />
              Importar fotos
            </Button>
          </div>
        </>
      )}
      <input
        ref={input}
        className="hidden"
        type="file"
        multiple={mode !== "photo"}
        accept="image/*"
        aria-label="Selecionar fotos de documentos"
        onChange={(e) => {
          if (e.target.files) void importFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      {error && (
        <p role="alert" className="form-message error-message">
          {error}
        </p>
      )}
      {result && (
        <p className="form-message" role="status">
          {notice}
        </p>
      )}
      {result ? (
        <LocalPDFResult doc={result} />
      ) : !pages.length ? (
        <div className="empty-history">
          <Camera />
          <p>Nenhuma captura adicionada.</p>
        </div>
      ) : pending ? (
        <div className="capture-pending" role="status">
          <img src={pending.image} alt={captureLabel(mode, pages.length - 1)} />
          <div>
            <strong>{captureLabel(mode, pages.length - 1)} pronta</strong>
            <p>Agora capture ou importe o verso.{pairs > 0 ? ` ${pairs} ${pairs === 1 ? "documento completo" : "documentos completos"}.` : ""}</p>
          </div>
          <Button variant="ghost" size="icon" title="Ajustar bordas" aria-label="Ajustar bordas da frente" disabled={busy} onClick={() => setCrop(pending)}><Crop /></Button>
          <Button variant="ghost" size="icon" title="Refazer frente" aria-label="Remover a frente" disabled={busy} onClick={() => setPages((old) => old.slice(0, -1))}><Trash2 /></Button>
        </div>
      ) : (
        <>
          <SortableArea
            ids={pages.map((p) => p.id)}
            onMove={(from, to) => setPages((old) => moveTo(old, from, to))}
            disabled={busy}
          >
            <div className="pdf-pages-grid scan-pages-grid">
              {pages.map((p, index) => (
                <SortableItem
                  key={p.id}
                  id={p.id}
                  label={captureLabel(mode, index)}
                  className="pdf-page-tile"
                >
                  <img className="capture-image" src={p.image} alt={captureLabel(mode, index)} />
                  <div className="pdf-page-caption">
                    <strong>{captureLabel(mode, index)}</strong>
                  </div>
                  <div className="pdf-page-actions">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Ajustar bordas"
                      aria-label={`Ajustar bordas de ${captureLabel(mode, index)}`}
                      disabled={busy}
                      onClick={() => mode === "photo" ? setPortrait(p.source) : setCrop(p)}
                    >
                      <Crop />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Remover captura"
                      aria-label={`Remover ${captureLabel(mode, index)}`}
                      disabled={busy}
                      onClick={() => setPages((old) => old.filter((entry) => entry.id !== p.id))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </SortableItem>
              ))}
            </div>
          </SortableArea>
          <label className="field">
            <span>Nome do documento</span>
            <input value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
          </label>
          {mode !== "photo" && <div className="field"><span>Orientação</span><Select value={orientation} onValueChange={(v) => { if (v === "portrait" || v === "landscape") setOrientation(v); }}><SelectTrigger aria-label="Orientação do documento"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="portrait">Retrato</SelectItem><SelectItem value="landscape">Paisagem</SelectItem></SelectContent></Select></div>}
          <div className="capture-final-actions">
          <Button variant="outline" disabled={busy || !canExportCapture(mode, pages.length)} onClick={() => void save(true)}><Eye />Prévia</Button>
          <Button
            disabled={busy || !canExportCapture(mode, pages.length)}
            onClick={() => void save()}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Check />}
            {busy ? "Salvando…" : "Gerar PDF"}
          </Button>
          </div>
        </>
      )}
      <Suspense
        fallback={
          <p className="form-message" role="status">
            Preparando câmera…
          </p>
        }
      >
        {camera && (
          <CameraCapture
            single={mode === "photo"}
            onClose={() => setCamera(false)}
            onCapture={addImages}
            onImport={() => {
              setCamera(false);
              input.current?.click();
            }}
          />
        )}
        {crop && (
          <CropEditor
            source={crop.source}
            onClose={() => setCrop(null)}
            onApply={(image, source) => {
              setPages((old) =>
                old.map((p) => (p.id === crop.id ? { ...p, source, base: image, image } : p)),
              );
              setCrop(null);
            }}
          />
        )}
        {portrait && <PortraitStudio source={portrait} onClose={() => setPortrait(null)} onChangePhoto={() => input.current?.click()} onUse={(image) => { appendImages([image]); setPortrait(null); }} />}
        {preview && <PDFReader viewerOnly initialFile={preview} onBack={() => setPreview(null)} />}
      </Suspense>
    </section>
  );
}
