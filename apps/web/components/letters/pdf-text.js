'use client';
// Local PDF text extraction for letters, on this device with pdf.js. The file never leaves the browser.
// Uses the shared page model from lib/doc-suggest.js so lines and positions match the document vault.
import { pageFromPdfItems } from '@/lib/doc-suggest';

let pdfjsPromise = null;

async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      // The worker is bundled and served from this origin (CSP: worker-src 'self' blob:).
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

/**
 * @param {ArrayBuffer} data PDF bytes
 * @param {{maxPages?: number}} opts
 * @returns {Promise<{text: string, pages: number, read: number, truncated: boolean}>}
 */
export async function extractPdfText(data, { maxPages = 20 } = {}) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, disableFontFace: true, enableXfa: false });
  const doc = await task.promise;
  try {
    const read = Math.min(doc.numPages, maxPages);
    const texts = [];
    for (let n = 1; n <= read; n += 1) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      texts.push(pageFromPdfItems(content.items, viewport, n).text);
      page.cleanup();
    }
    return { text: texts.join('\n\n'), pages: doc.numPages, read, truncated: doc.numPages > read };
  } finally {
    await doc.destroy();
  }
}
