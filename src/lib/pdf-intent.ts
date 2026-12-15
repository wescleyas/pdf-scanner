import { Capacitor } from "@capacitor/core";

/**
 * No APK o app se declara leitor de PDF no Android (VIEW de `application/pdf`).
 * O arquivo chega como `content://` ou `file://`; o servidor local do Capacitor
 * entrega os bytes para o WebView com a permissão concedida ao app.
 */

/** Provedores costumam devolver só um id opaco (ex.: `msf:12345`); nesse caso fica o nome padrão. */
function nameFromUri(uri: string) {
  try {
    const path = uri.split(/[?#]/)[0] ?? uri;
    const segment = path.split("/").pop() ?? "";
    // `content://…/document/primary%3ADownload%2Fcontrato.pdf` guarda o caminho codificado.
    const name = (decodeURIComponent(segment).split("/").pop() ?? "").trim();
    return /^[^:*?"<>|]+\.pdf$/i.test(name) ? name : "";
  } catch {
    return "";
  }
}

export async function fileFromIntentUri(uri: string): Promise<File | null> {
  if (!/^(content|file):\/\//i.test(uri)) return null;
  try {
    const response = await fetch(Capacitor.convertFileSrc(uri));
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.size) return null;
    return new File([blob], nameFromUri(uri) || "documento.pdf", { type: "application/pdf" });
  } catch {
    return null;
  }
}

/**
 * Escuta o PDF que o Android manda abrir: na inicialização (`getLaunchUrl`) e
 * enquanto o app está aberto (`appUrlOpen`). Fora do APK não faz nada.
 */
const LAUNCH_KEY = "pdfscanner-pdf-launch";

/** O intent de abertura continua disponível em `getLaunchUrl`; ele só pode abrir uma vez. */
function claimLaunch(url: string) {
  try {
    if (sessionStorage.getItem(LAUNCH_KEY) === url) return false;
    sessionStorage.setItem(LAUNCH_KEY, url);
    return true;
  } catch {
    return true;
  }
}

export async function listenPdfIntents(onOpen: (file: File) => void): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  let lastUrl = "";
  let lastAt = 0;
  const open = async (url: string | null | undefined, once = false) => {
    if (!url) return;
    // O app é montado de novo a cada troca de tela: sem essa marca, o PDF abria de novo.
    if (once && !claimLaunch(url)) return;
    const now = Date.now();
    if (url === lastUrl && now - lastAt < 1500) return;
    lastUrl = url;
    lastAt = now;
    const file = await fileFromIntentUri(url);
    if (file) onOpen(file);
  };
  try {
    const { App } = await import("@capacitor/app");
    const listener = await App.addListener("appUrlOpen", (event) => { void open(event.url); });
    const launch = await App.getLaunchUrl();
    if (launch?.url) await open(launch.url, true);
    return () => { void listener.remove(); };
  } catch {
    return () => undefined;
  }
}
