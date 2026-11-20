/**
 * Lehký adaptér pro čtení OOXML (`word/document.xml`, `word/numbering.xml`, `word/footer*.xml`)
 * fungující jak v prohlížeči (nativní `DOMParser`), tak v Node/Vitest (`environment: 'node'`).
 */

export interface XmlElementLike {
  readonly nodeType: number;
  readonly tagName: string;
  readonly localName: string;
  readonly namespaceURI: string | null;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<XmlNodeLike>;
  readonly children: ArrayLike<XmlElementLike>;
  getAttribute(name: string): string | null;
  getAttributeNS(namespaceURI: string | null, localName: string): string | null;
  getElementsByTagNameNS(namespaceURI: string | null, localName: string): ArrayLike<XmlElementLike>;
  getElementsByTagName(qualifiedName: string): ArrayLike<XmlElementLike>;
}

export interface XmlNodeLike {
  readonly nodeType: number;
  readonly textContent: string | null;
}

export interface XmlDocumentLike {
  readonly documentElement: XmlElementLike | null;
  getElementsByTagNameNS(namespaceURI: string | null, localName: string): ArrayLike<XmlElementLike>;
  getElementsByTagName(qualifiedName: string): ArrayLike<XmlElementLike>;
}

interface InternalTextNode extends XmlNodeLike {
  readonly nodeType: 3;
  readonly textContent: string;
}

class PureXmlElement implements XmlElementLike {
  readonly nodeType = 1;
  readonly tagName: string;
  readonly localName: string;
  readonly namespaceURI: string | null;
  readonly attributes: Map<string, string>;
  readonly nsAttributes: Map<string, string>;
  readonly childNodes: Array<PureXmlElement | InternalTextNode> = [];

  constructor(
    tagName: string,
    localName: string,
    namespaceURI: string | null,
    attributes: Map<string, string>,
    nsAttributes: Map<string, string>
  ) {
    this.tagName = tagName;
    this.localName = localName;
    this.namespaceURI = namespaceURI;
    this.attributes = attributes;
    this.nsAttributes = nsAttributes;
  }

  get children(): PureXmlElement[] {
    return this.childNodes.filter((n): n is PureXmlElement => n.nodeType === 1);
  }

  get textContent(): string {
    let out = '';
    for (const child of this.childNodes) {
      out += child.textContent || '';
    }
    return out;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  getAttributeNS(namespaceURI: string | null, localName: string): string | null {
    const key = `${namespaceURI || ''}::${localName}`;
    if (this.nsAttributes.has(key)) {
      return this.nsAttributes.get(key) ?? null;
    }
    // Fallback for common prefixed attributes when caller passes exact localName
    for (const [k, v] of this.attributes.entries()) {
      const colonIdx = k.indexOf(':');
      const attrLocal = colonIdx >= 0 ? k.slice(colonIdx + 1) : k;
      if (attrLocal === localName && (!namespaceURI || this.nsAttributes.has(key))) {
        return v;
      }
    }
    return this.attributes.get(localName) ?? null;
  }

  getElementsByTagNameNS(namespaceURI: string | null, localName: string): PureXmlElement[] {
    const matches: PureXmlElement[] = [];
    const walk = (el: PureXmlElement) => {
      for (const child of el.children) {
        const nsMatch =
          namespaceURI === '*' ||
          (namespaceURI === null ? child.namespaceURI === null : child.namespaceURI === namespaceURI);
        const localMatch = localName === '*' || child.localName === localName;
        if (nsMatch && localMatch) {
          matches.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return matches;
  }

  getElementsByTagName(qualifiedName: string): PureXmlElement[] {
    const matches: PureXmlElement[] = [];
    const walk = (el: PureXmlElement) => {
      for (const child of el.children) {
        if (qualifiedName === '*' || child.tagName === qualifiedName) {
          matches.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return matches;
  }
}

function decodeXmlEntities(raw: string): string {
  if (!raw.includes('&')) return raw;
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
    switch (entity) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default:
        if (entity.startsWith('#x') || entity.startsWith('#X')) {
          const code = Number.parseInt(entity.slice(2), 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : _;
        }
        if (entity.startsWith('#')) {
          const code = Number.parseInt(entity.slice(1), 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : _;
        }
        return _;
    }
  });
}

function parseTagAttributes(rawAttrs: string): Array<[string, string]> {
  const result: Array<[string, string]> = [];
  const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(rawAttrs)) !== null) {
    result.push([match[1], decodeXmlEntities(match[2] ?? match[3] ?? '')]);
  }
  return result;
}

function parseXmlFallback(xmlText: string): XmlDocumentLike {
  const input = xmlText.replace(/^\uFEFF/, '');
  const len = input.length;
  let pos = 0;

  const rootChildren: PureXmlElement[] = [];
  const stack: Array<{ el: PureXmlElement; nsMap: Map<string, string> }> = [];
  const rootNsMap = new Map<string, string>([
    ['xml', 'http://www.w3.org/XML/1998/namespace'],
  ]);

  const currentNsMap = (): Map<string, string> =>
    stack.length > 0 ? stack[stack.length - 1].nsMap : rootNsMap;

  const pushText = (raw: string) => {
    if (!raw || stack.length === 0) return;
    const decoded = decodeXmlEntities(raw);
    if (!decoded) return;
    stack[stack.length - 1].el.childNodes.push({
      nodeType: 3,
      textContent: decoded,
    });
  };

  while (pos < len) {
    const lt = input.indexOf('<', pos);
    if (lt === -1) {
      pushText(input.slice(pos));
      break;
    }
    if (lt > pos) {
      pushText(input.slice(pos, lt));
    }

    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      if (end === -1) throw new Error('Neuzavřený XML komentář.');
      pos = end + 3;
      continue;
    }
    if (input.startsWith('<![CDATA[', lt)) {
      const end = input.indexOf(']]>', lt + 9);
      if (end === -1) throw new Error('Neuzavřený CDATA blok.');
      if (stack.length > 0) {
        stack[stack.length - 1].el.childNodes.push({
          nodeType: 3,
          textContent: input.slice(lt + 9, end),
        });
      }
      pos = end + 3;
      continue;
    }
    if (input.startsWith('<?', lt)) {
      const end = input.indexOf('?>', lt + 2);
      if (end === -1) throw new Error('Neuzavřená XML instrukce.');
      pos = end + 2;
      continue;
    }
    if (input.startsWith('<!', lt)) {
      const end = input.indexOf('>', lt + 2);
      if (end === -1) throw new Error('Neuzavřená XML deklarace.');
      pos = end + 1;
      continue;
    }

    const gt = input.indexOf('>', lt + 1);
    if (gt === -1) throw new Error('Neplatný XML tag (chybí ">").');

    const inner = input.slice(lt + 1, gt).trim();
    pos = gt + 1;

    if (!inner) continue;

    if (inner.startsWith('/')) {
      const closingName = inner.slice(1).trim();
      const top = stack.pop();
      if (!top || top.el.tagName !== closingName) {
        throw new Error(`Neplatná XML struktura: neočekávaný uzavírací tag </${closingName}>.`);
      }
      continue;
    }

    const selfClosing = inner.endsWith('/');
    const tagBody = selfClosing ? inner.slice(0, -1).trim() : inner;
    const spaceIdx = tagBody.search(/\s/);
    const tagName = spaceIdx === -1 ? tagBody : tagBody.slice(0, spaceIdx);
    const attrPart = spaceIdx === -1 ? '' : tagBody.slice(spaceIdx + 1);

    const parsedAttrs = parseTagAttributes(attrPart);
    const nextNsMap = new Map(currentNsMap());
    const attrMap = new Map<string, string>();

    for (const [k, v] of parsedAttrs) {
      attrMap.set(k, v);
      if (k === 'xmlns') {
        nextNsMap.set('', v);
      } else if (k.startsWith('xmlns:')) {
        nextNsMap.set(k.slice(6), v);
      }
    }

    const nsAttrMap = new Map<string, string>();
    for (const [k, v] of parsedAttrs) {
      const colonIdx = k.indexOf(':');
      if (colonIdx > 0) {
        const prefix = k.slice(0, colonIdx);
        const local = k.slice(colonIdx + 1);
        const nsUri = nextNsMap.get(prefix) || '';
        nsAttrMap.set(`${nsUri}::${local}`, v);
      } else {
        nsAttrMap.set(`::${k}`, v);
      }
    }

    const colonIdx = tagName.indexOf(':');
    const prefix = colonIdx > 0 ? tagName.slice(0, colonIdx) : '';
    const localName = colonIdx > 0 ? tagName.slice(colonIdx + 1) : tagName;
    const namespaceURI = nextNsMap.get(prefix) ?? null;

    const el = new PureXmlElement(tagName, localName, namespaceURI, attrMap, nsAttrMap);

    if (stack.length > 0) {
      stack[stack.length - 1].el.childNodes.push(el);
    } else {
      rootChildren.push(el);
    }

    if (!selfClosing) {
      stack.push({ el, nsMap: nextNsMap });
    }
  }

  if (stack.length > 0) {
    throw new Error(`Neuzavřený XML element <${stack[stack.length - 1].el.tagName}>.`);
  }

  const documentElement = rootChildren[0] ?? null;
  if (!documentElement) {
    throw new Error('Prázdný XML dokument.');
  }

  return {
    documentElement,
    getElementsByTagNameNS(namespaceURI: string | null, localName: string): XmlElementLike[] {
      const out: PureXmlElement[] = [];
      const docNsMatch =
        namespaceURI === '*' ||
        (namespaceURI === null
          ? documentElement.namespaceURI === null
          : documentElement.namespaceURI === namespaceURI);
      const docLocalMatch = localName === '*' || documentElement.localName === localName;
      if (docNsMatch && docLocalMatch) out.push(documentElement);
      out.push(...documentElement.getElementsByTagNameNS(namespaceURI, localName));
      return out;
    },
    getElementsByTagName(qualifiedName: string): XmlElementLike[] {
      const out: PureXmlElement[] = [];
      if (qualifiedName === '*' || documentElement.tagName === qualifiedName) {
        out.push(documentElement);
      }
      out.push(...documentElement.getElementsByTagName(qualifiedName));
      return out;
    },
  };
}

export function parseOoxmlXml(
  xmlText: string,
  customParser?: (xml: string) => XmlDocumentLike
): XmlDocumentLike {
  if (customParser) {
    return customParser(xmlText);
  }
  if (typeof globalThis.DOMParser !== 'undefined') {
    const doc = new globalThis.DOMParser().parseFromString(xmlText, 'application/xml');
    const parserErrors = doc.getElementsByTagName('parsererror');
    if (parserErrors && parserErrors.length > 0) {
      throw new Error(`Chyba při parsování XML souboru .docx: ${parserErrors[0].textContent || 'neplatné XML'}`);
    }
    return doc as unknown as XmlDocumentLike;
  }
  return parseXmlFallback(xmlText);
}
