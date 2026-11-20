import { describe, expect, it } from 'vitest';
import { markdownToBundle } from '../features/ingest/markdownImport';
import { documentToMarkdown } from '../features/publish/exporters/markdownExport';
import { detectJsonKind } from '../features/ingest/jsonSchema';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';

const MD = `# Směrování v IP sítích

Krátké shrnutí lekce.

## Statické směrování

Text o statickém směrování.

- Výhoda: jednoduchost
- Nevýhoda: údržba

\`\`\`bash
ip route add 10.0.0.0/8 via 192.168.1.1
\`\`\`

## Dynamické směrování

| Protokol | Typ |
|---|---|
| OSPF | link-state |
| RIP | distance-vector |
`;

describe('markdownToBundle', () => {
  it('rozseká Markdown na sekce, kód a tabulky', () => {
    const r = markdownToBundle(MD, { subject: 'Počítačové sítě' });
    const doc = r.bundle.document as { title: string; sections: unknown[] };
    expect(doc.title).toBe('Směrování v IP sítích');
    expect(r.stats.sections).toBe(2);
    expect(r.stats.codeBlocks).toBe(1);
    expect(r.stats.tables).toBe(1);
    expect(r.stats.slides).toBeGreaterThan(0);
    expect(detectJsonKind(r.bundle)).toBe('bundle');
  });
});

describe('documentToMarkdown ↔ markdownToBundle', () => {
  it('export ukázkových výpisků se dá znovu naimportovat', () => {
    const doc = Object.values(SAMPLE_DOCUMENTS)[0];
    const md = documentToMarkdown(doc);
    expect(md.startsWith('# ')).toBe(true);
    const back = markdownToBundle(md, { subject: doc.subject });
    const backDoc = back.bundle.document as { title: string; sections: unknown[] };
    expect(backDoc.title).toBe(doc.title);
    expect(backDoc.sections.length).toBeGreaterThan(0);
  });
});
