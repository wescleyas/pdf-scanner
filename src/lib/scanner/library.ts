import type { SavedPDF } from "./storage";

export const defaultFolder = "Scanner";
export function folderOf(doc: Pick<SavedPDF, "folder">) { return doc.folder?.trim() || defaultFolder; }

export function listFolders(docs: Pick<SavedPDF, "folder">[]): string[] {
  return [...new Set(docs.map(folderOf))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function normalize(value: string) { return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase(); }

export function parseTags(value: string): string[] {
  const seen = new Set<string>();
  return value.split(",").map((tag) => tag.trim()).filter((tag) => {
    const key = normalize(tag);
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
}
export function listTags(docs: Pick<SavedPDF, "tags">[]): string[] {
  return parseTags(docs.flatMap((doc) => doc.tags ?? []).join(",")).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Filters by folder and by a query matched against name and recognised text, ignoring accents and case. */
export function filterDocuments<T extends Pick<SavedPDF, "name" | "folder" | "text" | "tags">>(docs: T[], query: string, folder: string | null, tag: string | null = null): T[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return docs.filter((doc) => {
    if (folder && folderOf(doc) !== folder) return false;
    if (tag && !doc.tags?.some((value) => normalize(value) === normalize(tag))) return false;
    const haystack = normalize(`${doc.name} ${doc.text ?? ""} ${folderOf(doc)} ${(doc.tags ?? []).join(" ")}`);
    return terms.every((term) => haystack.includes(term));
  });
}
