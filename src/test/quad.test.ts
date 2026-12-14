import { describe, expect, it } from "vitest";
import { orderCorners, perspectiveSize, quadsFromSegments, touchesFrame, validCropQuad } from "@/lib/scanner/quad";
describe("Detecção do papel", () => {
  it("ordena quatro cantos de uma folha inclinada sem duplicar extremos", () => {
    expect(orderCorners([{ x: 0.5, y: 0.9 }, { x: 0.9, y: 0.5 }, { x: 0.1, y: 0.5 }, { x: 0.5, y: 0.1 }])).toEqual([
      { x: 0.5, y: 0.1 }, { x: 0.9, y: 0.5 }, { x: 0.5, y: 0.9 }, { x: 0.1, y: 0.5 },
    ]);
  });
  it("retifica quatro cantos em perspectiva em uma saída retangular", () => {
    expect(perspectiveSize([{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }], 1000, 1000)).toEqual({ width: 800, height: 806 });
  });
  it("não permite cantos cruzados", () => {
    const crossed = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.9, y: 0.1 }, { x: 0.1, y: 0.9 }];
    expect(validCropQuad(crossed)).toBe(false);
    expect(() => perspectiveSize(crossed, 1000, 1000)).toThrow("sem cruzar");
  });
  it("rejeita pontos fora da imagem e coordenadas inválidas", () => {
    expect(validCropQuad([{ x: -0.1, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])).toBe(false);
    expect(validCropQuad([{ x: NaN, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])).toBe(false);
  });
  it("monta o papel a partir das quatro linhas retas da borda", () => {
    const quads = quadsFromSegments(
      [
        { x1: 100, y1: 100, x2: 300, y2: 100 },
        { x1: 100, y1: 400, x2: 300, y2: 400 },
        { x1: 100, y1: 100, x2: 100, y2: 400 },
        { x1: 300, y1: 100, x2: 300, y2: 400 },
      ],
      400,
      500,
    );
    expect(quads[0]).toEqual([
      { x: 0.25, y: 0.2 },
      { x: 0.75, y: 0.2 },
      { x: 0.75, y: 0.8 },
      { x: 0.25, y: 0.8 },
    ]);
  });
  it("ignora formas que encostam na borda da foto, como a mesa", () => {
    expect(touchesFrame([{ x: 0.01, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }])).toBe(true);
    expect(touchesFrame([{ x: 0.3, y: 0.1 }, { x: 0.7, y: 0.1 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }])).toBe(false);
  });
});
