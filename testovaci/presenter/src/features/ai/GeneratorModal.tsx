import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Search,
  Presentation,
  FileText,
  ListChecks,
  Layers,
  FileCode,
  GraduationCap,
  AlertTriangle,
  ClipboardPaste,
  ExternalLink,
  Sparkles,
  KeyRound,
  Loader2,
  Info,
  Calendar,
  BookOpen,
} from 'lucide-react';
import {
  buildDeckPrompt,
  buildDocumentPrompt,
  buildQuestionsPrompt,
  buildBundlePrompt,
  buildMarkdownPrompt,
  buildCompactPrompt,
  UNIVERSAL_NOTEBOOKLM_PROMPT,
  UNIVERSAL_NOTEBOOKLM_PROMPT_V2,
  PLAYBOOK_PROMPT,
} from './prompts';
import {
  MATURITA_TOPICS,
  MATURITA_AREA_LABEL,
  MATURITA_SUBJECT,
  MATURITA_SCHOOL_YEAR,
  MATURITA_CLASSES,
  MaturitaArea,
  MaturitaTopic,
  topicPromptLabel,
} from '../curriculum/maturitaTopics';
import {
  SYLLABUS_GRADE_2,
  SYLLABUS_GRADE_3,
  SYLLABUS_GRADE_4,
} from '../curriculum/thematicPlans';
import { ingestRaw, LoadJson } from '../ingest/ingest';
import {
  GEMINI_MODELS,
  GeminiSettings,
  clearGeminiSettings,
  generateWithGemini,
  loadGeminiSettings,
  saveGeminiSettings,
} from './geminiBridge';
import { JsonKind } from '../ingest/jsonSchema';
import { useNotifications } from '../../shared/ui/notifications';
import { useSettingsStore } from '../../core/store/useSettingsStore';

interface GeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Stejná funkce, jakou používá úvodní obrazovka — odpověď z NotebookLM vložíš hned tady. */
  onLoadJson: LoadJson;
  /** Zvolený maturitní okruh se propíše do vytvořených materiálů. */
  onTopicChosen?: (topicNumber: number) => void;
}

type PromptKind = 'bundle' | 'deck' | 'document' | 'questions' | 'markdown';

const PROMPT_KINDS: {
  id: PromptKind;
  label: string;
  hint: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'bundle',
    label: 'Kompletní balíček',
    hint: 'Prezentace, výpisky i banka úloh v jednom JSONu.',
    icon: Layers,
  },
  {
    id: 'deck',
    label: 'Prezentace',
    hint: 'Snímky včetně kódu, terminálu, schémat, tabulek, obrázků a vloženého obsahu.',
    icon: Presentation,
  },
  {
    id: 'document',
    label: 'Výpisky',
    hint: 'Studijní text s kapitolami a kontrolními otázkami.',
    icon: FileText,
  },
  {
    id: 'questions',
    label: 'Banka úloh',
    hint: 'Testové otázky pro Návrhář testů a Moodle.',
    icon: ListChecks,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    hint: 'Když chceš čitelný text — Studio si ho rozpráší samo.',
    icon: FileCode,
  },
];

const AREA_ORDER: MaturitaArea[] = ['os', 'site', 'hw'];

export const GeneratorModal: React.FC<GeneratorModalProps> = ({
  isOpen,
  onClose,
  onLoadJson,
  onTopicChosen,
}) => {
  const notifications = useNotifications();
  const [universalMode, setUniversalMode] = useState(true);
  const [universalVariant, setUniversalVariant] = useState<'v1' | 'v2'>('v2');
  const [planSource, setPlanSource] = useState<'maturita' | 'grade2' | 'grade3' | 'grade4'>('maturita');
  const [topicNumber, setTopicNumber] = useState<number>(MATURITA_TOPICS[0]?.number ?? 1);
  const [selectedSyllabusId, setSelectedSyllabusId] = useState<string>('g2-1');
  const [selectedSyllabusSubtopic, setSelectedSyllabusSubtopic] = useState<string>('');
  const [customTopic, setCustomTopic] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<PromptKind>('bundle');
  const [compactMode, setCompactMode] = useState<boolean>(true);
  const [copiedPrompt, setCopiedPrompt] = useState('');
  const [copying, setCopying] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteValue, setPasteValue] = useState('');
  const [pasteFeedback, setPasteFeedback] = useState<{ ok: boolean; msg: string; detail?: string } | null>(
    null
  );
  const isHydrated = useSettingsStore((s) => s.isHydrated);
  const storeGemini = useSettingsStore((s) => s.settings.ai.providers.gemini);
  const [fallbackGemini, setFallbackGemini] = useState<GeminiSettings>(() => loadGeminiSettings());
  const gemini: GeminiSettings = isHydrated
    ? {
        apiKey: storeGemini.apiKey,
        model: storeGemini.model || GEMINI_MODELS[0]?.id || 'gemini-2.5-flash',
      }
    : fallbackGemini;
  const [geminiOpen, setGeminiOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => () => {
    if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
  }, []);

  const selectedTopic: MaturitaTopic | undefined = useMemo(
    () => MATURITA_TOPICS.find((t) => t.number === topicNumber),
    [topicNumber]
  );

  const currentSyllabusList = useMemo(() => {
    if (planSource === 'grade2') return SYLLABUS_GRADE_2;
    if (planSource === 'grade3') return SYLLABUS_GRADE_3;
    return SYLLABUS_GRADE_4;
  }, [planSource]);

  const selectedSyllabusItem = useMemo(
    () => currentSyllabusList.find((item) => item.id === selectedSyllabusId) || currentSyllabusList[0],
    [currentSyllabusList, selectedSyllabusId]
  );

  const filteredMaturita = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MATURITA_TOPICS;
    return MATURITA_TOPICS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.short.toLowerCase().includes(q) ||
        String(t.number) === q
    );
  }, [query]);

  const groupedMaturita = useMemo(() => {
    return AREA_ORDER.map((area) => ({
      area,
      items: filteredMaturita.filter((t) => t.area === area),
    })).filter((g) => g.items.length > 0);
  }, [filteredMaturita]);

  const filteredSyllabus = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return currentSyllabusList;
    return currentSyllabusList.filter(
      (item) =>
        item.unit.toLowerCase().includes(q) ||
        item.period.toLowerCase().includes(q) ||
        item.topics.some((sub) => sub.toLowerCase().includes(q))
    );
  }, [currentSyllabusList, query]);

  /** Téma, které jde do promptu — vlastní text má přednost před okruhem/plánem. */
  const effectiveTopic = useMemo(() => {
    if (customTopic.trim()) return customTopic.trim();
    if (planSource === 'maturita') {
      return selectedTopic ? topicPromptLabel(selectedTopic) : '';
    }
    if (selectedSyllabusItem) {
      if (selectedSyllabusSubtopic) {
        return `${selectedSyllabusSubtopic} (${selectedSyllabusItem.unit} - ${selectedSyllabusItem.grade}. ročník SPŠE)`;
      }
      return `${selectedSyllabusItem.unit}: ${selectedSyllabusItem.topics.join(', ')} (${selectedSyllabusItem.grade}. ročník SPŠE)`;
    }
    return '';
  }, [customTopic, planSource, selectedTopic, selectedSyllabusItem, selectedSyllabusSubtopic]);

  const prompt = useMemo(() => {
    if (universalMode) {
      return universalVariant === 'v2' ? UNIVERSAL_NOTEBOOKLM_PROMPT_V2 : UNIVERSAL_NOTEBOOKLM_PROMPT;
    }
    if (!effectiveTopic) return '';
    const subject = MATURITA_SUBJECT;

    // Pokud je zapnutý kompaktní režim pro NotebookLM a nejde o markdown
    if (compactMode && kind !== 'markdown') {
      return buildCompactPrompt(effectiveTopic, subject, kind);
    }

    switch (kind) {
      case 'deck':
        return buildDeckPrompt(effectiveTopic, subject);
      case 'document':
        return buildDocumentPrompt(effectiveTopic, subject);
      case 'questions':
        return buildQuestionsPrompt(effectiveTopic, subject);
      case 'markdown':
        return buildMarkdownPrompt(effectiveTopic, subject);
      case 'bundle':
      default:
        return buildBundlePrompt(effectiveTopic, subject);
    }
  }, [kind, effectiveTopic, compactMode, universalMode, universalVariant]);

  const copied = copiedPrompt === prompt && !!prompt;

  const handleCopy = async () => {
    if (!prompt || copying) return;
    const text = prompt;
    setCopying(true);
    try {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // Fallback musí potvrdit úspěch; zamítnuté kopírování není „Zkopírováno“.
        const previousFocus = window.document.activeElement;
        const ta = window.document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        window.document.body.appendChild(ta);
        try {
          ta.select();
          if (!window.document.execCommand('copy')) throw new Error('Clipboard unavailable');
        } finally {
          ta.remove();
          if (previousFocus instanceof HTMLElement) previousFocus.focus();
        }
      }
      setCopiedPrompt(text);
      notifications.success(universalMode ? 'Krátké zadání zkopírováno. Změň už jen řádek TÉMA.' : 'Zadání zkopírováno.');
      if (!universalMode && planSource === 'maturita' && !customTopic.trim() && selectedTopic) {
        onTopicChosen?.(selectedTopic.number);
      }
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopiedPrompt(''), 1800);
    } catch {
      setCopiedPrompt('');
      notifications.error('Kopírování se nezdařilo. Vyber text zadání a zkopíruj ho ručně pomocí Ctrl+C nebo ⌘C.');
    } finally {
      setCopying(false);
    }
  };

  /** Druh JSONu, který od modelu čekáme — pro schema u přímého generování. */
  const expectedKind: JsonKind | 'markdown' = kind === 'markdown' ? 'markdown' : (kind as JsonKind);

  const persistGemini = (next: GeminiSettings) => {
    saveGeminiSettings(next);
    if (!isHydrated) {
      setFallbackGemini(next);
    }
  };

  const handleGenerate = async () => {
    if (universalMode || !prompt || generating) return;
    if (!gemini.apiKey.trim()) {
      setGeminiOpen(true);
      setPasteFeedback({
        ok: false,
        msg: 'Nejprve vlož API klíč z Google AI Studia.',
        detail: 'Klíč zůstává jen v tomto prohlížeči a posílá se výhradně Googlu.',
      });
      return;
    }
    setGenerating(true);
    setPasteFeedback({ ok: true, msg: 'Generuji materiál přímo přes Gemini…' });

    const res = await generateWithGemini({
      apiKey: gemini.apiKey,
      model: gemini.model,
      prompt,
      kind: expectedKind,
    });

    if (!res.ok || !res.text) {
      setGenerating(false);
      setPasteFeedback({ ok: false, msg: 'Gemini materiál nevytvořil.', detail: res.error });
      return;
    }

    const outcome = ingestRaw(res.text, onLoadJson, 'z Gemini', { historySource: 'Gemini' });
    setGenerating(false);
    setPasteFeedback({ ok: outcome.ok, msg: outcome.msg, detail: outcome.detail });

    if (outcome.ok) {
      if (planSource === 'maturita' && !customTopic.trim() && selectedTopic) onTopicChosen?.(selectedTopic.number);
      window.setTimeout(() => onClose(), 1100);
    } else {
      // Odpověď necháme uživateli k ruční úpravě, ať se práce neztratí.
      setPasteOpen(true);
      setPasteValue(res.text);
    }
  };

  const handleIngest = () => {
    const outcome = ingestRaw(pasteValue, onLoadJson, undefined, {
      historySource: 'studio promptů',
    });
    setPasteFeedback({ ok: outcome.ok, msg: outcome.msg, detail: outcome.detail });
    if (outcome.ok) {
      if (!universalMode && planSource === 'maturita' && !customTopic.trim() && selectedTopic) onTopicChosen?.(selectedTopic.number);
      setPasteValue('');
      window.setTimeout(() => onClose(), 900);
    }
  };

  const [copyingPlaybook, setCopyingPlaybook] = useState(false);
  const [copiedPlaybook, setCopiedPlaybook] = useState(false);
  const copiedPlaybookTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedPlaybookTimer.current !== null) clearTimeout(copiedPlaybookTimer.current);
    };
  }, []);

  const handleCopyPlaybook = async () => {
    if (copyingPlaybook) return;
    setCopyingPlaybook(true);
    try {
      try {
        await navigator.clipboard.writeText(PLAYBOOK_PROMPT);
      } catch {
        const previousFocus = window.document.activeElement;
        const ta = window.document.createElement('textarea');
        ta.value = PLAYBOOK_PROMPT;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        window.document.body.appendChild(ta);
        try {
          ta.select();
          if (!window.document.execCommand('copy')) throw new Error('Clipboard unavailable');
        } finally {
          ta.remove();
          if (previousFocus instanceof HTMLElement) previousFocus.focus();
        }
      }
      setCopiedPlaybook(true);
      notifications.success('Playbook prompt zkopírován do schránky.');
      if (copiedPlaybookTimer.current !== null) clearTimeout(copiedPlaybookTimer.current);
      copiedPlaybookTimer.current = setTimeout(() => setCopiedPlaybook(false), 1800);
    } catch {
      setCopiedPlaybook(false);
      notifications.error('Kopírování playbooku se nezdařilo.');
    } finally {
      setCopyingPlaybook(false);
    }
  };

  const playbookButton = (
    <button
      type="button"
      onClick={handleCopyPlaybook}
      disabled={copyingPlaybook}
      data-testid="button-copy-playbook"
      title="Zkopíruje prompt pro tvorbu vizuálního technického playbooku / infografiky"
      className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-40"
    >
      {copiedPlaybook ? <Check className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
      {copyingPlaybook ? 'Kopíruji…' : copiedPlaybook ? 'Playbook zkopírován' : 'Kopírovat playbook'}
    </button>
  );

  const [copyingV2, setCopyingV2] = useState(false);
  const [copiedV2, setCopiedV2] = useState(false);
  const copiedV2Timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedV2Timer.current !== null) clearTimeout(copiedV2Timer.current);
    };
  }, []);

  const handleCopyV2 = async () => {
    if (copyingV2) return;
    setCopyingV2(true);
    setUniversalVariant('v2');
    const text = UNIVERSAL_NOTEBOOKLM_PROMPT_V2;
    try {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const previousFocus = window.document.activeElement;
        const ta = window.document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        window.document.body.appendChild(ta);
        try {
          ta.select();
          if (!window.document.execCommand('copy')) throw new Error('Clipboard unavailable');
        } finally {
          ta.remove();
          if (previousFocus instanceof HTMLElement) previousFocus.focus();
        }
      }
      setCopiedV2(true);
      notifications.success('Krátké zadání II (úderné odrážky) zkopírováno. Změň už jen řádek TÉMA.');
      if (copiedV2Timer.current !== null) clearTimeout(copiedV2Timer.current);
      copiedV2Timer.current = setTimeout(() => setCopiedV2(false), 1800);
    } catch {
      setCopiedV2(false);
      notifications.error('Kopírování se nezdařilo. Vyber text zadání a zkopíruj ho ručně.');
    } finally {
      setCopyingV2(false);
    }
  };

  const copyButton2 = (
    <button
      type="button"
      onClick={handleCopyV2}
      disabled={copyingV2}
      data-testid="button-copy-prompt-v2"
      title="Zkopíruje krátké zadání II s instrukcí pro úderné prezentační odrážky (max 8–10 slov na bod, ne souvětí)"
      className="btn-primary flex items-center gap-1.5 px-3 py-2 text-sm font-semibold disabled:opacity-40"
      style={{ background: '#0284c7' }}
    >
      {copiedV2 ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copyingV2 ? 'Kopíruji…' : copiedV2 ? 'Zkopírováno' : 'Kopírovat krátké zadání II'}
    </button>
  );

  if (!isOpen) return null;

  const copyButton = (
    <button
      type="button"
      onClick={() => {
        if (universalMode) setUniversalVariant('v1');
        handleCopy();
      }}
      disabled={!prompt || copying}
      data-testid="button-copy-prompt"
      className={`${universalMode ? 'btn-secondary' : 'btn-secondary'} flex items-center gap-2 px-3.5 py-2 text-sm font-semibold disabled:opacity-40`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copying ? 'Kopíruji…' : copied ? 'Zkopírováno' : universalMode ? 'Kopírovat krátké zadání' : 'Kopírovat zadání'}
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(8, 12, 28, 0.55)', backdropFilter: 'blur(3px)' }}
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-5xl flex flex-col overflow-hidden"
        style={{
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-lg)',
          maxHeight: 'min(90vh, 900px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hlavička */}
        <div
          className="flex items-start justify-between gap-4 px-6 py-4 flex-none"
          style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface-2)' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center flex-none"
              style={{ background: 'var(--primary-highlight)' }}
            >
              <GraduationCap className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            </div>
            <div className="min-w-0">
              <h2
                className="font-display font-bold text-lg leading-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                Generování materiálů
              </h2>
              <p className="text-xs mt-0.5 break-words" style={{ color: 'var(--text-secondary)' }}>
                {MATURITA_SUBJECT} · maturita {MATURITA_SCHOOL_YEAR} · třídy {MATURITA_CLASSES}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="btn-ghost p-2 flex-none"
            aria-label="Zavřít"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="flex flex-wrap gap-2 px-6 py-3 flex-none"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
          aria-label="Způsob přípravy zadání"
        >
          <button
            type="button"
            onClick={() => setUniversalMode(true)}
            aria-pressed={universalMode}
            data-testid="button-universal-prompt"
            className={`${universalMode ? 'btn-primary' : 'btn-secondary'} px-3 py-2 text-sm`}
          >
            Jen krátké zadání
          </button>
          <button
            type="button"
            onClick={() => setUniversalMode(false)}
            aria-pressed={!universalMode}
            data-testid="button-configure-prompt"
            className={`${!universalMode ? 'btn-primary' : 'btn-secondary'} px-3 py-2 text-sm`}
          >
            Vlastní nastavení
          </button>
        </div>

        {/* Tělo */}
        <div className={`flex-1 min-h-0 grid grid-cols-1 ${universalMode ? '' : 'lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]'}`}>
          {/* Levý panel — výběr okruhu nebo tématického plánu */}
          {!universalMode && (
          <div
            className="flex flex-col min-h-0 overflow-hidden"
            style={{ borderRight: '1px solid var(--border-subtle)' }}
          >
            {/* Přepínač zdroje témat */}
            <div className="px-4 pt-3 pb-2 flex-none border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <label
                className="block text-[0.6875rem] font-bold uppercase tracking-wider mb-2"
                style={{ color: 'var(--text-muted)', letterSpacing: '0.08em' }}
              >
                Zdroj učiva a témat
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-surface-2)' }}>
                <button
                  onClick={() => { setPlanSource('maturita'); setCustomTopic(''); }}
                  className="px-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-center"
                  style={{
                    background: planSource === 'maturita' ? 'var(--bg-surface)' : 'transparent',
                    color: planSource === 'maturita' ? 'var(--primary)' : 'var(--text-secondary)',
                    boxShadow: planSource === 'maturita' ? 'var(--shadow-sm)' : 'none',
                  }}
                >
                  Maturita
                </button>
                <button
                  onClick={() => { setPlanSource('grade2'); setCustomTopic(''); }}
                  className="px-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-center"
                  style={{
                    background: planSource === 'grade2' ? 'var(--bg-surface)' : 'transparent',
                    color: planSource === 'grade2' ? 'var(--primary)' : 'var(--text-secondary)',
                    boxShadow: planSource === 'grade2' ? 'var(--shadow-sm)' : 'none',
                  }}
                  title="2. ročník — Počítačové sítě"
                >
                  2. r. (Sítě)
                </button>
                <button
                  onClick={() => { setPlanSource('grade3'); setCustomTopic(''); }}
                  className="px-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-center"
                  style={{
                    background: planSource === 'grade3' ? 'var(--bg-surface)' : 'transparent',
                    color: planSource === 'grade3' ? 'var(--primary)' : 'var(--text-secondary)',
                    boxShadow: planSource === 'grade3' ? 'var(--shadow-sm)' : 'none',
                  }}
                  title="3. ročník — Operační systémy"
                >
                  3. r. (OS)
                </button>
                <button
                  onClick={() => { setPlanSource('grade4'); setCustomTopic(''); }}
                  className="px-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-center"
                  style={{
                    background: planSource === 'grade4' ? 'var(--bg-surface)' : 'transparent',
                    color: planSource === 'grade4' ? 'var(--primary)' : 'var(--text-secondary)',
                    boxShadow: planSource === 'grade4' ? 'var(--shadow-sm)' : 'none',
                  }}
                  title="4. ročník — Servery a pokročilá správa"
                >
                  4. r. (Server)
                </button>
              </div>
            </div>

            {/* Vyhledávací pole */}
            <div className="px-4 py-2.5 flex-none">
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-faint)' }}
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={planSource === 'maturita' ? 'Hledat okruh nebo číslo…' : 'Hledat téma z plánu…'}
                  className="input-field w-full pl-9 pr-3 py-1.5 text-xs"
                />
              </div>
            </div>

            {/* Seznam témat podle zvoleného zdroje */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 space-y-3">
              {planSource === 'maturita' ? (
                /* 1. Maturitní okruhy */
                groupedMaturita.map((group) => (
                  <div key={group.area}>
                    <p
                      className="text-[0.6875rem] font-bold uppercase mb-1.5"
                      style={{ color: 'var(--text-faint)', letterSpacing: '0.09em' }}
                    >
                      {MATURITA_AREA_LABEL[group.area]}
                    </p>
                    <div className="flex flex-col gap-1">
                      {group.items.map((t) => {
                        const active = t.number === topicNumber && !customTopic.trim();
                        return (
                          <button
                            key={t.number}
                            onClick={() => {
                              setTopicNumber(t.number);
                              setCustomTopic('');
                            }}
                            className="text-left px-2.5 py-2 rounded-lg flex items-start gap-2.5 transition-colors"
                            style={{
                              background: active ? 'var(--primary-highlight)' : 'transparent',
                              border: `1px solid ${active ? 'var(--primary)' : 'transparent'}`,
                            }}
                          >
                            <span
                              className="flex-none w-6 h-6 rounded-md flex items-center justify-center text-[0.6875rem] font-bold"
                              style={{
                                background: active ? 'var(--primary)' : 'var(--bg-surface-2)',
                                color: active ? '#fff' : 'var(--text-muted)',
                              }}
                            >
                              {t.number}
                            </span>
                            <span
                              className="text-xs leading-snug break-words"
                              style={{
                                color: active ? 'var(--primary)' : 'var(--text-secondary)',
                                fontWeight: active ? 600 : 400,
                              }}
                            >
                              {t.short}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                /* 2. Tématické plány 3. nebo 4. ročník */
                <div className="space-y-3">
                  {filteredSyllabus.map((item) => {
                    const isUnitSelected = selectedSyllabusId === item.id && !customTopic.trim();
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl transition-all border"
                        style={{
                          background: isUnitSelected ? 'var(--primary-highlight)' : 'var(--bg-surface)',
                          borderColor: isUnitSelected ? 'var(--primary)' : 'var(--border-subtle)',
                        }}
                      >
                        <div
                          onClick={() => {
                            setSelectedSyllabusId(item.id);
                            setSelectedSyllabusSubtopic('');
                            setCustomTopic('');
                          }}
                          className="cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-primary" /> {item.period}
                            </span>
                            <span>{item.hours} hod</span>
                          </div>
                          <h4 className="text-xs font-bold leading-tight mb-2" style={{ color: isUnitSelected ? 'var(--primary)' : 'var(--text-primary)' }}>
                            {item.unit}
                          </h4>
                        </div>
                        
                        {/* Dílčí podtémata */}
                        <div className="space-y-1 pl-2 border-l-2" style={{ borderColor: 'var(--border-default)' }}>
                          {item.topics.map((sub, sIdx) => {
                            const isSubSelected = isUnitSelected && selectedSyllabusSubtopic === sub;
                            return (
                              <button
                                key={sIdx}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSyllabusId(item.id);
                                  setSelectedSyllabusSubtopic(sub);
                                  setCustomTopic('');
                                }}
                                className="w-full text-left text-[11px] py-1 px-1.5 rounded transition-colors block break-words"
                                style={{
                                  background: isSubSelected ? 'var(--primary)' : 'transparent',
                                  color: isSubSelected ? '#fff' : 'var(--text-secondary)',
                                  fontWeight: isSubSelected ? 600 : 400,
                                }}
                              >
                                • {sub}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {((planSource === 'maturita' && groupedMaturita.length === 0) || (planSource !== 'maturita' && filteredSyllabus.length === 0)) && (
                <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
                  Žádné téma neodpovídá hledání.
                </p>
              )}
            </div>

            {/* Vlastní téma input */}
            <div className="px-4 py-3 flex-none" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <label
                className="block text-[0.6875rem] font-bold uppercase mb-1.5"
                style={{ color: 'var(--text-faint)', letterSpacing: '0.08em' }}
              >
                Nebo zadej libovolné vlastní téma
              </label>
              <input
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="např. Zabezpečení Wi-Fi v praxi"
                className="input-field w-full px-3 py-2 text-xs"
              />
            </div>
          </div>
          )}

          {/* Pravý panel — druh výstupu a prompt */}
          <div className="flex flex-col min-h-0 overflow-y-auto">
            {universalMode ? (
              <div className="px-5 pt-4 pb-3 flex-none">
                <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  NotebookLM: prezentace a výpisky jedním zadáním
                </h3>
                <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Zkopíruj zadání do chatu NotebookLM se svými zdroji. Změň pouze řádek{' '}
                  <strong>TÉMA: [ZMĚŇ TÉMA]</strong>. Vše ostatní nech beze změny.
                </p>
                <p className="text-xs mt-2 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Jeden JSON pro prezentaci i výpisky, bez kvízu. Kód, terminál, Mermaid, tabulky,
                  obrázky i vložené zdroje podle tématu. Hotový JSON načti tlačítkem „Vložit odpověď“.
                </p>
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  {copyButton2}
                  {copyButton}
                  {playbookButton}
                </div>
              </div>
            ) : (
            <>
            <div className="px-5 pt-4 pb-3 flex-none">
              <p
                className="text-xs font-bold uppercase tracking-wider mb-2"
                style={{ color: 'var(--text-muted)', letterSpacing: '0.08em' }}
              >
                Co má model vrátit
              </p>
              <div className="flex flex-wrap gap-2">
                {PROMPT_KINDS.map((k) => {
                  const Icon = k.icon;
                  const active = kind === k.id;
                  return (
                    <button
                      key={k.id}
                      onClick={() => setKind(k.id)}
                      aria-pressed={active}
                      title={k.hint}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
                      style={{
                        background: active ? 'var(--primary)' : 'var(--bg-surface-2)',
                        color: active ? '#fff' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--primary)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 flex-none" />
                      {k.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs mt-2 break-words" style={{ color: 'var(--text-muted)' }}>
                {PROMPT_KINDS.find((k) => k.id === kind)?.hint}
              </p>
            </div>

            {/* Vybrané téma */}
            <div className="px-5 pb-3 flex-none">
              <div
                className="px-3 py-2.5 rounded-lg"
                style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
              >
                <p
                  className="text-[0.6875rem] font-bold uppercase mb-1"
                  style={{ color: 'var(--text-faint)', letterSpacing: '0.08em' }}
                >
                  Téma v promptu
                </p>
                <p
                  className="text-sm leading-snug break-words"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {effectiveTopic || 'Vyber okruh nebo zadej vlastní téma.'}
                </p>
              </div>
            </div>
            </>
            )}

            {/* Prompt a přepínač délky */}
            <div className="flex-1 min-h-72 px-5 pb-3 flex flex-col">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-2 flex-none">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }} data-testid="text-prompt-length">
                  Délka zadání: <strong className="text-primary">{prompt.length.toLocaleString('cs-CZ')} znaků</strong>
                </span>
                {universalMode && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setUniversalVariant('v1')}
                      aria-pressed={universalVariant === 'v1'}
                      className="px-2 py-1 rounded text-xs font-semibold transition-all"
                      style={{
                        background: universalVariant === 'v1' ? 'var(--primary)' : 'var(--bg-surface-2)',
                        color: universalVariant === 'v1' ? '#fff' : 'var(--text-secondary)',
                        border: `1px solid ${universalVariant === 'v1' ? 'var(--primary)' : 'var(--border-subtle)'}`,
                      }}
                      title="Původní krátké zadání pro NotebookLM"
                    >
                      Krátké I
                    </button>
                    <button
                      onClick={() => setUniversalVariant('v2')}
                      aria-pressed={universalVariant === 'v2'}
                      className="px-2 py-1 rounded text-xs font-semibold transition-all"
                      style={{
                        background: universalVariant === 'v2' ? '#0284c7' : 'var(--bg-surface-2)',
                        color: universalVariant === 'v2' ? '#fff' : 'var(--text-secondary)',
                        border: `1px solid ${universalVariant === 'v2' ? '#0284c7' : 'var(--border-subtle)'}`,
                      }}
                      title="Krátké zadání II – úderné odrážky (max 8–10 slov na bod, žádná souvětí)"
                    >
                      Krátké II (úderné odrážky)
                    </button>
                  </div>
                )}
                {!universalMode && kind !== 'markdown' && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setCompactMode(true)}
                    aria-pressed={compactMode}
                    data-testid="button-compact-prompt"
                    className="px-2 py-1.5 rounded text-xs font-semibold transition-all"
                    style={{
                      background: compactMode ? 'var(--primary)' : 'var(--bg-surface-2)',
                      color: compactMode ? '#fff' : 'var(--text-secondary)',
                      border: `1px solid ${compactMode ? 'var(--primary)' : 'var(--border-subtle)'}`,
                    }}
                    title="Stručný a úderný prompt optimalizovaný pro NotebookLM chat"
                  >
                    Krátké pro NotebookLM
                  </button>
                  <button
                    onClick={() => setCompactMode(false)}
                    aria-pressed={!compactMode}
                    data-testid="button-detailed-prompt"
                    className="px-2 py-1.5 rounded text-xs font-semibold transition-all"
                    style={{
                      background: !compactMode ? 'var(--primary)' : 'var(--bg-surface-2)',
                      color: !compactMode ? '#fff' : 'var(--text-secondary)',
                      border: `1px solid ${!compactMode ? 'var(--primary)' : 'var(--border-subtle)'}`,
                    }}
                    title="Plný podrobný prompt se všemi pravidly"
                  >
                    Podrobný
                  </button>
                </div>
                )}
              </div>
              <textarea
                readOnly
                value={prompt}
                aria-label={universalMode ? 'Univerzální krátké zadání pro NotebookLM' : 'Zadání pro vybraný výstup'}
                data-testid="textarea-generator-prompt"
                spellCheck={false}
                className="input-field w-full flex-1 min-h-48 px-3 py-2.5 text-xs font-mono"
                style={{ resize: 'none', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}
              />
            </div>

            {/* Přímé generování — nastavení Gemini */}
            {!universalMode && geminiOpen && (
              <div className="px-5 pb-3 flex-none animate-fade-in-up">
                <div
                  className="rounded-lg p-3"
                  style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
                >
                  <p
                    className="text-[0.6875rem] font-bold uppercase mb-2 flex items-center gap-1.5"
                    style={{ color: 'var(--text-faint)', letterSpacing: '0.08em' }}
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Přímé generování přes Gemini
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      value={gemini.apiKey}
                      onChange={(e) => persistGemini({ ...gemini, apiKey: e.target.value })}
                      placeholder="API klíč z Google AI Studia (AIza…)"
                      autoComplete="off"
                      spellCheck={false}
                      className="input-field flex-1 min-w-[14rem] px-3 py-2 text-xs font-mono"
                    />
                    <select
                      value={gemini.model}
                      onChange={(e) => persistGemini({ ...gemini, model: e.target.value })}
                      className="input-field px-2 py-2 text-xs"
                      style={{ maxWidth: '13rem' }}
                    >
                      {GEMINI_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    {gemini.apiKey && (
                      <button
                        onClick={() => {
                          clearGeminiSettings();
                          if (!isHydrated) {
                            setFallbackGemini(loadGeminiSettings());
                          }
                        }}
                        className="btn-ghost px-2.5 py-2 text-xs whitespace-nowrap"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Smazat klíč
                      </button>
                    )}
                  </div>
                  <p
                    className="text-[0.6875rem] mt-2 leading-relaxed flex items-start gap-1.5 break-words"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Info className="w-3 h-3 flex-none mt-0.5" />
                    <span>
                      Přímé generování používá Gemini, ne zdroje z tvého NotebookLM.
                      Požadujeme JSON podle schématu; obsah a zdroje odpovědi vždy zkontroluj.
                      API klíč získáš v{' '}
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          color: 'var(--text-primary)',
                          fontWeight: 700,
                          textDecoration: 'underline',
                        }}
                      >
                        Google AI Studiu
                      </a>{' '}
                      a uloží se jen do tohoto prohlížeče. Chceš-li pracovat se svými zdroji
                      v NotebookLM, použij dál kopírování promptu.
                    </span>
                  </p>
                </div>
              </div>
            )}

            {/* Zpráva o výsledku — vidíme ji i bez otevřeného vkládání */}
            {pasteFeedback && !pasteOpen && (
              <div className="px-5 pb-3 flex-none animate-fade-in-up">
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2 px-3 py-2 rounded-lg text-xs font-medium"
                  style={
                    pasteFeedback.ok
                      ? { background: 'var(--success-highlight)', color: 'var(--success)' }
                      : { background: 'var(--error-highlight)', color: 'var(--error)' }
                  }
                >
                  <span className="flex-none mt-0.5">
                    {pasteFeedback.ok ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="break-words">
                    {pasteFeedback.msg}
                    {pasteFeedback.detail && (
                      <span className="block font-normal opacity-90 mt-0.5">{pasteFeedback.detail}</span>
                    )}
                  </span>
                </div>
              </div>
            )}

            {/* Vložení odpovědi */}
            {pasteOpen && (
              <div className="px-5 pb-3 flex-none animate-fade-in-up">
                <textarea
                  value={pasteValue}
                  onChange={(e) => setPasteValue(e.target.value)}
                  aria-label="Odpověď z NotebookLM nebo Gemini"
                  data-testid="textarea-generator-response"
                  placeholder="Vlož sem odpověď z NotebookLM — JSON i s obalem ```json, nebo Markdown…"
                  rows={4}
                  spellCheck={false}
                  className="input-field w-full px-3 py-2 text-xs font-mono"
                  style={{ resize: 'vertical' }}
                />
                {pasteFeedback && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 flex items-start gap-2 px-3 py-2 rounded-lg text-xs font-medium"
                    style={
                      pasteFeedback.ok
                        ? { background: 'var(--success-highlight)', color: 'var(--success)' }
                        : { background: 'var(--error-highlight)', color: 'var(--error)' }
                    }
                  >
                    <span className="flex-none mt-0.5">
                      {pasteFeedback.ok ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <span className="break-words">
                      {pasteFeedback.msg}
                      {pasteFeedback.detail && (
                        <span className="block font-normal opacity-90 mt-0.5">
                          {pasteFeedback.detail}
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Akce */}
            <div
              className="px-5 py-3 flex-none flex items-center justify-between gap-3 flex-wrap"
              style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-surface-2)' }}
            >
              <a
                href="https://notebooklm.google.com/"
                target="_blank"
                rel="noreferrer"
                className="btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs"
                style={{ color: 'var(--primary)' }}
              >
                Otevřít NotebookLM <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <div className="flex items-center gap-2 flex-wrap">
                {!universalMode && (
                <button
                  onClick={() => setGeminiOpen((v) => !v)}
                  className="btn-ghost flex items-center gap-1.5 px-2.5 py-2 text-xs"
                  style={{ color: gemini.apiKey ? 'var(--success)' : 'var(--text-muted)' }}
                  title="Nastavení přímého generování"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {gemini.apiKey ? 'Klíč uložen' : 'Nastavit klíč'}
                </button>
                )}
                <button
                  onClick={() => setPasteOpen((v) => !v)}
                  aria-expanded={pasteOpen}
                  data-testid="button-paste-response"
                  className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-xs"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  {pasteOpen ? 'Skrýt vkládání' : 'Vložit odpověď'}
                </button>
                {pasteOpen && (
                  <button
                    onClick={handleIngest}
                    disabled={!pasteValue.trim()}
                    className="btn-secondary px-3 py-2 text-xs disabled:opacity-40"
                  >
                    Načíst do Studia
                  </button>
                )}
                {playbookButton}
                {!universalMode && copyButton}
                {!universalMode && (
                <button
                  onClick={handleGenerate}
                  disabled={!prompt || generating}
                  className="btn-primary flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-40"
                  title="Pošle prompt přímo Gemini a výsledek načte do Studia"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {generating ? 'Generuji…' : 'Vygenerovat přímo'}
                </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
