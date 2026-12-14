import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScanPage } from "@/lib/scanner/document";

const mocks = vi.hoisted(() => ({ constructor: vi.fn(), addImage: vi.fn(), addPage: vi.fn(), output: vi.fn() }));
vi.mock("jspdf", () => ({
  jsPDF: class {
    constructor(options: unknown) { mocks.constructor(options); }
    addImage = mocks.addImage;
    addPage = mocks.addPage;
    output = mocks.output;
  },
}));
vi.mock("@/lib/scanner/document", () => ({
  loadImage: vi.fn(async () => ({ width: 1200, height: 1600 })),
}));
import { generatePDF } from "@/lib/scanner/pdf";

const page = (id: string): ScanPage => ({ id, source: id, base: id, image: `data:image/jpeg;base64,${id}`, filter: "original" });

describe("Qualidade do PDF do scanner", () => {
  it("exporta quatro fotos em duas páginas paisagem com a margem selecionada", async () => {
    await generatePDF([page("1"), page("2"), page("3"), page("4")], 3, { margin: 20, orientation: "landscape" });
    expect(mocks.constructor).toHaveBeenCalledWith(expect.objectContaining({ orientation: "landscape" }));
    expect(mocks.addPage).toHaveBeenCalledExactlyOnceWith("a4", "landscape");
    expect(mocks.addImage).toHaveBeenCalledTimes(4);
    for (const call of mocks.addImage.mock.calls) {
      expect(call[2]).toBeGreaterThanOrEqual(20 - 0.001);
      expect(call[3]).toBeGreaterThanOrEqual(20 - 0.001);
    }
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.output.mockReturnValue(new Blob(["PDF"], { type: "application/pdf" }));
  });

  it("agrupa 3 imagens usando seus dados originais e sem nova compressão", async () => {
    const pages = [page("primeira"), page("segunda"), page("terceira")];
    await generatePDF(pages, 3);
    expect(mocks.addImage).toHaveBeenCalledTimes(3);
    expect(mocks.addImage.mock.calls.map((call) => call[0])).toEqual(pages.map((item) => item.image));
    for (const call of mocks.addImage.mock.calls) expect(call[7]).toBe("NONE");
  });
});
