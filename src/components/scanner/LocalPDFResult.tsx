import { lazy, Suspense, useState } from "react";
import { ArrowDownToLine, BookOpen, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBackButton } from "@/hooks/use-back-button";
import { downloadPDF, sharePDF, saveDocument, type SavedPDF } from "@/lib/scanner/storage";
import { vibrate } from "@/lib/scanner/feedback";
import { pdfFilename } from "@/lib/scanner/pdf-tools";
const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));
export async function keepPDF(
  blob: Blob,
  pages: number,
  name: string,
  folder: string,
  onSaved: (doc: SavedPDF) => void,
  text?: string,
) {
  const doc: SavedPDF = {
    id: crypto.randomUUID(),
    blob,
    pages,
    name: pdfFilename(name),
    created: Date.now(),
    thumbnail: "",
    folder,
    ...(text ? { text } : {}),
  };
  let saved = true;
  try {
    await saveDocument(doc);
    vibrate(18);
    onSaved(doc);
  } catch {
    saved = false;
  }
  return { doc, saved };
}
export function LocalPDFResult({ doc }: { doc: SavedPDF }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  useBackButton(open, () => setOpen(false));
  return (
    <>
      <div className="merge-result">
        <strong className="min-w-0 break-words">{doc.name}</strong>
        <div className="tool-actions">
          <Button
            variant="outline"
            size="icon"
            aria-label="Abrir PDF gerado"
            title="Abrir PDF"
            onClick={() => setOpen(true)}
          >
            <BookOpen />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Compartilhar PDF gerado"
            title="Compartilhar"
            onClick={() =>
              void sharePDF(doc.blob, doc.name).catch(() =>
                setError("Não foi possível compartilhar. Baixe o arquivo e tente novamente."),
              )
            }
          >
            <Share2 />
          </Button>
          <Button
            size="icon"
            aria-label="Baixar PDF gerado"
            title="Baixar PDF"
            onClick={() => downloadPDF(doc.blob, doc.name)}
          >
            <ArrowDownToLine />
          </Button>
        </div>
      </div>
      {error && (
        <p className="form-message error-message" role="alert">
          {error}
        </p>
      )}
      {open && (
        <Suspense fallback={<p role="status">Abrindo PDF…</p>}>
          <PDFReader
            viewerOnly
            initialFile={new File([doc.blob], `${doc.name}.pdf`, { type: "application/pdf" })}
            onBack={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
