import { describe, expect, it } from "vitest";
import { adjustPixels, cropInteractionAt, cropSelection, editedSize, initialEdits, moveCrop, moveTextMark, resizeCrop, sharpenPixels, textMarkAt, transformMarks, type TextMark } from "@/lib/media/image-editor";

describe("Edição local de fotos", () => {
  it("permite ampliar sem bloquear na largura original e preserva proporção", () => {
    expect(editedSize(1200, 800, 0, 1800)).toEqual({ width: 1800, height: 1200 });
  });
  it("gira 90° e 180° com dimensões proporcionais", () => {
    expect(editedSize(1200, 800, 90)).toEqual({ width: 800, height: 1200 });
    expect(editedSize(1200, 800, 180)).toEqual({ width: 1200, height: 800 });
  });
  it("protege o limite de 16MP mesmo ao ampliar", () => {
    expect(editedSize(100, 100, 0, 4000)).toEqual({ width: 4000, height: 4000 });
    expect(() => editedSize(100, 100, 0, 4001)).toThrow();
    expect(() => editedSize(100, 100, 0, NaN)).toThrow();
    expect(() => editedSize(100, 100, 0, 0)).toThrow();
  });
  it("mantém o recorte livre dentro da imagem em ambas as direções", () => {
    expect(cropSelection({ x: .8, y: .8 }, { x: .2, y: .2 }, null, 1200, 800)).toEqual({ x: .19999999999999996, y: .19999999999999996, width: .6000000000000001, height: .6000000000000001 });
    expect(cropSelection({ x: 0, y: 0 }, { x: 2, y: 2 }, null, 1200, 800)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
  for (const ratio of [1, 4 / 5, 16 / 9, 9 / 16]) it(`respeita a proporção de recorte ${ratio}`, () => {
    const crop = cropSelection({ x: .1, y: .1 }, { x: .9, y: .9 }, ratio, 1200, 800);
    expect(crop.width * 1200 / (crop.height * 800)).toBeCloseTo(ratio);
    expect(crop.x + crop.width).toBeLessThanOrEqual(1);
    expect(crop.y + crop.height).toBeLessThanOrEqual(1);
  });
  it("move o recorte livre sem deixar a seleção sair da imagem", () => {
    const crop = { x: .2, y: .2, width: .5, height: .4 };
    const moved = moveCrop(crop, .1, -.1);
    expect(moved.x).toBeCloseTo(.3);
    expect(moved).toMatchObject({ y: .1, width: .5, height: .4 });
    expect(moveCrop(crop, 1, -1)).toEqual({ x: .5, y: 0, width: .5, height: .4 });
    expect(cropInteractionAt(crop, { x: .4, y: .3 })).toBe("move");
    expect(cropInteractionAt(crop, { x: .2, y: .2 })).toBe("nw");
  });
  it("redimensiona por qualquer canto mantendo o canto oposto", () => {
    const crop = { x: .2, y: .2, width: .5, height: .4 };
    const northwest = resizeCrop(crop, "nw", { x: .1, y: .1 });
    expect(northwest.x).toBeCloseTo(.1);
    expect(northwest.y).toBeCloseTo(.1);
    expect(northwest.width).toBeCloseTo(.6);
    expect(northwest.height).toBeCloseTo(.5);
    const southeast = resizeCrop(crop, "se", { x: .8, y: .9 });
    expect(southeast.x).toBeCloseTo(.2);
    expect(southeast.y).toBeCloseTo(.2);
    expect(southeast.width).toBeCloseTo(.6);
    expect(southeast.height).toBeCloseTo(.7);
  });
  it("seleciona um texto e limita seu arraste à área visível", () => {
    const mark: TextMark = { kind: "text", point: { x: .2, y: .3 }, text: "Nome", color: "black", size: .05 };
    expect(textMarkAt([mark], { x: .21, y: .31 }, 1200, 800)).toBe(0);
    expect(textMarkAt([mark], { x: .8, y: .8 }, 1200, 800)).toBe(-1);
    const moved = moveTextMark(mark, { x: .5, y: .5 }, 1200, 800);
    expect(moved.point).toEqual({ x: .5, y: .5 });
    const bounded = moveTextMark(mark, { x: 1, y: 1 }, 1200, 800);
    expect(bounded.point.x).toBeLessThan(1);
    expect(bounded.point.y).toBeLessThan(1);
  });
  it("Original não altera pixels nem transparência", () => {
    const pixels = new Uint8ClampedArray([40, 120, 200, 90]);
    adjustPixels(pixels, initialEdits);
    expect([...pixels]).toEqual([40, 120, 200, 90]);
  });
  it("P&B produz canais iguais preservando alpha", () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 80]);
    adjustPixels(pixels, { ...initialEdits, filter: "bw" });
    expect([...pixels]).toEqual([76, 76, 76, 80]);
  });
  it("aplica sépia com canais quentes", () => {
    const pixels = new Uint8ClampedArray([100, 100, 100, 255]);
    adjustPixels(pixels, { ...initialEdits, filter: "sepia" });
    expect([...pixels]).toEqual([135, 120, 94, 255]);
  });
  it("ajusta brilho, contraste e saturação", () => {
    const bright = new Uint8ClampedArray([100, 100, 100, 255]);
    adjustPixels(bright, { ...initialEdits, brightness: 20 });
    expect([...bright]).toEqual([151, 151, 151, 255]);
    const contrast = new Uint8ClampedArray([80, 160, 200, 255]);
    adjustPixels(contrast, { ...initialEdits, contrast: 100 });
    expect([...contrast]).toEqual([32, 192, 255, 255]);
    const saturation = new Uint8ClampedArray([255, 0, 0, 255]);
    adjustPixels(saturation, { ...initialEdits, saturation: -100 });
    expect([...saturation]).toEqual([76, 76, 76, 255]);
  });
  it("nitidez realça bordas sem modificar alpha", () => {
    const pixels = new Uint8ClampedArray(Array.from({ length: 9 }, (_, i) => i === 4 ? [100, 100, 100, 90] : [80, 80, 80, 90]).flat());
    sharpenPixels(pixels, 3, 3, 50);
    expect([...pixels.slice(16, 20)]).toEqual([140, 140, 140, 90]);
  });
  it("mantém marcas alinhadas ao girar e espelhar", () => {
    const marks = [{ kind: "pen" as const, points: [{ x: .25, y: .5 }], color: "black", size: .01 }];
    expect(transformMarks(marks, "rotate")[0]).toEqual({ ...marks[0], points: [{ x: .5, y: .25 }] });
    expect(transformMarks(marks, "flipH")[0]).toEqual({ ...marks[0], points: [{ x: .75, y: .5 }] });
    expect(transformMarks(marks, "flipV")[0]).toEqual(marks[0]);
  });
});