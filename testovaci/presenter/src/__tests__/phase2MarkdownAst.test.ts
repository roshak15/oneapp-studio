import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseMarkdownToAstPackage,
  astPackageToLegacyBundle,
  classifyCodeBlock,
  paginateTableRows,
} from '../features/ingest/markdownAstParser';
import {
  detectLessonSplitPlan,
  splitMarkdownPackageIntoDecks,
} from '../features/ingest/lessonSplitter';
import { markdownToBundle } from '../features/ingest/markdownImport';
import { DocumentViewer } from '../features/presenter/DocumentViewer';
import { SlideContentBlocks } from '../features/presenter/SlideContentBlocks';
import { buildRevealHtml } from '../features/publish/exporters/revealHtml';
import { buildDeckPptx } from '../features/publish/exporters/pptxExport';
import { canonicalToLegacyBundle } from '../core/types/legacy';
import type { LectureDeck } from '../core/types/presentation';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';

const BASH_ZDROJ_PATH =
  '/Users/filip/.gemini/antigravity/brain/1546ebf0-a9d8-4a3f-bb75-562629d0bc32/browser_sandbox/references/bash_zdroj.md';

const bashMarkdown = readFileSync(BASH_ZDROJ_PATH, 'utf8');

vi.mock('../shared/ui/mermaid', async (importOriginal) => {
  const original = await importOriginal<typeof import('../shared/ui/mermaid')>();
  return { ...original, renderMermaidRaster: vi.fn().mockResolvedValue(null) };
});

describe('Phase 2 Track A: Markdown AST pipeline & Lesson Splitter (bash_zdroj.md)', () => {
  beforeEach(() => {
    setStorageDriverForTests(createInMemoryStorageDriver());
    useLibraryStore.getState().resetForTests();
    useWorkspaceStore.getState().resetForTests();
  });

  afterEach(() => {
    resetStorageClientForTests();
  });

  it('parses exact heading hierarchy, 8 tables with pagination, 5 terminals + 1 code, 5 citations, and 6 Q&A without leaks', () => {
    const pkg = parseMarkdownToAstPackage(bashMarkdown);

    // 1. Headings: 1 H1, 8 H2, 4 H3
    expect(pkg.stats.h1Count).toBe(1);
    expect(pkg.stats.h2Count).toBe(8);
    expect(pkg.stats.h3Count).toBe(4);
    expect(pkg.title).toContain('Bash a shell v Linuxu');

    // 2. All 8 tables captured & large tables paginated cleanly
    expect(pkg.stats.tables).toBe(8);
    const tableBlocks = pkg.deck.slides.flatMap((s) =>
      [...s.primaryBlocks, ...(s.secondaryBlocks ?? [])].filter((b) => b.kind === 'table')
    );
    expect(tableBlocks.length).toBeGreaterThanOrEqual(8);

    // Verify 7-row and 13-row table pagination preserves all rows and repeats headers
    const p7 = paginateTableRows(['A', 'B'], Array.from({ length: 7 }, (_, i) => [`r${i + 1}`, 'v']), 6);
    expect(p7.length).toBe(2);
    expect(p7[0].rows.length).toBe(4);
    expect(p7[1].rows.length).toBe(3);
    expect(p7[0].pageIndex).toBe(1);
    expect(p7[0].pageTotal).toBe(2);
    expect(p7[1].pageIndex).toBe(2);
    expect(p7[1].pageTotal).toBe(2);

    const p13 = paginateTableRows(['A', 'B'], Array.from({ length: 13 }, (_, i) => [`r${i + 1}`, 'v']), 6);
    expect(p13.length).toBe(2);
    expect(p13[0].rows.length).toBe(7);
    expect(p13[1].rows.length).toBe(6);

    // Every paginated slide table in bash_zdroj has at most 7 rows per slice
    for (const tb of tableBlocks) {
      if (tb.kind === 'table') {
        expect(tb.rows.length).toBeLessThanOrEqual(7);
        expect(tb.headers.length).toBeGreaterThanOrEqual(2);
      }
    }

    // 3. Terminal (5) vs Code (1: report.sh with shebang)
    expect(pkg.stats.terminalBlocks).toBe(5);
    expect(pkg.stats.codeBlocks).toBe(1);
    const reportCodeBlock = pkg.deck.slides
      .flatMap((s) => [...s.primaryBlocks, ...(s.secondaryBlocks ?? [])])
      .find((b) => b.kind === 'code');
    expect(reportCodeBlock?.kind).toBe('code');
    if (reportCodeBlock?.kind === 'code') {
      expect(reportCodeBlock.snippet).toContain('#!/bin/bash');
    }

    // Classifier unit check
    expect(classifyCodeBlock({ type: 'code', lang: 'bash', value: '#!/bin/bash\necho ok' }).kind).toBe('code');
    expect(classifyCodeBlock({ type: 'code', lang: 'bash', value: 'ls -la\ntotal 12' }).kind).toBe('terminal');
    const bashCommentBlock = classifyCodeBlock({
      type: 'code',
      lang: 'bash',
      value: "# Nastavení pro interaktivní Bash\nPS1='\\u@\\h:\\w\\$ '\nalias ll='ls -lah'",
    });
    expect(bashCommentBlock.kind).toBe('terminal');
    if (bashCommentBlock.kind === 'terminal') {
      expect(bashCommentBlock.prompt).toBeUndefined();
      expect(bashCommentBlock.command).toBe('# Nastavení pro interaktivní Bash');
    }

    // Inline code dot spacing in q-3 (`df -h .` / `du -sh .`) is preserved
    const q3 = pkg.quizBank.questions[2];
    expect(q3.answerKey.expectedText).toContain('df -h .');
    expect(q3.answerKey.expectedText).toContain('du -sh .');

    // 4. Citations: 21 links -> 5 deduplicated URLs, 0 raw URLs or domain tags in slides
    expect(pkg.stats.linksExtracted).toBeGreaterThanOrEqual(21);
    expect(pkg.sourceMaterial.citations.length).toBe(5);

    const slideTextDump = JSON.stringify(
      pkg.deck.slides.map((s) => ({
        title: s.title,
        primaryBlocks: s.primaryBlocks,
        secondaryBlocks: s.secondaryBlocks,
      }))
    );
    for (const cite of pkg.sourceMaterial.citations) {
      if (cite.url) expect(slideTextDump).not.toContain(cite.url);
    }
    expect(slideTextDump).not.toContain('thelinuxcode');

    // 5. Quiz questions: 6 Q&A with 0 leaked answers in prompt
    expect(pkg.quizBank.questions.length).toBe(6);
    for (const q of pkg.quizBank.questions) {
      expect(q.prompt.trim().length).toBeGreaterThan(5);
      expect(q.prompt).not.toMatch(/Správná odpověď/i);
      expect((q.answerKey.expectedText ?? '').trim().length).toBeGreaterThan(1);
      expect(q.prompt).not.toContain(q.answerKey.expectedText!);
    }

    // Legacy bridge export preserves blocks and citations
    const legacyBundle = astPackageToLegacyBundle(pkg) as {
      slides: Array<{ primaryBlocks?: unknown[] }>;
      sources?: unknown[];
    };
    expect(legacyBundle.slides.length).toBe(pkg.deck.slides.length);
    expect(legacyBundle.sources?.length).toBe(5);

    const directLegacy = markdownToBundle(bashMarkdown);
    const directBundle = directLegacy.bundle as { slides: unknown[]; quiz_bank: unknown[] };
    expect(directBundle.slides.length).toBeGreaterThan(0);
    expect(directBundle.quiz_bank.length).toBe(6);
    expect(directLegacy.stats.sources).toBe(5);
  });

  it('splits bash_zdroj.md into 3 lesson decks sharing 1 LessonDocument and exports multi-block PPTX/Reveal/HTML', async () => {
    const pkg = parseMarkdownToAstPackage(bashMarkdown);
    const plan = detectLessonSplitPlan(pkg);
    expect(plan).not.toBeNull();
    expect(plan?.lessonCount).toBe(3);
    expect(plan?.durationPerLesson).toBe(45);

    const bundle = splitMarkdownPackageIntoDecks(pkg, plan!);
    expect(bundle.decks.length).toBe(3);
    expect(bundle.document.id).toBeTruthy();
    expect(bundle.workspace.deckIds.length).toBe(3);

    const partIndices = bundle.decks.map((d) => d.lessonPartIndex);
    expect(partIndices).toEqual([1, 2, 3]);
    for (const deck of bundle.decks) {
      expect(deck.lessonPartTotal).toBe(3);
      expect(deck.slides.length).toBeGreaterThan(0);
    }

    // Verify section lessonPartIndex tagging across shared document
    const assignedParts = new Set(bundle.document.sections.map((s) => s.lessonPartIndex));
    expect(assignedParts.has(1)).toBe(true);
    expect(assignedParts.has(2)).toBe(true);
    expect(assignedParts.has(3)).toBe(true);

    // Multi-block SlideContentBlocks & Reveal HTML rendering (no mutex drops)
    const multiBlockSlide = pkg.deck.slides.find(
      (s) => s.primaryBlocks.length + (s.secondaryBlocks?.length ?? 0) >= 2
    );
    expect(multiBlockSlide).toBeDefined();

    const legacyConverted = canonicalToLegacyBundle(bundle);
    const html = renderToStaticMarkup(
      createElement(SlideContentBlocks, {
        slide: legacyConverted.deck.slides[0],
        showBulletMarkers: true,
      })
    );
    expect(html.length).toBeGreaterThan(20);

    const reveal = buildRevealHtml(legacyConverted.deck, {
      subjectTheme: 'net',
      colorScheme: 'dark',
    });
    expect(reveal).toContain('reveal');
    expect(reveal).toContain(legacyConverted.deck.slides[0].title);

    // Native PPTX build with multi-block slides (verify zip contains slide XMLs)
    const pptx = await buildDeckPptx(legacyConverted.deck);
    const buffer = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
    const zip = await JSZip.loadAsync(buffer);
    const slideXmls = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slideXmls.length).toBeGreaterThanOrEqual(legacyConverted.deck.slides.length);
  });

  it('persists 3-deck workspace into IDB, switches decks via selectActiveDeck, and preserves sibling decks on autosave', async () => {
    const pkg = parseMarkdownToAstPackage(bashMarkdown);
    const plan = detectLessonSplitPlan(pkg)!;
    const bundle = splitMarkdownPackageIntoDecks(pkg, plan);

    await useLibraryStore.getState().createWorkspaceFromCanonicalBundle(bundle);
    const loaded = await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    expect(loaded?.decks.length).toBe(3);

    // Select deck #2 and edit it
    const deck2Id = bundle.decks[1].id;
    useWorkspaceStore.getState().selectActiveDeck(deck2Id);
    expect(useWorkspaceStore.getState().activeDeckId).toBe(deck2Id);

    const currentDeck2 = useWorkspaceStore.getState().legacyDeck!;
    useWorkspaceStore.getState().updateDeck({
      ...currentDeck2,
      title: 'Upravená druhá hodina',
    });

    await useWorkspaceStore.getState().flushPendingSave();
    await useWorkspaceStore.getState().closeWorkspace();

    const reopened = await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    expect(reopened?.decks.length).toBe(3);
    expect(reopened?.decks[1].title).toBe('Upravená druhá hodina');
    expect(reopened?.decks[0].title).toBe(bundle.decks[0].title);
    expect(reopened?.decks[2].title).toBe(bundle.decks[2].title);
    expect(reopened?.sourceMaterial?.citations.length).toBe(5);
  });

  it('preserves all 6 review_questions across 3-deck bash_zdroj split, DocumentEditor edits, and IDB reload', async () => {
    const pkg = parseMarkdownToAstPackage(bashMarkdown);
    const plan = detectLessonSplitPlan(pkg)!;
    const bundle = splitMarkdownPackageIntoDecks(pkg, plan);

    expect(bundle.document.reviewQuestions?.length).toBe(6);
    const initialLegacy = canonicalToLegacyBundle(bundle);
    expect(initialLegacy.document.review_questions.length).toBe(6);

    await useLibraryStore.getState().createWorkspaceFromCanonicalBundle(bundle);
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);

    const openDoc = useWorkspaceStore.getState().legacyDocument!;
    expect(openDoc.review_questions.length).toBe(6);
    const viewerHtml = renderToStaticMarkup(createElement(DocumentViewer, { document: openDoc }));
    expect(viewerHtml).toContain('id="doc-questions"');
    expect(viewerHtml).toContain('/bin/sh');

    // Add a 7th review question & edit the 1st in multi-deck workspace
    useWorkspaceStore.getState().updateDocument({
      ...openDoc,
      review_questions: [
        { ...openDoc.review_questions[0], answer: 'Upravená odpověď v 3-deck workspace' },
        ...openDoc.review_questions.slice(1),
        {
          id: 'rq-added-7',
          question: 'Jak zkontroluješ stav procesu?',
          answer: 'Pomocí ps nebo top.',
          difficulty: 'easy',
        },
      ],
    });

    await useWorkspaceStore.getState().flushPendingSave();
    await useWorkspaceStore.getState().closeWorkspace();

    const reopened = await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    expect(reopened?.decks.length).toBe(3);
    const reopenedLegacyDoc = useWorkspaceStore.getState().legacyDocument!;
    expect(reopenedLegacyDoc.review_questions.length).toBe(7);
    expect(reopenedLegacyDoc.review_questions[0].answer).toBe('Upravená odpověď v 3-deck workspace');
    expect(reopenedLegacyDoc.review_questions[6].question).toBe('Jak zkontroluješ stav procesu?');
  });

  it('keeps decks[], activeDeckId, and legacyDeck synchronized across cross-deck selectActiveDeck -> undo -> redo -> flush -> reopen and replaceMaterial', async () => {
    const pkg = parseMarkdownToAstPackage(bashMarkdown);
    const plan = detectLessonSplitPlan(pkg)!;
    const bundle = splitMarkdownPackageIntoDecks(pkg, plan);

    await useLibraryStore.getState().createWorkspaceFromCanonicalBundle(bundle);
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);

    const origDeck1Title = bundle.decks[0].title;
    const origDeck2Title = bundle.decks[1].title;
    const origDeck3Title = bundle.decks[2].title;

    // Edit deck 1, then switch to deck 2 and trigger undo() -> redo()
    useWorkspaceStore.getState().selectActiveDeck(bundle.decks[0].id);
    useWorkspaceStore.getState().updateDeck({
      ...useWorkspaceStore.getState().legacyDeck!,
      title: 'EDITED_DECK_1',
    });
    expect(useWorkspaceStore.getState().decks[0].title).toBe('EDITED_DECK_1');

    useWorkspaceStore.getState().selectActiveDeck(bundle.decks[1].id);
    expect(useWorkspaceStore.getState().activeDeckId).toBe(bundle.decks[1].id);

    // Undo reverts deck 1 edit cleanly without corrupting deck 2
    expect(useWorkspaceStore.getState().undo()).toBe(true);
    expect(useWorkspaceStore.getState().activeDeckId).toBe(bundle.decks[0].id);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe(origDeck1Title);
    expect(useWorkspaceStore.getState().decks.map((d) => d.title)).toEqual([
      origDeck1Title,
      origDeck2Title,
      origDeck3Title,
    ]);

    // Redo restores deck 1 edit cleanly
    expect(useWorkspaceStore.getState().redo()).toBe(true);
    expect(useWorkspaceStore.getState().decks.map((d) => d.title)).toEqual([
      'EDITED_DECK_1',
      origDeck2Title,
      origDeck3Title,
    ]);

    await useWorkspaceStore.getState().flushPendingSave();
    await useWorkspaceStore.getState().closeWorkspace();

    const reopened = await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    expect(reopened?.decks.map((d) => d.title)).toEqual([
      'EDITED_DECK_1',
      origDeck2Title,
      origDeck3Title,
    ]);

    // replaceMaterial on multi-deck keeps decks[] synced with activeDeckId
    useWorkspaceStore.getState().selectActiveDeck(bundle.decks[1].id);
    useWorkspaceStore.getState().replaceMaterial({
      deck: { ...useWorkspaceStore.getState().legacyDeck!, title: 'REPLACED_DECK_2' },
      document: useWorkspaceStore.getState().legacyDocument!,
    });
    expect(useWorkspaceStore.getState().decks.map((d) => d.title)).toEqual([
      'EDITED_DECK_1',
      'REPLACED_DECK_2',
      origDeck3Title,
    ]);
  });

  it('renders image, embed, and chart blocks in multi-block PPTX export', async () => {
    const deck: LectureDeck = {
      title: 'Multi-block Média PPTX',
      subject: 'OS',
      author: 'Učitel',
      slides: [
        {
          id: 's-media',
          title: 'Obrázek, Embed a Graf',
          type: 'blocks',
          layout: 'split_2col',
          content: {},
          primaryBlocks: [
            {
              id: 'b-img',
              kind: 'image',
              url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
              alt: 'Schéma jádra',
              caption: 'Architektura OS',
            },
            {
              id: 'b-emb',
              kind: 'embed',
              url: 'https://phet.colorado.edu/sims/test',
              title: 'Interaktivní laboratoř',
            },
          ],
          secondaryBlocks: [
            {
              id: 'b-chart',
              kind: 'chart',
              chart: {
                type: 'bar',
                title: 'Využití CPU',
                data: [
                  { label: 'User', value: 65, unit: '%' },
                  { label: 'Kernel', value: 20, unit: '%' },
                ],
              },
            },
          ],
        },
      ],
    };

    const pptx = await buildDeckPptx(deck);
    const buffer = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
    const zip = await JSZip.loadAsync(buffer);
    const slideXmls = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    const xmlTexts = await Promise.all(slideXmls.map((f) => zip.file(f)!.async('text')));
    const combinedXml = xmlTexts.join('\n');

    expect(combinedXml).toContain('Architektura OS');
    expect(combinedXml).toContain('Interaktivní laboratoř');
    expect(combinedXml).toContain('phet.colorado.edu/sims/test');
    expect(combinedXml).toContain('Využití CPU');
    expect(combinedXml).toContain('<a:tbl>');
    expect(Object.keys(zip.files).some((f) => f.startsWith('ppt/media/'))).toBe(true);
  });
});
