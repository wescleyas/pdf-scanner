/** Public file downloads only: no Graph API, account credentials, uploads or writes. */
export function oneDriveDownloadURL(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Cole um link válido do OneDrive."); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
    !(host === "1drv.ms" || host === "onedrive.live.com" || host === "onedrive.com" || host.endsWith(".sharepoint.com")))
    throw new Error("Use um link HTTPS do OneDrive ou SharePoint.");
  url.hash = "";
  const item = url.searchParams.get("resid") || url.searchParams.get("id");
  if (host === "onedrive.live.com" && item && /^[a-f\d]+![a-f\d]+$/i.test(item)) {
    const download = new URL("https://onedrive.live.com/download");
    download.searchParams.set("resid", item);
    const authkey = url.searchParams.get("authkey");
    if (authkey) download.searchParams.set("authkey", authkey);
    return download.href;
  }
  url.searchParams.set("download", "1");
  return url.href;
}

export async function readPublicOneDriveFile(link: string): Promise<File> {
  const url = oneDriveDownloadURL(link);
  let response: Response;
  try {
    response = await fetch(url, { method: "GET", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(30000) });
  } catch {
    throw new Error("O OneDrive não permitiu abrir este link diretamente. Abra no OneDrive, baixe a planilha e selecione o arquivo aqui.");
  }
  if (!response.ok) throw new Error(`O OneDrive respondeu com erro ${response.status}. Confira se o link é público e permite download.`);
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  const xlsx = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const xls = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  if (!xlsx && !xls) throw new Error("O link não retornou um arquivo Excel. Abra no OneDrive, baixe a planilha e selecione o arquivo aqui.");
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(disposition);
  let name = `Planilha OneDrive.${xlsx ? "xlsx" : "xls"}`;
  if (match?.[1]) {
    try { const decoded = decodeURIComponent(match[1]).split(/[\\/]/).pop(); if (decoded && /\.(xlsx|xls)$/i.test(decoded)) name = decoded; } catch { /* optional filename */ }
  }
  return new File([blob], name, { type: xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/vnd.ms-excel" });
}