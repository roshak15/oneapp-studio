// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ContentPackSchema } from '../features/cmdlab/types/content';
import {
  CMDLAB_PACK_IDS,
  CMDLAB_PACK_LABELS,
  CURRICULUM_CMDLAB_RECOMMENDATIONS,
  getDefaultCmdLabPackForClass,
  getRecommendedCmdLabPacks,
  resolveCmdLabPackFromSearch,
} from '../features/cmdlab/packCatalog';
import { useGameStore } from '../features/cmdlab/store/gameStore';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import { CmdLabWorkspace } from '../features/cmdlab/CmdLabWorkspace';
import { App } from '../app/App';

const PRESENTER_ROOT = resolve(__dirname, '../..');

describe('CmdLab integration & code-splitting guarantees', () => {
  it('validates all 9 copied CmdLab JSON packs in public/content/ against ContentPackSchema', () => {
    for (const packId of CMDLAB_PACK_IDS) {
      const packPath = resolve(PRESENTER_ROOT, `public/content/${packId}.json`);
      const parsed = JSON.parse(readFileSync(packPath, 'utf-8')) as unknown;
      const validation = ContentPackSchema.safeParse(parsed);
      expect(validation.success, `Pack ${packId} failed ContentPackSchema`).toBe(true);
      if (validation.success) {
        expect(validation.data.packId).toBe(packId);
        expect(validation.data.tasks.length).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('maps every curriculum class (2Op, 3Op, 4Op, 4Ky) to valid CmdLab packs', () => {
    const classes = ['2Op', '3Op', '4Op', '4Ky'] as const;
    for (const cls of classes) {
      const recommended = getRecommendedCmdLabPacks(cls);
      expect(recommended.length).toBeGreaterThan(0);
      for (const packId of recommended) {
        expect(CMDLAB_PACK_IDS).toContain(packId);
      }
      expect(getDefaultCmdLabPackForClass(cls)).toBe(CURRICULUM_CMDLAB_RECOMMENDATIONS[cls][0]);
    }
    expect(getDefaultCmdLabPackForClass(undefined)).toBe('linux-text-tools');
  });

  it('resolves ?pack= query parameter cleanly across valid and empty values', () => {
    expect(resolveCmdLabPackFromSearch('?pack=firewall-ufw')).toBe('firewall-ufw');
    expect(resolveCmdLabPackFromSearch('?foo=bar&pack=%20log-forge%20')).toBe('log-forge');
    expect(resolveCmdLabPackFromSearch('?pack=   ')).toBeNull();
    expect(resolveCmdLabPackFromSearch('')).toBeNull();
  });

  it('preserves optional StudyDocument.cmdlabPackId without disrupting prepareMaterialImport', () => {
    const bundle = {
      schema: 'spse-studio/v1',
      slides: [{ id: 's1', title: 'UFW Firewall', type: 'theory', content: { bullet_points: ['Default deny'] } }],
      document: {
        id: 'doc-fw',
        title: 'Firewall UFW',
        subject: 'Kybernetická bezpečnost',
        author: 'Učitel',
        school: 'SPŠE',
        date: '2026-11-17',
        tags: ['firewall'],
        summary: 'Shrnutí',
        learning_objectives: ['Nastavit UFW'],
        sections: [],
        review_questions: [],
        cmdlabPackId: 'firewall-ufw',
      },
    };
    const res = prepareMaterialImport(bundle);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.material.document.cmdlabPackId).toBe('firewall-ufw');
    }
  });

  describe('SafetyQuiz inline error state (no window.alert)', () => {
    beforeEach(() => {
      const packPath = resolve(PRESENTER_ROOT, 'public/content/disk-management.json');
      const pack = ContentPackSchema.parse(JSON.parse(readFileSync(packPath, 'utf-8')));
      useGameStore.getState().loadCustomPack(pack);
    });

    it('sets inline safetyQuizError on wrong answer and clears on correct answer', () => {
      const store = useGameStore.getState();
      const destructiveIdx = store.currentPack!.tasks.findIndex((t) => t.safety === 'destructive');
      expect(destructiveIdx).toBeGreaterThanOrEqual(0);
      store.selectTask(destructiveIdx);

      const task = useGameStore.getState().currentPack!.tasks[destructiveIdx];
      const correctIdx = task.safetyQuiz?.correctIndex ?? 0;
      const wrongIdx = correctIdx === 0 ? 1 : 0;

      useGameStore.getState().answerSafetyQuiz(wrongIdx);
      expect(useGameStore.getState().safetyQuizError).toBeTruthy();
      expect(useGameStore.getState().isTaskCompleted).toBe(false);

      useGameStore.getState().answerSafetyQuiz(correctIdx);
      expect(useGameStore.getState().safetyQuizError).toBeNull();
      expect(useGameStore.getState().isTaskCompleted).toBe(true);
      expect(useGameStore.getState().isSafetyModalOpen).toBe(false);
    });
  });

  it('preserves lazy boundaries in App.tsx, MaterialPanels.tsx, pptxMasterInjector.ts, and export/registry.ts', () => {
    const appSrc = readFileSync(resolve(PRESENTER_ROOT, 'src/app/App.tsx'), 'utf-8');
    expect(appSrc).toContain("import('../features/cmdlab/CmdLabWorkspace')");
    expect(appSrc).toContain("import('../features/ingest/UniversalIngestHub')");
    expect(appSrc).toContain("import('../features/quiz/StudentQuizRunner')");
    expect(appSrc).toContain("import('../features/ai/AiStudio')");
    expect(appSrc).not.toMatch(/^import\s+\{[^}]*CmdLabWorkspace[^}]*\}\s+from/m);

    const panelsSrc = readFileSync(resolve(PRESENTER_ROOT, 'src/features/studio/MaterialPanels.tsx'), 'utf-8');
    expect(panelsSrc).toContain("import('./DocumentEditor')");
    expect(panelsSrc).toContain("import('../presenter/DocumentViewer')");
    expect(panelsSrc).toContain("import('./TestEditor')");
    expect(panelsSrc).toContain("import('../quiz/TestViewer')");
    expect(panelsSrc).toContain("import('../publish/ExportScreen')");
    expect(panelsSrc).toContain("import('./documentConverter')");

    const injectorSrc = readFileSync(
      resolve(PRESENTER_ROOT, 'src/features/publish/exporters/pptxMasterInjector.ts'),
      'utf-8'
    );
    expect(injectorSrc).not.toMatch(/^import\s+PptxGenJS\s+from\s+['"]pptxgenjs['"]/m);
    expect(injectorSrc).toContain("await import('pptxgenjs')");

    const registrySrc = readFileSync(
      resolve(PRESENTER_ROOT, 'src/features/publish/exporters/registry.ts'),
      'utf-8'
    );
    expect(registrySrc).not.toMatch(/^(?!import\s+type\b)import\s+.*from\s+['"]\.\/pptxExport['"]/m);
    expect(registrySrc).not.toMatch(/^(?!import\s+type\b)import\s+.*from\s+['"]\.\/classroomPublish['"]/m);
  });

  it('gates lazy modals in App.tsx and routes Vite virtual helpers out of vendor-jspdf', () => {
    const appSrc = readFileSync(resolve(PRESENTER_ROOT, 'src/app/App.tsx'), 'utf-8');
    expect(appSrc).toContain('{isGeneratorOpen && (');
    expect(appSrc).toContain('{isStorageOpen && (');
    expect(appSrc).toContain('{isExportOpen && (');
    expect(appSrc).toContain('{isCurriculumModalOpen && (');

    const viteSrc = readFileSync(resolve(PRESENTER_ROOT, 'vite.config.ts'), 'utf-8');
    const preloadIdx = viteSrc.indexOf("id.includes('vite/preload-helper')");
    const commonjsIdx = viteSrc.indexOf("id.includes('commonjsHelpers')");
    const nodeModulesGuardIdx = viteSrc.indexOf("if (!id.includes('node_modules')) return;");
    expect(preloadIdx).toBeGreaterThan(-1);
    expect(commonjsIdx).toBeGreaterThan(-1);
    expect(nodeModulesGuardIdx).toBeGreaterThan(-1);
    expect(preloadIdx).toBeLessThan(nodeModulesGuardIdx);
    expect(commonjsIdx).toBeLessThan(nodeModulesGuardIdx);
    expect(viteSrc).toContain("return 'vendor-react';");
  });

  describe('React 19 UI regression: intra-session pack switching & ?pack= ownership', () => {
    const savedGlobals: Record<string, PropertyDescriptor | undefined> = {};
    const globalKeys = [
      'window',
      'document',
      'navigator',
      'localStorage',
      'HTMLElement',
      'HTMLInputElement',
      'HTMLTextAreaElement',
      'HTMLIFrameElement',
      'Element',
      'Node',
      'Text',
      'Comment',
      'DocumentFragment',
      'Event',
      'MouseEvent',
      'KeyboardEvent',
      'CustomEvent',
      'MutationObserver',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'getComputedStyle',
      'fetch',
      'IS_REACT_ACT_ENVIRONMENT',
    ] as const;

    let activeRoots: Root[] = [];
    let fetchedPacks: string[] = [];

    function setupMinimalDom(initialSearch: string) {
      type ListenerEntry = { listener: (ev: unknown) => void; capture: boolean };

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
          for (const child of [...this.childNodes]) {
            this.removeChild(child);
          }
          if (value) {
            this.appendChild(new MiniText(String(value), this.ownerDocument));
          }
        }

        appendChild(child: MiniNode): MiniNode {
          if (child.nodeType === 11) {
            for (const fragChild of [...child.childNodes]) {
              this.appendChild(fragChild);
            }
            return child;
          }
          if (child.parentNode) {
            child.parentNode.removeChild(child);
          }
          child.parentNode = this;
          this.childNodes.push(child);
          return child;
        }

        insertBefore(newNode: MiniNode, refNode: MiniNode | null): MiniNode {
          if (!refNode) return this.appendChild(newNode);
          if (newNode.nodeType === 11) {
            for (const fragChild of [...newNode.childNodes]) {
              this.insertBefore(fragChild, refNode);
            }
            return newNode;
          }
          if (newNode.parentNode) {
            newNode.parentNode.removeChild(newNode);
          }
          const idx = this.childNodes.indexOf(refNode);
          if (idx === -1) {
            return this.appendChild(newNode);
          }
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

        addEventListener(type: string, listener: (ev: unknown) => void, options?: boolean | { capture?: boolean }) {
          const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
          const list = this.listeners.get(type) ?? [];
          list.push({ listener, capture });
          this.listeners.set(type, list);
        }

        removeEventListener(type: string, listener: (ev: unknown) => void, options?: boolean | { capture?: boolean }) {
          const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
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
        value = '';
        checked = false;
        type = '';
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
            const removeSet = new Set(cls);
            this.className = (this.className || '')
              .split(/\s+/)
              .filter((c) => c && !removeSet.has(c))
              .join(' ');
          },
          contains: (cls: string) => (this.className || '').split(/\s+/).includes(cls),
        };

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
        get innerHTML(): string {
          return this.textContent;
        }
        set innerHTML(val: string) {
          this.textContent = val;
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
        querySelectorAll(selector: string): MiniElement[] {
          return this.documentElement.querySelectorAll(selector);
        }
      }

      const storageMap = new Map<string, string>();
      const miniStorage = {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, String(v));
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
        clear: () => {
          storageMap.clear();
        },
      };

      const miniDoc = new MiniDocument();
      const windowListeners = new Map<string, Array<(ev: unknown) => void>>();
      const miniWindow = {
        document: miniDoc,
        location: { search: initialSearch, href: `http://localhost/${initialSearch}` },
        localStorage: miniStorage,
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
          const arr = windowListeners.get(type) ?? [];
          arr.push(fn);
          windowListeners.set(type, arr);
        },
        removeEventListener: (type: string, fn: (ev: unknown) => void) => {
          const arr = windowListeners.get(type);
          if (arr) {
            windowListeners.set(
              type,
              arr.filter((item) => item !== fn)
            );
          }
        },
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
        setTimeout,
        clearTimeout,
      };
      miniDoc.defaultView = miniWindow;

      const setGlobal = (key: string, value: unknown) => {
        Object.defineProperty(globalThis, key, {
          value,
          configurable: true,
          writable: true,
        });
      };

      setGlobal('IS_REACT_ACT_ENVIRONMENT', true);
      setGlobal('window', miniWindow);
      setGlobal('document', miniDoc);
      setGlobal('navigator', { onLine: true, userAgent: 'vitest-node' });
      setGlobal('localStorage', miniStorage);
      setGlobal('HTMLElement', MiniElement);
      setGlobal('HTMLInputElement', MiniInputElement);
      setGlobal('HTMLTextAreaElement', MiniTextAreaElement);
      setGlobal('HTMLIFrameElement', MiniIFrameElement);
      setGlobal('Element', MiniElement);
      setGlobal('Node', MiniNode);
      setGlobal('Text', MiniText);
      setGlobal('Comment', MiniComment);
      setGlobal('DocumentFragment', MiniFragment);
      setGlobal('Event', MiniEvent);
      setGlobal('MouseEvent', MiniEvent);
      setGlobal('KeyboardEvent', MiniEvent);
      setGlobal('CustomEvent', MiniEvent);
      setGlobal(
        'MutationObserver',
        class {
          observe() {}
          disconnect() {}
          takeRecords() {
            return [];
          }
        }
      );
      setGlobal('requestAnimationFrame', (cb: (time: number) => void) => setTimeout(() => cb(Date.now()), 0));
      setGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
      setGlobal('getComputedStyle', miniWindow.getComputedStyle);
      setGlobal('fetch', async (input: string) => {
        const match = String(input).match(/\/content\/([^/?#]+)\.json/);
        const packId = match?.[1];
        if (!packId) {
          return { ok: false, statusText: 'Not Found', json: async () => ({}) };
        }
        fetchedPacks.push(packId);
        const raw = readFileSync(resolve(PRESENTER_ROOT, `public/content/${packId}.json`), 'utf-8');
        return {
          ok: true,
          statusText: 'OK',
          json: async () => JSON.parse(raw) as unknown,
        };
      });

      return { miniDoc, MiniElement };
    }

    async function flushEffects(ticks = 3) {
      for (let i = 0; i < ticks; i++) {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 10));
        });
      }
    }

    async function waitForCondition(
      predicate: () => boolean,
      description: string,
      timeoutMs = 5_000
    ) {
      const deadline = Date.now() + timeoutMs;
      while (!predicate()) {
        if (Date.now() >= deadline) {
          throw new Error(`Timed out waiting for condition: ${description}`);
        }
        await act(async () => {
          await new Promise((r) => setTimeout(r, 10));
        });
      }
    }

    beforeAll(async () => {
      await Promise.all([
        import('../features/cmdlab/CmdLabWorkspace'),
        import('../features/ai/GeminiAssistant'),
        import('../features/curriculum/CurriculumSelectorModal'),
      ]);
    }, 15_000);

    beforeEach(() => {
      fetchedPacks = [];
      activeRoots = [];
      for (const key of globalKeys) {
        savedGlobals[key] = Object.getOwnPropertyDescriptor(globalThis, key);
      }
      useGameStore.setState({
        currentPack: null,
        currentTaskIndex: 0,
        assembledBlocks: [],
        availableBlocks: [],
        hintsRevealed: 0,
        taskScore: 100,
        totalScore: 0,
        streak: 0,
        attempts: 0,
        validationResult: null,
        simulatedOutput: null,
        isSafetyModalOpen: false,
        safetyQuizError: null,
        isTaskCompleted: false,
        activeView: 'game',
        isLoadingPack: false,
        packError: null,
        showResumedToast: false,
        isDragging: false,
      });
    });

    afterEach(async () => {
      for (const root of activeRoots) {
        await act(async () => {
          root.unmount();
        });
      }
      activeRoots = [];
      for (const key of globalKeys) {
        const desc = savedGlobals[key];
        if (desc) {
          Object.defineProperty(globalThis, key, desc);
        } else {
          delete (globalThis as Record<string, unknown>)[key];
        }
      }
    });

    it(
      'switches recommended pack cleanly without snapping back to initialPackId',
      async () => {
        const { miniDoc } = setupMinimalDom('');
        const container = miniDoc.createElement('div');
        miniDoc.body.appendChild(container);
        const root = createRoot(container as unknown as HTMLElement);
        activeRoots.push(root);

        const findButton = (text: string) =>
          container.querySelectorAll('button').find((btn) => btn.textContent.includes(text));

        await act(async () => {
          root.render(
            React.createElement(CmdLabWorkspace, {
              initialPackId: 'firewall-ufw',
              selectedClass: '2Op',
            })
          );
        });
        await waitForCondition(
          () =>
            useGameStore.getState().currentPack?.packId === 'firewall-ufw' &&
            !useGameStore.getState().isLoadingPack &&
            Boolean(findButton(CMDLAB_PACK_LABELS['firewall-compare'])),
          'initial firewall-ufw pack and recommended buttons'
        );

        expect(useGameStore.getState().currentPack?.packId).toBe('firewall-ufw');

        const compareBtn = findButton(CMDLAB_PACK_LABELS['firewall-compare']);
        expect(compareBtn).toBeDefined();

        const fetchesBeforeClick = fetchedPacks.length;
        await act(async () => {
          compareBtn!.click();
        });
        await waitForCondition(
          () =>
            useGameStore.getState().currentPack?.packId === 'firewall-compare' &&
            !useGameStore.getState().isLoadingPack,
          'firewall-compare pack loaded'
        );
        await flushEffects(3);

        expect(fetchedPacks.slice(fetchesBeforeClick)).toEqual(['firewall-compare']);
        expect(useGameStore.getState().currentPack?.packId).toBe('firewall-compare');
      },
      15_000
    );

    it(
      'treats App.tsx as single ?pack= owner: preserves intra-session pack on Studio round-trip and loads 4Ky default on class switch',
      async () => {
        const { miniDoc } = setupMinimalDom('?pack=firewall-ufw');
        const container = miniDoc.createElement('div');
        miniDoc.body.appendChild(container);
        const root = createRoot(container as unknown as HTMLElement);
        activeRoots.push(root);

        const findButton = (text: string) =>
          container.querySelectorAll('button').find((btn) => btn.textContent.includes(text));

        await act(async () => {
          root.render(React.createElement(App));
        });
        await waitForCondition(
          () =>
            useGameStore.getState().currentPack?.packId === 'firewall-ufw' &&
            !useGameStore.getState().isLoadingPack &&
            Boolean(findButton(CMDLAB_PACK_LABELS['linux-text-tools'])),
          'App mounted with initial ?pack=firewall-ufw'
        );

        expect(useGameStore.getState().currentPack?.packId).toBe('firewall-ufw');

        // 1) Switch to another pack in the 2Op bar -> must not snap back to ?pack=firewall-ufw
        const linuxBtn = findButton(CMDLAB_PACK_LABELS['linux-text-tools']);
        expect(linuxBtn).toBeDefined();

        await act(async () => {
          linuxBtn!.click();
        });
        await waitForCondition(
          () =>
            useGameStore.getState().currentPack?.packId === 'linux-text-tools' &&
            !useGameStore.getState().isLoadingPack,
          'linux-text-tools pack loaded'
        );
        await flushEffects(3);
        expect(useGameStore.getState().currentPack?.packId).toBe('linux-text-tools');

        // 2) Round-trip to Studio and back to CmdLab without changing class -> preserves 'linux-text-tools'
        const studioTab = findButton('Studio materiálů');
        expect(studioTab).toBeDefined();

        await act(async () => {
          studioTab!.click();
        });
        await waitForCondition(() => Boolean(findButton('Spustit testovač')), 'Studio mode rendered');

        const cmdlabTab = findButton('Praktická cvičení');
        expect(cmdlabTab).toBeDefined();

        await act(async () => {
          cmdlabTab!.click();
        });
        await waitForCondition(
          () => Boolean(findButton(CMDLAB_PACK_LABELS['linux-text-tools'])),
          'CmdLab remounted after Studio round-trip'
        );
        await flushEffects(3);
        expect(useGameStore.getState().currentPack?.packId).toBe('linux-text-tools');

        // 3) Return to Studio, switch selectedClass to '4Ky', then navigate via Header 'cmdlab' tab -> loads 4Ky default ('firewall-compare')
        const studioTab2 = findButton('Studio materiálů');
        expect(studioTab2).toBeDefined();

        await act(async () => {
          studioTab2!.click();
        });
        await waitForCondition(() => Boolean(findButton('2Op: ŠVP Témata')), 'Studio class trigger rendered');

        const classMenuTrigger = findButton('2Op: ŠVP Témata');
        expect(classMenuTrigger).toBeDefined();

        await act(async () => {
          classMenuTrigger!.click();
        });
        await waitForCondition(
          () => Boolean(findButton('4.Ky: Kybernetická bezpečnost')),
          '4Ky option visible in class dropdown'
        );

        const class4KyOption = findButton('4.Ky: Kybernetická bezpečnost');
        expect(class4KyOption).toBeDefined();

        await act(async () => {
          class4KyOption!.click();
        });
        await waitForCondition(() => Boolean(findButton('4Ky: ŠVP Témata')), 'selectedClass updated to 4Ky');
        await flushEffects(2);

        const cmdlabTab2 = findButton('Praktická cvičení');
        expect(cmdlabTab2).toBeDefined();

        await act(async () => {
          cmdlabTab2!.click();
        });
        await waitForCondition(
          () =>
            useGameStore.getState().currentPack?.packId === 'firewall-compare' &&
            !useGameStore.getState().isLoadingPack,
          '4Ky default pack firewall-compare loaded'
        );
        await flushEffects(3);

        expect(useGameStore.getState().currentPack?.packId).toBe(getDefaultCmdLabPackForClass('4Ky'));
        expect(useGameStore.getState().currentPack?.packId).toBe('firewall-compare');
        expect(fetchedPacks).toEqual(['firewall-ufw', 'linux-text-tools', 'firewall-compare']);
      },
      15_000
    );
  });
});
