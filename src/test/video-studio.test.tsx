import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoStudio } from "@/components/scanner/VideoStudio";

vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
vi.mock("@/lib/media/video", () => ({ exportVideo: vi.fn(async () => new Blob(["export"], { type: "video/mp4" })) }));
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("probably");
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.stubGlobal("URL", { createObjectURL: () => "blob:local-video", revokeObjectURL: vi.fn() });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function metadata() {
  const player = screen.getByLabelText("Vídeo original");
  Object.defineProperty(player, "duration", { configurable: true, value: 6 });
  fireEvent.loadedMetadata(player);
}
describe("Corte no mesmo vídeo", () => {
  it("preserva início e fim ao retornar do resultado para um novo corte", async () => {
    render(<VideoStudio onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Selecionar vídeo"), { target: { files: [new File(["video"], "video.mp4", { type: "video/mp4" })] } });
    metadata();
    fireEvent.change(screen.getByLabelText("Início (segundos)"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Fim (segundos)"), { target: { value: "3" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Exportar trecho MP4" })); });
    await waitFor(() => expect(screen.getByLabelText("Vídeo exportado")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Novo corte" }));
    metadata();
    expect(screen.getByLabelText("Início (segundos)")).toHaveValue(1);
    expect(screen.getByLabelText("Fim (segundos)")).toHaveValue(3);
  });
  it("baixa o vídeo com o nome escolhido e permite reproduzir a entrada", async () => {
    let downloaded = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { downloaded = this.download; });
    render(<VideoStudio onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Selecionar vídeo"), { target: { files: [new File(["video"], "original.mp4", { type: "video/mp4" })] } });
    metadata();
    const player = screen.getByLabelText("Vídeo original") as HTMLVideoElement;
    expect(player.controls).toBe(true);
    expect(player.src).toBe("blob:local-video");
    fireEvent.change(screen.getByLabelText("Nome do vídeo"), { target: { value: "Viagem em família" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Exportar trecho MP4" })); });
    await waitFor(() => expect(screen.getByLabelText("Vídeo exportado")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Baixar vídeo" }));
    expect(downloaded).toBe("Viagem em família.mp4");
  });
});