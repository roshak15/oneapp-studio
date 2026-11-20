export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeFilename(rawName, fallback = "soubor", extension = "") {
  let clean = String(rawName || fallback)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "");

  if (!clean) clean = fallback;
  if (extension) {
    const ext = extension.startsWith(".") ? extension : `.${extension}`;
    if (!clean.endsWith(ext)) clean += ext;
  }
  return clean;
}

export function escapeGift(str) {
  if (!str) return "";
  return String(str).replace(/[{}=~#]/g, "\\$&");
}
