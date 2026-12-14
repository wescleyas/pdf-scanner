import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpeechControls } from "@/components/scanner/SpeechControls";
const local = {
  name: "Português local",
  voiceURI: "local",
  lang: "pt-BR",
  localService: true,
} as SpeechSynthesisVoice;
const remote = {
  name: "Português remoto",
  voiceURI: "remote",
  lang: "pt-BR",
  localService: false,
} as SpeechSynthesisVoice;
function speech(voices: SpeechSynthesisVoice[]) {
  const engine = {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("speechSynthesis", engine);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  return engine;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("Leitura privada em voz alta", () => {
  it("reproduz somente com voz local e permite pausar, retomar e parar", () => {
    const engine = speech([remote, local]);
    render(<SpeechControls text="Documento privado. Nunca enviar à internet." />);
    fireEvent.click(screen.getByRole("button", { name: "Ouvir texto" }));
    expect(engine.speak).toHaveBeenCalledTimes(1);
    expect(engine.speak.mock.calls[0]?.[0]).toMatchObject({
      voice: local,
      rate: 1,
      text: "Documento privado.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Pausar leitura" }));
    expect(engine.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Ouvir texto" }));
    expect(engine.resume).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Parar leitura" }));
    expect(engine.cancel).toHaveBeenCalled();
  });
  it("exclui vozes de outros idiomas e português de Portugal", () => {
    const engine = speech([{ ...local, lang: "en-US", voiceURI: "english" }, { ...local, lang: "pt-PT", voiceURI: "portugal" }, local]);
    render(<SpeechControls text="Olá Brasil." />);
    fireEvent.click(screen.getByRole("button", { name: "Ouvir texto" }));
    expect(engine.speak.mock.calls[0]?.[0]).toMatchObject({ voice: local });
  });
  it("aplica a velocidade exata selecionada", () => {
    const engine = speech([local]);
    render(<SpeechControls text="Leitura precisa." />);
    fireEvent.change(screen.getByLabelText("Velocidade da leitura"), { target: { value: "1.3" } });
    fireEvent.click(screen.getByRole("button", { name: "Ouvir texto" }));
    expect(engine.speak.mock.calls[0]?.[0]).toMatchObject({ rate: 1.3 });
  });
  it("não reproduz quando há apenas vozes remotas", () => {
    const engine = speech([remote]);
    render(<SpeechControls text="Texto sensível" />);
    fireEvent.click(screen.getByRole("button", { name: "Ouvir texto" }));
    expect(engine.speak).not.toHaveBeenCalled();
  });
});
