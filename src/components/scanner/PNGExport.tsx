import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ArrowDownToLine, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBackButton } from "@/hooks/use-back-button";
import { parsePageRanges } from "@/lib/scanner/pdf-tools";
import { downloadImages, exportPDFImages, type PNGResolution } from "@/lib/scanner/pdf-images";

export function PNGExport({ pdf, name, current, rotation, onClose }: { pdf: PDFDocumentProxy; name: string; current: number; rotation: number; onClose: () => void }) {
  const [mode, setMode] = useState("current");
  const [range, setRange] = useState(String(current));
  const [resolution, setResolution] = useState<PNGResolution>("original");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  useBackButton(true, () => { if (!busy) onClose(); });
  async function download() {
    setBusy(true); setFailed(false); setMessage("Preparando imagens…");
    try {
      const indices = mode === "all" ? Array.from({ length: pdf.numPages }, (_, i) => i) : mode === "current" ? [current - 1] : parsePageRanges(range, pdf.numPages);
      const result = await exportPDFImages(pdf, indices, name, resolution, rotation, (done, total) => setMessage(`Gerando PNG: ${done} / ${total}`));
      downloadImages(result.blob, result.name);
      setMessage(indices.length === 1 ? "Download do PNG iniciado." : "Download do ZIP com as imagens PNG iniciado.");
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível exportar as imagens."); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-[80] bg-background/80" />
    <Dialog.Content className="fixed left-1/2 top-1/2 z-[80] grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-auto rounded-lg border bg-background p-5 text-foreground shadow-lg" onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }}>
      <div className="flex items-center justify-between gap-2"><Dialog.Title className="text-lg font-semibold">Baixar páginas em PNG</Dialog.Title><Dialog.Close asChild><Button variant="ghost" size="icon" disabled={busy} aria-label="Fechar exportação PNG" title="Fechar"><X /></Button></Dialog.Close></div>
      <Dialog.Description className="text-sm text-muted-foreground">PNG sem perdas · várias páginas em ZIP</Dialog.Description>
      <label className="grid gap-2 text-sm">Páginas<Select value={mode} disabled={busy} onValueChange={setMode}><SelectTrigger aria-label="Páginas para PNG"><SelectValue /></SelectTrigger><SelectContent className="z-[90]"><SelectItem value="current">Página atual ({current})</SelectItem><SelectItem value="all">Todas ({pdf.numPages})</SelectItem><SelectItem value="range">Escolher intervalo</SelectItem></SelectContent></Select></label>
      {mode === "range" && <label className="grid gap-2 text-sm">Intervalo<Input value={range} onChange={(e) => setRange(e.target.value)} disabled={busy} aria-label="Intervalo de páginas PNG" placeholder="1-3, 5" /></label>}
      <label className="grid gap-2 text-sm">Resolução<Select value={resolution} disabled={busy} onValueChange={(value) => { if (value === "original" || value === "300" || value === "600") setResolution(value); }}><SelectTrigger aria-label="Resolução PNG"><SelectValue /></SelectTrigger><SelectContent className="z-[90]"><SelectItem value="original">Original (mínimo 300 dpi)</SelectItem><SelectItem value="300">300 dpi</SelectItem><SelectItem value="600">600 dpi</SelectItem></SelectContent></Select></label>
      {message && <p role={failed ? "alert" : "status"} className={`form-message ${failed ? "error-message" : ""}`}>{message}</p>}
      <Button disabled={busy} onClick={() => void download()}>{busy ? <Loader2 className="animate-spin" /> : <ArrowDownToLine />}Baixar PNG</Button>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}