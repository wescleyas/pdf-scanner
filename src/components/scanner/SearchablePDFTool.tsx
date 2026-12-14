import { useRef, useState } from "react";
import { ArrowLeft, FilePlus2, Loader2, ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { useBackButton } from "@/hooks/use-back-button";
import { type SavedPDF } from "@/lib/scanner/storage";
import { baseName } from "@/lib/media/files";
import { keepPDF, LocalPDFResult } from "./LocalPDFResult";
export function SearchablePDFTool({
  onBack,
  onSaved,
}: {
  onBack: () => void;
  onSaved: (doc: SavedPDF) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<SavedPDF | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useBackButton(!!file, () => {
    setFile(null);
    setError("");
  });
  useBackButton(!!result, () => setResult(null));
  async function run() {
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { searchablePDF } = await import("@/lib/media/searchable-pdf");
      const out = await searchablePDF(file, (stage, done, total) =>
        setProgress(`${stage} · ${done}/${total}`),
      );
      const kept = await keepPDF(out.blob, out.pages, name, "PDF pesquisável", onSaved, out.text);
      setResult(kept.doc);
      setNotice(
        kept.saved
          ? "PDF pesquisável salvo em Arquivos."
          : "PDF pronto. O armazenamento está indisponível; baixe o arquivo para guardá-lo.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível reconhecer o texto. Tente novamente.",
      );
    } finally {
      setBusy(false);
      setProgress("");
    }
  }
  return (
    <section className="pdf-tool" aria-label="PDF pesquisável">
      <div className="tool-section-heading">
        <div className="tool-title">
          <Button
            variant="ghost"
            size="icon"
            title="Voltar"
            aria-label="Voltar à etapa anterior"
            disabled={busy}
            onClick={() => (result ? setResult(null) : file ? setFile(null) : onBack())}
          >
            <ArrowLeft />
          </Button>
          <h2>PDF pesquisável</h2>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          <FilePlus2 />
          Escolher PDF
        </Button>
      </div>
      <ToolGuide tool="searchable" />
      <input
        ref={input}
        className="hidden"
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Selecionar PDF para reconhecimento"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setFile(f);
            setName(baseName(f.name));
            setResult(null);
            setError("");
          }
          e.target.value = "";
        }}
      />
      {error && (
        <p role="alert" className="form-message error-message">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="form-message">
          {notice}
        </p>
      )}
      {!file ? (
        <div className="empty-history">
          <ScanText />
          <p>Nenhum PDF selecionado.</p>
        </div>
      ) : result ? (
        <LocalPDFResult doc={result} />
      ) : (
        <>
          <p className="media-meta">{file.name}</p>
          <label className="field">
            <span>Nome do PDF</span>
            <input value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
          </label>
          <p className="form-message">
            O reconhecimento usa português e pode conter erros. Revise o texto antes de
            compartilhar. O primeiro uso baixa apenas o idioma; seu PDF não é enviado.
          </p>
          <Button disabled={busy} onClick={() => void run()}>
            {busy ? <Loader2 className="animate-spin" /> : <ScanText />}
            {busy ? "Reconhecendo…" : "Criar PDF pesquisável"}
          </Button>
          {busy && (
            <p role="status" className="form-message">
              {progress}
            </p>
          )}
        </>
      )}
    </section>
  );
}
