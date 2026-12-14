// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cellText, packSpreadsheetTables, spreadsheetLayout, spreadsheetPlacement } from "@/lib/scanner/spreadsheet-layout";
import { defaultSpreadsheetOptions, spreadsheetDocumentPDF, spreadsheetTables, type SpreadsheetSheet } from "@/lib/scanner/spreadsheet";

describe("Disposição original do Excel", () => {
  it("descarta os espaços depois do texto, que empurravam o rótulo para fora da célula", () => {
    expect(cellText(`META PARA O DIA${" ".repeat(600)}`)).toBe("META PARA O DIA");
    expect(cellText("Linha 1   \r\nLinha 2  \n\n")).toBe("Linha 1\nLinha 2");
    expect(cellText("  recuo mantido")).toBe("  recuo mantido");
  });
  it("H centraliza horizontalmente sem mudar a altura", () => {
    expect(spreadsheetPlacement(500, 700, 200, 100, true, false)).toEqual({ x: 150, y: 0 });
  });
  it("V centraliza verticalmente sem mudar a posição horizontal", () => {
    expect(spreadsheetPlacement(500, 700, 200, 100, false, true)).toEqual({ x: 0, y: 300 });
  });
  it("H e V funcionam juntos sem deslocar conteúdo que já preenche a página", () => {
    expect(spreadsheetPlacement(500, 700, 500, 700, true, true)).toEqual({ x: 0, y: 0 });
    expect(spreadsheetPlacement(500, 700, 200, 100, true, true)).toEqual({ x: 150, y: 300 });
  });
  const source: SpreadsheetSheet = {
    name: "Dados", headers: ["Título", "Coluna B"],
    rows: [["", ""], ["Produto", "Valor"], ["Caneta", "20"]],
    merges: [{ row: 0, col: 0, rowSpan: 1, colSpan: 2 }],
    visual: { formats: [[{ halign: "right", valign: "middle", bold: true }, null], [], [], []], columnWidths: [20, 8], rowHeights: [30, 12, 25, 18], hasImages: false },
  };
  it("mantém a proporção exata das colunas sem uma largura mínima adicionada", () => {
    const layout = spreadsheetLayout(source, [0, 1]);
    expect(layout.widths).toEqual([108.75, 45.75]);
    expect(layout.x).toEqual([0, 108.75, 154.5]);
  });
  it("mantém títulos e linhas vazias nas posições originais após reconhecimento", () => {
    const recognized = spreadsheetTables(source)[0];
    if (!recognized) throw new Error("Tabela ausente");
    const layout = spreadsheetLayout(recognized, [0, 1]);
    expect(layout.y).toEqual([0, 30, 42, 67, 85]);
    expect(layout.rows[0]?.[0]).toMatchObject({ content: "Título", colSpan: 2, format: { halign: "right", valign: "middle" } });
    expect(layout.rows[1]?.[0]?.content).toBe("");
    expect(layout.rows[2]?.[0]?.content).toBe("Produto");
  });
  it("preserva mesclas verticais atravessando a primeira linha do retângulo", () => {
    const layout = spreadsheetLayout({ ...source, merges: [{ row: 0, col: 0, rowSpan: 3, colSpan: 1 }] }, [0, 1]);
    expect(layout.rows[0]?.[0]?.rowSpan).toBe(3);
    expect(layout.rows[2]?.[0]?.covered).toBe(true);
  });
});
describe("Agrupamento das tabelas da mesma aba", () => {
  const page = { width: 500, height: 700 };
  const flags = { onePage: true, centerH: false, centerV: false };
  it("empilha na mesma página, no tamanho original, as tabelas que cabem juntas", () => {
    expect(packSpreadsheetTables([{ width: 400, height: 300 }, { width: 400, height: 300 }], page, flags)).toEqual([
      { scale: 1, items: [{ index: 0, x: 0, y: 0 }, { index: 1, x: 0, y: 318 }] },
    ]);
  });
  it("coloca tabelas estreitas lado a lado quando isso evita outra página", () => {
    expect(packSpreadsheetTables([{ width: 200, height: 500 }, { width: 200, height: 500 }], page, flags)).toEqual([
      { scale: 1, items: [{ index: 0, x: 0, y: 0 }, { index: 1, x: 218, y: 0 }] },
    ]);
  });
  it("reduz todas as tabelas na mesma proporção para caber em menos páginas", () => {
    const [only, ...rest] = packSpreadsheetTables([{ width: 480, height: 380 }, { width: 480, height: 380 }], page, flags);
    expect(rest).toHaveLength(0);
    expect(only).toMatchObject({ scale: 0.85 });
  });
  it("não reduz além do limite de leitura: usa outra página", () => {
    const pages = packSpreadsheetTables([{ width: 480, height: 650 }, { width: 480, height: 650 }], page, flags);
    expect(pages).toEqual([{ scale: 1, items: [{ index: 0, x: 0, y: 0 }] }, { scale: 1, items: [{ index: 1, x: 0, y: 0 }] }]);
  });
  it("centraliza o conjunto agrupado quando Horizontal e Vertical estão marcados", () => {
    expect(packSpreadsheetTables([{ width: 400, height: 300 }, { width: 300, height: 300 }], page, { ...flags, centerH: true, centerV: true })).toEqual([
      { scale: 1, items: [{ index: 0, x: 50, y: 41 }, { index: 1, x: 100, y: 359 }] },
    ]);
  });
  it("deixa sozinha a tabela grande demais para dividir a página com legibilidade", () => {
    expect(packSpreadsheetTables([{ width: 2000, height: 300 }, { width: 300, height: 200 }, { width: 300, height: 200 }], page, flags)).toEqual([
      { alone: 0 }, { scale: 1, items: [{ index: 1, x: 0, y: 0 }, { index: 2, x: 0, y: 218 }] },
    ]);
  });
  const table = (name: string): SpreadsheetSheet => ({
    name, headers: ["Item", "Valor"], rows: [["Caneta", "20"], ["Lápis", "5"]],
    visual: { formats: [], columnWidths: [20, 10], rowHeights: [15, 15, 15], hasImages: false },
  });
  it("gera uma única página para duas tabelas da mesma aba e páginas separadas para abas diferentes", async () => {
    const same = await spreadsheetDocumentPDF([{ sheet: table("A"), columns: [0, 1], group: 0 }, { sheet: table("B"), columns: [0, 1], group: 0 }], defaultSpreadsheetOptions);
    expect(same.pages).toBe(1);
    const apart = await spreadsheetDocumentPDF([{ sheet: table("A"), columns: [0, 1], group: 0 }, { sheet: table("B"), columns: [0, 1], group: 1 }], defaultSpreadsheetOptions);
    expect(apart.pages).toBe(2);
  });
});
