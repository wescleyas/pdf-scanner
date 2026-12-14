import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFReader } from "@/components/scanner/PDFReader";

vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "worker-test" }));
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({
    destroy: vi.fn(),
    promise: Promise.resolve({
      numPages: 3,
      getPage: async () => ({
        rotate: 0,
        getViewport: ({ scale, rotation = 0 }: { scale: number; rotation?: number }) => {
          const sideways = rotation % 180 === 90;
          return { width: (sideways ? 800 : 600) * scale, height: (sideways ? 600 : 800) * scale };
        },
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
      }),
    }),
  }),
}));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe(element: HTMLElement) {
      Object.defineProperty(element, "clientWidth", { value: 600, configurable: true });
      Object.defineProperty(element, "clientHeight", { value: 800, configurable: true });
    }
    disconnect() {}
  });
  HTMLElement.prototype.scrollTo = vi.fn();
  try { window.localStorage.clear(); } catch { /* jsdom sem storage neste runtime */ }
});
afterEach(() => {
  vi.clearAllMocks();
});

async function openReader(onBack = vi.fn()) {
  const file = new File(["pdf"], "Leitura.pdf", { type: "application/pdf" });
  Object.defineProperty(file, "arrayBuffer", { value: async () => new ArrayBuffer(0) });
  render(<PDFReader initialFile={file} viewerOnly onBack={onBack} />);
  await waitFor(() => expect(screen.getByTitle("Ir para a página")).toHaveTextContent("1"));
  return onBack;
}

describe("Leitor de PDF", () => {
  it("abre o documento com nome, contagem de páginas e páginas renderizadas", async () => {
    await openReader();
    expect(screen.getByText("Leitura.pdf")).toBeInTheDocument();
    expect(screen.getByText(/3 páginas/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Página 1 do PDF")).toBeInTheDocument());
    expect(screen.getByLabelText("Página 2 do PDF")).toBeInTheDocument();
  });

  it("aumenta e diminui o zoom sem perder a proporção da página", async () => {
    await openReader();
    const initial = await waitFor(() => {
      const width = Number.parseFloat(screen.getByLabelText("Página 1 do PDF").style.width);
      expect(width).toBeGreaterThan(0);
      return width;
    });
    fireEvent.click(screen.getByRole("button", { name: "Aumentar zoom" }));
    expect(screen.getByRole("button", { name: "Redefinir zoom para 100%" })).toHaveTextContent("125%");
    await waitFor(() => {
      expect(Number.parseFloat(screen.getByLabelText("Página 1 do PDF").style.width)).toBeGreaterThan(initial);
    });
    fireEvent.click(screen.getByRole("button", { name: "Diminuir zoom" }));
    expect(screen.getByRole("button", { name: "Redefinir zoom para 100%" })).toHaveTextContent("100%");
    await waitFor(() => {
      expect(Number.parseFloat(screen.getByLabelText("Página 1 do PDF").style.width)).toBe(initial);
    });
  });

  it("troca de página pelos botões inferiores", async () => {
    await openReader();
    const next = screen.getAllByRole("button", { name: "Próxima página" }).at(-1)!;
    fireEvent.click(next);
    await waitFor(() => expect(screen.getByTitle("Ir para a página")).toHaveTextContent("2"));
    fireEvent.click(screen.getAllByRole("button", { name: "Página anterior" }).at(-1)!);
    await waitFor(() => expect(screen.getByTitle("Ir para a página")).toHaveTextContent("1"));
  });

  it("salta direto para uma página digitada", async () => {
    await openReader();
    fireEvent.click(screen.getByTitle("Ir para a página"));
    const input = screen.getByLabelText("Ir para a página");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(screen.getByTitle("Ir para a página")).toHaveTextContent("3"));
  });

  it("gira a visualização e ajusta a página inteira", async () => {
    await openReader();
    const before = Number.parseFloat(screen.getByLabelText("Página 1 do PDF").style.height);
    fireEvent.click(screen.getByRole("button", { name: "Ajustar página inteira" }));
    fireEvent.click(screen.getByRole("button", { name: "Girar visualização" }));
    await waitFor(() => {
      const after = Number.parseFloat(screen.getByLabelText("Página 1 do PDF").style.height);
      expect(after).not.toBe(before);
    });
  });

  it("fecha o leitor pela seta", async () => {
    const onBack = await openReader();
    fireEvent.click(screen.getByRole("button", { name: "Fechar PDF" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
