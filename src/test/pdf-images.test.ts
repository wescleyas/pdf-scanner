// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { unzipSync } from "fflate";
import { exportPDFImages, imagePixelScale, pngDimensions } from "@/lib/scanner/pdf-images";

afterEach(() => vi.unstubAllGlobals());

describe("Páginas em PNG sem redução silenciosa", () => {
  it("preserva os 4000 × 6000 pixels de uma imagem de página inteira", () => {
    const scale = imagePixelScale(4000, 6000, [600, 0, 0, 900, 0, 0]);
    expect(pngDimensions(600, 900, scale)).toEqual({ width: 4000, height: 6000 });
  });
  it("preserva a resolução de imagens colocadas em uma área menor da página", () => {
    expect(imagePixelScale(2400, 1200, [240, 0, 0, 120, 30, 40])).toBeCloseTo(10);
  });
  it("mantém resolução após rotação", () => {
    expect(imagePixelScale(4000, 6000, [0, 600, -900, 0, 0, 0])).toBeCloseTo(4000 / 600);
  });
  it("gera A4 em 300 dpi sem depender da tela nem do zoom", () => {
    expect(pngDimensions(595.28, 841.89, 300 / 72)).toEqual({ width: 2481, height: 3508 });
  });
  it("gera A4 em 600 dpi com o dobro de detalhe e a mesma proporção", () => {
    const dimensions = pngDimensions(595.28, 841.89, 600 / 72);
    expect(dimensions).toEqual({ width: 4961, height: 7016 });
    expect(dimensions.width / dimensions.height).toBeCloseTo(595.28 / 841.89, 3);
  });
  it("recusa páginas acima do limite em vez de diminuir sua resolução", () => {
    expect(() => pngDimensions(10000, 10000, 1)).toThrow("limite de memória");
  });
  it("exporta apenas as páginas selecionadas em ordem, em PNG, com a rotação aplicada", async () => {
    const getViewport = vi.fn(({ scale, rotation }: { scale: number; rotation: number }) => rotation === 90 ? { width: 900 * scale, height: 600 * scale } : { width: 600 * scale, height: 900 * scale });
    const render = vi.fn(() => ({ promise: Promise.resolve() }));
    const getPage = vi.fn(async (_pageNumber: number) => ({ rotate: 0, getViewport, render }));
    const fake = { numPages: 3, getPage } as unknown as PDFDocumentProxy;
    const payload = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const canvases: { width: number; height: number; toBlob: (callback: (blob: Blob) => void, type: string) => void }[] = [];
    vi.stubGlobal("document", { createElement: () => {
      const canvas = { width: 0, height: 0, toBlob: (callback: (blob: Blob) => void, type: string) => { expect(type).toBe("image/png"); expect(canvas.width).toBe(3750); expect(canvas.height).toBe(2500); callback(new Blob([payload], { type })); } };
      canvases.push(canvas); return canvas;
    } });
    const result = await exportPDFImages(fake, [2, 0], "Contrato.pdf", "300", 90);
    expect(getPage.mock.calls.map((call) => call[0])).toEqual([3, 1]);
    expect(result.name).toBe("Contrato - páginas PNG.zip");
    const entries = unzipSync(new Uint8Array(await result.blob.arrayBuffer()));
    expect(Object.keys(entries)).toEqual(["Contrato - página 003.png", "Contrato - página 001.png"]);
    expect(entries["Contrato - página 003.png"]).toEqual(payload);
    expect(canvases.every((canvas) => canvas.width === 0 && canvas.height === 0)).toBe(true);
  });
});