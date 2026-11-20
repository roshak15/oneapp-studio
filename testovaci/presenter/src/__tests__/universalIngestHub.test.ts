import { describe, it, expect } from 'vitest';
import { markdownToBundle, cleanPerplexityCitations } from '../features/ingest/markdownImport';
import { extractJsonValue } from '../features/ingest/jsonExtract';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import type { QuizQuestion, StudyDocument } from '../core/types/document';
import type { Slide } from '../core/types/presentation';

describe('Universal Ingest Hub & R3 Markdown Parser', () => {
  describe('Perplexity Citation Cleaning', () => {
    it('removes single citations like [1] and [2]', () => {
      const input = 'IPv4 adresa se skládá ze 32 bitů [1] a dělí se do oktetů [2].';
      expect(cleanPerplexityCitations(input)).toBe('IPv4 adresa se skládá ze 32 bitů a dělí se do oktetů.');
    });

    it('removes compound citations like [1, 2], [1-3], [1][2]', () => {
      const input = 'Zápis probíhá v dekadickém tvaru [1, 2] nebo binárním [3–5][6].';
      expect(cleanPerplexityCitations(input)).toBe('Zápis probíhá v dekadickém tvaru nebo binárním.');
    });
  });

  describe('GFM Checklists parsing into QuizQuestions', () => {
    it('parses checklist with single [x] as multiple_choice question', () => {
      const md = `# Testovací kvíz
## Otázky k procvičení
1. Který port používá HTTPS?
   - [ ] 80
   - [x] 443
   - [ ] 22
   - [ ] 53
   *Vysvětlení: HTTPS běží na TCP portu 443.*
`;

      const res = markdownToBundle(md);
      expect(res.stats.questions).toBe(1);

      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q).toBeDefined();
      expect(q.text).toBe('Který port používá HTTPS?');
      expect(q.type).toBe('multiple_choice');
      expect(q.options).toEqual(['80', '443', '22', '53']);
      expect(q.correct_index).toBe(1);
      expect(q.feedback).toContain('HTTPS běží na TCP portu 443');
    });

    it('parses checklist with multiple [x] as multiple_select question', () => {
      const md = `# Privátní sítě
## Otázky
1. Vyberte privátní rozsahy dle RFC 1918:
   - [x] 10.0.0.0/8
   - [x] 172.16.0.0/12
   - [ ] 8.8.8.8/32
   - [x] 192.168.0.0/16
`;

      const res = markdownToBundle(md);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('multiple_select');
      expect(q.correct_indices).toEqual([0, 1, 3]);
    });

    it('parses True/False checklist question correctly', () => {
      const md = `# Sítě
## Otázky
1. Adresa 127.0.0.1 je loopback.
   - [x] Pravda
   - [ ] Nepravda
`;

      const res = markdownToBundle(md);
      const q = (res.bundle.quiz_bank as QuizQuestion[])[0];
      expect(q.type).toBe('true_false');
      expect(q.correct_answer).toBe('true');
    });
  });

  describe('Callout Blocks parsing', () => {
    it('parses GitHub style callouts > [!TIP] and > [!WARNING]', () => {
      const md = `# Bezpečnost
## Zásady hesel
Pravidla pro silná hesla.

> [!TIP]
> Používejte passphrase místo jednoho slova!

> [!WARNING]
> Nikdy neukládejte hesla v prostém textu!
`;

      const res = markdownToBundle(md);
      const doc = res.bundle.document as StudyDocument;
      expect(doc.sections.length).toBeGreaterThan(0);
      const sec = doc.sections[0];
      expect(sec.callout).toBeDefined();
      expect(['tip', 'warning', 'info']).toContain(sec.callout?.type);
    });
  });

  describe('Mermaid & Terminal code block parsing', () => {
    it('creates network_topology slide for mermaid diagrams', () => {
      const md = `# Síťová topologie
## Schéma sítě
\`\`\`mermaid
flowchart TD
  Switch --> PC1
  Switch --> PC2
\`\`\`
`;

      const res = markdownToBundle(md);
      const slides = res.bundle.slides as Slide[];
      expect(slides.some((s) => s.type === 'network_topology')).toBe(true);
    });

    it('creates terminal_output slide for bash code blocks', () => {
      const md = `# Linux správa
## Diagnostika sítě
\`\`\`bash
ip a
ping -c 4 8.8.8.8
\`\`\`
`;

      const res = markdownToBundle(md);
      const slides = res.bundle.slides as Slide[];
      expect(slides.some((s) => s.type === 'terminal_output')).toBe(true);
    });
  });

  describe('JSON Fallback resilience', () => {
    it('seamlessly imports JSON text when pasted instead of markdown', () => {
      const jsonText = JSON.stringify({
        schema: 'spse-studio/v1',
        meta: { topic: 'Fallback JSON', subject: 'OS' },
        slides: [
          {
            id: 's1',
            title: 'Snímek z JSON',
            type: 'theory',
            content: { bullet_points: ['Bod 1', 'Bod 2'] },
          },
        ],
        document: {
          title: 'Fallback JSON',
          subject: 'OS',
          summary: 'Shrnutí',
          sections: [],
        },
        quiz_bank: [
          {
            id: 'q1',
            text: 'Otázka z JSON?',
            type: 'multiple_choice',
            options: ['A', 'B'],
            correct_index: 0,
            points: 1,
          },
        ],
      });

      const extracted = extractJsonValue(jsonText);
      expect(extracted).not.toBeNull();
      const parsed = JSON.parse(extracted!);
      const prepared = prepareMaterialImport(parsed);
      expect(prepared.ok).toBe(true);
      if (prepared.ok) {
        expect(prepared.material.deck.title).toBe('Fallback JSON');
        expect(prepared.material.deck.slides.length).toBe(1);
        expect(prepared.material.document.quiz_bank?.length).toBe(1);
      }
    });
  });
});
