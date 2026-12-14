import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { SpreadsheetSheet } from "@/lib/scanner/spreadsheet";

const workbook: SpreadsheetSheet[] = [
  { name: "Vendas", headers: ["Produto", "Qtd"], rows: [["Caderno", "2"]] },
  { name: "Equipe", headers: ["Nome", "Cargo"], rows: [["Ana", "Gerente"]] },
];
let next = workbook;
vi.mock("@/lib/scanner/spreadsheet", async (original) => ({
  ...(await original<typeof import("@/lib/scanner/spreadsheet")>()),
  readSpreadsheet: vi.fn(async () => next),
}));
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: () => undefined }));

async function open(sheets: SpreadsheetSheet[]) {
  next = sheets;
  const { SpreadsheetTool } = await import("@/components/scanner/SpreadsheetTool");
  render(<SpreadsheetTool onBack={() => undefined} onSaved={() => undefined} />);
  fireEvent.change(screen.getByLabelText("Selecionar planilha"), { target: { files: [new File(["x"], "dados.xlsx")] } });
  await waitFor(() => expect(screen.getByText("O que vai para o PDF")).toBeTruthy());
}

describe("Excel para PDF: abas marcadas", () => {
  it("com várias abas, nenhuma começa marcada e nenhuma tabela aparece", async () => {
    await open(workbook);
    expect(screen.getByLabelText("Marcar aba Vendas").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByLabelText("Marcar aba Equipe").getAttribute("aria-checked")).toBe("false");
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect((screen.getByRole("button", { name: "Baixar" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Salvar" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("mostra só as tabelas da aba marcada", async () => {
    await open(workbook);
    fireEvent.click(screen.getByLabelText("Marcar aba Equipe"));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByLabelText("Coluna Cargo")).toBeTruthy();
    expect(screen.queryByLabelText("Coluna Produto")).toBeNull();
    fireEvent.click(screen.getByLabelText("Marcar aba Equipe"));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
  });
  it("planilha com uma única aba já abre com suas tabelas", async () => {
    await open([workbook[0]!]);
    expect(screen.getByLabelText("Coluna Produto")).toBeTruthy();
  });
  it("marca todas, desmarca todas e marca uma tabela sem alterar outra aba", async () => {
    await open([{ name: "Dupla", headers: ["Item", "Qtd"], rows: [["Caneta", "2"], ["", ""], ["Nome", "Total"], ["Lápis", "3"]] }, workbook[1] ?? { name: "Equipe", headers: [], rows: [] }]);
    fireEvent.click(screen.getByLabelText("Marcar aba Equipe"));
    fireEvent.click(screen.getByLabelText("Marcar aba Dupla"));
    const controls = within(screen.getByRole("group", { name: "Selecionar tabelas desta aba" }));
    fireEvent.click(controls.getByRole("button", { name: "Desmarcar todas" }));
    expect(screen.getByLabelText("Marcar Tabela 1").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByLabelText("Marcar Tabela 2").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByLabelText("Marcar aba Equipe").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByLabelText("Marcar Tabela 2"));
    expect(screen.getByLabelText("Marcar Tabela 2").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByLabelText("Marcar Tabela 1").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(controls.getByRole("button", { name: "Marcar todas" }));
    expect(screen.getByLabelText("Marcar Tabela 1").getAttribute("aria-checked")).toBe("true");
  });
});
