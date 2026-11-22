import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';

function createMockLocalStorage(initial?: Record<string, string>) {
  const map = new Map<string, string>(Object.entries(initial || {}));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
  };
}

function escapeHtmlAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function renderClientToHtml(
  element: ReactElement,
  options?: {
    userAgent?: string;
    afterMount?: () => void;
    interact?: (ctx: {
      container: {
        querySelectorAll: (selector: string) => Array<{
          textContent: string;
          disabled: boolean;
          dispatchEvent: (ev: Event) => boolean;
        }>;
        toHtml: () => string;
      };
    }) => void | Promise<void>;
  }
): Promise<string> {
  type ListenerEntry = { listener: (ev: unknown) => void; capture: boolean };
  const localStorage = createMockLocalStorage();

  class MiniEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    defaultPrevented = false;
    propagationStopped = false;
    target: MiniNode | null = null;
    currentTarget: MiniNode | null = null;

    constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.bubbles = Boolean(init?.bubbles);
      this.cancelable = Boolean(init?.cancelable);
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true;
    }
    stopPropagation() {
      this.propagationStopped = true;
    }
    stopImmediatePropagation() {
      this.propagationStopped = true;
    }
  }

  class MiniNode {
    nodeType: number;
    nodeName: string;
    parentNode: MiniNode | null = null;
    childNodes: MiniNode[] = [];
    ownerDocument: MiniDocument | null = null;
    private listeners = new Map<string, ListenerEntry[]>();

    constructor(nodeType: number, nodeName: string, ownerDocument: MiniDocument | null = null) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
      this.ownerDocument = ownerDocument;
    }
    get firstChild(): MiniNode | null {
      return this.childNodes[0] ?? null;
    }
    get lastChild(): MiniNode | null {
      return this.childNodes[this.childNodes.length - 1] ?? null;
    }
    get nextSibling(): MiniNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? this.parentNode.childNodes[idx + 1] ?? null : null;
    }
    get previousSibling(): MiniNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx > 0 ? this.parentNode.childNodes[idx - 1] ?? null : null;
    }
    get textContent(): string {
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(value: string) {
      for (const child of [...this.childNodes]) this.removeChild(child);
      if (value) this.appendChild(new MiniText(String(value), this.ownerDocument));
    }
    toHtml(): string {
      return this.childNodes.map((c) => c.toHtml()).join('');
    }
    appendChild(child: MiniNode): MiniNode {
      if (child.nodeType === 11) {
        for (const fragChild of [...child.childNodes]) this.appendChild(fragChild);
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(newNode: MiniNode, refNode: MiniNode | null): MiniNode {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.nodeType === 11) {
        for (const fragChild of [...newNode.childNodes]) this.insertBefore(fragChild, refNode);
        return newNode;
      }
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      if (idx === -1) return this.appendChild(newNode);
      newNode.parentNode = this;
      this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild(child: MiniNode): MiniNode {
      const idx = this.childNodes.indexOf(child);
      if (idx !== -1) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    replaceChild(newChild: MiniNode, oldChild: MiniNode): MiniNode {
      this.insertBefore(newChild, oldChild);
      this.removeChild(oldChild);
      return oldChild;
    }
    addEventListener(type: string, listener: (ev: unknown) => void, optionsArg?: boolean | { capture?: boolean }) {
      const capture = typeof optionsArg === 'boolean' ? optionsArg : Boolean(optionsArg?.capture);
      const list = this.listeners.get(type) ?? [];
      list.push({ listener, capture });
      this.listeners.set(type, list);
    }
    removeEventListener(type: string, listener: (ev: unknown) => void, optionsArg?: boolean | { capture?: boolean }) {
      const capture = typeof optionsArg === 'boolean' ? optionsArg : Boolean(optionsArg?.capture);
      const list = this.listeners.get(type);
      if (!list) return;
      this.listeners.set(
        type,
        list.filter((entry) => entry.listener !== listener || entry.capture !== capture)
      );
    }
    dispatchEvent(event: MiniEvent): boolean {
      event.target = this;
      const chain: MiniNode[] = [this];
      let curr: MiniNode | null = this.parentNode;
      while (curr) {
        chain.push(curr);
        curr = curr.parentNode;
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        if (event.propagationStopped) break;
        const node = chain[i];
        event.currentTarget = node;
        for (const entry of [...(node.listeners.get(event.type) ?? [])]) {
          if (entry.capture) entry.listener(event);
        }
      }
      for (let i = 0; i < chain.length; i++) {
        if (event.propagationStopped) break;
        if (i > 0 && !event.bubbles) break;
        const node = chain[i];
        event.currentTarget = node;
        for (const entry of [...(node.listeners.get(event.type) ?? [])]) {
          if (!entry.capture) entry.listener(event);
        }
      }
      return !event.defaultPrevented;
    }
  }

  class MiniText extends MiniNode {
    data: string;
    constructor(data: string, ownerDocument: MiniDocument | null = null) {
      super(3, '#text', ownerDocument);
      this.data = data;
    }
    get nodeValue(): string {
      return this.data;
    }
    set nodeValue(val: string) {
      this.data = val;
    }
    get textContent(): string {
      return this.data;
    }
    set textContent(val: string) {
      this.data = val;
    }
    override toHtml(): string {
      return this.data;
    }
  }

  class MiniComment extends MiniNode {
    data: string;
    constructor(data: string, ownerDocument: MiniDocument | null = null) {
      super(8, '#comment', ownerDocument);
      this.data = data;
    }
    override toHtml(): string {
      return '';
    }
  }

  class MiniFragment extends MiniNode {
    constructor(ownerDocument: MiniDocument | null = null) {
      super(11, '#document-fragment', ownerDocument);
    }
  }

  class MiniElement extends MiniNode {
    tagName: string;
    namespaceURI: string | null;
    attributes = new Map<string, string>();
    style: Record<string, unknown> = {
      setProperty(prop: string, val: string) {
        this[prop] = val;
      },
      removeProperty(prop: string) {
        delete this[prop];
      },
    };
    disabled = false;
    selected = false;
    defaultSelected = false;
    value = '';
    checked = false;
    type = '';

    constructor(tagName: string, ownerDocument: MiniDocument | null = null, ns: string | null = null) {
      super(1, tagName.toUpperCase(), ownerDocument);
      this.tagName = tagName.toUpperCase();
      this.namespaceURI = ns;
    }
    get className(): string {
      return this.attributes.get('class') ?? '';
    }
    set className(val: string) {
      this.attributes.set('class', val);
    }
    get id(): string {
      return this.attributes.get('id') ?? '';
    }
    set id(val: string) {
      this.attributes.set('id', val);
    }
    get placeholder(): string {
      return this.attributes.get('placeholder') ?? '';
    }
    set placeholder(val: string) {
      this.attributes.set('placeholder', val);
    }
    get options(): MiniElement[] {
      return this.querySelectorAll('option');
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'disabled') this.disabled = true;
    }
    getAttribute(name: string): string | null {
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'disabled') this.disabled = false;
    }
    hasAttribute(name: string): boolean {
      return this.attributes.has(name);
    }
    focus() {}
    blur() {}
    scrollIntoView() {}
    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 };
    }
    querySelectorAll(selector: string): MiniElement[] {
      const matches: MiniElement[] = [];
      const wantedTag = selector.toUpperCase();
      const walk = (node: MiniNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MiniElement) {
            if (child.tagName === wantedTag) matches.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return matches;
    }
    override toHtml(): string {
      const tag = this.tagName.toLowerCase();
      const attrs = Array.from(this.attributes.entries())
        .map(([k, v]) => ` ${k}="${escapeHtmlAttr(v)}"`)
        .join('');
      const inner = this.childNodes.map((c) => c.toHtml()).join('');
      return `<${tag}${attrs}>${inner}</${tag}>`;
    }
  }

  class MiniInputElement extends MiniElement {}
  class MiniTextAreaElement extends MiniElement {}
  class MiniIFrameElement extends MiniElement {}

  class MiniDocument extends MiniNode {
    documentElement: MiniElement;
    head: MiniElement;
    body: MiniElement;
    activeElement: MiniElement | null = null;
    defaultView: unknown = null;

    constructor() {
      super(9, '#document', null);
      this.ownerDocument = this;
      this.documentElement = new MiniElement('html', this);
      this.head = new MiniElement('head', this);
      this.body = new MiniElement('body', this);
      this.appendChild(this.documentElement);
      this.documentElement.appendChild(this.head);
      this.documentElement.appendChild(this.body);
    }
    createElement(tag: string): MiniElement {
      const lower = tag.toLowerCase();
      if (lower === 'input') return new MiniInputElement(lower, this);
      if (lower === 'textarea') return new MiniTextAreaElement(lower, this);
      return new MiniElement(lower, this);
    }
    createElementNS(ns: string, tag: string): MiniElement {
      return new MiniElement(tag, this, ns);
    }
    createTextNode(text: string): MiniText {
      return new MiniText(text, this);
    }
    createComment(data: string): MiniComment {
      return new MiniComment(data, this);
    }
    createDocumentFragment(): MiniFragment {
      return new MiniFragment(this);
    }
  }

  const miniDoc = new MiniDocument();
  const winListeners = new Map<string, Array<(ev: unknown) => void>>();
  const miniWin = {
    self: null as unknown,
    top: null as unknown,
    document: miniDoc,
    localStorage,
    location: { search: '', href: 'http://localhost/' },
    HTMLElement: MiniElement,
    HTMLInputElement: MiniInputElement,
    HTMLTextAreaElement: MiniTextAreaElement,
    HTMLIFrameElement: MiniIFrameElement,
    Element: MiniElement,
    Node: MiniNode,
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const arr = winListeners.get(type) ?? [];
      arr.push(fn);
      winListeners.set(type, arr);
    },
    removeEventListener: (type: string, fn: (ev: unknown) => void) => {
      const arr = winListeners.get(type);
      if (arr) winListeners.set(type, arr.filter((f) => f !== fn));
    },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    setTimeout,
    clearTimeout,
  };
  miniWin.self = miniWin;
  miniWin.top = miniWin;
  miniDoc.defaultView = miniWin;

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', miniWin);
  vi.stubGlobal('document', miniDoc);
  vi.stubGlobal('navigator', {
    onLine: true,
    userAgent: options?.userAgent ?? 'vitest-node',
  });
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('HTMLElement', MiniElement);
  vi.stubGlobal('HTMLInputElement', MiniInputElement);
  vi.stubGlobal('HTMLTextAreaElement', MiniTextAreaElement);
  vi.stubGlobal('HTMLIFrameElement', MiniIFrameElement);
  vi.stubGlobal('Element', MiniElement);
  vi.stubGlobal('Node', MiniNode);
  vi.stubGlobal('Text', MiniText);
  vi.stubGlobal('Comment', MiniComment);
  vi.stubGlobal('DocumentFragment', MiniFragment);
  vi.stubGlobal('Event', MiniEvent);
  vi.stubGlobal('MouseEvent', MiniEvent);
  vi.stubGlobal('KeyboardEvent', MiniEvent);
  vi.stubGlobal('CustomEvent', MiniEvent);
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  vi.stubGlobal('getComputedStyle', miniWin.getComputedStyle);

  const container = miniDoc.createElement('div');
  miniDoc.body.appendChild(container);
  const root: Root = createRoot(container as unknown as HTMLElement);

  try {
    await act(async () => {
      root.render(element);
    });
    if (options?.afterMount) {
      await act(async () => {
        options.afterMount?.();
      });
    }
    if (options?.interact) {
      await options.interact({
        container: container as unknown as {
          querySelectorAll: (selector: string) => Array<{
            textContent: string;
            disabled: boolean;
            dispatchEvent: (ev: Event) => boolean;
          }>;
          toHtml: () => string;
        },
      });
    }
    return container.toHtml();
  } finally {
    await act(async () => {
      root.unmount();
    });
    vi.unstubAllGlobals();
  }
}
