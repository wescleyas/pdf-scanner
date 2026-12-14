import { useRef, useState } from "react";
import { ArrowLeft, FilePlus2, Loader2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { SpeechControls } from "./SpeechControls";
import { useBackButton } from "@/hooks/use-back-button";
export function VoiceReader({ onBack }: { onBack: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useBackButton(!!text, () => setText(""));
  async function choose(file: File) {
    setBusy(true);
    setError("");
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("Escolha um documento de até 20 MB.");
      if (/\.pdf$/i.test(file.name)) {
        const { openLocalPDF } = await import("@/lib/media/pdf-edit");
        const { readPDFText } = await import("@/lib/media/pdf-text");
        const pdf = await openLocalPDF(file);
        try {
          const words = (await readPDFText(pdf, () => {})).join("\n\n");
          if (!words.trim())
            throw new Error(
              "Este PDF não contém texto selecionável. Escolha outro PDF, um TXT ou cole o texto.",
            );
          setText(words);
        } finally {
          await pdf.loadingTask.destroy();
        }
      } else setText(await file.text());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível abrir o texto.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pdf-tool" aria-label="Leitura em voz alta">
      <div className="tool-section-heading">
        <div className="tool-title">
          <Button
            variant="ghost"
            size="icon"
            title="Voltar"
            aria-label="Voltar à etapa anterior"
            onClick={() => (text ? setText("") : onBack())}
          >
            <ArrowLeft />
          </Button>
          <h2>Leitura em voz alta</h2>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          <FilePlus2 />
          Abrir PDF ou TXT
        </Button>
      </div>
      <ToolGuide tool="voice" />
      <input
        ref={input}
        className="hidden"
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        aria-label="Selecionar documento para ouvir"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void choose(f);
          e.target.value = "";
        }}
      />
      {error && (
        <p className="form-message error-message" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p className="form-message" role="status">
          <Loader2 className="animate-spin" />
          Lendo documento…
        </p>
      )}
      <label className="field">
        <span>Texto</span>
        <textarea
          className="voice-text"
          value={text}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          placeholder="Cole seu texto"
        />
      </label>
      {text ? (
        <SpeechControls text={text} />
      ) : (
        <div className="empty-history">
          <Volume2 />
          <p>Nenhum texto para leitura.</p>
        </div>
      )}
    </section>
  );
}
