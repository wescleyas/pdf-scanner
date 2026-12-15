import { toast } from "sonner";
import { isNativeApp, saveFileToDevice } from "@/lib/native-files";

/** Local file helpers, called only by browser actions. */
export function baseName(name: string) {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[<>:"/\\|?*]/g, "_")
      .trim() || "Arquivo"
  );
}
export async function downloadMedia(blob: Blob, name: string) {
  // No APK o WebView não baixa por conta própria: grava em Downloads do aparelho.
  if (isNativeApp()) {
    try {
      const path = await saveFileToDevice(blob, name);
      toast("Arquivo salvo no celular", { description: path ?? name, duration: 8000 });
    } catch {
      toast("Não foi possível salvar em Downloads", {
        description: "Tente compartilhar o arquivo ou usar Salvar.",
        duration: 8000,
      });
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export function imageDimensions(width: number, height: number, maxWidth: number) {
  if (
    ![width, height, maxWidth].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    maxWidth < 1
  )
    throw new Error("Informe uma largura válida.");
  const scale = Math.min(1, maxWidth / width);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
export function checkPixels(width: number, height: number) {
  if (width * height > 16_000_000)
    throw new Error(
      "Esta imagem ultrapassa a capacidade segura do celular. Escolha uma imagem menor (até 16 megapixels).",
    );
}
export function canvasBlob(
  canvas: HTMLCanvasElement,
  type = "image/png",
  quality = 0.9,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.type === type
          ? resolve(blob)
          : reject(
              new Error("Este navegador não consegue exportar neste formato. Escolha PNG ou JPG."),
            ),
      type,
      quality,
    ),
  );
}
export const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
export function validateVideoFile(file: { size: number; type: string; name: string }, canPlay: (type: string) => string) {
  if (!file.size) throw new Error("Este arquivo está vazio. Escolha outro vídeo.");
  if (file.size > MAX_VIDEO_BYTES) throw new Error("Selecione um vídeo de até 80 MB.");
  const types: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime", ogv: "video/ogg" };
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = file.type.startsWith("video/") ? file.type : types[extension];
  if (!type || !canPlay(type)) throw new Error("Este formato não é reproduzido neste navegador. Tente um vídeo MP4 ou WebM.");
}
export function videoTime(time: number, duration: number) {
  return Math.min(duration, Math.max(0, Math.round(time * 100) / 100));
}
export function validateVideoRange(start: number, end: number, duration: number) {
  if (
    ![start, end, duration].every(Number.isFinite) ||
    start < 0 ||
    end <= start ||
    duration <= 0 ||
    end > duration
  )
    throw new Error("O trecho deve começar em zero ou depois e terminar até o fim do vídeo.");
}
