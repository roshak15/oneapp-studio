import { describe, it, expect } from 'vitest';
import { normalizeDeck } from '../features/ingest/jsonSchema';
import { parseSingleSlideJson } from '../features/studio/singleSlideJson';
import { Slide } from '../core/types/presentation';

describe('Snímek typu blocks (Informační bloky / Karty)', () => {
  it('normalizeDeck zachová typ blocks a jeho strukturu', () => {
    const raw = {
      title: 'Architektura sítě',
      subject: 'PS',
      slides: [
        {
          id: 'slide-blocks-1',
          title: 'Vrstvy modelu TCP/IP',
          type: 'blocks',
          content: {
            bullet_points: ['Přehled 4 vrstev'],
            blocks_style: 'timeline',
            blocks: [
              { title: 'Aplikační', text: 'HTTP, DNS, SSH', icon: '1' },
              { title: 'Transportní', text: 'TCP, UDP', icon: '2' },
            ],
          },
        },
      ],
    };

    const deck = normalizeDeck(raw);
    expect(deck.slides).toHaveLength(1);
    expect(deck.slides[0].type).toBe('blocks');
    expect(deck.slides[0].content.blocks_style).toBe('timeline');
    expect(deck.slides[0].content.blocks).toHaveLength(2);
    expect(deck.slides[0].content.blocks?.[0].title).toBe('Aplikační');
  });

  it('parseSingleSlideJson přijme a zvaliduje snímek typu blocks', () => {
    const original: Slide = {
      id: 'slide-1',
      title: 'Původní',
      type: 'theory',
      content: { bullet_points: [] },
    };

    const inputJson = JSON.stringify({
      title: 'Karty',
      type: 'blocks',
      content: {
        blocks_style: 'grid',
        blocks: [
          { title: 'Karta A', text: 'Popis A', icon: '⚡' },
        ],
      },
    });

    const res = parseSingleSlideJson(inputJson, original);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.slide.type).toBe('blocks');
      expect(res.slide.content.blocks?.[0].icon).toBe('⚡');
      expect(res.slide.content.blocks_style).toBe('grid');
    }
  });
});
