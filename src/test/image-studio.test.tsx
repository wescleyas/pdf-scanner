import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImageStudio } from "@/components/scanner/ImageStudio";
const mocks = vi.hoisted(() => ({ saveImage: vi.fn().mockResolvedValue(undefined), download: vi.fn(), render: vi.fn() }));
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
vi.mock("@/components/scanner/PDFReader", () => ({ PDFReader: () => null }));
vi.mock("@/lib/media/image-storage", () => ({ saveImage: mocks.saveImage }));
vi.mock("@/lib/media/files", async (original) => ({ ...await original<typeof import("@/lib/media/files")>(), downloadMedia: mocks.download, canvasBlob: vi.fn(async (_canvas, format) => new Blob(["generated"], { type: format ?? "image/png" })) }));
vi.mock("@/lib/media/image-editor", async (original) => ({ ...await original<typeof import("@/lib/media/image-editor")>(), renderEditedImage: mocks.render }));
beforeEach(() => {
  vi.stubGlobal("URL", { createObjectURL: () => "blob:photo", revokeObjectURL: vi.fn() });
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 1200, height: 800, close: vi.fn() })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  mocks.render.mockImplementation(async () => { const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 800; return canvas; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
async function open() {
  render(<ImageStudio onBack={vi.fn()} onSaved={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Selecionar imagem para converter"), { target: { files: [new File(["source"], "origem.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByLabelText("Nome da imagem")).toHaveValue("origem"));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 150)); });
}
describe("Saídas do Estúdio de imagens", () => {
  it("oferece recorte dinâmico sem as opções de Livre até 9:16", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Recorte" }));
    for (const label of ["Livre", "1:1", "4:5", "16:9", "9:16"]) expect(screen.queryByRole("button", { name: label })).not.toBeInTheDocument();
    expect(screen.getByText(/Mova pela área central/)).toBeInTheDocument();
  });
  it("baixa a imagem com nome e formato escolhidos", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Nome da imagem"), { target: { value: "Foto de família" } });
    fireEvent.click(screen.getByRole("button", { name: "Saída" }));
    fireEvent.change(screen.getByLabelText("Formato"), { target: { value: "image/webp" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Baixar" })); });
    expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({ type: "image/webp" }), "Foto de família.webp");
  });
  it("salva a imagem em Arquivos sem converter para PDF", async () => {
    await open(); fireEvent.change(screen.getByLabelText("Nome da imagem"), { target: { value: "Minha foto" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Salvar Arquivos" })); });
    expect(mocks.saveImage).toHaveBeenCalledWith(expect.objectContaining({ name: "Minha foto.jpg", width: 1200, height: 800, blob: expect.objectContaining({ type: "image/jpeg" }) }));
  });
  it("Compartilhar baixa quando o aparelho não oferece compartilhamento", async () => {
    await open(); await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Compartilhar" })); });
    expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({ type: "image/jpeg" }), "origem.jpg");
  });
  it("permite exportar com largura maior que a origem", async () => {
    await open(); fireEvent.click(screen.getByRole("button", { name: "Saída" }));
    fireEvent.change(screen.getByLabelText("Largura (px)"), { target: { value: "1800" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Baixar" })); });
    expect(mocks.render).toHaveBeenCalledWith(expect.any(Blob), expect.any(Object), [], 1800, "white");
    expect(mocks.download).toHaveBeenCalled();
  });
});