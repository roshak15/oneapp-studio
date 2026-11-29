import React from 'react';
import type { ContentBlock } from '../../core/types/content';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Plus,
  Table2,
  Terminal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';

export interface TableBlockData {
  caption?: string;
  headers: string[];
  rows: string[][];
}

interface TableBlockEditorProps {
  value: TableBlockData;
  onChange: (next: TableBlockData) => void;
  maxRowsPerSlideWarning?: number;
}

export const TableBlockEditor: React.FC<TableBlockEditorProps> = ({
  value,
  onChange,
  maxRowsPerSlideWarning = 6,
}) => {
  const headers = value.headers.length > 0 ? value.headers : ['Sloupec 1', 'Sloupec 2'];
  const rows = value.rows ?? [];

  const updateHeader = (colIdx: number, text: string) => {
    const nextHeaders = [...headers];
    nextHeaders[colIdx] = text;
    onChange({ ...value, headers: nextHeaders, rows });
  };

  const addColumn = () => {
    const nextHeaders = [...headers, `Sloupec ${headers.length + 1}`];
    const nextRows = rows.map((row) => [...row, '']);
    onChange({ ...value, headers: nextHeaders, rows: nextRows });
  };

  const removeColumn = (colIdx: number) => {
    if (headers.length <= 1) return;
    const nextHeaders = headers.filter((_, idx) => idx !== colIdx);
    const nextRows = rows.map((row) => row.filter((_, idx) => idx !== colIdx));
    onChange({ ...value, headers: nextHeaders, rows: nextRows });
  };

  const updateCell = (rowIdx: number, colIdx: number, text: string) => {
    const nextRows = rows.map((row, r) => {
      if (r !== rowIdx) return row;
      const padded = Array.from({ length: headers.length }, (_, c) => row[c] ?? '');
      padded[colIdx] = text;
      return padded;
    });
    onChange({ ...value, headers, rows: nextRows });
  };

  const addRow = () => {
    const newRow = Array.from({ length: headers.length }, () => '');
    onChange({ ...value, headers, rows: [...rows, newRow] });
  };

  const removeRow = (rowIdx: number) => {
    onChange({ ...value, headers, rows: rows.filter((_, idx) => idx !== rowIdx) });
  };

  const moveRow = (rowIdx: number, dir: -1 | 1) => {
    const target = rowIdx + dir;
    if (target < 0 || target >= rows.length) return;
    const nextRows = [...rows];
    [nextRows[rowIdx], nextRows[target]] = [nextRows[target], nextRows[rowIdx]];
    onChange({ ...value, headers, rows: nextRows });
  };

  return (
    <div className="space-y-3 bg-[var(--bg-inset)] border border-[var(--border-default)] rounded-xl p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <Table2 className="w-4 h-4 text-[var(--primary)]" />
          <span className="tabular-nums">Vizuální editor tabulky ({headers.length} × {rows.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={addColumn}
            className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Sloupec
          </button>
          <button
            type="button"
            onClick={addRow}
            className="text-xs px-2.5 py-1 rounded-md bg-[var(--primary-highlight)] hover:opacity-90 text-[var(--primary)] border border-[var(--primary)]/30 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Řádek
          </button>
        </div>
      </div>

      {rows.length > maxRowsPerSlideWarning && (
        <div className="flex items-center gap-2 text-xs text-[var(--warning)] bg-[var(--warning-highlight)] border border-[var(--warning)]/35 rounded-lg px-3 py-1.5 tabular-nums">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Tabulka má {rows.length} řádků (doporučeno max {maxRowsPerSlideWarning} na 1 snímek kvůli čitelnosti a exportu).
          </span>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
          Popisek tabulky (volitelný)
        </label>
        <input
          type="text"
          value={value.caption ?? ''}
          onChange={(e) => onChange({ ...value, headers, rows, caption: e.target.value })}
          placeholder="Např. Přehled hlavních parametrů"
          className="input-field w-full text-xs py-1.5 px-2.5"
        />
      </div>

      <div className="overflow-x-auto border border-[var(--border-default)] rounded-lg bg-[var(--bg-surface)]">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--bg-surface-2)] border-b border-[var(--border-default)]">
              <th className="w-16 px-2 py-1.5 text-left text-xs font-semibold text-[var(--text-muted)]">
                Pořadí
              </th>
              {headers.map((h, colIdx) => (
                <th key={colIdx} className="p-1.5 min-w-[120px]">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={h}
                      aria-label={`Hlavička sloupce ${colIdx + 1}`}
                      onChange={(e) => updateHeader(colIdx, e.target.value)}
                      className="input-field w-full text-xs py-1 px-2 font-semibold"
                    />
                    {headers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(colIdx)}
                        title="Smazat sloupec"
                        aria-label={`Smazat sloupec ${colIdx + 1}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length + 2} className="px-3 py-4 text-center text-[var(--text-muted)]">
                  Zatím žádné řádky — klikněte na „+ Řádek“.
                </td>
              </tr>
            ) : (
              rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="border-b border-[var(--border-subtle)] last:border-b-0">
                  <td className="px-1.5 py-1">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveRow(rowIdx, -1)}
                        disabled={rowIdx === 0}
                        aria-label={`Posunout řádek ${rowIdx + 1} nahoru`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(rowIdx, 1)}
                        disabled={rowIdx === rows.length - 1}
                        aria-label={`Posunout řádek ${rowIdx + 1} dolů`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  {headers.map((_, colIdx) => (
                    <td key={colIdx} className="p-1">
                      <input
                        type="text"
                        value={row[colIdx] ?? ''}
                        aria-label={`Buňka ${rowIdx + 1}-${colIdx + 1}`}
                        onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                        className="input-field w-full text-xs py-1 px-2"
                      />
                    </td>
                  ))}
                  <td className="p-1 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(rowIdx)}
                      title="Smazat řádek"
                      aria-label={`Smazat řádek ${rowIdx + 1}`}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export interface TerminalBlockData {
  prompt?: string;
  command: string;
  output: string;
}

interface TerminalBlockEditorProps {
  value: TerminalBlockData;
  onChange: (next: TerminalBlockData) => void;
}

export const TerminalBlockEditor: React.FC<TerminalBlockEditorProps> = ({ value, onChange }) => {
  return (
    <div className="space-y-3 bg-[var(--bg-inset)] border border-[var(--border-default)] rounded-xl p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--success)]">
        <Terminal className="w-4 h-4" />
        <span>Editor terminálu</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Prompt
          </label>
          <input
            type="text"
            value={value.prompt ?? ''}
            onChange={(e) => onChange({ ...value, prompt: e.target.value })}
            placeholder="student@linux:~$"
            className="input-field w-full text-xs font-mono py-1.5 px-2.5"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Příkaz
          </label>
          <input
            type="text"
            value={value.command}
            onChange={(e) => onChange({ ...value, command: e.target.value })}
            placeholder="ls -la /var/log"
            className="input-field w-full text-xs font-mono py-1.5 px-2.5 font-semibold"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
          Výstup terminálu
        </label>
        <textarea
          value={value.output}
          onChange={(e) => onChange({ ...value, output: e.target.value })}
          rows={4}
          placeholder="total 48&#10;drwxr-xr-x 12 root root 4096 ..."
          className="input-field w-full text-xs font-mono leading-relaxed p-2.5"
        />
      </div>
    </div>
  );
};

export type EditableBlockKind =
  | 'markdown_prose'
  | 'bullets'
  | 'code'
  | 'terminal'
  | 'table'
  | 'callout'
  | 'mermaid'
  | 'image'
  | 'embed';

const BLOCK_KIND_LABELS: Record<ContentBlock['kind'], string> = {
  markdown_prose: 'Odstavec / Markdown',
  bullets: 'Odrážkový seznam',
  code: 'Kód',
  terminal: 'Terminál',
  table: 'Tabulka',
  callout: 'Poznámka / Callout',
  mermaid: 'Diagram (Mermaid)',
  image: 'Obrázek',
  embed: 'Embed / Video',
  chart: 'Graf',
};

function createDefaultContentBlock(kind: EditableBlockKind): ContentBlock {
  const id = `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  switch (kind) {
    case 'markdown_prose':
      return { id, kind: 'markdown_prose', markdown: '' };
    case 'bullets':
      return { id, kind: 'bullets', items: ['Nový bod'], ordered: false };
    case 'code':
      return { id, kind: 'code', language: 'bash', snippet: '#!/bin/bash\necho "Hello"' };
    case 'terminal':
      return { id, kind: 'terminal', prompt: 'student@linux:~$', command: '', output: '' };
    case 'table':
      return {
        id,
        kind: 'table',
        caption: '',
        headers: ['Parametr', 'Význam'],
        rows: [['', '']],
      };
    case 'callout':
      return { id, kind: 'callout', variant: 'info', title: 'Poznámka', markdown: '' };
    case 'mermaid':
      return { id, kind: 'mermaid', code: 'flowchart LR\n  A[Start] --> B[Cíl]' };
    case 'image':
      return { id, kind: 'image', url: '', alt: 'Ilustrace', caption: '' };
    case 'embed':
      return { id, kind: 'embed', url: '', title: 'Vložený obsah', heightPx: 360 };
  }
}

interface ContentBlockEditorListProps {
  blocks: ContentBlock[];
  onChange: (nextBlocks: ContentBlock[]) => void;
  title?: string;
  moveTargetLabel?: string;
  onMoveBlockToOtherColumn?: (index: number) => void;
}

export const ContentBlockEditorList: React.FC<ContentBlockEditorListProps> = ({
  blocks,
  onChange,
  title,
  moveTargetLabel,
  onMoveBlockToOtherColumn,
}) => {
  const [newKind, setNewKind] = React.useState<EditableBlockKind>('markdown_prose');

  const updateBlockAt = (index: number, next: ContentBlock) => {
    const copy = [...blocks];
    copy[index] = next;
    onChange(copy);
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onChange(copy);
  };

  const removeBlock = (index: number) => {
    onChange(blocks.filter((_, idx) => idx !== index));
  };

  const addBlock = (kind: EditableBlockKind = newKind) => {
    onChange([...blocks, createDefaultContentBlock(kind)]);
  };

  return (
    <div className="space-y-3">
      {title && (
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">{title}</h4>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">{blocks.length} bloků</span>
        </div>
      )}

      {blocks.length === 0 ? (
        <div className="text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-default)] rounded-xl p-4 text-center">
          Zatím žádné obsahové bloky. Přidejte blok níže.
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.map((block, index) => (
            <div
              key={block.id || index}
              className="bg-[var(--bg-surface-2)] border border-[var(--border-default)] rounded-xl p-3 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono tabular-nums px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    #{index + 1}
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {BLOCK_KIND_LABELS[block.kind]}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {onMoveBlockToOtherColumn && moveTargetLabel && (
                    <button
                      type="button"
                      onClick={() => onMoveBlockToOtherColumn(index)}
                      className="btn-secondary text-xs px-2 py-1 flex items-center gap-1 cursor-pointer"
                      title={moveTargetLabel}
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>{moveTargetLabel}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => moveBlock(index, -1)}
                    disabled={index === 0}
                    aria-label={`Posunout blok ${index + 1} nahoru`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBlock(index, 1)}
                    disabled={index === blocks.length - 1}
                    aria-label={`Posunout blok ${index + 1} dolů`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(index)}
                    aria-label={`Odstranit blok ${index + 1}`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {block.kind === 'markdown_prose' && (
                <textarea
                  value={block.markdown}
                  onChange={(e) => updateBlockAt(index, { ...block, markdown: e.target.value })}
                  rows={4}
                  placeholder="Text odstavce (podporuje **tučné**, `kód`, [1] citace)..."
                  className="input-field w-full p-2.5 text-sm leading-relaxed"
                />
              )}

              {block.kind === 'bullets' && (
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(block.ordered)}
                      onChange={(e) => updateBlockAt(index, { ...block, ordered: e.target.checked })}
                      className="rounded accent-[var(--primary)]"
                    />
                    Číslovaný seznam
                  </label>
                  <div className="space-y-1.5">
                    {block.items.map((item, itemIdx) => (
                      <div key={itemIdx} className="flex items-center gap-2">
                        <span className="text-xs text-[var(--text-muted)] w-5 text-right font-mono tabular-nums">
                          {block.ordered ? `${itemIdx + 1}.` : '•'}
                        </span>
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const nextItems = [...block.items];
                            nextItems[itemIdx] = e.target.value;
                            updateBlockAt(index, { ...block, items: nextItems });
                          }}
                          className="input-field text-sm flex-1 py-1.5 px-2.5"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateBlockAt(index, {
                              ...block,
                              items: block.items.filter((_, idx) => idx !== itemIdx),
                            })
                          }
                          aria-label="Smazat odrážku"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateBlockAt(index, { ...block, items: [...block.items, ''] })
                      }
                      className="text-xs font-semibold text-[var(--primary)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Přidat položku
                    </button>
                  </div>
                </div>
              )}

              {block.kind === 'code' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                        Jazyk
                      </label>
                      <input
                        type="text"
                        value={block.language}
                        onChange={(e) =>
                          updateBlockAt(index, { ...block, language: e.target.value })
                        }
                        className="input-field w-full text-xs font-mono py-1.5 px-2.5"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                        Soubor (volitelně)
                      </label>
                      <input
                        type="text"
                        value={block.filename ?? ''}
                        onChange={(e) =>
                          updateBlockAt(index, { ...block, filename: e.target.value })
                        }
                        placeholder="např. report.sh"
                        className="input-field w-full text-xs font-mono py-1.5 px-2.5"
                      />
                    </div>
                  </div>
                  <textarea
                    value={block.snippet}
                    onChange={(e) => updateBlockAt(index, { ...block, snippet: e.target.value })}
                    rows={5}
                    className="input-field w-full p-2.5 text-xs font-mono leading-relaxed"
                  />
                </div>
              )}

              {block.kind === 'terminal' && (
                <TerminalBlockEditor
                  value={{
                    prompt: block.prompt,
                    command: block.command,
                    output: block.output,
                  }}
                  onChange={(next) =>
                    updateBlockAt(index, {
                      ...block,
                      prompt: next.prompt,
                      command: next.command,
                      output: next.output,
                    })
                  }
                />
              )}

              {block.kind === 'table' && (
                <TableBlockEditor
                  value={{
                    caption: block.caption,
                    headers: block.headers,
                    rows: block.rows,
                  }}
                  onChange={(next) =>
                    updateBlockAt(index, {
                      ...block,
                      caption: next.caption,
                      headers: next.headers,
                      rows: next.rows,
                    })
                  }
                />
              )}

              {block.kind === 'callout' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={block.variant}
                      onChange={(e) =>
                        updateBlockAt(index, {
                          ...block,
                          variant: e.target.value as 'info' | 'warning' | 'tip' | 'exam' | 'success',
                        })
                      }
                      className="input-field text-xs py-1.5 px-2"
                    >
                      <option value="info">Info</option>
                      <option value="tip">Tip</option>
                      <option value="warning">Varování</option>
                      <option value="exam">Ke zkoušce</option>
                      <option value="success">Shrnutí / OK</option>
                    </select>
                    <input
                      type="text"
                      value={block.title}
                      onChange={(e) => updateBlockAt(index, { ...block, title: e.target.value })}
                      placeholder="Nadpis boxu"
                      className="input-field w-full text-xs py-1.5 px-2.5 sm:col-span-2"
                    />
                  </div>
                  <textarea
                    value={block.markdown}
                    onChange={(e) => updateBlockAt(index, { ...block, markdown: e.target.value })}
                    rows={3}
                    placeholder="Obsah poznámky..."
                    className="input-field w-full p-2.5 text-sm"
                  />
                </div>
              )}

              {block.kind === 'mermaid' && (
                <div className="space-y-2">
                  <textarea
                    value={block.code}
                    onChange={(e) => updateBlockAt(index, { ...block, code: e.target.value })}
                    rows={4}
                    className="input-field w-full p-2.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={block.caption ?? ''}
                    onChange={(e) => updateBlockAt(index, { ...block, caption: e.target.value })}
                    placeholder="Popisek diagramu (volitelný)"
                    className="input-field w-full text-xs py-1.5 px-2.5"
                  />
                </div>
              )}

              {block.kind === 'image' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={block.url}
                    onChange={(e) => updateBlockAt(index, { ...block, url: e.target.value })}
                    placeholder="URL nebo data URI obrázku"
                    className="input-field w-full text-xs py-1.5 px-2.5"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={block.alt}
                      onChange={(e) => updateBlockAt(index, { ...block, alt: e.target.value })}
                      placeholder="Alternativní popis (alt)"
                      className="input-field w-full text-xs py-1.5 px-2.5"
                    />
                    <input
                      type="text"
                      value={block.caption ?? ''}
                      onChange={(e) => updateBlockAt(index, { ...block, caption: e.target.value })}
                      placeholder="Popisek pod obrázkem"
                      className="input-field w-full text-xs py-1.5 px-2.5"
                    />
                  </div>
                </div>
              )}

              {block.kind === 'embed' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={block.url}
                    onChange={(e) => updateBlockAt(index, { ...block, url: e.target.value })}
                    placeholder="URL vloženého obsahu (YouTube, iframe...)"
                    className="input-field w-full text-xs py-1.5 px-2.5"
                  />
                  <input
                    type="text"
                    value={block.title ?? ''}
                    onChange={(e) => updateBlockAt(index, { ...block, title: e.target.value })}
                    placeholder="Titulek embedu"
                    className="input-field w-full text-xs py-1.5 px-2.5"
                  />
                </div>
              )}

              {block.kind === 'chart' && (
                <div className="text-xs text-[var(--text-secondary)]">
                  Graf: <strong className="text-[var(--text-primary)]">{block.chart.title}</strong> ({block.chart.type})
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <select
          value={newKind}
          onChange={(e) => setNewKind(e.target.value as EditableBlockKind)}
          aria-label="Typ nového bloku"
          className="input-field text-xs py-1.5 px-2 w-auto flex-1 min-w-[160px]"
        >
          <option value="markdown_prose">Odstavec / Markdown</option>
          <option value="bullets">Odrážkový seznam</option>
          <option value="code">Kód</option>
          <option value="terminal">Terminál</option>
          <option value="table">Tabulka</option>
          <option value="callout">Poznámka / Callout</option>
          <option value="mermaid">Diagram (Mermaid)</option>
          <option value="image">Obrázek</option>
          <option value="embed">Embed / Video</option>
        </select>
        <button
          type="button"
          onClick={() => addBlock()}
          className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Přidat blok
        </button>
      </div>
    </div>
  );
};
