import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/lib/scanner/spreadsheet", async (original) => ({
  ...(await original<typeof import("@/lib/scanner/spreadsheet")>()),
  readSpreadsheet: async () => [{ name: "Dados", headers: ["Produto", "Qtd"], rows: [["Caneta", "2"]] }],
  spreadsheetDocumentPDF: mocks.generate,
}));
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: () => undefined }));
vi.mock("@/components/scanner/PDFReader", () => ({
  PDFReader: ({ onBack }: { onBack: () => void }) => <button onClick={onBack}>Fechar leitura de teste</button>,
}));
import { SpreadsheetTool } from "@/components/scanner/SpreadsheetTool";

beforeEach(() => {
  mocks.generate.mockReset();
  mocks.generate.mockResolvedValue({ blob: new Blob(["PDF"], { type: "application/pdf" }), pages: 1 });
});

describe("Reutilização local do PDF da planilha", () => {
  it("reutiliza a mesma seleção e recalcula quando as opções ou colunas mudam", { timeout: 30000 }, async () => {
    render(<SpreadsheetTool onBack={() => undefined} onSaved={() => undefined} />);
    fireEvent.change(screen.getByLabelText("Selecionar planilha"), { target: { files: [new File(["x"], "dados.xlsx")] } });
    await screen.findByLabelText("Coluna Produto");
    const preview = async () => {
      fireEvent.click(screen.getByRole("button", { name: "Ver prévia" }));
      fireEvent.click(await screen.findByRole("button", { name: "Fechar leitura de teste" }, { timeout: 5000 }));
    };
    await preview();
    await preview();
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText("Numeração"));
    await preview();
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    expect(mocks.generate.mock.calls[1]?.[1]).toMatchObject({ numbering: true });
    fireEvent.click(screen.getByLabelText("Coluna Qtd"));
    await preview();
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(3));
    expect(mocks.generate.mock.calls[2]?.[0]).toMatchObject([{ columns: [0] }]);
  });
});