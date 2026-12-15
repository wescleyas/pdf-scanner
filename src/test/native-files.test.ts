import { describe, expect, it } from "vitest";
import { isNativeApp, saveFileToDevice, shareFile } from "@/lib/native-files";

describe("Arquivos no APK", () => {
  it("fora do APK não usa o plugin de Downloads", async () => {
    expect(isNativeApp()).toBe(false);
    await expect(saveFileToDevice(new Blob(["PDF"], { type: "application/pdf" }), "contrato.pdf")).resolves.toBeNull();
  });

  it("fora do APK, navegador sem compartilhamento de arquivos pede o fallback", async () => {
    await expect(shareFile(new Blob(["PDF"], { type: "application/pdf" }), "contrato.pdf")).resolves.toBe("unsupported");
  });
});
