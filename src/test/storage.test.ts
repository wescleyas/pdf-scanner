import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadPDF, OPEN_DOWNLOAD_EVENT } from "@/lib/scanner/storage";

const notify = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: notify }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); notify.mockReset(); });

describe("Nomes dos downloads", () => {
  it("preserva o nome salvo sem prefixos e abre exatamente o arquivo baixado", () => {
    vi.useFakeTimers();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:pdf", revokeObjectURL: vi.fn() });
    let downloaded = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { downloaded = this.download; });
    const dispatch = vi.spyOn(window, "dispatchEvent");
    downloadPDF(new Blob(["PDF"], { type: "application/pdf" }), "Contrato de aluguel");
    expect(downloaded).toBe("Contrato de aluguel.pdf");
    const options = notify.mock.calls[0]?.[1] as { action: { onClick: () => void } } | undefined;
    expect(options).toBeDefined();
    options?.action.onClick();
    const event = dispatch.mock.calls[0]?.[0] as CustomEvent<File> | undefined;
    expect(event?.type).toBe(OPEN_DOWNLOAD_EVENT);
    expect(event?.detail.name).toBe("Contrato de aluguel.pdf");
  });
  it("não duplica a extensão de um PDF já nomeado", () => {
    vi.useFakeTimers();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:pdf", revokeObjectURL: vi.fn() });
    let downloaded = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { downloaded = this.download; });
    downloadPDF(new Blob(["PDF"]), "Recibo.PDF");
    expect(downloaded).toBe("Recibo.pdf");
  });
});