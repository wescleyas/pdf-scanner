import { openDB } from "idb";
import { toast } from "sonner";

export const OPEN_DOWNLOAD_EVENT = "scanpdf:open-download";
export type SavedPDF = {
  id: string;
  name: string;
  created: number;
  pages: number;
  blob: Blob;
  thumbnail: string;
  folder?: string;
  text?: string;
  tags?: string[];
};
async function database() {
  return openDB("scanpdf", 1, {
    upgrade(db) {
      db.createObjectStore("documents", { keyPath: "id" });
    },
  });
}
export async function listDocuments(): Promise<SavedPDF[]> {
  const db = await database();
  const rows: SavedPDF[] = await db.getAll("documents");
  return rows.sort((a, b) => b.created - a.created);
}
export async function saveDocument(doc: SavedPDF) {
  const db = await database();
  await db.put("documents", doc);
}
export async function deleteDocument(id: string) {
  const db = await database();
  await db.delete("documents", id);
}
export function downloadPDF(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/\.pdf$/i, "")}.pdf`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  const file = new File([blob], a.download, { type: "application/pdf" });
  toast("Download iniciado", {
    description: `${file.name} · Abra o PDF sem sair do PDF&Scanner.`,
    duration: 10000,
    action: {
      label: "Abrir",
      onClick: () => window.dispatchEvent(new CustomEvent<File>(OPEN_DOWNLOAD_EVENT, { detail: file })),
    },
  });
}
export async function sharePDF(blob: Blob, name: string) {
  const file = new File([blob], `${name.replace(/\.pdf$/i, "")}.pdf`, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Share needs a fresh tap; after generating the PDF it may be refused, so download instead.
      downloadPDF(blob, name);
    }
  } else downloadPDF(blob, name);
}
