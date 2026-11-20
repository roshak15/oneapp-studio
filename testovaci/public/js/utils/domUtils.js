// ============================================================
// domUtils.js – Centralizované stahování souborů a modální okna
// ============================================================

/**
 * Stáhne data jako soubor v prohlížeči.
 * @param {string} filename
 * @param {string|BlobPart} content
 * @param {string} mimeType
 * @param {boolean} [addBom=false] – přidat UTF-8 BOM (MS Word)
 */
export function downloadFile(filename, content, mimeType, addBom = false) {
  const parts = addBom ? ["\ufeff", content] : [content];
  const blob = new Blob(parts, { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Vytvoří modální okno (overlay + modal-box) s animovaným zavřením,
 * zavřením kliknutím na pozadí a klávesou Escape.
 * @param {Object} options
 * @param {string} options.contentHtml – vnitřek modal-boxu
 * @param {string} [options.maxWidth="800px"]
 * @param {string} [options.maxHeight="92vh"]
 * @param {string} [options.extraStyle=""] – další CSS pro modal-box
 * @param {Function} [options.onClose]
 * @returns {{ modalEl: HTMLElement, close: Function }}
 */
export function createModal({ contentHtml, maxWidth = "800px", maxHeight = "92vh", extraStyle = "", onClose }) {
  const modal = document.createElement("div");
  modal.className = "modal-overlay open";
  modal.innerHTML =
    `<div class="modal-box" style="max-width:${maxWidth};max-height:${maxHeight};overflow-y:auto;${extraStyle}">${contentHtml}</div>`;
  document.body.appendChild(modal);

  let closed = false;
  const onKeydown = (e) => { if (e.key === "Escape") close(); };

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKeydown);
    modal.classList.remove("open");
    setTimeout(() => {
      modal.remove();
      if (typeof onClose === "function") onClose();
    }, 250);
  }

  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.addEventListener("keydown", onKeydown);

  return { modalEl: modal, close };
}
