import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportVideo } from "@/lib/media/video";

const mocks = vi.hoisted(() => ({ dispose: vi.fn(), cancel: vi.fn(), init: vi.fn(), duration: vi.fn() }));
vi.mock("mediabunny", () => ({
  Input: class { computeDuration = mocks.duration; dispose = mocks.dispose; },
  ALL_FORMATS: [], BlobSource: class {}, Mp4OutputFormat: class {},
  Output: class { cancel = mocks.cancel; },
  BufferTarget: class { buffer = new ArrayBuffer(4); on() {} },
  Conversion: { init: mocks.init },
}));
beforeEach(() => { vi.clearAllMocks(); mocks.duration.mockResolvedValue(3); mocks.cancel.mockResolvedValue(undefined); });
describe("Exportação local de vídeo", () => {
  it("recodifica apenas o intervalo selecionado e descarta áudio quando solicitado", async () => {
    mocks.init.mockResolvedValue({ isValid: true, execute: vi.fn().mockResolvedValue(undefined), cancel: mocks.cancel });
    const blob = await exportVideo(new Blob(["video"]), 0.5, 2, true, vi.fn(), new AbortController().signal);
    expect(mocks.init).toHaveBeenCalledWith(expect.objectContaining({ trim: { start: 0.5, end: 2 }, copy: false, audio: { discard: true } }));
    expect(blob.type).toBe("video/mp4");
    expect(mocks.dispose).toHaveBeenCalledOnce();
  });
  it("aguarda cancelamento antes de liberar a entrada e não retorna resultado", async () => {
    const abort = new AbortController();
    let release: (() => void) | undefined;
    mocks.cancel.mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));
    mocks.init.mockResolvedValue({ isValid: true, cancel: mocks.cancel, execute: async () => { abort.abort(); throw new Error("cancelado"); } });
    const task = exportVideo(new Blob(["video"]), 0, 2, false, vi.fn(), abort.signal);
    const rejected = expect(task).rejects.toThrow("cancelado");
    await vi.waitFor(() => expect(mocks.cancel).toHaveBeenCalledOnce());
    expect(mocks.dispose).not.toHaveBeenCalled();
    if (!release) throw new Error("cancelamento não iniciado");
    release();
    await rejected;
    expect(mocks.dispose).toHaveBeenCalledOnce();
  });
  it("interrompe um pedido já cancelado antes de abrir o vídeo", async () => {
    const abort = new AbortController(); abort.abort();
    await expect(exportVideo(new Blob(["video"]), 0, 2, false, vi.fn(), abort.signal)).rejects.toThrow();
    expect(mocks.init).not.toHaveBeenCalled();
  });
});