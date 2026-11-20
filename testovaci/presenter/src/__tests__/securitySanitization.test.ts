import { describe, it, expect } from 'vitest';
import { sanitizeInlineHtml, safeWebUrl } from '../core/utils/sanitizer';
import { buildDocumentPrintHtml } from '../features/publish/exporters/printDocument';
import { StudyDocument } from '../core/types/document';

describe('Bezpečnostní sanitizace (XSS ochrana)', () => {
  describe('sanitizeInlineHtml', () => {
    it('odstraní škodlivé <script> tagy a zachová bezpečný text', () => {
      const payload = 'Důležitý bod <script>alert(1)</script> po skriptu';
      const clean = sanitizeInlineHtml(payload);
      expect(clean).not.toContain('<script');
      expect(clean).not.toContain('alert(1)');
      expect(clean).toContain('Důležitý bod');
      expect(clean).toContain('po skriptu');
    });

    it('odstraní inline event handlery jako onerror, onload, onclick', () => {
      const payload = '<img src="x" onerror="alert(localStorage.getItem(\'token\'))">Text';
      const clean = sanitizeInlineHtml(payload);
      expect(clean).not.toContain('onerror');
      expect(clean).not.toContain('alert');
      expect(clean).toContain('Text');
    });

    it('povoluje bezpečné značky jako <b>, <strong>, <i>, <code>, <mark>', () => {
      const formatted = 'Bod s <strong>tučným textem</strong> a <code>printf()</code> kódem';
      const clean = sanitizeInlineHtml(formatted);
      expect(clean).toContain('<strong>tučným textem</strong>');
      expect(clean).toContain('<code>printf()</code>');
    });
  });

  describe('safeWebUrl', () => {
    it('povoluje platné https:// a http:// adresy', () => {
      expect(safeWebUrl('https://example.com/page')).toBe('https://example.com/page');
      expect(safeWebUrl('http://insecure.org')).toBe('http://insecure.org/');
    });

    it('zablokuje javascript: a data: protokoly', () => {
      expect(safeWebUrl('javascript:alert(document.domain)')).toBeUndefined();
      expect(safeWebUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
      expect(safeWebUrl('vbscript:msgbox(1)')).toBeUndefined();
    });

    it('povoluje bezpečné relativní URL v rámci webu', () => {
      expect(safeWebUrl('/assets/doc.pdf')).toBe('/assets/doc.pdf');
      // Ale zakáže protokolově-relativní URL //evil.com
      expect(safeWebUrl('//evil.com/phish')).toBeUndefined();
    });
  });

  describe('buildDocumentPrintHtml', () => {
    it('escapuje Mermaid kód a sanitizuje odrážky', () => {
      const doc: StudyDocument = {
        id: 'doc-test',
        title: 'Bezpečnostní test',
        subject: 'PS',
        author: 'Test',
        school: 'SPŠE',
        date: '2026',
        tags: [],
        summary: '',
        learning_objectives: [],
        review_questions: [],
        sections: [
          {
            id: 'sec-1',
            title: 'Kapitola 1',
            level: 1,
            content: 'Obsah',
            bullet_points: ['<img src=x onerror=alert(1)>Bod 1'],
            mermaid_diagram: 'graph TD\n  A[Klient] --> B[Server </pre><script>alert(1)</script>]',
          },
        ],
      };

      const html = buildDocumentPrintHtml(doc);
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).not.toContain('onerror=alert');
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    });
  });
});
