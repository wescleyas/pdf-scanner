import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFExtraTool } from "@/components/scanner/PDFExtraTools";
import { mergePDFDocuments } from "@/lib/scanner/pdf-tools";
import { saveDocument, downloadPDF, sharePDF } from "@/lib/scanner/storage";
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
vi.mock("@/components/scanner/PDFPageEditor", () => ({ PDFPageEditor: () => null }));
vi.mock("@/components/scanner/PDFReader", () => ({ PDFReader: ({ onBack }: { onBack: () => void }) => <div role="dialog"><button onClick={onBack}>Fechar prévia</button></div> }));
vi.mock("@/lib/scanner/pdf-tools", async (original) => ({ ...await original<typeof import("@/lib/scanner/pdf-tools")>(), countPDFPages: vi.fn(async () => 3), mergePDFDocuments: vi.fn(async () => ({ blob: new Blob(["pdf"], { type: "application/pdf" }), pages: 2 })) }));
vi.mock("@/lib/scanner/storage", () => ({ saveDocument: vi.fn(async () => {}), downloadPDF: vi.fn(), sharePDF: vi.fn(async () => {}) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
async function select() {
 render(<PDFExtraTool tool="split" onSaved={vi.fn()} onBack={vi.fn()} />);
 fireEvent.change(screen.getByLabelText("Selecionar PDF"), { target: { files: [new File(["pdf"], "original.pdf", { type: "application/pdf" })] } });
 await waitFor(() => expect(screen.getByLabelText("Páginas")).toHaveValue("1, 2, 3"));
 fireEvent.change(screen.getByLabelText("Páginas"), { target: { value: "3, 1" } });
 fireEvent.change(screen.getByLabelText("Nome do novo PDF"), { target: { value: "Minha seleção" } });
}
describe("Ações diretas de Dividir PDF", () => {
 it("gera prévia na ordem selecionada sem salvar e preserva campos ao fechar", async () => {
  await select();
  fireEvent.click(screen.getByRole("button", { name: "Ver prévia" }));
  await screen.findByRole("dialog");
  expect(saveDocument).not.toHaveBeenCalled();
  const source = vi.mocked(mergePDFDocuments).mock.calls[0]?.[0][0];
  if (!source || !("pages" in source)) throw new Error("A seleção original deve ser enviada ao gerador.");
  expect(source.pages).toEqual([{ index: 2, rotation: 0 }, { index: 0, rotation: 0 }]);
  fireEvent.click(screen.getByRole("button", { name: "Fechar prévia" }));
  expect(screen.getByLabelText("Páginas")).toHaveValue("3, 1");
  expect(screen.getByLabelText("Nome do novo PDF")).toHaveValue("Minha seleção");
 });
 it("baixa diretamente sem exigir Dividir e reutiliza o resultado salvo", async () => {
  await select();
  fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));
  await waitFor(() => expect(downloadPDF).toHaveBeenCalledWith(expect.any(Blob), "Minha seleção"));
  expect(saveDocument).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
  await waitFor(() => expect(sharePDF).toHaveBeenCalledWith(expect.any(Blob), "Minha seleção"));
  expect(mergePDFDocuments).toHaveBeenCalledTimes(1);
 });
});
