import { describe, expect, it } from "vitest";
import { fileFromIntentUri, listenPdfIntents } from "@/lib/pdf-intent";

describe("PDF aberto pelo Android", () => {
  it("não escuta intents fora do APK", async () => {
    const stop = await listenPdfIntents(() => undefined);
    expect(typeof stop).toBe("function");
    expect(() => stop()).not.toThrow();
  });

  it("ignora endereços que não são arquivos locais", async () => {
    await expect(fileFromIntentUri("https://exemplo.com/arquivo.pdf")).resolves.toBeNull();
    await expect(fileFromIntentUri("")).resolves.toBeNull();
  });
});
