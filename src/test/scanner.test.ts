import { describe, expect, it } from "vitest";
import { defaultName, fitA4, movePage, selectionAfterRemove } from "@/lib/scanner/document";
describe("Regras do documento", () => {
  it("nomeia o arquivo com Scan_YYYY-MM-DD_HHmm", () => {
    expect(defaultName(new Date(2026, 11, 1, 8, 25))).toBe("Scan_2026-12-01_0825");
  });
  it("encaixa imagens sem distorção em A4 de 210 por 297 mm", () => {
    const rect = fitA4(1000, 2000);
    expect(rect.width / rect.height).toBe(0.5);
    expect(rect.height).toBe(277);
    expect(rect.x).toBe(35.75);
    expect(rect.y).toBe(10);
  });
  it("permite reordenar páginas sem perder as imagens", () => {
    expect(movePage(["foto1", "foto2", "foto3"], 0, 1)).toEqual(["foto2", "foto1", "foto3"]);
    expect(movePage(["foto1", "foto2"], 0, -1)).toEqual(["foto1", "foto2"]);
  });
  it("mantém a mesma página selecionada ao excluir outra antes dela", () => {
    expect(selectionAfterRemove(2, 0, 4)).toBe(1);
    expect(selectionAfterRemove(1, 3, 4)).toBe(1);
    expect(selectionAfterRemove(3, 3, 4)).toBe(2);
    expect(selectionAfterRemove(0, 0, 1)).toBe(0);
  });
});
