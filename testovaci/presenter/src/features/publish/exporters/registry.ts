import type { LectureDeck } from '../../../core/types/presentation';
import type { StudyDocument } from '../../../core/types/document';
import type { TemplateExportOptions } from './pptxExport';
import type { ClassroomPublishResult } from './classroomPublish';
import { buildRevealHtml, currentRevealHtmlOptions } from './revealHtml';
import { buildDocumentPrintHtml, openPrintWindow } from './printDocument';
import { buildTestPrintHtml } from './testPrintExport';
import { documentToMarkdown } from './markdownExport';
import { generateMoodleGift } from './moodleGenerator';
import { generateGasScript } from './gasGenerator';
import { downloadJson, downloadText, fileStem } from '../../../core/utils/download';

export type ExportTarget = 'presentation' | 'document' | 'test' | 'json' | 'html';

export interface ExportCommand<Id extends string, Input, Output> {
  id: Id;
  label: string;
  appliesTo: readonly ExportTarget[];
  run: (input: Input) => Output;
}

/** Hranice vedlejších účinků: testy předají náhrady bez stahování a publikování. */
export interface ExportServices {
  buildRevealHtml: typeof buildRevealHtml;
  currentRevealHtmlOptions: typeof currentRevealHtmlOptions;
  buildDocumentPrintHtml: typeof buildDocumentPrintHtml;
  buildTestPrintHtml?: typeof buildTestPrintHtml;
  openPrintWindow: typeof openPrintWindow;
  documentToMarkdown: typeof documentToMarkdown;
  generateMoodleGift: typeof generateMoodleGift;
  generateGasScript?: typeof generateGasScript;
  downloadJson: typeof downloadJson;
  downloadText: typeof downloadText;
  exportDeckToPptx: (deck: LectureDeck) => Promise<void>;
  exportDeckIntoTemplate: (deck: LectureDeck, options: TemplateExportOptions) => Promise<void>;
  publishDeck: (deck: LectureDeck, html: string, targetBranch?: string) => Promise<ClassroomPublishResult>;
  publishDocument: (doc: StudyDocument, html: string, targetBranch?: string) => Promise<ClassroomPublishResult>;
  publishHtml: (filename: string, html: string, targetBranch?: string) => Promise<ClassroomPublishResult>;
  now: () => number;
}

const defaultServices: ExportServices = {
  buildRevealHtml,
  currentRevealHtmlOptions,
  buildDocumentPrintHtml,
  buildTestPrintHtml,
  openPrintWindow,
  documentToMarkdown,
  generateMoodleGift,
  generateGasScript,
  downloadJson,
  downloadText,
  // Těžké exportéry se načítají až po konkrétním uživatelském příkazu.
  exportDeckToPptx: async (deck) => {
    const exporter = await import('./pptxExport');
    await exporter.exportDeckToPptx(deck);
  },
  exportDeckIntoTemplate: async (deck, options) => {
    const exporter = await import('./pptxExport');
    await exporter.exportDeckIntoTemplate(deck, options);
  },
  publishDeck: async (deck, html, targetBranch) => {
    const publisher = await import('./classroomPublish');
    const deckJson = JSON.stringify(deck, null, 2);
    return publisher.publishHtmlToClassroom(publisher.deckPagesFilename(deck.title), html, deck.title, targetBranch, deckJson);
  },
  publishDocument: async (doc, html, targetBranch) => {
    const publisher = await import('./classroomPublish');
    const docJson = JSON.stringify(doc, null, 2);
    return publisher.publishHtmlToClassroom(publisher.documentPagesFilename(doc.title), html, `${doc.title || 'Výpisky'} — výpisky SPŠE`, targetBranch, docJson);
  },
  publishHtml: async (filename, html, targetBranch) => {
    const publisher = await import('./classroomPublish');
    return publisher.publishHtmlToClassroom(publisher.uploadPagesFilename(filename), html, filename, targetBranch);
  },
  now: () => Date.now(),
};

function command<const Id extends string, Input, Output>(
  id: Id,
  label: string,
  appliesTo: readonly ExportTarget[],
  run: (input: Input) => Output,
): ExportCommand<Id, Input, Output> {
  return { id, label, appliesTo, run };
}

/** Registry skutečně směruje příkazy; generátory, bajty a názvy výstupů nemění. */
export function createExportRegistry(services: ExportServices = defaultServices) {
  const buildHtml = (deck: LectureDeck) =>
    services.buildRevealHtml(deck, services.currentRevealHtmlOptions());

  return {
    presentationHtml: command('presentation-html', 'Stáhnout interaktivní HTML', ['presentation'],
      (deck: LectureDeck) => {
        services.downloadText(buildHtml(deck), `${fileStem(deck.title)}_spse.html`, 'text/html;charset=utf-8');
      }),
    presentationPptx: command('presentation-pptx', 'Stáhnout prezentaci (.pptx)', ['presentation'],
      (deck: LectureDeck) => services.exportDeckToPptx(deck)),
    presentationTemplate: command('presentation-template', 'Exportovat do šablony', ['presentation'],
      ({ deck, options }: { deck: LectureDeck; options: TemplateExportOptions }) =>
        services.exportDeckIntoTemplate(deck, options)),
    documentPrint: command('document-print', 'Vytisknout / PDF', ['document'],
      (doc: StudyDocument) => services.openPrintWindow(services.buildDocumentPrintHtml(doc))),
    documentHtml: command('document-html', 'Stáhnout HTML', ['document'],
      (doc: StudyDocument) => {
        // Build HTML, but strip the window.print() script at the end so it doesn't auto-print when they open it
        let html = services.buildDocumentPrintHtml(doc);
        html = html.replace('.then(()=>setTimeout(()=>window.print(),500))', '');
        services.downloadText(html, `${fileStem(doc.title, 'vypisky')}.html`, 'text/html;charset=utf-8');
      }),
    documentMarkdown: command('document-markdown', 'Stáhnout .md', ['document'],
      (doc: StudyDocument) => {
        services.downloadText(services.documentToMarkdown(doc), `${fileStem(doc.title, 'vypisky')}.md`, 'text/markdown;charset=utf-8');
      }),
    classroomPresentation: command('classroom-presentation', 'Sdílet do Učebny', ['presentation'],
      ({deck, targetBranch}: {deck: LectureDeck, targetBranch?: string}) => services.publishDeck(deck, buildHtml(deck), targetBranch)),
    classroomDocument: command('classroom-document', 'Sdílet výpisky do Učebny', ['document'],
      ({ doc, targetBranch }: { doc: StudyDocument; targetBranch?: string }) => {
        let html = services.buildDocumentPrintHtml(doc);
        html = html.replace('.then(()=>setTimeout(()=>window.print(),500))', '');
        return services.publishDocument(doc, html, targetBranch);
      }),
    classroomHtml: command('classroom-html', 'Nahrát vlastní HTML', ['html'],
      ({ filename, html, targetBranch }: { filename: string; html: string, targetBranch?: string }) => services.publishHtml(filename, html, targetBranch)),
    testsJson: command('tests-json', 'Stáhnout JSON', ['test'],
      (doc: StudyDocument) => {
        if (doc.quiz_bank) services.downloadJson(doc.quiz_bank, `test_bank_${services.now()}.json`);
      }),
    testsMoodle: command('tests-moodle', 'Stáhnout .txt', ['test'],
      (doc: StudyDocument) => services.downloadText(services.generateMoodleGift(doc), 'quiz_moodle_import.txt')),
    testsGas: command('tests-gas', 'Stáhnout Google Forms skript (.js)', ['test'],
      (doc: StudyDocument) => services.downloadText((services.generateGasScript ?? generateGasScript)(doc), `${fileStem(doc.title, 'test')}_google_forms.js`)),
    testsPrint: command('tests-print', 'Vytisknout test / PDF', ['test'],
      (doc: StudyDocument) => services.openPrintWindow((services.buildTestPrintHtml ?? buildTestPrintHtml)(doc))),
    testsPrintKey: command('tests-print-key', 'Vytisknout test s klíčem', ['test'],
      (doc: StudyDocument) => services.openPrintWindow((services.buildTestPrintHtml ?? buildTestPrintHtml)(doc, { showKey: true }))),
    jsonDownload: command('json-download', 'Stáhnout', ['json'],
      ({ value, filename }: { value: string; filename: string }) =>
        services.downloadText(value, filename, 'application/json;charset=utf-8')),
  };
}

export const exportRegistry = createExportRegistry();
export type ExportRegistry = ReturnType<typeof createExportRegistry>;
export type ExportCommandId = ExportRegistry[keyof ExportRegistry]['id'];
