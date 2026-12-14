import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedPDF } from "@/lib/scanner/storage";

const { deleteMock } = vi.hoisted(() => ({ deleteMock: vi.fn(() => Promise.resolve()) }));
vi.mock("@/lib/scanner/storage", () => ({ deleteDocument: deleteMock }));
vi.mock("@/lib/scanner/feedback", () => ({ vibrate: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { dismiss: vi.fn() }) }));

import { scheduleDocumentDeletion, undoDocumentDeletion } from "@/lib/scanner/deletions";

function document(id: string): SavedPDF {
  return { id, name: `Documento ${id}`, created: 1, pages: 1, blob: new Blob(["pdf"]), thumbnail: "" };
}

describe("Exclusão com desfazer", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    deleteMock.mockClear();
  });

  it("só apaga do armazenamento depois de exatamente 2 segundos", async () => {
    scheduleDocumentDeletion(document("temporario"));
    await vi.advanceTimersByTimeAsync(1999);
    expect(deleteMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(deleteMock).toHaveBeenCalledWith("temporario");
  });

  it("não apaga o arquivo quando Desfazer é acionado dentro do prazo", async () => {
    scheduleDocumentDeletion(document("restaurado"));
    undoDocumentDeletion("restaurado");
    await vi.advanceTimersByTimeAsync(2000);
    expect(deleteMock).not.toHaveBeenCalled();
  });
});
