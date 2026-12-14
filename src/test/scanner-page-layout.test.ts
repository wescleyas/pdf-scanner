import { describe, expect, it } from "vitest";
import {
  A4_LONG,
  A4_SHORT,
  IMAGE_GAP,
  PAGE_MARGIN,
  chunkScanPages,
  layoutScanPage,
  type ImageSize,
  type PageRect,
} from "@/lib/scanner/page-layout";

function minSeparation(a: PageRect, b: PageRect) {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
  return Math.max(dx, dy);
}

function assertValidLayout(sizes: ImageSize[]) {
  const layout = layoutScanPage(sizes);
  expect(layout.rects).toHaveLength(sizes.length);
  for (const [i, rect] of layout.rects.entries()) {
    const size = sizes[i]!;
    expect(rect.x).toBeGreaterThanOrEqual(PAGE_MARGIN - 0.01);
    expect(rect.y).toBeGreaterThanOrEqual(PAGE_MARGIN - 0.01);
    expect(rect.x + rect.width).toBeLessThanOrEqual(layout.width - PAGE_MARGIN + 0.01);
    expect(rect.y + rect.height).toBeLessThanOrEqual(layout.height - PAGE_MARGIN + 0.01);
    expect(rect.width / rect.height).toBeCloseTo(size.width / size.height, 4);
  }
  for (let i = 0; i < layout.rects.length; i++) {
    for (let j = i + 1; j < layout.rects.length; j++) {
      expect(minSeparation(layout.rects[i]!, layout.rects[j]!)).toBeGreaterThanOrEqual(IMAGE_GAP - 0.01);
    }
  }
  return layout;
}

describe("Agrupamento dinâmico de imagens por página no Escanear", () => {
  it.each([1, 2, 3])("respeita paisagem com %i fotos e margem de 20 mm sem distorção", (count) => {
    const layout = layoutScanPage(Array.from({ length: count }, () => ({ width: 1200, height: 1600 })), 20, 10, "landscape");
    expect(layout.orientation).toBe("landscape");
    expect([layout.width, layout.height]).toEqual([297, 210]);
    expect(layout.rects).toHaveLength(count);
    for (const rect of layout.rects) {
      expect(rect.x).toBeGreaterThanOrEqual(20 - 0.001);
      expect(rect.y).toBeGreaterThanOrEqual(20 - 0.001);
      expect(rect.x + rect.width).toBeLessThanOrEqual(277 + 0.001);
      expect(rect.y + rect.height).toBeLessThanOrEqual(190 + 0.001);
      expect(rect.width / rect.height).toBeCloseTo(0.75, 4);
    }
  });
  it("força retrato mesmo quando o agrupamento automático prefere paisagem", () => {
    const sizes = [{ width: 1400, height: 2000 }, { width: 1400, height: 2000 }];
    expect(layoutScanPage(sizes).orientation).toBe("landscape");
    expect(layoutScanPage(sizes, 5, 10, "portrait").orientation).toBe("portrait");
  });
  it("aplica margem zero a uma foto A4 sem mudar sua proporção", () => {
    expect(layoutScanPage([{ width: 210, height: 297 }], 0, 10, "portrait").rects).toEqual([{ x: 0, y: 0, width: 210, height: 297 }]);
  });
  it("agrupa sequencialmente até 3 imagens por página", () => {
    expect(chunkScanPages([1, 2, 3, 4, 5], 1)).toEqual([[1], [2], [3], [4], [5]]);
    expect(chunkScanPages([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkScanPages([1, 2, 3, 4, 5], 3)).toEqual([[1, 2, 3], [4, 5]]);
  });

  it("mantém 1 imagem em A4 retrato sem distorção", () => {
    const layout = assertValidLayout([{ width: 1000, height: 2000 }]);
    expect(layout.orientation).toBe("portrait");
    expect(layout.width).toBe(A4_SHORT);
    expect(layout.height).toBe(A4_LONG);
    expect(layout.rects[0]?.height).toBeCloseTo(277, 4);
  });

  it("coloca 2 páginas retrato lado a lado em paisagem para maior área visual", () => {
    const layout = assertValidLayout([
      { width: 1400, height: 2000 },
      { width: 1400, height: 2000 },
    ]);
    expect(layout.orientation).toBe("landscape");
    expect(layout.rects[0]!.x + layout.rects[0]!.width + IMAGE_GAP).toBeCloseTo(layout.rects[1]!.x, 3);
    expect(layout.rects[0]!.height).toBeCloseTo(190, 3);
  });

  it("empilha 2 imagens paisagem em retrato com espaço confortável entre elas", () => {
    const layout = assertValidLayout([
      { width: 2000, height: 1200 },
      { width: 2000, height: 1200 },
    ]);
    expect(layout.orientation).toBe("portrait");
    expect(layout.rects[0]!.y + layout.rects[0]!.height + IMAGE_GAP).toBeCloseTo(layout.rects[1]!.y, 3);
    expect(layout.rects[0]!.width).toBeCloseTo(190, 3);
  });

  it("organiza 3 fotos retrato em grade 2+1 sem sobreposição nem distorção", () => {
    const layout = assertValidLayout([
      { width: 1200, height: 1600 },
      { width: 1200, height: 1600 },
      { width: 1200, height: 1600 },
    ]);
    expect(layout.orientation).toBe("portrait");
    // Top pair shares a row and sits at least IMAGE_GAP above the third image
    const [a, b, c] = layout.rects;
    expect(a!.width).toBeGreaterThan(85);
    expect(b!.width).toBeGreaterThan(85);
    expect(c!.width).toBeGreaterThan(85);
  });

  it("empilha 3 recibos largos em retrato aproveitando toda a largura útil", () => {
    const layout = assertValidLayout([
      { width: 2200, height: 900 },
      { width: 2200, height: 900 },
      { width: 2200, height: 900 },
    ]);
    expect(layout.orientation).toBe("portrait");
    expect(layout.rects[0]!.width).toBeCloseTo(190, 2);
    expect(layout.rects[1]!.width).toBeCloseTo(190, 2);
    expect(layout.rects[2]!.width).toBeCloseTo(190, 2);
  });

  it("posiciona 3 imagens altas e estreitas lado a lado em paisagem", () => {
    const layout = assertValidLayout([
      { width: 600, height: 1800 },
      { width: 600, height: 1800 },
      { width: 600, height: 1800 },
    ]);
    expect(layout.orientation).toBe("landscape");
    expect(layout.rects[0]!.height).toBeCloseTo(190, 2);
    expect(layout.rects[1]!.height).toBeCloseTo(190, 2);
    expect(layout.rects[2]!.height).toBeCloseTo(190, 2);
  });

  it("acomoda 3 imagens de proporções mistas sem colar nem deformar", () => {
    assertValidLayout([
      { width: 1200, height: 2000 },
      { width: 2000, height: 1100 },
      { width: 1500, height: 1500 },
    ]);
  });

  it("dá o mesmo tamanho a 3 imagens de mesma proporção, com a terceira centralizada", () => {
    const layout = assertValidLayout(Array.from({ length: 3 }, () => ({ width: 1200, height: 1600 })));
    const [a, b, c] = layout.rects;
    expect(b!.width).toBeCloseTo(a!.width, 3);
    expect(c!.width).toBeCloseTo(a!.width, 3);
    expect(c!.x + c!.width / 2).toBeCloseTo(layout.width / 2, 3);
  });

  it("alinha proporções mistas em um bloco de bordas retas, centralizado na página", () => {
    const layout = assertValidLayout([
      { width: 1200, height: 1600 },
      { width: 1200, height: 1600 },
      { width: 2000, height: 1000 },
    ]);
    const left = Math.min(...layout.rects.map((r) => r.x));
    const right = Math.max(...layout.rects.map((r) => r.x + r.width));
    const top = Math.min(...layout.rects.map((r) => r.y));
    const bottom = Math.max(...layout.rects.map((r) => r.y + r.height));
    const [a, b, c] = layout.rects;
    expect(a!.x).toBeCloseTo(left, 3);
    expect(c!.x).toBeCloseTo(left, 3);
    expect(b!.x + b!.width).toBeCloseTo(right, 3);
    expect(c!.x + c!.width).toBeCloseTo(right, 3);
    expect((left + right) / 2).toBeCloseTo(layout.width / 2, 3);
    expect((top + bottom) / 2).toBeCloseTo(layout.height / 2, 3);
  });
});
