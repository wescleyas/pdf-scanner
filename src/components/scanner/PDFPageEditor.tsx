import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Loader2, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { movePDF, type PDFPageSelection } from "@/lib/scanner/pdf-tools";
import { SortableArea, SortableItem, moveTo } from "./Sortable";
import { PDFReader } from "./PDFReader";
import { useBackButton } from "@/hooks/use-back-button";
import { ZoomIn } from "lucide-react";

export function PDFPageEditor({ file, pages, disabled, onChange, selectedIndices, onSelectionChange, initiallyExpanded = false }: {
  file: File; pages: PDFPageSelection[]; disabled: boolean; onChange: (pages: PDFPageSelection[]) => void;
  selectedIndices?: number[]; onSelectionChange?: (indices: number[]) => void; initiallyExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [inspecting, setInspecting] = useState<PDFPageSelection | null>(null);
  useBackButton(expanded, () => setExpanded(false));
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const rendered = useRef(new Set<string>());
  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined;
    void (async () => {
      try {
        const [engine, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
        const data = new Uint8Array(await file.arrayBuffer());
        if (!active) return;
        engine.GlobalWorkerOptions.workerSrc = worker.default;
        task = engine.getDocument({ data });
        const document = await task.promise;
        if (active) { rendered.current.clear(); setPdf(document); }
      } catch { if (active) { setError("Prévia indisponível para este arquivo."); setLoading(false); } }
    })();
    return () => { active = false; void task?.destroy(); };
  }, [file]);

  useEffect(() => {
    if (!pdf) return;
    let active = true;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined;
    setLoading(true);
    void (async () => {
      try {
        // Render sequentially at thumbnail resolution to keep phone memory bounded.
        for (const selection of expanded ? pages : pages.slice(0, 1)) {
          // Reordering or deleting pages must not re-render previews that already exist.
          if (rendered.current.has(`${selection.index}-${selection.rotation}`)) continue;
          const page = await pdf.getPage(selection.index + 1);
          if (!active) return;
          const angle = (page.rotate + selection.rotation) % 360;
          const original = page.getViewport({ scale: 1, rotation: angle });
          const viewport = page.getViewport({ scale: 480 / Math.max(original.width, original.height), rotation: angle });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          task = page.render({ canvas, viewport });
          await task.promise;
          if (!active) return;
          const image = canvas.toDataURL("image/png");
          rendered.current.add(`${selection.index}-${selection.rotation}`);
          setThumbnails((old) => ({ ...old, [`${selection.index}-${selection.rotation}`]: image }));
          canvas.width = 0; canvas.height = 0;
        }
      } catch (cause) {
        if (active && !(cause instanceof Error && cause.name === "RenderingCancelledException")) setError("Não foi possível mostrar a prévia.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; task?.cancel(); };
  }, [pdf, pages, expanded]);

  const first = pages[0];
  const cover = first ? thumbnails[`${first.index}-${first.rotation}`] : undefined;
  return <div className="pdf-page-editor">
    <Button variant="ghost" className="pdf-preview-toggle" aria-expanded={expanded} disabled={disabled} onClick={() => setExpanded((old) => !old)}>
      <span className="pdf-cover">{cover ? <img src={cover} alt={`Prévia de ${file.name}`} /> : loading ? <Loader2 className="animate-spin" /> : <span>PDF</span>}</span>
      <span>{expanded ? "Ocultar páginas" : "Visualizar e editar páginas"}</span>{expanded ? <ChevronUp /> : <ChevronDown />}
    </Button>
    {error && <p className="pdf-preview-error" role="status">{error}</p>}
    {expanded && <p className="drag-hint">Toque e segure uma página para arrastá-la.</p>}
    {expanded && <SortableArea ids={pages.map((p) => String(p.index))} disabled={disabled} onMove={(from, to) => onChange(moveTo(pages, from, to))}><div className="pdf-pages-grid" aria-label={`Páginas de ${file.name}`}>
      {pages.map((selection, position) => {
        const image = thumbnails[`${selection.index}-${selection.rotation}`];
        return <SortableItem id={String(selection.index)} key={selection.index} className="pdf-page-tile" label={`Página ${position + 1} de ${file.name}`}>
          {selectedIndices && onSelectionChange && <label className="pdf-page-selection"><input type="checkbox" aria-label={`Incluir página ${selection.index + 1}`} checked={selectedIndices.includes(selection.index)} disabled={disabled} onChange={(event) => onSelectionChange(event.target.checked ? [...selectedIndices, selection.index] : selectedIndices.filter((index) => index !== selection.index))} />Página {selection.index + 1}</label>}
          <Button variant="ghost" className="pdf-page-image" title="Ampliar página" aria-label={`Ampliar página ${selection.index + 1} de ${file.name}`} onClick={() => setInspecting(selection)}>{image ? <img src={image} alt={`Página original ${selection.index + 1} de ${file.name}`} /> : <Loader2 className="animate-spin" />}<ZoomIn className="preview-zoom-icon" /></Button>
          <div className="pdf-page-caption"><strong>Página {position + 1}</strong><span>Original {selection.index + 1} · {selection.rotation}°</span></div>
          <div className="pdf-page-actions">
            <Button variant="ghost" size="icon" title="Mover página para antes" aria-label={`Mover página ${position + 1} para antes em ${file.name}`} disabled={disabled || position === 0} onClick={() => onChange(movePDF(pages, position, -1))}><ArrowLeft /></Button>
            <Button variant="ghost" size="icon" title="Girar página" aria-label={`Girar página ${position + 1} em ${file.name}`} disabled={disabled} onClick={() => onChange(pages.map((page, index) => index === position ? { ...page, rotation: (page.rotation + 90) % 360 } : page))}><RotateCw /></Button>
            <Button variant="ghost" size="icon" title="Remover página" aria-label={`Remover página ${position + 1} em ${file.name}`} disabled={disabled} onClick={() => onChange(pages.filter((_, index) => index !== position))}><Trash2 /></Button>
            <Button variant="ghost" size="icon" title="Mover página para depois" aria-label={`Mover página ${position + 1} para depois em ${file.name}`} disabled={disabled || position === pages.length - 1} onClick={() => onChange(movePDF(pages, position, 1))}><ArrowRight /></Button>
          </div>
        </SortableItem>;
      })}
    </div></SortableArea>}
    {pages.length === 0 && <p className="pdf-preview-error">Nenhuma página mantida neste arquivo.</p>}
    {inspecting && <PDFReader viewerOnly initialFile={file} initialPage={inspecting.index + 1} initialRotation={inspecting.rotation} onBack={() => setInspecting(null)} />}
  </div>;
}