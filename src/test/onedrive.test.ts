// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { oneDriveDownloadURL, readPublicOneDriveFile } from "@/lib/scanner/onedrive";
import { readSpreadsheet } from "@/lib/scanner/spreadsheet";

afterEach(() => vi.unstubAllGlobals());
describe("Links públicos do OneDrive somente para leitura", () => {
  it("preserva a chave compartilhada e solicita download", () => {
    const url = new URL(oneDriveDownloadURL("https://onedrive.live.com/?resid=AB12!123&authkey=exemplo"));
    expect(url.pathname).toBe("/download");
    expect(url.searchParams.get("resid")).toBe("AB12!123");
    expect(url.searchParams.get("authkey")).toBe("exemplo");
  });
  it("aceita links curtos e SharePoint", () => {
    expect(oneDriveDownloadURL("https://1drv.ms/x/s!exemplo?e=abc")).toContain("download=1");
    expect(oneDriveDownloadURL("https://empresa.sharepoint.com/:x:/s/equipe/exemplo")).toContain("download=1");
  });
  it("rejeita domínios parecidos e protocolos inseguros", () => {
    for (const url of ["http://1drv.ms/x/test", "https://1drv.ms.evil.com/x/test", "https://evilsharepoint.com/test", "javascript:alert(1)"])
      expect(() => oneDriveDownloadURL(url)).toThrow();
  });
  it("lê o Excel baixado usando somente GET, sem cookies ou alterações", { timeout: 20000 }, async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Produto", "Qtd"], ["Caderno", 2]]), "Vendas");
    const fetchMock = vi.fn().mockResolvedValue(new Response(XLSX.write(workbook, { type: "array", bookType: "xlsx" }), { headers: { "content-disposition": 'attachment; filename="Vendas.xlsx"' } }));
    vi.stubGlobal("fetch", fetchMock);
    const file = await readPublicOneDriveFile("https://1drv.ms/x/s!exemplo");
    expect(file.name).toBe("Vendas.xlsx");
    expect((await readSpreadsheet(file))[0]?.rows).toEqual([["Caderno", "2"]]);
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method: "GET", credentials: "omit", referrerPolicy: "no-referrer" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("não interpreta a página de login como uma planilha", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Login</html>")));
    await expect(readPublicOneDriveFile("https://1drv.ms/x/test")).rejects.toThrow("não retornou um arquivo Excel");
  });
  it("oferece alternativa local quando o navegador bloqueia o link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(readPublicOneDriveFile("https://1drv.ms/x/test")).rejects.toThrow("selecione o arquivo aqui");
  });
});