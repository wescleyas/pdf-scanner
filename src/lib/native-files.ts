import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * O WebView do APK não entrega `a[download]` nem arquivos para o `navigator.share`
 * com o mesmo comportamento do navegador. No Android essas duas ações passam por
 * plugins nativos: Downloads via MediaStore e compartilhamento via FileProvider.
 */

export const isNativeApp = () => Capacitor.isNativePlatform();

type PdfDownloads = {
  save(options: { name: string; data: string; mime?: string }): Promise<{ path: string }>;
};

const PdfDownloads = registerPlugin<PdfDownloads>("PdfDownloads");

async function base64(blob: Blob) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Não foi possível ler o arquivo."));
    reader.readAsDataURL(blob);
  });
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("Não foi possível preparar o arquivo.");
  return dataUrl.slice(comma + 1);
}

function cleanName(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, "_").trim() || "arquivo";
}

/** Salva em Downloads/PDF&Scanner e devolve o caminho mostrado ao usuário. */
export async function saveFileToDevice(blob: Blob, name: string): Promise<string | null> {
  if (!isNativeApp()) return null;
  const saved = await PdfDownloads.save({
    name: cleanName(name),
    mime: blob.type || "application/octet-stream",
    data: await base64(blob),
  });
  return saved.path;
}

function canceled(error: unknown) {
  const text = error instanceof Error ? error.message : String(error ?? "");
  return /cancel/i.test(text);
}

async function shareNatively(blob: Blob, name: string, title: string) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import("@capacitor/filesystem"),
    import("@capacitor/share"),
  ]);
  // Uma pasta por envio mantém o nome original: o WhatsApp mostra o nome do arquivo,
  // sem o número usado para diferenciar envios no cache.
  const path = `compartilhar/${Date.now()}/${cleanName(name)}`;
  const written = await Filesystem.writeFile({
    path,
    data: await base64(blob),
    directory: Directory.Cache,
    recursive: true,
  });
  await Share.share({ title, files: [written.uri], dialogTitle: "Compartilhar" });
}

/**
 * Compartilha de verdade: no APK abre a folha do Android com o arquivo anexado;
 * no navegador usa `navigator.share`. "unsupported" só acontece fora do APK,
 * quando o navegador não aceita arquivos e o chamador decide baixar.
 */
export async function shareFile(
  blob: Blob,
  name: string,
  title = name,
): Promise<"shared" | "canceled" | "unsupported"> {
  if (isNativeApp()) {
    try {
      await shareNatively(blob, name, title);
      return "shared";
    } catch (error) {
      if (canceled(error)) return "canceled";
      throw error;
    }
  }
  const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "canceled";
      throw error;
    }
  }
  return "unsupported";
}
