import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBackButton } from "@/hooks/use-back-button";
import { matchingPages, readPDFText } from "@/lib/media/pdf-text";
import { SpeechControls } from "./SpeechControls";
export function PDFTextPanel({
  pdf,
  current,
  onPick,
  onClose,
}: {
  pdf: PDFDocumentProxy;
  current: number;
  onPick: (page: number) => void;
  onClose: () => void;
}) {
  const [pages, setPages] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(current - 1);
  useBackButton(true, onClose);
  useEffect(() => {
    const abort = new AbortController();
    void readPDFText(
      pdf,
      (page, total) => {
        if (!abort.signal.aborted) setProgress(`Lendo ${page}/${total}`);
      },
      abort.signal,
    )
      .then((text) => {
        if (!abort.signal.aborted) {
          setPages(text);
          setProgress("");
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          setError("Não foi possível ler o texto deste PDF.");
          setProgress("");
        }
      });
    return () => abort.abort();
  }, [pdf]);
  const matches = matchingPages(pages, query);
  const text = pages[selected] || "";
  return (
    <div
      className="pdf-text-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisar e ouvir PDF"
    >
      <header className="media-toolbar">
        <h2>Texto do PDF</h2>
        <Button
          variant="ghost"
          size="icon"
          title="Fechar texto"
          aria-label="Fechar texto"
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      <label className="field">
        <span>Pesquisar no documento</span>
        <div className="media-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Palavra ou expressão"
          />
        </div>
      </label>
      {progress && (
        <p className="form-message" role="status">
          {progress}
        </p>
      )}
      {error && (
        <p className="form-message error-message" role="alert">
          {error}
        </p>
      )}
      {query.trim() && !progress && (
        <div className="text-search-results">
          <p role="status">
            {matches.length} {matches.length === 1 ? "página encontrada" : "páginas encontradas"}
          </p>
          {matches.map((index) => (
            <Button
              key={index}
              variant="outline"
              onClick={() => {
                setSelected(index);
                onPick(index + 1);
              }}
            >
              Página {index + 1}
            </Button>
          ))}
        </div>
      )}
      <label className="field">
        <span>Página do texto</span>
        <select
          value={selected}
          onChange={(e) => {
            const n = Number(e.target.value);
            setSelected(n);
            onPick(n + 1);
          }}
        >
          {pages.map((_, index) => (
            <option key={index} value={index}>
              Página {index + 1}
            </option>
          ))}
        </select>
      </label>
      <div className="pdf-readable-text">
        {text
          ? text.split("\n").map((line, index) => <p key={index}>{line}</p>)
          : !progress && (
              <p>
                Esta página não tem texto selecionável.
              </p>
            )}
      </div>
      <SpeechControls text={text} />
    </div>
  );
}
