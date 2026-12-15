import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ generate: vi.fn(), create: vi.fn(), downloadImages: vi.fn(), downloadOutput: vi.fn(), downloadPDF: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/scanner/spreadsheet", async (original) => ({
  ...(await original<typeof import("@/lib/scanner/spreadsheet")>()),
  readSpreadsheet: async () => [{ name: "Dados", headers: ["Produto", "Qtd"], rows: [["Caneta", "2"]] }],
  spreadsheetDocumentPDF: mocks.generate,
}));
vi.mock("@/lib/scanner/spreadsheet-images", () => ({
  createSpreadsheetImages: mocks.create,
  downloadSpreadsheetImages: mocks.downloadImages,
  downloadSpreadsheetImageOutput: mocks.downloadOutput,
  preloadSpreadsheetImages: async () => [],
}));
vi.mock("@/lib/scanner/storage", () => ({ downloadPDF: mocks.downloadPDF, saveDocument: mocks.save }));
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: () => undefined }));
import { SpreadsheetTool } from "@/components/scanner/SpreadsheetTool";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.generate.mockResolvedValue({ blob: new Blob(["PDF"], { type: "application/pdf" }), pages: 1 });
  mocks.create.mockResolvedValue({ images: [{ blob: new Blob(["PNG"], { type: "image/png" }), name: "pagina.png" }] });
  mocks.downloadImages.mockResolvedValue(1);
  mocks.downloadOutput.mockReturnValue(1);
  mocks.save.mockResolvedValue(undefined);
});

async function open() {
  render(<SpreadsheetTool onBack={() => undefined} onSaved={() => undefined} />);
  fireEvent.change(screen.getByLabelText("Selecionar planilha"), { target: { files: [new File(["x"], "dados.xlsx")] } });
  await screen.findByLabelText("Coluna Produto");
}

describe("Exportação da planilha", () => {
  it("Baixar PDF só baixa; não gera imagem nem salva em Arquivos", { timeout: 20000 }, async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(mocks.downloadPDF).toHaveBeenCalledWith(expect.any(Blob), "dados"));
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("Baixar começa a preparar o PDF antes da escolha do formato e não o gera de novo", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    await screen.findByRole("dialog");
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(mocks.downloadPDF).toHaveBeenCalledTimes(1));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
  it("Baixar imagem gera somente o PNG e o mantém solto", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Baixar imagem" }));
    await waitFor(() => expect(mocks.downloadOutput).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith(expect.any(Blob), "dados", expect.any(Function));
    expect(mocks.downloadImages).not.toHaveBeenCalled();
  });
  it("Salvar fica antes de Baixar, guarda o PDF em Arquivos sem baixar e não duplica", async () => {
    await open();
    const actions = within(screen.getByRole("group", { name: "Prévia e exportação" })).getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(actions).toEqual(["Ver prévia", "Salvar", "Baixar"]);
    expect(screen.queryByRole("button", { name: "Compartilhar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0]?.[0]).toMatchObject({ name: "dados", folder: "Excel para PDF" });
    expect(mocks.downloadPDF).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await screen.findByText("Este PDF já está salvo em Arquivos.");
    expect(mocks.save).toHaveBeenCalledTimes(1);
  });
  it("o nome digitado só dá nome ao arquivo: não entra no documento nem refaz o PDF", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar" })).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Nome do arquivo"), { target: { value: "Inventário" } });
    fireEvent.click(screen.getByRole("button", { name: "Baixar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(mocks.downloadPDF).toHaveBeenCalledWith(expect.any(Blob), "Inventário"));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.generate.mock.calls[0]?.[1]).not.toHaveProperty("title");
  });
  it("Centralizar tem Horizontal e Vertical desmarcadas por padrão, sem lista suspensa", async () => {
    await open();
    const fit = screen.getByRole("region", { name: "Ajuste de página" });
    expect(within(fit).getAllByRole("combobox").map((box) => box.getAttribute("aria-label"))).toEqual(["Orientação", "Margem"]);
    const center = within(fit).getByRole("group", { name: "Centralizar" });
    expect(within(center).getByRole("checkbox", { name: "Horizontal" })).toHaveAttribute("aria-checked", "false");
    expect(within(center).getByRole("checkbox", { name: "Vertical" })).toHaveAttribute("aria-checked", "false");
    expect(within(fit).queryByLabelText("Papel")).toBeNull();
  });
  it("Horizontal e Vertical podem ser marcadas juntas e desmarcadas separadamente", async () => {
    await open();
    const horizontal = screen.getByRole("checkbox", { name: "Horizontal" });
    const vertical = screen.getByRole("checkbox", { name: "Vertical" });
    fireEvent.click(horizontal);
    fireEvent.click(vertical);
    expect(horizontal).toHaveAttribute("aria-checked", "true");
    expect(vertical).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    expect(mocks.generate.mock.calls[0]?.[1]).toMatchObject({ centerH: true, centerV: true });
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled());
    fireEvent.click(horizontal);
    expect(horizontal).toHaveAttribute("aria-checked", "false");
    expect(vertical).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(2));
    expect(mocks.generate.mock.calls[1]?.[1]).toMatchObject({ centerH: false, centerV: true });
  });
});
