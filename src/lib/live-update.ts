import { BUILD_VERSION } from "@/generated/version";

/**
 * O APK carrega o bundle local (offline de primeira) e, quando há internet,
 * troca para a versão publicada no GitHub Pages assim que ela fica mais nova.
 * O site publicado nunca entra nesse ciclo, porque não roda dentro da WebView.
 */
const LIVE_URL = "https://wescleyas.github.io/pdf-scanner/";
const SESSION_FLAG = "pdfscanner-live-check";

function insidePackagedWebView() {
  return (
    window.location.protocol === "https:" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
    window.location.port === ""
  );
}

export async function bootstrapLiveUpdate() {
  if (typeof window === "undefined" || !insidePackagedWebView()) return;
  try {
    if (sessionStorage.getItem(SESSION_FLAG)) return;
    sessionStorage.setItem(SESSION_FLAG, "1");
  } catch {
    /* Sem sessionStorage ainda vale tentar a atualização. */
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${LIVE_URL}version.json?t=${Date.now()}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return;
    const remote = (await response.json()) as { app?: string; version?: number };
    if (remote.app !== "pdf-scanner" || !remote.version || remote.version <= BUILD_VERSION) return;
    window.location.replace(`${LIVE_URL}?v=${remote.version}`);
  } catch {
    /* Offline: segue com o bundle local instalado. */
  } finally {
    clearTimeout(timer);
  }
}
