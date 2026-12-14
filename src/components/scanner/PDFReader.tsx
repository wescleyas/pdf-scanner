import { useBackButton } from "@/hooks/use-back-button";
import { useIsMobile } from "@/hooks/use-mobile";
import { ToolGuide } from "./ToolGuide";
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ArrowDownToLine,
  ArrowLeft,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Expand,
  ImageDown,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCw,
  Search,
  Share2,
  Shrink,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadPDF, sharePDF } from "@/lib/scanner/storage";

const PNGExport = lazy(() => import("./PNGExport").then((m) => ({ default: m.PNGExport })));
const PDFTextPanel = lazy(() => import("./PDFTextPanel").then((m) => ({ default: m.PDFTextPanel })));

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
const progressKey = (file: File) => `pdfscanner-reader:${file.name}:${file.size}:${file.lastModified}`;
const legacyProgressKey = (file: File) => `scanpdf-reader:${file.name}:${file.size}`;

/** One PDF.js module per session: the worker is configured once, not per document. */
type PdfEngine = typeof import("pdfjs-dist");
let enginePromise: Promise<PdfEngine> | null = null;
function pdfEngine() {
  enginePromise ??= (async () => {
    const [engine, worker] = await Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ]);
    engine.GlobalWorkerOptions.workerSrc = worker.default;
    return engine;
  })();
  return enginePromise;
}

function readSavedPage(file: File) {
  try {
    const saved = Number(localStorage.getItem(progressKey(file)) ?? localStorage.getItem(legacyProgressKey(file)) ?? 1);
    return Number.isFinite(saved) && saved > 0 ? saved : 1;
  } catch {
    return 1;
  }
}

function saveProgress(file: File, page: number) {
  try {
    localStorage.setItem(progressKey(file), String(page));
  } catch {
    /* Leitura continua sem retomar quando o armazenamento está indisponível. */
  }
}

type FitMode = "width" | "page";

/** Renders a page at the exact on-screen size, so zoom stays sharp instead of scaling a bitmap. */
const PageSurface = memo(function PageSurface({
  pdf,
  pageNumber,
  width,
  rotation,
  active,
  fallbackRatio,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  rotation: number;
  active: boolean;
  fallbackRatio: number;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(fallbackRatio);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const root = element.closest("[data-pdfr-scroll]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          // Render slightly beyond the viewport, forget pages far away to keep memory flat.
          if (entry.isIntersecting) setVisible(true);
          else if (entry.rootBounds && entry.boundingClientRect.top > entry.rootBounds.height * 3) setVisible(false);
        }
      },
      { root, rootMargin: "140% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = canvas.current;
    if (!target || !visible || !active) return;
    let alive = true;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined;
    setFailed(false);
    void (async () => {
      try {
        const documentPage = await pdf.getPage(pageNumber);
        if (!alive) return;
        const angle = (documentPage.rotate + rotation) % 360;
        const base = documentPage.getViewport({ scale: 1, rotation: angle });
        setRatio(base.width / base.height);
        const scale = width / base.width;
        const viewport = documentPage.getViewport({ scale, rotation: angle });
        const budget = Math.sqrt(14_000_000 / (viewport.width * viewport.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5, budget, 8192 / Math.max(viewport.width, viewport.height));
        target.width = Math.max(1, Math.floor(viewport.width * dpr));
        target.height = Math.max(1, Math.floor(viewport.height * dpr));
        target.style.width = `${Math.floor(viewport.width)}px`;
        target.style.height = `${Math.floor(viewport.height)}px`;
        task = documentPage.render({ canvas: target, viewport, transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0] });
        await task.promise;
        if (alive) setReady(true);
      } catch (cause) {
        if (alive && !(cause instanceof Error && cause.name === "RenderingCancelledException")) setFailed(true);
      }
    })();
    return () => {
      alive = false;
      task?.cancel();
    };
  }, [pdf, pageNumber, width, rotation, visible, active]);

  return (
    <div ref={holder} className="pdfr-page" data-page={pageNumber} style={{ width, aspectRatio: String(ratio) }}>
      <canvas ref={canvas} className={ready ? "ready" : ""} aria-label={`Página ${pageNumber} do PDF`} role="img" />
      {!ready && !failed && (
        <span className="pdfr-page-skeleton" aria-hidden="true">
          <Loader2 className="animate-spin" size={16} />
        </span>
      )}
      {failed && <span className="pdfr-page-error" role="alert">Não foi possível exibir esta página.</span>}
    </div>
  );
});

const Thumb = memo(function Thumb({
  pdf,
  pageNumber,
  active,
  onPick,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onPick: (page: number) => void;
}) {
  const holder = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
    }, { root: element.closest("[data-thumb-scroll]"), rootMargin: "300px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = canvas.current;
    if (!target || !visible) return;
    let alive = true;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined;
    void (async () => {
      try {
        const documentPage = await pdf.getPage(pageNumber);
        if (!alive) return;
        const base = documentPage.getViewport({ scale: 1 });
        const viewport = documentPage.getViewport({ scale: 168 / base.width });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        task = documentPage.render({ canvas: target, viewport });
        await task.promise;
        if (alive) setDone(true);
      } catch {
        /* Miniatura é opcional. */
      }
    })();
    return () => {
      alive = false;
      task?.cancel();
    };
  }, [pdf, pageNumber, visible]);

  return (
    <button ref={holder} type="button" className={`pdfr-thumb ${active ? "active" : ""}`} aria-label={`Ir para página ${pageNumber}`} aria-current={active ? "page" : undefined} onClick={() => onPick(pageNumber)}>
      <span className="pdfr-thumb-frame">{!done && <span className="pdfr-thumb-skeleton" />}<canvas ref={canvas} aria-hidden="true" /></span>
      <span className="pdfr-thumb-label">{pageNumber}</span>
    </button>
  );
});

function PageRail({
  pdf,
  page,
  onPick,
  onClose,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  onPick: (page: number) => void;
  onClose: () => void;
}) {
  const active = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <aside className="pdfr-rail" aria-label="Miniaturas das páginas">
      <header className="pdfr-rail-head">
        <div>
          <strong>Páginas</strong>
          <span>{pdf.numPages}</span>
        </div>
        <Button variant="ghost" size="icon" className="pdfr-rail-close" aria-label="Fechar miniaturas" title="Fechar miniaturas" onClick={onClose}><X /></Button>
      </header>
      <div className="pdfr-rail-list" data-thumb-scroll>
        {Array.from({ length: pdf.numPages }, (_, index) => (
          <div key={index} ref={index + 1 === page ? (node) => { active.current = node?.querySelector("button") ?? null; } : undefined}>
            <Thumb pdf={pdf} pageNumber={index + 1} active={index + 1 === page} onPick={onPick} />
          </div>
        ))}
      </div>
    </aside>
  );
}

export function PDFReader({
  onBack,
  initialFile,
  viewerOnly,
  initialPage,
  initialRotation = 0,
}: {
  onBack?: () => void;
  initialFile?: File | null;
  viewerOnly?: boolean;
  initialPage?: number;
  initialRotation?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; dist?: number; zoom?: number } | null>(null);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pageRef = useRef(1);
  const restoreRef = useRef<{ page: number; done: boolean }>({ page: 1, done: false });
  const isMobile = useIsMobile();

  const [file, setFile] = useState<File | null>(initialFile ?? null);
  useEffect(() => { if (initialFile) setFile(initialFile); }, [initialFile]);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<FitMode>("width");
  const [rotation, setRotation] = useState(initialRotation);
  const [ratio, setRatio] = useState(1 / 1.294);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chrome, setChrome] = useState(true);
  const [rail, setRail] = useState<"auto" | "open" | "closed">("auto");
  const [jumping, setJumping] = useState(false);
  const [resumed, setResumed] = useState(0);
  const [pngOpen, setPngOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [pinch, setPinch] = useState(1);

  function close() {
    setTextOpen(false);
    setPngOpen(false);
    setFile(null);
    setPdf(null);
    setError("");
    if (viewerOnly) onBack?.();
  }
  useBackButton(!!file, close);
  const railVisible = rail === "open" || (rail === "auto" && !isMobile);
  useBackButton(railVisible && isMobile, () => setRail("closed"));

  const total = pdf?.numPages ?? 0;
  const progress = total ? Math.round((page / total) * 100) : 0;
  const layoutRatio = rotation % 180 === 90 ? 1 / ratio : ratio;
  const available = Math.max(0, size.width - (isMobile ? 24 : 64));
  const availableHeight = Math.max(0, size.height - 24);
  const baseWidth = fit === "page"
    ? Math.max(160, Math.min(available, availableHeight * layoutRatio))
    : Math.max(160, Math.min(available, 1180));
  const pageWidth = Math.round(baseWidth * zoom);

  // Ao mudar o zoom (ou o modo de ajuste), mantém o centro do que está sendo lido
  // e deixa o palco rolar nas duas direções para alcançar o restante da página.
  const lastWidth = useRef(pageWidth);
  useEffect(() => {
    const scroller = scroll.current;
    const previous = lastWidth.current;
    lastWidth.current = pageWidth;
    if (!scroller || !pdf || previous === pageWidth || previous <= 0) return;
    const ratio = pageWidth / previous;
    const centerX = scroller.scrollLeft + scroller.clientWidth / 2;
    const centerY = scroller.scrollTop + scroller.clientHeight / 2;
    scroller.scrollLeft = Math.max(0, centerX * ratio - scroller.clientWidth / 2);
    scroller.scrollTop = Math.max(0, centerY * ratio - scroller.clientHeight / 2);
  }, [pageWidth, pdf]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [file]);

  useEffect(() => {
    if (!file) return;
    let active = true;
    let task: ReturnType<PdfEngine["getDocument"]> | undefined;
    setLoading(true);
    setError("");
    setPdf(null);
    setPage(1);
    setZoom(1);
    setFit("width");
    setRotation(initialRotation);
    setChrome(true);
    setResumed(0);
    setRail("auto");
    restoreRef.current = { page: 1, done: false };
    void (async () => {
      try {
        const engine = await pdfEngine();
        const data = new Uint8Array(await file.arrayBuffer());
        if (!active) return;
        task = engine.getDocument({ data });
        const loaded = await task.promise;
        if (!active) return;
        setPdf(loaded);
        const first = await loaded.getPage(1);
        if (!active) return;
        const viewport = first.getViewport({ scale: 1 });
        setRatio(viewport.width / viewport.height);
        const saved = initialPage !== undefined ? Math.min(loaded.numPages, Math.max(1, initialPage)) : readSavedPage(file);
        const target = Math.min(loaded.numPages, Math.max(1, saved));
        restoreRef.current = { page: target, done: false };
        if (target > 1) setResumed(target);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error && cause.name === "PasswordException"
              ? "Este PDF é protegido por senha. Abra uma cópia sem senha."
              : "Não foi possível abrir este PDF. Verifique o arquivo e tente novamente.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      void task?.destroy();
    };
  }, [file, initialPage, initialRotation, reload]);

  const jumpTo = useCallback((target: number, smooth = true) => {
    if (!pdf) return;
    const next = Math.min(pdf.numPages, Math.max(1, target));
    pageRef.current = next;
    setPage(next);
    const scroller = scroll.current;
    const element = scroller?.querySelector<HTMLElement>(`[data-page="${next}"]`);
    if (scroller && element) {
      scroller.scrollTo({ top: Math.max(0, element.offsetTop - 12), behavior: smooth ? "smooth" : "auto" });
    }
  }, [pdf]);

  const go = useCallback((delta: number) => jumpTo(pageRef.current + delta), [jumpTo]);

  useEffect(() => {
    pageRef.current = page;
    if (!file || !pdf) return;
    const timer = setTimeout(() => saveProgress(file, page), 400);
    return () => clearTimeout(timer);
  }, [file, pdf, page]);

  useEffect(() => {
    if (!resumed) return;
    const timer = setTimeout(() => setResumed(0), 3600);
    return () => clearTimeout(timer);
  }, [resumed]);

  // Restore the saved page once the first pages exist in the DOM.
  useEffect(() => {
    if (!pdf) return;
    const target = restoreRef.current;
    if (target.done) return;
    target.done = true;
    if (target.page <= 1) return;
    const timer = setTimeout(() => jumpTo(target.page, false), 80);
    return () => clearTimeout(timer);
  }, [pdf, jumpTo]);

  // Keep the page counter in sync while the reader scrolls.
  const onScroll = useCallback(() => {
    const scroller = scroll.current;
    if (!scroller) return;
    const top = scroller.scrollTop + 90;
    const pages = scroller.querySelectorAll<HTMLElement>("[data-page]");
    for (const element of pages) {
      if (element.offsetTop + element.offsetHeight > top) {
        const next = Number(element.dataset["page"]);
        if (next && next !== pageRef.current) {
          pageRef.current = next;
          setPage(next);
        }
        break;
      }
    }
  }, []);

  useEffect(() => {
    if (!file) return;
    const onKey = (event: KeyboardEvent) => {
      if (pngOpen || textOpen) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.key === "Escape") {
        if (railVisible) setRail("closed");
        else close();
      }
      if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") {
        event.preventDefault();
        go(1);
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        go(-1);
      }
      if (event.key === "+" || event.key === "=") setZoom((value) => clampZoom(value + ZOOM_STEP));
      if (event.key === "-") setZoom((value) => clampZoom(value - ZOOM_STEP));
      if (event.key === "0") { setZoom(1); setFit("width"); }
      if (event.key.toLowerCase() === "t") setRail((value) => (value === "closed" ? "open" : "closed"));
      if (event.key.toLowerCase() === "f") void toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, pngOpen, textOpen, railVisible, go]);

  useEffect(() => {
    if (!file) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [file]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setChrome((value) => !value);
    }
  }

  function onStageClick(event: React.MouseEvent) {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, form")) return;
    const now = Date.now();
    if (now - lastTap.current < 280) {
      clearTimeout(tapTimer.current);
      lastTap.current = 0;
      setZoom((old) => (old > 1 ? 1 : 2));
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => setChrome((value) => !value), 280);
  }

  const distance = (touches: React.TouchList) => {
    const a = touches[0];
    const b = touches[1];
    return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
  };

  const zoomLabel = `${Math.round(zoom * 100)}%`;

  return (
    <section className={viewerOnly ? "contents" : "pdf-tool"} aria-label="Leitor de PDF">
      {!viewerOnly && (
        <>
          <div className="tool-section-heading">
            <div className="tool-title">
              {onBack && <Button variant="ghost" size="icon" aria-label="Voltar para Ferramentas" title="Voltar" onClick={onBack}><ArrowLeft /></Button>}
              <h2>Leitor de PDF</h2>
            </div>
            <Button variant="outline" onClick={() => input.current?.click()}><Upload />Abrir PDF</Button>
          </div>
          <ToolGuide tool="reader" />
        </>
      )}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        aria-label="Selecionar PDF para leitura"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) setFile(chosen);
          event.target.value = "";
        }}
      />
      {!file ? (
        viewerOnly ? null : (
          <button type="button" className="pdfr-empty" onClick={() => input.current?.click()}>
            <BookOpenText />
            <strong>Nenhum PDF aberto</strong>
            <span>Escolha um arquivo para começar a ler.</span>
          </button>
        )
      ) : createPortal(
        <div className={`pdfr ${chrome ? "" : "immersive"} ${railVisible ? "with-rail" : ""}`} role="dialog" aria-modal="true" aria-label={`Lendo ${file.name}`}>
          <header className="pdfr-bar">
            <div className="pdfr-bar-left">
              <Button variant="ghost" size="icon" title="Fechar leitor" aria-label="Fechar PDF" onClick={close}><ArrowLeft /></Button>
              <Button variant="ghost" size="icon" className="pdfr-rail-toggle" title={railVisible ? "Ocultar miniaturas" : "Mostrar miniaturas"} aria-label={railVisible ? "Ocultar miniaturas" : "Mostrar miniaturas"} onClick={() => setRail(railVisible ? "closed" : "open")}>
                {railVisible ? <PanelLeftClose /> : <PanelLeftOpen />}
              </Button>
              <div className="pdfr-file">
                <strong title={file.name}>{file.name}</strong>
                <span>{total ? `${total} ${total === 1 ? "página" : "páginas"}` : "Abrindo…"} · PDF&Scanner</span>
              </div>
            </div>
            <div className="pdfr-bar-actions">
              <Button variant="ghost" size="icon" title="Buscar texto e ouvir" aria-label="Pesquisar e ouvir PDF" disabled={!pdf || loading} onClick={() => setTextOpen(true)}><Search /></Button>
              <Button variant="ghost" size="icon" title="Baixar páginas em PNG" aria-label="Baixar páginas em PNG" disabled={!pdf || loading} onClick={() => setPngOpen(true)}><ImageDown /></Button>
              <Button variant="ghost" size="icon" title="Compartilhar PDF" aria-label="Compartilhar PDF" onClick={() => void sharePDF(file, file.name).catch(() => setError("Não foi possível compartilhar este PDF."))}><Share2 /></Button>
              <Button variant="ghost" size="icon" title="Baixar PDF" aria-label="Baixar PDF" onClick={() => downloadPDF(file, file.name)}><ArrowDownToLine /></Button>
              <Button variant="ghost" size="icon" title="Tela cheia" aria-label="Tela cheia" onClick={() => void toggleFullscreen()}><Expand /></Button>
            </div>
            <div className="pdfr-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
          </header>

          {railVisible && pdf && isMobile && <button type="button" className="pdfr-scrim" aria-label="Fechar miniaturas" onClick={() => setRail("closed")} />}
          {railVisible && pdf && <PageRail pdf={pdf} page={page} onPick={(next) => { jumpTo(next); if (isMobile) setRail("closed"); }} onClose={() => setRail("closed")} />}

          <div ref={stage} className="pdfr-stage" onClick={onStageClick}>
            <div className="pdfr-scroll" ref={scroll} data-pdfr-scroll onScroll={onScroll}
              onTouchStart={(event) => {
                const touch = event.touches[0];
                if (event.touches.length === 2) gesture.current = { x: 0, y: 0, dist: distance(event.touches), zoom };
                else if (touch) gesture.current = { x: touch.clientX, y: touch.clientY };
              }}
              onTouchMove={(event) => {
                const current = gesture.current;
                if (!current?.dist || event.touches.length !== 2) return;
                setPinch(clampZoom((current.zoom ?? 1) * (distance(event.touches) / current.dist)));
              }}
              onTouchEnd={(event) => {
                const current = gesture.current;
                if (!current) return;
                if (current.dist) {
                  if (event.touches.length === 0) {
                    setZoom(clampZoom(pinch));
                    setPinch(1);
                    gesture.current = null;
                  }
                  return;
                }
                gesture.current = null;
                const touch = event.changedTouches[0];
                if (!touch || zoom > 1) return;
                const dx = touch.clientX - current.x;
                const dy = touch.clientY - current.y;
                if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.6) go(dx < 0 ? 1 : -1);
              }}>
              <div ref={pagesRef} className="pdfr-pages" style={{ "--pdfr-page-width": `${pageWidth}px`, transform: pinch === 1 ? undefined : `scale(${pinch})` } as CSSProperties}>
                {pdf && Array.from({ length: pdf.numPages }, (_, index) => (
                  <PageSurface
                    key={`${index + 1}-${rotation}-${pageWidth}`}
                    pdf={pdf}
                    pageNumber={index + 1}
                    width={pageWidth}
                    rotation={rotation}
                    active
                    fallbackRatio={layoutRatio}
                  />
                ))}
              </div>
              {(loading || (pdf && !total)) && <p className="pdfr-status" role="status"><Loader2 className="animate-spin" size={16} />Carregando PDF…</p>}
              {resumed > 0 && (
                <div className="pdfr-toast" role="status">
                  Continuando da página {resumed}
                  <button type="button" onClick={() => { setResumed(0); jumpTo(1); }}>Ir ao início</button>
                </div>
              )}
              {error && <div role="alert" className="pdfr-error"><span>{error}</span><Button variant="outline" size="sm" onClick={() => setReload((value) => value + 1)}>Tentar novamente</Button></div>}
            </div>
            {pdf && (
              <>
                <button type="button" className="pdfr-edge prev" aria-label="Página anterior" title="Página anterior" disabled={page <= 1} onClick={() => go(-1)}><ChevronLeft /></button>
                <button type="button" className="pdfr-edge next" aria-label="Próxima página" title="Próxima página" disabled={page >= total} onClick={() => go(1)}><ChevronRight /></button>
              </>
            )}
            {zoom !== 1 && <span className="pdfr-zoom-badge" aria-live="polite">{zoomLabel}</span>}
          </div>

          <footer className="pdfr-footer">
            <div className="pdfr-tools">
              <Button variant="ghost" size="icon" title="Página anterior" aria-label="Página anterior" disabled={!pdf || page <= 1} onClick={() => go(-1)}><ChevronLeft /></Button>
              {jumping && pdf ? (
                <form className="pdfr-jump" onSubmit={(event) => {
                  event.preventDefault();
                  const value = Number(new FormData(event.currentTarget).get("page"));
                  if (value) jumpTo(value);
                  setJumping(false);
                }}>
                  <input name="page" type="number" inputMode="numeric" min={1} max={total} defaultValue={page} autoFocus aria-label="Ir para a página"
                    onBlur={(event) => event.currentTarget.form?.requestSubmit()} />
                  <span>/ {total}</span>
                </form>
              ) : (
                <button type="button" className="pdfr-counter" aria-live="polite" title="Ir para a página" disabled={!pdf} onClick={() => setJumping(true)}>
                  {pdf ? <>{page}<span>/ {total}</span></> : "—"}
                </button>
              )}
              <Button variant="ghost" size="icon" title="Próxima página" aria-label="Próxima página" disabled={!pdf || page >= total} onClick={() => go(1)}><ChevronRight /></Button>
              <span className="pdfr-divider" aria-hidden="true" />
              <Button variant="ghost" size="icon" title="Diminuir zoom" aria-label="Diminuir zoom" disabled={!pdf || zoom <= MIN_ZOOM} onClick={() => setZoom((value) => clampZoom(value - ZOOM_STEP))}><Minus /></Button>
              <button type="button" className="pdfr-zoom-value" title="Redefinir zoom" aria-label="Redefinir zoom para 100%" disabled={!pdf} onClick={() => { setZoom(1); setFit("width"); }}>{zoomLabel}</button>
              <Button variant="ghost" size="icon" title="Aumentar zoom" aria-label="Aumentar zoom" disabled={!pdf || zoom >= MAX_ZOOM} onClick={() => setZoom((value) => clampZoom(value + ZOOM_STEP))}><Plus /></Button>
              <span className="pdfr-divider" aria-hidden="true" />
              <Button variant="ghost" size="icon" title="Ajustar largura" aria-label="Ajustar largura da página" aria-pressed={fit === "width"} disabled={!pdf} onClick={() => { setFit("width"); setZoom(1); }}><Shrink /></Button>
              <Button variant="ghost" size="icon" title="Ajustar página inteira" aria-label="Ajustar página inteira" aria-pressed={fit === "page"} disabled={!pdf} onClick={() => { setFit("page"); setZoom(1); }}>{fit === "page" ? <Minimize2 /> : <Maximize2 />}</Button>
              <Button variant="ghost" size="icon" title="Girar visualização" aria-label="Girar visualização" disabled={!pdf} onClick={() => setRotation((value) => (value + 90) % 360)}><RotateCw /></Button>
              <Button variant="ghost" size="icon" title="Miniaturas" aria-label="Ver todas as páginas" disabled={!pdf} onClick={() => setRail(railVisible ? "closed" : "open")}><LayoutGrid /></Button>
              <Button variant="ghost" size="icon" title="Abrir outro PDF" aria-label="Abrir outro PDF" onClick={() => input.current?.click()}><Upload /></Button>
            </div>
          </footer>

          {pngOpen && pdf && <Suspense fallback={<p className="pdfr-status" role="status">Preparando exportação…</p>}><PNGExport pdf={pdf} name={file.name} current={page} rotation={rotation} onClose={() => setPngOpen(false)} /></Suspense>}
          {textOpen && pdf && <Suspense fallback={<p className="pdfr-status" role="status">Preparando texto…</p>}><PDFTextPanel pdf={pdf} current={page} onPick={(next) => { jumpTo(next); setTextOpen(false); }} onClose={() => setTextOpen(false)} /></Suspense>}
        </div>,
        document.body,
      )}
    </section>
  );
}
