import React, { useEffect, useRef, useState } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Maximize2, 
  MessageSquare, 
  Eye, 
  Droplets
} from 'lucide-react';
import { LectureDeck } from '../../core/types/presentation';
import { highlightCodeIn } from '../../shared/ui/highlight';
import { SlideContentBlocks } from './SlideContentBlocks';
import { useSubjectTheme } from './useSubjectTheme';
import { OP2_BLUE, OP2_LOGO_SVG_DATA_URI } from '../../shared/theme/op2Brand';
import { HEADING_FONTS, BODY_FONTS, getFontFamily } from '../../shared/theme/fonts';
import {
  isEditableEventTarget,
  isInteractiveClickTarget,
  isModalDialogOpen,
} from '../../shared/a11y/keyboardGuard';
import '../../shared/theme/op2.css';

interface PresentationViewerProps {
  deck: LectureDeck;
  activeSlideIndex: number;
  onSlideChange: (index: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

function safeSourceUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/** Read-only supplementary pages; never inserted into deck.slides. */
export function PresentationSupplement({ deck, mode }: { deck: LectureDeck; mode: 'cover' | 'sources' }) {
  if (mode === 'cover') {
    return <div className="presentation-cover relative z-10">
      <p className="cover-subject">{deck.subject}</p>
      <h2>{deck.title}</h2>
      <p className="cover-author">{deck.author}</p>
    </div>;
  }
  if (!deck.sources?.length) return <p>Žádné zdroje nebyly doplněny.</p>;
  return <ol className="presentation-sources">
    {deck.sources.map((source, index) => {
      const href = safeSourceUrl(source.url);
      return (
        <li key={index}>
          <p>{href
            ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a>
            : source.title}</p>
          {source.url && <small>{source.url}</small>}
          {(source.kind || source.locator) && <small>{[source.kind, source.locator].filter(Boolean).join(' · ')}</small>}
        </li>
      );
    })}
  </ol>;
}

export const PresentationViewer: React.FC<PresentationViewerProps> = ({
  deck,
  activeSlideIndex,
  onSlideChange,
  isFullscreen,
  onToggleFullscreen
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [showWatermark, setShowWatermark] = useState(true);

  const activeSlide = deck.slides[activeSlideIndex] || deck.slides[0];
  const selectionKey = `${activeSlideIndex}:${activeSlide?.id ?? ''}`;
  const [preview, setPreview] = useState<{
    selectionKey: string;
    mode: 'slide' | 'cover' | 'sources';
  }>({ selectionKey, mode: 'slide' });
  // Odvození režimu podle aktuálního klíče snímku bez mutace stavu během renderu.
  const mode = preview.selectionKey === selectionKey ? preview.mode : 'slide';
  const setMode = (next: typeof mode) => setPreview({ selectionKey, mode: next });
  const isOp2 = deck.template === 'op2';
  const sources = deck.sources ?? [];
  const isFirst = mode === 'cover' || (mode === 'slide' && activeSlideIndex === 0);
  const isLast = mode === 'sources' || (mode === 'slide' && activeSlideIndex >= deck.slides.length - 1);
  const pageLabel = mode === 'cover' ? 'Úvod' : mode === 'sources' ? 'Zdroje' : `${activeSlideIndex + 1} / ${deck.slides.length}`;

  const currentSubjectTheme = useSubjectTheme(deck.subject);

  const selectSlide = (index: number) => {
    setMode('slide');
    if (deck.slides.length) onSlideChange(index);
  };
  const goPrev = () => selectSlide(mode === 'sources' ? deck.slides.length - 1 : Math.max(0, activeSlideIndex - 1));
  const goNext = () => selectSlide(mode === 'cover' ? 0 : Math.min(deck.slides.length - 1, activeSlideIndex + 1));

  /* Skutečný režim celošírky přes Fullscreen API — jen CSS nestačilo,
     protože lišta prohlížeče zabírala místo a šipky vyžadovaly fokus okna. */
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const doc = window.document;
    const isNativeFs = () => !!doc.fullscreenElement;

    if (isFullscreen && !isNativeFs()) {
      el.requestFullscreen?.().catch(() => {
        /* Prohlížeč může celoobrazovkový režim odmítnout — zůstává CSS varianta. */
      });
    } else if (!isFullscreen && isNativeFs()) {
      doc.exitFullscreen?.().catch(() => {});
    }
  }, [isFullscreen]);

  /* Když uživatel opustí celou obrazovku klávesou Esc nebo lištou prohlížeče,
     musí se srovnat i stav aplikace. */
  useEffect(() => {
    const onFsChange = () => {
      const active = !!window.document.fullscreenElement;
      if (!active && isFullscreen) onToggleFullscreen();
    };
    window.document.addEventListener('fullscreenchange', onFsChange);
    return () => window.document.removeEventListener('fullscreenchange', onFsChange);
  }, [isFullscreen, onToggleFullscreen]);

  /* Jediný klávesový controller pro prezentaci (nahrazuje duplicitní listener z App.tsx i rootRef/window bubble). */
  useEffect(() => {
    if (isFullscreen) {
      rootRef.current?.focus();
    }
  }, [isFullscreen]);

  const keyStateRef = useRef({
    goNext,
    goPrev,
    selectSlide,
    onToggleFullscreen,
    isFullscreen,
    slidesLength: deck.slides.length,
  });
  useEffect(() => {
    keyStateRef.current = {
      goNext,
      goPrev,
      selectSlide,
      onToggleFullscreen,
      isFullscreen,
      slidesLength: deck.slides.length,
    };
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableEventTarget(e.target) || isModalDialogOpen()) return;

      const state = keyStateRef.current;
      const isSpace = e.key === ' ' || e.key === 'Spacebar';

      if (isSpace) {
        if (isInteractiveClickTarget(e.target)) return;
        const rootEl = rootRef.current;
        const insideViewer =
          Boolean(rootEl && e.target && typeof (rootEl as { contains?: unknown }).contains === 'function' &&
          typeof Node !== 'undefined' && e.target instanceof Node && rootEl.contains(e.target));
        if (!state.isFullscreen && !insideViewer) return;
      }

      const lower = e.key.toLowerCase();
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || isSpace) {
        e.preventDefault();
        state.goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        state.goPrev();
      } else if (e.key === 'Home') {
        e.preventDefault();
        state.selectSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        state.selectSlide(Math.max(0, state.slidesLength - 1));
      } else if (lower === 's' || lower === 'n') {
        e.preventDefault();
        setShowNotes((v) => !v);
      } else if (lower === 'f') {
        e.preventDefault();
        state.onToggleFullscreen();
      } else if (e.key === 'Escape' && state.isFullscreen) {
        e.preventDefault();
        state.onToggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Zvýraznění všech bloků kódu po změně snímku nebo prezentace.
  useEffect(() => {
    void highlightCodeIn(containerRef.current);
  }, [activeSlideIndex, activeSlide, deck, mode]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`h-full flex-1 flex flex-col panel overflow-hidden relative transition-all outline-none ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none border-none [background:var(--bg-main)]!' : ''
      }`}
    >
      {/* Horní lišta náhledu */}
      <div className="presentation-preview-header panel-header px-4 py-2.5 flex items-center justify-between z-10">
        <div className="flex flex-wrap items-center gap-2">
          <Eye className="w-4 h-4 text-[var(--primary)]" />
          <span className="text-xs font-bold">
            Živý Náhled (Reveal.js 16:9 Viewport)
          </span>
          <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
            {mode === 'slide' ? 'Snímek ' : ''}{pageLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowWatermark(!showWatermark)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-all ${showWatermark ? '[background:var(--primary-highlight)] text-[var(--primary)] border border-[var(--primary)]' : 'btn-ghost'}`}
            title={showWatermark ? "Skrýt tematický vodotisk ve snímku" : "Zobrazit tematický vodotisk ve snímku"}
          >
            <Droplets className="w-3.5 h-3.5" />
            Vodotisk {showWatermark ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowNotes(!showNotes)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-all ${showNotes ? '[background:var(--warning-highlight)] text-[var(--warning)] border border-[var(--warning)]' : 'btn-ghost'}`}
            title="Zobrazit poznámky přednášejícího"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Poznámky [S]
          </button>
          <button
            onClick={onToggleFullscreen}
            className="btn-ghost p-1"
            title="Přepnout na celou obrazovku"
            aria-label="Přepnout na celou obrazovku"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
        <div className="presentation-preview-modes" role="group" aria-label="Zobrazení náhledu">
          <button type="button" className="btn-ghost" aria-pressed={mode === 'cover'} onClick={() => setMode('cover')}>
            Úvodní snímek
          </button>
          <button type="button" className="btn-ghost" aria-pressed={mode === 'slide'} onClick={() => setMode('slide')}>
            Obsah snímku
          </button>
          <button
            type="button"
            className="btn-ghost"
            aria-pressed={mode === 'sources'}
            onClick={() => setMode('sources')}
            disabled={!sources.length}
            title={sources.length ? 'Zobrazit dodané zdroje' : 'Prezentace nemá doplněné zdroje'}
          >
            Zdroje ({sources.length})
          </button>
        </div>
      </div>

      {/* Hlavní plátno snímku 16:9 */}
      <div 
        ref={containerRef}
        className={`flex-1 min-h-0 flex items-center justify-center p-6 overflow-hidden relative [background:var(--bg-inset)] ${isOp2 ? 'op2-stage' : ''}`}
      >
        {/* Identifikace prezentace */}
        <div className="absolute top-4 left-6 text-xs font-semibold tracking-wider text-[var(--text-muted)]">
          {deck.subject} | {deck.title}
        </div>
        <div className="absolute bottom-4 right-6 text-xs font-medium text-[var(--text-muted)]">
          {deck.author}
        </div>

        {/* Velké šipky přes celé plátno — hlavní ovládání při promítání */}
        <button
          onClick={goPrev}
          disabled={isFirst || !deck.slides.length}
          aria-label="Předchozí snímek"
          title="Předchozí snímek (←)"
          className={`slide-nav-arrow absolute left-2 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center rounded-full transition-all [background:var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] [box-shadow:var(--shadow-md)] ${
            isFullscreen ? 'w-16 h-16' : 'w-11 h-11'
          } ${isFirst ? 'opacity-20 cursor-not-allowed' : 'opacity-70 hover:opacity-100'}`}
        >
          <ChevronLeft className={isFullscreen ? 'w-8 h-8' : 'w-6 h-6'} />
        </button>

        <button
          onClick={goNext}
          disabled={isLast || !deck.slides.length}
          aria-label="Další snímek"
          title="Další snímek (→)"
          className={`slide-nav-arrow absolute right-2 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center rounded-full transition-all [background:var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] [box-shadow:var(--shadow-md)] ${
            isFullscreen ? 'w-16 h-16' : 'w-11 h-11'
          } ${isLast ? 'opacity-20 cursor-not-allowed' : 'opacity-70 hover:opacity-100'}`}
        >
          <ChevronRight className={isFullscreen ? 'w-8 h-8' : 'w-6 h-6'} />
        </button>

        {/* Rám snímku s pevným poměrem 16:9 */}
        {(() => {
          const effectiveHeadingFont = getFontFamily(activeSlide?.font_heading ?? deck.font_heading, HEADING_FONTS);
          const effectiveBodyFont = getFontFamily(activeSlide?.font_body ?? deck.font_body, BODY_FONTS);
          const effectiveScheme = activeSlide?.op2_color_scheme ?? deck.op2_color_scheme ?? 'white';
          const effectiveOpacity = activeSlide?.watermark_opacity ?? deck.watermark_opacity ?? (isOp2 ? (effectiveScheme === 'blue' ? 0.06 : 0.035) : 0.065);
          const effectiveTextColor = activeSlide?.text_color ?? deck.text_color;
          const effectiveHeadingColor = activeSlide?.color_heading ?? deck.color_heading ?? effectiveTextColor;
          const effectiveBodyColor = activeSlide?.color_body ?? deck.color_body ?? effectiveTextColor;
          const slideStyle: React.CSSProperties = {
            ...(isOp2 ? { '--op2-blue': OP2_BLUE } : {}),
            ...(effectiveHeadingFont ? { '--font-display': effectiveHeadingFont } : {}),
            ...(effectiveBodyFont ? { '--font-body': effectiveBodyFont, fontFamily: effectiveBodyFont } : {}),
            ...(effectiveBodyColor ? { color: effectiveBodyColor } : {}),
          };
          const isWatermarkVisible = activeSlide?.watermark ?? deck.watermark ?? showWatermark;
          const watermarkColor = isOp2 ? (effectiveScheme === 'blue' ? '#ffffff' : '#1674bb') : 'var(--primary)';
          return (
        <div
          className={`w-full aspect-[16/9] max-h-full panel rounded-xl p-8 shadow-[var(--shadow-lg)] flex flex-col justify-between relative overflow-hidden ${isOp2 ? 'op2-slide' : ''} ${
            isFullscreen ? 'max-w-[1600px]' : 'max-w-4xl'
          }`}
          data-template={deck.template ?? 'default'}
          data-op2-scheme={isOp2 ? effectiveScheme : undefined}
          data-preview-mode={mode}
          style={slideStyle}
        >
          {/* Jemný tematický vodotisk na pozadí */}
          {isWatermarkVisible && (
            <div 
              className="absolute right-[-2%] bottom-[-4%] pointer-events-none select-none z-0 transition-all duration-500 [transform:rotate(-5deg)_scale(1.1)]"
              style={{ opacity: effectiveOpacity, color: watermarkColor }}
              aria-hidden="true"
            >
              {currentSubjectTheme === 'net' ? (
                /* Planetka / Síťový glóbus pro sítě */
                <svg width="340" height="340" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                  <circle cx="12" cy="12" r="3" strokeWidth="1.5" />
                  <path d="M4.93 4.93 19.07 19.07" strokeDasharray="1 2" />
                </svg>
              ) : currentSubjectTheme === 'cyber' ? (
                /* Bezpečnostní štít a zámek pro kyberbezpečnost */
                <svg width="340" height="340" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <circle cx="12" cy="11" r="2.5" />
                  <path d="M12 13.5v3" strokeWidth="2" />
                  <path d="M9 11a3 3 0 0 1 6 0" />
                </svg>
              ) : (
                /* Procesor / CPU mikročip pro Operační systémy */
                <svg width="340" height="340" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="4" width="16" height="16" rx="2" />
                  <rect x="9" y="9" width="6" height="6" />
                  <line x1="9" y1="1" x2="9" y2="4" />
                  <line x1="15" y1="1" x2="15" y2="4" />
                  <line x1="9" y1="20" x2="9" y2="23" />
                  <line x1="15" y1="20" x2="15" y2="23" />
                  <line x1="20" y1="9" x2="23" y2="9" />
                  <line x1="20" y1="14" x2="23" y2="14" />
                  <line x1="1" y1="9" x2="4" y2="9" />
                  <line x1="1" y1="14" x2="4" y2="14" />
                </svg>
              )}
            </div>
          )}

          {/* Nadpis snímku */}
          {mode !== 'cover' && <div className="op2-heading pb-3 mb-4 relative z-10 border-b-2 border-[var(--primary)]">
            <h2
              className="text-2xl font-bold tracking-tight text-[var(--primary-hover)]"
              style={{
                ...(effectiveHeadingFont ? { fontFamily: effectiveHeadingFont } : {}),
                ...(effectiveHeadingColor ? { color: effectiveHeadingColor } : {}),
              }}
            >
              {mode === 'sources' ? 'Použité zdroje' : activeSlide?.title}
            </h2>
          </div>}

          {/* Obsahové bloky s původními podmínkami, bez přidaných obalových elementů */}
          <div className="op2-content flex-1 min-h-0 flex flex-col justify-center overflow-y-auto space-y-4">
            {mode !== 'slide' ? <PresentationSupplement deck={deck} mode={mode} /> : (
              <SlideContentBlocks
                slide={activeSlide}
                showBulletMarkers={deck.show_bullet_markers}
                mermaidTheme={isOp2 ? 'default' : 'dark'}
              />
            )}
          </div>

          {/* Patička snímku */}
          {isOp2 ? (
            <footer className="op2-footer">
              <img className="op2-logo" src={OP2_LOGO_SVG_DATA_URI} alt="SPŠE Františka Křižíka" width="594.96" height="141.75" />
              <span className="op2-footer-subject">{deck.subject}</span>
              <span className="op2-footer-page">{pageLabel}</span>
            </footer>
          ) : <div className="pt-3 flex items-center justify-between text-xs border-t border-[var(--border-subtle)] text-[var(--text-muted)] tabular-nums">
            <span>KrizikPrez Engine</span>
            <span>{pageLabel}</span>
          </div>}
        </div>
          );
        })()}
      </div>

      {/* Rozbalovací panel poznámek vyučujícího */}
      {mode === 'slide' && showNotes && activeSlide?.teacher_notes && (
        <div className="p-3 text-xs flex items-start gap-2 [background:var(--warning-highlight)] border-t border-[var(--border-subtle)] text-[var(--warning)]">
          <MessageSquare className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block mb-0.5">Poznámka pro vyučujícího:</span>
            {activeSlide.teacher_notes}
          </div>
        </div>
      )}

      {/* Spodní navigace mezi snímky */}
      <div className="panel-header px-6 py-3 flex items-center justify-between">
        <button
          onClick={goPrev}
          disabled={isFirst || !deck.slides.length}
          className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          Předchozí
        </button>

        <div className="flex items-center gap-1.5 flex-wrap justify-center max-w-[60%] overflow-hidden">
          {deck.slides.map((_, i) => (
            <button
              key={i}
              onClick={() => selectSlide(i)}
              aria-label={`Přejít na snímek ${i + 1}`}
              aria-current={mode === 'slide' && i === activeSlideIndex ? 'step' : undefined}
              className={`w-2.5 h-2.5 rounded-full transition-all ${mode === 'slide' && i === activeSlideIndex ? 'scale-125 [background:var(--primary)]' : '[background:var(--border-strong)]'}`}
              title={`Přejít na snímek ${i + 1}`}
            />
          ))}
        </div>

        <button
          onClick={goNext}
          disabled={isLast || !deck.slides.length}
          className="btn-primary flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Další
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
