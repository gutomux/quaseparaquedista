/**
 * Shows a PDF that stays on its owner's site (CBPq) inside the page, without hosting a copy.
 *
 * - Browsers with a built-in PDF reader (computers, iPhone) frame the original file directly.
 * - Browsers without one (Chrome and Samsung Internet on Android) would only offer a download,
 *   so they frame Google's document viewer, which reads the file from the original address.
 *
 * - A site that forbids framing its files (USPA) always goes through Google's viewer:
 *   the page marks it with data-pdf-viewer="google".
 *
 * Reading the file with PDF.js isn't possible: the owner's server doesn't allow other sites
 * to read its files (no CORS header), and the browser blocks it.
 */

const GOOGLE_VIEWER = 'https://docs.google.com/viewer';
/** Ask built-in readers to start without the thumbnail sidebar, fitted to the width. */
const READER_OPTIONS = '#navpanes=0&view=FitH';
/** Google's viewer sometimes comes back blank; if it hasn't loaded by then, try once more. */
const RETRY_AFTER_MS = 8000;

/**
 * Address to frame for a PDF, depending on whether the browser can show PDFs itself. A built-in
 * reader can open at a `page`; Google's viewer can't (it ignores any page in its address).
 */
export function embedUrl(pdfUrl, canShowPdf, page = null) {
  if (!canShowPdf) return `${GOOGLE_VIEWER}?url=${encodeURIComponent(pdfUrl)}&embedded=true`;
  return page ? `${pdfUrl}#page=${page}&${READER_OPTIONS.slice(1)}` : pdfUrl + READER_OPTIONS;
}

/** The PDF page a link asks for in the page's address (apostila-aff#page=37), or null. */
export function pageFromHash(hash) {
  const m = /^#page=(\d{1,4})$/.exec(hash || '');
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
}

/**
 * @param {HTMLElement} root Element with data-pdf="https://..." (and data-pdf-viewer="google" to always use Google's).
 * @param {string} title Accessible name for the frame, e.g. the page heading.
 * @param {number|null} [page] Open at this page, where the browser's reader allows it.
 */
export function mountPdfEmbed(root, title, page = null) {
  const canShowPdf = root.dataset.pdfViewer !== 'google' && navigator.pdfViewerEnabled === true;
  const frame = document.createElement('iframe');
  frame.className = 'pdf-frame';
  frame.title = title;
  frame.src = embedUrl(root.dataset.pdf, canShowPdf, page);
  root.replaceChildren(frame);

  if (!canShowPdf) {
    let loaded = false;
    frame.addEventListener('load', () => { loaded = true; }, { once: true });
    setTimeout(() => {
      if (!loaded) frame.src = embedUrl(root.dataset.pdf, false);
    }, RETRY_AFTER_MS);
  }
}

/**
 * A link asked for a page of the PDF: the page's links to the same file open there too (in a new
 * tab, where the browser's reader allows it), and a note above the PDF names the page, so readers
 * whose viewer starts at the beginning (Google's, on Android) know where to go. The note is
 * brought into view.
 */
export function openAtPage(doc, root, page, noteText) {
  for (const link of doc.querySelectorAll('a[href]')) {
    if (link.getAttribute('href') === root.dataset.pdf) link.href = `${root.dataset.pdf}#page=${page}`;
  }
  const note = doc.createElement('p');
  note.className = 'pdf-page-note';
  note.textContent = noteText;
  root.before(note);
  note.scrollIntoView({ block: 'start' });
}
