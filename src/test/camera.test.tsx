import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraCapture } from "@/components/scanner/Camera";

vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Permissão da câmera", () => {
  it("orienta a permissão e permite tentar novamente sem fechar a câmera", async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException("Negado", "NotAllowedError"));
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
    render(<CameraCapture onCapture={vi.fn()} onClose={vi.fn()} onImport={vi.fn()} />);
    expect(await screen.findByText(/cadeado do navegador/i)).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText(/cadeado do navegador/i)).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });
  it("foto 3x4 usa Tirar foto e não mostra modos de páginas", () => {
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: vi.fn(() => new Promise(() => {})) }, configurable: true });
    render(<CameraCapture single onCapture={vi.fn()} onClose={vi.fn()} onImport={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Tirar foto" })).toBeInTheDocument();
    expect(screen.getByText("Tirar foto")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Página única" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Várias páginas" })).not.toBeInTheDocument();
  });
});
