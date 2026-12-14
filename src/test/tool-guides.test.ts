import { describe, expect, it } from "vitest";
import { GUIDES } from "@/components/scanner/ToolGuide";
import { toolChoices } from "@/components/scanner/PDFTools";

describe("Tool guide coverage", () => {
  it("requires a guide for every available tool", () => {
    for (const choice of toolChoices) expect(GUIDES[choice.id]).toBeDefined();
    expect(toolChoices.map((choice) => choice.id).sort()).toEqual([
      "merge", "compress", "split", "spreadsheet",
      "video-studio", "voice", "capture",
    ].sort());
  });
  it.each(["sign", "searchable", "books", "annotate", "redact", "image-studio", "images", "reader"])("does not offer removed tool %s", (id) => {
    expect(toolChoices.some((choice) => choice.id === id)).toBe(false);
  });
});