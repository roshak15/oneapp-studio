import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isEditableEventTarget,
  isInteractiveClickTarget,
} from '../shared/a11y/keyboardGuard';
import { RichInlineText } from '../shared/ui/RichInlineText';
import { SlideEditor } from '../features/studio/SlideEditor';
import { DocumentEditor } from '../features/studio/DocumentEditor';
import { DocumentViewer } from '../features/presenter/DocumentViewer';
import { NotificationProvider } from '../shared/ui/notifications/NotificationProvider';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import {
  applySectionSyncDiff,
  computeContentHashSync,
  computeSectionSyncDiff,
} from '../features/studio/MaterialSyncEngine';
import {
  DEFAULT_ANTI_CHEAT_SETTINGS,
  evaluateBlurEpisodeReturn,
  resolveAntiCheatSettings,
} from '../features/quiz/antiCheat';
import { StudentQuizRunner } from '../features/quiz/StudentQuizRunner';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { useSettingsStore } from '../core/store/useSettingsStore';
import {
  createInMemoryStorageDriver,
  getStorageClient,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import {
  createDefaultAppSettings,
  resetMigrationForTests,
  runLocalMigration,
} from '../services/storage/localMigration';
import {
  createWorkspaceFromSample,
  SAMPLE_TEMPLATES,
} from '../services/storage/sampleGallery';
import { createSyncMetadata } from '../core/types/legacy';
import type { LectureDeck } from '../core/types/presentation';
import type { StudyDocument } from '../core/types/document';
import type { PresentationDeck } from '../core/types/content';
import { parseMarkdownToAstPackage } from '../features/ingest/markdownAstParser';
import { splitMarkdownPackageIntoDecks } from '../features/ingest/lessonSplitter';

function createTestMiniDom() {
  const docListeners = new Map<string, Array<(ev: unknown) => void>>();
  const winListeners = new Map<string, Array<(ev: unknown) => void>>();
  let visibilityState: 'visible' | 'hidden' = 'visible';

  class MiniEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    defaultPrevented = false;
    target: unknown = null;
    currentTarget: unknown = null;
    _stopPropagation = false;
    constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.bubbles = Boolean(init?.bubbles);
      this.cancelable = Boolean(init?.cancelable);
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true;
    }
    stopPropagation() {
      this._stopPropagation = true;
    }
  }

  class MiniNode {
    nodeType: number;
    nodeName: string;
    childNodes: MiniNode[] = [];
    parentNode: MiniNode | null = null;
    ownerDocument: MiniDocument | null = null;
    _listeners = new Map<string, Array<(ev: unknown) => void>>();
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
      return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
    }
    appendChild<T extends MiniNode>(node: T): T {
      if (node.nodeType === 11) {
        for (const c of [...node.childNodes]) this.appendChild(c);
        return node;
      }
      if (node.parentNode) node.parentNode.removeChild(node);
      node.parentNode = this;
      node.ownerDocument = this.ownerDocument ?? (this instanceof MiniDocument ? this : null);
      this.childNodes.push(node);
      return node;
    }
    insertBefore<T extends MiniNode>(newNode: T, refNode: MiniNode | null): T {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.nodeType === 11) {
        for (const c of [...newNode.childNodes]) this.insertBefore(c, refNode);
        return newNode;
      }
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      if (idx === -1) return this.appendChild(newNode);
      newNode.parentNode = this;
      newNode.ownerDocument = this.ownerDocument ?? (this instanceof MiniDocument ? this : null);
      this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild<T extends MiniNode>(node: T): T {
      const idx = this.childNodes.indexOf(node);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        node.parentNode = null;
      }
      return node;
    }
    get textContent(): string {
      if (this instanceof MiniText) return this.data;
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(val: string) {
      this.childNodes = [];
      if (val) this.appendChild(new MiniText(String(val), this.ownerDocument));
    }
    addEventListener(type: string, fn: (ev: unknown) => void) {
      const arr = this._listeners.get(type) ?? [];
      arr.push(fn);
      this._listeners.set(type, arr);
    }
    removeEventListener(type: string, fn: (ev: unknown) => void) {
      const arr = this._listeners.get(type);
      if (arr) this._listeners.set(type, arr.filter((f) => f !== fn));
    }
    dispatchEvent(event: MiniEvent): boolean {
      event.target = this;
      const runChain = (startNode: MiniNode) => {
        let cur: MiniNode | null = startNode;
        while (cur && !event._stopPropagation) {
          event.currentTarget = cur;
          for (const fn of [...(cur._listeners.get(event.type) ?? [])]) fn(event);
          cur = event.bubbles ? cur.parentNode : null;
        }
      };
      runChain(this);
      return !event.defaultPrevented;
    }
  }

  class MiniText extends MiniNode {
    data: string;
    constructor(data: string, ownerDocument: MiniDocument | null = null) {
      super(3, '#text', ownerDocument);
      this.data = data;
    }
    get nodeValue() {
      return this.data;
    }
    set nodeValue(v: string) {
      this.data = v;
    }
  }

  class MiniComment extends MiniNode {
    data: string;
    constructor(data: string, ownerDocument: MiniDocument | null = null) {
      super(8, '#comment', ownerDocument);
      this.data = data;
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
    _value = '';
    _defaultValue = '';
    _valueDirty = false;
    checked = false;
    type = 'text';
    get value(): string {
      return this._value;
    }
    set value(v: string) {
      this._valueDirty = true;
      this._value = String(v ?? '');
    }
    get defaultValue(): string {
      return this._defaultValue;
    }
    set defaultValue(v: string) {
      this._defaultValue = String(v ?? '');
      if (!this._valueDirty) {
        this._value = this._defaultValue;
      }
    }
    get options(): MiniElement[] {
      return this.querySelectorAll('option');
    }
    classList = {
      add: (...cls: string[]) => {
        const set = new Set((this.className || '').split(/\s+/).filter(Boolean));
        cls.forEach((c) => set.add(c));
        this.className = Array.from(set).join(' ');
      },
      remove: (...cls: string[]) => {
        const rm = new Set(cls);
        this.className = (this.className || '').split(/\s+/).filter((c) => c && !rm.has(c)).join(' ');
      },
      contains: (cls: string) => (this.className || '').split(/\s+/).includes(cls),
    };
    constructor(tagName: string, ownerDocument: MiniDocument | null = null, ns: string | null = null) {
      super(1, tagName.toUpperCase(), ownerDocument);
      this.tagName = tagName.toUpperCase();
      this.namespaceURI = ns;
    }
    get className() {
      return this.attributes.get('class') ?? '';
    }
    set className(val: string) {
      this.attributes.set('class', val);
    }
    get id() {
      return this.attributes.get('id') ?? '';
    }
    set id(val: string) {
      this.attributes.set('id', val);
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'disabled') this.disabled = true;
      if (name === 'type') this.type = String(value);
    }
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'disabled') this.disabled = false;
    }
    hasAttribute(name: string) {
      return this.attributes.has(name);
    }
    focus() {}
    blur() {}
    scrollIntoView() {}
    attachEvent() {}
    detachEvent() {}
    click() {
      this.dispatchEvent(new MiniEvent('click', { bubbles: true, cancelable: true }));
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
  }

  class MiniInputElement extends MiniElement {
    get value(): string {
      return this._value;
    }
    set value(v: string) {
      this._valueDirty = true;
      this._value = String(v ?? '');
    }
  }
  class MiniTextAreaElement extends MiniElement {
    get value(): string {
      return this._value;
    }
    set value(v: string) {
      this._valueDirty = true;
      this._value = String(v ?? '');
    }
    get defaultValue(): string {
      return this._defaultValue;
    }
    set defaultValue(v: string) {
      this._defaultValue = String(v ?? '');
      if (!this._valueDirty) {
        this._value = this._defaultValue;
      }
    }
  }
  class MiniSelectElement extends MiniElement {
    get value(): string {
      return this._value;
    }
    set value(v: string) {
      this._value = String(v ?? '');
    }
  }
  class MiniIFrameElement extends MiniElement {}

  class MiniDocument extends MiniNode {
    documentElement: MiniElement;
    head: MiniElement;
    body: MiniElement;
    activeElement: MiniElement | null = null;
    defaultView: unknown = null;
    oninput: unknown = null;
    onchange: unknown = null;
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
    get visibilityState() {
      return visibilityState;
    }
    createElement(tag: string): MiniElement {
      const lower = tag.toLowerCase();
      if (lower === 'input') return new MiniInputElement(lower, this);
      if (lower === 'textarea') return new MiniTextAreaElement(lower, this);
      if (lower === 'select') return new MiniSelectElement(lower, this);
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
    querySelectorAll(selector: string): MiniElement[] {
      return this.documentElement.querySelectorAll(selector);
    }
    override addEventListener(type: string, fn: (ev: unknown) => void) {
      const arr = docListeners.get(type) ?? [];
      arr.push(fn);
      docListeners.set(type, arr);
    }
    override removeEventListener(type: string, fn: (ev: unknown) => void) {
      const arr = docListeners.get(type);
      if (arr) docListeners.set(type, arr.filter((f) => f !== fn));
    }
  }

  const miniDoc = new MiniDocument();
  const miniWin = {
    self: null as unknown,
    top: null as unknown,
    document: miniDoc,
    location: { search: '', href: 'http://localhost/' },
    HTMLElement: MiniElement,
    HTMLInputElement: MiniInputElement,
    HTMLTextAreaElement: MiniTextAreaElement,
    HTMLIFrameElement: MiniIFrameElement,
    Element: MiniElement,
    Node: MiniNode,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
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

  return {
    miniDoc,
    MiniEvent,
    triggerVisibilityHidden: () => {
      visibilityState = 'hidden';
      for (const fn of [...(docListeners.get('visibilitychange') ?? [])]) fn(new MiniEvent('visibilitychange'));
    },
    triggerPageHide: () => {
      for (const fn of [...(winListeners.get('pagehide') ?? [])]) fn(new MiniEvent('pagehide'));
    },
    fireInputChange: (el: MiniElement, nextValue: string) => {
      el.dispatchEvent(new MiniEvent('focusin', { bubbles: true }));
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, nextValue);
      else el.value = nextValue;
      el.dispatchEvent(new MiniEvent('input', { bubbles: true }));
      el.dispatchEvent(new MiniEvent('keyup', { bubbles: true }));
      el.dispatchEvent(new MiniEvent('change', { bubbles: true }));
    },
  };
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__' || entry === 'node_modules') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

describe('Phase 2 Track C: Multi-Block Studio, UX Fixes, Sync Engine, Keyboard & Humane Anti-Cheat', () => {
  beforeEach(() => {
    setStorageDriverForTests(createInMemoryStorageDriver());
    useWorkspaceStore.getState().resetForTests();
    useLibraryStore.getState().resetForTests();
    useSettingsStore.getState().resetSettingsForTests();
    resetMigrationForTests();
  });

  afterEach(() => {
    resetStorageClientForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('guards editable targets safely even on minimal DOM shims without closest()', () => {
    expect(isEditableEventTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(
      isEditableEventTarget({
        tagName: 'DIV',
        getAttribute: (name: string) => (name === 'contenteditable' ? 'true' : null),
      } as unknown as EventTarget)
    ).toBe(true);
    expect(isEditableEventTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);
    expect(isInteractiveClickTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(true);
    expect(isInteractiveClickTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);
  });

  it('renders RichInlineText with inline code, bold, and clickable [N] citations without dangerouslySetInnerHTML', () => {
    const html = renderToStaticMarkup(
      createElement(RichInlineText, {
        text: 'Použijte příkaz `grep -rn` pro **rychlé** vyhledání [1].',
      })
    );
    expect(html).toContain('<code');
    expect(html).toContain('grep -rn');
    expect(html).toContain('<strong');
    expect(html).toContain('href="#doc-source-1"');
  });

  it('renders multi-deck switcher and multi-block layout controls in SlideEditor while preserving legacy table compatibility', () => {
    const deck1: LectureDeck = {
      title: 'Část 1',
      subject: 'OS',
      author: 'Učitel',
      slides: [
        {
          id: 's1',
          title: 'Multi slide',
          type: 'theory',
          layout: 'split_2col',
          primaryBlocks: [{ id: 'b1', kind: 'markdown_prose', markdown: 'Vlevo' }],
          secondaryBlocks: [{ id: 'b2', kind: 'terminal', command: 'uname -a', output: 'Linux' }],
          content: { bullet_points: ['Vlevo'] },
        },
      ],
    };

    const canonicalDecks: PresentationDeck[] = [
      {
        id: 'd1',
        projectId: 'p1',
        title: 'Část 1',
        lessonPartIndex: 1,
        lessonPartTotal: 2,
        durationMinutes: 45,
        template: 'default',
        slides: [],
        sync: createSyncMetadata({ id: 'd1' }),
      },
      {
        id: 'd2',
        projectId: 'p1',
        title: 'Část 2',
        lessonPartIndex: 2,
        lessonPartTotal: 2,
        durationMinutes: 45,
        template: 'default',
        slides: [],
        sync: createSyncMetadata({ id: 'd2' }),
      },
    ];

    const multiHtml = renderToStaticMarkup(
      createElement(SlideEditor, {
        deck: deck1,
        decks: canonicalDecks,
        activeDeckId: 'd1',
        onSelectDeck: vi.fn(),
        activeSlideIndex: 0,
        onSelectSlide: vi.fn(),
        onUpdateDeck: vi.fn(),
      })
    );
    expect(multiHtml).toContain('Hodina 1/2');
    expect(multiHtml).toContain('Hodina 2/2');
    expect(multiHtml).toContain('Víceblokové rozvržení snímku');
    expect(multiHtml).toContain('Vedlejší sloupec');

    const legacyTableDeck: LectureDeck = {
      title: 'Legacy',
      subject: 'OS',
      author: 'Učitel',
      slides: [
        {
          id: 't1',
          title: 'Tabulka',
          type: 'table',
          content: { table: { headers: ['A'], rows: [['1']] } },
        },
      ],
    };
    const legacyHtml = renderToStaticMarkup(
      createElement(SlideEditor, {
        deck: legacyTableDeck,
        activeSlideIndex: 0,
        onSelectSlide: vi.fn(),
        onUpdateDeck: vi.fn(),
      })
    );
    expect(legacyHtml).toContain('Obsah tabulky upravíte přes „JSON snímku“ v poli „content.table“');
    expect(legacyHtml).toContain('Vizuální editor tabulky');
  });

  it('renders H1-H3 hierarchy, blocks[], inline formatting, and anchored bibliography in DocumentViewer', () => {
    const doc: StudyDocument = {
      id: 'doc-viewer-test',
      title: 'Bash Automatizace',
      subject: 'OS',
      author: 'Učitel',
      school: 'SPŠE',
      date: '2026',
      tags: ['bash'],
      summary: 'Přehled',
      learning_objectives: ['Cíl 1'],
      sections: [
        {
          id: 'sec-1',
          title: 'Hlavní kapitola [1]',
          level: 1,
          content: '',
          blocks: [
            { id: 'b1', kind: 'markdown_prose', markdown: 'Spusťte `crontab -e` pro plánování [1].' },
            { id: 'b2', kind: 'terminal', command: 'crontab -l', output: '0 2 * * * backup.sh' },
          ],
          subsections: [
            {
              id: 'sec-1-1',
              title: 'Podkapitola H3',
              level: 3,
              content: 'Detail `shebang` řádku.',
            },
          ],
        },
      ],
      review_questions: [],
      sources: [{ title: 'GNU Bash Manual', url: 'https://www.gnu.org/software/bash/manual/' }],
    };

    const html = renderToStaticMarkup(createElement(DocumentViewer, { document: doc }));
    expect(html).toContain('crontab -e');
    expect(html).toContain('href="#doc-source-1"');
    expect(html).toContain('id="doc-source-1"');
    expect(html).toContain('<h4');
    expect(html).toContain('Podkapitola H3');
  });

  it('MaterialSyncEngine preserves teacher-edited conflicts, orphan sections, and quiz_bank', () => {
    const deck: LectureDeck = {
      title: 'Lekce',
      subject: 'OS',
      author: 'Učitel',
      slides: [
        {
          id: 's1',
          sourceSectionId: 'sec-auto',
          title: 'Nový nadpis ze snímku',
          type: 'theory',
          content: { bullet_points: ['Aktualizovaný bod ze snímku'] },
        },
      ],
    };

    const existingDoc: StudyDocument = {
      id: 'doc-sync-test',
      title: 'Lekce',
      subject: 'OS',
      author: 'Učitel',
      school: 'SPŠE',
      date: '2026',
      tags: [],
      summary: 'Shrnutí',
      learning_objectives: [],
      sections: [
        {
          id: 'sec-auto',
          level: 2,
          title: 'Učitelem upravená kapitola',
          content: 'Vlastní poznámka učitele',
          sourceHash: 'deadbeef', // differs from current section hash -> teacher edited!
        },
        {
          id: 'sec-manual',
          level: 2,
          title: 'Ručně přidaná kapitola',
          content: 'Toto nebylo ve snímcích',
        },
      ],
      review_questions: [{ id: 'rq1', question: 'Otázka?', answer: 'Odpověď', difficulty: 'medium' }],
      quiz_bank: [
        {
          id: 'q1',
          type: 'multiple_choice',
          text: 'Test?',
          options: ['A', 'B'],
          correct_index: 0,
          points: 2,
        },
      ],
    };

    const diff = computeSectionSyncDiff(deck, existingDoc);
    expect(diff.conflictCount).toBe(1);
    expect(diff.preservedOrphanCount).toBe(1);

    // Default choices keep teacher conflict + preserve orphan + preserve quiz_bank
    const applied = applySectionSyncDiff(existingDoc, diff);
    expect(applied.sections.length).toBe(2);
    expect(applied.sections[0].title).toBe('Učitelem upravená kapitola');
    expect(applied.sections[1].id).toBe('sec-manual');
    expect(applied.quiz_bank?.length).toBe(1);
    expect(applied.review_questions.length).toBe(1);
    expect(computeContentHashSync({ a: 1 })).toBe(computeContentHashSync({ a: 1 }));
  });

  it('PresentationViewer installs a single window keydown handler (no double-advance)', async () => {
    const pvSource = readFileSync(join(process.cwd(), 'src/features/presenter/PresentationViewer.tsx'), 'utf8');
    const appSource = readFileSync(join(process.cwd(), 'src/app/App.tsx'), 'utf8');
    expect(pvSource.match(/window\.addEventListener\('keydown'/g)?.length ?? 0).toBe(1);
    expect(pvSource).not.toContain("el?.addEventListener('keydown'");
    expect(appSource).not.toContain("window.addEventListener('keydown'");
  });

  it('implements humane anti-cheat defaults, 1500ms grace window, and warn_threshold: 3 escalation', () => {
    expect(DEFAULT_ANTI_CHEAT_SETTINGS.antiCheatMode).toBe('warn_threshold');
    expect(DEFAULT_ANTI_CHEAT_SETTINGS.maxBlurWarnings).toBe(3);
    expect(DEFAULT_ANTI_CHEAT_SETTINGS.graceMs).toBe(1500);

    const resolved = resolveAntiCheatSettings(undefined);
    expect(resolved.antiCheatMode).toBe('warn_threshold');
    expect(resolved.maxBlurWarnings).toBe(3);

    // Quick accidental switch (< 1500 ms) -> logged but NOT penalized
    const shortBlur = evaluateBlurEpisodeReturn({
      startedAtMs: 1000,
      endedAtMs: 2100, // 1100 ms < 1500 ms
      reason: 'Ztráta fokusu okna',
      currentWarnings: 0,
      settings: resolved,
    });
    expect(shortBlur.penalized).toBe(false);
    expect(shortBlur.disqualify).toBe(false);
    expect(shortBlur.nextWarningCount).toBe(0);
    expect(shortBlur.incident.penalized).toBe(false);
    expect(shortBlur.incident.durationMs).toBe(1100);

    // Warnings 1, 2, 3 do NOT disqualify; 4th warning (> maxBlurWarnings=3) disqualifies
    const w1 = evaluateBlurEpisodeReturn({
      startedAtMs: 1000,
      endedAtMs: 3000,
      reason: 'Přepnutí záložky',
      currentWarnings: 0,
      settings: resolved,
    });
    expect(w1.penalized).toBe(true);
    expect(w1.nextWarningCount).toBe(1);
    expect(w1.disqualify).toBe(false);

    const w3 = evaluateBlurEpisodeReturn({
      startedAtMs: 1000,
      endedAtMs: 3000,
      reason: 'Přepnutí záložky',
      currentWarnings: 2,
      settings: resolved,
    });
    expect(w3.nextWarningCount).toBe(3);
    expect(w3.disqualify).toBe(false);

    const w4 = evaluateBlurEpisodeReturn({
      startedAtMs: 1000,
      endedAtMs: 3000,
      reason: 'Přepnutí záložky',
      currentWarnings: 3,
      settings: resolved,
    });
    expect(w4.nextWarningCount).toBe(4);
    expect(w4.disqualify).toBe(true);

    // Verify StudentQuizRunner intro renders Humane mode selector instead of checked strict checkbox
    const quizDoc: StudyDocument = {
      id: 'doc-quiz-test',
      title: 'Test',
      subject: 'OS',
      author: 'Učitel',
      school: 'SPŠE',
      date: '2026',
      tags: [],
      summary: '',
      learning_objectives: [],
      sections: [],
      review_questions: [],
      quiz_bank: [
        {
          id: 'q1',
          type: 'multiple_choice',
          text: 'Otázka 1?',
          options: ['A', 'B'],
          correct_index: 0,
          points: 1,
        },
      ],
    };
    const introHtml = renderToStaticMarkup(createElement(StudentQuizRunner, { document: quizDoc }));
    expect(introHtml).toContain('Humánní (3 varování před ukončením)');
  });

  it('verifies zero window.confirm/alert in src/, top-16 notifications, SettingsScreen hydration guard, force migration, and R2 store polish', async () => {
    // 1. Zero window.confirm / window.alert in src/ (excluding __tests__)
    const srcFiles = collectSourceFiles(join(process.cwd(), 'src'));
    const offenders: string[] = [];
    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      if (/window\.(confirm|alert)|\b(confirm|alert)\(/.test(content)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);

    // 2. NotificationProvider positioned at top-16 right-4 (away from bottom controls)
    const notifHtml = renderToStaticMarkup(
      createElement(NotificationProvider, null, createElement('div', null, 'child'))
    );
    expect(notifHtml).toContain('top-16 right-4');
    expect(notifHtml).not.toContain('bottom-4 right-4');

    // 3. SettingsScreen disables Save when !isHydrated
    useSettingsStore.setState({ isHydrated: false });
    const settingsHtml = renderToStaticMarkup(
      createElement(NotificationProvider, null, createElement(SettingsScreen))
    );
    expect(settingsHtml).toMatch(/disabled=""/);

    // 4. localMigration({ force: true }) rescues unmigrated settings without clobbering existing IDB items
    const storage = await getStorageClient();
    const baseSettings = createDefaultAppSettings();
    const existingSettings = {
      ...baseSettings,
      teacherProfile: {
        ...baseSettings.teacherProfile,
        displayName: 'Already In IDB',
        email: 'idb@spse.cz',
      },
    };
    await storage.saveSettings(existingSettings);

    // First run seeds migration marker; second forced run still does not overwrite existing IDB items
    await runLocalMigration({ storage });
    const forced = await runLocalMigration({ storage, force: true });
    expect(forced.errors).toEqual([]);
    const loadedSettings = await storage.getSettings();
    expect(loadedSettings?.teacherProfile.displayName).toBe('Already In IDB');

    // 5. useWorkspaceStore R2 polish: updateCurriculumRefs marks dirty + local_draft badge
    const { useAuthSyncStore } = await import('../core/store/useAuthSyncStore');
    const bundle = createWorkspaceFromSample(SAMPLE_TEMPLATES[0].id);
    await storage.saveWorkspaceBundle(bundle);
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    useWorkspaceStore.getState().updateCurriculumRefs([
      { planId: 'plan-2op', classCode: '2Op', unitId: 'u1' },
    ]);
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    expect(useAuthSyncStore.getState().syncBadge).toBe('local_draft');
  });

  it('flushPendingSave resolves without ReferenceError on null workspace, clean workspace, and visibilitychange/pagehide, and guards openWorkspace vs edits', async () => {
    const dom = createTestMiniDom();
    const dispose = useWorkspaceStore.getState().initWorkspaceLifecycleFlush();

    // 1. activeWorkspaceId === null
    expect(useWorkspaceStore.getState().activeWorkspaceId).toBeNull();
    await expect(useWorkspaceStore.getState().flushPendingSave()).resolves.toBeUndefined();

    // 2. visibilitychange(hidden) & pagehide on null workspace
    dom.triggerVisibilityHidden();
    dom.triggerPageHide();
    await Promise.resolve();

    // 3. Clean saved workspace (!isDirty && lastSavedAt !== null)
    const storage = await getStorageClient();
    const bundle = createWorkspaceFromSample(SAMPLE_TEMPLATES[0].id);
    await storage.saveWorkspaceBundle(bundle);
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    expect(useWorkspaceStore.getState().isDirty).toBe(false);
    expect(useWorkspaceStore.getState().lastSavedAt).not.toBeNull();
    await expect(useWorkspaceStore.getState().flushPendingSave()).resolves.toBeUndefined();

    dom.triggerVisibilityHidden();
    await Promise.resolve();

    // 4. Subsequent dirty edit still flushes cleanly (activeFlushPromise was not left stuck)
    useWorkspaceStore.getState().updateDeck({
      ...useWorkspaceStore.getState().legacyDeck!,
      title: 'Saved After Clean Flush',
    });
    await useWorkspaceStore.getState().flushPendingSave();
    const loadedAfter = await storage.loadWorkspaceBundle(bundle.workspace.id);
    expect(loadedAfter?.decks[0].title).toBe('Saved After Clean Flush');

    // 5. Edit made while openWorkspace(sameId) awaits loadWorkspaceBundle is not overwritten
    let releaseLoad!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseLoad = resolve;
    });
    const origLoad = storage.loadWorkspaceBundle.bind(storage);
    vi.spyOn(storage, 'loadWorkspaceBundle').mockImplementation(async (id) => {
      await gate;
      return origLoad(id);
    });

    const openPromise = useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    await Promise.resolve();
    useWorkspaceStore.getState().updateDeck({
      ...useWorkspaceStore.getState().legacyDeck!,
      title: 'In-Flight User Edit',
    });
    releaseLoad();
    const openResult = await openPromise;
    expect(openResult).toBeNull();
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('In-Flight User Edit');

    dispose();
  });

  it('DocumentEditor hides legacy duplicate fields on AST blocks[] sections, edits H2 & H3 blocks[], and persists through IDB + DocumentViewer', async () => {
    const dom = createTestMiniDom();
    const roots: Root[] = [];
    try {
      const md = [
        '# Lekce s podkapitolami',
        '',
        '## 1. Hlavní téma',
        '',
        'Úvodní odstavec hlavní sekce.',
        '',
        '### 1.1 Detailní podkapitola',
        '',
        'Původní text podkapitoly.',
      ].join('\n');

      const pkg = parseMarkdownToAstPackage(md);
      const bundle = splitMarkdownPackageIntoDecks(pkg, null);
      await useLibraryStore.getState().createWorkspaceFromCanonicalBundle(bundle);
      await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);

      const initialDoc = useWorkspaceStore.getState().legacyDocument!;
      expect(Array.isArray(initialDoc.sections[0].blocks)).toBe(true);
      expect(initialDoc.sections[0].subsections?.length).toBe(1);

      // Static check: legacy single-block labels are hidden when blocks[] exists
      const staticHtml = renderToStaticMarkup(
        createElement(
          NotificationProvider,
          null,
          createElement(DocumentEditor, {
            document: initialDoc,
            onUpdateDocument: vi.fn(),
          })
        )
      );
      expect(staticHtml).toContain('Strukturované bloky kapitoly');
      expect(staticHtml).not.toContain('Výkladový text (odstavec)');
      expect(staticHtml).not.toContain('Klíčové odrážky (jedna na řádek)');
      expect(staticHtml).toContain('1.1 Detailní podkapitola');

      // Interactive MiniDOM: mount DocumentEditor, edit root block, select H3 subsection and edit its block
      const container = dom.miniDoc.createElement('div');
      dom.miniDoc.body.appendChild(container);
      const root = createRoot(container as unknown as HTMLElement);
      roots.push(root);

      const renderEditor = async () => {
        const currentDoc = useWorkspaceStore.getState().legacyDocument!;
        await act(async () => {
          root.render(
            createElement(
              NotificationProvider,
              null,
              createElement(DocumentEditor, {
                document: currentDoc,
                onUpdateDocument: (nextDoc) => {
                  useWorkspaceStore.getState().updateDocument(nextDoc);
                },
              })
            )
          );
        });
      };

      await renderEditor();

      // Edit prose textarea of root section's blocks[0]
      const rootTextarea = container
        .querySelectorAll('textarea')
        .find((ta) => ta.value.includes('Úvodní odstavec hlavní sekce.'));
      expect(rootTextarea).toBeDefined();
      await act(async () => {
        dom.fireInputChange(rootTextarea!, 'Upravený odstavec hlavní sekce.');
      });
      await renderEditor();

      // Click H3 subsection in sidebar
      const subItem = container
        .querySelectorAll('div')
        .find((el) => el.className.includes('ml-2') && el.textContent.includes('1.1 Detailní podkapitola'));
      expect(subItem).toBeDefined();
      await act(async () => {
        subItem!.click();
      });

      const subTextarea = container
        .querySelectorAll('textarea')
        .find((ta) => ta.value.includes('Původní text podkapitoly.'));
      expect(subTextarea).toBeDefined();
      await act(async () => {
        dom.fireInputChange(subTextarea!, 'Upravený text H3 podkapitoly.');
      });

      await useWorkspaceStore.getState().flushPendingSave();
      await useWorkspaceStore.getState().closeWorkspace();
      await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);

      const reopenedDoc = useWorkspaceStore.getState().legacyDocument!;
      const reopenedViewerHtml = renderToStaticMarkup(
        createElement(DocumentViewer, { document: reopenedDoc })
      );
      expect(reopenedViewerHtml).toContain('Upravený odstavec hlavní sekce.');
      expect(reopenedViewerHtml).toContain('Upravený text H3 podkapitoly.');
      expect(reopenedViewerHtml).not.toContain('Původní text podkapitoly.');
    } finally {
      for (const r of roots) {
        await act(async () => {
          r.unmount();
        });
      }
    }
  });

  it('MaterialSyncEngine disambiguates duplicate sourceSectionId and preserves AST blocks[] sections without sourceHash', () => {
    const deck: LectureDeck = {
      title: 'Stránkovaná prezentace',
      subject: 'OS',
      author: 'Učitel',
      slides: [
        {
          id: 's1',
          sourceSectionId: 'sec-shared',
          title: 'Tabulka (1/2)',
          type: 'table',
          content: { table: { headers: ['A'], rows: [['1']] } },
        },
        {
          id: 's2',
          sourceSectionId: 'sec-shared',
          title: 'Tabulka (2/2)',
          type: 'table',
          content: { table: { headers: ['A'], rows: [['2']] } },
        },
      ],
    };

    const emptyDoc: StudyDocument = {
      id: 'doc-dup-id',
      title: 'Stránkovaná prezentace',
      subject: 'OS',
      author: 'Učitel',
      school: 'SPŠE',
      date: '2026',
      tags: [],
      summary: '',
      learning_objectives: [],
      sections: [],
      review_questions: [],
    };

    const dupDiff = computeSectionSyncDiff(deck, emptyDoc);
    const appliedDup = applySectionSyncDiff(emptyDoc, dupDiff);
    expect(appliedDup.sections.map((s) => s.id)).toEqual(['sec-shared', 'sec-shared-2']);

    // AST-imported blocks[] section without sourceHash defaults to keep_existing
    const astDoc: StudyDocument = {
      ...emptyDoc,
      sections: [
        {
          id: 'sec-shared',
          title: 'Bohatá AST sekce',
          level: 2,
          content: '',
          blocks: [
            { id: 'b1', kind: 'markdown_prose', markdown: 'Původní AST výklad.' },
            { id: 'b2', kind: 'terminal', command: 'uname -a', output: 'Linux' },
          ],
        },
      ],
    };

    const astDiff = computeSectionSyncDiff(
      { ...deck, slides: [deck.slides[0]] },
      astDoc
    );
    expect(astDiff.items[0].defaultAction).toBe('keep_existing');
    const appliedAst = applySectionSyncDiff(astDoc, astDiff);
    expect(appliedAst.sections[0].blocks?.length).toBe(2);
    expect(appliedAst.sections[0].title).toBe('Bohatá AST sekce');
  });

  it('RichInlineText avoids text-white, DocumentViewer searches blocks[] and subsections, and StudentQuizRunner bottom submit opens confirmation dialog', async () => {
    // 1. RichInlineText contrast
    const richHtml = renderToStaticMarkup(
      createElement(RichInlineText, {
        text: '**Tučný text** a *kurzíva* a <b>HTML tučné</b>.',
      })
    );
    expect(richHtml).not.toContain('text-white');
    expect(richHtml).not.toContain('text-slate-200');
    expect(richHtml).toContain('text-inherit');

    // 2. DocumentViewer searches inside blocks[] and subsections
    const dom = createTestMiniDom();
    const roots: Root[] = [];
    try {
      const searchDoc: StudyDocument = {
        id: 'doc-search',
        title: 'Vyhledávání v AST',
        subject: 'OS',
        author: 'Učitel',
        school: 'SPŠE',
        date: '2026',
        tags: [],
        summary: 'Shrnutí',
        learning_objectives: [],
        sections: [
          {
            id: 'sec-alpha',
            title: 'První kapitola',
            level: 2,
            content: '',
            blocks: [{ id: 'b1', kind: 'terminal', command: 'rsync -avn', output: 'dry run' }],
          },
          {
            id: 'sec-beta',
            title: 'Druhá kapitola',
            level: 2,
            content: '',
            blocks: [{ id: 'b2', kind: 'markdown_prose', markdown: 'Obecný úvod.' }],
            subsections: [
              {
                id: 'sec-beta-sub',
                title: 'Tajemství inode',
                level: 3,
                content: 'Ukazatel na datové bloky.',
              },
            ],
          },
        ],
        review_questions: [],
      };

      const vContainer = dom.miniDoc.createElement('div');
      dom.miniDoc.body.appendChild(vContainer);
      const vRoot = createRoot(vContainer as unknown as HTMLElement);
      roots.push(vRoot);
      await act(async () => {
        vRoot.render(createElement(DocumentViewer, { document: searchDoc }));
      });

      const paper = vContainer
        .querySelectorAll('div')
        .find((el) => el.id === 'spse-document-paper');
      expect(paper).toBeDefined();

      const searchInput = vContainer
        .querySelectorAll('input')
        .find((inp) => inp.getAttribute('placeholder') === 'Hledat ve výpiscích...');
      expect(searchInput).toBeDefined();

      await act(async () => {
        dom.fireInputChange(searchInput!, 'rsync');
      });
      expect(paper!.textContent).toContain('První kapitola');
      expect(paper!.textContent).not.toContain('Druhá kapitola');

      await act(async () => {
        dom.fireInputChange(searchInput!, 'inode');
      });
      expect(paper!.textContent).toContain('Druhá kapitola');
      expect(paper!.textContent).not.toContain('První kapitola');

      // 3. StudentQuizRunner bottom "Dokončit a odevzdat test" opens alertdialog confirmation
      const quizDoc: StudyDocument = {
        id: 'doc-confirm-quiz',
        title: 'Krátký test',
        subject: 'OS',
        author: 'Učitel',
        school: 'SPŠE',
        date: '2026',
        tags: [],
        summary: '',
        learning_objectives: [],
        sections: [],
        review_questions: [],
        quiz_bank: [
          {
            id: 'q1',
            type: 'multiple_choice',
            text: 'Otázka 1?',
            options: ['A', 'B'],
            correct_index: 0,
            points: 1,
          },
        ],
      };

      const qContainer = dom.miniDoc.createElement('div');
      dom.miniDoc.body.appendChild(qContainer);
      const qRoot = createRoot(qContainer as unknown as HTMLElement);
      roots.push(qRoot);
      await act(async () => {
        qRoot.render(createElement(StudentQuizRunner, { document: quizDoc }));
      });

      const startBtn = qContainer
        .querySelectorAll('button')
        .find((b) => b.textContent.includes('Zahájit test'));
      expect(startBtn).toBeDefined();
      await act(async () => {
        startBtn!.click();
      });

      const bottomFinishBtn = qContainer
        .querySelectorAll('button')
        .find((b) => b.textContent.includes('Dokončit a odevzdat test'));
      expect(bottomFinishBtn).toBeDefined();
      await act(async () => {
        bottomFinishBtn!.click();
      });

      expect(qContainer.textContent).toContain('Opravdu odevzdat test?');
      expect(qContainer.textContent).toContain('Potvrdit odevzdání');
      expect(qContainer.textContent).not.toContain('Výsledek testu');
    } finally {
      for (const r of roots) {
        await act(async () => {
          r.unmount();
        });
      }
    }
  });
});
