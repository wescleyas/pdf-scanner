import { useEffect, useRef, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localVoices } from "@/lib/media/reading";
export function SpeechControls({ text }: { text: string }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voice, setVoice] = useState("");
  const [rate, setRate] = useState(1);
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const update = () => setVoices(localVoices(window.speechSynthesis.getVoices()));
    update();
    window.speechSynthesis.addEventListener("voiceschanged", update);
    return () => {
      generation.current++;
      window.speechSynthesis.cancel();
      window.speechSynthesis.removeEventListener("voiceschanged", update);
    };
  }, []);
  useEffect(() => {
    generation.current++;
    window.speechSynthesis?.cancel();
    setStatus("idle");
  }, [text, rate, voice]);
  function stop() {
    generation.current++;
    window.speechSynthesis.cancel();
    setStatus("idle");
  }
  function play() {
    const selected =
      voices.find((v) => v.voiceURI === voice) ||
      voices[0];
    if (!selected) {
      setError(
        "Nenhuma voz local disponível. Instale uma voz de português brasileiro nas configurações do dispositivo e reabra o aplicativo.",
      );
      return;
    }
    setError("");
    if (status === "paused") {
      window.speechSynthesis.resume();
      setStatus("playing");
      return;
    }
    stop();
    const run = generation.current;
    const chunks =
      text
        .match(/[^.!?\n]+[.!?\n]*|[.!?\n]+/g)
        ?.flatMap((line) => line.match(/[\s\S]{1,180}/g) || []) || [];
    let i = 0;
    const next = () => {
      if (run !== generation.current) return;
      const part = chunks[i++];
      if (!part) {
        setStatus("idle");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.voice = selected;
      utterance.lang = selected.lang;
      utterance.rate = rate;
      utterance.onend = next;
      utterance.onerror = () => {
        if (run === generation.current) {
          setError("Não foi possível reproduzir a voz local. Tente outra voz.");
          setStatus("idle");
        }
      };
      window.speechSynthesis.speak(utterance);
    };
    setStatus("playing");
    next();
  }
  return (
    <div className="speech-controls">
      <div className="media-toolbar">
        <Volume2 size={18} />
        <label className="field">
          <span>Voz no dispositivo</span>
          <select value={voice} onChange={(e) => setVoice(e.target.value)}>
            <option value="">Português brasileiro</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} · {v.lang}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Velocidade · {rate.toFixed(1)}×</span>
          <select aria-label="Velocidade da leitura" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            {Array.from({ length: 16 }, (_, i) => Number((0.5 + i * 0.1).toFixed(1))).map((speed) => <option key={speed} value={speed}>{speed.toFixed(1)}×{speed === 1 ? " · Normal" : ""}</option>)}
          </select>
        </label>
        <Button
          variant="outline"
          size="icon"
          title={status === "playing" ? "Pausar" : "Ouvir texto"}
          aria-label={status === "playing" ? "Pausar leitura" : "Ouvir texto"}
          disabled={!text.trim() || !voices.length}
          onClick={() => {
            if (status === "playing") {
              window.speechSynthesis.pause();
              setStatus("paused");
            } else play();
          }}
        >
          {status === "playing" ? <Pause /> : <Play />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title="Parar leitura"
          aria-label="Parar leitura"
          disabled={status === "idle"}
          onClick={stop}
        >
          <Square />
        </Button>
      </div>
      {(!voices.length || error) && (
        <p role="status" className="form-message">
          {error ||
            "Não há voz local brasileira neste navegador. Instale uma voz pt-BR no dispositivo para ouvir sem enviar o texto à internet."}
        </p>
      )}
    </div>
  );
}
