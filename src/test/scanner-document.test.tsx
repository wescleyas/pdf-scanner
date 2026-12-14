import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScanPage } from "@/lib/scanner/document";
import { session } from "@/lib/scanner/session";

const mocks = vi.hoisted(() => ({
  generate: vi.fn(), save: vi.fn(), share: vi.fn(), download: vi.fn(),
  report: vi.fn(), onSaved: vi.fn(), thumbnail: vi.fn(), fromFile: vi.fn(), detect: vi.fn(), process: vi.fn(),
}));
vi.mock("@/lib/scanner/pdf", () => ({ generatePDF: mocks.generate }));
vi.mock("@/lib/scanner/storage", () => ({
  OPEN_DOWNLOAD_EVENT: "scanpdf:test-open-download",
  saveDocument: mocks.save,
  sharePDF: mocks.share,
  downloadPDF: mocks.download,
}));
vi.mock("@/lib/scanner/document", async (original) => ({
  ...(await original<typeof import("@/lib/scanner/document")>()),
  makeThumbnail: mocks.thumbnail,
  imageFromFile: mocks.fromFile,
  processImage: mocks.process,
}));
vi.mock("@/lib/scanner/vision", () => ({ detectCorners: mocks.detect, perspectiveCrop: vi.fn() }));
vi.mock("@/lib/scanner/feedback", () => ({ vibrate: vi.fn() }));
import { useScannerDocument } from "@/hooks/use-scanner-document";

const pages: ScanPage[] = ["um", "dois", "tres"].map((id) => ({
  id, source: id, base: id, image: `data:image/jpeg;base64,${id}`, filter: "original",
}));

function setup() {
  return renderHook(() => useScannerDocument({ report: mocks.report, onSaved: mocks.onSaved }));
}

describe("Finalização do documento no Escanear", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session.pages = [];
    session.selected = 0;
    session.name = "Documento";
    session.perPage = 3;
    session.documents = null;
    mocks.generate.mockResolvedValue(new Blob(["PDF"], { type: "application/pdf" }));
    mocks.save.mockResolvedValue(undefined);
    mocks.thumbnail.mockResolvedValue("");
  });

  it("Prévia abre o PDF completo sem salvar nem alterar as páginas", async () => {
    const { result } = setup();
    act(() => result.current.setPages(pages));
    await act(async () => { await result.current.previewPDF(); });
    expect(mocks.generate).toHaveBeenCalledWith(pages, 3);
    expect(result.current.preview?.name).toBe("Documento.pdf");
    expect(mocks.save).not.toHaveBeenCalled();
    expect(result.current.pages).toEqual(pages);
    expect(result.current.perPage).toBe(3);
  });

  it("Salvar guarda o PDF e mantém nome, agrupamento e páginas na mesma revisão", async () => {
    const { result } = setup();
    act(() => result.current.setPages(pages));
    await act(async () => { await result.current.exportPDF("save"); });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.onSaved).toHaveBeenCalledTimes(1);
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.share).not.toHaveBeenCalled();
    expect(result.current.pages).toEqual(pages);
    expect(result.current.name).toBe("Documento");
    expect(result.current.perPage).toBe(3);
    expect(result.current.scanResult).toBeNull();
    expect(mocks.report).toHaveBeenLastCalledWith("PDF salvo em Arquivos › Scanner. As páginas continuam aqui para você editar.", false);
  });

  it("importa a imagem completa do aparelho, sem recorte automático", async () => {
    mocks.fromFile.mockResolvedValue("data:image/jpeg;base64,inteira");
    const { result } = setup();
    await act(async () => { await result.current.importFiles([new File(["x"], "foto.jpg", { type: "image/jpeg" })]); });
    expect(mocks.detect).not.toHaveBeenCalled();
    expect(result.current.crop).toBe(false);
    expect(result.current.pages).toHaveLength(1);
    const page = result.current.pages[0];
    if (!page) throw new Error("Imagem importada ausente");
    expect(page.image).toBe("data:image/jpeg;base64,inteira");
    expect(page.base).toBe(page.source);
  });
  it("preserva a fonte girada e reaplica Mágico sobre o recorte sem acumular o filtro", async () => {
    const { result } = setup();
    act(() => result.current.setPages([{ id: "folha", source: "original", base: "base", image: "filtrada", filter: "magic" }]));
    mocks.process.mockImplementation(async (source: string, filter: string) => filter === "magic" ? `${source}-magic` : source);
    await act(async () => { await result.current.applyCrop("folha", "retificada", "original-girada"); });
    expect(result.current.pages[0]).toMatchObject({ source: "original-girada", base: "retificada", image: "retificada-magic" });
    await act(async () => { await result.current.applyFilter("original"); });
    expect(result.current.pages[0]?.image).toBe("retificada");
    await act(async () => { await result.current.exportPDF("download"); });
    expect(mocks.generate).toHaveBeenLastCalledWith([expect.objectContaining({ source: "original-girada", base: "retificada", image: "retificada" })], 3);
  });
});
