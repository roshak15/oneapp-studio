/**
 * src/utils/sanitizer.ts
 * Bezpečnostní utility pro sanitizaci HTML a URL adres.
 */

/**
 * Ověří a vrátí bezpečnou webovou URL (pouze http: a https:).
 * Zabraňuje `javascript:`, `data:`, `file:` a dalším nebezpečným schématům.
 */
export function safeWebUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('javascript:') || trimmed.startsWith('data:') || trimmed.startsWith('vbscript:')) {
    return undefined;
  }
  if (trimmed === 'https://' || trimmed === 'http://') {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : undefined;
  } catch {
    // Relativní URL začínající jedním lomítkem jsou bezpečné
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return trimmed;
    }
    return undefined;
  }
}

/**
 * Escapuje nebezpečné HTML entity pro vložení do surových HTML šablon.
 */
export function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Bezpečně vyčistí inline HTML řetězec pro odrážky a formátování textu.
 * Povoluje pouze bezpečné značky (b, strong, i, em, code, mark, span, sub, sup, br, kbd)
 * a odstraňuje veškeré skripty, inline event handlery (onload, onerror atd.) a nebezpečné atributy.
 */
export function sanitizeInlineHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<body>${html}</body>`, 'text/html');
      
      const allowedTags = new Set([
        'B', 'STRONG', 'I', 'EM', 'CODE', 'MARK', 'SPAN', 'SUB', 'SUP', 'BR', 'KBD', 'S', 'U'
      ]);

      const cleanNode = (node: Node) => {
        const childNodes = Array.from(node.childNodes);
        for (const child of childNodes) {
          if (child.nodeType === Node.ELEMENT_NODE) {
            const el = child as HTMLElement;
            if (!allowedTags.has(el.tagName)) {
              const textNode = doc.createTextNode(el.textContent || '');
              node.replaceChild(textNode, el);
            } else {
              const attrs = Array.from(el.attributes);
              for (const attr of attrs) {
                const attrName = attr.name.toLowerCase();
                if (attrName.startsWith('on') || attrName === 'style' || attrName === 'src' || attrName === 'href') {
                  el.removeAttribute(attr.name);
                } else if (attrName === 'class') {
                  if (/javascript:/i.test(attr.value)) {
                    el.removeAttribute(attr.name);
                  }
                } else {
                  el.removeAttribute(attr.name);
                }
              }
              cleanNode(el);
            }
          }
        }
      };

      cleanNode(doc.body);
      return doc.body.innerHTML;
    } catch {
      return escapeHtml(html);
    }
  }

  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\bon\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}
