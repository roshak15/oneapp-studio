import React, { useState, useRef, useEffect } from 'react';
import { Bot, Sparkles, X, Send, Loader2, Key, Check } from 'lucide-react';
import {
  generateWithGemini,
  GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  loadGeminiSettings,
  saveGeminiSettings,
} from './geminiBridge';
import { useDeck, useMaterialActions } from '../../core/state/materialContext';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { useNotifications } from '../../shared/ui/notifications';
import type { Slide } from '../../core/types/presentation';

interface AssistantPayload {
  message?: string;
  action?: 'update_deck' | 'add_slide' | 'update_active_slide' | 'none';
  deck_updates?: Record<string, unknown>;
  new_slide?: Record<string, unknown>;
  updated_slide?: Record<string, unknown>;
}

function parseAssistantOutput(text: string): { payload: AssistantPayload | null; message: string } {
  const tryParse = (str: string): AssistantPayload | null => {
    try {
      const parsed = JSON.parse(str.trim()) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as AssistantPayload;
      }
    } catch {
      // ignore invalid JSON block
    }
    return null;
  };

  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (codeBlockMatch) {
    const res = tryParse(codeBlockMatch[1]);
    if (res) {
      return {
        payload: res,
        message: (typeof res.message === 'string' ? res.message : '') || text,
      };
    }
  }

  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.slice(firstBrace, lastBrace + 1);
    const res = tryParse(candidate);
    if (res) {
      return {
        payload: res,
        message: (typeof res.message === 'string' ? res.message : '') || text,
      };
    }
  }

  const cleanText = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  return { payload: null, message: cleanText || text };
}

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeSlideIndex?: number;
  activeSlide?: Slide;
}

/**
 * Docked right-hand drawer in the Studio grid (replaces bottom-right floating bubble
 * so it never collides with notifications, pagination, or editor scrollbars).
 */
export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  activeSlideIndex,
  activeSlide,
}) => {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([
    {
      role: 'assistant',
      text: 'Ahoj! Jsem tvůj Gemini AI asistent. Můžu ti upravit prezentaci, přidat snímek nebo navrhnout diagram. Napiš, co potřebuješ.',
    },
  ]);
  const [isLoading, setIsLoading] = useState(false);

  const isHydrated = useSettingsStore((s) => s.isHydrated);
  const storeKey = useSettingsStore((s) => s.settings.ai.providers.gemini.apiKey || '');
  const storeModel = useSettingsStore((s) => s.settings.ai.providers.gemini.model || '');

  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [selectedModel, setSelectedModel] = useState(() => loadGeminiSettings().model || DEFAULT_GEMINI_MODEL);
  const [showKeyInput, setShowKeyInput] = useState(false);

  const deck = useDeck();
  const { updateDeck } = useMaterialActions();
  const notifications = useNotifications();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (storeModel) setSelectedModel(storeModel);
  }, [storeModel]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!isOpen) return null;

  const effectiveKey = storeKey || loadGeminiSettings().apiKey;

  const handleSaveKey = () => {
    saveGeminiSettings({ apiKey: apiKeyDraft.trim(), model: selectedModel });
    setShowKeyInput(false);
    notifications.success('Gemini API klíč uložen.');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isLoading) return;
    if (!effectiveKey) {
      setShowKeyInput(true);
      notifications.error('Nejprve nastavte Gemini API klíč.');
      return;
    }

    const updatedHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(updatedHistory);
    setQuery('');
    setIsLoading(true);

    try {
      const prompt = `Jsi pedagogický AI asistent v KrizikPrez Studio.
Aktuální prezentace: "${deck.title}" (${deck.slides.length} snímků).
Aktivní snímek (#${(activeSlideIndex ?? 0) + 1}): ${activeSlide ? JSON.stringify({ title: activeSlide.title, type: activeSlide.type, content: activeSlide.content }) : 'žádný'}.

Uživatelský požadavek: ${trimmed}

Odpověz česky. Pokud uživatel chce přímo upravit prezentaci, vrať JSON objekt v bloku \`\`\`json ... \`\`\` s poli:
- "message": stručný komentář česky
- "action": "add_slide" | "update_active_slide" | "update_deck" | "none"
- případně "new_slide" / "updated_slide" / "deck_updates".`;

      const res = await generateWithGemini({
        apiKey: effectiveKey,
        model: selectedModel || DEFAULT_GEMINI_MODEL,
        prompt,
        kind: 'markdown',
      });

      if (!res.ok || !res.text) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: `Chyba při komunikaci s Gemini: ${res.error || 'Neznámá chyba'}` },
        ]);
        return;
      }

      const { payload, message } = parseAssistantOutput(res.text);
      if (payload?.action === 'add_slide' && payload.new_slide && typeof payload.new_slide === 'object') {
        const rawSlide = payload.new_slide;
        const nextSlide: Slide = {
          id:
            typeof rawSlide.id === 'string' && rawSlide.id.trim()
              ? rawSlide.id
              : `slide-${Date.now()}`,
          title:
            typeof rawSlide.title === 'string' && rawSlide.title.trim()
              ? rawSlide.title
              : 'Nový snímek',
          type:
            typeof rawSlide.type === 'string' && rawSlide.type.trim()
              ? (rawSlide.type as Slide['type'])
              : 'theory',
          content: (rawSlide.content && typeof rawSlide.content === 'object'
            ? rawSlide.content
            : {}) as Slide['content'],
          ...(typeof rawSlide.teacher_notes === 'string' && rawSlide.teacher_notes.trim()
            ? { teacher_notes: rawSlide.teacher_notes }
            : {}),
          ...(Array.isArray(rawSlide.primaryBlocks)
            ? { primaryBlocks: rawSlide.primaryBlocks as Slide['primaryBlocks'] }
            : {}),
          ...(Array.isArray(rawSlide.secondaryBlocks)
            ? { secondaryBlocks: rawSlide.secondaryBlocks as Slide['secondaryBlocks'] }
            : {}),
        };
        updateDeck({ ...deck, slides: [...deck.slides, nextSlide] });
        notifications.success('AI přidala nový snímek do prezentace.');
      } else if (
        payload?.action === 'update_active_slide' &&
        payload.updated_slide &&
        activeSlideIndex !== undefined &&
        deck.slides[activeSlideIndex]
      ) {
        const nextSlides = [...deck.slides];
        nextSlides[activeSlideIndex] = {
          ...nextSlides[activeSlideIndex],
          ...(payload.updated_slide as Partial<Slide>),
        };
        updateDeck({ ...deck, slides: nextSlides });
        notifications.success('AI upravila aktivní snímek.');
      } else if (payload?.action === 'update_deck' && payload.deck_updates) {
        updateDeck({ ...deck, ...(payload.deck_updates as Record<string, unknown>) });
        notifications.success('AI aktualizovala metadata prezentace.');
      }

      setMessages((prev) => [...prev, { role: 'assistant', text: message }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Chyba: ${err instanceof Error ? err.message : String(err)}` },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <aside
      aria-label="AI Asistent"
      className="w-full xl:w-80 shrink-0 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] flex flex-col max-h-[75vh] xl:max-h-[calc(100vh-180px)] overflow-hidden shadow-md"
    >
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-surface-2)]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--primary-hover)] shrink-0" />
          <span className="text-sm font-bold text-[var(--text-primary)] truncate">AI Asistent</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setApiKeyDraft(effectiveKey);
              setShowKeyInput((v) => !v);
            }}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            title="Nastavení API klíče"
            aria-label="Nastavení Gemini API klíče"
          >
            <Key className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            aria-label="Zavřít AI Asistenta"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showKeyInput && (
        <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">Gemini API klíč</label>
          <div className="flex gap-1.5">
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="AIza..."
              className="input-field text-xs py-1 px-2 flex-1"
            />
            <button
              type="button"
              onClick={handleSaveKey}
              disabled={!isHydrated}
              className="btn-primary px-2.5 py-1 text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
          <select
            value={selectedModel}
            onChange={(e) => {
              setSelectedModel(e.target.value);
              saveGeminiSettings({ apiKey: effectiveKey, model: e.target.value });
            }}
            className="input-field text-xs py-1 px-2 w-full"
          >
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-[220px]">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex gap-2 text-xs leading-relaxed ${
              m.role === 'user' ? 'justify-end' : 'justify-start'
            }`}
          >
            {m.role === 'assistant' && (
              <Bot className="w-4 h-4 text-[var(--primary-hover)] shrink-0 mt-1" />
            )}
            <div
              className={`rounded-xl px-3 py-2 max-w-[85%] whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary-hover)]" />
            <span>Generuji odpověď...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex items-center gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Napište instrukci pro AI..."
          className="input-field text-xs py-1.5 px-2.5 flex-1"
        />
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="btn-primary p-2 disabled:opacity-40 cursor-pointer"
          aria-label="Odeslat zprávu AI"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};
