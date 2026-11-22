import React, { useEffect, useRef, useState } from 'react';
import { 
  Copy, 
  Check, 
  BookOpen, 
  Search, 
  Layers, 
  Lightbulb, 
  AlertTriangle, 
  GraduationCap, 
  Info, 
  CheckCircle2, 
  Sun,
  Moon,
  ChevronDown,
  ChevronUp,
  ListTree,
} from 'lucide-react';
import { StudyDocument, CalloutBox, DocumentSection } from '../../core/types/document';
import type { ContentBlock } from '../../core/types/content';
import { DocumentChart } from './DocumentChart';
import { renderMermaidSvg, mermaidErrorHtml } from '../../shared/ui/mermaid';
import { documentToMarkdown } from '../publish/exporters/markdownExport';
import { highlightCodeIn } from '../../shared/ui/highlight';
import { fireConfetti } from '../../shared/ui/confetti';
import { safeWebUrl } from '../../core/utils/sanitizer';
import { RichInlineText } from '../../shared/ui/RichInlineText';

interface DocumentViewerProps {
  document: StudyDocument;
  onPrint?: () => void;
  onEditSection?: (sectionId: string) => void;
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  document,
  onPrint: _onPrint
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedMd, setCopiedMd] = useState(false);
  const [paperTheme, setPaperTheme] = useState<'dark' | 'light'>('dark');
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});
  const [tocOpenMobile, setTocOpenMobile] = useState(false);

  const safeString = (val: unknown): string => {
    if (val === undefined || val === null) return '';
    if (typeof val === 'string') return val;
    try { return JSON.stringify(val); } catch { return String(val); }
  };

  // Re-run Highlight.js & Mermaid on render
  useEffect(() => {
    if (containerRef.current) {
      void highlightCodeIn(containerRef.current);

      const mermaidNodes = containerRef.current.querySelectorAll('.doc-mermaid');
      mermaidNodes.forEach((node, idx) => {
        const rawDiagram = node.getAttribute('data-diagram');
        if (rawDiagram) {
          renderMermaidSvg(rawDiagram, { theme: paperTheme === 'light' ? 'default' : 'dark', idPrefix: `doc-mermaid-${idx}` })
            .then((svg) => {
              (node as HTMLElement).innerHTML = svg;
            })
            .catch((err) => {
              (node as HTMLElement).innerHTML = mermaidErrorHtml(err.message, 'Chyba vykreslení diagramu');
            });
        }
      });
    }
  }, [document, paperTheme, searchTerm]);

  const toggleAnswer = (id: string) => {
    setRevealedAnswers(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyMarkdown = () => {
    // Stejný Markdown jako při stažení .md (dřív zjednodušená kopie s odlišným výstupem)
    const md = documentToMarkdown(document);
    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    fireConfetti({ particleCount: 40, spread: 60, origin: { y: 0.8 } });
    setTimeout(() => setCopiedMd(false), 2000);
  };


  const renderCallout = (callout: CalloutBox) => {
    switch (callout.type) {
      case 'exam':
        return (
          <div className="my-4 p-4 rounded-xl flex items-start gap-3 shadow-md" style={{ background: 'var(--warning-highlight)', border: '1px solid var(--warning)', color: 'var(--warning)' }}>
            <GraduationCap className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--warning)' }} />
            <div>
              <span className="font-bold text-xs uppercase tracking-wider block mb-1">
                {callout.title}
              </span>
              <p className="text-xs leading-relaxed">{callout.content}</p>
            </div>
          </div>
        );
      case 'warning':
        return (
          <div className="my-4 p-4 rounded-xl flex items-start gap-3 shadow-md" style={{ background: 'var(--error-highlight)', border: '1px solid var(--error)', color: 'var(--error)' }}>
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--error)' }} />
            <div>
              <span className="font-bold text-xs uppercase tracking-wider block mb-1">
                {callout.title}
              </span>
              <p className="text-xs leading-relaxed">{callout.content}</p>
            </div>
          </div>
        );
      case 'tip':
        return (
          <div className="my-4 p-4 rounded-xl flex items-start gap-3 shadow-md" style={{ background: 'var(--success-highlight)', border: '1px solid var(--success)', color: 'var(--success)' }}>
            <Lightbulb className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--success)' }} />
            <div>
              <span className="font-bold text-xs uppercase tracking-wider block mb-1">
                {callout.title}
              </span>
              <p className="text-xs leading-relaxed">{callout.content}</p>
            </div>
          </div>
        );
      default:
        return (
          <div className="my-4 p-4 rounded-xl panel flex items-start gap-3 shadow-md">
            <Info className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-cyan)' }} />
            <div>
              <span className="font-bold text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--accent-cyan)' }}>
                {callout.title}
              </span>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--accent-cyan)' }}>{callout.content}</p>
            </div>
          </div>
        );
    }
  };

  const blockMatchesTerm = (blk: ContentBlock, term: string): boolean => {
    switch (blk.kind) {
      case 'markdown_prose':
        return blk.markdown.toLowerCase().includes(term);
      case 'bullets':
        return blk.items.some((it) => it.toLowerCase().includes(term));
      case 'callout':
        return (
          blk.title.toLowerCase().includes(term) || blk.markdown.toLowerCase().includes(term)
        );
      case 'code':
        return (
          blk.snippet.toLowerCase().includes(term) ||
          (blk.filename || '').toLowerCase().includes(term) ||
          blk.language.toLowerCase().includes(term)
        );
      case 'terminal':
        return (
          blk.command.toLowerCase().includes(term) ||
          blk.output.toLowerCase().includes(term) ||
          (blk.prompt || '').toLowerCase().includes(term)
        );
      case 'table':
        return (
          (blk.caption || '').toLowerCase().includes(term) ||
          blk.headers.some((h) => h.toLowerCase().includes(term)) ||
          blk.rows.some((r) => r.some((c) => c.toLowerCase().includes(term)))
        );
      case 'mermaid':
        return blk.code.toLowerCase().includes(term) || (blk.caption || '').toLowerCase().includes(term);
      case 'image':
        return blk.alt.toLowerCase().includes(term) || (blk.caption || '').toLowerCase().includes(term);
      case 'embed':
        return (blk.title || '').toLowerCase().includes(term) || blk.url.toLowerCase().includes(term);
      case 'chart':
        return (
          blk.chart.title.toLowerCase().includes(term) ||
          blk.chart.data.some((d) => d.label.toLowerCase().includes(term))
        );
    }
  };

  const sectionMatchesTerm = (sec: DocumentSection | undefined, term: string): boolean => {
    if (!sec) return false;
    if (
      String(sec.title || '').toLowerCase().includes(term) ||
      String(sec.content || '').toLowerCase().includes(term) ||
      (Array.isArray(sec.bullet_points) ? sec.bullet_points : []).some((b) =>
        String(b || '').toLowerCase().includes(term)
      ) ||
      (sec.callout &&
        (`${sec.callout.title} ${sec.callout.content}`).toLowerCase().includes(term)) ||
      (sec.code && sec.code.snippet.toLowerCase().includes(term)) ||
      (sec.terminal &&
        (`${sec.terminal.command} ${sec.terminal.output}`).toLowerCase().includes(term)) ||
      (sec.table &&
        (sec.table.headers.some((h) => String(h).toLowerCase().includes(term)) ||
          sec.table.rows.some((r) => r.some((c) => String(c).toLowerCase().includes(term)))))
    ) {
      return true;
    }
    if (Array.isArray(sec.blocks) && sec.blocks.some((b) => blockMatchesTerm(b, term))) {
      return true;
    }
    if (Array.isArray(sec.subsections) && sec.subsections.some((sub) => sectionMatchesTerm(sub, term))) {
      return true;
    }
    return false;
  };

  const filteredSections = (Array.isArray(document?.sections) ? document.sections : []).filter(sec => {
    if (!searchTerm) return true;
    return sectionMatchesTerm(sec, searchTerm.toLowerCase());
  });

  return (
    <div className="h-full min-h-[75vh] flex flex-col panel overflow-hidden relative">
      {/* Top Toolbar */}
      <div className="panel-header px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-cyan)' }} />
          <span className="text-xs font-bold">
            Výuková Skripta & Výpisky (A4 Dokument)
          </span>
          <span className="badge text-[11px] font-mono">
            {document.sections.length} kapitol
          </span>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTocOpenMobile((v) => !v)}
            className="lg:hidden btn-secondary flex items-center gap-1 px-2.5 py-1 text-xs"
            aria-expanded={tocOpenMobile}
          >
            <ListTree className="w-3.5 h-3.5" />
            Obsah
          </button>
          {/* Quick Search in Notes */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Hledat ve výpiscích..."
              className="input-field pl-7 pr-2.5 py-1 text-xs w-36 sm:w-48"
            />
          </div>

          {/* Theme switcher */}
          <button
            onClick={() => setPaperTheme(paperTheme === 'dark' ? 'light' : 'dark')}
            className="btn-secondary p-1.5"
            title={paperTheme === 'dark' ? 'Přepnout na Světlý list' : 'Přepnout na Tmavý list'}
          >
            {paperTheme === 'dark' ? <Sun className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} /> : <Moon className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />}
          </button>

          {/* Copy Markdown */}
          <button
            onClick={handleCopyMarkdown}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            {copiedMd ? <Check className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} /> : <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />}
            {copiedMd ? 'Zkopírováno' : 'Kopírovat MD'}
          </button>


        </div>
      </div>

      {/* Main Document Content Body with Sticky TOC sidebar */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Side: Table of Contents (TOC) Sidebar */}
        <aside
          className={`${
            tocOpenMobile ? 'block max-h-60 border-b' : 'hidden lg:block'
          } w-full lg:w-64 lg:max-h-none p-4 overflow-y-auto shrink-0`}
          style={{ borderRight: '1px solid var(--border-subtle)', background: 'var(--bg-inset)' }}
        >
          <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--accent-cyan)' }} />
            Obsah dokumentu
          </div>
          <nav className="space-y-1.5">
            <a
              href="#doc-header"
              onClick={() => setTocOpenMobile(false)}
              className="block text-xs py-1 px-2 rounded transition-all truncate" style={{ color: 'var(--text-muted)' }}
            >
              📌 Úvod & Cíle lekce
            </a>
            {(Array.isArray(document.sections) ? document.sections : []).map((sec, idx) => {
              const lvl = sec.level ?? 2;
              const indent = lvl === 3 ? 'pl-5 text-[11px]' : lvl === 2 ? 'pl-3' : 'font-semibold';
              return (
              <a
                key={sec.id || idx}
                href={`#${sec.id || `sec-${idx}`}`}
                onClick={() => setTocOpenMobile(false)}
                className={`block text-xs py-1 px-2 rounded transition-all truncate ${indent}`}
                style={{ color: 'var(--text-secondary)' }}
              >
                {safeString(sec.title)}
              </a>
              );
            })}
            {Array.isArray(document.review_questions) && document.review_questions.length > 0 && (
              <a
                href="#doc-questions"
                className="block text-xs py-1 px-2 rounded transition-all truncate font-semibold" style={{ color: 'var(--warning)' }}
              >
                🎓 Kontrolní otázky ({document.review_questions.length})
              </a>
            )}
          </nav>

          {/* Quick Document Info */}
          <div className="mt-6 pt-4 space-y-2 text-[11px]" style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
            <div>
              <span className="block" style={{ color: 'var(--text-faint)' }}>Autor:</span>
              <span className="font-semibold">{safeString(document.author)}</span>
            </div>
            <div>
              <span className="block" style={{ color: 'var(--text-faint)' }}>Předmět:</span>
              <span className="font-semibold" style={{ color: 'var(--accent-cyan)' }}>{safeString(document.subject)}</span>
            </div>
            <div>
              <span className="block" style={{ color: 'var(--text-faint)' }}>Cílová skupina:</span>
              <span className="">{safeString(document.targetClass) || 'Studenti SPŠE'}</span>
            </div>
          </div>
        </aside>

        {/* Right Side: Formatted Printable A4 Paper Layout */}
        <div 
          ref={containerRef}
          className={`flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center ${
            paperTheme === 'light' ? 'bg-slate-200' : ''
          }`}
        >
          <div 
            id="spse-document-paper"
            className={`w-full max-w-3xl rounded-2xl p-6 sm:p-10 shadow-2xl transition-all ${
              paperTheme === 'light' 
                ? 'bg-white text-slate-900 border border-slate-300' 
                : 'panel'
            }`}
          >
            {/* Document Header */}
            <div id="doc-header" className="pb-6 mb-6" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              {/* Badges */}
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white shadow-sm" style={{ background: 'var(--primary)' }}>
                  {safeString(document.subject)}
                </span>
                <span className="badge text-xs font-medium">
                  {safeString(document.school)}
                </span>
                <span className="text-xs font-mono ml-auto" style={{ color: 'var(--text-faint)' }}>
                  Vydání: {safeString(document.date)}
                </span>
              </div>

              {/* Title & Subtitle */}
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {safeString(document.title)}
              </h1>
              {document.subtitle && (
                <p className="text-sm mt-1 font-medium italic" style={{ color: 'var(--text-muted)' }}>
                  {safeString(document.subtitle)}
                </p>
              )}

              {/* Summary Box */}
              <div className="mt-4 p-4 rounded-xl panel">
                <span className="text-xs font-bold uppercase tracking-wider block mb-1" style={{ color: 'var(--accent-cyan)' }}>
                  💡 Přehled a klíčová myšlenka tématu
                </span>
                <p className="text-xs leading-relaxed">
                  {safeString(document.summary)}
                </p>
              </div>

              {/* Learning Objectives */}
              {Array.isArray(document.learning_objectives) && document.learning_objectives.length > 0 && (
                <div className="mt-4">
                  <span className="text-xs font-bold block mb-2">
                    🎯 Výukové cíle studenta (Co si máš odnést):
                  </span>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {document.learning_objectives.map((obj, i) => (
                      <li key={i} className="flex items-start gap-2 panel p-2 rounded-lg">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--success)' }} />
                        <span>{safeString(obj)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Document Sections */}
            <div className="space-y-8">
              {(() => {
                const renderContentBlock = (block: ContentBlock, keyPrefix: string) => {
                  switch (block.kind) {
                    case 'markdown_prose':
                      return (
                        <p key={keyPrefix} className="text-xs sm:text-sm leading-relaxed">
                          <RichInlineText text={safeString(block.markdown)} />
                        </p>
                      );
                    case 'bullets': {
                      const ListTag = block.ordered ? 'ol' : 'ul';
                      return (
                        <ListTag
                          key={keyPrefix}
                          className={`space-y-1.5 text-xs sm:text-sm ${
                            block.ordered ? 'list-decimal' : 'list-disc'
                          } list-inside panel p-3.5 rounded-xl`}
                        >
                          {block.items.map((item, idx) => (
                            <li key={idx}>
                              <RichInlineText text={safeString(item)} />
                            </li>
                          ))}
                        </ListTag>
                      );
                    }
                    case 'callout':
                      return (
                        <div key={keyPrefix}>
                          {renderCallout({
                            type:
                              block.variant === 'warning' ||
                              block.variant === 'tip' ||
                              block.variant === 'exam'
                                ? block.variant
                                : 'info',
                            title: block.title,
                            content: block.markdown,
                          })}
                        </div>
                      );
                    case 'chart':
                      return (
                        <DocumentChart
                          key={keyPrefix}
                          chart={block.chart}
                          isPrintMode={paperTheme === 'light'}
                        />
                      );
                    case 'table':
                      return (
                        <div
                          key={keyPrefix}
                          className="my-4 overflow-x-auto rounded-xl"
                          style={{ border: '1px solid var(--border-subtle)' }}
                        >
                          {block.caption && (
                            <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-slate-800">
                              <RichInlineText text={block.caption} />
                            </div>
                          )}
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr
                                style={{
                                  background: 'var(--bg-inset)',
                                  color: 'var(--accent-cyan)',
                                  borderBottom: '1px solid var(--border-subtle)',
                                }}
                              >
                                {block.headers.map((h, hIdx) => (
                                  <th key={hIdx} className="p-2.5 font-bold">
                                    <RichInlineText text={safeString(h)} />
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                              {block.rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="p-2.5">
                                      <RichInlineText text={safeString(cell)} />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    case 'code':
                      return (
                        <div
                          key={keyPrefix}
                          className="my-4 rounded-xl panel overflow-hidden shadow-xl text-left"
                        >
                          <div
                            className="px-3.5 py-1.5 flex items-center justify-between text-xs"
                            style={{
                              background: 'var(--bg-surface-2)',
                              borderBottom: '1px solid var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <span
                              className="font-mono text-[11px] font-bold"
                              style={{ color: 'var(--accent-cyan)' }}
                            >
                              {safeString(block.filename || block.language || 'KÓD')}
                            </span>
                            {block.highlightLines && block.highlightLines.length > 0 && (
                              <span
                                className="text-[10px] font-mono"
                                style={{ color: 'var(--text-faint)' }}
                              >
                                Řádky: {block.highlightLines.join(', ')}
                              </span>
                            )}
                          </div>
                          <pre className="p-4 m-0 text-xs font-mono overflow-x-auto leading-relaxed">
                            <code className={`language-${safeString(block.language) || 'bash'}`}>
                              {safeString(block.snippet)}
                            </code>
                          </pre>
                        </div>
                      );
                    case 'terminal':
                      return (
                        <div
                          key={keyPrefix}
                          className="my-4 rounded-xl panel shadow-xl overflow-hidden text-left"
                        >
                          <div
                            className="px-3 py-1.5 flex items-center gap-2"
                            style={{
                              background: 'var(--bg-surface-2)',
                              borderBottom: '1px solid var(--border-subtle)',
                            }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500"></span>
                            <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>
                            <span
                              className="text-[11px] font-mono ml-2"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Linux Shell — SPŠE Lab
                            </span>
                          </div>
                          <div className="p-3.5 font-mono text-xs text-left">
                            {block.command && (
                              <div className="text-emerald-400 font-bold mb-1.5">
                                {block.prompt ? `${block.prompt} ` : '$ '}
                                {safeString(block.command)}
                              </div>
                            )}
                            {block.output && (
                              <pre className="text-[11px] leading-relaxed whitespace-pre-wrap">
                                {safeString(block.output)}
                              </pre>
                            )}
                          </div>
                        </div>
                      );
                    case 'mermaid':
                      return (
                        <div key={keyPrefix} className="my-4 p-4 rounded-xl panel flex flex-col items-center">
                          <div
                            className="doc-mermaid w-full flex justify-center text-center overflow-x-auto"
                            data-diagram={safeString(block.code)}
                          >
                            <span className="text-xs animate-pulse" style={{ color: 'var(--text-faint)' }}>
                              Generuji Mermaid diagram...
                            </span>
                          </div>
                        </div>
                      );
                    case 'image':
                      return safeWebUrl(block.url) ? (
                        <figure key={keyPrefix} className="my-4 text-center">
                          <img
                            src={safeWebUrl(block.url)}
                            alt={block.alt || ''}
                            className="max-h-96 mx-auto rounded-xl border border-slate-800"
                          />
                          {block.caption && (
                            <figcaption className="text-xs text-slate-400 mt-1.5">
                              {block.caption}
                            </figcaption>
                          )}
                        </figure>
                      ) : null;
                    case 'embed':
                      return safeWebUrl(block.url) ? (
                        <div key={keyPrefix} className="my-4">
                          <iframe
                            src={safeWebUrl(block.url)}
                            title={block.title || 'Vložený obsah'}
                            className="w-full rounded-xl border border-slate-800"
                            style={{ height: block.heightPx || 360 }}
                          />
                        </div>
                      ) : null;
                  }
                };

                const renderSectionNode = (sec: DocumentSection, idx: number, depth = 0): React.ReactNode => {
                  const lvl = sec.level ?? (depth > 0 ? 3 : 2);
                  const headingTitle = typeof sec.title === 'string' ? sec.title : JSON.stringify(sec.title);
                  const hasBlocks = Array.isArray(sec.blocks) && sec.blocks.length > 0;

                  return (
                    <section
                      key={sec.id || `${depth}-${idx}`}
                      id={sec.id || `sec-${depth}-${idx}`}
                      className={`space-y-3.5 scroll-mt-6 ${depth > 0 ? 'pl-3 border-l-2 border-slate-800/70' : ''}`}
                    >
                      {lvl === 1 ? (
                        <h2
                          className="text-xl font-extrabold pb-2 flex items-center gap-2"
                          style={{ color: 'var(--primary-hover)', borderBottom: '2px solid var(--border-subtle)' }}
                        >
                          <RichInlineText text={headingTitle} />
                        </h2>
                      ) : lvl === 3 ? (
                        <h4
                          className="text-base font-bold pb-1 flex items-center gap-2"
                          style={{ color: 'var(--accent-cyan)' }}
                        >
                          <RichInlineText text={headingTitle} />
                        </h4>
                      ) : (
                        <h3
                          className="text-lg font-bold pb-1.5 flex items-center gap-2"
                          style={{ color: 'var(--primary-hover)', borderBottom: '1px solid var(--border-subtle)' }}
                        >
                          <RichInlineText text={headingTitle} />
                        </h3>
                      )}

                      {hasBlocks ? (
                        <div className="space-y-3">
                          {sec.blocks!.map((blk, bIdx) =>
                            renderContentBlock(blk, `${sec.id || idx}-blk-${bIdx}`)
                          )}
                        </div>
                      ) : (
                        <>
                          {sec.content && (
                            <p className="text-xs sm:text-sm leading-relaxed">
                              <RichInlineText
                                text={typeof sec.content === 'string' ? sec.content : JSON.stringify(sec.content)}
                              />
                            </p>
                          )}

                          {Array.isArray(sec.bullet_points) && sec.bullet_points.length > 0 && (
                            <ul className="space-y-1.5 text-xs sm:text-sm list-disc list-inside panel p-3.5 rounded-xl">
                              {sec.bullet_points.map((pt, pIdx) => (
                                <li key={pIdx}>
                                  <RichInlineText
                                    text={typeof pt === 'string' ? pt : JSON.stringify(pt)}
                                  />
                                </li>
                              ))}
                            </ul>
                          )}

                          {sec.callout && renderCallout(sec.callout)}

                          {sec.chart && (
                            <DocumentChart
                              chart={sec.chart}
                              isPrintMode={paperTheme === 'light'}
                            />
                          )}

                          {sec.table && (
                            <div className="my-4 overflow-x-auto rounded-xl" style={{ border: '1px solid var(--border-subtle)' }}>
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr style={{ background: 'var(--bg-inset)', color: 'var(--accent-cyan)', borderBottom: '1px solid var(--border-subtle)' }}>
                                    {(Array.isArray(sec.table.headers) ? sec.table.headers : []).map((h, hIdx) => (
                                      <th key={hIdx} className="p-2.5 font-bold">
                                        <RichInlineText text={typeof h === 'object' ? JSON.stringify(h) : String(h)} />
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                                  {Array.isArray(sec.table.rows) && sec.table.rows.map((row, rIdx) => (
                                    <tr key={rIdx}>
                                      {(Array.isArray(row) ? row : [String(row)]).map((cell, cIdx) => (
                                        <td key={cIdx} className="p-2.5">
                                          <RichInlineText text={typeof cell === 'object' ? JSON.stringify(cell) : String(cell)} />
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {sec.code && (
                            <div className="my-4 rounded-xl panel overflow-hidden shadow-xl text-left">
                              <div className="px-3.5 py-1.5 flex items-center justify-between text-xs" style={{ background: 'var(--bg-surface-2)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                                <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--accent-cyan)' }}>
                                  {safeString(sec.code.language)?.toUpperCase() || 'KÓD'}
                                </span>
                                {sec.code.highlight_lines && (
                                  <span className="text-[10px] font-mono" style={{ color: 'var(--text-faint)' }}>
                                    Řádky: {safeString(sec.code.highlight_lines)}
                                  </span>
                                )}
                              </div>
                              <pre className="p-4 m-0 text-xs font-mono overflow-x-auto leading-relaxed">
                                <code className={`language-${safeString(sec.code.language) || 'c'}`}>
                                  {safeString(sec.code.snippet)}
                                </code>
                              </pre>
                            </div>
                          )}

                          {sec.terminal && (
                            <div className="my-4 rounded-xl panel shadow-xl overflow-hidden text-left">
                              <div className="px-3 py-1.5 flex items-center gap-2" style={{ background: 'var(--bg-surface-2)', borderBottom: '1px solid var(--border-subtle)' }}>
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                                <span className="w-2.5 h-2.5 rounded-full bg-yellow-500"></span>
                                <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>
                                <span className="text-[11px] font-mono ml-2" style={{ color: 'var(--text-muted)' }}>Linux Shell — SPŠE Lab</span>
                              </div>
                              <div className="p-3.5 font-mono text-xs text-left">
                                <div className="text-emerald-400 font-bold mb-1.5">
                                  $ {safeString(sec.terminal.command)}
                                </div>
                                <pre className="text-[11px] leading-relaxed whitespace-pre-wrap">
                                  {safeString(sec.terminal.output)}
                                </pre>
                              </div>
                            </div>
                          )}

                          {sec.mermaid_diagram && (
                            <div className="my-4 p-4 rounded-xl panel flex flex-col items-center">
                              <div
                                className="doc-mermaid w-full flex justify-center text-center overflow-x-auto"
                                data-diagram={safeString(sec.mermaid_diagram)}
                              >
                                <span className="text-xs animate-pulse" style={{ color: 'var(--text-faint)' }}>
                                  Generuji Mermaid diagram...
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {Array.isArray(sec.subsections) && sec.subsections.length > 0 && (
                        <div className="space-y-6 pt-2">
                          {sec.subsections.map((sub, sIdx) => renderSectionNode(sub, sIdx, depth + 1))}
                        </div>
                      )}
                    </section>
                  );
                };

                return filteredSections.map((sec, idx) => renderSectionNode(sec, idx, 0));
              })()}
            </div>

            {/* Review Questions & Exam Preparation Section */}
            {document.review_questions && document.review_questions.length > 0 && (
              <div id="doc-questions" className="mt-12 pt-6 space-y-4" style={{ borderTop: '2px solid var(--border-default)' }}>
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5" style={{ color: 'var(--warning)' }} />
                  <h2 className="text-xl font-bold">
                    Otázky a úlohy k maturitnímu zkoušení
                  </h2>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Ověřte si své znalosti. Klikněte na otázku pro zobrazení správné vzorové odpovědi.
                </p>

                <div className="space-y-3">
                  {document.review_questions.map((q, idx) => (
                    <div 
                      key={q.id || idx}
                      className="rounded-xl panel overflow-hidden transition-all"
                    >
                      <button
                        onClick={() => toggleAnswer(q.id || `q-${idx}`)}
                        className="w-full text-left p-3.5 flex items-center justify-between gap-3 transition-all cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="w-5 h-5 rounded-full font-bold text-xs flex items-center justify-center shrink-0 mt-0.5" style={{ background: 'var(--warning-highlight)', border: '1px solid var(--warning)', color: 'var(--warning)' }}>
                            {idx + 1}
                          </span>
                          <div>
                            <span className="text-xs sm:text-sm font-semibold block">
                              {safeString(q.question)}
                            </span>
                            <div className="flex items-center gap-2 mt-1">
                              <span className={`text-[10px] uppercase font-bold px-1.5 py-0.2 rounded border ${
                                q.difficulty === 'easy' 
                                  ? 'badge' 
                                  : q.difficulty === 'medium'
                                  ? 'badge'
                                  : 'badge'
                              }`}>
                                {safeString(q.difficulty)}
                              </span>
                              {q.category && (
                                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                                  Kategorie: {safeString(q.category)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {revealedAnswers[q.id || `q-${idx}`] ? (
                          <ChevronUp className="w-4 h-4 shrink-0" style={{ color: 'var(--warning)' }} />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--text-faint)' }} />
                        )}
                      </button>

                      {/* Expandable Answer Card */}
                      {revealedAnswers[q.id || `q-${idx}`] && q.answer && (
                        <div className="p-3.5 text-xs leading-relaxed flex items-start gap-2 animate-in fade-in duration-200" style={{ background: 'var(--warning-highlight)', borderTop: '1px solid var(--border-subtle)', color: 'var(--warning)' }}>
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--warning)' }} />
                          <div>
                            <span className="font-bold block mb-0.5">Vzorová odpověď k maturitě:</span>
                            {safeString(q.answer)}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Zdroje — odkud materiál vychází */}
            {(() => {
              const displaySources =
                Array.isArray(document.sources) && document.sources.length > 0
                  ? document.sources
                  : Array.isArray(document.citations)
                    ? document.citations.map((c) => ({
                        title: c.label,
                        url: c.url,
                        locator: c.locator,
                      }))
                    : [];

              if (displaySources.length === 0) return null;

              return (
                <div className="mt-10" id="doc-sources">
                  <h2
                    className="font-display font-bold text-lg mb-3"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Zdroje
                  </h2>
                  <ol className="space-y-2">
                    {displaySources.map((src, i) => (
                      <li
                        key={`${safeString(src.title)}-${i}`}
                        id={`doc-source-${i + 1}`}
                        className="flex items-start gap-2.5 text-xs leading-relaxed scroll-mt-6"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span
                          className="flex-none w-5 h-5 rounded-md flex items-center justify-center text-[0.625rem] font-bold mt-0.5"
                          style={{ background: 'var(--bg-surface-2)', color: 'var(--text-muted)' }}
                        >
                          {i + 1}
                        </span>
                        <span className="break-words min-w-0">
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {safeString(src.title)}
                          </span>
                          {src.locator && <span> — {safeString(src.locator)}</span>}
                          {src.url && (
                            <>
                              {' '}
                              {safeWebUrl(src.url) ? (
                                <a
                                  href={safeWebUrl(src.url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline break-all"
                                  style={{ color: 'var(--primary)' }}
                                >
                                  {safeString(src.url)}
                                </a>
                              ) : (
                                <span className="break-all text-[var(--text-muted)]">
                                  {safeString(src.url)}
                                </span>
                              )}
                            </>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })()}

            {/* Document Footer */}
            <div className="mt-12 pt-4 flex flex-wrap items-center justify-between text-xs gap-2" style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--text-faint)' }}>
              <span>{safeString(document.school)} | KrizikPrez Engine</span>
              <span>Vygenerováno pro výuku v laboratořích a samostudium</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
