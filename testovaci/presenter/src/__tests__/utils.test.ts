import { describe, expect, it } from 'vitest';
import { escapeHtml, stripHtmlTags } from '../core/utils/html';
import { fileStem, slugify } from '../core/utils/download';
import { cleanMermaid } from '../shared/ui/mermaid';
import { detectSubjectTheme, SUBJECT_THEMES } from '../shared/theme/subjectTheme';
import { createId } from '../core/utils/ids';

describe('html', () => {
  it('escapeHtml', () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#039;&lt;/a&gt;');
    expect(escapeHtml(undefined)).toBe('');
  });
  it('stripHtmlTags', () => {
    expect(stripHtmlTags('<b>tučně</b> a <i>kurzíva</i>')).toBe('tučně a kurzíva');
  });
});

describe('download názvy', () => {
  it('fileStem', () => {
    expect(fileStem('Směrování v IP sítích')).toBe('směrování_v_ip_sítích');
    expect(fileStem(undefined, 'x')).toBe('x');
  });
  it('slugify odstraní diakritiku a ořeže délku', () => {
    expect(slugify('Směrování v IP sítích')).toBe('smerovani-v-ip-sitich');
    expect(slugify('a'.repeat(100)).length).toBeLessThanOrEqual(40);
    expect(slugify('   ')).toBe('material');
  });
});

describe('cleanMermaid', () => {
  it('obalí popisek se závorkami do uvozovek a smaže středníky na konci řádků', () => {
    expect(cleanMermaid('graph TD\n  A[CorePC (2026)] --> B;')).toBe('graph TD\n  A["CorePC (2026)"] --> B');
  });
  it('už ocitovaný popisek nechá být', () => {
    expect(cleanMermaid('A["X (1)"]')).toBe('A["X (1)"]');
  });
});

describe('detectSubjectTheme', () => {
  it('odhadne téma z názvu předmětu', () => {
    expect(detectSubjectTheme('Počítačové sítě')).toBe('net');
    expect(detectSubjectTheme('Kybernetická bezpečnost')).toBe('cyber');
    expect(detectSubjectTheme('Operační systémy')).toBe('os');
    expect(detectSubjectTheme(undefined)).toBe('os');
  });
  it('každé téma má paletu', () => {
    for (const t of Object.values(SUBJECT_THEMES)) {
      expect(t.palette.primary).toMatch(/^#/);
    }
  });
});

describe('createId', () => {
  it('generuje unikátní id s prefixem', () => {
    const ids = new Set(Array.from({ length: 50 }, () => createId('s')));
    expect(ids.size).toBe(50);
    expect([...ids][0].startsWith('s')).toBe(true);
  });
});
