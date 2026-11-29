import { useEffect, useRef, type ComponentType } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ContentBlock } from '../../core/types/content';
import type { Slide, SlideContent } from '../../core/types/presentation';
import { renderMermaidSvg, type MermaidTheme } from '../../shared/ui/mermaid';
import { sanitizeInlineHtml, safeWebUrl } from '../../core/utils/sanitizer';

interface SlideBlockProps {
  slide: Slide;
  showBulletMarkers?: boolean;
  mermaidTheme?: MermaidTheme;
}

function MermaidDiagram({ diagram, theme = 'dark' }: { diagram?: string; theme?: MermaidTheme }) {
  const mermaidRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!diagram) return;
    let cancelled = false;

    // Dokončení staršího renderu nesmí přepsat právě zvolený diagram.
    renderMermaidSvg(diagram, { theme })
      .then((svg) => {
        if (!cancelled && mermaidRef.current) mermaidRef.current.innerHTML = svg;
      })
      .catch((error: unknown) => {
        if (!cancelled && mermaidRef.current) {
          // Chyba parseru může obsahovat původní vstup: vkládáme ji jako text.
          mermaidRef.current.textContent = `Chyba vykreslení Mermaid: ${
            error instanceof Error ? error.message : String(error)
          }`;
          mermaidRef.current.setAttribute('role', 'alert');
        }
      });

    return () => { cancelled = true; };
  }, [diagram, theme]);

  return (
    <div className="op2-mermaid-frame w-full flex-1 min-h-0 flex items-center justify-center p-4 rounded-2xl panel">
      <div ref={mermaidRef} className="w-full h-full flex items-center justify-center text-center">
        <span className="text-xs flex items-center gap-2 text-[var(--text-muted)]">
          <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
          Vykresluji síťový diagram Mermaid...
        </span>
      </div>
    </div>
  );
}

/**
 * Pořadí a podmínky odpovídají původnímu náhledu: odrážky jsou nezávislé
 * na typu, další blok se zobrazí jen pro příslušný typ. Ostatní data
 * zůstávají v obsahu snímku, aby je změna typu nesmazala.
 */
const blockRenderers: Record<Exclude<keyof SlideContent, 'blocks_style'>, ComponentType<SlideBlockProps>> = {
  bullet_points: ({ slide, showBulletMarkers }) => {
    const points = slide.content.bullet_points;
    if (!points?.length) return null;
    const isHidden = showBulletMarkers === false;
    return (
      <ul
        className={`space-y-2 text-sm leading-relaxed ${isHidden ? 'list-none pl-0' : 'list-disc list-inside'}`}
        data-bullet-markers={isHidden ? 'hidden' : undefined}
      >
        {points.map((point, idx) => (
          <li key={idx} dangerouslySetInnerHTML={{ __html: sanitizeInlineHtml(point) }} />
        ))}
      </ul>
    );
  },
  code: ({ slide }) => {
    const code = slide.content.code;
    if (slide.type !== 'code_walkthrough' || !code) return null;
    return (
      <div className="w-full rounded-xl panel p-4 shadow-xl text-left overflow-x-auto">
        {code.highlight_lines && (
          <div className="text-[11px] font-mono mb-1.5 flex items-center gap-1.5 text-[var(--accent-cyan)]">
            <span className="w-2 h-2 rounded-full animate-ping [background:var(--accent-cyan)]"></span>
            Zvýrazněné řádky kroku: <code className="px-1.5 py-0.5 rounded [background:var(--bg-inset)] border border-[var(--border-default)]">{code.highlight_lines}</code>
          </div>
        )}
        <pre className="m-0 text-xs font-mono">
          <code className={`language-${code.language || 'cpp'}`}>
            {code.snippet}
          </code>
        </pre>
      </div>
    );
  },
  terminal: ({ slide }) => {
    const terminal = slide.content.terminal;
    if (slide.type !== 'terminal_output' || !terminal) return null;
    return (
      <div className="w-full rounded-xl panel shadow-2xl overflow-hidden text-left">
        <div className="px-3 py-2 flex items-center gap-2 [background:var(--bg-surface-2)] border-b border-[var(--border-subtle)]">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-500"></span>
          <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>
          <span className="text-xs font-mono ml-2 text-[var(--text-muted)]">bash — spse@linux-lab:~</span>
        </div>
        <div className="p-4 font-mono text-xs text-left">
          <div className="text-emerald-400 font-bold mb-2">
            <span className="text-emerald-500">spse@lab</span>:<span className="text-blue-400">~</span>$ {terminal.command}
          </div>
          <pre className="text-[11px] leading-relaxed whitespace-pre-wrap">
            {terminal.output}
          </pre>
        </div>
      </div>
    );
  },
  embed: ({ slide }) => {
    const embed = slide.content.embed;
    if (slide.type !== 'embed') return null;
    const validatedUrl = safeWebUrl(embed?.url);
    return (
      <div className="w-full flex-1 min-h-0 flex flex-col rounded-xl overflow-hidden panel shadow-xl">
        {embed?.title && (
          <div className="flex-none px-4 py-2 text-xs font-bold truncate [background:var(--bg-surface-2)] text-[var(--accent-cyan)] border-b border-[var(--border-subtle)]">
            {embed.title}
          </div>
        )}
        {validatedUrl ? (
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <iframe
              src={validatedUrl}
              title={embed?.title || 'Vložený obsah'}
              className="absolute inset-0 w-full h-full border-none"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-xs text-[var(--text-faint)]">
            {embed?.url ? 'Zadaná URL není platná nebo bezpečná (povoleny pouze protokoly http:// a https://).' : 'Zadejte URL simulace v editoru snímku pro zobrazení obsahu.'}
          </div>
        )}
      </div>
    );
  },
  table: ({ slide }) => {
    const table = slide.content.table;
    if (slide.type !== 'table' || !table?.headers?.length) return null;
    return (
      <div className="w-full flex-1 min-h-0 flex flex-col items-center pb-2 overflow-y-auto">
        <div className="w-full max-w-4xl my-auto rounded-2xl overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.15)] border border-[var(--border-subtle)]">
          <table className="w-full text-[13px] border-collapse bg-[var(--bg-surface)]">
            <thead>
              <tr style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-text-on)' }}>
                {table.headers.map((header, hi) => (
                  <th
                    key={hi}
                    className="text-left px-5 py-3 font-bold uppercase tracking-wider text-[11px]"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(table.rows || []).map((row, ri) => (
                <tr key={ri} className="hover:bg-[var(--bg-surface-2)] transition-colors" style={{ backgroundColor: ri % 2 === 0 ? 'var(--bg-main)' : 'var(--bg-surface)' }}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-5 py-3 text-[var(--text-primary)]">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  },
  images: ({ slide }) => {
    const images = slide.content.images;
    if (slide.type !== 'image' || !images?.length) return null;
    return (
      <div className="w-full flex-1 flex items-center justify-center p-2">
        <div className={`w-full grid gap-4 ${images.length === 1 ? 'grid-cols-1 max-w-lg mx-auto' : 'grid-cols-2 max-w-2xl mx-auto'}`}>
          {images.map((img, iIdx) => (
            <div key={iIdx} className="flex flex-col items-center justify-center panel rounded-xl p-3 shadow-lg">
              {img.url ? (
                <img
                  src={img.url}
                  alt={img.caption || 'Slide image'}
                  className="max-h-[260px] w-auto max-w-full object-contain rounded-lg border border-[var(--border-default)]"
                />
              ) : (
                <div className="h-32 w-full flex items-center justify-center rounded-lg text-xs font-mono [background:var(--bg-surface-2)] text-[var(--text-faint)]">
                  Zadejte URL obrázku
                </div>
              )}
              {img.caption && (
                <span className="text-[11px] font-medium mt-2 text-center text-[var(--text-muted)]">
                  {img.caption}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  },
  mermaid_diagram: ({ slide, mermaidTheme }) => {
    const diagram = slide.content.mermaid_diagram;
    if (slide.type !== 'network_topology') return null;
    return <MermaidDiagram key={`${mermaidTheme}:${diagram}`} diagram={diagram} theme={mermaidTheme} />;
  },
  blocks: ({ slide }) => {
    const blocks = slide.content.blocks;
    const bullets = slide.content.bullet_points;
    const subtitle = bullets && bullets.length > 0 ? bullets[0] : null;
    const alertMsg = bullets && bullets.length > 1 ? bullets.slice(1).join('\n') : null;

    if (slide.type !== 'blocks' || !blocks?.length) return null;
    
    const style = slide.content.blocks_style || 'grid';
    
    let containerClass = '';
    if (style === 'grid') {
      containerClass = `w-full grid gap-3 px-4 flex-1 ${blocks.length === 1 ? 'grid-cols-1 max-w-md' : blocks.length === 2 ? 'grid-cols-2 max-w-3xl' : blocks.length <= 4 ? 'grid-cols-2 max-w-4xl' : 'grid-cols-3 max-w-5xl'}`;
    } else if (style === 'list') {
      containerClass = `w-full flex flex-col gap-3 px-4 flex-1 max-w-3xl`;
    } else if (style === 'timeline') {
      containerClass = `w-full flex flex-col gap-0 px-4 flex-1 max-w-2xl relative before:content-[''] before:absolute before:left-[39px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[var(--border-default)]`;
    }

    return (
      <div className="w-full flex-1 flex flex-col items-center pb-2 overflow-y-auto min-h-0 relative">
        {subtitle && (
          <p className="text-[var(--text-secondary)] text-[13px] mb-3 text-center w-full px-4 shrink-0">{subtitle}</p>
        )}
        <div className={containerClass}>
          {blocks.map((b, i) => {
            const iconStr = b.icon || String(i + 1);
            const isLongIcon = iconStr.length > 2;

            if (style === 'list') {
              return (
                <div key={i} className="flex flex-row items-center p-3 rounded-xl bg-opacity-40" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                  <div className={`flex items-center justify-center mr-4 text-white font-bold shadow-sm shrink-0 ${isLongIcon ? 'px-2.5 py-1 rounded-md text-[10px] w-fit' : 'w-10 h-10 rounded-full text-base'}`} style={{ background: 'var(--primary)' }}>
                    {iconStr}
                  </div>
                  <div>
                    {b.title && <h4 className="text-[13px] font-bold mb-0.5 text-[var(--text-primary)]">{b.title}</h4>}
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">{b.text}</p>
                  </div>
                </div>
              );
            }

            if (style === 'timeline') {
              return (
                <div key={i} className="flex flex-row py-3 relative">
                  <div className={`flex items-center justify-center text-white font-bold shadow-md shrink-0 relative z-10 ${isLongIcon ? 'px-2 py-1 rounded-md text-[10px] w-fit mt-1 ml-[11px]' : 'w-7 h-7 rounded-full text-xs mt-1 ml-[14px]'}`} style={{ background: 'var(--primary)' }}>
                    {iconStr}
                  </div>
                  <div className="ml-5 flex-1 p-3 rounded-xl bg-opacity-40" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                    {b.title && <h4 className="text-[12px] font-bold mb-1 text-[var(--text-primary)]">{b.title}</h4>}
                    <p className="text-[10px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">{b.text}</p>
                  </div>
                </div>
              );
            }

            // Default grid
            return (
              <div key={i} className="flex flex-col p-3 rounded-xl bg-opacity-40" style={{ backgroundColor: 'var(--bg-surface-2)', minHeight: '100px' }}>
                <div 
                  className={`flex items-center justify-center mb-2 text-white font-bold shadow-sm ${isLongIcon ? 'px-2.5 py-1 rounded-md text-[10px] w-fit' : 'w-8 h-8 rounded-full text-sm'}`} 
                  style={{ background: 'var(--primary)' }}
                >
                  {iconStr}
                </div>
                {b.title && <h4 className="text-[12px] font-bold mb-1 text-[var(--text-primary)]">{b.title}</h4>}
                <p className="text-[10px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">{b.text}</p>
              </div>
            );
          })}
        </div>
        {alertMsg && (
          <div className="w-full max-w-3xl mt-4 p-2.5 rounded-lg flex items-center gap-3 bg-[var(--warning-highlight)] text-[var(--warning)] border border-[var(--warning-highlight)] shrink-0">
            <div className="shrink-0 w-5 h-5 rounded-full bg-[var(--warning)] text-white flex items-center justify-center">
              <span className="text-[10px] font-bold font-mono">⚡</span>
            </div>
            <p className="text-[11px] font-medium leading-tight"><strong>Zapamatuj si:</strong> {alertMsg}</p>
          </div>
        )}
      </div>
    );
  },
};

function renderCanonicalBlock(
  block: ContentBlock,
  idx: number,
  showBulletMarkers: boolean,
  mermaidTheme?: MermaidTheme
) {
  switch (block.kind) {
    case 'markdown_prose':
      return (
        <p
          key={block.id || idx}
          className="text-sm leading-relaxed text-[var(--text-primary)]"
          dangerouslySetInnerHTML={{ __html: sanitizeInlineHtml(block.markdown) }}
        />
      );
    case 'bullets': {
      if (!block.items.length) return null;
      const ListTag = block.ordered ? 'ol' : 'ul';
      const isHidden = !showBulletMarkers && !block.ordered;
      return (
        <ListTag
          key={block.id || idx}
          className={`space-y-1.5 text-sm leading-relaxed ${
            block.ordered
              ? 'list-decimal list-inside'
              : isHidden
                ? 'list-none pl-0'
                : 'list-disc list-inside'
          }`}
          data-bullet-markers={isHidden ? 'hidden' : undefined}
        >
          {block.items.map((point, pIdx) => (
            <li key={pIdx} dangerouslySetInnerHTML={{ __html: sanitizeInlineHtml(point) }} />
          ))}
        </ListTag>
      );
    }
    case 'code':
      return (
        <div
          key={block.id || idx}
          className="w-full rounded-xl panel p-3.5 shadow-lg text-left overflow-x-auto"
        >
          {(block.filename || block.highlightLines?.length) && (
            <div className="text-[11px] font-mono mb-1.5 flex items-center justify-between gap-2 text-[var(--accent-cyan)]">
              <span>{block.filename || block.language}</span>
              {block.highlightLines?.length ? (
                <span>řádky: {block.highlightLines.join(', ')}</span>
              ) : null}
            </div>
          )}
          <pre className="m-0 text-xs font-mono leading-relaxed">
            <code className={`language-${block.language || 'text'}`}>{block.snippet}</code>
          </pre>
        </div>
      );
    case 'terminal':
      return (
        <div
          key={block.id || idx}
          className="w-full rounded-xl panel shadow-lg overflow-hidden text-left"
        >
          <div className="px-3 py-1.5 flex items-center gap-2 [background:var(--bg-surface-2)] border-b border-[var(--border-subtle)]">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>
            <span className="text-[11px] font-mono ml-2 text-[var(--text-muted)]">
              {block.prompt || 'bash — spse@linux-lab:~'}
            </span>
          </div>
          <div className="p-3 font-mono text-xs text-left overflow-x-auto">
            <div className="text-emerald-400 font-bold mb-1">
              {block.prompt ? `${block.prompt} ` : 'spse@lab:~$ '}
              {block.command}
            </div>
            {block.output ? (
              <pre className="text-[11px] leading-relaxed whitespace-pre-wrap m-0">
                {block.output}
              </pre>
            ) : null}
          </div>
        </div>
      );
    case 'table':
      if (!block.headers.length) return null;
      return (
        <div key={block.id || idx} className="w-full overflow-x-auto">
          {block.caption && (
            <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              {block.caption}
            </div>
          )}
          <div className="w-full rounded-xl overflow-hidden shadow-md border border-[var(--border-subtle)]">
            <table className="w-full text-[12px] border-collapse bg-[var(--bg-surface)]">
              <thead>
                <tr style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-text-on)' }}>
                  {block.headers.map((header, hi) => (
                    <th
                      key={hi}
                      className="text-left px-3.5 py-2 font-bold uppercase tracking-wider text-[10px]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {block.rows.map((row, ri) => (
                  <tr
                    key={ri}
                    className="hover:bg-[var(--bg-surface-2)] transition-colors"
                    style={{
                      backgroundColor: ri % 2 === 0 ? 'var(--bg-main)' : 'var(--bg-surface)',
                    }}
                  >
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3.5 py-2 text-[var(--text-primary)]">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    case 'callout':
      return (
        <div
          key={block.id || idx}
          className="w-full rounded-xl border-l-4 border-[#1674bb] bg-[var(--bg-surface-2)] p-3 text-xs"
        >
          <div className="font-bold text-[var(--text-primary)] mb-0.5">{block.title}</div>
          <div className="text-[var(--text-secondary)]">{block.markdown}</div>
        </div>
      );
    case 'mermaid':
      return (
        <MermaidDiagram
          key={block.id || `${mermaidTheme}:${idx}`}
          diagram={block.code}
          theme={mermaidTheme}
        />
      );
    case 'image':
      return (
        <figure key={block.id || idx} className="flex flex-col items-center panel rounded-xl p-3">
          {block.url ? (
            <img
              src={block.url}
              alt={block.alt || block.caption || 'Slide image'}
              className="max-h-[240px] w-auto max-w-full object-contain rounded-lg border border-[var(--border-default)]"
            />
          ) : (
            <div className="h-24 w-full flex items-center justify-center rounded-lg text-xs font-mono [background:var(--bg-surface-2)] text-[var(--text-faint)]">
              Zadejte URL obrázku
            </div>
          )}
          {block.caption && (
            <figcaption className="text-[11px] font-medium mt-1.5 text-[var(--text-muted)]">
              {block.caption}
            </figcaption>
          )}
        </figure>
      );
    case 'embed': {
      const validated = safeWebUrl(block.url);
      return (
        <div key={block.id || idx} className="w-full rounded-xl overflow-hidden panel">
          {block.title && (
            <div className="px-3 py-1.5 text-xs font-bold border-b border-[var(--border-subtle)]">
              {block.title}
            </div>
          )}
          {validated ? (
            <iframe
              src={validated}
              title={block.title || 'Vložený obsah'}
              className="w-full h-56 border-none"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              allowFullScreen
            />
          ) : (
            <div className="p-4 text-xs text-[var(--text-faint)]">
              Neplatná nebo prázdná URL adresa simulace.
            </div>
          )}
        </div>
      );
    }
    default:
      return null;
  }
}

/** Komponentové hranice nepřidávají do plátna žádný obalový DOM element. */
export function SlideContentBlocks({
  slide,
  showBulletMarkers,
  mermaidTheme,
}: { slide?: Slide; showBulletMarkers?: boolean; mermaidTheme?: MermaidTheme }) {
  if (!slide) return null;

  const hasMultiBlocks =
    (Array.isArray(slide.primaryBlocks) && slide.primaryBlocks.length > 0) ||
    (Array.isArray(slide.secondaryBlocks) && slide.secondaryBlocks.length > 0);

  if (hasMultiBlocks) {
    const effectiveMarkers = slide.show_bullet_markers ?? showBulletMarkers ?? true;
    const primary = slide.primaryBlocks || [];
    const secondary = slide.secondaryBlocks || [];
    const useTwoCol =
      slide.layout === 'split_2col' && primary.length > 0 && secondary.length > 0;
    const singleColumnBlocks = useTwoCol ? primary : [...primary, ...secondary];

    if (useTwoCol) {
      return (
        <div
          className="w-full grid grid-cols-1 md:grid-cols-2 gap-4 items-start"
          data-slide-layout={slide.layout || 'split_2col'}
        >
          <div className="space-y-3 min-w-0">
            {primary.map((blk, idx) =>
              renderCanonicalBlock(blk, idx, effectiveMarkers, mermaidTheme)
            )}
          </div>
          <div className="space-y-3 min-w-0">
            {secondary.map((blk, idx) =>
              renderCanonicalBlock(blk, idx, effectiveMarkers, mermaidTheme)
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="w-full space-y-3" data-slide-layout={slide.layout || 'single_column'}>
        {singleColumnBlocks.map((blk, idx) =>
          renderCanonicalBlock(blk, idx, effectiveMarkers, mermaidTheme)
        )}
      </div>
    );
  }

  return (
    <>
      {Object.entries(blockRenderers).map(([kind, Renderer]) => (
        <Renderer
          key={kind}
          slide={slide}
          showBulletMarkers={slide.show_bullet_markers ?? showBulletMarkers ?? true}
          mermaidTheme={mermaidTheme}
        />
      ))}
    </>
  );
}
