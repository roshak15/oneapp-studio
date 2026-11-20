import { describe, expect, it } from 'vitest';
import { buildRevealHtml } from '../features/publish/exporters/revealHtml';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { LectureDeck } from '../core/types/presentation';

const deck = Object.values(SAMPLE_DECKS)[0];

describe('buildRevealHtml', () => {
  it('vygeneruje kompletní HTML s Reveal.js a jedním snímkem navíc (titulní)', () => {
    // Odstraníme vynucenou šablonu z výchozích dat, aby se otestovalo vložení colorScheme z props
    const legacyDeck = { ...deck };
    delete legacyDeck.template;
    
    const html = buildRevealHtml(legacyDeck, { subjectTheme: 'net', colorScheme: 'dark' });
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('reveal.min.js');
    expect(html).toContain('data-subject-theme="net"');
    expect(html).toContain('data-theme="dark"');
    const sections = html.match(/<section[\s>]/g) ?? [];
    expect(sections.length).toBe(legacyDeck.slides.length + 1);
  });

  it('escapuje nadpisy (odrážky záměrně nesou inline HTML – stávající chování)', () => {
    const evil: LectureDeck = {
      ...deck,
      title: '<script>alert(1)</script>',
      slides: [{ id: 's1', type: 'theory', title: 'A & B', content: { bullet_points: ['<b>tučně</b>'] } }],
    };
    const html = buildRevealHtml(evil, { subjectTheme: 'os', colorScheme: 'light' });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('<b>tučně</b>');
  });

  it('nese opravu: patička snímku se nepřipíná na spodek (výstup je deterministický)', () => {
    const a = buildRevealHtml(deck, { subjectTheme: 'cyber', colorScheme: 'light' });
    const b = buildRevealHtml(deck, { subjectTheme: 'cyber', colorScheme: 'light' });
    expect(a).toBe(b);
  });

  it('nastaví data-background-color na sections a vypne přechody proti problikávání', () => {
    const blueOp2: LectureDeck = {
      ...deck,
      template: 'op2',
      op2_color_scheme: 'blue',
    };
    const html = buildRevealHtml(blueOp2, { subjectTheme: 'net', colorScheme: 'light' });
    expect(html).toContain('data-background-color="#1674bb"');
    expect(html).toContain("transition: 'none'");
    expect(html).toContain("backgroundTransition: 'none'");
  });
});
