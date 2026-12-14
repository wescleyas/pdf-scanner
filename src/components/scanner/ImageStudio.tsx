import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowLeft, Crop, FileText, ImagePlus, Loader2, Pencil, RotateCw, Save, Share2, Type, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { useBackButton } from "@/hooks/use-back-button";
import { baseName, canvasBlob, checkPixels, downloadMedia } from "@/lib/media/files";
import {
  croppedBlob,
  cropInteractionAt,
  cropSelection,
  editedSize,
  initialEdits,
  mediaSize,
  moveCrop,
  moveTextMark,
  renderEditedImage,
  resizeCrop,
  textMarkAt,
  textMarkBounds,
  transformMarks,
  type CropHandle,
  type CropRect,
  type ImageEdits,
  type ImageFilter,
  type ImageMark,
  type Point,
} from "@/lib/media/image-editor";
import { saveImage } from "@/lib/media/image-storage";
import { saveDocument, type SavedPDF } from "@/lib/scanner/storage";
import { PDFReader } from "./PDFReader";
import { vibrate } from "@/lib/scanner/feedback";

type Tab = "Recorte" | "Orientação" | "Ajustes" | "Filtros" | "Marcação" | "Saída";
type CropGesture = { kind: "create" | "move" | "resize"; start: Point; original: CropRect; handle: CropHandle | null };
type TextGesture = { index: number; start: Point; origin: Point };

export function ImageStudio({ onBack, onSaved }: { onBack: () => void; onSaved: (doc: SavedPDF) => void }) {
  const input = useRef<HTMLInputElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Point | null>(null), stroke = useRef<Point[]>([]), savedId = useRef<string | null>(null);
  const cropGesture = useRef<CropGesture | null>(null), textGesture = useRef<TextGesture | null>(null);
  const [file, setFile] = useState<File | null>(null), [working, setWorking] = useState<Blob | null>(null);
  const [source, setSource] = useState(""), [size, setSize] = useState({ width: 1, height: 1 }), [originalSize, setOriginalSize] = useState({ width: 1, height: 1 });
  const [edits, setEdits] = useState<ImageEdits>({ ...initialEdits }), [marks, setMarks] = useState<ImageMark[]>([]);
  const [tab, setTab] = useState<Tab>("Ajustes"), [before, setBefore] = useState(false);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [markTool, setMarkTool] = useState<"pen" | "text">("pen"), [text, setText] = useState(""), [ink, setInk] = useState("--annotation-redact"), [markSize, setMarkSize] = useState(3);
  const [selectedText, setSelectedText] = useState<number | null>(null);
  const [width, setWidth] = useState(1200), [format, setFormat] = useState("image/jpeg"), [quality, setQuality] = useState(90), [background, setBackground] = useState("white"), [name, setName] = useState("");
  const [result, setResult] = useState<Blob | null>(null), [estimate, setEstimate] = useState(0);
  const [busy, setBusy] = useState(false), [rendering, setRendering] = useState(false), [error, setError] = useState(""), [status, setStatus] = useState("");
  const [pdf, setPDF] = useState<File | null>(null);

  useEffect(() => {
    if (!file) { setSource(""); return; }
    const url = URL.createObjectURL(file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const native = editedSize(size.width, size.height, edits.rotation);
  let output = native, widthError = "";
  try { output = editedSize(size.width, size.height, edits.rotation, width); }
  catch (cause) { widthError = cause instanceof Error ? cause.message : "Informe uma largura válida."; }
  const bg = format === "image/jpeg" && background === "transparent" ? "white" : background;

  useEffect(() => {
    setResult(null); savedId.current = null; setStatus(""); setRendering(false);
    if (!working || widthError) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setRendering(true);
      void (async () => {
        let rendered: HTMLCanvasElement | null = null;
        try {
          rendered = await renderEditedImage(working, edits, marks, width, bg, 900_000);
          const blob = await canvasBlob(rendered, format, quality / 100);
          if (cancelled) return;
          const decoded = await createImageBitmap(blob);
          try {
            if (cancelled) return;
            const target = canvas.current, ctx = target?.getContext("2d");
            if (target && ctx) { target.width = rendered.width; target.height = rendered.height; ctx.drawImage(decoded, 0, 0, target.width, target.height); }
          } finally { decoded.close(); }
          const actual = editedSize(size.width, size.height, edits.rotation, width);
          setEstimate(Math.round(blob.size * actual.width * actual.height / (rendered.width * rendered.height)));
          setError("");
        } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : "Não foi possível mostrar a prévia."); }
        finally { if (rendered) { rendered.width = 0; rendered.height = 0; } if (!cancelled) setRendering(false); }
      })();
    }, 90);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [working, edits, marks, width, bg, format, quality, widthError, size]);

  function clearEdits() {
    setEdits({ ...initialEdits }); setMarks([]); setCrop(null); setSelectedText(null);
    gesture.current = null; cropGesture.current = null; textGesture.current = null;
  }
  function reset() { setFile(null); setWorking(null); setResult(null); setError(""); setStatus(""); clearEdits(); }
  useBackButton(!!file, reset);
  function restore() { if (!file) return; setWorking(file); setSize(originalSize); setWidth(originalSize.width); clearEdits(); }
  async function choose(chosen: File) {
    setBusy(true); setError("");
    try {
      const bitmap = await createImageBitmap(chosen);
      try {
        checkPixels(bitmap.width, bitmap.height);
        const dims = { width: bitmap.width, height: bitmap.height };
        setOriginalSize(dims); setSize(dims); setWidth(dims.width); setFile(chosen); setWorking(chosen); setName(baseName(chosen.name)); setBefore(false); setResult(null); clearEdits();
      } finally { bitmap.close(); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Escolha JPG, PNG ou WebP."); }
    finally { setBusy(false); }
  }
  function orientation(action: "rotate" | "flipH" | "flipV", turns = 1) {
    setCrop(null); setSelectedText(null);
    if (action === "rotate") {
      const rotation = (edits.rotation + 90 * turns) % 360;
      setEdits((old) => ({ ...old, rotation, flipH: turns % 2 ? old.flipV : old.flipH, flipV: turns % 2 ? old.flipH : old.flipV }));
      setWidth(editedSize(size.width, size.height, rotation).width);
      setMarks((old) => { let next = old; for (let i = 0; i < turns; i++) next = transformMarks(next, "rotate"); return next; });
    } else {
      setEdits((old) => ({ ...old, [action]: !old[action] }));
      setMarks((old) => transformMarks(old, action));
    }
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) };
  }
  function startGesture(e: React.PointerEvent<HTMLCanvasElement>) {
    if (busy || before || (tab !== "Recorte" && tab !== "Marcação")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    if (tab === "Recorte") {
      const interaction = crop ? cropInteractionAt(crop, p) : null;
      if (crop && interaction) {
        cropGesture.current = { kind: interaction === "move" ? "move" : "resize", start: p, original: crop, handle: interaction === "move" ? null : interaction };
      } else {
        const next = { x: p.x, y: p.y, width: 0, height: 0 };
        cropGesture.current = { kind: "create", start: p, original: next, handle: null };
        setCrop(next);
      }
      return;
    }
    if (markTool === "text") {
      const index = textMarkAt(marks, p, native.width, native.height);
      if (index >= 0) {
        const mark = marks[index];
        if (mark?.kind !== "text") return;
        setSelectedText(index); setText(mark.text);
        textGesture.current = { index, start: p, origin: mark.point };
      } else if (text.trim()) {
        const mark: ImageMark = { kind: "text", point: p, text: text.trim(), color: getComputedStyle(document.documentElement).getPropertyValue(ink).trim(), size: markSize / 100 };
        setMarks((old) => [...old, mark]);
        setSelectedText(marks.length);
        textGesture.current = { index: marks.length, start: p, origin: p };
      } else setSelectedText(null);
      return;
    }
    gesture.current = p; stroke.current = [p];
    setMarks((old) => [...old, { kind: "pen", points: [p], color: getComputedStyle(document.documentElement).getPropertyValue(ink).trim(), size: markSize / 500 }]);
  }
  function moveGesture(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = point(e);
    const movingText = textGesture.current;
    if (movingText) {
      const destination = { x: movingText.origin.x + p.x - movingText.start.x, y: movingText.origin.y + p.y - movingText.start.y };
      setMarks((old) => old.map((mark, index) => index === movingText.index && mark.kind === "text" ? moveTextMark(mark, destination, native.width, native.height) : mark));
      return;
    }
    const movingCrop = cropGesture.current;
    if (movingCrop) {
      if (movingCrop.kind === "create") setCrop(cropSelection(movingCrop.start, p, null, native.width, native.height));
      else if (movingCrop.kind === "move") setCrop(moveCrop(movingCrop.original, p.x - movingCrop.start.x, p.y - movingCrop.start.y));
      else if (movingCrop.handle) setCrop(resizeCrop(movingCrop.original, movingCrop.handle, p));
      return;
    }
    const start = gesture.current;
    if (!start) return;
    stroke.current = [...stroke.current, p];
    setMarks((old) => old.map((m, i) => i === old.length - 1 && m.kind === "pen" ? { ...m, points: [...stroke.current] } : m));
  }
  function endGesture() { gesture.current = null; cropGesture.current = null; textGesture.current = null; }
  async function applyCrop() {
    if (!working || !crop || crop.width < .005 || crop.height < .005) return;
    setBusy(true); let rendered: HTMLCanvasElement | null = null;
    try {
      rendered = await renderEditedImage(working, edits, marks);
      const next = await croppedBlob(rendered, crop);
      setWorking(next.blob); setSize({ width: next.width, height: next.height }); setWidth(next.width); clearEdits();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível recortar."); }
    finally { if (rendered) { rendered.width = 0; rendered.height = 0; } setBusy(false); }
  }

  const extension = format === "image/jpeg" ? "jpg" : format === "image/png" ? "png" : "webp";
  const filename = `${baseName(name || "Imagem")}.${extension}`;
  async function makeOutput() {
    if (result) return result;
    if (!working) throw new Error("Escolha uma imagem.");
    const rendered = await renderEditedImage(working, edits, marks, width, bg);
    try { const blob = await canvasBlob(rendered, format, quality / 100); setResult(blob); return blob; }
    finally { rendered.width = 0; rendered.height = 0; }
  }
  async function finish(action: "download" | "save" | "pdf" | "share") {
    if (busy || widthError || !name.trim()) return;
    setBusy(true); setError(""); setStatus("");
    try {
      const blob = await makeOutput();
      if (action === "download") downloadMedia(blob, filename);
      else if (action === "save") {
        const id = savedId.current ?? crypto.randomUUID();
        await saveImage({ id, name: filename, created: Date.now(), width: output.width, height: output.height, blob });
        savedId.current = id; vibrate(18); setStatus("Imagem salva em Arquivos.");
      } else if (action === "share") {
        const share = new File([blob], filename, { type: format });
        if (navigator.canShare?.({ files: [share] })) {
          try { await navigator.share({ files: [share], title: baseName(name) }); }
          catch (cause) { if (!(cause instanceof DOMException && cause.name === "AbortError")) downloadMedia(blob, filename); }
        } else { downloadMedia(blob, filename); setStatus("Compartilhamento indisponível. Download iniciado."); }
      } else {
        const { PDFDocument } = await import("pdf-lib");
        const doc = await PDFDocument.create();
        // Convert WebP locally to PNG for embedding. Never carry original metadata.
        const rendered = await renderEditedImage(working ?? blob, edits, marks, width, bg);
        try {
          const png = await canvasBlob(rendered);
          const image = await doc.embedPng(await png.arrayBuffer());
          const page = doc.addPage([output.width * .75, output.height * .75]);
          page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
          const bytes = await doc.save();
          const pdfBlob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
          const saved: SavedPDF = { id: crypto.randomUUID(), name: baseName(name), created: Date.now(), pages: 1, thumbnail: "", blob: pdfBlob };
          await saveDocument(saved); onSaved(saved); vibrate(18); setPDF(new File([pdfBlob], `${saved.name}.pdf`, { type: "application/pdf" }));
        } finally { rendered.width = 0; rendered.height = 0; }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar. Você pode tentar baixar."); }
    finally { setBusy(false); }
  }

  const selectedMark = selectedText === null ? undefined : marks[selectedText];
  const selectedBounds = selectedMark?.kind === "text" ? textMarkBounds(selectedMark, native.width, native.height) : null;

  return <section className="pdf-tool image-studio" aria-label="Estúdio de imagens">
    <div className="tool-section-heading"><div className="tool-title"><Button variant="ghost" size="icon" title="Voltar" aria-label="Voltar à etapa anterior" disabled={busy} onClick={() => file ? reset() : onBack()}><ArrowLeft /></Button><h2>Estúdio de imagens</h2></div><Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><ImagePlus />Abrir</Button></div>
    <ToolGuide tool="image-studio" compact />
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Selecionar imagem para converter" onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); e.target.value = ""; }} />
    {error && <p role="alert" className="form-message error-message">{error}</p>}{status && <p role="status" className="media-meta">{status}</p>}
    {!file ? <div className="empty-history"><ImagePlus /><p>Nenhuma imagem selecionada.</p></div> : <>
      <div className="image-compare" role="group" aria-label="Comparação"><Button variant={before ? "secondary" : "ghost"} aria-pressed={before} onClick={() => setBefore(true)}>Antes</Button><Button variant={!before ? "secondary" : "ghost"} aria-pressed={!before} onClick={() => setBefore(false)}>Depois</Button><span>{before ? `${originalSize.width} × ${originalSize.height} px · ${mediaSize(file.size)}` : `${output.width} × ${output.height} px · ${result ? mediaSize(result.size) : `≈ ${mediaSize(estimate)}`}`}</span>{rendering && <Loader2 className="animate-spin" aria-label="Atualizando prévia" />}</div>
      <div className="image-edit-stage"><div className="image-canvas-wrap">
        <img src={source || undefined} alt="Imagem original" hidden={!before} />
        <canvas ref={canvas} aria-label="Imagem editada" hidden={before} className={tab === "Recorte" || tab === "Marcação" ? "image-interactive" : ""} onPointerDown={startGesture} onPointerMove={moveGesture} onPointerUp={(e) => { moveGesture(e); endGesture(); }} onPointerCancel={endGesture} />
        {crop && !before && tab === "Recorte" && <svg className="image-crop-overlay" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          <path className="image-crop-shade" fillRule="evenodd" d={`M0 0H1000V1000H0Z M${crop.x * 1000} ${crop.y * 1000}v${crop.height * 1000}h${crop.width * 1000}v-${crop.height * 1000}Z`} />
          <rect x={crop.x * 1000} y={crop.y * 1000} width={crop.width * 1000} height={crop.height * 1000} />
          {(["nw", "ne", "sw", "se"] as CropHandle[]).map((handle) => {
            const x = (crop.x + (handle === "ne" || handle === "se" ? crop.width : 0)) * 1000;
            const y = (crop.y + (handle === "sw" || handle === "se" ? crop.height : 0)) * 1000;
            return <rect key={handle} className="image-crop-handle" x={x - 16} y={y - 16} width="32" height="32" rx="7" />;
          })}
        </svg>}
        {selectedBounds && !before && tab === "Marcação" && markTool === "text" && <svg className="image-text-overlay" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><rect className="image-text-selection" x={selectedBounds.x * 1000} y={selectedBounds.y * 1000} width={selectedBounds.width * 1000} height={selectedBounds.height * 1000} /></svg>}
      </div></div>
      <div className="image-tabs" role="group" aria-label="Edição de imagem">{(["Recorte", "Orientação", "Ajustes", "Filtros", "Marcação", "Saída"] as Tab[]).map((item) => <Button key={item} disabled={busy} variant={tab === item ? "secondary" : "ghost"} aria-pressed={tab === item} onClick={() => { setTab(item); setBefore(false); setSelectedText(null); endGesture(); }}>{item}</Button>)}</div>
      <div className="image-controls">
        {tab === "Recorte" && <>
          <div className="image-buttons"><Button disabled={busy || !crop || crop.width < .005 || crop.height < .005} onClick={() => void applyCrop()}><Crop />Recortar</Button></div>
          <p className="media-meta">Arraste para criar. Mova pela área central ou redimensione pelos cantos, sem proporção fixa.</p>
          <div className="media-settings">{(["x", "y", "width", "height"] as const).map((key) => <label className="field" key={key}><span>{{ x: "Esquerda %", y: "Topo %", width: "Largura %", height: "Altura %" }[key]}</span><input type="number" min="0" max="100" value={Math.round((crop?.[key] ?? (key === "width" || key === "height" ? 1 : 0)) * 100)} disabled={busy} onChange={(e) => {
            const current = crop ?? { x: 0, y: 0, width: 1, height: 1 };
            const value = Math.max(0, Math.min(1, Number(e.target.value) / 100));
            const next = { ...current, [key]: value };
            next.width = Math.min(next.width, 1 - next.x); next.height = Math.min(next.height, 1 - next.y);
            setCrop(next);
          }} /></label>)}</div>
        </>}
        {tab === "Orientação" && <div className="image-buttons"><Button variant="outline" disabled={busy} onClick={() => orientation("rotate")}><RotateCw />Girar 90°</Button><Button variant="outline" disabled={busy} onClick={() => orientation("rotate", 2)}><RotateCw />Girar 180°</Button><Button variant="outline" disabled={busy} onClick={() => orientation("flipH")}>Espelhar H</Button><Button variant="outline" disabled={busy} onClick={() => orientation("flipV")}>Espelhar V</Button></div>}
        {tab === "Ajustes" && <div className="media-settings">{(["brightness", "contrast", "saturation", "sharpness"] as const).map((key) => <label className="field" key={key}><span>{{ brightness: "Brilho", contrast: "Contraste", saturation: "Saturação", sharpness: "Nitidez" }[key]} · {edits[key]}</span><input type="range" min={key === "sharpness" ? 0 : -100} max="100" value={edits[key]} disabled={busy} onChange={(e) => setEdits((old) => ({ ...old, [key]: Number(e.target.value) }))} /></label>)}<Button variant="outline" disabled={busy} onClick={() => setEdits((old) => ({ ...old, brightness: 0, contrast: 0, saturation: 0, sharpness: 0 }))}><Undo2 />Resetar</Button></div>}
        {tab === "Filtros" && <div className="image-buttons">{([["original", "Original"], ["bw", "P&B"], ["sepia", "Sépia"], ["contrast", "Alto contraste"]] as [ImageFilter, string][]).map(([id, label]) => <Button key={id} disabled={busy} variant={edits.filter === id ? "secondary" : "outline"} aria-pressed={edits.filter === id} onClick={() => setEdits((old) => ({ ...old, filter: id }))}>{label}</Button>)}</div>}
        {tab === "Marcação" && <>
          <div className="image-buttons"><Button disabled={busy} variant={markTool === "pen" ? "secondary" : "outline"} aria-pressed={markTool === "pen"} onClick={() => { setMarkTool("pen"); setSelectedText(null); }}><Pencil />Caneta</Button><Button disabled={busy} variant={markTool === "text" ? "secondary" : "outline"} aria-pressed={markTool === "text"} onClick={() => { setMarkTool("text"); setSelectedText(null); }}><Type />Texto</Button><Button variant="outline" size="icon" title="Desfazer marca" aria-label="Desfazer marca" disabled={busy || !marks.length} onClick={() => { setMarks((old) => old.slice(0, -1)); setSelectedText(null); }}><Undo2 /></Button></div>
          <div className="media-settings">
            {markTool === "text" && <label className="field"><span>Texto</span><input value={text} maxLength={100} disabled={busy} onChange={(e) => {
              const value = e.target.value; setText(value);
              if (selectedText !== null) setMarks((old) => old.map((mark, index) => index === selectedText && mark.kind === "text" ? { ...mark, text: value } : mark));
            }} /></label>}
            <label className="field"><span>Cor</span><select aria-label="Cor da marca" value={ink} disabled={busy} onChange={(e) => setInk(e.target.value)}><option value="--annotation-redact">Preto</option><option value="--paper">Branco</option><option value="--image-mark-red">Vermelho</option></select></label>
            <label className="field"><span>Tamanho · {markSize}</span><input type="range" min="1" max={markTool === "text" ? 12 : 8} value={markSize} disabled={busy} onChange={(e) => setMarkSize(Number(e.target.value))} /></label>
          </div>
          {markTool === "text" && <p className="media-meta">Toque em um texto para selecioná-lo e arraste para mover.</p>}
        </>}
        {tab === "Saída" && <><div className="media-settings"><label className="field"><span>Formato</span><select aria-label="Formato" disabled={busy} value={format} onChange={(e) => setFormat(e.target.value)}><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label><label className="field"><span>Largura (px)</span><input type="number" min="1" value={width || ""} disabled={busy} onChange={(e) => setWidth(Number(e.target.value))} /></label><label className="field"><span>Qualidade · {quality}%</span><input type="range" min="10" max="100" value={quality} disabled={busy || format === "image/png"} onChange={(e) => setQuality(Number(e.target.value))} /></label><label className="field"><span>Fundo</span><select aria-label="Fundo" value={bg} disabled={busy} onChange={(e) => setBackground(e.target.value)}><option value="white">Branco</option><option value="black">Preto</option>{format !== "image/jpeg" && <option value="transparent">Transparente</option>}</select></label></div>{width > native.width && !widthError && <p className="media-meta">Ampliação pode reduzir a nitidez.</p>}{widthError && <p role="alert" className="media-meta text-destructive">{widthError}</p>}<p className="media-meta">{format === "image/png" ? "PNG sem perdas · " : ""}Metadados e localização removidos.</p></>}
      </div>
      <div className="image-output"><label className="field"><span>Nome</span><input aria-label="Nome da imagem" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} /></label><div className="image-buttons"><Button disabled={busy || !!widthError || !name.trim()} onClick={() => void finish("download")}>{busy ? <Loader2 className="animate-spin" /> : <ArrowDownToLine />}Baixar</Button><Button variant="outline" disabled={busy || !!widthError || !name.trim()} onClick={() => void finish("save")}><Save />Salvar Arquivos</Button><Button variant="outline" disabled={busy || !!widthError || !name.trim()} onClick={() => void finish("pdf")}><FileText />Enviar PDF</Button><Button variant="outline" disabled={busy || !!widthError || !name.trim()} onClick={() => void finish("share")}><Share2 />Compartilhar</Button><Button variant="ghost" size="icon" title="Restaurar original" aria-label="Restaurar original" disabled={busy} onClick={restore}><Undo2 /></Button></div>{result && <p role="status" className="media-meta">{filename} · {output.width} × {output.height} px · {mediaSize(result.size)}</p>}</div>
    </>}
    {pdf && <PDFReader viewerOnly initialFile={pdf} onBack={() => setPDF(null)} />}
  </section>;
}
