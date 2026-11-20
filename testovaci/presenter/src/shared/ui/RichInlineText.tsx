import React from 'react';

interface RichInlineTextProps {
  text: string;
  className?: string;
}

/**
 * Safe inline parser for study document text and Markdown prose.
 * Supports:
 * - `` `inline code` `` -> <code>
 * - `**bold**` -> <strong>
 * - `*italic*` -> <em>
 * - `<b>...</b>` / `<strong>...</strong>` -> <strong>
 * - `[N]` numeric citations -> <a href="#doc-source-N">[N]</a>
 * Never uses dangerouslySetInnerHTML.
 */
function parseRichInlineTokens(text: string): React.ReactNode[] {
  if (!text) return [];
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|<(?:b|strong)>[\s\S]*?<\/(?:b|strong)>|\[(\d+)\])/gi;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `rich-${keyIdx++}`;

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-800/80 border border-slate-700/80 font-mono text-[0.88em] text-amber-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      nodes.push(
        <strong key={key} className="font-semibold text-inherit">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      nodes.push(
        <em key={key} className="italic text-inherit opacity-90">
          {token.slice(1, -1)}
        </em>
      );
    } else if (/^<(?:b|strong)>/i.test(token)) {
      const inner = token.replace(/^<(?:b|strong)>/i, '').replace(/<\/(?:b|strong)>$/i, '');
      nodes.push(
        <strong key={key} className="font-semibold text-inherit">
          {inner}
        </strong>
      );
    } else if (match[2]) {
      const num = match[2];
      nodes.push(
        <a
          key={key}
          href={`#doc-source-${num}`}
          className="inline-flex items-center px-1 mx-0.5 rounded bg-brand-accent/15 text-brand-accent hover:bg-brand-accent/25 font-mono text-[0.8em] align-baseline no-underline transition-colors"
          title={`Zdroj [${num}]`}
        >
          [{num}]
        </a>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export const RichInlineText: React.FC<RichInlineTextProps> = ({ text, className }) => {
  return <span className={className}>{parseRichInlineTokens(text)}</span>;
};
