import { afterEach, describe, expect, it, vi } from "vitest";
import { imagePendingDeletion, saveImage, scheduleImageDeletion } from "@/lib/media/image-storage";
const mocks = vi.hoisted(() => ({ put: vi.fn(), delete: vi.fn().mockResolvedValue(undefined), toast: vi.fn() }));
vi.mock("idb", () => ({ openDB: vi.fn(async () => ({ put: mocks.put, delete: mocks.delete })) }));
vi.mock("sonner", () => ({ toast: Object.assign(mocks.toast, { error: vi.fn() }) }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });
const image = { id: "foto", name: "Minha foto.webp", created: 1, width: 1200, height: 800, blob: new Blob(["local"], { type: "image/webp" }) };
describe("Imagens em Arquivos", () => {
  it("salva o blob original gerado e o nome escolhido no armazenamento local", async () => {
    await saveImage(image);
    expect(mocks.put).toHaveBeenCalledWith("images", image);
    expect(mocks.put.mock.calls[0]?.[1].blob).toBe(image.blob);
  });
  it("aguarda dois segundos antes de excluir", async () => {
    vi.useFakeTimers(); scheduleImageDeletion(image);
    expect(imagePendingDeletion("foto")).toBe(true);
    await vi.advanceTimersByTimeAsync(1999); expect(mocks.delete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); expect(mocks.delete).toHaveBeenCalledWith("images", "foto");
    expect(imagePendingDeletion("foto")).toBe(false);
  });
  it("Desfazer preserva a imagem", async () => {
    vi.useFakeTimers(); scheduleImageDeletion(image);
    const options = mocks.toast.mock.calls[0]?.[1] as { action: { onClick: () => void } } | undefined;
    expect(options).toBeDefined(); options?.action.onClick();
    await vi.advanceTimersByTimeAsync(2000); expect(mocks.delete).not.toHaveBeenCalled();
    expect(imagePendingDeletion("foto")).toBe(false);
  });
});