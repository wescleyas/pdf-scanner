// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { defaultSpreadsheetOptions, readSpreadsheet, spreadsheetDocumentPDF, spreadsheetTables, selectSpreadsheetColumns, selectSpreadsheetTable, spreadsheetPDF, type SpreadsheetSheet } from "@/lib/scanner/spreadsheet";

const sheet: SpreadsheetSheet = { name: "Vendas", headers: ["Produto", "Qtd", "Valor"], rows: [["Caderno", "2", "25,00"], ["", "", ""], ["Caneta", "3", "6,00"]] };
describe("Excel para PDF local", () => {
  for (const format of ["xlsx", "xls"] as const) it(`lê .${format}, abas e valores formatados`, async () => {
    const workbook = XLSX.utils.book_new();
    const data = XLSX.utils.aoa_to_sheet([sheet.headers, ...sheet.rows]);
    XLSX.utils.book_append_sheet(workbook, data, "Vendas");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Nome"], ["Álvaro"]]), "Equipe");
    const file = new File([XLSX.write(workbook, { type: "array", bookType: format === "xls" ? "biff8" : "xlsx" })], `vendas.${format}`);
    const result = await readSpreadsheet(file);
    expect(result.map((item) => item.name)).toEqual(["Vendas", "Equipe"]);
    expect(result[0]?.rows).toEqual(sheet.rows);
    expect(result[1]?.rows).toEqual([["Álvaro"]]);
  });
  it("lê CSV UTF-8 com ponto e vírgula e preserva zeros à esquerda", async () => {
    const result = await readSpreadsheet(new File(["Nome;Código\nÁlvaro;001\nBernardo;002"], "nomes.csv"));
    expect(result[0]?.headers).toEqual(["Nome", "Código"]);
    expect(result[0]?.rows).toEqual([["Álvaro", "001"], ["Bernardo", "002"]]);
  });
  it("seleciona e reordena colunas sem exportar as desmarcadas", () => {
    expect(selectSpreadsheetColumns(sheet, [2, 0], false)).toEqual({ headers: ["Valor", "Produto"], rows: [["25,00", "Caderno"], ["", ""], ["6,00", "Caneta"]] });
  });
  it("Sem vazios remove somente as linhas vazias nas colunas selecionadas", () => {
    expect(selectSpreadsheetColumns(sheet, [0], true).rows).toEqual([["Caderno"], ["Caneta"]]);
    expect(selectSpreadsheetColumns(sheet, [0], false).rows).toHaveLength(3);
  });
  it("encaixa uma tabela pequena em uma página A4 sem quebra horizontal", async () => {
    const result = await spreadsheetPDF(sheet, [2, 0], defaultSpreadsheetOptions);
    const pdf = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(result.pages).toBe(1);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28);
    const text = await result.blob.text();
    expect(text).toContain("(Valor)"); expect(text).toContain("(Produto)");
    expect(text).not.toContain("(Qtd)");
  });
  it("mantém todas as colunas e repete o cabeçalho e numeração em páginas seguintes", async () => {
    const large = { ...sheet, rows: Array.from({ length: 160 }, (_, i) => [`Produto ${i}`, "2", "25,00"]) };
    const result = await spreadsheetPDF(large, [0, 1, 2], { ...defaultSpreadsheetOptions, numbering: true });
    const text = await result.blob.text();
    expect(result.pages).toBeGreaterThan(1);
    expect(text.match(/\(Produto\)/g)).toHaveLength(result.pages);
    expect(text.match(/\(Qtd\)/g)).toHaveLength(result.pages);
    expect(text.match(/\(Valor\)/g)).toHaveLength(result.pages);
    expect(text).toContain(`(${result.pages} / ${result.pages})`);
    expect(text).toContain("(Produto 159)");
  });
  it("aplica Carta e Paisagem e permite desativar a numeração", async () => {
    const result = await spreadsheetPDF(sheet, [0, 1], { ...defaultSpreadsheetOptions, paper: "letter", orientation: "landscape", numbering: false });
    const pdf = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(pdf.getPage(0).getSize()).toEqual({ width: 792, height: 612 });
    expect(await result.blob.text()).toContain("(Produto)");
    expect(await result.blob.text()).not.toContain("(1 / 1)");
  });
  it("preserva cores, fontes, bordas, larguras e alturas do XLSX", async () => {
    const workbook = new ExcelJS.Workbook();
    const source = workbook.addWorksheet("Formatada");
    source.addRow(["Produto", "Qtd", "Valor"]);
    source.addRow(["Caderno", 2, 25]);
    source.getCell("A1").font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
    source.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0070C0" } };
    source.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };
    source.getCell("A1").border = { bottom: { style: "thin", color: { argb: "FFFF0000" } } };
    source.getColumn(1).width = 24;
    source.getColumn(2).width = 10;
    source.getRow(1).height = 30;
    const bytes = await workbook.xlsx.writeBuffer();
    const file = new File([bytes], "formatada.xlsx");
    const result = await readSpreadsheet(file);
    expect(result[0]?.visual?.formats[0]?.[0]).toMatchObject({
      fillColor: [0, 112, 192], textColor: [255, 255, 255], bold: true,
      fontSize: 14, halign: "center", valign: "middle",
      lineColor: [255, 0, 0], lineWidth: { top: 0, right: 0, bottom: 0.4, left: 0 },
    });
    expect(result[0]?.visual?.columnWidths.slice(0, 2)).toEqual([24, 10]);
    expect(result[0]?.visual?.rowHeights[0]).toBe(30);
  });
  it("mantém mesclas ao selecionar e exportar as colunas correspondentes", async () => {
    const workbook = new ExcelJS.Workbook();
    const source = workbook.addWorksheet("Mesclada");
    source.addRow(["Produto", "Qtd", "Valor"]);
    source.addRow(["Caderno", 2, 25]);
    source.addRow(["", 3, 6]);
    source.mergeCells("A2:A3");
    const file = new File([await workbook.xlsx.writeBuffer()], "mesclada.xlsx");
    const result = await readSpreadsheet(file);
    const table = selectSpreadsheetTable(result[0]!, [0, 1, 2], false);
    expect(table.body[0]?.[0]).toMatchObject({ content: "Caderno", rowSpan: 2, colSpan: 1 });
    expect(table.body[1]?.[0]?.covered).toBe(true);
    const pdf = await spreadsheetPDF(result[0]!, [0, 1, 2], { ...defaultSpreadsheetOptions, skipEmpty: false });
    expect(pdf.pages).toBe(1);
    expect((await pdf.blob.text()).match(/\(Caderno\)/g)).toHaveLength(1);
  });
  const multi: SpreadsheetSheet = { name: "Resumo", headers: ["Produto", "Qtd", "Coluna C", "Cidade"], rows: [
    ["Caderno", "2", "", "Recife"], ["", "", "", ""], ["Caneta", "3", "", ""], ["", "", "", ""], ["Mês", "Total", "Meta", ""], ["Jan", "10", "12", ""],
  ] };
  it("separa as tabelas de uma aba por linhas e colunas em branco", () => {
    const tables = spreadsheetTables(multi);
    expect(tables.map((table) => table.name)).toEqual(["Tabela 1", "Tabela 2", "Tabela 3"]);
    expect(tables[0]).toMatchObject({ headers: ["Produto", "Qtd"], rows: [["Caderno", "2"], ["", ""], ["Caneta", "3"]] });
    expect(tables[1]).toMatchObject({ headers: ["Cidade"], rows: [["Recife"]] });
    expect(tables[2]).toMatchObject({ headers: ["Mês", "Total", "Meta"], rows: [["Jan", "10", "12"]] });
  });
  it("mantém uma aba com uma única tabela inteira, mesmo com linhas vazias entre os dados", () => {
    expect(spreadsheetTables(sheet)).toEqual([sheet]);
  });
  it("exporta só as colunas marcadas de cada tabela, sem as tabelas desmarcadas", async () => {
    const [first, second, third] = spreadsheetTables(multi);
    const result = await spreadsheetDocumentPDF([
      { sheet: first!, columns: [0], heading: "Resumo - Tabela 1" },
      { sheet: second!, columns: [], heading: "Resumo - Tabela 2" },
      { sheet: third!, columns: [2, 0], heading: "Resumo - Tabela 3" },
    ], { ...defaultSpreadsheetOptions, headings: true });
    const text = await result.blob.text();
    expect(result.pages).toBe(1);
    for (const kept of ["(Produto)", "(Meta)", "(Jan)", "(Resumo - Tabela 3)"]) expect(text).toContain(kept);
    for (const dropped of ["(Qtd)", "(Cidade)", "(Recife)", "(Total)", "(Resumo - Tabela 2)"]) expect(text).not.toContain(dropped);
  });
  it("não exporta nenhuma coluna nem reduz a fonte para colunas impossíveis de encaixar", async () => {
    await expect(spreadsheetPDF(sheet, [], defaultSpreadsheetOptions)).rejects.toThrow("Marque");
    const wide = { name: "Larga", headers: Array.from({ length: 40 }, (_, i) => `C${i}`), rows: [] };
    await expect(spreadsheetPDF(wide, wide.headers.map((_, i) => i), defaultSpreadsheetOptions)).rejects.toThrow("Colunas demais");
  });
});
describe("Reconhecimento de tabelas por dados e formatação", () => {
  const bold = { bold: true };
  const border = { lineWidth: { top: 0.4, right: 0.4, bottom: 0.4, left: 0.4 } };
  it("trata título e subtítulo mesclados como título e usa a linha seguinte como colunas", async () => {
    const report: SpreadsheetSheet = {
      name: "Plan1", headers: ["Relatorio de vendas", "Coluna B", "Coluna C"],
      rows: [["Janeiro de 2026", "", ""], ["Produto", "Qtd", "Valor"], ["Caderno", "2", "25,00"], ["Caneta", "3", "6,00"]],
      merges: [{ row: 0, col: 0, rowSpan: 1, colSpan: 3 }, { row: 1, col: 0, rowSpan: 1, colSpan: 3 }],
    };
    const tables = spreadsheetTables(report);
    expect(tables).toHaveLength(1);
    expect(tables[0]?.titles?.map((line) => line.text)).toEqual(["Relatorio de vendas", "Janeiro de 2026"]);
    expect(tables[0]).toMatchObject({ name: "Relatorio de vendas", headers: ["Produto", "Qtd", "Valor"], rows: [["Caderno", "2", "25,00"], ["Caneta", "3", "6,00"]] });
    const text = await (await spreadsheetPDF(tables[0]!, [0, 2], defaultSpreadsheetOptions)).blob.text();
    for (const kept of ["(Relatorio de vendas)", "(Janeiro de 2026)", "(Produto)", "(Valor)"]) expect(text).toContain(kept);
    expect(text).not.toContain("(Qtd)");
  });
  it("junta ao título a tabela que vem depois de uma linha em branco, e o total logo abaixo", () => {
    const tables = spreadsheetTables({ name: "Plan1", headers: ["Estoque", "Coluna B", "Coluna C"], rows: [
      ["", "", ""], ["Item", "Qtd", "Local"], ["Parafuso", "10", "A1"], ["", "", ""], ["Total", "10", ""],
    ] });
    expect(tables).toHaveLength(1);
    expect(tables[0]).toMatchObject({ titles: [{ text: "Estoque" }], headers: ["Item", "Qtd", "Local"], rows: [["Parafuso", "10", "A1"], ["", "", ""], ["Total", "10", ""]] });
  });
  it("mantém separadas duas tabelas com cabeçalho próprio, mesmo com uma só linha em branco entre elas", () => {
    const tables = spreadsheetTables({ name: "Plan1", headers: ["Produto", "Qtd", "Valor"], rows: [
      ["Caderno", "2", "25,00"], ["", "", ""], ["Mês", "Total", ""], ["Jan", "10", ""],
    ] });
    expect(tables.map((table) => table.headers)).toEqual([["Produto", "Qtd", "Valor"], ["Mês", "Total"]]);
  });
  it("usa bordas e cores para manter juntas as células vazias de uma mesma tabela", () => {
    const rows = [["Caderno", "2", "ok"], ["", "", ""], ["Lápis", "sem estoque", "repor"]];
    const plain: SpreadsheetSheet = { name: "Plan1", headers: ["Produto", "Situação", "Ação"], rows };
    expect(spreadsheetTables(plain)).toHaveLength(2);
    const line = [border, border, border];
    const formatted: SpreadsheetSheet = { ...plain, visual: { formats: [[bold, bold, bold], line, line, line], columnWidths: [20, 20, 20], rowHeights: [15, 15, 15, 15], hasImages: false } };
    expect(spreadsheetTables(formatted)).toEqual([formatted]);
  });
  it("mantém a tabela nomeada do Excel inteira e une as informações relacionadas a ela", () => {
    const named: SpreadsheetSheet = {
      name: "Plan1", headers: ["Cliente:", "ACME", "Coluna C"],
      rows: [["", "", ""], ["Item", "Qtd", "Valor"], ["Mesa", "1", "300"], ["", "", ""], ["Cadeira", "sem preço", ""], ["", "", ""], ["Observação: valores sem frete", "", ""]],
      visual: { formats: [], columnWidths: [], rowHeights: [], hasImages: false, tables: [{ row: 2, col: 0, rowSpan: 4, colSpan: 3 }] },
    };
    const tables = spreadsheetTables(named);
    expect(tables).toHaveLength(1);
    expect(tables[0]).toMatchObject({ titles: [{ text: "Cliente: ACME" }], headers: ["Item", "Qtd", "Valor"] });
    expect(tables[0]?.rows.at(-1)?.[0]).toBe("Observação: valores sem frete");
  });
  it("nomeia as colunas de um cabeçalho agrupado sem mudar o que é impresso", () => {
    const tables = spreadsheetTables({ name: "Plan1", headers: ["Produto", "Vendas", "Coluna C"], rows: [["", "Jan", "Fev"], ["Caderno", "2", "3"]], merges: [{ row: 0, col: 1, rowSpan: 1, colSpan: 2 }] });
    expect(tables[0]?.labels).toEqual(["Produto", "Vendas · Jan", "Vendas · Fev"]);
    expect(tables[0]?.headers).toEqual(["Produto", "Vendas", "Coluna C"]);
  });
  it("lê do XLSX o intervalo da tabela nomeada", async () => {
    const workbook = new ExcelJS.Workbook();
    const source = workbook.addWorksheet("Dados");
    source.getCell("A1").value = "Relatório";
    source.addTable({ name: "Vendas", ref: "A3", headerRow: true, columns: [{ name: "Produto" }, { name: "Qtd" }], rows: [["Caderno", 2], ["Caneta", 3]] });
    const result = await readSpreadsheet(new File([await workbook.xlsx.writeBuffer()], "nomeada.xlsx"));
    expect(result[0]?.visual?.tables).toEqual([{ row: 2, col: 0, rowSpan: 3, colSpan: 2 }]);
    expect(spreadsheetTables(result[0]!)[0]).toMatchObject({ titles: [{ text: "Relatório" }], headers: ["Produto", "Qtd"] });
  });
  it("lê o rótulo completo mesmo com espaços sobrando depois do texto", async () => {
    const workbook = new ExcelJS.Workbook();
    const source = workbook.addWorksheet("Dados");
    source.mergeCells("A1:B1");
    source.getCell("A1").value = `META PARA O DIA${" ".repeat(600)}`;
    source.getCell("C1").value = "02/12";
    source.addRow(["Data", "Nome", "Peso"]);
    source.addRow(["30/11", "Exemplo", 1]);
    const result = await readSpreadsheet(new File([await workbook.xlsx.writeBuffer()], "meta.xlsx"));
    expect(result[0]?.headers.slice(0, 3)).toEqual(["META PARA O DIA", "Coluna B", "02/12"]);
  });
  async function reportFixture() {
    // Synthetic values only: reproduces the uploaded report's geometry, never patient data.
    const workbook = new ExcelJS.Workbook();
    const source = workbook.addWorksheet("DR. MARCEL");
    source.mergeCells("C17:AK19");
    source.getCell("C17").value = "Cabeçalho compartilhado";
    for (const start of [3, 21]) {
      for (let r = 21; r <= 103; r++) for (let c = start; c <= start + 16; c++) {
        source.getCell(r, c).border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
        if (r >= 24) source.getCell(r, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00B0F0" } };
      }
      source.mergeCells(21, start, 21, start + 7);
      source.mergeCells(21, start + 8, 21, start + 15);
      source.mergeCells(22, start, 22, start + 15);
      source.mergeCells(21, start + 16, 23, start + 16);
      source.getCell(21, start).value = "META PARA O DIA";
      source.getCell(21, start + 8).value = "02/12/2026";
      source.getCell(22, start).value = "(80 LAUDOS RX)";
      source.getCell(21, start + 16).value = "DATA DO LAUDO";
      source.mergeCells(23, start + 1, 23, start + 6);
      source.mergeCells(23, start + 10, 23, start + 14);
      for (const [offset, value] of [[0, "DATA"], [1, "NOME"], [7, "TC"], [8, "RM"], [9, "RX"], [10, "ESPECIALIDADE"], [15, "PESO"]] as const) source.getCell(23, start + offset).value = value;
      for (const r of [24, 80]) {
        source.mergeCells(r, start + 1, r, start + 6);
        source.mergeCells(r, start + 10, r, start + 14);
        source.getCell(r, start).value = "01/12/2026";
        source.getCell(r, start + 1).value = `Registro ${r}`;
        source.getCell(r, start + 9).value = "X";
        source.getCell(r, start + 10).value = "Exame de teste";
        source.getCell(r, start + 15).value = 1;
      }
      source.getCell(104, start + 14).value = "TOTAL";
      source.getCell(104, start + 15).value = 80;
    }
    const [read] = await readSpreadsheet(new File([await workbook.xlsx.writeBuffer()], "controle.xlsx"));
    if (!read) throw new Error("Fixture vazia");
    return spreadsheetTables(read);
  }
  it("reconhece C21:S104 completo, sem uni-lo à tabela ao lado nem cortar vazios formatados antes do total", async () => {
    const tables = await reportFixture();
    expect(tables.map((table) => table.range)).toContain("C21:S104");
    expect(tables.map((table) => table.range)).toContain("U21:AK104");
    const table = tables.find((item) => item.range === "C21:S104");
    expect(table?.headers).toHaveLength(17);
    expect(table?.headerRows).toHaveLength(3);
    expect(table?.rows).toHaveLength(81);
    expect(table?.rows.at(-1)?.slice(14, 16)).toEqual(["TOTAL", "80"]);
    expect(table?.headers.at(-1)).toBe("DATA DO LAUDO");
    expect(table?.labels?.[1]).toBe("NOME (1)");
  });
  it("exporta todas as informações internas e mesclas do cabeçalho de C21:S104 sem incluir tabelas desmarcadas", async () => {
    const tables = await reportFixture();
    const table = tables.find((item) => item.range === "C21:S104");
    if (!table) throw new Error("Tabela não reconhecida");
    const columns = table.headers.map((_, i) => i);
    const selection = selectSpreadsheetTable(table, columns, true);
    expect(selection.headRows[0]?.[16]).toMatchObject({ content: "DATA DO LAUDO", rowSpan: 3 });
    expect(selection.headRows[0]?.[0]?.colSpan).toBe(8);
    expect(selection.headRows[0]?.[8]).toMatchObject({ content: "02/12/2026", colSpan: 8 });
    const pdf = await spreadsheetDocumentPDF([{ sheet: table, columns }], defaultSpreadsheetOptions);
    const text = await pdf.blob.text();
    const printed = [...text.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((match) => (match[1] ?? "").replace(/\\([()\\])/g, "$1")).join("").replace(/\s/g, "");
    for (const value of ["META PARA O DIA", "02/12/2026", "80 LAUDOS RX", "DATA DO LAUDO", "Registro 80", "TOTAL"]) expect(printed).toContain(value.replace(/\s/g, ""));
    expect(text).not.toContain("Cabeçalho compartilhado");
    expect(text).not.toContain("Coluna");
  });
});
