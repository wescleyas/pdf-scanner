import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Highlighter,
  Loader2,
  MessageSquare,
  Pencil,
  ShieldOff,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { useBackButton } from "@/hooks/use-back-button";
import { baseName } from "@/lib/media/files";
import {
  normalizedRect,
  openLocalPDF,
  pageCanvas,
  paintMarks,
  type Dot,
  type Mark,
} from "@/lib/media/pdf-edit";
import type { SavedPDF } from "@/lib/scanner/storage";
import { LocalPDFResult, keepPDF } from "./LocalPDFResult";
function colours() {
  const css = getComputedStyle(document.documentElement);
  return {
    ink: css.getPropertyValue("--annotation-ink").trim(),
    highlight: css.getPropertyValue("--annotation-highlight").trim(),
    redact: css.getPropertyValue("--annotation-redact").trim(),
  };
}
export function PDFMarkup({
  redact = false,
  onBack,
  onSaved,
}: {
  redact?: boolean;
  onBack: () => void;
  onSaved: (doc: SavedPDF) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Dot[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(0);
  const [image, setImage] = useState("");
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [marks, setMarks] = useState<Record<number, Mark[]>>({});
  const [draft, setDraft] = useState<Mark | null>(null);
  const [mode, setMode] = useState<Mark["kind"]>(redact ? "redact" : "highlight");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [name, setName] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<SavedPDF | null>(null);
  const [notice, setNotice] = useState("");
  function reset() {
    setFile(null);
    setMarks({});
    setResult(null);
    setError("");
    setConfirmed(false);
  }
  useBackButton(!!file, reset);
  useBackButton(!!result, () => setResult(null));
  useEffect(() => {
    if (!file) {
      setPdf(null);
      setImage("");
      return;
    }
    let active = true;
    let loaded: PDFDocumentProxy | undefined;
    setLoading(true);
    setError("");
    setPdf(null);
    void openLocalPDF(file)
      .then((value) => {
        loaded = value;
        if (active) {
          setPdf(value);
          setPage(0);
        } else void value.loadingTask.destroy();
      })
      .catch(() => {
        if (active)
          setError("Não foi possível abrir este PDF. Escolha um arquivo válido e sem senha.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      void loaded?.loadingTask.destroy();
    };
  }, [file]);
  useEffect(() => {
    if (!pdf) return;
    let active = true;
    setLoading(true);
    setImage("");
    void pageCanvas(pdf, page, 1.25)
      .then(({ canvas, size: dimensions }) => {
        if (active) {
          setSize({ width: canvas.width, height: canvas.height });
          setImage(canvas.toDataURL("image/png"));
        }
        canvas.width = 0;
        canvas.height = 0;
      })
      .catch(() => {
        if (active) setError("Não foi possível exibir a página. Selecione o PDF novamente.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pdf, page]);
  useEffect(() => {
    const canvas = overlay.current;
    if (!canvas) return;
    canvas.width = size.width;
    canvas.height = size.height;
    paintMarks(canvas, [...(marks[page] || []), ...(draft ? [draft] : [])], colours());
  }, [marks, page, draft, size, image]);
  const point = (event: React.PointerEvent<HTMLCanvasElement>): Dot => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };
  function add(mark: Mark) {
    setMarks((old) => ({ ...old, [page]: [...(old[page] || []), mark] }));
    setDraft(null);
  }
  const count = Object.values(marks).reduce((total, list) => total + list.length, 0);
  async function run() {
    if (!file || !count || (redact && !confirmed)) return;
    setBusy(true);
    setError("");
    try {
      const { flattenPDF } = await import("@/lib/media/pdf-edit");
      const out = await flattenPDF(file, marks, colours(), (done, all) =>
        setProgress(`Página ${done}/${all}`),
      );
      const kept = await keepPDF(
        out.blob,
        out.pages,
        name,
        redact ? "Dados protegidos" : "Anotações",
        onSaved,
      );
      setResult(kept.doc);
      setNotice(
        kept.saved
          ? "PDF pronto e salvo em Arquivos."
          : "PDF pronto. Não foi possível guardar em Arquivos; baixe uma cópia.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Não foi possível exportar. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  const title = redact ? "Proteger informações" : "Anotar PDF";
  return (
    <section className="pdf-tool" aria-label={title}>
      <div className="tool-section-heading">
        <div className="tool-title">
          <Button
            variant="ghost"
            size="icon"
            title="Voltar"
            aria-label="Voltar à etapa anterior"
            disabled={busy}
            onClick={() => (result ? setResult(null) : file ? reset() : onBack())}
          >
            <ArrowLeft />
          </Button>
          <h2>{title}</h2>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          <FilePlus2 />
          Escolher PDF
        </Button>
      </div>
      <ToolGuide key={redact ? "redact" : "annotate"} tool={redact ? "redact" : "annotate"} />
      <input
        ref={input}
        type="file"
        className="hidden"
        accept="application/pdf,.pdf"
        aria-label="Selecionar PDF para editar"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            reset();
            setFile(f);
            setName(baseName(f.name));
          }
          e.target.value = "";
        }}
      />
      {error && (
        <p className="form-message error-message" role="alert">
          {error}
        </p>
      )}
      {notice && result && (
        <p className="form-message" role="status">
          {notice}
        </p>
      )}
      {!file ? (
        <div className="empty-history">
          {redact ? <ShieldOff /> : <Pencil />}
          <p>Nenhum PDF selecionado.</p>
        </div>
      ) : result ? (
        <LocalPDFResult doc={result} />
      ) : (
        <>
          {redact ? (
            <p className="form-message">
              Marque todas as áreas sensíveis, incluindo repetições em outras páginas. O original
              permanece em seu dispositivo; compartilhe somente a nova cópia protegida.
            </p>
          ) : (
            <div className="media-toolbar" role="group" aria-label="Tipo de anotação">
              {(
                [
                  { value: "highlight", label: "Destacar", icon: Highlighter },
                  { value: "ink", label: "Desenhar", icon: Pencil },
                  { value: "note", label: "Comentário", icon: MessageSquare },
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <Button
                  key={value}
                  variant={mode === value ? "secondary" : "outline"}
                  title={label}
                  aria-label={label}
                  aria-pressed={mode === value}
                  disabled={busy}
                  onClick={() => setMode(value)}
                >
                  <Icon />
                  <span>{label}</span>
                </Button>
              ))}
            </div>
          )}
          {mode === "note" && (
            <label className="field">
              <span>Comentário · toque na página para posicionar</span>
              <input
                value={note}
                maxLength={300}
                disabled={busy}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          )}
          {loading && (
            <p className="form-message" role="status">
              <Loader2 className="animate-spin" />
              Carregando página…
            </p>
          )}
          {image && (
            <div className="media-pdf-stage">
              <img src={image} alt={`Página ${page + 1}`} />
              <canvas
                ref={overlay}
                aria-label={redact ? "Marcar área para remoção" : "Área de anotação"}
                onPointerDown={(event) => {
                  if (busy || loading) return;
                  const start = point(event);
                  if (mode === "note") {
                    if (note.trim()) add({ kind: "note", ...start, text: note.trim() });
                    return;
                  }
                  event.currentTarget.setPointerCapture(event.pointerId);
                  gesture.current = [start];
                }}
                onPointerMove={(event) => {
                  if (!gesture.current.length || busy) return;
                  const p = point(event);
                  const start = gesture.current[0];
                  if (!start) return;
                  gesture.current.push(p);
                  setDraft(
                    mode === "ink"
                      ? { kind: "ink", points: [...gesture.current] }
                      : {
                          kind: mode === "redact" ? "redact" : "highlight",
                          ...normalizedRect(start, p),
                        },
                  );
                }}
                onPointerUp={(event) => {
                  const start = gesture.current[0];
                  if (!start) return;
                  const end = point(event);
                  const rect = normalizedRect(start, end);
                  if (mode === "ink" && gesture.current.length > 1)
                    add({ kind: "ink", points: [...gesture.current, end] });
                  else if (rect.width > 0.002 && rect.height > 0.002)
                    add({ kind: mode === "redact" ? "redact" : "highlight", ...rect });
                  gesture.current = [];
                  setDraft(null);
                }}
                onPointerCancel={() => {
                  gesture.current = [];
                  setDraft(null);
                }}
              />
            </div>
          )}
          <div className="media-toolbar">
            <Button
              variant="outline"
              size="icon"
              title="Página anterior"
              aria-label="Página anterior na edição"
              disabled={busy || loading || page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              {page + 1} / {pdf?.numPages || "—"}
            </span>
            <Button
              variant="outline"
              size="icon"
              title="Próxima página"
              aria-label="Próxima página na edição"
              disabled={busy || loading || !pdf || page + 1 >= pdf.numPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight />
            </Button>
            <Button
              variant="ghost"
              title="Desfazer última marca"
              aria-label="Desfazer última marca"
              disabled={busy || !marks[page]?.length}
              onClick={() =>
                setMarks((old) => ({ ...old, [page]: (old[page] || []).slice(0, -1) }))
              }
            >
              <Undo2 />
              Desfazer
            </Button>
            <span className="media-meta">{count} marcações</span>
          </div>
          <label className="field">
            <span>Nome do novo PDF</span>
            <input value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
          </label>
          <p className="media-meta">
            A nova cópia é formada pelas páginas visíveis, sem camadas, anexos ou texto original
            selecionável. Sua assinatura desenhada continua disponível em Assinar PDF.
          </p>
          {redact && (
            <label className="batch-toggle">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={busy}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Revisei todas as páginas e quero remover definitivamente as áreas marcadas na nova
              cópia.
            </label>
          )}
          <Button
            disabled={busy || loading || !count || (redact && !confirmed)}
            onClick={() => void run()}
          >
            {busy ? <Loader2 className="animate-spin" /> : redact ? <ShieldOff /> : <Pencil />}
            {busy
              ? progress || "Exportando…"
              : redact
                ? "Criar cópia protegida"
                : "Salvar anotações"}
          </Button>
        </>
      )}
    </section>
  );
}
