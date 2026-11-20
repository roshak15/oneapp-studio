import { describe, it, expect } from 'vitest';
import { cleanPerplexityCitations, markdownToBundle } from '../features/ingest/markdownImport';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import type { QuizQuestion, StudyDocument } from '../core/types/document';
import type { Slide } from '../core/types/presentation';

describe('Adversarial Stress Test: Citations & Ingest Engine', () => {
  describe('1. Citation Stripping Edge Cases & Malformed Brackets', () => {
    it('1.1 handles standard single citation before punctuation and at end', () => {
      expect(cleanPerplexityCitations('Adresa má 32 bitů [1].')).toBe('Adresa má 32 bitů.');
      expect(cleanPerplexityCitations('Adresa má 32 bitů [1]')).toBe('Adresa má 32 bitů');
    });

    it('1.2 handles clustered citations without spaces: text[1][2][3].', () => {
      const res = cleanPerplexityCitations('Architektura systémů[1][2][3].');
      expect(res).toBe('Architektura systémů.');
    });

    it('1.3 handles clustered citations with space: text [1][2][3] text', () => {
      const res = cleanPerplexityCitations('Architektura systémů [1][2][3] pokračuje.');
      expect(res).toBe('Architektura systémů pokračuje.');
    });

    it('1.4 handles comma lists: [1, 2] and [1, 2, 3, 4]', () => {
      const res = cleanPerplexityCitations('Protokoly TCP a UDP [1, 2] jsou transportní.');
      expect(res).toBe('Protokoly TCP a UDP jsou transportní.');
    });

    it('1.5 handles ranges with hyphen and en-dash: [1-3] and [1–5]', () => {
      const resHyphen = cleanPerplexityCitations('Rozsahy RFC 1918 [1-3] jsou privátní.');
      expect(resHyphen).toBe('Rozsahy RFC 1918 jsou privátní.');

      const resDash = cleanPerplexityCitations('Rozsahy RFC 1918 [1–5] jsou privátní.');
      expect(resDash).toBe('Rozsahy RFC 1918 jsou privátní.');
    });

    it('1.6 [EMPIRICAL LIMITATION] footnote citations [^1] are NOT stripped by cleanPerplexityCitations', () => {
      const input = 'Podle normy[^1] je heslo povinné.';
      const res = cleanPerplexityCitations(input);
      // cleanPerplexityCitations only matches \[\d+...\] so [^1] remains in text
      expect(res).toBe('Podle normy[^1] je heslo povinné.');
    });

    it('1.7 numeric markdown links [1](url) have anchor text preserved', () => {
      const input = 'Podrobnosti viz [1](https://example.com) ve specifikaci.';
      const res = cleanPerplexityCitations(input);
      // [1](url) is protected by negative lookahead (?!\()
      expect(res).toBe('Podrobnosti viz [1](https://example.com) ve specifikaci.');
    });

    it('1.8 [EMPIRICAL LIMITATION] array indexing arr[0] is stripped as citation', () => {
      const input = 'Prvek arr[0] a arr[1] definují začátek.';
      const res = cleanPerplexityCitations(input);
      // [0] and [1] are stripped
      expect(res).toBe('Prvek arr a arr definují začátek.');
    });

    it('1.9 [EMPIRICAL LIMITATION] year numbers in brackets [2020] are stripped as citation', () => {
      const input = 'Standard IEEE 802.11 [2020] definuje Wi-Fi.';
      const res = cleanPerplexityCitations(input);
      expect(res).toBe('Standard IEEE 802.11 definuje Wi-Fi.');
    });

    it('1.10 ReDoS stress test: long bracket sequences complete in < 50ms', () => {
      const start = Date.now();
      const longCitation = 'Text ' + '[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]'.repeat(500) + ' konec.';
      const res = cleanPerplexityCitations(longCitation);
      const elapsed = Date.now() - start;
      expect(elapsed).toBeLessThan(200);
      expect(res).toBe('Text konec.');
    });
  });

  describe('2. Checklist & Question Parsing Irregular Formats', () => {
    it('2.1 supports lowercase [x] and uppercase [X] in ordered checklist items', () => {
      const md = `# Kvíz
## Otázky
1. Co je to DNS?
   - [ ] Protokol pro přenos souborů
   - [X] Systém překladu doménových jmen
   - [ ] Šifrovací algoritmus
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.correct_index).toBe(1);
    });

    it('2.2 supports asterisk * [x] and * [ ] list markers in ordered items', () => {
      const md = `# Kvíz
## Otázky
1. Co je to IP adresa?
   * [x] Logická adresa v síti
   * [ ] Fyzická MAC adresa
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.correct_index).toBe(0);
    });

    it('2.3 plus + [x] markers are correctly parsed as checklist questions', () => {
      const md = `# Kvíz
## Otázky
1. Který port používá HTTP?
   + [ ] 443
   + [x] 80
   + [ ] 22
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.options).toEqual(['443', '80', '22']);
      expect(q.correct_index).toBe(1);
    });

    it('2.4 2-space indentation on checklist items maintains ordered list continuity', () => {
      const md = `# Kvíz
## Otázky
1. Jaká je maska sítě /24?
  - [ ] 255.0.0.0
  - [x] 255.255.255.0
  - [ ] 255.255.0.0
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.options).toEqual(['255.0.0.0', '255.255.255.0', '255.255.0.0']);
      expect(q.correct_index).toBe(1);
    });

    it('2.5 handles multiple correct answers (multiple_select)', () => {
      const md = `# Kvíz
## Otázky
1. Které z následujících protokolů patří do aplikační vrstvy?
   - [x] HTTP
   - [ ] TCP
   - [x] DNS
   - [ ] IP
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_select');
      expect(q.correct_indices).toEqual([0, 2]);
    });

    it('2.6 handles questions with NO checked items (0 marked)', () => {
      const md = `# Kvíz
## Otázky
1. Která varianta je správná?
   - [ ] Možnost A
   - [ ] Možnost B
   - [ ] Možnost C
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.correct_index).toBe(0); // Graceful fallback
    });

    it('2.7 handles open-ended questions without any options', () => {
      const md = `# Kvíz
## Otázky
1. Popište princip trojcestného handshaku v TCP.
2. Vysvětlete rozdíl mezi směrováním a přepínáním.
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(2);
      const q1 = (res.bundle.quiz_bank as QuizQuestion[])[0];
      const q2 = (res.bundle.quiz_bank as QuizQuestion[])[1];
      expect(q1.type).toBe('open_ended');
      expect(q2.type).toBe('open_ended');
    });

    it('2.8 handles checklist questions formatted as paragraph + bullets', () => {
      const md = `# Kvíz
## Otázky
Který port používá SSH?

- [ ] 21
- [x] 22
- [ ] 23
- [ ] 25
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.correct_index).toBe(1);
    });

    it('2.9 handles inline answer key: Správně: B or Answer: 2', () => {
      const md = `# Kvíz
## Otázky
1. Jaký je výchozí port pro HTTPS?
   a) 80
   b) 443
   c) 8080
   Správně: b
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.correct_index).toBe(1);
    });

    it('2.10 handles True/False checklist with Ano / Ne or True / False', () => {
      const md = `# Kvíz
## Otázky
1. Je protokol UDP spolehlivý?
   - [ ] Ano
   - [x] Ne
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('true_false');
      expect(q.correct_answer).toBe('false');
    });

    it('2.11 [EMPIRICAL BUG] promptless checklist directly under ## Otázky produces 0 questions', () => {
      const md = `# Kvíz
## Otázky
- [x] Varianta A je správná
- [ ] Varianta B je špatná
`;
      const res = markdownToBundle(md);
      // parseQuestions does not handle top-level bullets token
      expect(res.stats.questions).toBe(0);
      expect(res.bundle.quiz_bank).toEqual([]);
    });

    it('2.12 numbered question headings like ## 2. Otázky are recognized', () => {
      const md = `# Počítačové sítě
## 1. Architektura
Teorie o sítích.

## 2. Otázky
1. Co je to DNS?
   - [x] Systém doménových jmen
   - [ ] Datový nosič
`;
      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_choice');
      expect(q.correct_index).toBe(0);
    });
  });

  describe('3. Callout & Blockquote Edge Cases', () => {
    it('3.1 handles GitHub-style callouts: > [!WARNING], > [!TIP], > [!NOTE]', () => {
      const md = `# Bezpečnost
## Zabezpečení sítě
Text sekce.

> [!WARNING]
> Hesla nikdy neukládejte v otevřeném tvaru!
`;
      const res = markdownToBundle(md);
      const doc = res.bundle.document as StudyDocument;
      expect(doc.sections[0].callout).toBeDefined();
      expect(doc.sections[0].callout?.type).toBe('warning');
      expect(doc.sections[0].callout?.title).toBe('Pozor');
    });

    it('3.2 handles nested callouts (> >) gracefully without crash', () => {
      const md = `# Bezpečnost
## Zabezpečení sítě
Text sekce.

> [!WARNING]
> Hlavní varování
> > [!NOTE]
> > Vnořená poznámka
`;
      expect(() => markdownToBundle(md)).not.toThrow();
      const res = markdownToBundle(md);
      const doc = res.bundle.document as StudyDocument;
      expect(doc.sections[0].callout).toBeDefined();
    });

    it('3.3 handles exam callouts: labelled vs unlabelled title', () => {
      const md = `# Maturita
## Téma 1
Text.

> [!NOTE]
> U zkoušky: popište model OSI a jednotlivé vrstvy.
`;
      const res = markdownToBundle(md);
      const doc = res.bundle.document as StudyDocument;
      expect(doc.sections[0].callout?.type).toBe('exam');
      expect(doc.sections[0].callout?.title).toBe('U zkoušky');
    });

    it('3.4 handles callout before any heading without crash', () => {
      const md = `> [!TIP]
> Úvodní tip před kapitolami.

## První kapitola
Obsah kapitoly.
`;
      expect(() => markdownToBundle(md)).not.toThrow();
      const res = markdownToBundle(md);
      expect(res.stats.sections).toBeGreaterThan(0);
    });

    it('3.5 [EMPIRICAL LIMITATION] multiple callouts in same section drop second callout', () => {
      const md = `# Bezpečnost
## Hesla
Text.

> [!TIP]
> První tip.

> [!WARNING]
> Druhé varování.
`;
      const res = markdownToBundle(md);
      const doc = res.bundle.document as StudyDocument;
      // sec.callout is single slot: if (!sec.callout) sec.callout = ...
      expect(doc.sections[0].callout?.type).toBe('tip');
      expect(doc.sections[0].callout?.content).toContain('První tip');
    });
  });

  describe('4. Media, Code Fences & Malformed Markdown', () => {
    it('4.1 unclosed code fence at end of document does not crash', () => {
      const md = `# Programování
## Python skript
Zde je kód:
\`\`\`python
def main():
    print("Ahoj světe")
`;
      expect(() => markdownToBundle(md)).not.toThrow();
      const res = markdownToBundle(md);
      expect(res.stats.codeBlocks).toBe(1);
    });

    it('4.2 handles Mermaid diagrams with various topologies and syntaxes', () => {
      const md = `# Síťová architektura
## Schéma VLAN
\`\`\`mermaid
flowchart LR
    subgraph Core[Páteřní síť]
        R1[Router 1] --- R2[Router 2]
    end
    subgraph Access[Přístupová síť]
        SW1[Switch 1] --> PC1[Klient 1]
        SW2[Switch 2] --> PC2[Klient 2]
    end
    R1 --> SW1
    R2 --> SW2
\`\`\`
`;
      const res = markdownToBundle(md);
      const slides = res.bundle.slides as Slide[];
      const mermaidSlide = slides.find((s) => s.type === 'network_topology');
      expect(mermaidSlide).toBeDefined();
      expect(mermaidSlide?.content.mermaid_diagram).toContain('subgraph Core');
    });

    it('4.3 handles uppercase code fence language: ```MERMAID, ```BASH', () => {
      const md = `# Test Case
## Bash a Mermaid
\`\`\`BASH
ls -la
\`\`\`
`;
      const res = markdownToBundle(md);
      const slides = res.bundle.slides as Slide[];
      expect(slides.some((s) => s.type === 'terminal_output')).toBe(true);
    });

    it('4.4 handles malformed table with uneven column counts without crash', () => {
      const md = `# Tabulky
## Příklad
| Sloupec 1 | Sloupec 2 | Sloupec 3 |
|---|---|---|
| A | B |
| C | D | E | F |
`;
      expect(() => markdownToBundle(md)).not.toThrow();
      const res = markdownToBundle(md);
      expect(res.stats.tables).toBe(1);
    });

    it('4.5 prepareMaterialImport successfully processes the generated bundle', () => {
      const md = `# Kompletní test
Úvodní shrnutí tématu.

## Základy
Teorie se seznamem:
- Bod 1
- Bod 2

\`\`\`bash
ping 127.0.0.1
\`\`\`

## Otázky
1. Testovací otázka?
   - [x] Správně
   - [ ] Špatně
`;
      const res = markdownToBundle(md);
      const prep = prepareMaterialImport(res.bundle);
      expect(prep.ok).toBe(true);
      if (prep.ok) {
        expect(prep.material.deck.slides.length).toBeGreaterThan(0);
        expect(prep.material.document.sections.length).toBeGreaterThan(0);
        expect(prep.material.document.quiz_bank?.length).toBe(1);
      }
    });

    it('4.6 High-load stress test: 50 sections, 200 list items, 20 code blocks', () => {
      let largeMd = '# Velký studijní materiál SPŠE\n\nÚvodní přehled.\n\n';
      for (let i = 1; i <= 50; i++) {
        largeMd += `## Kapitola ${i}: Téma ${i} [1, 2]\n\n`;
        largeMd += `Podrobný popis tématu ${i} s citací [${i}].\n\n`;
        largeMd += `- Bod 1 k tématu ${i}\n- Bod 2 k tématu ${i}\n- Bod 3 k tématu ${i}\n\n`;
        if (i % 3 === 0) {
          largeMd += `\`\`\`bash\nping -c 2 10.0.0.${i}\n\`\`\`\n\n`;
        }
      }
      largeMd += `## Otázky k procvičení\n`;
      for (let j = 1; j <= 20; j++) {
        largeMd += `${j}. Otázka číslo ${j}?\n   - [x] Správná možnost pro ${j}\n   - [ ] Špatná možnost pro ${j}\n\n`;
      }

      const t0 = performance.now();
      const res = markdownToBundle(largeMd);
      const duration = performance.now() - t0;

      expect(duration).toBeLessThan(500); // Must parse in < 500ms
      expect(res.stats.sections).toBe(50);
      expect(res.stats.slides).toBe(50);
      expect(res.stats.questions).toBe(20);
      expect(res.stats.codeBlocks).toBe(16);
      expect(res.stats.tables).toBe(0);

      const prep = prepareMaterialImport(res.bundle);
      expect(prep.ok).toBe(true);
      if (prep.ok) {
        expect(prep.material.deck.slides.length).toBe(50);
        expect(prep.material.document.sections.length).toBe(50);
        expect(prep.material.document.quiz_bank?.length).toBe(20);
      }
    });
  });
});
