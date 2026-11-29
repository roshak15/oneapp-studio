import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileJson,
  BookOpen,
  ArrowRight,
  Check,
  AlertTriangle,
  FileText,
  Wand2,
  Info,
  Database,
} from 'lucide-react';
import { LectureDeck } from '../../core/types/presentation';
import { StudyDocument } from '../../core/types/document';
import { looksLikeMarkdown } from './jsonExtract';
import { ingestRaw } from './ingest';
import { ImportHistoryMenu } from './ImportHistoryMenu';
import { GitHubImportMenu } from './GitHubImportMenu';
import { generateWithGemini, loadGeminiSettings } from '../ai/geminiBridge';
import { UNIVERSAL_NOTEBOOKLM_PROMPT_V2 } from '../ai/prompts';
import { Loader2 } from 'lucide-react';
import { useNotifications } from '../../shared/ui/notifications';
import { parsePortablePackage } from '../../services/sync/portablePackage';
import { importPortablePackage } from '../../services/sync/mergeEngine';
import { useAuthSyncStore } from '../../core/store/useAuthSyncStore';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

interface JsonInputScreenProps {
  sampleDecks: Record<string, LectureDeck>;
  sampleDocuments: Record<string, StudyDocument>;
  onLoadPreset: (presetKey: string) => void;
  onLoadJson: (parsed: unknown) => { ok: boolean; error?: string; info?: string };
  onLoadProject: (deck: LectureDeck, doc: StudyDocument) => void;
  onProceed: () => void;
  onOpenGenerator: () => void;
  hasContent: boolean;
  onOpenStorageModal?: () => void;
}

type Feedback = { type: 'ok' | 'err' | 'info'; msg: string; detail?: string };

export const JsonInputScreen: React.FC<JsonInputScreenProps> = ({
  sampleDecks,
  onLoadPreset,
  onLoadJson,
  onLoadProject,
  onProceed,
  onOpenGenerator,
  hasContent,
  onOpenStorageModal,
}) => {
  const notifications = useNotifications();
  const [isDragging, setIsDragging] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** Co uživatel právě vložil — poznáme to sami, nemusí nic přepínat. */
  const inputKind = useMemo<'empty' | 'json' | 'markdown'>(() => {
    if (!textInput.trim()) return 'empty';
    return looksLikeMarkdown(textInput) ? 'markdown' : 'json';
  }, [textInput]);

  /** Načtení obsahu — jedna cesta pro text, soubor i přetažení. */
  const ingest = (raw: string, sourceLabel?: string, historySource = 'úvodní obrazovka') => {
    if (raw.includes('"oneapp-krz-package"')) {
      const portable = parsePortablePackage(raw);
      if (portable.ok) {
        void (async () => {
          const user = useAuthSyncStore.getState().user;
          const res = await importPortablePackage(portable.pkg, { currentUser: user });
          await useLibraryStore.getState().loadLibrary();
          if (res.importedWorkspaceIds[0]) {
            await useWorkspaceStore.getState().openWorkspace(res.importedWorkspaceIds[0]);
          }
          setFeedback({
            type: 'ok',
            msg: `Načten přenositelný balíček .oneapp.json (${res.importedWorkspaceIds.length} lekcí).`,
          });
          setTextInput('');
          onProceed();
        })();
        return;
      }
      setFeedback({ type: 'err', msg: portable.error });
      return;
    }

    const outcome = ingestRaw(raw, onLoadJson, sourceLabel, { historySource });
    setFeedback({
      type: outcome.ok ? 'ok' : 'err',
      msg: outcome.msg,
      detail: outcome.detail,
    });
    if (outcome.ok) setTextInput('');
  };

  const [isProcessingPdf, setIsProcessingPdf] = useState(false);

  const handleFile = async (file: File) => {
    if (file.type === 'application/pdf') {
      const settings = loadGeminiSettings();
      const activeApiKey = settings.apiKey.trim();
      if (!activeApiKey) {
        setFeedback({ type: 'err', msg: 'Ulož API klíč Gemini v Nastavení pro import PDF prezentací.' });
        return;
      }
      setIsProcessingPdf(true);
      try {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        await new Promise((resolve) => (reader.onload = resolve));
        const base64 = (reader.result as string).split(',')[1];

        const promptText = `Z této staré prezentace (PDF) přečti veškerý text a strukturu. Vytvoř z ní novou prezentaci (snímky) a výpisky (dokument) pro studenty ve formátu JSON přesně podle tohoto schématu.

Ignoruj číslování stránek, grafický balast a nesouvisející texty ze zápatí. Snaž se rozpoznat nadpisy a odrážky.
DŮLEŽITÉ: NIKDY nepoužívej formátování Markdown (jako jsou hvězdičky **tučně** nebo *kurzíva*) uvnitř hodnot JSON textů, nadpisů a odrážek. Nechávej text naprosto čistý.

Schéma JSON:
${UNIVERSAL_NOTEBOOKLM_PROMPT_V2}`;

        const res = await generateWithGemini({
          apiKey: activeApiKey,
          model: settings.model,
          prompt: promptText,
          inlineData: { data: base64, mimeType: 'application/pdf' },
        });

        if (!res.ok || !res.text) {
          throw new Error(res.error || 'Všechny modely selhaly při čtení PDF');
        }

        const text = res.text;
        const jsonMatch = text.match(/```json\s*(\{[\s\S]*?\})\s*```/);
        
        if (jsonMatch) {
          ingest(jsonMatch[1], `PDF: ${file.name}`);
        } else {
          ingest(text, `PDF (surový text z AI): ${file.name}`); // Fallback pro rozprášení Markdownu
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setFeedback({ type: 'err', msg: `Chyba při parsování PDF: ${msg}` });
      } finally {
        setIsProcessingPdf(false);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => ingest((e.target?.result as string) || '', `„${file.name}“`);
    reader.onerror = () => setFeedback({ type: 'err', msg: `Soubor ${file.name} nelze přečíst.` });
    reader.readAsText(file);
  };

  const fbClass = (t: Feedback['type']) =>
    t === 'ok'
      ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25'
      : t === 'err'
        ? 'bg-red-500/12 text-red-700 dark:text-red-300 border border-red-500/25'
        : 'bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/25';

  return (
    <div className="flex-1 overflow-y-auto py-10 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-center mb-6">
          <span
            className="inline-flex items-center px-3.5 py-1 rounded-md text-xs font-bold tracking-wider bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/20"
          >
            KROK 1 Z 3
          </span>
        </div>

        <h1
          className="text-center font-display font-extrabold mb-4"
          style={{
            fontSize: 'clamp(2rem, 4.5vw, 3.25rem)',
            lineHeight: 1.1,
            color: 'var(--text-primary)',
            letterSpacing: '-0.03em',
          }}
        >
          Vlož JSON nebo Markdown a materiály jsou hotové
        </h1>
        <p
          className="text-center mb-10 max-w-2xl mx-auto"
          style={{ fontSize: '1.0625rem', lineHeight: 1.55, color: 'var(--text-secondary)' }}
        >
          Data z NotebookLM stačí vložit sem — Studio je samo rozdělí na prezentaci, výpisky
          a banku úloh. Zvládne i Markdown včetně tabulek, bloků kódu a otázek.
        </p>

        {/* Vstupní panel */}
        <div
          className="panel p-6 mb-6 rounded-xl"
          style={{ boxShadow: 'var(--shadow-md)' }}
        >
          <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center flex-none bg-[var(--primary-highlight)] text-[var(--primary-hover)]"
              >
                <FileJson className="w-4 h-4" />
              </div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Vstupní data (JSON nebo Markdown)
              </h2>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <GitHubImportMenu onImportContent={(content, sourceName) => ingest(content, `z GitHubu: ${sourceName}`)} />
              <ImportHistoryMenu
                compact
                restoreLabel="Načíst znovu"
                onRestore={(entry) => {
                  setTextInput(entry.raw);
                  setFeedback({
                    type: 'info',
                    msg: `Vráceno z historie: ${entry.label}.`,
                    detail: 'Zkontroluj obsah a potvrď tlačítkem níže.',
                  });
                }}
              />
              {inputKind !== 'empty' && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border ${
                  inputKind === 'markdown'
                    ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                    : 'bg-[var(--primary-highlight)] text-[var(--primary-hover)] border-[var(--primary)]/20'
                }`}
              >
                {inputKind === 'markdown' ? (
                  <>
                    <FileText className="w-3.5 h-3.5" /> Rozpoznán Markdown
                  </>
                ) : (
                  <>
                    <FileJson className="w-3.5 h-3.5" /> Rozpoznán JSON
                  </>
                )}
              </span>
              )}
            </div>
          </div>

          {/* Textové pole je vždy na ráně — vložení textu je hlavní způsob použití */}
          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onPaste={() => setFeedback(null)}
            placeholder={
              'Vlož sem odpověď z NotebookLM — JSON i s obalem ```json, nebo celý Markdown s nadpisy, tabulkami a otázkami…'
            }
            rows={10}
            spellCheck={false}
            className="input-field w-full px-3 py-2.5 text-sm font-mono"
            style={{ resize: 'vertical', minHeight: '11rem', lineHeight: 1.5 }}
          />

          <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
            <p className="text-xs text-[var(--text-secondary)]">
              Uvozovací ``` obal, text okolo JSONu i chybějící čárky si srovnám sám.
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (onOpenStorageModal) {
                    onOpenStorageModal();
                  } else {
                    import('../../services/storage/localProject').then(({ loadProject }) => {
                      const saved = loadProject();
                      if (saved) {
                        onLoadProject(saved.deck, saved.document);
                      } else {
                        notifications.info('V prohlížeči není uložen žádný projekt.');
                      }
                    });
                  }
                }}
                className="btn-ghost px-3 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                title="Správce projektů – načíst nebo vybrat projekt z paměti prohlížeče"
              >
                <Database className="w-3.5 h-3.5" /> Načíst z prohlížeče
              </button>
              <button
                onClick={() => {
                  setTextInput('');
                  setFeedback(null);
                }}
                disabled={!textInput}
                className="btn-ghost px-3 py-2 text-xs disabled:opacity-40 cursor-pointer"
              >
                Vymazat
              </button>
              <button
                onClick={() => ingest(textInput)}
                disabled={!textInput.trim()}
                className="btn-primary px-4 py-2 text-sm flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                {inputKind === 'markdown' ? 'Rozprášit Markdown' : 'Načíst JSON'}
              </button>
            </div>
          </div>

          {/* Nahrání souboru */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isProcessingPdf) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (isProcessingPdf) return;
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
              else {
                const dropped = e.dataTransfer.getData('text');
                if (dropped) ingest(dropped);
              }
            }}
            onClick={() => !isProcessingPdf && fileInputRef.current?.click()}
            className={`transition-all mt-4 rounded-xl border-2 border-dashed p-6 text-center ${
              isDragging
                ? 'border-[var(--primary)] bg-[var(--primary-highlight)]'
                : 'border-[var(--border-default)] bg-[var(--bg-surface-2)]'
            } ${isProcessingPdf ? 'cursor-wait opacity-70' : 'cursor-pointer'}`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".oneapp.json,.json,.md,.markdown,.txt,application/json,text/markdown,text/plain,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
                e.target.value = '';
              }}
            />
            {isProcessingPdf ? (
              <div className="flex flex-col items-center justify-center gap-2 mb-2">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--primary-hover)]" />
                <p className="font-bold text-[var(--primary-hover)] text-[0.9375rem]">AI čte a zpracovává PDF prezentaci...</p>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2.5 mb-2">
                <Upload className="w-5 h-5 text-[var(--primary-hover)]" />
                <p className="font-bold text-[var(--primary-hover)]" style={{ fontSize: '0.9375rem' }}>
                  Nebo sem přetáhni soubor .json, .md, .txt či .pdf
                </p>
              </div>
            )}
            <p
              className="max-w-lg mx-auto text-[var(--text-secondary)]"
              style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}
            >
              Rozpoznáme prezentaci (<code>slides</code>), výpisky (<code>sections</code>), banku úloh
              (<code>quiz_bank</code>) i kompletní balíček. Z Markdownu vytáhneme nadpisy jako kapitoly,
              tabulky, bloky kódu, obrázky, sekci Otázky i sekci Zdroje.
            </p>
          </div>

          {feedback && (
            <div
              className={`mt-4 flex items-start gap-2 px-4 py-2.5 rounded-lg text-sm font-medium animate-fade-in-up ${fbClass(feedback.type)}`}
            >
              <span className="flex-none mt-0.5">
                {feedback.type === 'ok' ? (
                  <Check className="w-4 h-4" />
                ) : feedback.type === 'err' ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <Info className="w-4 h-4" />
                )}
              </span>
              <span className="break-words">
                {feedback.msg}
                {feedback.detail && (
                  <span className="block font-normal opacity-90 mt-0.5">{feedback.detail}</span>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Alternativní cesty */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="panel p-5 rounded-xl">
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
              >
                <BookOpen className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Ukázkové lekce
              </h3>
            </div>
            <p className="text-xs mb-4 text-[var(--text-secondary)] leading-relaxed">
              Zkus si Studio na hotové lekci ze SPŠE — Operační systémy nebo Počítačové sítě.
            </p>
            <div className="flex flex-col gap-2">
              {Object.entries(sampleDecks).map(([key, deck]) => (
                <button
                  key={key}
                  onClick={() => onLoadPreset(key)}
                  className="btn-secondary text-left px-3 py-2 text-xs flex items-center justify-between group cursor-pointer"
                >
                  <span className="font-semibold truncate">{deck.title}</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 shrink-0 ml-2 text-[var(--primary-hover)] opacity-60 group-hover:opacity-100 transition-opacity"
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="p-5 rounded-xl card-hover cursor-pointer text-left w-full bg-[var(--primary)] text-[var(--primary-text-on)] border border-transparent shadow-sm"
            onClick={onOpenGenerator}
          >
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/20"
              >
                <Wand2 className="w-4 h-4 text-white" />
              </div>
              <h3 className="text-sm font-bold text-white">Vygenerovat z maturitního okruhu</h3>
            </div>
            <p className="text-xs mb-4 text-white/90 leading-relaxed">
              Nemáš data? Vyber jeden z 25 maturitních okruhů. Buď zkopíruj hotový prompt do
              NotebookLM, nebo nech materiál vygenerovat přímo přes Gemini — do Studia se načte sám.
            </p>
            <span className="flex items-center gap-2 text-xs font-bold">
              Otevřít generátor <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>

        {hasContent && (
          <div className="flex justify-center mt-8">
            <button
              onClick={onProceed}
              className="btn-primary flex items-center gap-2 px-6 py-3 text-sm"
            >
              Pokračovat na editor prezentace <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
