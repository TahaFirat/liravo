import * as pdfjsLib from 'pdfjs-dist';
// Vite bundles the PDF.js worker as a local asset so it works 100% offline on iOS Capacitor!
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Speechify-style Smart Skip cleaner:
 * - Joins hyphenated line breaks ("advan-\ntages" -> "advantages")
 * - Removes isolated page numbers ("12", "Page 4", "- 18 -")
 * - Preserves natural paragraphs cleanly
 */
export function cleanExtractedDocumentText(raw: string): string {
  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/([a-zA-Z])-\n([a-zA-Z])/g, '$1$2');

  const rawLines = normalized.split('\n');
  const paragraphs: string[] = [];
  let buf: string[] = [];

  const flush = () => {
    if (buf.length === 0) return;
    const joined = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length >= 12) paragraphs.push(joined);
    buf = [];
  };

  for (const line of rawLines) {
    const t = line.trim();
    if (!t) {
      flush();
      continue;
    }
    // Smart Skip: ignore lone page numbers / headers like "Page 3" or "— 14 —"
    if (/^([-–—]?\s*\d{1,4}\s*[-–—]?|page\s+\d+(\s+of\s+\d+)?)$/i.test(t)) {
      continue;
    }
    buf.push(t);
    // Break paragraph nicely if line ends a sentence and already long enough
    if (/[.!?]["”']?$/.test(t) && buf.join(' ').length > 260) {
      flush();
    }
  }
  flush();

  return paragraphs.join('\n\n').slice(0, 18000);
}

/**
 * 100% On-Device PDF / TXT Extractor (Zero server uploads — runs right inside iPhone WKWebView!)
 */
export async function extractTextFromUploadedFile(
  file: File
): Promise<{ title: string; text: string; pageCount: number }> {
  const baseName = file.name.replace(/\.(pdf|txt|md)$/i, '').trim() || 'Belge';
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    const raw = await file.text();
    return {
      title: file.name,
      text: cleanExtractedDocumentText(raw),
      pageCount: 1,
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 15);
  const pageChunks: string[] = [];

  for (let p = 1; p <= maxPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let pageStr = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 10) {
        pageStr += '\n';
      } else if (pageStr && !pageStr.endsWith(' ') && !pageStr.endsWith('\n')) {
        pageStr += ' ';
      }
      pageStr += str;
      lastY = y;
    }
    if (pageStr.trim()) pageChunks.push(pageStr);
  }

  const cleaned = cleanExtractedDocumentText(pageChunks.join('\n\n'));
  return {
    title: `${baseName}.pdf`,
    text: cleaned,
    pageCount: pdf.numPages,
  };
}
