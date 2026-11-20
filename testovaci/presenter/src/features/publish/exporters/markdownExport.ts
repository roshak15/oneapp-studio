import { StudyDocument, DocumentSection } from '../../../core/types/document';

/**
 * Výpisky → Markdown.
 *
 * Výstup je záměrně napsaný tak, aby ho `markdownToBundle` umělo načíst zpátky:
 * nadpisy `##`/`###` dělají kapitoly, ```mermaid, ```bash a tabulky se zachovají,
 * sekce „Kontrolní otázky“ a „Zdroje“ se poznají podle názvu.
 */
export function documentToMarkdown(doc: StudyDocument): string {
  const out: string[] = [];

  out.push(`# ${doc.title}`, '');
  if (doc.subtitle) out.push(`*${doc.subtitle}*`, '');

  const meta: string[] = [];
  if (doc.subject) meta.push(`**Předmět:** ${doc.subject}`);
  if (doc.targetClass) meta.push(`**Třída:** ${doc.targetClass}`);
  if (doc.author) meta.push(`**Autor:** ${doc.author}`);
  if (doc.school) meta.push(`**Škola:** ${doc.school}`);
  if (doc.date) meta.push(`**Datum:** ${doc.date}`);
  if (typeof doc.maturitaTopic === 'number') {
    meta.push(`**Maturitní okruh:** ${doc.maturitaTopic}`);
  }
  if (meta.length) out.push(meta.join('  \n'), '');

  if (doc.tags?.length) out.push(`**Klíčová slova:** ${doc.tags.join(', ')}`, '');

  if (doc.summary) out.push('## Souhrn', '', doc.summary, '');

  if (doc.learning_objectives?.length) {
    out.push('## Cíle výuky', '');
    doc.learning_objectives.forEach((o) => out.push(`- ${o}`));
    out.push('');
  }

  (doc.sections || []).forEach((s) => out.push(...sectionToMarkdown(s, 2)));

  if (doc.review_questions?.length) {
    out.push('## Kontrolní otázky', '');
    doc.review_questions.forEach((q, i) => {
      out.push(`${i + 1}. ${q.question}`);
      if (q.answer) out.push(`   - Odpověď: ${q.answer}`);
    });
    out.push('');
  }

  if (doc.quiz_bank?.length) {
    out.push('## Banka testových úloh', '');
    doc.quiz_bank.forEach((q, i) => {
      out.push(`${i + 1}. ${q.text}`);
      (q.options || []).forEach((opt, oi) => {
        out.push(`   ${String.fromCharCode(97 + oi)}) ${opt}`);
      });
      const correct = describeCorrect(q);
      if (correct) out.push(`   - Správně: ${correct}`);
      if (q.feedback) out.push(`   - Vysvětlení: ${q.feedback}`);
    });
    out.push('');
  }

  if (doc.sources?.length) {
    out.push('## Zdroje', '');
    doc.sources.forEach((src) => {
      const parts = [src.title];
      if (src.locator) parts.push(src.locator);
      if (src.url) parts.push(src.url);
      out.push(`- ${parts.filter(Boolean).join(' — ')}`);
    });
    out.push('');
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function describeCorrect(q: {
  type?: string;
  options?: string[];
  correct_index?: number;
  correct_indices?: number[];
  correct_answer?: string;
}): string {
  if (Array.isArray(q.correct_indices) && q.correct_indices.length) {
    return q.correct_indices.map((i) => String.fromCharCode(97 + i)).join(', ');
  }
  if (typeof q.correct_index === 'number') {
    return String.fromCharCode(97 + q.correct_index);
  }
  if (q.correct_answer) return q.correct_answer;
  return '';
}

function sectionToMarkdown(sec: DocumentSection, depth: number): string[] {
  const out: string[] = [];
  const level = Math.min(6, Math.max(2, depth));
  out.push(`${'#'.repeat(level)} ${sec.title}`, '');

  if (sec.content) out.push(sec.content, '');

  if (sec.bullet_points?.length) {
    sec.bullet_points.forEach((b) => out.push(`- ${b}`));
    out.push('');
  }

  if (sec.callout) {
    out.push(`> **${sec.callout.title}** — ${sec.callout.content}`, '');
  }

  if (sec.code?.snippet) {
    out.push('```' + (sec.code.language || ''), sec.code.snippet, '```', '');
  }

  if (sec.terminal) {
    out.push('```bash', `$ ${sec.terminal.command}`, sec.terminal.output || '', '```', '');
  }

  if (sec.mermaid_diagram) {
    out.push('```mermaid', sec.mermaid_diagram, '```', '');
  }

  if (sec.table?.headers?.length) {
    const headersArray = Array.isArray(sec.table.headers) ? sec.table.headers : [];
    out.push(`| ${headersArray.map(h => typeof h === 'object' ? JSON.stringify(h) : String(h)).join(' | ')} |`);
    out.push(`| ${headersArray.map(() => '---').join(' | ')} |`);
    (Array.isArray(sec.table.rows) ? sec.table.rows : []).forEach((row) => out.push(`| ${(Array.isArray(row) ? row : [String(row)]).map(c => typeof c === 'object' ? JSON.stringify(c) : String(c)).join(' | ')} |`));
    out.push('');
  }

  if (sec.embed?.url) {
    out.push(`[${sec.embed.title || sec.embed.url}](${sec.embed.url})`, '');
  }

  (sec.subsections || []).forEach((sub) => out.push(...sectionToMarkdown(sub, depth + 1)));

  return out;
}
