import React, { Suspense, lazy, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  Sparkles,
  Key,
  Cpu,
  BookOpen,
  Presentation,
  FileText,
  HelpCircle,
  ArrowRight,
  ExternalLink,
  Save,
  Settings,
} from 'lucide-react';
import { aiManager } from './AiManager';
import { AiProviderId } from './types';
import { CURRICULUM_CLASSES, CurriculumClassInfo } from '../curriculum/thematicPlans';
const CurriculumSelectorModal = lazy(() =>
  import('../curriculum/CurriculumSelectorModal').then((m) => ({ default: m.CurriculumSelectorModal }))
);
import { prepareMaterialImport } from '../ingest/prepareMaterialImport';
import { useMaterialActions } from '../../core/state/materialContext';
import type { MaterialState } from '../../core/state/materialReducer';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { fireConfetti } from '../../shared/ui/confetti';
import { useNotifications } from '../../shared/ui/notifications';

interface AiStudioProps {
  onMaterialsGenerated: () => void;
  onCreateWorkspace?: (material: MaterialState) => void | Promise<void>;
}

export const AiStudio: React.FC<AiStudioProps> = ({
  onMaterialsGenerated,
  onCreateWorkspace,
}) => {
  const notifications = useNotifications();
  const { replaceMaterial } = useMaterialActions();
  const inRouter = useInRouterContext();

  const isHydrated = useSettingsStore((s) => s.isHydrated);
  const storeAi = useSettingsStore((s) => s.settings.ai);
  const [localFallbackSettings, setLocalFallbackSettings] = useState(() => aiManager.getSettings());

  const settings = isHydrated
    ? {
        activeProvider: storeAi.activeProvider,
        keys: {
          gemini: storeAi.providers.gemini.apiKey,
          openai: storeAi.providers.openai.apiKey,
          claude: storeAi.providers.claude.apiKey,
        },
        ollamaBaseUrl: storeAi.providers.ollama.baseUrl,
        models: {
          gemini: storeAi.providers.gemini.model,
          openai: storeAi.providers.openai.model,
          claude: storeAi.providers.claude.model,
          ollama: storeAi.providers.ollama.model,
        },
      }
    : localFallbackSettings;

  const activeProviderId = settings.activeProvider;
  const [draftApiKey, setDraftApiKey] = useState<{ provider: AiProviderId; value: string } | null>(
    null
  );
  const [draftOllamaUrl, setDraftOllamaUrl] = useState<string | null>(null);

  const apiKeyInput =
    draftApiKey && draftApiKey.provider === activeProviderId
      ? draftApiKey.value
      : settings.keys[activeProviderId as keyof typeof settings.keys] || '';
  const ollamaUrlInput = draftOllamaUrl ?? (settings.ollamaBaseUrl || 'http://localhost:11434');

  // Generation state
  const [selectedClass, setSelectedClass] = useState<'2Op' | '3Op' | '4Op' | '4Ky'>('2Op');
  const [topicInput, setTopicInput] = useState('Vytváření podsítí pomocí VLSM a CIDR notace');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState<string | null>(null);
  const [isCurriculumModalOpen, setIsCurriculumModalOpen] = useState(false);

  const activeProvider = aiManager.getProvider(activeProviderId);
  const availableModels = activeProvider.getAvailableModels();
  const activeModel =
    settings.models[activeProviderId as keyof typeof settings.models] || activeProvider.defaultModel;

  const handleProviderChange = (newId: AiProviderId) => {
    setDraftApiKey(null);
    aiManager.saveSettings({ activeProvider: newId });
    if (!isHydrated) {
      setLocalFallbackSettings(aiManager.getSettings());
    }
  };

  const handleSaveSettings = () => {
    const updatedKeys = { ...settings.keys, [activeProviderId]: apiKeyInput.trim() };
    const updated = {
      activeProvider: activeProviderId,
      keys: updatedKeys,
      ollamaBaseUrl: ollamaUrlInput.trim(),
    };
    aiManager.saveSettings(updated);
    setDraftApiKey(null);
    setDraftOllamaUrl(null);
    if (!isHydrated) {
      setLocalFallbackSettings(aiManager.getSettings());
    }
    notifications.success(`Nastavení pro ${activeProvider.name} bylo uloženo!`);
  };

  const handleModelChange = (modelId: string) => {
    const updatedModels = { ...settings.models, [activeProviderId]: modelId };
    aiManager.saveSettings({ models: updatedModels });
    if (!isHydrated) {
      setLocalFallbackSettings(aiManager.getSettings());
    }
  };

  const handleCurriculumTopicSelect = (topic: string, classInfo: CurriculumClassInfo) => {
    setSelectedClass(classInfo.code);
    setTopicInput(topic);
    notifications.info(`Vybráno téma: ${topic} (${classInfo.label})`);
  };

  const handleGenerate = async () => {
    if (!topicInput.trim()) {
      notifications.error('Zadejte prosím téma výuky.');
      return;
    }

    const currentKey =
      activeProviderId === 'ollama'
        ? 'not-needed'
        : apiKeyInput.trim() || settings.keys[activeProviderId as keyof typeof settings.keys];
    if (!currentKey && activeProviderId !== 'ollama') {
      notifications.error(`Zadejte prosím API klíč pro ${activeProvider.name}.`);
      return;
    }

    setIsGenerating(true);
    setGenerationStep('Připravuji didaktický prompt a kontaktuji AI...');

    try {
      const classInfo = CURRICULUM_CLASSES[selectedClass];
      const prompt = `Předmět: ${classInfo.subjectTitle}
Ročník / Třída: ${classInfo.label}
Téma: ${topicInput.trim()}
${additionalInstructions ? `Doplňující pokyny pedagoga: ${additionalInstructions.trim()}` : ''}

Požadavky na obsah:
1. Prezentace: 8 až 12 snímků s teoretickým výkladem, terminálovými ukázkami a síťovým diagramem (Mermaid).
2. Výpisky pro studenty: shrnutí na 1-2 normostrany s výukovými cíli a callout boxy.
3. Banka testových otázek: 5 až 8 otázek různých typů (výběr jedné, výběr více, pravda/nepravda, krátká odpověď, otevřená otázka).`;

      setGenerationStep(`Generuji výukové materiály pomocí ${activeProvider.name} (${activeModel})...`);

      const bundle = await aiManager.generateMaterial(
        prompt,
        {
          targetClass: selectedClass,
          subjectTitle: classInfo.subjectTitle,
          topic: topicInput.trim(),
        },
        {
          apiKey: apiKeyInput.trim(),
          model: activeModel,
          baseUrl: ollamaUrlInput.trim(),
        }
      );

      setGenerationStep('Validuji schéma a inicializuji editační studio...');
      const prepared = prepareMaterialImport(bundle);
      if (!prepared.ok) {
        throw new Error(prepared.error);
      }
      if (onCreateWorkspace) {
        await onCreateWorkspace(prepared.material);
      } else {
        replaceMaterial(prepared.material);
      }

      fireConfetti();
      notifications.success(`Úspěšně vygenerováno: ${prepared.material.deck.slides.length} snímků a ${prepared.material.document.quiz_bank?.length || 0} otázek!`);
      onMaterialsGenerated();
    } catch (err) {
      notifications.error(`Chyba generování: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsGenerating(false);
      setGenerationStep(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1674bb]/10 text-[#1674bb] border border-[#1674bb]/20">
            R2: Pluggable AI Studio
          </span>
          <span className="text-xs text-[var(--text-muted)]">SPŠE Františka Křižíka</span>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Generování výukových materiálů s AI (BYOK)
        </h2>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Připojte svého oblíbeného poskytovatele umělé inteligence (Google Gemini, OpenAI GPT-4o, Anthropic Claude nebo lokální Ollama) a generujte kompletní výukové balíčky podle témat z ŠVP.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: AI Provider & BYOK Key Settings */}
        <div className="space-y-6">
          <div className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-5 shadow-sm">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#1674bb]" />
              Výběr AI Poskytovatele
            </h3>

            {/* Provider Tabs */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'gemini', label: 'Google Gemini', hint: 'Doporučeno (Free/Pro)' },
                { id: 'openai', label: 'OpenAI GPT-4o', hint: 'GPT-4o & Mini' },
                { id: 'claude', label: 'Anthropic Claude', hint: '3.5 Sonnet & Haiku' },
                { id: 'ollama', label: 'Ollama (Lokální)', hint: 'Školní modely' },
              ].map((p) => {
                const isSelected = activeProviderId === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => handleProviderChange(p.id as AiProviderId)}
                    className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#1674bb] bg-[#1674bb]/5 ring-2 ring-[#1674bb]/20'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">{p.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{p.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Model Selection */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Aktivní model:</label>
              <select
                value={activeModel}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] focus:outline-none focus:border-[#1674bb]"
              >
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.description})
                  </option>
                ))}
              </select>
            </div>

            {/* BYOK API Key Input */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              {activeProviderId === 'ollama' ? (
                <>
                  <label className="text-xs font-bold text-[var(--text-secondary)]">
                    URL adresa Ollama serveru:
                  </label>
                  <input
                    type="text"
                    value={ollamaUrlInput}
                    onChange={(e) => setDraftOllamaUrl(e.target.value)}
                    placeholder="http://localhost:11434"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)]"
                  />
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Ujistěte se, že máte spuštěný <code>ollama serve</code> a stažený vybraný model.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-[#1674bb]" />
                      Vlastní API klíč (BYOK):
                    </label>
                    {activeProviderId === 'gemini' && (
                      <a
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[#1674bb] hover:underline flex items-center gap-0.5"
                      >
                        Získat klíč zdarma <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) =>
                      setDraftApiKey({ provider: activeProviderId, value: e.target.value })
                    }
                    placeholder={`Vložte váš API klíč pro ${activeProvider.name}...`}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] focus:outline-none focus:border-[#1674bb]"
                  />
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Klíč je bezpečně uložen pouze v lokálním úložišti vašeho prohlížeče.
                  </p>
                </>
              )}

              <button
                onClick={handleSaveSettings}
                className="btn-secondary w-full py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer mt-2"
              >
                <Save className="w-3.5 h-3.5" /> Uložit nastavení do prohlížeče
              </button>
              {inRouter && (
                <Link
                  to="/settings"
                  className="text-[11px] text-[#1674bb] hover:underline flex items-center justify-center gap-1 pt-1"
                >
                  <Settings className="w-3 h-3" /> Spravovat všechny AI klíče a profil v Nastavení
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Right 2 Columns: Curriculum Generator Form */}
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#1674bb]" />
                Zadání tématu pro generování
              </h3>
              <button
                onClick={() => setIsCurriculumModalOpen(true)}
                className="btn-secondary px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#1674bb]" />
                Vybrat z témat ŠVP SPŠE
              </button>
            </div>

            {/* Class / Grade Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Cílová třída a předmět:</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['2Op', '3Op', '4Op', '4Ky'] as const).map((code) => {
                  const cls = CURRICULUM_CLASSES[code];
                  const isSelected = selectedClass === code;
                  return (
                    <button
                      key={code}
                      onClick={() => setSelectedClass(code)}
                      className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#1674bb] bg-[#1674bb]/10 text-[#1674bb] font-bold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="text-xs">{cls.label}</div>
                      <div className="text-[11px] truncate mt-0.5">{cls.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Topic Input */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Název výukového tématu:</label>
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="Např. Konfigurace OSPF v RouterOS, Zásady skupiny v Active Directory..."
                className="w-full px-4 py-2.5 text-sm rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] focus:outline-none focus:border-[#1674bb]"
              />
            </div>

            {/* Additional Custom Instructions */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]">
                Doplňující pokyny pro AI (volitelné):
              </label>
              <textarea
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                rows={3}
                placeholder="Např. Zaměř se na rozdíl mezi statickým a dynamickým směrováním. Zahrň příklady z Cisco Packet Traceru. Přidej maturitní otázku..."
                className="w-full p-3 text-xs rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] focus:outline-none focus:border-[#1674bb]"
              />
            </div>

            {/* Generated Deliverables Checklist */}
            <div className="p-4 rounded-xl bg-[#1674bb]/5 border border-[#1674bb]/20 space-y-2">
              <div className="text-xs font-bold text-[#1674bb]">Balíček automaticky vygeneruje:</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center gap-2">
                  <Presentation className="w-4 h-4 text-[#1674bb]" /> Prezentace (8–12 slajdů)
                </div>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-500" /> Výpisky pro samostudium
                </div>
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-purple-500" /> Test (5 typů otázek)
                </div>
              </div>
            </div>

            {/* Action Button & Status */}
            <div className="pt-2">
              <button
                onClick={handleGenerate}
                disabled={isGenerating || !topicInput.trim()}
                className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#1674bb]/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGenerating ? (
                  <>
                    <Sparkles className="w-5 h-5 animate-spin" />
                    <span>{generationStep || 'Probíhá generování...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>Vygenerovat materiály pomocí {activeProvider.name}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Curriculum Selector Modal */}
      <Suspense fallback={null}>
        <CurriculumSelectorModal
          isOpen={isCurriculumModalOpen}
          onClose={() => setIsCurriculumModalOpen(false)}
          selectedClass={selectedClass}
          onSelectTopic={handleCurriculumTopicSelect}
        />
      </Suspense>
    </div>
  );
};
