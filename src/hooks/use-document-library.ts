import { useCallback, useEffect, useState } from "react";
import { DOCUMENT_DELETED_EVENT, DOCUMENT_RESTORED_EVENT, isDocumentPendingDeletion, scheduleDocumentDeletion, type DocumentDeletionDetail } from "@/lib/scanner/deletions";
import { session } from "@/lib/scanner/session";
import { listDocuments, type SavedPDF } from "@/lib/scanner/storage";

export function useDocumentLibrary(report: (text: string, failed?: boolean) => void) {
  const [documents, setDocuments] = useState<SavedPDF[]>(session.documents ?? []);
  const [loaded, setLoaded] = useState(session.documents !== null);
  useEffect(() => {
    let alive = true;
    void listDocuments()
      .then((list) => { if (alive) setDocuments(list.filter((doc) => !isDocumentPendingDeletion(doc.id))); })
      .catch(() => { if (alive) report("O histórico não está disponível neste navegador. Você ainda pode baixar PDFs."); })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [report]);
  useEffect(() => {
    const restore = (doc: SavedPDF) => setDocuments((old) => [doc, ...old.filter((item) => item.id !== doc.id)].sort((a, b) => b.created - a.created));
    const onRestored = (event: Event) => {
      const { doc } = (event as CustomEvent<DocumentDeletionDetail>).detail;
      restore(doc);
      report("Exclusão desfeita.");
    };
    const onDeleted = (event: Event) => {
      const { doc, error } = (event as CustomEvent<DocumentDeletionDetail>).detail;
      if (error) { restore(doc); report(error, true); }
      else setDocuments((old) => old.filter((item) => item.id !== doc.id));
    };
    window.addEventListener(DOCUMENT_RESTORED_EVENT, onRestored);
    window.addEventListener(DOCUMENT_DELETED_EVENT, onDeleted);
    return () => {
      window.removeEventListener(DOCUMENT_RESTORED_EVENT, onRestored);
      window.removeEventListener(DOCUMENT_DELETED_EVENT, onDeleted);
    };
  }, [report]);
  useEffect(() => { if (loaded) session.documents = documents; }, [documents, loaded]);
  const addDocument = useCallback((document: SavedPDF) => {
    setDocuments((old) => [document, ...old.filter((item) => item.id !== document.id)]);
  }, []);
  const updateDocument = useCallback((document: SavedPDF) => {
    setDocuments((old) => old.map((item) => item.id === document.id ? document : item));
  }, []);
  const removeDocument = useCallback((document: SavedPDF) => {
    setDocuments((old) => old.filter((item) => item.id !== document.id));
    scheduleDocumentDeletion(document);
  }, []);
  return { documents, loaded, addDocument, updateDocument, removeDocument };
}
