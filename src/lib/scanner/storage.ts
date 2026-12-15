import { openDB } from "idb";
import { toast } from "sonner";
import { isNativeApp, saveFileToDevice, shareFile } from "@/lib/native-files";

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
export async function downloadPDF(blob: Blob, name: string) {
  const filename = `${name.replace(/\.pdf$/i, "")}.pdf`;
  const file = new File([blob], filename, { type: "application/pdf" });
  // No APK o download precisa ir para Downloads do aparelho; o navegador não salva sozinho.
  if (isNativeApp()) {
    try {
      const path = await saveFileToDevice(blob, filename);
      toast("PDF salvo no celular", {
        description: `${path ?? filename} · Abra o PDF sem sair do PDF&Scanner.`,
        duration: 10000,
        action: {
          label: "Abrir",
          onClick: () => window.dispatchEvent(new CustomEvent<File>(OPEN_DOWNLOAD_EVENT, { detail: file })),
        },
      });
    } catch {
      toast("Não foi possível salvar em Downloads", {
        description: "Use Compartilhar ou Salvar para guardar o PDF no aparelho.",
        duration: 8000,
      });
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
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
  const filename = `${name.replace(/\.pdf$/i, "")}.pdf`;
  try {
    const result = await shareFile(blob, filename, filename);
    // Fora do APK, navegadores sem suporte a arquivos ainda caem no download.
    if (result === "unsupported") await downloadPDF(blob, name);
  } catch {
    toast("Não foi possível compartilhar", {
      description: "Tente de novo ou use Baixar para salvar o PDF.",
      duration: 8000,
    });
  }
}
