import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';
import { materialReducer, type MaterialState } from '../core/state/materialReducer';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import { MaterialProvider } from '../core/state/MaterialProvider';
import { useDeck, useStudyDocument, useMaterialActions } from '../core/state/materialContext';

function initial(): MaterialState {
  return structuredClone({
    deck: SAMPLE_DECKS.os_processes,
    document: SAMPLE_DOCUMENTS.os_processes,
  });
}

describe('materialReducer', () => {
  it('aktualizuje prezentaci bez změny dokumentu a vstupního stavu', () => {
    const before = initial();
    const after = materialReducer(before, {
      type: 'deck/update', update: { ...before.deck, title: 'Nová prezentace' },
    });
    expect(after.deck.title).toBe('Nová prezentace');
    expect(after.document).toBe(before.document);
    expect(before.deck.title).not.toBe(after.deck.title);
  });

  it('aktualizuje dokument bez invalidace prezentace', () => {
    const before = initial();
    const after = materialReducer(before, {
      type: 'document/update', update: (doc) => ({ ...doc, title: 'Nové výpisky' }),
    });
    expect(after.deck).toBe(before.deck);
    expect(after.document.title).toBe('Nové výpisky');
  });

  it('funkční aktualizace používají poslední stav, nikoli uzavřenou kopii', () => {
    const before = initial();
    const action = {
      type: 'document/update' as const,
      update: (doc: MaterialState['document']) => ({
        ...doc, maturitaTopic: (doc.maturitaTopic ?? 0) + 1,
      }),
    };
    const after = materialReducer(materialReducer(before, action), action);
    expect(after.document.maturitaTopic).toBe((before.document.maturitaTopic ?? 0) + 2);
  });

  it('nemění referenci pro prázdnou aktualizaci', () => {
    const before = initial();
    expect(materialReducer(before, { type: 'deck/update', update: before.deck })).toBe(before);
    expect(materialReducer(before, { type: 'document/update', update: (doc) => doc })).toBe(before);
    expect(materialReducer(before, { type: 'material/replace', material: { ...before } })).toBe(before);
  });

  it('vymění celý materiál atomicky', () => {
    const before = initial();
    const next = initial();
    next.deck.title = 'Balíček';
    next.document.title = 'Balíček';
    expect(materialReducer(before, { type: 'material/replace', material: next })).toBe(next);
    expect(before.deck.title).not.toBe('Balíček');
  });
});

describe('příprava importu', () => {
  it.each([null, 17, 'text', {}])('odmítne nerozpoznaný vstup %j bez změny materiálu', (parsed) => {
    const before = initial();
    const snapshot = structuredClone(before);
    expect(prepareMaterialImport(parsed, before).ok).toBe(false);
    expect(before).toEqual(snapshot);
  });

  it('odvodí výpisky při importu samostatné prezentace', () => {
    const result = prepareMaterialImport({
      title: 'Importovaná prezentace',
      slides: [{ id: 's1', title: 'Snímek', type: 'theory', content: { bullet_points: ['Obsah'] } }],
    }, initial());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.resetSlideIndex).toBe(true);
    expect(result.material.deck.title).toBe('Importovaná prezentace');
    expect(result.material.document.title).toBe('Importovaná prezentace');
    expect(result.material.document.sections).toHaveLength(1);
  });

  it('import samotných otázek zachová prezentaci a výpisky', () => {
    const before = initial();
    const result = prepareMaterialImport({
      quiz_bank: [{ id: 'q1', text: 'Otázka?', type: 'short_answer', correct_answer: 'Ano', points: 2 }],
    }, before);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.resetSlideIndex).toBe(false);
    expect(result.material.deck).toBe(before.deck);
    expect(result.material.document.sections).toBe(before.document.sections);
    expect(result.material.document.quiz_bank?.[0].text).toBe('Otázka?');
  });

  it('import výpisků zachová prezentaci a navigaci', () => {
    const before = initial();
    const result = prepareMaterialImport({
      title: 'Samostatné výpisky',
      sections: [{ id: 'section', title: 'Kapitola', content: 'Text' }],
    }, before);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.material.deck).toBe(before.deck);
    expect(result.material.document.title).toBe('Samostatné výpisky');
    expect(result.resetSlideIndex).toBe(false);
  });

  it('balíček připraví všechny části před změnou stavu', () => {
    const before = initial();
    const result = prepareMaterialImport({
      presentation: { title: 'Prezentace', slides: [{ title: 'A', content: { bullet_points: ['B'] } }] },
      document: { title: 'Dokument', sections: [{ title: 'C', content: 'D' }] },
      quiz_bank: [{ text: 'Test?', type: 'open_ended', correct_answer: 'Rubrika' }],
    }, before);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.material.deck.title).toBe('Prezentace');
    expect(result.material.document.title).toBe('Dokument');
    expect(result.material.document.quiz_bank).toHaveLength(1);
    expect(result.info).toContain('1 snímků, 1 kapitol výpisků, 1 testových úloh');
  });
});

describe('kontext materiálu', () => {
  function Probe() {
    const deck = useDeck();
    const document = useStudyDocument();
    const actions = useMaterialActions();
    return createElement('p', null, `${deck.title}|${document.title}|${typeof actions.updateDocument}`);
  }

  it('poskytuje zadaný materiál i akce', () => {
    const material = initial();
    const html = renderToStaticMarkup(createElement(MaterialProvider, {
      initialState: material, children: createElement(Probe),
    }));
    expect(html).toContain(material.deck.title);
    expect(html).toContain('|function');
  });

  it('hlásí srozumitelnou chybu při chybějícím provideru', () => {
    expect(() => renderToStaticMarkup(createElement(Probe))).toThrow('vyžaduje MaterialProvider');
  });
});
