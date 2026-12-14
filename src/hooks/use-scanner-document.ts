import { useEffect, useState } from "react";
import { defaultName, imageFromFile, makeThumbnail, movePage, processImage, selectionAfterRemove, type Filter, type ScanPage } from "@/lib/scanner/document";
import type { ImagesPerPage } from "@/lib/scanner/page-layout";
import { generatePDF } from "@/lib/scanner/pdf";
import { pdfFilename } from "@/lib/scanner/pdf-tools";
import { OPEN_DOWNLOAD_EVENT, saveDocument, sharePDF, type SavedPDF } from "@/lib/scanner/storage";
import { session } from "@/lib/scanner/session";
import { vibrate } from "@/lib/scanner/feedback";

export function useScannerDocument({ report, onSaved }: {
  report: (text: string, failed?: boolean) => void;
  onSaved: (document: SavedPDF) => void;
}) {
  const [pages, setPages] = useState<ScanPage[]>(session.pages);
  const [selected, setSelected] = useState(session.selected);
  const [name, setName] = useState(session.name);
  const [perPage, setPerPage] = useState<ImagesPerPage>(session.perPage);
  const [camera, setCamera] = useState(false);
  const [crop, setCrop] = useState(false);
  const [batchFilter, setBatchFilter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<File | null>(null);
  const [scanResult, setScanResult] = useState<SavedPDF | null>(null);
  const page = pages[selected];
  useEffect(() => { if (!session.name) setName(defaultName()); }, []);
  useEffect(() => { session.pages = pages; session.selected = selected; session.name = name; session.perPage = perPage; }, [pages, selected, name, perPage]);
  useEffect(() => {
    const onOpenDownload = (event: Event) => {
      const file = (event as CustomEvent<File>).detail;
      if (!(file instanceof File)) return;
      setCamera(false); setCrop(false); setPreview(file);
    };
    window.addEventListener(OPEN_DOWNLOAD_EVENT, onOpenDownload);
    return () => window.removeEventListener(OPEN_DOWNLOAD_EVENT, onOpenDownload);
  }, []);

  async function autoCrop(image: string) {
    try {
      const { detectCorners, perspectiveCrop } = await import("@/lib/scanner/vision");
      const corners = await detectCorners(image);
      return corners ? { image: await perspectiveCrop(image, corners), ok: true } : { image, ok: false };
    } catch (error) {
      console.warn("Recorte automático falhou", error);
      return { image, ok: false };
    }
  }
  /** Uploaded files enter whole; the user crops later with Bordas if they want to. */
  function addWholeImages(raw: string[]) {
    setScanResult(null); setCamera(false);
    if (!raw.length) return;
    const start = pages.length;
    setPages((previous) => [...previous, ...raw.map((image): ScanPage => ({
      id: crypto.randomUUID(), source: image, base: image, image, filter: "original",
    }))]);
    setSelected(start); report("");
  }
  async function addImages(raw: string[]) {
    setScanResult(null); setCamera(false);
    if (!raw.length) return;
    setBusy(true); report("Ajustando bordas do documento…");
    const results: { image: string; ok: boolean }[] = [];
    // Sequential processing avoids exhausting phone memory with several large photos.
    for (const image of raw) results.push(await autoCrop(image));
    const newPages: ScanPage[] = results.map(({ image }, i) => ({
      id: crypto.randomUUID(), source: raw[i] ?? image, base: image, image, filter: "original",
    }));
    const start = pages.length;
    setPages((previous) => [...previous, ...newPages]);
    setBusy(false);
    const firstFail = results.findIndex((result) => !result.ok);
    if (firstFail >= 0) {
      setSelected(start + firstFail);
      report("Não encontramos as bordas com segurança. Ajuste as quatro quinas.");
      setCrop(true);
    } else { setSelected(start); report(""); }
  }
  async function importFiles(files: FileList | File[]) {
    setBusy(true); report("");
    const images: string[] = [];
    let failed = 0;
    for (const file of Array.from(files)) {
      try { images.push(await imageFromFile(file)); }
      catch { failed++; }
    }
    addWholeImages(images);
    setBusy(false);
    if (failed) report(`${failed} ${failed === 1 ? "imagem não pôde ser aberta" : "imagens não puderam ser abertas"}. Use JPG, PNG ou WEBP.`, true);
  }
  async function applyFilter(filter: Filter) {
    if (!page) return;
    setBusy(true); report("");
    try {
      const changed = await Promise.all(pages.map(async (item, index) =>
        batchFilter || index === selected
          ? { ...item, filter, image: await processImage(item.base, filter) }
          : item));
      setPages(changed);
    } catch { report("Não foi possível aplicar o filtro.", true); }
    finally { setBusy(false); }
  }
  async function rotate(index = selected) {
    const target = pages[index];
    if (!target) return;
    setBusy(true); report("");
    try {
      const [source, base] = await Promise.all([
        processImage(target.source, "original", true),
        processImage(target.base, "original", true),
      ]);
      const image = target.filter === "original" ? base : await processImage(base, target.filter);
      setPages((old) => old.map((item) => item.id === target.id ? { ...item, source, base, image } : item));
    } catch { report("Não foi possível girar a página.", true); }
    finally { setBusy(false); }
  }
  async function applyCrop(id: string, base: string, source?: string) {
    const target = pages.find((item) => item.id === id);
    if (!target) return;
    try {
      const image = target.filter === "original" ? base : await processImage(base, target.filter);
      setPages((old) => old.map((item) => item.id === id ? { ...item, source: source ?? item.source, base, image } : item));
      setCrop(false); report("");
    } catch { report("Não foi possível aplicar o recorte. Tente novamente.", true); }
  }
  function removePage(index: number) {
    setSelected(selectionAfterRemove(selected, index, pages.length));
    setPages((old) => old.filter((_, i) => i !== index));
  }
  async function inspectPage(index: number) {
    const target = pages[index];
    if (!target) return;
    setBusy(true);
    try {
      const start = Math.floor(index / perPage) * perPage;
      const group = perPage > 1 ? pages.slice(start, start + perPage) : [target];
      setPreview(new File([await generatePDF(group, perPage)], `${pdfFilename(name)}.pdf`, { type: "application/pdf" }));
    }
    catch { report("Não foi possível ampliar a página.", true); }
    finally { setBusy(false); }
  }
  async function previewPDF() {
    setBusy(true); report("Montando a prévia…");
    try {
      const blob = await generatePDF(pages, perPage);
      setPreview(new File([blob], `${pdfFilename(name || defaultName())}.pdf`, { type: "application/pdf" }));
      report("");
    } catch (cause) { report(cause instanceof Error ? cause.message : "Não foi possível montar a prévia.", true); }
    finally { setBusy(false); }
  }
  async function exportPDF(action: "save" | "share" | "download") {
    setBusy(true); report("Gerando PDF…");
    try {
      const { downloadPDF } = await import("@/lib/scanner/storage");
      const blob = await generatePDF(pages, perPage);
      const filename = pdfFilename(name || defaultName());
      const pageCount = Math.ceil(pages.length / perPage);
      const saved: SavedPDF = {
        id: crypto.randomUUID(), name: filename, blob, pages: pageCount, created: Date.now(),
        thumbnail: pages[0] ? await makeThumbnail(pages[0].image).catch(() => "") : "", folder: "Scanner",
      };
      let stored = true;
      try { await saveDocument(saved); vibrate(18); onSaved(saved); }
      catch { stored = false; }
      if (action === "share") await sharePDF(blob, filename);
      else if (action === "download") downloadPDF(blob, filename);
      if (action === "save") {
        report(stored ? "PDF salvo em Arquivos › Scanner. As páginas continuam aqui para você editar." : "PDF pronto. Não foi possível salvar em Arquivos.", !stored);
        return;
      }
      report(stored ? "PDF pronto e salvo em Arquivos › Scanner." : "PDF pronto. Não foi possível salvar em Arquivos.", !stored);
      setScanResult(saved); setPages([]); setSelected(0); setPerPage(1); setName(defaultName());
    } catch (cause) { report(cause instanceof Error ? cause.message : "Não foi possível gerar o PDF.", true); }
    finally { setBusy(false); }
  }
  async function shareSaved(document: SavedPDF) {
    try { await sharePDF(document.blob, document.name); }
    catch { report("Não foi possível compartilhar. Baixe o PDF e tente novamente.", true); }
  }
  function discard() {
    if (!window.confirm("Descartar as páginas deste documento?")) return;
    setPages([]); setPerPage(1); setName(defaultName()); report("");
  }
  function openResult(document: SavedPDF) {
    setPreview(new File([document.blob], `${document.name}.pdf`, { type: "application/pdf" }));
  }
  return {
    pages, selected, name, perPage, page, camera, crop, batchFilter, busy, dragging, preview, scanResult,
    setPages, setSelected, setName, setPerPage, setCamera, setCrop, setBatchFilter, setDragging, setPreview,
    addImages, importFiles, applyFilter, rotate, applyCrop, removePage, inspectPage, previewPDF, exportPDF,
    shareSaved, discard, openResult,
  };
}
