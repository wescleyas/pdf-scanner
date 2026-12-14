import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, Eye, ImagePlus, RotateCw, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBackButton } from "@/hooks/use-back-button";
import { portraitBoard, portraitDefaults, portraitBlob, portraitPrintPDF, renderPortrait, type PortraitPaper, type PortraitSettings } from "@/lib/media/portrait";
import { downloadMedia } from "@/lib/media/files";
import { downloadPDF, type SavedPDF } from "@/lib/scanner/storage";
const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));

export function PortraitStudio({ source, onChangePhoto, onUse, onClose }: { source: string; onChangePhoto: () => void; onUse: (image: string) => void; onClose: () => void }) {
  const [settings, setSettings] = useState<PortraitSettings>({ ...portraitDefaults });
  const [final, setFinal] = useState<string | null>(null);
  const [format, setFormat] = useState<"image/png" | "image/jpeg">("image/png");
  const [paper, setPaper] = useState<PortraitPaper>("a4");
  const [copies, setCopies] = useState(6);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<SavedPDF | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  useBackButton(true, onClose);
  useBackButton(!!final, () => setFinal(null));
  useBackButton(!!preview, () => setPreview(null));
  useEffect(() => { setSettings({ ...portraitDefaults }); setFinal(null); }, [source]);
  useEffect(() => {
    let active = true;
    setProcessing(settings.background === "white");
    setError("");
    void renderPortrait(source, settings, 300).then((rendered) => {
      if (!active || !canvas.current) return;
      canvas.current.width = rendered.width; canvas.current.height = rendered.height;
      canvas.current.getContext("2d")?.drawImage(rendered, 0, 0);
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Não foi possível abrir a foto. Escolha outra imagem."); })
      .finally(() => { if (active) setProcessing(false); });
    return () => { active = false; };
  }, [source, settings]);
  function update<K extends keyof PortraitSettings>(key: K, value: PortraitSettings[K]) { setSettings((old) => ({ ...old, [key]: value })); }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível gerar a foto."); }
    finally { setBusy(false); }
  }
  async function board(download: boolean) {
    if (!final) return;
    const blob = await portraitPrintPDF(final, paper, copies);
    setPreview({ id: "portrait-preview", blob, pages: 1, name: "Fotos 3x4", created: Date.now(), thumbnail: "" });
    if (download) downloadPDF(blob, "Fotos 3x4");
  }
  if (preview) return <Suspense fallback={<p role="status">Abrindo prévia…</p>}><PDFReader viewerOnly initialFile={new File([preview.blob], "Fotos 3x4.pdf", { type: "application/pdf" })} onBack={() => setPreview(null)} /></Suspense>;
  if (typeof document === "undefined") return null;
  return createPortal(<div className="modal-backdrop portrait-backdrop" role="dialog" aria-modal="true" aria-label="Foto 3 × 4">
    <section className="crop-modal portrait-modal">
      <header><div><span className="eyebrow">FOTO 3 × 4</span><h2>{final ? "Sua foto" : "Enquadrar foto"}</h2></div><Button variant="ghost" size="icon" aria-label="Fechar foto 3x4" onClick={onClose}><X /></Button></header>
      {final ? <img className="portrait-final" src={final} alt="Foto 3x4 final" /> : <>
        <div className="portrait-stage" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, panX: settings.x, panY: settings.y }; }} onPointerMove={(e) => {
          const start = drag.current;
          if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setSettings((old) => ({ ...old, x: start.panX + (e.clientX - start.x) / rect.width, y: start.panY + (e.clientY - start.y) / rect.height }));
        }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          <canvas ref={canvas} aria-label="Prévia do enquadramento 3x4" />
          {processing && <p className="portrait-processing" role="status">Removendo fundo…</p>}
          <svg viewBox="0 0 300 400" className="portrait-guides" aria-hidden="true"><ellipse cx="150" cy="155" rx="73" ry="102" /><path d="M35 390 Q35 295 112 277 M265 390 Q265 295 188 277" /><path className="portrait-align" d="M0 150 H300 M150 0 V400 M0 40 H300 M0 270 H300" /></svg>
        </div>
        <div className="portrait-adjustments">
          <label className="field"><span>Zoom</span><input aria-label="Zoom da foto" type="range" min="1" max="4" step="0.01" value={settings.zoom} onChange={(e) => update("zoom", Number(e.target.value))} /></label>
          <label className="field"><span>Brilho</span><input aria-label="Brilho da foto" type="range" min="-50" max="50" value={settings.brightness} onChange={(e) => update("brightness", Number(e.target.value))} /></label>
          <label className="field"><span>Contraste</span><input aria-label="Contraste da foto" type="range" min="-50" max="50" value={settings.contrast} onChange={(e) => update("contrast", Number(e.target.value))} /></label>
          <div className="field"><span>Fundo</span><Select value={settings.background} onValueChange={(v) => { if (v === "original" || v === "white" || v === "gray") update("background", v); }}><SelectTrigger aria-label="Fundo da foto"><SelectValue /></SelectTrigger><SelectContent className="portrait-select"><SelectItem value="original">Original</SelectItem><SelectItem value="white">Branco</SelectItem><SelectItem value="gray">Cinza claro</SelectItem></SelectContent></Select></div>
        </div>
        {settings.background === "white" && <p className="form-message">O ambiente é removido no aparelho, preservando rosto, cabelo, pescoço e ombros. Confira os contornos antes de confirmar.</p>}
        {settings.background === "gray" && <p className="form-message">O cinza claro funciona melhor em fundos lisos. Confira cabelos e contornos antes de confirmar.</p>}
        <div className="portrait-tools">
          <Button variant="outline" disabled={busy} onClick={() => setSettings((old) => ({ ...old, rotation: (old.rotation + 90) % 360, x: 0, y: 0 }))}><RotateCw />Girar</Button>
          <Button variant="outline" disabled={busy} onClick={() => setSettings({ ...portraitDefaults })} title="Resetar enquadramento"><Undo2 />Resetar</Button>
          <Button variant="outline" disabled={busy} onClick={onChangePhoto}><ImagePlus />Trocar foto</Button>
        </div>
        <Button className="w-full" disabled={busy || processing} onClick={() => void run(async () => { const rendered = await renderPortrait(source, settings); setFinal(rendered.toDataURL("image/png")); })}><Check />{busy ? "Preparando…" : processing ? "Removendo fundo…" : "Confirmar foto 3x4"}</Button>
      </>}
      {final && <>
        <div className="field"><span>Formato</span><Select value={format} onValueChange={(v) => { if (v === "image/png" || v === "image/jpeg") setFormat(v); }}><SelectTrigger aria-label="Formato da foto"><SelectValue /></SelectTrigger><SelectContent className="portrait-select"><SelectItem value="image/png">PNG</SelectItem><SelectItem value="image/jpeg">JPEG</SelectItem></SelectContent></Select></div>
        <div className="portrait-tools"><Button disabled={busy} onClick={() => void run(async () => { downloadMedia(await portraitBlob(source, settings, format), `foto-3x4.${format === "image/png" ? "png" : "jpg"}`); })}><Download />Baixar foto 3x4</Button><Button variant="outline" onClick={() => setFinal(null)}><Undo2 />Refazer</Button></div>
        <Button variant="outline" className="w-full" onClick={() => onUse(final)}><Check />Usar no cadastro/documento</Button>
        <div className="portrait-print"><h3>Prancha para impressão</h3><div className="portrait-adjustments">
          <div className="field"><span>Folha</span><Select value={paper} onValueChange={(v) => { if (v === "a4" || v === "10x15") { setPaper(v); setCopies((n) => Math.min(n, portraitBoard(v, n).capacity)); } }}><SelectTrigger aria-label="Folha da prancha"><SelectValue /></SelectTrigger><SelectContent className="portrait-select"><SelectItem value="a4">A4</SelectItem><SelectItem value="10x15">10 × 15 cm</SelectItem></SelectContent></Select></div>
          <label className="field"><span>Fotos</span><input aria-label="Quantidade de fotos" type="number" min="1" max={portraitBoard(paper, copies).capacity} value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(portraitBoard(paper, copies).capacity, Number(e.target.value) || 1)))} /></label>
        </div><div className="portrait-tools"><Button variant="outline" disabled={busy} onClick={() => void run(() => board(false))}><Eye />Prévia da prancha</Button><Button disabled={busy} onClick={() => void run(() => board(true))}><Download />Baixar prancha</Button></div></div>
      </>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}
    </section>
  </div>, document.body);
}