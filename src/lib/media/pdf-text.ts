import type { PDFDocumentProxy } from "pdfjs-dist";
export async function readPDFText(
  pdf: PDFDocumentProxy,
  onPage: (page: number, total: number) => void,
  signal?: AbortSignal,
) {
  const pages: string[] = [];
  for (let index = 1; index <= pdf.numPages; index++) {
    if (signal?.aborted) break;
    const page = await pdf.getPage(index);
    const data = await page.getTextContent();
    pages.push(
      data.items
        .map((item) => ("str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : ""))
        .join("")
        .trim(),
    );
    onPage(index, pdf.numPages);
  }
  return pages;
}
export function matchingPages(pages: string[], query: string) {
  const term = query.trim().toLocaleLowerCase("pt-BR");
  return term
    ? pages.flatMap((text, index) =>
        text.toLocaleLowerCase("pt-BR").includes(term) ? [index] : [],
      )
    : [];
}
