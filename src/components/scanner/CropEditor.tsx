import { useBackButton } from "@/hooks/use-back-button";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ScanLine, Check, Loader2, RotateCw, Maximize, Eye, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { detectCorners, perspectiveCrop } from "@/lib/scanner/vision";
import { processImage, type Point } from "@/lib/scanner/document";
import { validCropQuad } from "@/lib/scanner/quad";
const initial: Point[] = [
  { x: 0.05, y: 0.05 },
  { x: 0.95, y: 0.05 },
  { x: 0.95, y: 0.95 },
  { x: 0.05, y: 0.95 },
];
export function CropEditor({
  source: originalSource,
  onClose,
  onApply,
}: {
  source: string;
  onClose: () => void;
  onApply: (image: string, source: string) => void | Promise<void>;
}) {
  useBackButton(true, onClose);
  const [source, setSource] = useState(originalSource);
  const [points, setPoints] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ start: Point; points: Point[] } | null>(null);
  const toPoint = (x: number, y: number): Point | null => {
    const rect = area.current?.getBoundingClientRect();
    if (!rect) return null;
    return { x: Math.max(0, Math.min(1, (x - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (y - rect.top) / rect.height)) };
  };
  // Handles 0-3 are corners; 4-7 are edge midpoints that move both corners of that edge.
  function moveHandle(handle: number, p: Point) {
    if (busy) return;
    setPreview(null);
    if (handle < 4) return setPoints((old) => {
      const next = old.map((v, j) => (j === handle ? p : v));
      return validCropQuad(next) ? next : old;
    });
    const start = drag.current;
    if (!start) return;
    const dx = p.x - start.start.x, dy = p.y - start.start.y;
    const a = handle - 4, b = (a + 1) % 4;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const next = start.points.map((v, j) => (j === a || j === b ? { x: clamp(v.x + dx), y: clamp(v.y + dy) } : v));
    if (validCropQuad(next)) setPoints(next);
  }
  const handles = [
    ...points.map((point, i) => ({ point, i })),
    ...points.map((point, i) => {
      const next = points[(i + 1) % 4] ?? point;
      return { point: { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 }, i: i + 4 };
    }),
  ];
  const focus = active === null ? null : handles.find((h) => h.i === active)?.point ?? null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    void detect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalSource]);
  async function detect() {
    setBusy(true);
    setMessage("");
    setPreview(null);
    try {
      const found = await detectCorners(source);
      if (found && validCropQuad(found)) setPoints(found);
      else setMessage("Bordas não encontradas. Ajuste as quatro quinas.");
    } catch (error) {
      console.warn("Detecção de bordas falhou", error);
      setMessage("Não foi possível detectar as bordas agora. Ajuste as quatro quinas.");
    } finally {
      setBusy(false);
    }
  }
  async function apply(previewOnly = false) {
    setBusy(true);
    setMessage("");
    try {
      const corrected = preview ?? await perspectiveCrop(source, points);
      if (previewOnly) setPreview(corrected);
      else await onApply(corrected, source);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Não foi possível recortar.");
    } finally {
      setBusy(false);
    }
  }
  async function rotate() {
    setBusy(true);
    setPreview(null);
    try {
      setSource(await processImage(source, "original", true));
      setPoints((old) => { const turned = old.map((p) => ({ x: 1 - p.y, y: p.x })); return [turned[3] ?? initial[0] ?? { x: 0, y: 0 }, ...turned.slice(0, 3)]; });
    } catch { setMessage("Não foi possível girar a imagem."); }
    finally { setBusy(false); }
  }
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Recortar documento">
      <section className="crop-modal">
        <header>
          <div>
            <span className="eyebrow">AJUSTAR DOCUMENTO</span>
            <h2>Ajustar bordas</h2>
          </div>
          <div className="crop-header-actions">
          <Button variant="ghost" size="icon" title="Imagem inteira" aria-label="Usar imagem inteira" disabled={busy} onClick={() => { setPoints([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]); setPreview(null); setMessage(""); }}><Maximize /></Button>
          <Button variant="ghost" size="icon" aria-label="Fechar recorte" onClick={onClose}>
            <X />
          </Button>
          </div>
        </header>
        <div className="crop-area" ref={area}>
          <img src={preview ?? source} alt={preview ? "Documento com perspectiva corrigida" : "Documento para recortar"} draggable={false} />
          {!preview && <>
          <div className="crop-shade" style={{ clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${points.map((p) => `${p.x * 100}% ${p.y * 100}%`).join(", ")}, ${points[0] ? `${points[0].x * 100}% ${points[0].y * 100}%` : ""})` }} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="crop-overlay">
            <polygon points={points.map((p) => `${p.x * 100},${p.y * 100}`).join(" ")} />
          </svg>
          {handles.map(({ point, i }) => (
            <Button variant="ghost"
              type="button"
              key={i}
              className={`crop-handle${i >= 4 ? " edge" : ""}${active === i ? " active" : ""}`}
              aria-label={i < 4 ? `Quina ${i + 1}` : `Borda ${i - 3}`}
              disabled={busy}
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const start = toPoint(e.clientX, e.clientY);
                drag.current = start ? { start, points } : null;
                setActive(i);
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const p = toPoint(e.clientX, e.clientY);
                if (p) moveHandle(i, p);
              }}
              onPointerUp={() => { setActive(null); drag.current = null; }}
              onPointerCancel={() => { setActive(null); drag.current = null; }}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 0.01 : 0.002;
                const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
                if (!delta) return;
                e.preventDefault();
                drag.current = { start: point, points };
                moveHandle(i, { x: Math.max(0, Math.min(1, point.x + (delta[0] ?? 0))), y: Math.max(0, Math.min(1, point.y + (delta[1] ?? 0))) });
                drag.current = null;
              }}
            >
              <span />
            </Button>
          ))}
          {focus && (
            <div
              className={`crop-loupe${focus.x < 0.5 && focus.y < 0.35 ? " right" : ""}`}
              aria-hidden="true"
              style={(() => { const r = area.current?.getBoundingClientRect(); const w = 448, h = r && r.width ? (w * r.height) / r.width : w; return { backgroundImage: `url(${source})`, backgroundSize: `${w}px ${h}px`, backgroundPosition: `${56 - focus.x * w}px ${56 - focus.y * h}px` }; })()}
            >
              <i />
            </div>
          )}
          </>}
        </div>
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
        <footer>
          <Button variant="outline" onClick={detect} disabled={busy} aria-label="Detectar bordas">
            {busy ? <Loader2 className="animate-spin" /> : <ScanLine />}
            {busy ? "Processando…" : "Detectar bordas"}
          </Button>
          <Button variant="outline" onClick={rotate} disabled={busy}><RotateCw />Girar</Button>
          <Button variant="outline" onClick={() => preview ? setPreview(null) : void apply(true)} disabled={busy}>
            {preview ? <Undo2 /> : <Eye />}{preview ? "Ajustar" : "Prévia"}
          </Button>
          <Button onClick={() => void apply()} disabled={busy || !validCropQuad(points)}>
            <Check />
            Aplicar recorte
          </Button>
        </footer>
      </section>
    </div>, document.body
  );
}
