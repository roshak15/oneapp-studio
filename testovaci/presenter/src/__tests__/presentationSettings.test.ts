import { describe, expect, it } from 'vitest';
import { buildBundle, normalizeDeck } from '../features/ingest/jsonSchema';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';
import { deckToStudyDocument, studyDocumentToDeck } from '../features/studio/documentConverter';

const slide = { id: 's1', title: 'Definice', type: 'theory', content: { bullet_points: ['Pojem'] } };

describe('presentation settings JSON boundaries', () => {
  it('keeps OP2, marker overrides and sources through JSON roundtrip', () => {
    const deck = normalizeDeck({
      title: 'Procesy', template: 'op2', show_bullet_markers: false,
      sources: [{ title: 'Skripta', locator: 's. 4', url: 'https://example.org' }],
      slides: [{ ...slide, show_bullet_markers: true }],
    });
    expect(normalizeDeck(JSON.parse(JSON.stringify(deck)))).toEqual(deck);
    expect(deck.template).toBe('op2');
    expect(deck.show_bullet_markers).toBe(false);
    expect(deck.slides[0].show_bullet_markers).toBe(true);
    expect(deck.sources?.[0].locator).toBe('s. 4');
  });

  it('leaves legacy decks free of additional setting keys', () => {
    const deck = normalizeDeck({ slides: [slide] });
    expect(deck).not.toHaveProperty('template');
    expect(deck).not.toHaveProperty('show_bullet_markers');
    expect(deck).not.toHaveProperty('sources');
    expect(deck.slides[0]).not.toHaveProperty('show_bullet_markers');
  });

  it('inherits chosen appearance but never invents sources from the previous deck', () => {
    const previous = normalizeDeck({ template: 'op2', show_bullet_markers: false, sources: ['Old source'], slides: [slide] });
    const next = normalizeDeck({ slides: [slide] }, previous);
    expect(next.template).toBe('op2');
    expect(next.show_bullet_markers).toBe(false);
    expect(next.sources).toBeUndefined();
    expect(normalizeDeck({ template: 'default', show_bullet_markers: true, slides: [slide] }, previous).template).toBe('default');
  });

  it('rejects invalid setting values without treating strings as booleans', () => {
    const deck = normalizeDeck({ template: 'unknown', show_bullet_markers: 'false', slides: [{ ...slide, show_bullet_markers: 0 }] });
    expect(deck.template).toBeUndefined();
    expect(deck.show_bullet_markers).toBeUndefined();
    expect(deck.slides[0].show_bullet_markers).toBeUndefined();
  });

  it('keeps root sources with a wrapped deck and allows explicitly empty sources', () => {
    expect(normalizeDeck({ deck: { slides: [slide] }, sources: ['Podklady školy'] }).sources?.[0].title).toBe('Podklady školy');
    expect(normalizeDeck({ slides: [slide], sources: [] }).sources).toEqual([]);
  });

  it('exports presentation settings and preserves separate document sources in a bundle', () => {
    const deck = normalizeDeck({ template: 'op2', show_bullet_markers: false, slides: [slide], sources: ['Deck source'] });
    const doc = { ...SAMPLE_DOCUMENTS.os_processes, sources: [{ title: 'Notes source' }] };
    const bundle = buildBundle(deck, doc);
    expect(normalizeDeck(bundle)).toEqual(deck);
    expect(bundle.document.sources).toEqual(doc.sources);
  });

  it('retains sources when converting between presentations and notes', () => {
    const deck = normalizeDeck({ slides: [slide], sources: ['Použitá skripta'] });
    const notes = deckToStudyDocument(deck);
    expect(notes.sources).toEqual(deck.sources);
    expect(notes.sources).not.toBe(deck.sources);
    expect(studyDocumentToDeck(notes).sources).toEqual(deck.sources);
  });
});
