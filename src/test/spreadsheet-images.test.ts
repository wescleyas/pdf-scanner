// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ export: vi.fn(), download: vi.fn(), destroy: vi.fn(), get: vi.fn() }));
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: {}, getDocument: mocks.get }));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "worker" }));
vi.mock("@/lib/scanner/pdf-images", () => ({ exportPDFImages: mocks.export, downloadImages: mocks.download }));
import { createSpreadsheetImages, downloadSpreadsheetImages } from "@/lib/scanner/spreadsheet-images";

beforeEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
describe("Imagem da planilha", () => {
  for (const pages of [1, 3]) it(`exporta ${pages} página(s) em PNGs soltos, sem ZIP, a 600 dpi`, async () => {
    const pdf = { numPages: pages };
    mocks.get.mockReturnValue({ promise: Promise.resolve(pdf), destroy: mocks.destroy });
    mocks.export.mockImplementation(async (_pdf: unknown, indices: number[]) => ({ blob: new Blob([`PNG ${indices[0]}`], { type: "image/png" }), name: "origem.png" }));
    const progress = vi.fn();
    await expect(downloadSpreadsheetImages(new Blob(["PDF"]), "Dados", progress)).resolves.toBe(pages);
    expect(mocks.export).toHaveBeenCalledTimes(pages);
    for (let index = 0; index < pages; index++) expect(mocks.export).toHaveBeenNthCalledWith(index + 1, pdf, [index], "Dados", "600", 0, expect.any(Function));
    expect(mocks.download.mock.calls.map((call) => call[1])).toEqual(pages === 1 ? ["pagina.png"] : ["pagina-1.png", "pagina-2.png", "pagina-3.png"]);
    expect(mocks.download.mock.calls.every((call) => (call[0] as Blob).type === "image/png")).toBe(true);
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
  });
  it("libera o leitor mesmo se a conversão falhar, sem iniciar download", async () => {
    mocks.get.mockReturnValue({ promise: Promise.resolve({ numPages: 1 }), destroy: mocks.destroy });
    mocks.export.mockRejectedValue(new Error("Falha"));
    await expect(downloadSpreadsheetImages(new Blob(), "Dados", vi.fn())).rejects.toThrow("Falha");
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it("preserva os bytes originais do PNG sem reempacotar", async () => {
    mocks.get.mockReturnValue({ promise: Promise.resolve({ numPages: 1 }), destroy: mocks.destroy });
    const pixels = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 255, 128, 42]);
    mocks.export.mockResolvedValue({ blob: new Blob([pixels], { type: "image/png" }), name: "origem.png" });
    const result = await createSpreadsheetImages(new Blob(["PDF"]), "Dados", vi.fn());
    expect(result.images).toHaveLength(1);
    expect(result.images[0]?.name).toBe("pagina.png");
    expect(new Uint8Array(await result.images[0]!.blob.arrayBuffer())).toEqual(pixels);
    expect(mocks.download).not.toHaveBeenCalled();
  });
});
