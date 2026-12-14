import { openDB } from "idb";
export type ReadingState = { chapter: number; scroll: number; font: number; bookmarks: number[] };
export async function readingKey(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function db() {
  return openDB("scanpdf-reading", 1, {
    upgrade(database) {
      database.createObjectStore("positions");
    },
  });
}
export async function getReadingState(key: string): Promise<ReadingState | undefined> {
  return (await db()).get("positions", key);
}
export async function keepReadingState(key: string, state: ReadingState) {
  await (await db()).put("positions", state, key);
}
export function localVoices(voices: SpeechSynthesisVoice[]) {
  return voices.filter((voice) => voice.localService && /^pt[-_]br$/i.test(voice.lang));
}
export async function readBook(file: File): Promise<{ title: string; text: string }[]> {
  if (file.size > 20 * 1024 * 1024) throw new Error("Escolha um livro ou texto de até 20 MB.");
  if (/\.txt$/i.test(file.name))
    return [{ title: file.name.replace(/\.txt$/i, ""), text: await file.text() }];
  if (!/\.epub$/i.test(file.name))
    throw new Error("Selecione um EPUB sem proteção ou um arquivo TXT.");
  const { default: ePub } = await import("epubjs");
  const book = ePub(await file.arrayBuffer(), {
    replacements: "none",
    requestMethod: () =>
      Promise.reject(
        new Error("Este livro exige conteúdo externo. Escolha um EPUB completo no dispositivo."),
      ),
  });
  try {
    await book.ready;
    const sections: import("epubjs/types/section").default[] = [];
    book.spine.each((section: import("epubjs/types/section").default) => {
      if (section.linear) sections.push(section);
    });
    const chapters: { title: string; text: string }[] = [];
    for (const section of sections) {
      if (/^(https?:|\/\/)/i.test(section.url))
        throw new Error(
          "Este EPUB exige conteúdo online. Escolha um livro completo no dispositivo.",
        );
      await section.load(book.load.bind(book));
      const loaded = section.document.documentElement;
      // Extract text only: scripts, images, links and styles from EPUB never render or execute.
      loaded.querySelectorAll("script,style,iframe,object,svg").forEach((node) => node.remove());
      const blocks = Array.from(loaded.querySelectorAll("h1,h2,h3,p,li,blockquote,pre"));
      const text =
        (blocks.length
          ? blocks
              .map((node) => node.textContent?.trim())
              .filter(Boolean)
              .join("\n\n")
          : loaded.textContent?.trim()) || "";
      if (text)
        chapters.push({
          title:
            loaded.querySelector("h1,h2,h3")?.textContent?.trim() ||
            `Capítulo ${chapters.length + 1}`,
          text,
        });
      section.unload();
    }
    if (!chapters.length)
      throw new Error(
        "Não foi encontrado texto legível. EPUBs com proteção DRM não são suportados.",
      );
    return chapters;
  } finally {
    book.destroy();
  }
}
