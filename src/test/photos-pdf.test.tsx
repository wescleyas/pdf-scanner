import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScanPage } from "@/lib/scanner/document";
const mocks = vi.hoisted(() => ({ generate: vi.fn(), save: vi.fn(), share: vi.fn(), download: vi.fn(), rotate: vi.fn(), fromFile: vi.fn() }));
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
vi.mock("@/lib/scanner/pdf", () => ({ generatePDF: mocks.generate }));
vi.mock("@/lib/scanner/storage", () => ({ saveDocument: mocks.save, sharePDF: mocks.share, downloadPDF: mocks.download }));
vi.mock("@/lib/scanner/feedback", () => ({ vibrate: vi.fn() }));
vi.mock("@/lib/scanner/document", () => ({ imageFromFile: mocks.fromFile, processImage: mocks.rotate, makeThumbnail: vi.fn(async () => "thumb") }));
vi.mock("@/components/scanner/PDFReader", () => ({ PDFReader: ({ initialFile, onBack }: { initialFile: File; onBack: () => void }) => <div role="dialog" aria-label="Prévia do PDF"><span>{initialFile.name}</span><button onClick={onBack}>Fechar PDF</button></div> }));
vi.mock("@/components/scanner/CropEditor", () => ({ CropEditor: ({ source, onApply }: { source: string; onApply: (image: string, source: string) => void }) => <div role="dialog"><button onClick={() => onApply(`${source}-recorte`, `${source}-girada`)}>Aplicar recorte</button></div> }));
import { PhotosPDFTool } from "@/components/scanner/PhotosPDFTool";
const onSaved = vi.fn();
const blob = new Blob(["PDF"], { type: "application/pdf" });
async function open() {
  render(<PhotosPDFTool onSaved={onSaved} onBack={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Selecionar fotos"), { target: { files: ["um", "dois", "tres", "quatro"].map((name) => new File([name], `${name}.jpg`, { type: "image/jpeg" })) } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled());
}
function generatedPhotos(): ScanPage[] {
  return mocks.generate.mock.calls.at(-1)?.[0] as ScanPage[];
}
describe("Fotos em PDF profissional", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fromFile.mockImplementation(async (file: File) => file.name);
    mocks.rotate.mockImplementation(async (source: string) => `${source}-girada`);
    mocks.generate.mockImplementation(async () => new Blob(["PDF atualizado"], { type: "application/pdf" })).mockResolvedValueOnce(blob);
    mocks.save.mockResolvedValue(undefined);
    mocks.share.mockResolvedValue(undefined);
  });
  afterEach(cleanup);
  it("abre as fotos inteiras e cria a prévia sem salvar", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    await screen.findByRole("dialog", { name: "Prévia do PDF" });
    expect(generatedPhotos().map((p) => p.image)).toEqual(["um.jpg", "dois.jpg", "tres.jpg", "quatro.jpg"]);
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fechar PDF" }));
    expect(screen.getAllByRole("img")).toHaveLength(4);
  });
  it.each([1, 2, 3] as const)("exporta %i fotos por página com contagem correta", async (value) => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: `${value} ${value === 1 ? "foto" : "fotos"} por página` }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.generate).toHaveBeenCalledWith(expect.any(Array), value, { margin: 10, orientation: "auto" });
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ pages: Math.ceil(4 / value) }));
  });
  it("Salvar preserva fotos, nome e ajustes e permite novas edições", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Nome do novo PDF"), { target: { value: "Álbum" } });
    fireEvent.change(screen.getByLabelText("Orientação do PDF"), { target: { value: "landscape" } });
    fireEvent.change(screen.getByLabelText("Margem do PDF"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(mocks.generate).toHaveBeenCalledWith(expect.any(Array), 1, { margin: 5, orientation: "landscape" });
    expect(screen.getAllByRole("img")).toHaveLength(4);
    expect(screen.getByLabelText("Nome do novo PDF")).toHaveValue("Álbum");
    expect(screen.getByLabelText("Orientação do PDF")).toHaveValue("landscape");
    expect(screen.getByLabelText("Margem do PDF")).toHaveValue("5");
    fireEvent.click(screen.getByRole("button", { name: "Remover foto 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(2));
    expect(generatedPhotos().map((p) => p.image)).toEqual(["dois.jpg", "tres.jpg", "quatro.jpg"]);
  });
  it("reordena as fotos e aplica a ordem ao PDF", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Mover foto 3 para antes" }));
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(1));
    expect(generatedPhotos().map((p) => p.image)).toEqual(["um.jpg", "tres.jpg", "dois.jpg", "quatro.jpg"]);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("gira só a foto escolhida e preserva sua fonte para recortar depois", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Girar foto 2" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Foto 2" })).toHaveAttribute("src", "dois.jpg-girada"));
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(1));
    expect(generatedPhotos()[1]).toMatchObject({ source: "dois.jpg-girada", base: "dois.jpg-girada", image: "dois.jpg-girada" });
    expect(generatedPhotos()[0]?.image).toBe("um.jpg");
  });
  it("recorta individualmente e usa o resultado na exportação", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Recortar foto 3" }));
    fireEvent.click(await screen.findByRole("button", { name: "Aplicar recorte" }));
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(1));
    expect(generatedPhotos()[2]).toMatchObject({ source: "tres.jpg-girada", base: "tres.jpg-recorte", image: "tres.jpg-recorte" });
    expect(generatedPhotos()[1]?.image).toBe("dois.jpg");
  });
  it("reutiliza o PDF da prévia no download e regenera após mudar a margem", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    fireEvent.click(await screen.findByRole("button", { name: "Fechar PDF" }));
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledWith(blob, "Fotos em PDF"));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText("Margem do PDF"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(2));
  });
  it("renomear não regenera o PDF mas permite salvar com o nome atual", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Nome do novo PDF"), { target: { value: "Novo nome" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(2));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.save).toHaveBeenLastCalledWith(expect.objectContaining({ name: "Novo nome", blob }));
  });
});