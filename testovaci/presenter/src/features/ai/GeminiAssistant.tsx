import React, { useState, useRef, useEffect } from 'react';
import { Bot, Sparkles, X, Send, MessageSquare, Loader2, Maximize2, Minimize2, Key, Check } from 'lucide-react';
import { generateWithGemini, GEMINI_MODELS, DEFAULT_GEMINI_MODEL, loadGeminiSettings, saveGeminiSettings } from './geminiBridge';
import { useDeck, useMaterialActions } from '../../core/state/materialContext';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { useNotifications } from '../../shared/ui/notifications';
import { Slide } from '../../core/types/presentation';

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
      // Ignorovat a zkusit další strategii
    }
    return null;
  };

  // 1. Zkusit najít blok ```json ... ``` nebo ``` ... ```
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (codeBlockMatch) {
    const res = tryParse(codeBlockMatch[1]);
    if (res) return { payload: res, message: (typeof res.message === 'string' ? res.message : '') || text };
  }

  // 2. Zkusit najít první '{' a poslední '}'
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.slice(firstBrace, lastBrace + 1);
    const res = tryParse(candidate);
    if (res) return { payload: res, message: (typeof res.message === 'string' ? res.message : '') || text };
  }

  // 3. Odpověď bez JSONu — vrátit očištěný text
  const cleanText = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  return { payload: null, message: cleanText || text };
}

export const GeminiAssistant: React.FC<{ activeSlideIndex?: number, activeSlide?: Slide }> = ({ activeSlideIndex, activeSlide }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<{role: 'user' | 'assistant', text: string}[]>([
    { role: 'assistant', text: 'Ahoj! Jsem tvůj Gemini AI asistent. Můžu ti upravit prezentaci, vytvořit nové snímky, vyhledat obrázky, nebo navrhnout diagram. Napiš, co potřebuješ!' }
  ]);
  const [isLoading, setIsLoading] = useState(false);

  const isHydrated = useSettingsStore((s) => s.isHydrated);
  const storeGemini = useSettingsStore((s) => s.settings.ai.providers.gemini);
  const [fallbackGemini, setFallbackGemini] = useState(() => loadGeminiSettings());
  const effectiveGemini = isHydrated ? storeGemini : fallbackGemini;

  const [draftKey, setDraftKey] = useState<string | null>(null);
  const [draftModel, setDraftModel] = useState<string | null>(null);
  const apiKeyInput = draftKey ?? effectiveGemini.apiKey;
  const modelName = draftModel ?? (effectiveGemini.model || DEFAULT_GEMINI_MODEL);
  const hasApiKey = Boolean(effectiveGemini.apiKey.trim());
  const [showKeyConfig, setShowKeyConfig] = useState(false);

  const deck = useDeck();
  const { updateDeck } = useMaterialActions();
  const notifications = useNotifications();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, showKeyConfig]);

  const handleSaveApiKey = () => {
    const cleanKey = apiKeyInput.trim();
    saveGeminiSettings({ apiKey: cleanKey, model: modelName });
    setDraftKey(null);
    setDraftModel(null);
    if (!isHydrated) {
      setFallbackGemini({ apiKey: cleanKey, model: modelName });
    }
    setShowKeyConfig(false);
    if (cleanKey) {
      notifications.success('API klíč Gemini byl úspěšně uložen.');
    } else {
      notifications.info('API klíč byl vymazán.');
    }
  };

  const handleSend = async () => {
    if (!query.trim()) return;
    const settings = loadGeminiSettings();
    const activeApiKey = settings.apiKey.trim();
    if (!activeApiKey) {
      setShowKeyConfig(true);
      notifications.error('Nejprve vložte svůj Gemini API klíč.');
      return;
    }

    const userMessage = query.trim();
    setQuery('');
    setMessages(prev => [...prev, { role: 'user', text: userMessage }]);
    setIsLoading(true);

    try {
      const systemInstruction = `Jsi expertní učitelský asistent pro střední školu (SPŠE). Pomáháš tvořit a upravovat interaktivní výukové prezentace.
      Tvá odpověď musí VŽDY obsahovat PLATNÝ JSON uvnitř bloku \`\`\`json ... \`\`\`. 
      Tento JSON musí obsahovat pole:
      - "message": (string) Odpověď pro učitele, co jsi udělal nebo zjistil.
      - "action": (string) Jedna z hodnot: "update_deck", "add_slide", "update_active_slide", "none".
      - "deck_updates": (object) Pokud je action="update_deck", použij toto pro úpravu globálních dat (title, subject).
      - "new_slide": (object) Pokud je action="add_slide", vytvoř nový snímek. Povolené typy (vlastnost "type"): "theory", "blocks", "code_walkthrough", "terminal_output", "network_topology", "table", "image", "embed".
        Struktura obsahu (pole "content") podle typu:
        - "theory" -> {"bullet_points": ["odrážka 1", "odrážka 2"]}
        - "terminal_output" -> {"terminal": {"command": "příkaz", "output": "výstup"}}
        - "code_walkthrough" -> {"code": {"language": "bash/python...", "snippet": "kód"}}
        - "blocks" -> {"blocks": [{"title": "...", "text": "...", "icon": "🚀"}], "blocks_style": "grid"} (volitelně "list" nebo "timeline")
        - "network_topology" -> {"mermaid_diagram": "graph LR..."}
        - "table" -> {"table": {"headers": ["sloupec 1"], "rows": [["hodnota 1"]]}}
        - "image" -> {"images": [{"url": "URL obrázku doložená zdrojem nebo zadaná učitelem", "caption": "popisek"}]} (URL si NIKDY nevymýšlej; bez doložené URL typ "image" nepoužívej)
        - "embed" -> {"embed": {"url": "https://..."}}
      - "updated_slide": (object) Pokud je action="update_active_slide", vrať kompletní upravenou podobu aktuálního snímku. (můžeš např. změnit blocks_style na "timeline" nebo "list")
      Aktuální stav prezentace: ${JSON.stringify({ title: deck.title, subject: deck.subject, slideCount: deck.slides.length })}.
      ${activeSlide ? `Aktuálně si učitel prohlíží snímek (index ${activeSlideIndex}): ${JSON.stringify(activeSlide)}.` : ''}
      DŮLEŽITÉ: NIKDY nepoužívej formátování Markdown (jako jsou hvězdičky **tučně**) uvnitř hodnot textů, nadpisů a odrážek v JSONu. Aplikace to neumí vykreslit a hvězdičky by se zobrazily.
      PEDAGOGIKA (revidovaná Bloomova taxonomie, studenti SPŠE 16–19 let): Netvoř čistě definiční stěny odrážek. Ke každému novému výkladovému snímku přidej aktivizační prvek – odrážku s otázkou k predikci výstupu, hledání chyby nebo volbě řešení, případně praktický úkol. Výukové cíle a zadání formuluj aktivním pozorovatelným slovesem (implementuje, diagnostikuje, porovná, navrhne); nikdy nepoužívej „ví“, „zná“, „rozumí“, „pochopí“, „orientuje se“, „seznámí se“. Pole "teacher_notes" vyplň ve tvaru: "Čas: X min | Otázka pro třídu: … | Častá chyba: … | Vzorová odpověď: …".`;

      const res = await generateWithGemini({
        apiKey: activeApiKey,
        model: modelName,
        prompt: userMessage,
        systemInstruction,
      });

      if (!res.ok || !res.text) {
        throw new Error(res.error || 'Gemini nevrátil žádnou odpověď.');
      }

      if (res.model && res.model !== modelName) {
        notifications.success(`Kapacita modelu ${modelName} byla vyčerpána, úspěšně použit náhradní model ${res.model}.`);
      }

      const { payload, message } = parseAssistantOutput(res.text);
      let assistantMessage = message;

      if (payload) {
        try {
          if (payload.action === 'add_slide' && payload.new_slide && typeof payload.new_slide === 'object') {
            const rawSlide = payload.new_slide;
            const newSlide: Slide = {
              id: `slide-${Date.now()}`,
              title: typeof rawSlide.title === 'string' ? rawSlide.title : 'Nový snímek',
              type: typeof rawSlide.type === 'string' ? (rawSlide.type as Slide['type']) : 'theory',
              content: (rawSlide.content && typeof rawSlide.content === 'object' ? rawSlide.content : {}) as Slide['content'],
              ...(typeof rawSlide.teacher_notes === 'string' && rawSlide.teacher_notes.trim() ? { teacher_notes: rawSlide.teacher_notes } : {}),
            };
            updateDeck(prev => ({
              ...prev,
              slides: [...prev.slides, newSlide]
            }));
            assistantMessage += '\n(Byl přidán nový snímek)';
          } else if (payload.action === 'update_deck' && payload.deck_updates && typeof payload.deck_updates === 'object') {
            const deckUpdates = payload.deck_updates;
            updateDeck(prev => ({ ...prev, ...deckUpdates }));
            assistantMessage += '\n(Nastavení prezentace bylo upraveno)';
          } else if (payload.action === 'update_active_slide' && payload.updated_slide && typeof payload.updated_slide === 'object' && activeSlideIndex !== undefined) {
            const updatedSlide = payload.updated_slide;
            updateDeck(prev => {
              const newSlides = [...prev.slides];
              newSlides[activeSlideIndex] = { ...newSlides[activeSlideIndex], ...updatedSlide };
              return { ...prev, slides: newSlides };
            });
            assistantMessage += '\n(Aktuální snímek byl upraven)';
          }
        } catch (e) {
          console.error("Failed to execute Gemini action", e);
        }
      }

      setMessages(prev => [...prev, { role: 'assistant', text: assistantMessage }]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages(prev => [...prev, { role: 'assistant', text: `Chyba API: ${msg}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <button 
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 p-4 rounded-full shadow-[0_0_20px_rgba(59,130,246,0.5)] bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 text-white hover:scale-110 hover:shadow-[0_0_30px_rgba(139,92,246,0.6)] transition-all z-50 flex items-center justify-center group"
        title="Otevřít Gemini AI asistenta"
      >
        <Sparkles className="w-7 h-7 group-hover:rotate-12 transition-transform" />
      </button>
    );
  }

  return (
    <div className={`fixed bottom-6 right-6 flex flex-col shadow-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-2xl overflow-hidden z-50 transition-all duration-200 ${isExpanded ? 'w-[600px] h-[80vh]' : 'w-[380px] h-[550px]'}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-3.5 bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 text-[var(--accent-cyan)]">
          <Bot className="w-5 h-5" />
          <h3 className="font-bold text-sm text-[var(--text-primary)]">GeminiAI Asistent</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowKeyConfig(!showKeyConfig)}
            title={hasApiKey ? 'Změnit Gemini API klíč' : 'Vložit Gemini API klíč'}
            className={`p-1 rounded transition-colors ${hasApiKey ? 'text-[var(--text-muted)] hover:text-[var(--text-primary)]' : 'text-amber-400 bg-amber-400/10'}`}
          >
            <Key className="w-4 h-4" />
          </button>
          <select 
            value={modelName} 
            onChange={(e) => {
              const nextModel = e.target.value;
              setDraftModel(nextModel);
              saveGeminiSettings({ apiKey: effectiveGemini.apiKey, model: nextModel });
            }}
            className="text-[10px] bg-[var(--bg-main)] text-[var(--text-primary)] border border-[var(--border-default)] rounded px-1.5 py-0.5 outline-none"
          >
            {GEMINI_MODELS.map(m => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
          <div className="flex items-center gap-1 text-[var(--text-muted)] border-l border-[var(--border-subtle)] pl-2">
            <button onClick={() => setIsExpanded(!isExpanded)} className="p-1 hover:text-[var(--text-primary)] rounded">
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button onClick={() => setIsOpen(false)} className="p-1 hover:text-[var(--text-primary)] rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* API Key Banner / Config */}
      {(showKeyConfig || !hasApiKey) && (
        <div className="p-3 bg-amber-500/10 border-b border-amber-500/20 text-xs">
          <div className="flex items-center justify-between font-semibold text-amber-300 mb-1.5">
            <span className="flex items-center gap-1.5"><Key className="w-3.5 h-3.5" /> Nastavení Gemini API klíče</span>
            {hasApiKey && (
              <button onClick={() => setShowKeyConfig(false)} className="text-[var(--text-muted)] hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-[var(--text-muted)] mb-2">
            Získejte bezplatný klíč na{' '}
            <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="underline text-[var(--accent-cyan)]">
              Google AI Studio
            </a>.
          </p>
          <div className="flex gap-1.5">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="Vložte AIzaSy..."
              className="flex-1 bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-lg px-2.5 py-1 text-xs outline-none focus:border-[var(--accent-cyan)] font-mono"
            />
            <button
              onClick={handleSaveApiKey}
              className="px-2.5 py-1 bg-[var(--accent-cyan)] text-[var(--bg-main)] font-semibold rounded-lg hover:bg-opacity-90 transition-colors flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Uložit
            </button>
          </div>
        </div>
      )}

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[var(--bg-main)]">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.role === 'user' ? 'bg-[var(--primary)] text-white' : 'bg-[var(--accent-cyan-highlight)] text-[var(--accent-cyan)]'}`}>
              {msg.role === 'user' ? <MessageSquare className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            </div>
            <div className={`p-3 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${msg.role === 'user' ? 'bg-[var(--primary)] text-white rounded-tr-none' : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-tl-none'}`}>
              {msg.text}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-3 max-w-[85%]">
            <div className="w-8 h-8 rounded-full bg-[var(--accent-cyan-highlight)] text-[var(--accent-cyan)] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="p-3 rounded-2xl text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] rounded-tl-none flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Gemini přemýšlí...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 bg-[var(--bg-surface-2)] border-t border-[var(--border-subtle)]">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Napiš, co chceš upravit nebo přidat..."
            className="flex-1 bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[var(--accent-cyan)] transition-colors"
            disabled={isLoading}
          />
          <button 
            onClick={handleSend}
            disabled={isLoading || !query.trim()}
            className="w-10 h-10 rounded-xl bg-[var(--accent-cyan)] text-[var(--bg-main)] flex items-center justify-center disabled:opacity-50 hover:bg-opacity-90 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
