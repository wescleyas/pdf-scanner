import { openDB } from "idb";
import { toast } from "sonner";
import { vibrate } from "@/lib/scanner/feedback";
export type SavedImage = { id: string; name: string; created: number; width: number; height: number; blob: Blob };
async function database() { return openDB("scanpdf-images", 1, { upgrade(db) { db.createObjectStore("images", { keyPath: "id" }); } }); }
export async function saveImage(image: SavedImage) { const db = await database(); await db.put("images", image); window.dispatchEvent(new Event(IMAGE_LIBRARY_EVENT)); }
export async function listImages(): Promise<SavedImage[]> { const db = await database(); const rows: SavedImage[] = await db.getAll("images"); return rows.sort((a, b) => b.created - a.created); }
export async function deleteImage(id: string) { const db = await database(); await db.delete("images", id); }
export const IMAGE_LIBRARY_EVENT = "scanpdf:images-changed";
const pending = new Map<string, number>();
export function imagePendingDeletion(id: string) { return pending.has(id); }
export function scheduleImageDeletion(image: SavedImage) {
  if (pending.has(image.id)) return;
  const timer = window.setTimeout(() => {
    void deleteImage(image.id).then(() => vibrate(16)).catch(() => toast.error("Não foi possível excluir a imagem.")).finally(() => { pending.delete(image.id); window.dispatchEvent(new Event(IMAGE_LIBRARY_EVENT)); });
  }, 2000);
  pending.set(image.id, timer);
  toast(`Excluindo ${image.name}`, { duration: 2000, action: { label: "Desfazer", onClick: () => { window.clearTimeout(timer); pending.delete(image.id); window.dispatchEvent(new Event(IMAGE_LIBRARY_EVENT)); } } });
}