import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ detect: vi.fn(), crop: vi.fn(), process: vi.fn() }));
vi.mock("@/hooks/use-back-button", () => ({ useBackButton: vi.fn() }));
vi.mock("@/lib/scanner/vision", () => ({ detectCorners: mocks.detect, perspectiveCrop: mocks.crop }));
vi.mock("@/lib/scanner/document", () => ({ processImage: mocks.process }));
import { CropEditor } from "@/components/scanner/CropEditor";
const corners = [{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }];
describe("Bordas e perspectiva", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.detect.mockResolvedValue(corners);
    mocks.crop.mockResolvedValue("retificada");
    mocks.process.mockResolvedValue("fonte-girada");
  });
  it("detecta ao abrir e usa os quatro cantos detectados para a prévia sem aplicar", async () => {
    const apply = vi.fn();
    render(<CropEditor source="foto" onClose={vi.fn()} onApply={apply} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Prévia" })).toBeEnabled());
    expect(mocks.detect).toHaveBeenCalledWith("foto");
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    await waitFor(() => expect(mocks.crop).toHaveBeenCalledWith("foto", corners));
    expect(apply).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar recorte" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Aplicar recorte" }));
    await waitFor(() => expect(apply).toHaveBeenCalledWith("retificada", "foto"));
    expect(mocks.crop).toHaveBeenCalledTimes(1);
  });
  it("permite ajustar individualmente cada um dos quatro cantos", async () => {
    render(<CropEditor source="foto" onClose={vi.fn()} onApply={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Prévia" })).toBeEnabled());
    for (let i = 1; i <= 4; i++) fireEvent.keyDown(screen.getByRole("button", { name: `Quina ${i}` }), { key: "ArrowRight", shiftKey: true });
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    await waitFor(() => expect(mocks.crop).toHaveBeenCalledWith("foto", corners.map((p) => ({ ...p, x: p.x + 0.01 }))));
  });
  it("leva a orientação girada de volta à ferramenta", async () => {
    const apply = vi.fn();
    render(<CropEditor source="foto" onClose={vi.fn()} onApply={apply} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Girar" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Girar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar recorte" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Aplicar recorte" }));
    await waitFor(() => expect(apply).toHaveBeenCalledWith("retificada", "fonte-girada"));
  });
  it("mantém o ajuste manual quando não detecta a folha", async () => {
    mocks.detect.mockResolvedValue(null);
    render(<CropEditor source="foto" onClose={vi.fn()} onApply={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar recorte" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Usar imagem inteira" }));
    fireEvent.click(screen.getByRole("button", { name: "Aplicar recorte" }));
    await waitFor(() => expect(mocks.crop).toHaveBeenCalledWith("foto", [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]));
  });
});