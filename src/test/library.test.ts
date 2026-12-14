import { describe, expect, it } from "vitest";
import { filterDocuments, listFolders, listTags, parseTags } from "@/lib/scanner/library";

const docs = [
  { name: "Contrato aluguel", folder: "Juntar PDF", text: "" },
  { name: "Nota", text: "Conta de energia elétrica" },
  { name: "Recibo", folder: "Casa" },
];
describe("Busca e pastas em Arquivos", () => {
  it("busca pelo nome e pelo texto lido, sem diferenciar acentos", () => {
    expect(filterDocuments(docs, "eletrica", null).map((d) => d.name)).toEqual(["Nota"]);
    expect(filterDocuments(docs, "CONTRATO", null).map((d) => d.name)).toEqual(["Contrato aluguel"]);
  });
  it("PDFs sem pasta ficam em Scanner e a pasta filtra a lista", () => {
    expect(listFolders(docs)).toEqual(["Casa", "Juntar PDF", "Scanner"]);
    expect(filterDocuments(docs, "", "Scanner").map((d) => d.name)).toEqual(["Nota"]);
  });
  it("encontra PDFs pelas etiquetas e combina etiquetas com pastas", () => {
    const tagged = [{ name: "Documento", folder: "Casa", tags: ["Saúde", "2026"] }, { name: "Outro", folder: "Trabalho", tags: ["Saúde"] }];
    expect(filterDocuments(tagged, "saude", "Casa", "SAUDE").map((d) => d.name)).toEqual(["Documento"]);
    expect(filterDocuments(tagged, "", "Casa", "Urgente")).toEqual([]);
    expect(filterDocuments(tagged, "trabalho", null).map((d) => d.name)).toEqual(["Outro"]);
  });
  it("organiza etiquetas sem duplicar nomes com acentos ou maiúsculas", () => {
    expect(parseTags(" Saúde, saude, 2026, , Casa ")).toEqual(["Saúde", "2026", "Casa"]);
    expect(listTags([{ tags: ["Casa", "Saúde"] }, { tags: ["saude"] }, {}])).toEqual(["Casa", "Saúde"]);
  });
});
