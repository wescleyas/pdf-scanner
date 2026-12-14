// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { countPDFPages, mergePDFDocuments, movePDF, pdfFilename } from "@/lib/scanner/pdf-tools";
import { moveTo } from "@/components/scanner/Sortable";

async function fixture(widths: number[]) {
  const pdf = await PDFDocument.create();
  for (const width of widths) pdf.addPage([width, 500]);
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}

describe("Ferramentas locais de PDF", () => {
  it("junta vários PDFs em um único arquivo mantendo todas as páginas na ordem escolhida", async () => {
    const first = await fixture([210, 220]);
    const second = await fixture([300]);
    const ordered = movePDF([first, second], 1, -1);
    const result = await mergePDFDocuments(ordered);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(result.blob.type).toBe("application/pdf");
    expect(result.pages).toBe(3);
    expect(output.getPages().map((page) => page.getWidth())).toEqual([300, 210, 220]);
  });
  it("conta as páginas dos PDFs selecionados", async () => {
    expect(await countPDFPages(await fixture([210, 220]))).toBe(2);
  });
  it("permite nomear o novo PDF sem duplicar a extensão", () => {
    expect(pdfFilename("  Contratos dezembro.pdf  ")).toBe("Contratos dezembro");
    expect(pdfFilename("Relatórios/2026")).toBe("Relatórios_2026");
    expect(pdfFilename(" ")).toBe("PDF unido");
  });
  it("reordena arquivos sem perder nenhum e mantém os limites", () => {
    expect(movePDF(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(movePDF(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(movePDF(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
  it("não gera um resultado quando faltam PDFs ou algum arquivo é inválido", async () => {
    await expect(mergePDFDocuments([])).rejects.toThrow();
    await expect(mergePDFDocuments([await fixture([210]), new Blob(["inválido"])])).rejects.toThrow();
  });
  it("salva as páginas na ordem definida antes de juntar", async () => {
    const file = await fixture([210, 220, 230]);
    const result = await mergePDFDocuments([{ file, pages: [{ index: 2, rotation: 0 }, { index: 0, rotation: 0 }, { index: 1, rotation: 0 }] }]);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(output.getPages().map((page) => page.getWidth())).toEqual([230, 210, 220]);
  });
  it("aplica a rotação escolhida à página salva sem girar as outras", async () => {
    const result = await mergePDFDocuments([{ file: await fixture([210, 220]), pages: [{ index: 0, rotation: 90 }, { index: 1, rotation: 0 }] }]);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(output.getPages().map((page) => page.getRotation().angle)).toEqual([90, 0]);
  });
  it("remove páginas do PDF final e permite salvar um único arquivo editado", async () => {
    const result = await mergePDFDocuments([{ file: await fixture([210, 220, 230]), pages: [{ index: 1, rotation: 0 }] }]);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(result.pages).toBe(1);
    expect(output.getPages().map((page) => page.getWidth())).toEqual([220]);
  });
  it("impede salvar um arquivo sem páginas mantidas", async () => {
    await expect(mergePDFDocuments([{ file: await fixture([210]), pages: [] }])).rejects.toThrow("Mantenha pelo menos uma página");
  });
});
import { parsePageRanges } from "@/lib/scanner/pdf-tools";
describe("Dividir PDF", () => {
  it("exporta apenas as páginas escolhidas visualmente com a ordem e rotação editadas", async () => {
    const file = await fixture([210, 220, 230]);
    const pages = [{ index: 2, rotation: 90 }, { index: 0, rotation: 0 }, { index: 1, rotation: 0 }];
    const selected = [2, 1];
    const result = await mergePDFDocuments([{ file, pages: pages.filter((page) => selected.includes(page.index)) }]);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(output.getPages().map((page) => page.getWidth())).toEqual([230, 220]);
    expect(output.getPages().map((page) => page.getRotation().angle)).toEqual([90, 0]);
  });
  it("aplica a ordem arrastada aos arquivos e suas páginas no PDF salvo", async () => {
    const files = [await fixture([210, 220]), await fixture([300]), await fixture([400])];
    const result = await mergePDFDocuments(moveTo(files, 2, 0));
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(output.getPages().map((page) => page.getWidth())).toEqual([400, 210, 220, 300]);
  });
  it("entende intervalos e páginas soltas", () => {
    expect(parsePageRanges("1-3, 5", 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRanges("2 2 1", 3)).toEqual([1, 0]);
  });
  it("recusa páginas fora do PDF ou texto inválido", () => {
    expect(() => parsePageRanges("7", 6)).toThrow("6 páginas");
    expect(() => parsePageRanges("a", 6)).toThrow();
    expect(() => parsePageRanges("", 6)).toThrow();
  });
});
import { pickSmaller, targetImageSide } from "@/lib/scanner/pdf-tools";
describe("Comprimir PDF", () => {
  it("reamostra imagens para no máximo 150 DPI numa página A4 (842 pt)", () => {
    expect(targetImageSide(842, 150)).toBe(1755);
    expect(targetImageSide(842, 120)).toBe(1404);
  });
  it("mantém o original quando o ganho é mínimo ou o arquivo ficaria maior", () => {
    expect(pickSmaller(1000, 500)).toBe(true);
    expect(pickSmaller(1000, 980)).toBe(false);
    expect(pickSmaller(1000, 1200)).toBe(false);
  });
});
