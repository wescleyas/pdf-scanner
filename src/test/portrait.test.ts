import { describe, expect, it } from "vitest";
import { capturePairLayout, captureTitles } from "@/lib/media/capture";
import { neutralBackground, portraitBoard, portraitDefaults, portraitPlacement } from "@/lib/media/portrait";
import { compositePortraitOnWhite, portraitBackgroundConfidence, portraitForegroundAlpha, portraitSubjectCoverage, snowWallTone } from "@/lib/media/portrait-background";

describe("captura especializada", () => {
  it("oferece somente foto 3x4 e frente e verso", () => {
    expect(Object.keys(captureTitles)).toEqual(["photo", "duplex"]);
  });
  it("coloca frente e verso um abaixo do outro em retrato com espaço de 5 mm", () => {
    const [front, back] = capturePairLayout("portrait");
    expect(front).toEqual({ x: 10, y: 10, width: 190, height: 136 });
    expect(back).toEqual({ x: 10, y: 151, width: 190, height: 136 });
  });
  it("coloca frente e verso lado a lado em paisagem com espaço de 5 mm", () => {
    expect(capturePairLayout("landscape")).toEqual([{ x: 10, y: 10, width: 136, height: 190 }, { x: 151, y: 10, width: 136, height: 190 }]);
  });
});
describe("foto 3x4", () => {
  it("exporta 900x1200 mantendo a proporção 3:4", () => {
    const rect = portraitPlacement(1600, 900, portraitDefaults);
    expect([rect.width, rect.height]).toEqual([900, 1200]);
  });
  it("limita o arraste sem criar áreas vazias mesmo após girar", () => {
    const rect = portraitPlacement(1600, 900, { ...portraitDefaults, rotation: 90, zoom: 2, x: 999, y: -999 });
    expect(rect.x - 900 * rect.scale / 2).toBeLessThanOrEqual(0);
    expect(rect.y + 1600 * rect.scale / 2).toBeGreaterThanOrEqual(1200);
  });
  it("mantém medidas de impressão 30x40 mm em A4", () => {
    const board = portraitBoard("a4", 30);
    expect([board.width, board.height, board.capacity, board.positions.length]).toEqual([210, 297, 30, 30]);
    for (const rect of board.positions) { expect([rect.width, rect.height]).toEqual([30, 40]); expect(rect.x + rect.width).toBeLessThanOrEqual(200); expect(rect.y + rect.height).toBeLessThanOrEqual(287); }
  });
  it("limita a prancha 10x15 cm a seis fotos com espaço de 3 mm", () => {
    const board = portraitBoard("10x15", 30);
    expect([board.width, board.height, board.capacity]).toEqual([100, 150, 6]);
    expect(board.positions[1]?.x).toBe((board.positions[0]?.x ?? 0) + 33);
  });
  it("ajusta apenas fundo semelhante conectado às bordas", () => {
    const data = new Uint8ClampedArray(Array.from({ length: 9 }, (_, i) => i === 4 ? [20, 20, 20, 255] : [200, 200, 200, 255]).flat());
    neutralBackground(data, 3, 3, 255);
    expect(Array.from(data.slice(0, 4))).toEqual([255, 255, 255, 255]);
    expect(Array.from(data.slice(16, 20))).toEqual([20, 20, 20, 255]);
  });
  it("preserva a pessoa e transforma o ambiente em uma parede branco-neve", () => {
    const pixels = new Uint8ClampedArray([20, 40, 60, 255, 180, 160, 140, 255]);
    compositePortraitOnWhite(pixels, new Uint8ClampedArray([0, 255]), 2, 1);
    expect(pixels[0]).toBeGreaterThanOrEqual(248);
    expect(pixels[0]).toBeLessThanOrEqual(255);
    expect(pixels[1]).toBe(pixels[0]);
    expect(pixels[2]).toBe(pixels[0]);
    expect(Array.from(pixels.slice(3))).toEqual([255, 180, 160, 140, 255]);
  });
  it("ilumina suavemente o centro da parede sem deixar o fundo cinza", () => {
    expect(snowWallTone(50, 32, 101, 101)).toBeGreaterThan(snowWallTone(0, 0, 101, 101));
    expect(snowWallTone(0, 100, 101, 101)).toBeGreaterThanOrEqual(248);
  });
  it("suaviza a transição sem apagar o rosto nem manter o fundo", () => {
    expect(portraitForegroundAlpha(1)).toBe(0);
    expect(portraitForegroundAlpha(0)).toBe(1);
    expect(portraitForegroundAlpha(0.5)).toBeGreaterThan(0);
    expect(portraitForegroundAlpha(0.5)).toBeLessThan(1);
  });
  it("detecta quando não há pessoa suficiente para o recorte", () => {
    expect(portraitSubjectCoverage(new Float32Array([1, 1, 1, 1]))).toBe(0);
    expect(portraitSubjectCoverage(new Float32Array([0, 0, 1, 1]))).toBe(0.5);
  });
  it("interpreta corretamente modelos de pessoa ou de fundo", () => {
    expect(portraitBackgroundConfidence(1, 1)).toBe(0);
    expect(portraitBackgroundConfidence(0, 1)).toBe(1);
    expect(portraitBackgroundConfidence(1, 2)).toBe(1);
    expect(portraitBackgroundConfidence(0, 2)).toBe(0);
  });
});