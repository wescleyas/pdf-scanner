import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";

vi.mock("@/pages/scan", () => ({ ScanPage: () => <div>tela de escanear</div> }));
vi.mock("@/pages/files", () => ({ FilesPage: () => <div>tela de arquivos</div> }));
vi.mock("@/pages/tools", () => ({ ToolsPage: () => <div>tela de ferramentas</div> }));

afterEach(() => cleanup());

describe("Navegação do app", () => {
  it("abre a tela inicial em /", async () => {
    window.history.replaceState({}, "", "/");
    render(<App />);
    expect(await screen.findByText("tela de escanear")).toBeInTheDocument();
  });

  it("mantém /historico funcionando como a biblioteca de arquivos", async () => {
    window.history.replaceState({}, "", "/historico");
    render(<App />);
    expect(await screen.findByText("tela de arquivos")).toBeInTheDocument();
  });

  it("abre Ferramentas e mostra a página certa", async () => {
    window.history.replaceState({}, "", "/ferramentas");
    render(<App />);
    expect(await screen.findByText("tela de ferramentas")).toBeInTheDocument();
  });

  it("mostra a página de não encontrado em endereços desconhecidos", async () => {
    window.history.replaceState({}, "", "/nao-existe");
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Página não encontrada" })).toBeInTheDocument();
  });
});
