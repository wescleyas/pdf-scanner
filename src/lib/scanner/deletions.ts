import { toast } from "sonner";
import { deleteDocument, type SavedPDF } from "./storage";
import { vibrate } from "./feedback";

export const DOCUMENT_DELETED_EVENT = "scanpdf:document-deleted";
export const DOCUMENT_RESTORED_EVENT = "scanpdf:document-restored";
export type DocumentDeletionDetail = { doc: SavedPDF; error?: string };

const pending = new Map<string, { doc: SavedPDF; timer: number }>();

function emit(type: string, detail: DocumentDeletionDetail) {
  window.dispatchEvent(new CustomEvent<DocumentDeletionDetail>(type, { detail }));
}

export function isDocumentPendingDeletion(id: string) {
  return pending.has(id);
}

export function undoDocumentDeletion(id: string) {
  const entry = pending.get(id);
  if (!entry) return;
  window.clearTimeout(entry.timer);
  pending.delete(id);
  toast.dismiss(`excluir-${id}`);
  emit(DOCUMENT_RESTORED_EVENT, { doc: entry.doc });
}

export function scheduleDocumentDeletion(doc: SavedPDF) {
  if (pending.has(doc.id)) return;
  const timer = window.setTimeout(() => {
    pending.delete(doc.id);
    toast.dismiss(`excluir-${doc.id}`);
    void deleteDocument(doc.id)
      .then(() => {
        vibrate(16);
        emit(DOCUMENT_DELETED_EVENT, { doc });
      })
      .catch(() => emit(DOCUMENT_DELETED_EVENT, { doc, error: "Não foi possível excluir o documento. Ele foi restaurado." }));
  }, 2000);
  pending.set(doc.id, { doc, timer });
  toast(`Excluindo ${doc.name}.pdf`, {
    id: `excluir-${doc.id}`,
    description: "Você tem 2 segundos para desfazer.",
    duration: 2000,
    action: { label: "Desfazer", onClick: () => undoDocumentDeletion(doc.id) },
  });
}
