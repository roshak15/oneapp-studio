import React, { useId, useState } from 'react';
import { 
  Plus, 
  Trash2, 
  Code2, 
  Terminal, 
  Network, 
  Braces, 
  Sliders, 
  Info,
  ArrowUp,
  ArrowDown,
  Copy,
  PlusCircle,
  MoveUp,
  MoveDown,
  ListPlus,
  MonitorPlay,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  FileText,
  PanelLeft,
  Layers,
  Columns2,
} from 'lucide-react';
import { LectureDeck, Slide, SlideType } from '../../core/types/presentation';
import type { ContentBlock, PresentationDeck, SlideLayout } from '../../core/types/content';
import { canonicalSlideToLegacy, legacySlideToCanonical } from '../../core/types/legacy';
import { ContentBlockEditorList, TableBlockEditor, TerminalBlockEditor } from './BlockEditors';
import { HEADING_FONTS, BODY_FONTS } from '../../shared/theme/fonts';
import { EditorHeader } from './EditorChrome';
import { JsonWorkbench } from './JsonWorkbench';
import { SingleSlideJsonEditor } from './SingleSlideJsonEditor';
import { buildDeckPrompt, normalizeDeck, JsonKind } from '../ingest/jsonSchema';
import { replaceSingleSlide } from './singleSlideJson';
import { createId } from '../../core/utils/ids';
import {
  createDefaultSlideContent,
  getSlideDefinition,
  isSlideType,
  quickAddSlideTypes,
  slideTypeOptions,
} from '../presenter/registry';

interface SlideEditorProps {
  deck: LectureDeck;
  decks?: PresentationDeck[];
  activeDeckId?: string | null;
  onSelectDeck?: (deckId: string) => void;
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onUpdateDeck: (updatedDeck: LectureDeck) => void;
  defaultShowSettings?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onBeforeChange?: (description?: string) => void;
}

export const SlideEditor: React.FC<SlideEditorProps> = ({
  deck,
  decks,
  activeDeckId,
  onSelectDeck,
  activeSlideIndex,
  onSelectSlide,
  onUpdateDeck,
  defaultShowSettings = false,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onBeforeChange,
}) => {
  const [editMode, setEditMode] = useState<'visual' | 'json'>('visual');
  const [jsonDraft, setJsonDraft] = useState<{ deckRef: LectureDeck; text: string } | null>(null);
  const jsonText = jsonDraft?.deckRef === deck ? jsonDraft.text : JSON.stringify(deck, null, 2);
  const setJsonText = (text: string) => setJsonDraft({ deckRef: deck, text });
  const [bulletEditMode, setBulletEditMode] = useState<'list' | 'raw'>('list');
  const [showSingleSlideJson, setShowSingleSlideJson] = useState(false);
  const [showSettings, setShowSettings] = useState(defaultShowSettings);
  const [slideListOpenMobile, setSlideListOpenMobile] = useState(false);
  const editorId = useId();
  const singleSlidePanelId = `${editorId}-single-slide-json`;

  const selectedIndex = Number.isInteger(activeSlideIndex) && deck.slides[activeSlideIndex] ? activeSlideIndex : 0;
  const activeSlide = deck.slides[selectedIndex];

  const handleUpdateActiveSlide = (updatedSlide: Slide) => {
    if (!activeSlide) return;
    const newDeck = replaceSingleSlide(deck, selectedIndex, updatedSlide);
    onUpdateDeck(newDeck);
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  const handleUpdateMetadata = (changes: Partial<Omit<LectureDeck, 'slides'>>) => {
    const newDeck = { ...deck, ...changes };
    onUpdateDeck(newDeck);
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  // Posun snímku nahoru.
  const handleMoveSlideUp = (index: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (index <= 0) return;
    const newSlides = [...deck.slides];
    const temp = newSlides[index - 1];
    newSlides[index - 1] = newSlides[index];
    newSlides[index] = temp;

    const newDeck = { ...deck, slides: newSlides };
    onUpdateDeck(newDeck);
    if (index === selectedIndex) {
      onSelectSlide(index - 1);
    } else if (index - 1 === selectedIndex) {
      onSelectSlide(index);
    }
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  // Posun snímku dolů.
  const handleMoveSlideDown = (index: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (index >= deck.slides.length - 1) return;
    const newSlides = [...deck.slides];
    const temp = newSlides[index + 1];
    newSlides[index + 1] = newSlides[index];
    newSlides[index] = temp;

    const newDeck = { ...deck, slides: newSlides };
    onUpdateDeck(newDeck);
    if (index === selectedIndex) {
      onSelectSlide(index + 1);
    } else if (index + 1 === selectedIndex) {
      onSelectSlide(index);
    }
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  // Kopie snímku s nezávislým obsahem.
  const handleDuplicateSlide = (index: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const slideToCopy = deck.slides[index];
    if (!slideToCopy) return;
    if (onBeforeChange) onBeforeChange('Klonování snímku');
    const duplicatedSlide: Slide = {
      ...structuredClone(slideToCopy),
      id: createId('slide'),
      title: `${slideToCopy.title} (Kopie)`
    };

    const newSlides = [...deck.slides];
    newSlides.splice(index + 1, 0, duplicatedSlide);

    const newDeck = { ...deck, slides: newSlides };
    onUpdateDeck(newDeck);
    if (index === selectedIndex) {
      onSelectSlide(index + 1);
    } else if (index < selectedIndex) {
      onSelectSlide(selectedIndex + 1);
    }
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  // Přidání snímku s výchozím obsahem z registru.
  const handleAddSlide = (type: SlideType = 'theory') => {
    if (onBeforeChange) onBeforeChange('Přidání nového snímku');
    const newSlide: Slide = {
      id: createId('slide'),
      title: 'Nová výuková kapitolka',
      type: type,
      content: createDefaultSlideContent(type),
      teacher_notes: 'Poznámka pro vyučujícího při výkladu.'
    };
    const newDeck = { ...deck, slides: [...deck.slides, newSlide] };
    onUpdateDeck(newDeck);
    onSelectSlide(deck.slides.length);
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  // Odstranění snímku.
  const handleDeleteSlide = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (deck.slides.length <= 1) return;
    if (onBeforeChange) onBeforeChange('Smazání snímku');
    const newSlides = deck.slides.filter((_, i) => i !== index);
    const newDeck = { ...deck, slides: newSlides };
    onUpdateDeck(newDeck);
    if (index === selectedIndex) {
      onSelectSlide(Math.min(selectedIndex, newSlides.length - 1));
    } else if (index < selectedIndex) {
      onSelectSlide(selectedIndex - 1);
    }
    if (editMode === 'json') setJsonText(JSON.stringify(newDeck, null, 2));
  };

  // Úpravy a řazení odrážek.
  const handleAddBulletPoint = () => {
    if (!activeSlide) return;
    const bullets = [...(activeSlide.content.bullet_points || []), 'Nová odrážka pro výklad...'];
    handleUpdateActiveSlide({
      ...activeSlide,
      content: { ...activeSlide.content, bullet_points: bullets }
    });
  };

  const handleUpdateBulletPoint = (bulletIndex: number, value: string) => {
    if (!activeSlide) return;
    const bullets = [...(activeSlide.content.bullet_points || [])];
    bullets[bulletIndex] = value;
    handleUpdateActiveSlide({
      ...activeSlide,
      content: { ...activeSlide.content, bullet_points: bullets }
    });
  };

  const handleDeleteBulletPoint = (bulletIndex: number) => {
    if (!activeSlide) return;
    const bullets = (activeSlide.content.bullet_points || []).filter((_, i) => i !== bulletIndex);
    handleUpdateActiveSlide({
      ...activeSlide,
      content: { ...activeSlide.content, bullet_points: bullets }
    });
  };

  const handleMoveBulletUp = (bulletIndex: number) => {
    if (!activeSlide || bulletIndex <= 0) return;
    const bullets = [...(activeSlide.content.bullet_points || [])];
    const temp = bullets[bulletIndex - 1];
    bullets[bulletIndex - 1] = bullets[bulletIndex];
    bullets[bulletIndex] = temp;
    handleUpdateActiveSlide({
      ...activeSlide,
      content: { ...activeSlide.content, bullet_points: bullets }
    });
  };

  const handleMoveBulletDown = (bulletIndex: number) => {
    if (!activeSlide) return;
    const bullets = [...(activeSlide.content.bullet_points || [])];
    if (bulletIndex >= bullets.length - 1) return;
    const temp = bullets[bulletIndex + 1];
    bullets[bulletIndex + 1] = bullets[bulletIndex];
    bullets[bulletIndex] = temp;
    handleUpdateActiveSlide({
      ...activeSlide,
      content: { ...activeSlide.content, bullet_points: bullets }
    });
  };

  const applyDeckJson = (parsed: unknown, kind: JsonKind, merge = false) => {
    if (kind !== 'deck' && kind !== 'bundle') {
      if (kind === 'questions') {
        return {
          ok: false,
          message:
            'Tohle je JSON s otázkami — patří do záložky „Návrhář testů“. Sem vlož JSON se snímky (klíč "slides").',
        };
      }
      if (kind === 'document') {
        return {
          ok: false,
          message:
            'Tohle je JSON výpisků — patří do záložky „Výpisky“. Sem vlož JSON se snímky (klíč "slides").',
        };
      }
      return { ok: false, message: 'Chybí pole "slides" — nepoznávám strukturu prezentace.' };
    }

    const normalized = normalizeDeck(parsed, deck);
    if (normalized.slides.length === 0) {
      return { ok: false, message: 'Pole "slides" je prázdné.' };
    }
    if (merge) {
      const merged = { ...deck, slides: [...deck.slides, ...normalized.slides] };
      onUpdateDeck(merged);
      onSelectSlide(deck.slides.length);
      return {
        ok: true,
        message: `Přidáno ${normalized.slides.length} snímků — prezentace jich má nyní ${merged.slides.length}.`,
      };
    }
    onUpdateDeck(normalized);
    onSelectSlide(0);
    return {
      ok: true,
      message: `Načteno ${normalized.slides.length} snímků — prezentace je aktualizovaná.`,
    };
  };

  // Ukázkové Mermaid diagramy.
  const mermaidPresets = [
    { label: 'Klient-Server Síť', snippet: 'graph LR\n  Client["Klient (Web Browser)"] -->|HTTPS 443| Server["SPŠE Web Server"]\n  Server -->|SQL 5432| DB[("PostgreSQL DB")]' },
    { label: 'Linux Jádro vs User Space', snippet: 'graph TD\n  User["Aplikace (User Space)"] -->|Syscalls| Kernel["Jádro OS (Kernel Space)"]\n  Kernel -->|HAL| HW["Hardware (CPU, RAM, NIC)"]' },
    { label: 'TCP/IP Vrstvový Model', snippet: 'graph TD\n  App["Vrstvy Aplikací (HTTP, SSH)"] --> Transport["Transportní (TCP, UDP)"]\n  Transport --> Net["Síťová (IP, ICMP)"]\n  Net --> Link["Linková (Ethernet, Wi-Fi)"]' }
  ];

  const deckSlug = (deck.title || 'prezentace')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  return (
    <div className="h-full flex flex-col panel overflow-hidden">
      <EditorHeader
        icon={<MonitorPlay className="w-4 h-4" />}
        title="Editor prezentace — Snímky"
        meta={`${deck.slides.length} snímků`}
        modes={[
          { key: 'visual', label: 'Vizuální', icon: <Sliders className="w-3.5 h-3.5" /> },
          { key: 'json', label: 'JSON', icon: <Braces className="w-3.5 h-3.5" /> },
        ]}
        activeMode={editMode}
        onModeChange={(k) => {
          setEditMode(k as 'visual' | 'json');
          if (k === 'json') setJsonText(JSON.stringify(deck, null, 2));
        }}
      />

      {decks && decks.length > 1 && onSelectDeck && (
        <div
          className="px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex items-center gap-1.5 overflow-x-auto"
          role="tablist"
          aria-label="Přepínač prezentací (hodin)"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)] shrink-0 mr-1 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-[var(--primary)]" />
            Prezentace:
          </span>
          {decks.map((d, idx) => {
            const isSelected = d.id === activeDeckId;
            return (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectDeck(d.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 transition-colors cursor-pointer tabular-nums ${
                  isSelected
                    ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                Hodina {d.lessonPartIndex || idx + 1}/{d.lessonPartTotal || decks.length}
                {d.title ? ` — ${d.title.slice(0, 26)}` : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Společná metadata prezentace */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)]">
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="w-full px-3 py-2 flex items-center justify-between hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
        >
          <span className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[var(--primary)]" />
            Nastavení prezentace
          </span>
          {showSettings ? (
            <ArrowUp className="w-4 h-4 text-[var(--text-secondary)]" />
          ) : (
            <ArrowDown className="w-4 h-4 text-[var(--text-secondary)]" />
          )}
        </button>

        {showSettings && (
          <div className="px-3 pb-3 pt-1 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
          <label htmlFor={`${editorId}-title`} className="text-xs font-bold text-[var(--text-secondary)]">Název prezentace:</label>
          <input
            id={`${editorId}-title`}
            data-testid="input-deck-title"
            type="text"
            value={deck.title}
            onChange={(e) => handleUpdateMetadata({ title: e.target.value })}
            className="input-field px-2 py-1 text-xs w-44"
            placeholder="Název prezentace"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${editorId}-author`} className="text-xs font-bold text-[var(--text-secondary)]">Autor:</label>
          <input
            id={`${editorId}-author`}
            type="text"
            value={deck.author || ''}
            onChange={(e) => handleUpdateMetadata({ author: e.target.value })}
            className="input-field px-2 py-1 text-xs w-40"
            placeholder="Ing. Jan Novák - SPŠE"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${editorId}-subject`} className="text-xs font-bold text-[var(--text-secondary)]">Téma (Předmět):</label>
          <input
            id={`${editorId}-subject`}
            type="text"
            value={deck.subject || ''}
            onChange={(e) => handleUpdateMetadata({ subject: e.target.value })}
            className="input-field px-2 py-1 text-xs w-40"
            placeholder="Operacni Systemy"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${editorId}-template`} className="text-xs font-bold text-[var(--text-secondary)]">Šablona</label>
          <select
            id={`${editorId}-template`}
            aria-label="Šablona prezentace"
            data-testid="select-deck-template"
            value={deck.template ?? 'default'}
            onChange={(e) => {
              if (e.target.value === 'default' || e.target.value === 'op2') {
                handleUpdateMetadata({ template: e.target.value });
              }
            }}
            className="input-field px-2 py-1 text-xs"
          >
            <option value="default">Stávající motiv</option>
            <option value="op2">OP2</option>
          </select>
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${editorId}-deck-font-heading`} className="text-xs font-bold text-[var(--text-secondary)]">Font nadpisů</label>
          <select
            id={`${editorId}-deck-font-heading`}
            aria-label="Font nadpisů prezentace"
            value={deck.font_heading ?? 'default'}
            onChange={(e) => handleUpdateMetadata({ font_heading: e.target.value === 'default' ? undefined : e.target.value })}
            className="input-field px-2 py-1 text-xs"
          >
            {HEADING_FONTS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${editorId}-deck-font-body`} className="text-xs font-bold text-[var(--text-secondary)]">Font textu</label>
          <select
            id={`${editorId}-deck-font-body`}
            aria-label="Font textu prezentace"
            value={deck.font_body ?? 'default'}
            onChange={(e) => handleUpdateMetadata({ font_body: e.target.value === 'default' ? undefined : e.target.value })}
            className="input-field px-2 py-1 text-xs"
          >
            {BODY_FONTS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        {deck.template === 'op2' && (
          <>
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${editorId}-deck-op2-scheme`} className="text-xs font-bold text-[var(--text-secondary)]">Pozadí OP2</label>
              <select
                id={`${editorId}-deck-op2-scheme`}
                aria-label="Barevné schéma OP2"
                value={deck.op2_color_scheme ?? 'white'}
                onChange={(e) => handleUpdateMetadata({ op2_color_scheme: e.target.value === 'blue' ? 'blue' : 'white' })}
                className="input-field px-2 py-1 text-xs"
              >
                <option value="white">Bílé pozadí</option>
                <option value="blue">Modré pozadí (SPŠE)</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${editorId}-deck-watermark-opacity`} className="text-xs font-bold text-[var(--text-secondary)]">Průhlednost vodotisku</label>
              <select
                id={`${editorId}-deck-watermark-opacity`}
                aria-label="Průhlednost vodotisku"
                value={deck.watermark_opacity !== undefined ? String(deck.watermark_opacity) : 'default'}
                onChange={(e) => {
                  if (e.target.value === 'default') {
                    handleUpdateMetadata({ watermark_opacity: undefined });
                  } else {
                    const parsed = parseFloat(e.target.value);
                    handleUpdateMetadata({ watermark_opacity: Number.isNaN(parsed) ? undefined : parsed });
                  }
                }}
                className="input-field px-2 py-1 text-xs"
              >
                <option value="default">Výchozí (jemný)</option>
                <option value="0.02">2 % (velmi jemný)</option>
                <option value="0.035">3.5 % (standard)</option>
                <option value="0.06">6 % (výraznější)</option>
                <option value="0.1">10 % (viditelný)</option>
                <option value="0.18">18 % (silný)</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${editorId}-deck-color-heading`} className="text-xs font-bold text-[var(--text-secondary)]">Barva nadpisu</label>
              <select
                id={`${editorId}-deck-color-heading`}
                aria-label="Barva nadpisu prezentace"
                value={deck.color_heading ?? 'default'}
                onChange={(e) => handleUpdateMetadata({ color_heading: e.target.value === 'default' ? undefined : e.target.value })}
                className="input-field px-2 py-1 text-xs"
              >
                <option value="default">Výchozí dle šablony</option>
                <option value="#ffffff">Bílá</option>
                <option value="#1674bb">Modrá SPŠE</option>
                <option value="#125c94">Tmavě modrá</option>
                <option value="#203246">Tmavě modrošedá</option>
                <option value="#000000">Černá</option>
                <option value="#e11d48">Červená (akcent)</option>
                <option value="#059669">Zelená</option>
                <option value="#d97706">Oranžová</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${editorId}-deck-color-body`} className="text-xs font-bold text-[var(--text-secondary)]">Barva textu</label>
              <select
                id={`${editorId}-deck-color-body`}
                aria-label="Barva textu prezentace"
                value={deck.color_body ?? deck.text_color ?? 'default'}
                onChange={(e) => handleUpdateMetadata({ color_body: e.target.value === 'default' ? undefined : e.target.value })}
                className="input-field px-2 py-1 text-xs"
              >
                <option value="default">Výchozí dle šablony</option>
                <option value="#ffffff">Bílá</option>
                <option value="#203246">Tmavě modrošedá</option>
                <option value="#4c6277">Tlumená šedá</option>
                <option value="#1674bb">Modrá SPŠE</option>
                <option value="#000000">Černá</option>
              </select>
            </div>
          </>
        )}
        <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            data-testid="checkbox-deck-bullet-markers"
            checked={deck.show_bullet_markers ?? true}
            onChange={(e) => handleUpdateMetadata({ show_bullet_markers: e.target.checked })}
            className="accent-[var(--primary)]"
          />
          Zobrazit puntíky
        </label>
      </div>
      )}
    </div>

      {editMode === 'json' ? (
        <JsonWorkbench
          title="JSON prezentace"
          hint="Výstup z NotebookLM / Gemini se automaticky rozpozná a promítne do snímků."
          value={jsonText}
          onChange={setJsonText}
          onApply={(parsed, kind) => applyDeckJson(parsed, kind, false)}
          applyLabel="Aplikovat JSON"
          onMerge={(parsed, kind) => applyDeckJson(parsed, kind, true)}
          mergeLabel="Přidat snímky"
          promptText={buildDeckPrompt(deck.title, deck.subject)}
          promptLabel="Kopírovat prompt pro prezentaci"
          downloadName={`prezentace-${deckSlug}.json`}
          acceptedKinds={['deck', 'bundle']}
          placeholder={'{\n  "meta": { "topic": "...", "subject": "OS" },\n  "slides": [ ... ]\n}'}
        />
      ) : (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          {/* Kompaktní seznam snímků a jejich řazení */}
          <div className="md:hidden px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-surface-2)]">
            <button
              type="button"
              onClick={() => setSlideListOpenMobile((v) => !v)}
              className="btn-secondary px-2.5 py-1 text-xs flex items-center gap-1.5"
              aria-expanded={slideListOpenMobile}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              {slideListOpenMobile ? 'Skrýt seznam snímků' : `Seznam snímků (${deck.slides.length})`}
            </button>
            <button
              type="button"
              onClick={() => handleAddSlide()}
              className="btn-primary flex items-center gap-1 text-xs px-2.5 py-1"
            >
              <Plus className="w-3 h-3" /> Nový
            </button>
          </div>

          <div
            className={`${
              slideListOpenMobile ? 'flex max-h-72' : 'hidden md:flex'
            } w-full md:w-56 md:max-h-none shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 flex-col overflow-y-auto`}
          >
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Snímky
              </span>
              <button
                onClick={() => handleAddSlide()}
                className="btn-primary flex items-center gap-1 text-xs px-2 py-1"
                title="Přidat teoretický snímek"
              >
                <Plus className="w-3 h-3" />
                Nový
              </button>
            </div>

            <div className="space-y-1 flex-1 overflow-y-auto pr-1">
              {deck.slides.map((slide, idx) => {
                const isActive = idx === selectedIndex;
                const isFirst = idx === 0;
                const isLast = idx === deck.slides.length - 1;
                const definition = getSlideDefinition(slide.type);
                const Icon = definition.icon;

                return (
                  <div
                    key={slide.id || idx}
                    onClick={() => onSelectSlide(idx)}
                    className={`group relative flex items-center justify-between p-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-text-on)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--primary)]/50 hover:bg-[var(--bg-surface-2)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 overflow-hidden flex-1 mr-1">
                      <span className="text-[11px] font-mono tabular-nums w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      <div className="shrink-0">
                        <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--primary-text-on)]' : definition.iconClassName}`} />
                      </div>
                      <span className="truncate font-medium text-xs">
                        {slide.title || 'Bez názvu'}
                      </span>
                    </div>

                    {/* Ovládání pořadí a akcí snímku */}
                    <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={(e) => handleMoveSlideUp(idx, e)}
                        disabled={isFirst}
                        className={`p-0.5 rounded hover:bg-black/10 ${isFirst ? 'opacity-20 cursor-not-allowed' : ''}`}
                        title="Posunout nahoru"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>

                      <button
                        onClick={(e) => handleMoveSlideDown(idx, e)}
                        disabled={isLast}
                        className={`p-0.5 rounded hover:bg-black/10 ${isLast ? 'opacity-20 cursor-not-allowed' : ''}`}
                        title="Posunout dolů"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>

                      <button
                        onClick={(e) => handleDuplicateSlide(idx, e)}
                        className="p-0.5 rounded hover:bg-black/10"
                        title="Klonovat snímek"
                      >
                        <Copy className="w-3 h-3" />
                      </button>

                      {deck.slides.length > 1 && (
                        <button
                          onClick={(e) => handleDeleteSlide(idx, e)}
                          className="p-0.5 rounded hover:bg-black/10"
                          title="Smazat snímek"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Rychlé přidání snímku podle typu */}
            <div className="mt-auto pt-2 space-y-1.5 border-t border-[var(--border-subtle)]">
              <span className="text-xs block font-semibold text-[var(--text-secondary)]">
                Přidat typ obsahu:
              </span>
              <div className="grid grid-cols-2 gap-1">
                {quickAddSlideTypes.map((definition) => {
                  const Icon = definition.icon;
                  return (
                    <button
                      key={definition.type}
                      onClick={() => handleAddSlide(definition.type)}
                      className={`btn-secondary flex items-center justify-center gap-1 p-1.5 text-[11px]${definition.quickAdd?.fullWidth ? ' col-span-2' : ''}`}
                    >
                      <Icon className={`w-3 h-3 ${definition.iconClassName}`} />
                      {definition.quickAdd?.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Formulář obsahu snímku */}
          <div className="flex-1 min-w-0 p-4 overflow-y-auto space-y-3.5">
            {activeSlide && (
              <>
                {/* Horní lišta ovládání */}
                <div className="flex flex-wrap items-center justify-between gap-2 panel p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tabular-nums">Snímek {selectedIndex + 1} z {deck.slides.length}</span>
                    <span className="opacity-40">•</span>
                    <span className="text-xs truncate max-w-[200px] text-[var(--text-secondary)]">{activeSlide.title}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="button-toggle-single-slide-json"
                      aria-expanded={showSingleSlideJson}
                      aria-controls={singleSlidePanelId}
                      onClick={() => setShowSingleSlideJson((shown) => !shown)}
                      className="btn-secondary px-2 py-1 text-xs flex items-center gap-1"
                    >
                      <Braces className="w-3 h-3" aria-hidden="true" /> JSON snímku
                    </button>
                    {onUndo && (
                      <button
                        onClick={onUndo}
                        disabled={!canUndo}
                        className="btn-secondary px-2 py-1 text-xs disabled:opacity-30 flex items-center gap-1"
                        title="Vrátit poslední změnu (Krok zpět - Ctrl+Z)"
                      >
                        <RotateCcw className="w-3 h-3" /> Zpět
                      </button>
                    )}
                    {onRedo && (
                      <button
                        onClick={onRedo}
                        disabled={!canRedo}
                        className="btn-secondary px-2 py-1 text-xs disabled:opacity-30 flex items-center gap-1"
                        title="Opakovat vrácenou změnu (Krok vpřed - Ctrl+Y)"
                      >
                        <RotateCw className="w-3 h-3" /> Vpřed
                      </button>
                    )}
                    <button
                      onClick={() => handleMoveSlideUp(selectedIndex)}
                      disabled={selectedIndex === 0}
                      className="btn-secondary px-2 py-1 text-xs disabled:opacity-30 flex items-center gap-1"
                    >
                      <MoveUp className="w-3 h-3" /> Nahoru
                    </button>
                    <button
                      onClick={() => handleMoveSlideDown(selectedIndex)}
                      disabled={selectedIndex === deck.slides.length - 1}
                      className="btn-secondary px-2 py-1 text-xs disabled:opacity-30 flex items-center gap-1"
                    >
                      <MoveDown className="w-3 h-3" /> Dolů
                    </button>
                    <button
                      onClick={() => handleDuplicateSlide(selectedIndex)}
                      className="btn-secondary px-2 py-1 text-xs flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> Klonovat
                    </button>
                  </div>
                </div>

                {showSingleSlideJson && (
                  <SingleSlideJsonEditor
                    key={`${activeSlide.id}:${selectedIndex}`}
                    id={singleSlidePanelId}
                    slide={activeSlide}
                    slideIndex={selectedIndex}
                    onApply={handleUpdateActiveSlide}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Název snímku (kapitolky)
                    </label>
                    <input
                      type="text"
                      value={activeSlide.title}
                      onChange={(e) =>
                        handleUpdateActiveSlide({ ...activeSlide, title: e.target.value })
                      }
                      className="input-field w-full px-3 py-1.5 text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label htmlFor={`${editorId}-slide-type`} className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Typ snímku
                    </label>
                    <select
                      id={`${editorId}-slide-type`}
                      aria-label="Typ snímku"
                      value={activeSlide.type}
                      onChange={(e) => {
                        if (!isSlideType(e.target.value)) return;
                        const newType: SlideType = e.target.value;
                        const newDef = getSlideDefinition(newType);
                        const newContentBase = newDef.createContent();
                        const nextContent = { ...newContentBase, ...activeSlide.content };

                        if (
                          Array.isArray(activeSlide.primaryBlocks) ||
                          Array.isArray(activeSlide.secondaryBlocks)
                        ) {
                          const allBlocks: ContentBlock[] = [
                            ...(activeSlide.primaryBlocks || []),
                            ...(activeSlide.secondaryBlocks || []),
                          ];

                          if (newType === 'blocks') {
                            const nextSlide: Slide = {
                              ...activeSlide,
                              type: 'blocks',
                              layout: 'grid_cards',
                              content: nextContent,
                            };
                            delete nextSlide.primaryBlocks;
                            delete nextSlide.secondaryBlocks;
                            handleUpdateActiveSlide(nextSlide);
                            return;
                          }

                          let nextLayout: SlideLayout = 'single_column';
                          let nextPrimary: ContentBlock[];

                          if (newType === 'table') {
                            nextLayout = 'table_focus';
                            const existingTables = allBlocks.filter((b) => b.kind === 'table');
                            if (existingTables.length > 0) {
                              nextPrimary = existingTables;
                            } else {
                              const tbl = activeSlide.content.table ?? {
                                headers: ['Sloupec 1', 'Sloupec 2'],
                                rows: [['Hodnota 1', 'Hodnota 2']],
                              };
                              nextPrimary = [
                                {
                                  id: createId('blk'),
                                  kind: 'table',
                                  headers: [...tbl.headers],
                                  rows: tbl.rows.map((r) => [...r]),
                                },
                              ];
                            }
                            const firstTbl = nextPrimary[0];
                            if (firstTbl && firstTbl.kind === 'table') {
                              nextContent.table = {
                                headers: [...firstTbl.headers],
                                rows: firstTbl.rows.map((r) => [...r]),
                              };
                            }
                          } else if (newType === 'code_walkthrough') {
                            nextLayout = 'code_focus';
                            const existingCode = allBlocks.filter((b) => b.kind === 'code');
                            nextPrimary =
                              existingCode.length > 0
                                ? existingCode
                                : [
                                    {
                                      id: createId('blk'),
                                      kind: 'code',
                                      language: nextContent.code?.language || 'bash',
                                      snippet: nextContent.code?.snippet || '# Ukázka kódu\n',
                                    },
                                  ];
                          } else if (newType === 'terminal_output') {
                            const existingTerm = allBlocks.filter((b) => b.kind === 'terminal');
                            nextPrimary =
                              existingTerm.length > 0
                                ? existingTerm
                                : [
                                    {
                                      id: createId('blk'),
                                      kind: 'terminal',
                                      command: nextContent.terminal?.command || 'ls -la',
                                      output: nextContent.terminal?.output || '',
                                    },
                                  ];
                          } else if (newType === 'network_topology') {
                            const existingMermaid = allBlocks.filter((b) => b.kind === 'mermaid');
                            nextPrimary =
                              existingMermaid.length > 0
                                ? existingMermaid
                                : [
                                    {
                                      id: createId('blk'),
                                      kind: 'mermaid',
                                      code:
                                        nextContent.mermaid_diagram ||
                                        'graph LR\n  PC1[Klient] --> SRV[Server]',
                                    },
                                  ];
                          } else if (newType === 'embed') {
                            const existingEmbed = allBlocks.filter((b) => b.kind === 'embed');
                            nextPrimary =
                              existingEmbed.length > 0
                                ? existingEmbed
                                : [
                                    {
                                      id: createId('blk'),
                                      kind: 'embed',
                                      url: nextContent.embed?.url || 'https://',
                                      title: nextContent.embed?.title || 'Interaktivní simulace',
                                    },
                                  ];
                          } else if (newType === 'image') {
                            const existingImages = allBlocks.filter((b) => b.kind === 'image');
                            nextPrimary =
                              existingImages.length > 0
                                ? existingImages
                                : [
                                    {
                                      id: createId('blk'),
                                      kind: 'image',
                                      url: nextContent.images?.[0]?.url || '',
                                      alt: activeSlide.title,
                                      caption: nextContent.images?.[0]?.caption || 'Popisek obrázku',
                                    },
                                  ];
                          } else {
                            const textBlocks = allBlocks.filter(
                              (b) =>
                                b.kind === 'bullets' ||
                                b.kind === 'markdown_prose' ||
                                b.kind === 'callout'
                            );
                            nextPrimary =
                              textBlocks.length > 0
                                ? textBlocks
                                : [
                                    {
                                      id: createId('blk'),
                                      kind: 'bullets',
                                      items: nextContent.bullet_points?.length
                                        ? [...nextContent.bullet_points]
                                        : ['Klíčové poznatky pro studenty SPŠE.'],
                                    },
                                  ];
                          }

                          const nextSlide: Slide = {
                            ...activeSlide,
                            type: newType,
                            layout: nextLayout,
                            content: nextContent,
                            primaryBlocks: nextPrimary,
                          };
                          delete nextSlide.secondaryBlocks;
                          handleUpdateActiveSlide(nextSlide);
                          return;
                        }

                        if (newType === 'table' && !nextContent.table) {
                          nextContent.table = {
                            headers: ['Sloupec 1', 'Sloupec 2'],
                            rows: [['Hodnota 1', 'Hodnota 2']],
                          };
                        }
                        handleUpdateActiveSlide({
                          ...activeSlide,
                          type: newType,
                          content: nextContent,
                        });
                      }}
                      className="input-field w-full px-2.5 py-1.5 text-xs"
                    >
                      {(activeSlide.type === 'table' ||
                        Array.isArray(activeSlide.primaryBlocks)) && (
                        <option value="table">Tabulka (JSON)</option>
                      )}
                      {slideTypeOptions.map((definition) => (
                        <option key={definition.type} value={definition.type}>{definition.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeSlide.type === 'table' && !Array.isArray(activeSlide.primaryBlocks) && (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Obsah tabulky upravíte přes „JSON snímku“ v poli „content.table“.
                      Výkladové odrážky a poznámky můžete dál upravovat níže.
                    </p>
                    <TableBlockEditor
                      value={{
                        headers: activeSlide.content.table?.headers ?? ['Sloupec 1', 'Sloupec 2'],
                        rows: activeSlide.content.table?.rows ?? [['', '']],
                      }}
                      onChange={(nextTable) =>
                        handleUpdateActiveSlide({
                          ...activeSlide,
                          content: {
                            ...activeSlide.content,
                            table: {
                              headers: nextTable.headers,
                              rows: nextTable.rows,
                            },
                          },
                        })
                      }
                    />
                  </div>
                )}

                {(() => {
                  const isMultiBlock =
                    Array.isArray(activeSlide.primaryBlocks) ||
                    Array.isArray(activeSlide.secondaryBlocks);

                  const applyCanonicalBlocks = (
                    nextLayout: SlideLayout,
                    nextPrimary: ContentBlock[],
                    nextSecondary: ContentBlock[]
                  ) => {
                    let normalizedPrimary = [...nextPrimary];
                    let normalizedSecondary = [...nextSecondary];

                    if (nextLayout !== 'split_2col' && normalizedSecondary.length > 0) {
                      normalizedPrimary = [...normalizedPrimary, ...normalizedSecondary];
                      normalizedSecondary = [];
                    } else if (
                      nextLayout === 'split_2col' &&
                      normalizedSecondary.length === 0 &&
                      normalizedPrimary.length >= 2
                    ) {
                      const splitIdx = Math.ceil(normalizedPrimary.length / 2);
                      normalizedSecondary = normalizedPrimary.slice(splitIdx);
                      normalizedPrimary = normalizedPrimary.slice(0, splitIdx);
                    }

                    if (nextLayout === 'table_focus') {
                      const tables = normalizedPrimary.filter((b) => b.kind === 'table');
                      const others = normalizedPrimary.filter((b) => b.kind !== 'table');
                      if (tables.length > 0) {
                        normalizedPrimary = [...tables, ...others];
                      }
                    }

                    const legacyMirror = canonicalSlideToLegacy({
                      id: activeSlide.id || `s_${selectedIndex}`,
                      order: selectedIndex,
                      title: activeSlide.title,
                      layout: nextLayout,
                      primaryBlocks: normalizedPrimary,
                      secondaryBlocks: normalizedSecondary.length > 0 ? normalizedSecondary : undefined,
                      teacherNotes: activeSlide.teacher_notes,
                      sourceSectionId: activeSlide.sourceSectionId,
                    });
                    const updated: Slide = {
                      ...activeSlide,
                      ...legacyMirror,
                      layout: nextLayout,
                      primaryBlocks: normalizedPrimary,
                    };
                    if (normalizedSecondary.length > 0) {
                      updated.secondaryBlocks = normalizedSecondary;
                    } else {
                      delete updated.secondaryBlocks;
                    }
                    handleUpdateActiveSlide(updated);
                  };

                  if (!isMultiBlock) {
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                        <div className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
                          <Columns2 className="w-4 h-4 text-[var(--primary)]" />
                          <span>Chcete kombinovat tabulku, kód, terminál a text na jednom snímku?</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const canonical = legacySlideToCanonical(activeSlide, selectedIndex);
                            handleUpdateActiveSlide({
                              ...activeSlide,
                              layout: canonical.layout,
                              primaryBlocks: canonical.primaryBlocks,
                              secondaryBlocks: canonical.secondaryBlocks,
                            });
                          }}
                          className="btn-secondary px-2.5 py-1 text-xs"
                        >
                          Přepnout na víceblokový snímek
                        </button>
                      </div>
                    );
                  }

                  const layout = activeSlide.layout ?? 'single_column';
                  const primaryBlocks = activeSlide.primaryBlocks ?? [];
                  const secondaryBlocks = activeSlide.secondaryBlocks ?? [];
                  const allBlocks = [...primaryBlocks, ...secondaryBlocks];
                  const tableBlocksInSlide = allBlocks.filter((b) => b.kind === 'table');
                  const showTwoColumns = layout === 'split_2col';
                  const displayPrimary = showTwoColumns ? primaryBlocks : allBlocks;

                  const movePrimaryToSecondary = (index: number) => {
                    const block = displayPrimary[index];
                    if (!block) return;
                    applyCanonicalBlocks(
                      'split_2col',
                      displayPrimary.filter((_, i) => i !== index),
                      [...(showTwoColumns ? secondaryBlocks : []), block]
                    );
                  };

                  const moveSecondaryToPrimary = (index: number) => {
                    const block = secondaryBlocks[index];
                    if (!block) return;
                    const remainingSecondary = secondaryBlocks.filter((_, i) => i !== index);
                    applyCanonicalBlocks(
                      remainingSecondary.length > 0 ? 'split_2col' : 'single_column',
                      [...primaryBlocks, block],
                      remainingSecondary
                    );
                  };

                  return (
                    <div className="space-y-4 p-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Columns2 className="w-4 h-4 text-[var(--primary)]" />
                          <span className="text-xs font-bold text-[var(--text-primary)]">Víceblokové rozvržení snímku</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {tableBlocksInSlide.length > 0 &&
                            (allBlocks.length > tableBlocksInSlide.length || secondaryBlocks.length > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  applyCanonicalBlocks('table_focus', tableBlocksInSlide, []);
                                }}
                                className="btn-primary px-2.5 py-1 text-xs font-bold cursor-pointer"
                                title="Odstraní vedlejší sloupec/odrážky a ponechá na snímku pouze jednu tabulku přes celou šířku"
                              >
                                Pouze tabulka (1 sloupec)
                              </button>
                            )}
                          {secondaryBlocks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                applyCanonicalBlocks('single_column', allBlocks, []);
                              }}
                              className="btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                              title="Sloučí levý i pravý sloupec pod sebe do jednoho sloupce"
                            >
                              Sloučit do 1 sloupce
                            </button>
                          )}
                          <label htmlFor={`${editorId}-slide-layout`} className="text-xs font-semibold text-[var(--text-secondary)]">
                            Rozvržení:
                          </label>
                          <select
                            id={`${editorId}-slide-layout`}
                            aria-label="Rozvržení víceblokového snímku"
                            value={layout}
                            onChange={(e) =>
                              applyCanonicalBlocks(
                                e.target.value as SlideLayout,
                                primaryBlocks,
                                secondaryBlocks
                              )
                            }
                            className="input-field px-2 py-1 text-xs"
                          >
                            <option value="title_hero">Úvodní (Hero)</option>
                            <option value="single_column">Jeden sloupec</option>
                            <option value="split_2col">Dva sloupce (Split 2-col)</option>
                            <option value="grid_cards">Mřížka karet</option>
                            <option value="table_focus">Fokus na tabulku (1 sloupec)</option>
                            <option value="code_focus">Fokus na kód (1 sloupec)</option>
                          </select>
                        </div>
                      </div>

                      <div className={`grid gap-4 ${showTwoColumns ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                        <ContentBlockEditorList
                          title={showTwoColumns ? 'Hlavní sloupec (Vlevo)' : 'Obsahové bloky snímku (1 sloupec)'}
                          blocks={displayPrimary}
                          onChange={(nextPrimary) =>
                            applyCanonicalBlocks(layout, nextPrimary, showTwoColumns ? secondaryBlocks : [])
                          }
                          moveTargetLabel="Vpravo (2. sloupec)"
                          onMoveBlockToOtherColumn={movePrimaryToSecondary}
                        />
                        {showTwoColumns && (
                          <ContentBlockEditorList
                            title="Vedlejší sloupec (Vpravo)"
                            blocks={secondaryBlocks}
                            onChange={(nextSecondary) => applyCanonicalBlocks(layout, primaryBlocks, nextSecondary)}
                            moveTargetLabel="Vlevo (1. sloupec)"
                            onMoveBlockToOtherColumn={moveSecondaryToPrimary}
                          />
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={`${editorId}-slide-markers`} className="text-xs font-semibold">Puntíky na snímku:</label>
                    <select
                      id={`${editorId}-slide-markers`}
                      data-testid="select-slide-bullet-markers"
                      value={activeSlide.show_bullet_markers === undefined ? 'inherit' : activeSlide.show_bullet_markers ? 'show' : 'hide'}
                      onChange={(e) => {
                        const updatedSlide = { ...activeSlide };
                        if (e.target.value === 'inherit') delete updatedSlide.show_bullet_markers;
                        else updatedSlide.show_bullet_markers = e.target.value === 'show';
                        handleUpdateActiveSlide(updatedSlide);
                      }}
                      className="input-field px-2 py-1 text-xs"
                    >
                      <option value="inherit">Dle prezentace</option>
                      <option value="show">Zobrazit</option>
                      <option value="hide">Skrýt</option>
                    </select>
                    <span className="text-xs text-[var(--text-secondary)]">
                      (Aktuálně: {(activeSlide.show_bullet_markers ?? deck.show_bullet_markers ?? true) ? 'zobrazené' : 'skryté'})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={`${editorId}-slide-font-heading`} className="text-xs font-semibold">Font nadpisu:</label>
                    <select
                      id={`${editorId}-slide-font-heading`}
                      aria-label="Font nadpisu snímku"
                      value={activeSlide.font_heading ?? 'inherit'}
                      onChange={(e) => {
                        const updatedSlide = { ...activeSlide };
                        if (e.target.value === 'inherit') delete updatedSlide.font_heading;
                        else updatedSlide.font_heading = e.target.value;
                        handleUpdateActiveSlide(updatedSlide);
                      }}
                      className="input-field px-2 py-1 text-xs"
                    >
                      <option value="inherit">Dle prezentace</option>
                      {HEADING_FONTS.filter(f => f.id !== 'default').map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={`${editorId}-slide-font-body`} className="text-xs font-semibold">Font textu:</label>
                    <select
                      id={`${editorId}-slide-font-body`}
                      aria-label="Font textu snímku"
                      value={activeSlide.font_body ?? 'inherit'}
                      onChange={(e) => {
                        const updatedSlide = { ...activeSlide };
                        if (e.target.value === 'inherit') delete updatedSlide.font_body;
                        else updatedSlide.font_body = e.target.value;
                        handleUpdateActiveSlide(updatedSlide);
                      }}
                      className="input-field px-2 py-1 text-xs"
                    >
                      <option value="inherit">Dle prezentace</option>
                      {BODY_FONTS.filter(f => f.id !== 'default').map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  {deck.template === 'op2' && (
                    <>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor={`${editorId}-slide-op2-scheme`} className="text-xs font-semibold">Pozadí:</label>
                        <select
                          id={`${editorId}-slide-op2-scheme`}
                          aria-label="Pozadí snímku OP2"
                          value={activeSlide.op2_color_scheme ?? 'inherit'}
                          onChange={(e) => {
                            const updatedSlide = { ...activeSlide };
                            if (e.target.value === 'inherit') delete updatedSlide.op2_color_scheme;
                            else updatedSlide.op2_color_scheme = e.target.value === 'blue' ? 'blue' : 'white';
                            handleUpdateActiveSlide(updatedSlide);
                          }}
                          className="input-field px-2 py-1 text-xs"
                        >
                          <option value="inherit">Dle prezentace</option>
                          <option value="white">Bílé</option>
                          <option value="blue">Modré (SPŠE)</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor={`${editorId}-slide-watermark-opacity`} className="text-xs font-semibold">Vodotisk:</label>
                        <select
                          id={`${editorId}-slide-watermark-opacity`}
                          aria-label="Průhlednost vodotisku snímku"
                          value={activeSlide.watermark_opacity !== undefined ? String(activeSlide.watermark_opacity) : 'inherit'}
                          onChange={(e) => {
                            const updatedSlide = { ...activeSlide };
                            if (e.target.value === 'inherit') {
                              delete updatedSlide.watermark_opacity;
                            } else {
                              const parsed = parseFloat(e.target.value);
                              if (Number.isNaN(parsed)) {
                                delete updatedSlide.watermark_opacity;
                              } else {
                                updatedSlide.watermark_opacity = parsed;
                              }
                            }
                            handleUpdateActiveSlide(updatedSlide);
                          }}
                          className="input-field px-2 py-1 text-xs"
                        >
                          <option value="inherit">Dle prezentace</option>
                          <option value="0.02">2 %</option>
                          <option value="0.035">3.5 %</option>
                          <option value="0.06">6 %</option>
                          <option value="0.1">10 %</option>
                          <option value="0.18">18 %</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor={`${editorId}-slide-color-heading`} className="text-xs font-semibold">Barva nadpisu:</label>
                        <select
                          id={`${editorId}-slide-color-heading`}
                          aria-label="Barva nadpisu snímku"
                          value={activeSlide.color_heading ?? 'inherit'}
                          onChange={(e) => {
                            const updatedSlide = { ...activeSlide };
                            if (e.target.value === 'inherit') delete updatedSlide.color_heading;
                            else updatedSlide.color_heading = e.target.value;
                            handleUpdateActiveSlide(updatedSlide);
                          }}
                          className="input-field px-2 py-1 text-xs"
                        >
                          <option value="inherit">Dle prezentace</option>
                          <option value="#ffffff">Bílá</option>
                          <option value="#1674bb">Modrá SPŠE</option>
                          <option value="#125c94">Tmavě modrá</option>
                          <option value="#203246">Tmavě modrošedá</option>
                          <option value="#000000">Černá</option>
                          <option value="#e11d48">Červená (akcent)</option>
                          <option value="#059669">Zelená</option>
                          <option value="#d97706">Oranžová</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor={`${editorId}-slide-color-body`} className="text-xs font-semibold">Barva textu:</label>
                        <select
                          id={`${editorId}-slide-color-body`}
                          aria-label="Barva textu snímku"
                          value={activeSlide.color_body ?? activeSlide.text_color ?? 'inherit'}
                          onChange={(e) => {
                            const updatedSlide = { ...activeSlide };
                            if (e.target.value === 'inherit') delete updatedSlide.color_body;
                            else updatedSlide.color_body = e.target.value;
                            handleUpdateActiveSlide(updatedSlide);
                          }}
                          className="input-field px-2 py-1 text-xs"
                        >
                          <option value="inherit">Dle prezentace</option>
                          <option value="#ffffff">Bílá</option>
                          <option value="#203246">Tmavě modrošedá</option>
                          <option value="#4c6277">Tlumená šedá</option>
                          <option value="#1674bb">Modrá SPŠE</option>
                          <option value="#000000">Černá</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {/* Interaktivní správa odrážek (jen pro klasický snímek bez víceblokového režimu) */}
                {!Array.isArray(activeSlide.primaryBlocks) && (
                <div className="p-3 rounded-xl panel space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <ListPlus className="w-4 h-4 text-[var(--primary)]" />
                      Výkladové odrážky pro studenty ({activeSlide.content.bullet_points?.length || 0})
                    </span>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center p-0.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs">
                        <button
                          type="button"
                          onClick={() => setBulletEditMode('list')}
                          className={`px-2 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                            bulletEditMode === 'list'
                              ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          Interaktivní
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulletEditMode('raw')}
                          className={`px-2 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                            bulletEditMode === 'raw'
                              ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          Rychlý Text
                        </button>
                      </div>

                      <button
                        onClick={handleAddBulletPoint}
                        className="btn-primary px-2.5 py-1 text-xs flex items-center gap-1"
                      >
                        <PlusCircle className="w-3 h-3" />
                        Přidat Odrážku
                      </button>
                    </div>
                  </div>

                  {bulletEditMode === 'list' ? (
                    <div className="space-y-1.5">
                      {(activeSlide.content.bullet_points || []).map((bullet, bIdx) => (
                        <div key={bIdx} className="flex items-center gap-1.5 group">
                          <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] w-4 text-right shrink-0">
                            {bIdx + 1}.
                          </span>
                          <input
                            type="text"
                            value={bullet}
                            onChange={(e) => handleUpdateBulletPoint(bIdx, e.target.value)}
                            placeholder="Zadejte výukovou odrážku..."
                            className="input-field flex-1 px-2.5 py-1 text-xs font-sans"
                          />
                          <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                            <button
                              onClick={() => handleMoveBulletUp(bIdx)}
                              disabled={bIdx === 0}
                              className="btn-ghost p-0.5 disabled:opacity-20"
                              title="Posunout odrážku nahoru"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleMoveBulletDown(bIdx)}
                              disabled={bIdx === (activeSlide.content.bullet_points?.length || 0) - 1}
                              className="btn-ghost p-0.5 disabled:opacity-20"
                              title="Posunout odrážku dolů"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleDeleteBulletPoint(bIdx)}
                              className="btn-ghost p-0.5"
                              title="Smazat odrážku"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}

                      {(!activeSlide.content.bullet_points || activeSlide.content.bullet_points.length === 0) && (
                        <div className="text-center py-3 rounded-lg text-xs">
                          Žádné odrážky. Klikněte na "+ Přidat Odrážku" pro vytvoření nového bodu.
                        </div>
                      )}
                    </div>
                  ) : (
                    <textarea
                      value={(activeSlide.content.bullet_points || []).join('\n')}
                      onChange={(e) =>
                        handleUpdateActiveSlide({
                          ...activeSlide,
                          content: {
                            ...activeSlide.content,
                            bullet_points: e.target.value.split('\n').filter((b) => b.trim())
                          }
                        })
                      }
                      placeholder="Každá odrážka na novém řádku..."
                      rows={4}
                      className="input-field w-full p-2 text-xs font-sans leading-relaxed"
                    />
                  )}
                </div>
                )}

                {/* Editory podle typu; změna typu zachovává data ostatních bloků. */}
                {!Array.isArray(activeSlide.primaryBlocks) && activeSlide.type === 'code_walkthrough' && (
                  <div className="p-3 rounded-xl panel space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Code2 className="w-4 h-4" /> C/C++ Zdrojový Kód
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-[var(--text-secondary)]">Jazyk:</span>
                          <select
                            value={activeSlide.content.code?.language || 'cpp'}
                            onChange={(e) =>
                              handleUpdateActiveSlide({
                                ...activeSlide,
                                content: {
                                  ...activeSlide.content,
                                  code: {
                                    language: e.target.value,
                                    highlight_lines: activeSlide.content.code?.highlight_lines || '',
                                    snippet: activeSlide.content.code?.snippet || ''
                                  }
                                }
                              })
                            }
                            className="input-field px-1.5 py-0.5 text-xs"
                          >
                            <option value="cpp">C / C++</option>
                            <option value="bash">Bash / Shell</option>
                            <option value="python">Python</option>
                            <option value="json">JSON</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-[var(--text-secondary)]">Zvýraznit řádky:</span>
                          <input
                            type="text"
                            value={activeSlide.content.code?.highlight_lines || ''}
                            onChange={(e) =>
                              handleUpdateActiveSlide({
                                ...activeSlide,
                                content: {
                                  ...activeSlide.content,
                                  code: {
                                    language: activeSlide.content.code?.language || 'cpp',
                                    highlight_lines: e.target.value,
                                    snippet: activeSlide.content.code?.snippet || ''
                                  }
                                }
                              })
                            }
                            placeholder="př. 6,8-12"
                            className="input-field w-20 px-1.5 py-0.5 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                    <textarea
                      value={activeSlide.content.code?.snippet || ''}
                      onChange={(e) =>
                        handleUpdateActiveSlide({
                          ...activeSlide,
                          content: {
                            ...activeSlide.content,
                            code: {
                              language: activeSlide.content.code?.language || 'cpp',
                              highlight_lines: activeSlide.content.code?.highlight_lines || '',
                              snippet: e.target.value
                            }
                          }
                        })
                      }
                      rows={5}
                      className="input-field w-full p-2 font-mono text-xs leading-relaxed"
                      placeholder="#include <stdio.h>..."
                    />
                  </div>
                )}

                {!Array.isArray(activeSlide.primaryBlocks) && activeSlide.type === 'terminal_output' && (
                  <div className="p-3 rounded-xl panel space-y-2.5">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Terminal className="w-4 h-4" /> Příkaz a Výstup Linux Terminálu
                    </span>
                    <TerminalBlockEditor
                      value={{
                        command: activeSlide.content.terminal?.command || '',
                        output: activeSlide.content.terminal?.output || '',
                      }}
                      onChange={(next) =>
                        handleUpdateActiveSlide({
                          ...activeSlide,
                          content: {
                            ...activeSlide.content,
                            terminal: {
                              command: next.command,
                              output: next.output,
                            },
                          },
                        })
                      }
                    />
                  </div>
                )}

                {!Array.isArray(activeSlide.primaryBlocks) && activeSlide.type === 'network_topology' && (
                  <div className="p-3 rounded-xl panel space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Network className="w-4 h-4" /> Mermaid.js Síťová Topologie
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-[var(--text-secondary)]">Vzory:</span>
                        {mermaidPresets.map((preset, pIdx) => (
                          <button
                            key={pIdx}
                            onClick={() =>
                              handleUpdateActiveSlide({
                                ...activeSlide,
                                content: { ...activeSlide.content, mermaid_diagram: preset.snippet }
                              })
                            }
                            className="btn-secondary px-2 py-0.5 text-xs"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      value={activeSlide.content.mermaid_diagram || ''}
                      onChange={(e) =>
                        handleUpdateActiveSlide({
                          ...activeSlide,
                          content: {
                            ...activeSlide.content,
                            mermaid_diagram: e.target.value
                          }
                        })
                      }
                      rows={5}
                      className="input-field w-full p-2 font-mono text-xs leading-relaxed"
                      placeholder="graph LR&#10;  PC1[Klient] --> SW[Switch]"
                    />
                  </div>
                )}

                
                {/* Editor vloženého iframe */}
                {!Array.isArray(activeSlide.primaryBlocks) && activeSlide.type === 'embed' && (
                  <div className="p-3 rounded-xl panel space-y-2.5">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <MonitorPlay className="w-4 h-4" /> Embed Interaktivní Simulace (iframe)
                    </span>
                    <div>
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">URL adresa simulace / webu (iframe src):</label>
                      <input
                        type="url"
                        value={activeSlide.content.embed?.url || ''}
                        onChange={(e) =>
                          handleUpdateActiveSlide({
                            ...activeSlide,
                            content: {
                              ...activeSlide.content,
                              embed: {
                                ...activeSlide.content.embed,
                                url: e.target.value
                              }
                            }
                          })
                        }
                        className="input-field w-full px-2.5 py-1.5 font-mono text-xs"
                        placeholder="https://phet.colorado.edu/... nebo https://codepen.io/..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">Název / Popisek simulace (volitelný):</label>
                      <input
                        type="text"
                        value={activeSlide.content.embed?.title || ''}
                        onChange={(e) =>
                          handleUpdateActiveSlide({
                            ...activeSlide,
                            content: {
                              ...activeSlide.content,
                              embed: {
                                ...activeSlide.content.embed,
                                url: activeSlide.content.embed?.url || '',
                                title: e.target.value
                              }
                            }
                          })
                        }
                        className="input-field w-full px-2.5 py-1.5 text-xs"
                        placeholder="Interaktivní simulace..."
                      />
                    </div>
                  </div>
                )}

                {/* Editor galerie obrázků */}
                {!Array.isArray(activeSlide.primaryBlocks) && activeSlide.type === 'image' && (
                  <div className="p-3 rounded-xl panel space-y-2.5">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4" /> Obrázky na snímku ({activeSlide.content.images?.length || 0})
                      </span>
                      <button
                        onClick={() => {
                          const imgs = [...(activeSlide.content.images || []), { url: '', caption: '' }];
                          handleUpdateActiveSlide({
                            ...activeSlide,
                            content: { ...activeSlide.content, images: imgs }
                          });
                        }}
                        className="btn-primary px-2.5 py-1 text-xs flex items-center gap-1"
                      >
                        <PlusCircle className="w-3 h-3" /> Přidat obrázek
                      </button>
                    </div>

                    <div className="space-y-2">
                      {(!activeSlide.content.images || activeSlide.content.images.length === 0) ? (
                        <div className="text-center py-3 text-xs text-[var(--text-muted)]">
                          Žádný obrázek nepřidán. Klikněte na Přidat obrázek výše.
                        </div>
                      ) : (
                        activeSlide.content.images.map((img, imgIdx) => (
                          <div key={imgIdx} className="p-2.5 panel space-y-1.5 bg-[var(--bg-inset)]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">Obrázek #{imgIdx + 1}</span>
                              <button
                                onClick={() => {
                                  const imgs = (activeSlide.content.images || []).filter((_, i) => i !== imgIdx);
                                  handleUpdateActiveSlide({
                                    ...activeSlide,
                                    content: { ...activeSlide.content, images: imgs }
                                  });
                                }}
                                className="btn-ghost p-0.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <input
                              type="url"
                              value={img.url}
                              onChange={(e) => {
                                const imgs = [...(activeSlide.content.images || [])];
                                imgs[imgIdx] = { ...imgs[imgIdx], url: e.target.value };
                                handleUpdateActiveSlide({
                                  ...activeSlide,
                                  content: { ...activeSlide.content, images: imgs }
                                });
                              }}
                              placeholder="URL obrázku (https://...)"
                              className="input-field w-full px-2 py-1 text-xs font-mono"
                            />
                            <input
                              type="text"
                              value={img.caption || ''}
                              onChange={(e) => {
                                const imgs = [...(activeSlide.content.images || [])];
                                imgs[imgIdx] = { ...imgs[imgIdx], caption: e.target.value };
                                handleUpdateActiveSlide({
                                  ...activeSlide,
                                  content: { ...activeSlide.content, images: imgs }
                                });
                              }}
                              placeholder="Popisek obrázku (volitelný)..."
                              className="input-field w-full px-2 py-1 text-xs"
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Editor vizuálních bloků / karet */}
                {!Array.isArray(activeSlide.primaryBlocks) && activeSlide.type === 'blocks' && (
                  <div className="p-3 rounded-xl panel space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[var(--primary)]" />
                        Informační bloky / karty ({activeSlide.content.blocks?.length || 0})
                      </span>
                      <button
                        onClick={() => {
                          const currentBlocks = activeSlide.content.blocks || [];
                          const newBlock = { title: `Karta ${currentBlocks.length + 1}`, text: 'Obsah karty...', icon: `${currentBlocks.length + 1}` };
                          handleUpdateActiveSlide({
                            ...activeSlide,
                            content: { ...activeSlide.content, blocks: [...currentBlocks, newBlock] }
                          });
                        }}
                        className="btn-primary px-2.5 py-1 text-xs flex items-center gap-1"
                      >
                        <PlusCircle className="w-3 h-3" /> Přidat kartu
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">Styl zobrazení:</label>
                      <select
                        value={activeSlide.content.blocks_style || 'grid'}
                        onChange={(e) => {
                          const style = e.target.value as 'grid' | 'list' | 'timeline';
                          handleUpdateActiveSlide({
                            ...activeSlide,
                            content: { ...activeSlide.content, blocks_style: style }
                          });
                        }}
                        className="input-field px-2 py-1 text-xs"
                      >
                        <option value="grid">Mřížka (Karty vedle sebe)</option>
                        <option value="list">Seznam (Položky pod sebou)</option>
                        <option value="timeline">Časová osa (Timeline)</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      {(!activeSlide.content.blocks || activeSlide.content.blocks.length === 0) ? (
                        <div className="text-center py-3 text-xs text-[var(--text-muted)]">
                          Žádné karty nepřidány. Klikněte na Přidat kartu výše.
                        </div>
                      ) : (
                        activeSlide.content.blocks.map((blk, blkIdx) => (
                          <div key={blkIdx} className="p-2.5 panel rounded-lg space-y-2 bg-[var(--bg-inset)]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">Karta #{blkIdx + 1}</span>
                              <button
                                onClick={() => {
                                  const updated = (activeSlide.content.blocks || []).filter((_, i) => i !== blkIdx);
                                  handleUpdateActiveSlide({
                                    ...activeSlide,
                                    content: { ...activeSlide.content, blocks: updated }
                                  });
                                }}
                                className="btn-ghost p-0.5 text-[var(--error)]"
                                title="Smazat kartu"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={blk.icon || ''}
                                onChange={(e) => {
                                  const updated = [...(activeSlide.content.blocks || [])];
                                  updated[blkIdx] = { ...updated[blkIdx], icon: e.target.value };
                                  handleUpdateActiveSlide({
                                    ...activeSlide,
                                    content: { ...activeSlide.content, blocks: updated }
                                  });
                                }}
                                placeholder="Ikona / Číslo (např. 1, ⚡)"
                                className="input-field w-28 px-2 py-1 text-xs"
                              />
                              <input
                                type="text"
                                value={blk.title || ''}
                                onChange={(e) => {
                                  const updated = [...(activeSlide.content.blocks || [])];
                                  updated[blkIdx] = { ...updated[blkIdx], title: e.target.value };
                                  handleUpdateActiveSlide({
                                    ...activeSlide,
                                    content: { ...activeSlide.content, blocks: updated }
                                  });
                                }}
                                placeholder="Nadpis karty..."
                                className="input-field flex-1 px-2 py-1 text-xs font-semibold"
                              />
                            </div>
                            <textarea
                              value={blk.text || ''}
                              onChange={(e) => {
                                const updated = [...(activeSlide.content.blocks || [])];
                                updated[blkIdx] = { ...updated[blkIdx], text: e.target.value };
                                handleUpdateActiveSlide({
                                  ...activeSlide,
                                  content: { ...activeSlide.content, blocks: updated }
                                });
                              }}
                              placeholder="Text karty..."
                              rows={2}
                              className="input-field w-full px-2 py-1 text-xs resize-none"
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}


                {/* Poznámky pro vyučujícího */}
                <div className="pt-2">
                  <label className="block text-xs font-semibold mb-1 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-[var(--primary)]" />
                    Poznámky pro vyučujícího (Speaker Notes)
                  </label>
                  <textarea
                    value={activeSlide.teacher_notes || ''}
                    onChange={(e) =>
                      handleUpdateActiveSlide({
                        ...activeSlide,
                        teacher_notes: e.target.value
                      })
                    }
                    placeholder="Tyto poznámky se zobrazují pouze učiteli po stisknutí klávesy [S]..."
                    rows={2}
                    className="input-field w-full p-2 text-xs"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
