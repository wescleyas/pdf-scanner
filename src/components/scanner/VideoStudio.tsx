import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowLeft, Film, ImageDown, Loader2, Scissors, Square, Play, Pause, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { useBackButton } from "@/hooks/use-back-button";
import { baseName, canvasBlob, checkPixels, downloadMedia, validateVideoFile, validateVideoRange } from "@/lib/media/files";

export function VideoStudio({ onBack }: { onBack: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const controller = useRef<AbortController | null>(null);
  const previewRange = useRef<{ start: number; end: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [mute, setMute] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState("");
  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);
  useEffect(() => {
    if (!result) { setResultUrl(""); return; }
    const source = URL.createObjectURL(result);
    setResultUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [result]);
  useEffect(() => () => controller.current?.abort(), []);
  // Animation frames stop previews more precisely than the browser's coarse timeupdate event.
  useEffect(() => {
    if (!previewing) return;
    let frameId = 0;
    const tick = () => {
      const element = video.current;
      const range = previewRange.current;
      if (!element || !range) return;
      if (element.currentTime >= range.end) {
        element.pause();
        element.currentTime = range.end;
        previewRange.current = null;
        setPreviewing(false);
        return;
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [previewing]);
  function stopPreview() {
    previewRange.current = null;
    setPreviewing(false);
    video.current?.pause();
  }
  function reset() {
    controller.current?.abort();
    stopPreview();
    setFile(null); setResult(null); setError(""); setStatus(""); setDuration(0); setMute(false); setSeeking(false);
  }
  function newCut() { setResult(null); setStatus(""); setError(""); setSeeking(false); }
  useBackButton(!!file, reset);
  useBackButton(!!result, newCut);
  let rangeError = "";
  if (duration) {
    try { validateVideoRange(start, end, duration); }
    catch (cause) { rangeError = cause instanceof Error ? cause.message : "Informe um trecho válido."; }
  }
  const ready = duration > 0 && !rangeError;
  async function preview() {
    const element = video.current;
    if (!element || !ready) return;
    setError(""); setStatus("");
    element.pause();
    element.currentTime = start;
    element.muted = mute;
    previewRange.current = { start, end };
    setPreviewing(true);
    try { await element.play(); }
    catch { stopPreview(); setError("Toque no player para reproduzir este vídeo."); }
  }
  async function frame() {
    const element = video.current;
    if (!element || !file || !duration || element.seeking || element.readyState < 2) return;
    stopPreview(); setBusy(true); setError(""); setStatus("");
    try {
      checkPixels(element.videoWidth, element.videoHeight);
      const canvas = document.createElement("canvas");
      canvas.width = element.videoWidth; canvas.height = element.videoHeight;
      try {
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Não foi possível capturar o quadro.");
        ctx.drawImage(element, 0, 0);
        downloadMedia(await canvasBlob(canvas), `${baseName(name || file.name)}_${element.currentTime.toFixed(2)}s.png`);
      } finally { canvas.width = 0; canvas.height = 0; }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível capturar o quadro."); }
    finally { setBusy(false); }
  }
  async function run() {
    if (!file || !ready || controller.current) return;
    stopPreview(); setBusy(true); setCancelling(false); setError(""); setStatus(""); setProgress(0);
    const abort = new AbortController();
    controller.current = abort;
    try {
      validateVideoRange(start, end, duration);
      const { exportVideo } = await import("@/lib/media/video");
      const blob = await exportVideo(file, start, end, mute, setProgress, abort.signal);
      if (!abort.signal.aborted) setResult(blob);
    } catch (cause) {
      if (abort.signal.aborted) setStatus("Exportação cancelada. Seu vídeo original foi mantido.");
      else setError(cause instanceof Error ? cause.message : "Não foi possível exportar. Tente um trecho menor.");
    } finally {
      if (controller.current === abort) controller.current = null;
      setBusy(false); setCancelling(false);
    }
  }
  return (
    <section className="pdf-tool video-studio" aria-label="Estúdio de vídeos">
      <div className="tool-section-heading">
        <div className="tool-title">
          <Button variant="ghost" size="icon" title="Voltar" aria-label="Voltar à etapa anterior" disabled={busy}
            onClick={() => result ? newCut() : file ? reset() : onBack()}><ArrowLeft /></Button>
          <h2>Estúdio de vídeos</h2>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Film />Escolher vídeo</Button>
      </div>
      <ToolGuide tool="video-studio" collapsed />
      <input ref={input} className="hidden" type="file" accept="video/*" aria-label="Selecionar vídeo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          setError(""); setStatus("");
          if (f) {
            try {
              validateVideoFile(f, (type) => document.createElement("video").canPlayType(type));
              stopPreview(); setFile(f); setResult(null); setDuration(0); setStart(0); setEnd(0);
              setName(baseName(f.name));
              setSeeking(false);
            } catch (cause) { setError(cause instanceof Error ? cause.message : "Escolha um vídeo MP4 ou WebM."); }
          }
          e.target.value = "";
        }} />
      {error && <p role="alert" className="form-message error-message">{error}</p>}
      {status && <p role="status" className="media-meta">{status}</p>}
      {!file ? <div className="empty-history"><Film /><p>Nenhum vídeo selecionado.</p></div> : <>
        {!result && <video key={url} ref={video} className="media-video" src={url || undefined} controls playsInline preload="auto"
          aria-label="Vídeo original" muted={mute}
          onSeeking={() => setSeeking(true)} onSeeked={() => setSeeking(false)}
          onEnded={() => { previewRange.current = null; setPreviewing(false); }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              if (!duration) { setDuration(d); setEnd(d); setStart(0); }
            }
            else setError("A duração deste vídeo não pôde ser lida. Escolha outro arquivo.");
          }}
          onError={() => { setDuration(0); stopPreview(); setError("Este vídeo não pôde ser reproduzido. Tente outro arquivo MP4 ou WebM."); }} />}
        <p className="media-meta">{file.name} · {duration.toFixed(2)} s · {(file.size / 1024 / 1024).toFixed(1)} MB</p>
        <label className="field"><span>Nome</span><input aria-label="Nome do vídeo" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} /></label>
        {!result ? <>
          <div className="video-trim-fields">
            <label className="field"><span>Início</span><input aria-label="Início (segundos)" type="number" step="0.01" min="0" max={duration} disabled={busy} value={Number.isFinite(start) ? start : ""}
              onChange={(e) => { stopPreview(); setStart(e.target.value === "" ? NaN : Number(e.target.value)); }} /></label>
            <label className="field"><span>Fim</span><input aria-label="Fim (segundos)" type="number" step="0.01" min="0" max={duration} disabled={busy} value={Number.isFinite(end) ? end : ""}
              onChange={(e) => { stopPreview(); setEnd(e.target.value === "" ? NaN : Number(e.target.value)); }} /></label>
            <Button variant="outline" title="Baixar quadro em PNG" aria-label="Baixar quadro em PNG" disabled={busy || !duration || seeking} onClick={() => void frame()}><ImageDown />Quadro PNG</Button>
            <label className="video-mute"><input type="checkbox" checked={mute} disabled={busy} onChange={(e) => setMute(e.target.checked)} />Remover áudio</label>
          </div>
          {rangeError && <p role="alert" className="media-meta text-destructive">{rangeError}</p>}
          <div className="video-timeline" role="img" aria-label={ready ? `Trecho de ${start.toFixed(2)} a ${end.toFixed(2)} segundos` : "Nenhum intervalo válido"}>
            <svg viewBox="0 0 1000 16" preserveAspectRatio="none" aria-hidden="true"><rect className="video-track" width="1000" height="16" rx="3" />
              {ready && <rect className="video-selected" x={start / duration * 1000} width={(end - start) / duration * 1000} height="16" rx="3" />}</svg>
            <div><span>0 s</span><strong>Trecho: {ready ? (end - start).toFixed(2) : "—"} s</strong><span>{duration.toFixed(2)} s</span></div>
          </div>
          <div className="video-export-controls">
            <Button variant="outline" disabled={busy || !ready} onClick={() => previewing ? stopPreview() : void preview()}>
              {previewing ? <Pause /> : <Play />}{previewing ? "Parar prévia" : "Prévia"}</Button>
            <Button aria-label="Exportar trecho MP4" disabled={busy || !ready} onClick={() => void run()}>{busy ? <Loader2 className="animate-spin" /> : <Scissors />}{busy ? `${Math.round(progress * 100)}%` : "Exportar MP4"}</Button>
          </div>
          {busy && controller.current && <div className="video-export-progress" aria-live="polite">
            <progress className="media-progress" value={progress} max="1" aria-label="Progresso da exportação de vídeo" />
            <Button variant="outline" disabled={cancelling} onClick={() => { setCancelling(true); controller.current?.abort(); }}><Square />{cancelling ? "Cancelando…" : "Cancelar"}</Button>
          </div>}
        </> : <>
          <video src={resultUrl || undefined} controls playsInline className="media-video" aria-label="Vídeo exportado" />
          <div className="media-toolbar"><p role="status">Trecho pronto · {(end - start).toFixed(2)} s · {(result.size / 1024 / 1024).toFixed(1)} MB{mute ? " · Sem áudio" : ""}</p>
            <Button variant="outline" onClick={newCut}><RotateCcw />Novo corte</Button>
            <Button disabled={!name.trim()} onClick={() => downloadMedia(result, `${baseName(name)}.mp4`)}><ArrowDownToLine />Baixar vídeo</Button>
          </div>
        </>}
      </>}
    </section>
  );
}
