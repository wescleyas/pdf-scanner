import { describe, expect, it } from "vitest";
import { baseName, checkPixels, imageDimensions, validateVideoRange, validateVideoFile, videoTime } from "@/lib/media/files";
import { localVoices } from "@/lib/media/reading";
import { normalizedRect, paintMarks } from "@/lib/media/pdf-edit";
import { wordPlacement } from "@/lib/media/searchable-pdf";
import { captureLabel, canExportCapture, capturePairBoxes, capturePairFit } from "@/lib/media/capture";
import { matchingPages } from "@/lib/media/pdf-text";

describe("Mídia e documentos no dispositivo", () => {
  it("mantém proporção ao redimensionar uma imagem", () => {
    expect(imageDimensions(1200, 800, 600)).toEqual({ width: 600, height: 400 });
    expect(imageDimensions(300, 600, 600)).toEqual({ width: 300, height: 600 });
  });
  it("recusa dimensões inválidas e imagens acima da capacidade segura", () => {
    expect(() => imageDimensions(1200, 800, 0)).toThrow();
    expect(() => checkPixels(4000, 4000)).not.toThrow();
    expect(() => checkPixels(4001, 4000)).toThrow();
  });
  it("preserva o nome base de imagens e vídeos sem prefixos", () => {
    expect(baseName("Minhas fotos.webp")).toBe("Minhas fotos");
    expect(baseName("Video de familia.mp4")).toBe("Video de familia");
  });
  it("o corte de vídeo precisa permanecer dentro do arquivo", () => {
    expect(() => validateVideoRange(0.5, 2, 3)).not.toThrow();
    expect(() => validateVideoRange(-1, 2, 3)).toThrow();
    expect(() => validateVideoRange(1, 1, 3)).toThrow();
    expect(() => validateVideoRange(0, 4, 3)).toThrow();
    expect(() => validateVideoRange(0, 3.001, 3)).toThrow();
    expect(() => validateVideoRange(NaN, 2, 3)).toThrow();
    expect(() => validateVideoRange(0, 3, 3)).not.toThrow();
  });
  it("aceita até 80 MB e recusa vídeos maiores ou vazios", () => {
    const file = { name: "video.mp4", type: "video/mp4", size: 80 * 1024 * 1024 };
    expect(() => validateVideoFile(file, () => "probably")).not.toThrow();
    expect(() => validateVideoFile({ ...file, size: file.size + 1 }, () => "probably")).toThrow();
    expect(() => validateVideoFile({ ...file, size: 0 }, () => "probably")).toThrow();
  });
  it("recusa formato sem reprodução local e identifica MP4 sem tipo", () => {
    expect(() => validateVideoFile({ name: "video.mp4", type: "", size: 100 }, (type) => type === "video/mp4" ? "probably" : "")).not.toThrow();
    expect(() => validateVideoFile({ name: "video.avi", type: "video/x-msvideo", size: 100 }, () => "")).toThrow();
    expect(() => validateVideoFile({ name: "arquivo.txt", type: "text/plain", size: 100 }, () => "probably")).toThrow();
  });
  it("ajusta o quadro em décimos de segundo sem ultrapassar as extremidades", () => {
    expect(videoTime(1.2 + 0.1, 3)).toBe(1.3);
    expect(videoTime(1.2 - 0.1, 3)).toBe(1.1);
    expect(videoTime(-0.1, 3)).toBe(0);
    expect(videoTime(3.1, 3)).toBe(3);
  });
  it("não permite usar vozes remotas para ler documentos", () => {
    const local = { localService: true, lang: "pt-BR", name: "Português local" } as SpeechSynthesisVoice;
    const remote = { localService: false, name: "Voz online" } as SpeechSynthesisVoice;
    expect(localVoices([remote, local])).toEqual([local]);
    expect(localVoices([remote])).toEqual([]);
  });
  it("as áreas sensíveis ficam dentro da página independentemente da direção do gesto", () => {
    expect(normalizedRect({ x: 0.8, y: 0.6 }, { x: 0.2, y: 0.1 })).toEqual({
      x: 0.2,
      y: 0.1,
      width: 0.6000000000000001,
      height: 0.5,
    });
    expect(normalizedRect({ x: -1, y: -1 }, { x: 2, y: 2 })).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
  });
  it("a proteção cobre os pixels com opacidade total, não com destaque transparente", () => {
    const operations: { alpha: number; rect: number[] }[] = [];
    const ctx = {
      globalAlpha: 0,
      fillStyle: "",
      save() {},
      restore() {},
      fillRect(...rect: number[]) {
        operations.push({ alpha: this.globalAlpha, rect });
      },
    };
    const canvas = {
      width: 1000,
      height: 500,
      getContext: () => ctx,
    } as unknown as HTMLCanvasElement;
    paintMarks(canvas, [{ kind: "redact", x: 0.1, y: 0.2, width: 0.3, height: 0.4 }], {
      redact: "black",
      highlight: "yellow",
      ink: "black",
    });
    expect(operations).toEqual([{ alpha: 1, rect: [100, 100, 302, 202] }]);
  });
  it("posiciona palavras OCR na mesma região do PDF visível", () => {
    expect(
      wordPlacement(
        { text: "texto", bbox: { x0: 100, y0: 200, x1: 300, y1: 250 } },
        1000,
        1000,
        500,
        500,
      ),
    ).toEqual({ x: 50, y: 375, width: 100, size: 22.5 });
  });
  it("organiza documentos frente e verso", () => {
    expect(captureLabel("duplex", 0)).toBe("Frente 1");
    expect(captureLabel("duplex", 1)).toBe("Verso 1");
    expect(captureLabel("duplex", 2)).toBe("Frente 2");
    expect(canExportCapture("duplex", 2)).toBe(true);
    expect(canExportCapture("duplex", 1)).toBe(false);
    expect(canExportCapture("photo", 1)).toBe(true);
  });
  it("encontra palavras em todas as páginas sem diferenciar maiúsculas", () => {
    expect(
      matchingPages(["Documento público", "Dados confidenciais", "Outro documento"], "DOCUMENTO"),
    ).toEqual([0, 2]);
    expect(matchingPages(["Documento"], "   ")).toEqual([]);
    expect(matchingPages(["Documento"], "ausente")).toEqual([]);
  });
});

describe("frente e verso com as mesmas dimensões", () => {
  it("usa o mesmo tamanho para frente e verso nas duas orientações", () => {
    const fit = capturePairFit({ width: 1600, height: 1000 }, { width: 1500, height: 1000 });
    expect(fit.rotateBack).toBe(false);
    expect(fit.trim).toBe(false);
    expect(fit.aspect).toBeCloseTo(Math.sqrt(1.6 * 1.5), 6);
    for (const orientation of ["portrait", "landscape"] as const) {
      const [front, back] = capturePairBoxes(orientation, fit.aspect);
      expect(front?.width).toBeCloseTo(back?.width ?? 0, 6);
      expect(front?.height).toBeCloseTo(back?.height ?? 0, 6);
      expect((front?.width ?? 0) / (front?.height ?? 1)).toBeCloseTo(fit.aspect, 6);
    }
  });
  it("gira o verso fotografado de lado", () => {
    const fit = capturePairFit({ width: 1600, height: 1000 }, { width: 1000, height: 1600 });
    expect(fit.rotateBack).toBe(true);
    expect(fit.aspect).toBeCloseTo(1.6, 6);
  });
  it("corta as sobras em vez de deformar quando as fotos são muito diferentes", () => {
    expect(capturePairFit({ width: 2000, height: 1000 }, { width: 1000, height: 1000 }).trim).toBe(true);
    expect(capturePairFit({ width: 1300, height: 1000 }, { width: 1000, height: 1000 }).trim).toBe(false);
  });
});
