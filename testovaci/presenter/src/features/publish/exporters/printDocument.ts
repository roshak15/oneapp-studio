/**
 * Tisk výpisků na A4 – sestavení HTML a otevření tiskového okna.
 */

import type { ContentBlock } from '../../../core/types/content';
import { DocumentSection, StudyDocument } from '../../../core/types/document';
import { escapeHtml } from '../../../core/utils/html';
import { sanitizeInlineHtml } from '../../../core/utils/sanitizer';
import { MERMAID_CDN } from './revealHtml';

function renderPrintBlock(blk: ContentBlock): string {
  switch (blk.kind) {
    case 'markdown_prose':
      return `<p>${escapeHtml(blk.markdown)}</p>`;
    case 'bullets': {
      const tag = blk.ordered ? 'ol' : 'ul';
      return `<${tag} style="margin: 8px 0; padding-left: 20px;">${blk.items.map((b) => `<li>${sanitizeInlineHtml(b)}</li>`).join('')}</${tag}>`;
    }
    case 'code':
      return `<pre style="background:#0f172a; color:#4ade80; padding:12px; border-radius:6px; font-size:11px;"><code>${escapeHtml(blk.snippet)}</code></pre>`;
    case 'terminal':
      return `<div style="background:#020617; color:#4ade80; padding:12px; border-radius:6px; font-family:monospace; font-size:11px; margin: 12px 0;"><div style="color:#22c55e; margin-bottom:4px;">${escapeHtml(blk.prompt ? `${blk.prompt} ` : '$ ')}${escapeHtml(blk.command)}</div><pre style="color:#e2e8f0; margin:0; white-space:pre-wrap;">${escapeHtml(blk.output)}</pre></div>`;
    case 'callout': {
      let borderColor = '#38bdf8';
      let bgColor = '#f0f9ff';
      if (blk.variant === 'tip') {
        borderColor = '#22c55e';
        bgColor = '#f0fdf4';
      } else if (blk.variant === 'warning') {
        borderColor = '#ef4444';
        bgColor = '#fef2f2';
      } else if (blk.variant === 'exam') {
        borderColor = '#eab308';
        bgColor = '#fefce8';
      }
      return `<div style="margin:12px 0; padding:10px 14px; border-left:4px solid ${borderColor}; background:${bgColor}; border-radius: 4px;"><strong style="color:${borderColor}; text-transform:uppercase; font-size:11px; display:block; margin-bottom:4px;">${escapeHtml(blk.title)}</strong><div style="font-size:12px; color:#333; line-height:1.5;">${escapeHtml(blk.markdown)}</div></div>`;
    }
    case 'mermaid':
      return `<div class="mermaid" style="margin:12px 0; text-align:center;">${escapeHtml(blk.code)}</div>`;
    case 'table':
      return `<table style="width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 11px; text-align: left;"><thead><tr style="background: #f1f5f9;">${blk.headers.map((h) => `<th style="border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${blk.rows.map((row) => `<tr>${row.map((cell) => `<td style="border: 1px solid #cbd5e1; padding: 8px;">${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    default:
      return '';
  }
}

function renderPrintSection(sec: DocumentSection, isSub = false): string {
  const headingTag = sec.level === 1 ? 'h2' : sec.level === 3 || isSub ? 'h3' : 'h2';
  const headingStyle =
    headingTag === 'h3'
      ? 'color:#0369a1; font-size:13px; margin-bottom:6px;'
      : 'color:#0284c7; font-size:16px;';

  let bodyHtml: string;
  if (sec.blocks && sec.blocks.length > 0) {
    bodyHtml = sec.blocks.map(renderPrintBlock).join('');
  } else {
    const bullets = sec.bullet_points?.length
      ? `<ul style="margin: 8px 0; padding-left: 20px;">${sec.bullet_points.map((b) => `<li>${sanitizeInlineHtml(b)}</li>`).join('')}</ul>`
      : '';
    const codeHtml = sec.code
      ? `<pre style="background:#0f172a; color:#4ade80; padding:12px; border-radius:6px; font-size:11px;"><code>${escapeHtml(sec.code.snippet)}</code></pre>`
      : '';
    const terminalHtml = sec.terminal
      ? `<div style="background:#020617; color:#4ade80; padding:12px; border-radius:6px; font-family:monospace; font-size:11px; margin: 12px 0;">` +
        `<div style="color:#22c55e; margin-bottom:4px;">$ ${escapeHtml(sec.terminal.command)}</div>` +
        `<pre style="color:#e2e8f0; margin:0; white-space:pre-wrap;">${escapeHtml(sec.terminal.output)}</pre>` +
        `</div>`
      : '';
    let calloutHtml = '';
    if (sec.callout) {
      let borderColor = '#38bdf8';
      let bgColor = '#f0f9ff';
      if (sec.callout.type === 'tip') {
        borderColor = '#22c55e';
        bgColor = '#f0fdf4';
      } else if (sec.callout.type === 'warning') {
        borderColor = '#ef4444';
        bgColor = '#fef2f2';
      } else if (sec.callout.type === 'exam') {
        borderColor = '#eab308';
        bgColor = '#fefce8';
      }

      calloutHtml = `<div style="margin:16px 0; padding:12px 16px; border-left:4px solid ${borderColor}; background:${bgColor}; border-radius: 4px;">` +
        `<strong style="color:${borderColor}; text-transform:uppercase; font-size:11px; letter-spacing:0.5px; display:block; margin-bottom:4px;">${escapeHtml(typeof sec.callout.title === 'string' ? sec.callout.title : JSON.stringify(sec.callout.title))}</strong>` +
        `<div style="font-size:12px; color:#333; line-height:1.5;">${escapeHtml(typeof sec.callout.content === 'string' ? sec.callout.content : JSON.stringify(sec.callout.content))}</div>` +
      `</div>`;
    }
    const mermaidHtml = sec.mermaid_diagram
      ? `<div class="mermaid" style="margin:12px 0; text-align:center;">${escapeHtml(typeof sec.mermaid_diagram === 'string' ? sec.mermaid_diagram : JSON.stringify(sec.mermaid_diagram))}</div>`
      : '';
    let tableHtml = '';
    if (sec.table && sec.table.headers && sec.table.rows) {
      tableHtml = `<table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 11px; text-align: left;">` +
        `<thead><tr style="background: #f1f5f9;">` +
        (Array.isArray(sec.table.headers) ? sec.table.headers : []).map(h => `<th style="border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${escapeHtml(typeof h === 'object' ? JSON.stringify(h) : String(h))}</th>`).join('') +
        `</tr></thead><tbody>` +
        (Array.isArray(sec.table.rows) ? sec.table.rows : []).map(row => `<tr>` + (Array.isArray(row) ? row : [String(row)]).map(cell => `<td style="border: 1px solid #cbd5e1; padding: 8px;">${escapeHtml(typeof cell === 'object' ? JSON.stringify(cell) : String(cell))}</td>`).join('') + `</tr>`).join('') +
        `</tbody></table>`;
    }
    bodyHtml = `<p>${escapeHtml(sec.content)}</p>${bullets}${calloutHtml}${codeHtml}${terminalHtml}${tableHtml}${mermaidHtml}`;
  }

  const subsectionsHtml = sec.subsections?.length
    ? sec.subsections.map((sub) => renderPrintSection(sub, true)).join('')
    : '';

  return `<div style="${isSub ? 'margin: 12px 0 12px 16px;' : 'margin-bottom:24px; page-break-inside:avoid;'}"><${headingTag} style="${headingStyle}">${escapeHtml(sec.title)}</${headingTag}>${bodyHtml}${subsectionsHtml}</div>`;
}

export function buildDocumentPrintHtml(doc: StudyDocument): string {
  const objectivesHtml = doc.learning_objectives?.length
    ? `<div style="margin: 16px 0; padding: 12px 16px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px;">` +
      `<strong style="color: #166534; font-size: 12px; display: block; margin-bottom: 6px;">CÍLE KAPITOLY:</strong>` +
      `<ul style="margin: 0; padding-left: 20px; font-size: 11px; color: #15803d;">` +
      doc.learning_objectives.map((o) => `<li>${escapeHtml(o)}</li>`).join('') +
      `</ul></div>`
    : '';

  const sectionsHtml = doc.sections.map((sec) => renderPrintSection(sec, false)).join('\n');

  const summaryHtml = doc.summary
    ? `<div style="margin: 24px 0; padding: 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; page-break-inside: avoid;">` +
      `<h3 style="color: #334155; font-size: 14px; margin-top:0;">SHRNUTÍ TÉMATU</h3>` +
      `<p style="font-size:12px; line-height:1.5;">${escapeHtml(doc.summary)}</p>` +
      `</div>`
    : '';

  const questionsHtml = doc.review_questions?.length
    ? `<div style="margin: 24px 0; padding: 16px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; page-break-inside: avoid;">` +
      `<h3 style="color: #92400e; font-size: 14px; margin-top:0;">KONTROLNÍ OTÁZKY</h3>` +
      `<ol style="padding-left: 20px; font-size: 12px; color: #78350f;">` +
      doc.review_questions.map((q) => `<li style="margin-bottom:4px;">${escapeHtml(typeof q === 'string' ? q : (q as { question?: string }).question || JSON.stringify(q))}</li>`).join('') +
      `</ol></div>`
    : '';

  const sourcesHtml = doc.sources?.length
    ? `<div style="margin: 24px 0; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #64748b; page-break-inside: avoid;">` +
      `<strong>ZDROJE A LITERATURA:</strong>` +
      `<ul style="margin: 4px 0; padding-left: 16px;">` +
      doc.sources.map((s) => `<li>${escapeHtml(s.title)}${s.locator ? ` (${escapeHtml(s.locator)})` : ''}${s.url ? ` — ${escapeHtml(s.url)}` : ''}</li>`).join('') +
      `</ul></div>`
    : '';

  const legendHtml = `
    <div style="margin: 20px 0; padding: 12px; border: 1px solid #e2e8f0; border-radius: 6px; background: #f8fafc; font-size: 11px; page-break-inside: avoid;">
      <strong style="display:block; margin-bottom: 8px; color: #475569;">LEGENDA K FORMÁTOVÁNÍ:</strong>
      <div style="display: flex; gap: 16px; flex-wrap: wrap;">
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#22c55e; border-radius:2px;"></span> Tip z praxe</span>
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#38bdf8; border-radius:2px;"></span> Doplňující informace</span>
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#ef4444; border-radius:2px;"></span> Pozor na chybu</span>
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#eab308; border-radius:2px;"></span> Maturitní otázka</span>
      </div>
    </div>
  `;

  return (
    `<!DOCTYPE html><html lang="cs"><head><title>${escapeHtml(doc.title)}</title>` +
    `<script src="${MERMAID_CDN}"></script>` +
    `<style>body{font-family:Arial,sans-serif;font-size:12px;padding:20px;color:#1e293b;} table, th, td { border: 1px solid #cbd5e1; }</style></head>` +
    `<body><h1>${escapeHtml(doc.title)}</h1>${doc.subtitle ? `<p style="font-size:14px;color:#64748b;">${escapeHtml(doc.subtitle)}</p>` : ''}${objectivesHtml}${legendHtml}${sectionsHtml}${summaryHtml}${questionsHtml}${sourcesHtml}` +
    `<script>mermaid.initialize({startOnLoad:false,securityLevel:'strict'});mermaid.run({querySelector:'.mermaid'}).then(()=>setTimeout(()=>window.print(),500));</script>` +
    `</body></html>`
  );
}

/** Otevře nové okno s HTML a nechá ho vytisknout. Vrací false, když prohlížeč okno zablokoval. */
export function openPrintWindow(html: string): boolean {
  const printWin = window.open('', '_blank');
  if (!printWin) return false;
  printWin.document.write(html);
  printWin.document.close();
  return true;
}
