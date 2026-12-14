import { MAX_VIDEO_BYTES, validateVideoRange } from "./files";
export async function exportVideo(
  file: Blob,
  start: number,
  end: number,
  removeAudio: boolean,
  progress: (fraction: number) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { Input, ALL_FORMATS, BlobSource, Output, Mp4OutputFormat, BufferTarget, Conversion } =
    await import("mediabunny");
  signal.throwIfAborted();
  if (file.size > MAX_VIDEO_BYTES)
    throw new Error(
      "Escolha um vídeo de até 80 MB para processar com segurança neste dispositivo.",
    );
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    validateVideoRange(start, end, await input.computeDuration());
    const target = new BufferTarget();
    target.on("write", ({ end: bytes }) => {
      if (bytes > MAX_VIDEO_BYTES)
        throw new Error("O vídeo exportado ultrapassa 80 MB. Escolha um trecho menor.");
    });
    const output = new Output({ format: new Mp4OutputFormat(), target });
    let conversion: Awaited<ReturnType<typeof Conversion.init>> | undefined;
    let cancellation: Promise<void> | undefined;
    const cancel = () => {
      cancellation ??= (conversion ? conversion.cancel() : output.cancel()).catch(() => {});
    };
    try {
    conversion = await Conversion.init({
      input,
      output,
      trim: { start, end },
      copy: false,
      tags: {},
      ...(removeAudio ? { audio: { discard: true } } : {}),
    });
    if (!conversion.isValid)
      throw new Error(
        "Este navegador não consegue exportar os codecs deste vídeo. Tente um vídeo MP4 com H.264 em um navegador atualizado.",
      );
    signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted) throw new Error("Exportação cancelada.");
      conversion.onProgress = (fraction) => { if (!signal.aborted) progress(fraction); };
      await conversion.execute();
      if (signal.aborted) throw new Error("Exportação cancelada.");
      if (!target.buffer) throw new Error("Não foi possível finalizar o vídeo.");
      return new Blob([target.buffer], { type: "video/mp4" });
    } catch (cause) {
      cancel();
      throw cause;
    } finally {
      signal.removeEventListener("abort", cancel);
      await cancellation;
    }
  } finally {
    input.dispose();
  }
}
