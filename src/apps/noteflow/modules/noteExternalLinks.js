import {
  EXTERNAL_URL_RE,
  isExternalHref,
  linkifyPlainText,
  openExternalUrl,
} from '../../../shared/linkUtils.js';

/**
 * Enables clicking external links and auto-linkifying pasted URLs inside the NoteFlow editor.
 */
export function initNoteExternalLinks({ editorEl, onMutate }) {
  if (!editorEl) return () => {};

  const handleClick = (e) => {
    const anchor = e.target.closest('a[href]');
    if (!anchor || !editorEl.contains(anchor)) return;
    if (anchor.classList.contains('nf-note-link') || anchor.classList.contains('nf-suite-link')) {
      return;
    }
    const href = anchor.getAttribute('href');
    if (!isExternalHref(href)) return;

    e.preventDefault();
    openExternalUrl(href);
  };

  const handlePaste = (e) => {
    const dt = e.clipboardData;
    if (!dt || (dt.files && dt.files.length > 0)) return;
    const html = dt.getData('text/html');
    if (html && /<a\s/i.test(html)) return;

    const text = dt.getData('text/plain');
    if (!text) return;
    EXTERNAL_URL_RE.lastIndex = 0;
    if (!EXTERNAL_URL_RE.test(text)) return;

    e.preventDefault();
    document.execCommand('insertHTML', false, linkifyPlainText(text));
    onMutate?.();
  };

  editorEl.addEventListener('click', handleClick);
  editorEl.addEventListener('paste', handlePaste);

  return () => {
    editorEl.removeEventListener('click', handleClick);
    editorEl.removeEventListener('paste', handlePaste);
  };
}
