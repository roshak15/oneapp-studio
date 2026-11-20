// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createExportRegistry, exportRegistry, type ExportServices } from '../features/publish/exporters/registry';
import { buildRevealHtml } from '../features/publish/exporters/revealHtml';
import { buildDocumentPrintHtml } from '../features/publish/exporters/printDocument';
import { documentToMarkdown } from '../features/publish/exporters/markdownExport';
import { generateMoodleGift } from '../features/publish/exporters/moodleGenerator';
import type { StudyDocument } from '../core/types/document';
import type { LectureDeck } from '../core/types/presentation';

// Import registry nesmí načíst těžký exportér ani publikační službu.
vi.mock('../features/publish/exporters/pptxExport', () => { throw new Error('Předčasné načtení PPTX exportéru.'); });
vi.mock('../features/publish/exporters/classroomPublish', () => { throw new Error('Test nesmí načíst publikační službu.'); });

const deck: LectureDeck = {
  title: 'České sítě',
  subject: 'Počítačové sítě',
  author: 'Učitel',
  slides: [{ id: 's1', title: 'TCP & UDP', type: 'theory', content: { bullet_points: ['<b>Transport</b>'] } }],
};

const doc: StudyDocument = {
  id: 'doc1',
  title: 'České výpisky',
  subject: deck.subject,
  author: deck.author,
  school: 'SPŠE',
  date: '2026-09-09',
  tags: ['sítě'],
  summary: 'Shrnutí',
  learning_objectives: ['Porovnat protokoly'],
  sections: [{ id: 'sec1', title: 'TCP & UDP', level: 1, content: 'Český text\nDruhý řádek.' }],
  review_questions: [],
  quiz_bank: [{ id: 'q1', text: 'Je TCP spolehlivé?', type: 'true_false', correct_index: 0, points: 1 }],
};

const options = { subjectTheme: 'net', colorScheme: 'dark' } as const;
const published = { publicUrl: 'https://example.invalid/material.html', shareUrl: 'https://example.invalid/share', opened: false };

function testServices() {
  return {
    buildRevealHtml: vi.fn(buildRevealHtml),
    currentRevealHtmlOptions: vi.fn(() => options),
    buildDocumentPrintHtml: vi.fn(buildDocumentPrintHtml),
    openPrintWindow: vi.fn(() => true),
    documentToMarkdown: vi.fn(documentToMarkdown),
    generateMoodleGift: vi.fn(generateMoodleGift),
    downloadJson: vi.fn<ExportServices['downloadJson']>(),
    downloadText: vi.fn<ExportServices['downloadText']>(),
    exportDeckToPptx: vi.fn<ExportServices['exportDeckToPptx']>().mockResolvedValue(undefined),
    exportDeckIntoTemplate: vi.fn<ExportServices['exportDeckIntoTemplate']>().mockResolvedValue(undefined),
    publishDeck: vi.fn<ExportServices['publishDeck']>().mockResolvedValue(published),
    publishDocument: vi.fn<ExportServices['publishDocument']>().mockResolvedValue(published),
    publishHtml: vi.fn<ExportServices['publishHtml']>().mockResolvedValue(published),
    now: vi.fn(() => 123456789),
  } satisfies ExportServices;
}

beforeEach(() => {
  // Pojistka: žádný test nesmí odeslat ani kontrolní síťový požadavek.
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Síť je v testu zakázaná.'); }));
});

afterEach(() => {
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe('Phase B – typovaný exportní registry', () => {
  it('má jedinečná id, popisky a cíle a při vytvoření nic neprovádí', () => {
    const services = testServices();
    const registry = createExportRegistry(services);
    const entries = Object.values(registry);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    expect(Object.keys(registry)).toEqual(Object.keys(exportRegistry));
    for (const entry of entries) {
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.appliesTo.length).toBeGreaterThan(0);
      expect(typeof entry.run).toBe('function');
    }
    for (const service of Object.values(services)) expect(service).not.toHaveBeenCalled();
  });

  it('HTML zachovává bajty generátoru, název, MIME a aktuální téma', () => {
    const services = testServices();
    createExportRegistry(services).presentationHtml.run(deck);
    expect(services.currentRevealHtmlOptions).toHaveBeenCalledOnce();
    expect(services.buildRevealHtml).toHaveBeenCalledWith(deck, options);
    expect(services.downloadText).toHaveBeenCalledExactlyOnceWith(
      buildRevealHtml(deck, options), 'české_sítě_spse.html', 'text/html;charset=utf-8',
    );
  });

  it('PPTX deleguje původní deck i parametry šablony beze změn', async () => {
    const services = testServices();
    const registry = createExportRegistry(services);
    const templateOptions = { source: 'clean_spse', customFile: null, textOnlyMode: true } as const;
    await registry.presentationPptx.run(deck);
    await registry.presentationTemplate.run({ deck, options: templateOptions });
    expect(services.exportDeckToPptx).toHaveBeenCalledExactlyOnceWith(deck);
    expect(services.exportDeckIntoTemplate).toHaveBeenCalledExactlyOnceWith(deck, templateOptions);
    expect(services.exportDeckIntoTemplate.mock.calls[0][1]).toBe(templateOptions);
    expect(services.downloadText).not.toHaveBeenCalled();
  });

  it('nezamaskuje odmítnutý export jako úspěch', async () => {
    const services = testServices();
    const failure = new Error('Nelze exportovat.');
    services.exportDeckToPptx.mockRejectedValue(failure);
    await expect(createExportRegistry(services).presentationPptx.run(deck)).rejects.toBe(failure);
  });

  it('tisk vrací výsledek otevření okna a používá původní HTML', () => {
    const services = testServices();
    services.openPrintWindow.mockReturnValue(false);
    expect(createExportRegistry(services).documentPrint.run(doc)).toBe(false);
    expect(services.openPrintWindow).toHaveBeenCalledExactlyOnceWith(buildDocumentPrintHtml(doc));
  });

  it('Markdown a Moodle zachovávají přesný text i původní názvy a MIME', () => {
    const services = testServices();
    const registry = createExportRegistry(services);
    registry.documentMarkdown.run(doc);
    registry.testsMoodle.run(doc);
    expect(services.downloadText.mock.calls).toEqual([
      [documentToMarkdown(doc), 'české_výpisky.md', 'text/markdown;charset=utf-8'],
      [generateMoodleGift(doc), 'quiz_moodle_import.txt'],
    ]);
  });

  it('JSON banky zachová tvar pole a časovou příponu; chybějící banku nestahuje', () => {
    const services = testServices();
    const registry = createExportRegistry(services);
    registry.testsJson.run({ ...doc, quiz_bank: undefined });
    expect(services.downloadJson).not.toHaveBeenCalled();
    registry.testsJson.run(doc);
    expect(services.downloadJson).toHaveBeenCalledExactlyOnceWith(doc.quiz_bank, 'test_bank_123456789.json');
    expect(services.downloadJson.mock.calls[0][0]).toBe(doc.quiz_bank);
  });

  it('prázdnou banku exportuje a JSON editoru nepřeformátuje', () => {
    const services = testServices();
    const registry = createExportRegistry(services);
    registry.testsJson.run({ ...doc, quiz_bank: [] });
    const value = ' \n{ "data": [1, 2], "text": "ěšč" }\n';
    registry.jsonDownload.run({ value, filename: 'vlastní.json' });
    expect(services.downloadJson).toHaveBeenCalledWith([], 'test_bank_123456789.json');
    expect(services.downloadText).toHaveBeenCalledExactlyOnceWith(value, 'vlastní.json', 'application/json;charset=utf-8');
  });

  it('publikační příkazy pouze směruje do testovacích náhrad a vrací stav popupu', async () => {
    const services = testServices();
    const registry = createExportRegistry(services);
    expect(await registry.classroomPresentation.run({ deck })).toBe(published);
    expect(await registry.classroomDocument.run({ doc })).toBe(published);
    const html = '<!doctype html>\r\n<p>Vlastní simulace</p>';
    expect(await registry.classroomHtml.run({ filename: 'Moje Simulace.html', html })).toBe(published);
    expect(services.publishDeck).toHaveBeenCalledExactlyOnceWith(deck, buildRevealHtml(deck, options), undefined);
    let expectedDocHtml = buildDocumentPrintHtml(doc);
    expectedDocHtml = expectedDocHtml.replace('.then(()=>setTimeout(()=>window.print(),500))', '');
    expect(services.publishDocument).toHaveBeenCalledExactlyOnceWith(doc, expectedDocHtml, undefined);
    expect(services.publishHtml).toHaveBeenCalledExactlyOnceWith('Moje Simulace.html', html, undefined);
    expect(services.downloadText).not.toHaveBeenCalled();
  });
});
