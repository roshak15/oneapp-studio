import React, { useState } from 'react';
import { 
  Plus, 
  Trash2, 
  Code, 
  Terminal, 
  FileText, 
  GraduationCap, 
  BarChart3, 
  HelpCircle, 
  Layers, 
  ArrowUp, 
  ArrowDown, 
  RefreshCw,
  Info,
  Table,
  Sliders,
  Braces,
  Sparkles,
  PanelLeft,
} from 'lucide-react';
import { StudyDocument, DocumentSection, ReviewQuestion, CalloutBox } from '../../core/types/document';
import type { ContentBlock } from '../../core/types/content';
import { canonicalSectionToLegacy, legacySectionToCanonical } from '../../core/types/legacy';
import { ContentBlockEditorList, TableBlockEditor, TerminalBlockEditor } from './BlockEditors';
import { generateWithGemini, loadGeminiSettings, GEMINI_MODELS } from '../ai/geminiBridge';
import { EditorHeader, EditorNote } from './EditorChrome';
import { JsonWorkbench } from './JsonWorkbench';
import {
  buildDocumentPrompt,
  buildQuestionsPrompt,
  normalizeDocument,
  normalizeReviewQuestions,
  normalizeQuestions,
  reviewToQuiz,
  JsonKind,
} from '../ingest/jsonSchema';
import { fireConfetti } from '../../shared/ui/confetti';
import { createId } from '../../core/utils/ids';
import { useNotifications } from '../../shared/ui/notifications';

interface DocumentEditorProps {
  document: StudyDocument;
  onUpdateDocument: (doc: StudyDocument) => void;
  onSyncFromDeck?: () => void;
}

export const DocumentEditor: React.FC<DocumentEditorProps> = ({
  document: doc,
  onUpdateDocument,
  onSyncFromDeck
}) => {
  const notifications = useNotifications();
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [activeSubsectionIndex, setActiveSubsectionIndex] = useState<number | null>(null);
  const [editorMode, setEditorMode] = useState<'visual' | 'json' | 'questions'>('visual');
  const [jsonDraft, setJsonDraft] = useState<{ docRef: StudyDocument; text: string } | null>(null);
  const jsonString = jsonDraft?.docRef === doc ? jsonDraft.text : JSON.stringify(doc, null, 2);
  const setJsonString = (text: string) => setJsonDraft({ docRef: doc, text });
  const [isSmartFilling, setIsSmartFilling] = useState(false);
  const [sectionDrawerOpenMobile, setSectionDrawerOpenMobile] = useState(false);

  const handleAiSmartFill = async () => {
    setIsSmartFilling(true);
    try {
      const { apiKey, model } = loadGeminiSettings();
      const targetModel = model || GEMINI_MODELS[0]?.id || 'gemini-2.5-flash';
      if (!apiKey) {
        notifications.error('Chybí API klíč k modelu Gemini. Nastav si ho v konfiguraci.');
        return;
      }

      const prompt = `Jsi pedagogický asistent. Tvým úkolem je k následujícím kapitolám studijních výpisků vytvořit relevantní informační boxy (callouty), pokud dávají smysl. Nepiš boxy nutně ke všem, ale vyber ty, kde by se hodil "Varování / Pozor na chybu" (warning), "Tip z praxe" (tip) nebo "Doplňující informace" (info).
      VŮBEC NEPOUŽÍVEJ typ "Maturitní otázka" (exam), tento typ se přidává pouze ručně po výslovném schválení.
      
      Vrať POLE objektů (JSON pole). Každý objekt musí mít formát:
      {"section_id": "ID příslušné kapitoly", "callout": {"type": "tip" | "warning" | "info", "title": "Krátký výstižný nadpis", "content": "Smysluplný stručný text boxu"}}
      Pokud se pro danou kapitolu žádný box nehodí, nezařazuj ji do výstupu.

      Tady jsou kapitoly ke zhodnocení:
      ${doc.sections.map(s => `ID: ${s.id}\nNÁZEV: ${s.title}\nOBSAH: ${s.content}`).join('\n\n')}
      `;

      const result = await generateWithGemini({
        apiKey,
        model: targetModel,
        prompt,
        kind: 'markdown', // Záměrně volně, vyčteme JSON ručně
      });

      if (!result.ok || !result.text) {
        throw new Error(result.error || 'Generování selhalo');
      }

      const jsonMatch = result.text.match(/```json\s*(\[[\s\S]*?\])\s*```/) || result.text.match(/(\[[\s\S]*?\])/);
      if (!jsonMatch) {
        throw new Error('AI nevrátila JSON ve správném formátu.');
      }

      const updates: { section_id: string; callout: CalloutBox }[] = JSON.parse(jsonMatch[1]);
      
      if (!updates || updates.length === 0) {
        notifications.success('AI neuznala za nutné doplnit žádný box.');
        return;
      }

      let appliedCount = 0;
      const validTypes = new Set(['tip', 'warning', 'info']);
      const newSections = doc.sections.map(sec => {
        const update = updates.find(u => u.section_id === sec.id);
        if (update?.callout && typeof update.callout === 'object' && validTypes.has(update.callout.type)) {
          appliedCount++;
          return {
            ...sec,
            callout: {
              type: update.callout.type as 'tip' | 'warning' | 'info',
              title: String(update.callout.title || 'Poznámka'),
              content: String(update.callout.content || ''),
            }
          };
        }
        return sec;
      });

      if (appliedCount > 0) {
        const newDoc = { ...doc, sections: newSections };
        onUpdateDocument(newDoc);
        notifications.success(`AI automaticky doplnila ${appliedCount} boxů.`);
      } else {
        notifications.info('AI nenalezla žádné shodné kapitoly pro doplnění.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Chyba při komunikaci s AI.';
      notifications.error(msg);
    } finally {
      setIsSmartFilling(false);
    }
  };

  const safeSectionIndex = doc.sections.length > 0
    ? Math.min(Math.max(0, activeSectionIndex), doc.sections.length - 1)
    : 0;
  const rootSection = doc.sections[safeSectionIndex] || doc.sections[0];
  const rootSubsections = Array.isArray(rootSection?.subsections) ? rootSection.subsections : [];
  const safeSubsectionIndex =
    activeSubsectionIndex !== null &&
    activeSubsectionIndex >= 0 &&
    activeSubsectionIndex < rootSubsections.length
      ? activeSubsectionIndex
      : null;
  const activeSection =
    safeSubsectionIndex !== null ? rootSubsections[safeSubsectionIndex] : rootSection;

  const updateActiveSection = (updatedFields: Partial<DocumentSection>) => {
    const newSections = [...doc.sections];
    const targetRoot = newSections[safeSectionIndex];
    if (!targetRoot) return;

    if (safeSubsectionIndex !== null) {
      const subs = Array.isArray(targetRoot.subsections) ? [...targetRoot.subsections] : [];
      if (!subs[safeSubsectionIndex]) return;
      subs[safeSubsectionIndex] = {
        ...subs[safeSubsectionIndex],
        ...updatedFields,
      };
      newSections[safeSectionIndex] = {
        ...targetRoot,
        subsections: subs,
      };
    } else {
      newSections[safeSectionIndex] = {
        ...targetRoot,
        ...updatedFields,
      };
    }

    const newDoc = { ...doc, sections: newSections };
    onUpdateDocument(newDoc);
  };

  const handleAddSection = () => {
    const newSection: DocumentSection = {
      id: createId('sec'),
      title: `${doc.sections.length + 1}. Nová kapitola výpisků`,
      level: 1,
      content: 'Zde zadejte podrobný výkladový text probírané látky...',
      bullet_points: ['První klíčový bod k zapamatování.', 'Druhý technický detail.'],
      callout: {
        type: 'tip',
        title: 'Praktická poznámka',
        content: 'Doplňující kontext nebo doporučení k výuce.'
      }
    };

    const newDoc = { ...doc, sections: [...doc.sections, newSection] };
    onUpdateDocument(newDoc);
    setActiveSectionIndex(doc.sections.length);
    setActiveSubsectionIndex(null);
    setJsonString(JSON.stringify(newDoc, null, 2));
    fireConfetti({ particleCount: 30, spread: 40, origin: { y: 0.7 } });
  };

  const handleAddSubsection = () => {
    if (!rootSection) return;
    const existingSubs = Array.isArray(rootSection.subsections) ? rootSection.subsections : [];
    const usesBlocks = Array.isArray(rootSection.blocks);
    const newSub: DocumentSection = {
      id: createId('sec'),
      title: `Nová podkapitola (${existingSubs.length + 1})`,
      level: 3,
      content: usesBlocks ? '' : 'Podrobnosti k podkapitole...',
      ...(usesBlocks
        ? {
            blocks: [
              {
                id: createId('blk'),
                kind: 'markdown_prose',
                markdown: 'Podrobnosti k podkapitole...',
              },
            ],
          }
        : {}),
    };
    const nextSubs = [...existingSubs, newSub];
    const newSections = [...doc.sections];
    newSections[safeSectionIndex] = {
      ...rootSection,
      subsections: nextSubs,
    };
    const newDoc = { ...doc, sections: newSections };
    onUpdateDocument(newDoc);
    setActiveSubsectionIndex(nextSubs.length - 1);
    setJsonString(JSON.stringify(newDoc, null, 2));
  };

  const handleDeleteSection = (index: number) => {
    if (safeSubsectionIndex !== null && rootSection) {
      const subs = Array.isArray(rootSection.subsections) ? rootSection.subsections : [];
      const nextSubs = subs.filter((_, i) => i !== safeSubsectionIndex);
      const newSections = [...doc.sections];
      newSections[safeSectionIndex] = {
        ...rootSection,
        ...(nextSubs.length > 0 ? { subsections: nextSubs } : { subsections: undefined }),
      };
      const newDoc = { ...doc, sections: newSections };
      onUpdateDocument(newDoc);
      setActiveSubsectionIndex(nextSubs.length > 0 ? Math.max(0, safeSubsectionIndex - 1) : null);
      setJsonString(JSON.stringify(newDoc, null, 2));
      return;
    }

    if (doc.sections.length <= 1) {
      notifications.error('Dokument musí obsahovat alespoň jednu kapitolu.');
      return;
    }
    const newSections = doc.sections.filter((_, i) => i !== index);
    const newDoc = { ...doc, sections: newSections };
    onUpdateDocument(newDoc);
    setActiveSectionIndex(Math.max(0, index - 1));
    setActiveSubsectionIndex(null);
    setJsonString(JSON.stringify(newDoc, null, 2));
  };

  const handleMoveSection = (index: number, direction: 'up' | 'down') => {
    if (safeSubsectionIndex !== null && rootSection) {
      const subs = Array.isArray(rootSection.subsections) ? [...rootSection.subsections] : [];
      const targetSubIndex = direction === 'up' ? safeSubsectionIndex - 1 : safeSubsectionIndex + 1;
      if (targetSubIndex < 0 || targetSubIndex >= subs.length) return;
      const tmp = subs[safeSubsectionIndex];
      subs[safeSubsectionIndex] = subs[targetSubIndex];
      subs[targetSubIndex] = tmp;
      const newSections = [...doc.sections];
      newSections[safeSectionIndex] = {
        ...rootSection,
        subsections: subs,
      };
      const newDoc = { ...doc, sections: newSections };
      onUpdateDocument(newDoc);
      setActiveSubsectionIndex(targetSubIndex);
      setJsonString(JSON.stringify(newDoc, null, 2));
      return;
    }

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= doc.sections.length) return;

    const newSections = [...doc.sections];
    const temp = newSections[index];
    newSections[index] = newSections[targetIndex];
    newSections[targetIndex] = temp;

    const newDoc = { ...doc, sections: newSections };
    onUpdateDocument(newDoc);
    setActiveSectionIndex(targetIndex);
    setJsonString(JSON.stringify(newDoc, null, 2));
  };

  const applyDocumentJson = (parsed: unknown, kind: JsonKind, merge = false) => {
    if (kind === 'deck') {
      return {
        ok: false,
        message:
          'Tohle je JSON prezentace — patří do záložky „Prezentace“. Odtud pak použij „Načíst ze snímků“.',
      };
    }
    if (kind === 'questions') {
      const rq = normalizeReviewQuestions(parsed);
      const qb = normalizeQuestions(parsed);
      if (rq.length === 0 && qb.length === 0) {
        return { ok: false, message: 'V JSONu jsem nenašel žádné otázky.' };
      }
      const newDoc = {
        ...doc,
        review_questions: rq.length ? rq : doc.review_questions,
        quiz_bank: qb.length ? qb : doc.quiz_bank,
      };
      onUpdateDocument(newDoc);
      setJsonString(JSON.stringify(newDoc, null, 2));
      return {
        ok: true,
        message: `Načteno ${rq.length} kontrolních otázek a ${qb.length} testových úloh.`,
      };
    }
    if (kind !== 'document' && kind !== 'bundle') {
      return { ok: false, message: 'Chybí pole "sections" — nepoznávám strukturu výpisků.' };
    }
    const parsedDoc = normalizeDocument(parsed, doc);
    const newDoc = merge
      ? { ...doc, sections: [...doc.sections, ...parsedDoc.sections] }
      : parsedDoc;
    onUpdateDocument(newDoc);
    setJsonString(JSON.stringify(newDoc, null, 2));
    fireConfetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } });
    return {
      ok: true,
      message: merge
        ? `Přidáno ${parsedDoc.sections.length} kapitol — dokument jich má nyní ${newDoc.sections.length}.`
        : `Načteno ${newDoc.sections.length} kapitol výpisků.`,
    };
  };

  const handleSendReviewToQuizBank = () => {
    const rq = doc.review_questions || [];
    if (rq.length === 0) {
      notifications.error('Nejsou žádné kontrolní otázky k převodu.');
      return;
    }
    const currentBank = doc.quiz_bank || [];
    const existingTexts = new Set(currentBank.map(q => q.text.trim().toLowerCase()));
    const converted = reviewToQuiz(rq);
    const newItems = converted.filter(q => !existingTexts.has(q.text.trim().toLowerCase()));
    if (newItems.length === 0) {
      notifications.info('Všechny kontrolní otázky již v Bance úloh existují.');
      return;
    }
    const newDoc = {
      ...doc,
      quiz_bank: [...currentBank, ...newItems],
    };
    onUpdateDocument(newDoc);
    notifications.success(
      `Do Banky úloh přidáno ${newItems.length} nových otázek.`
    );
  };

  const docSlug = (doc.title || 'vypisky')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  return (
    <div className="h-full flex flex-col panel overflow-hidden">
      <EditorHeader
        icon={<FileText className="w-4 h-4" />}
        title="Editor výpisků a skript"
        meta={`${doc.sections.length} kapitol`}
        modes={[
          { key: 'visual', label: 'Vizuální', icon: <Sliders className="w-3.5 h-3.5" /> },
          {
            key: 'questions',
            label: `Kontrolní otázky (${doc.review_questions?.length || 0})`,
            icon: <HelpCircle className="w-3.5 h-3.5" />,
          },
          { key: 'json', label: 'JSON', icon: <Braces className="w-3.5 h-3.5" /> },
        ]}
        activeMode={editorMode}
        onModeChange={(k) => {
          setEditorMode(k as 'visual' | 'json' | 'questions');
          if (k === 'json') setJsonString(JSON.stringify(doc, null, 2));
        }}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={handleAiSmartFill}
              disabled={isSmartFilling}
              className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-xs cursor-pointer"
              title="Automaticky doplní chybějící boxy/tipy do kapitol z kontextu."
            >
              <Sparkles className="w-3 h-3 text-[var(--primary)]" />
              {isSmartFilling ? 'AI pracuje...' : 'AI Smart-Fill Boxy'}
            </button>
            {onSyncFromDeck && (
              <button
                onClick={onSyncFromDeck}
                className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-xs"
                title="Převést aktuální snímky prezentace na výpisky"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Načíst ze snímků
              </button>
            )}
          </div>
        }
      />

      {/* Editor Body */}
      {editorMode === 'visual' ? (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          <div className="md:hidden px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-surface-2)]">
            <button
              type="button"
              onClick={() => setSectionDrawerOpenMobile((v) => !v)}
              className="btn-secondary px-2.5 py-1 text-xs flex items-center gap-1.5"
              aria-expanded={sectionDrawerOpenMobile}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              {sectionDrawerOpenMobile ? 'Skrýt kapitoly' : `Kapitoly (${doc.sections.length})`}
            </button>
            <button
              type="button"
              onClick={handleAddSection}
              className="btn-primary p-1.5 text-xs flex items-center gap-1"
              title="Přidat novou kapitolu"
            >
              <Plus className="w-3.5 h-3.5" /> Nová
            </button>
          </div>

          {/* Section List Left Bar */}
          <div
            className={`${
              sectionDrawerOpenMobile ? 'block max-h-64' : 'hidden md:block'
            } w-full md:w-56 md:max-h-none shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 overflow-y-auto space-y-2`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] tabular-nums">
                Kapitoly ({doc.sections.length})
              </span>
              <button
                onClick={handleAddSection}
                className="btn-primary p-1"
                title="Přidat novou kapitolu"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {doc.sections.map((sec, idx) => {
                const lvl = sec.level ?? 2;
                const indentClass = lvl === 3 ? 'pl-5' : lvl === 2 ? 'pl-3' : '';
                const isRootActive = idx === safeSectionIndex && safeSubsectionIndex === null;
                const subs = Array.isArray(sec.subsections) ? sec.subsections : [];
                return (
                  <React.Fragment key={sec.id || idx}>
                    <div
                      onClick={() => {
                        setActiveSectionIndex(idx);
                        setActiveSubsectionIndex(null);
                        setSectionDrawerOpenMobile(false);
                      }}
                      className={`p-2 ${indentClass} rounded-lg border text-left cursor-pointer transition-colors ${
                        isRootActive
                          ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-text-on)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--primary)]/50 hover:bg-[var(--bg-surface-2)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold truncate gap-1">
                        <span className="truncate">{sec.title}</span>
                        {lvl && (
                          <span className="text-[11px] font-mono tabular-nums opacity-70 shrink-0">H{lvl}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px]">
                        {sec.code && <Code className={`w-3 h-3 ${isRootActive ? 'text-[var(--primary-text-on)]' : 'text-[var(--primary)]'}`} />}
                        {sec.terminal && <Terminal className={`w-3 h-3 ${isRootActive ? 'text-[var(--primary-text-on)]' : 'text-[var(--success)]'}`} />}
                        {sec.chart && <BarChart3 className={`w-3 h-3 ${isRootActive ? 'text-[var(--primary-text-on)]' : 'text-[var(--warning)]'}`} />}
                        {sec.callout && <Info className={`w-3 h-3 ${isRootActive ? 'text-[var(--primary-text-on)]' : 'text-[var(--primary)]'}`} />}
                        {(sec.table || sec.blocks?.some((b) => b.kind === 'table')) && (
                          <Table className={`w-3 h-3 ${isRootActive ? 'text-[var(--primary-text-on)]' : 'text-[var(--primary)]'}`} />
                        )}
                        {sec.blocks && sec.blocks.length > 0 && (
                          <span className={`text-[11px] font-mono tabular-nums ${isRootActive ? 'opacity-80' : 'text-[var(--text-muted)]'}`}>
                            {sec.blocks.length}b
                          </span>
                        )}
                        {subs.length > 0 && (
                          <span className="text-[11px] font-mono tabular-nums opacity-75">
                            +{subs.length} H3
                          </span>
                        )}
                      </div>
                    </div>

                    {subs.map((sub, subIdx) => {
                      const isSubActive =
                        idx === safeSectionIndex && safeSubsectionIndex === subIdx;
                      return (
                        <div
                          key={sub.id || `${idx}-sub-${subIdx}`}
                          onClick={() => {
                            setActiveSectionIndex(idx);
                            setActiveSubsectionIndex(subIdx);
                            setSectionDrawerOpenMobile(false);
                          }}
                          className={`p-1.5 pl-5 ml-2 rounded-lg border text-left cursor-pointer transition-colors ${
                            isSubActive
                              ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-text-on)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--primary)]/50 hover:bg-[var(--bg-surface-2)]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-medium truncate gap-1">
                            <span className="truncate">↳ {sub.title}</span>
                            <span className="text-[11px] font-mono tabular-nums opacity-70 shrink-0">
                              H{sub.level ?? 3}
                            </span>
                          </div>
                          {sub.blocks && sub.blocks.length > 0 && (
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px]">
                              <span className={`text-[11px] font-mono tabular-nums ${isSubActive ? 'opacity-80' : 'text-[var(--text-muted)]'}`}>
                                {sub.blocks.length}b
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Section Form Details (Right Side) */}
          <div className="flex-1 min-w-0 p-4 overflow-y-auto space-y-4">
            {activeSection ? (
              <>
                {/* Section Controls Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 panel p-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleMoveSection(safeSectionIndex, 'up')}
                      disabled={
                        safeSubsectionIndex !== null
                          ? safeSubsectionIndex === 0
                          : safeSectionIndex === 0
                      }
                      className="btn-secondary p-1.5 disabled:opacity-30"
                      title="Posunout nahoru"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleMoveSection(safeSectionIndex, 'down')}
                      disabled={
                        safeSubsectionIndex !== null
                          ? safeSubsectionIndex === rootSubsections.length - 1
                          : safeSectionIndex === doc.sections.length - 1
                      }
                      className="btn-secondary p-1.5 disabled:opacity-30"
                      title="Posunout dolů"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    {safeSubsectionIndex !== null && rootSection ? (
                      <button
                        type="button"
                        onClick={() => setActiveSubsectionIndex(null)}
                        className="btn-ghost text-xs px-2 py-1"
                      >
                        ← Zpět na „{rootSection.title}“
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAddSubsection}
                        className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1"
                        title="Přidat vnořenou podkapitolu H3"
                      >
                        <Plus className="w-3 h-3" /> Podkapitola (H3)
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => handleDeleteSection(safeSectionIndex)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all bg-[var(--error-highlight)] text-[var(--error)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {safeSubsectionIndex !== null ? 'Smazat podkapitolu' : 'Smazat kapitolu'}
                  </button>
                </div>

                {/* Title Input & Level */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold mb-1">
                      Název kapitoly / podtématu
                    </label>
                    <input
                      type="text"
                      value={activeSection.title}
                      onChange={(e) => updateActiveSection({ title: e.target.value })}
                      className="input-field w-full px-3.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Úroveň nadpisu
                    </label>
                    <select
                      aria-label="Úroveň nadpisu"
                      value={activeSection.level ?? 2}
                      onChange={(e) =>
                        updateActiveSection({
                          level: Number(e.target.value) as 1 | 2 | 3,
                        })
                      }
                      className="input-field w-full px-2.5 py-2 text-xs"
                    >
                      <option value={1}>H1 (Hlavní část)</option>
                      <option value={2}>H2 (Kapitola)</option>
                      <option value={3}>H3 (Podkapitola)</option>
                    </select>
                  </div>
                </div>

                {Array.isArray(activeSection.blocks) ? (
                  /* Víceblokové bloky kapitoly (AST / rozšířený režim — jediný zdroj pravdy) */
                  <div className="p-3 rounded-xl panel space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-[var(--primary)]" />
                        Strukturované bloky kapitoly ({activeSection.blocks.length})
                      </span>
                    </div>
                    <ContentBlockEditorList
                      blocks={activeSection.blocks}
                      onChange={(nextBlocks: ContentBlock[]) => {
                        const legacyMirror = canonicalSectionToLegacy({
                          id: activeSection.id,
                          title: activeSection.title,
                          level: activeSection.level ?? (safeSubsectionIndex !== null ? 3 : 2),
                          lessonPartIndex: activeSection.lessonPartIndex,
                          blocks: nextBlocks,
                          children: (activeSection.subsections ?? []).map((sub) =>
                            legacySectionToCanonical(sub)
                          ),
                        });
                        updateActiveSection({
                          content: legacyMirror.content,
                          bullet_points: legacyMirror.bullet_points,
                          callout: legacyMirror.callout,
                          code: legacyMirror.code,
                          terminal: legacyMirror.terminal,
                          mermaid_diagram: legacyMirror.mermaid_diagram,
                          chart: legacyMirror.chart,
                          table: legacyMirror.table,
                          embed: legacyMirror.embed,
                          blocks: nextBlocks,
                        });
                      }}
                    />
                  </div>
                ) : (
                  <>
                {/* Content Paragraph (legacy single-block section) */}
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Výkladový text (odstavec)
                  </label>
                  <textarea
                    rows={3}
                    value={activeSection.content}
                    onChange={(e) => updateActiveSection({ content: e.target.value })}
                    className="input-field w-full p-3 text-xs font-mono leading-relaxed"
                  />
                </div>

                {/* Bullet Points */}
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Klíčové odrážky (jedna na řádek)
                  </label>
                  <textarea
                    rows={3}
                    value={(activeSection.bullet_points || []).join('\n')}
                    onChange={(e) =>
                      updateActiveSection({
                        bullet_points: e.target.value.split('\n').filter(b => b.trim().length > 0)
                      })
                    }
                    placeholder="Bod 1\nBod 2"
                    className="input-field w-full p-3 text-xs font-mono"
                  />
                </div>

                {/* Callout Box Section */}
                <div className="p-3 rounded-xl panel space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4" />
                      Informační box (Callout)
                    </span>
                    <select
                      value={activeSection.callout?.type || 'none'}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'none') {
                          updateActiveSection({ callout: undefined });
                        } else if (val === 'exam' || val === 'warning' || val === 'tip' || val === 'info' || val === 'success') {
                          updateActiveSection({
                            callout: {
                              type: val,
                              title: activeSection.callout?.title || 'Poznámka k výuce',
                              content: activeSection.callout?.content || 'Text poznámky...'
                            }
                          });
                        }
                      }}
                      className="input-field text-xs px-2 py-1"
                    >
                      <option value="none">Žádný box</option>
                      <option value="exam">🎓 Maturitní otázka (Exam)</option>
                      <option value="warning">⚠️ Varování / Pozor na chybu</option>
                      <option value="tip">💡 Tip z praxe</option>
                      <option value="info">ℹ️ Doplňující informace</option>
                    </select>
                  </div>

                  {activeSection.callout && (
                    <div className="space-y-2 pt-2">
                      <input
                        type="text"
                        value={activeSection.callout.title}
                        onChange={(e) =>
                          updateActiveSection({
                            callout: { ...activeSection.callout!, title: e.target.value }
                          })
                        }
                        placeholder="Nadpis boxu..."
                        className="input-field w-full px-2.5 py-1.5 text-xs"
                      />
                      <textarea
                        rows={2}
                        value={activeSection.callout.content}
                        onChange={(e) =>
                          updateActiveSection({
                            callout: { ...activeSection.callout!, content: e.target.value }
                          })
                        }
                        placeholder="Obsah poznámky..."
                        className="input-field w-full p-2 text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Code Block Section */}
                <div className="p-3 rounded-xl panel space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Code className="w-4 h-4" />
                      Kódová ukázka
                    </span>
                    <button
                      onClick={() => {
                        if (activeSection.code) {
                          updateActiveSection({ code: undefined });
                        } else {
                          updateActiveSection({
                            code: {
                              language: 'c',
                              snippet: '// Ukázkový kód v C\nint main() {\n    return 0;\n}'
                            }
                          });
                        }
                      }}
                      className="btn-ghost text-xs px-2 py-1"
                    >
                      {activeSection.code ? 'Odstranit kód' : '+ Přidat kód'}
                    </button>
                  </div>

                  {activeSection.code && (
                    <div className="space-y-2 pt-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={activeSection.code.language}
                          onChange={(e) =>
                            updateActiveSection({
                              code: { ...activeSection.code!, language: e.target.value }
                            })
                          }
                          placeholder="Jazyk (c, bash, python)"
                          className="input-field w-32 px-2.5 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={activeSection.code.highlight_lines || ''}
                          onChange={(e) =>
                            updateActiveSection({
                              code: { ...activeSection.code!, highlight_lines: e.target.value }
                            })
                          }
                          placeholder="Zvýrazněné řádky (např. 2,4-6)"
                          className="input-field flex-1 px-2.5 py-1 text-xs"
                        />
                      </div>
                      <textarea
                        rows={5}
                        value={activeSection.code.snippet}
                        onChange={(e) =>
                          updateActiveSection({
                            code: { ...activeSection.code!, snippet: e.target.value }
                          })
                        }
                        className="input-field w-full p-2.5 text-xs font-mono leading-relaxed"
                      />
                    </div>
                  )}
                </div>

                {/* Mermaid / Topology Section */}
                <div className="p-3 rounded-xl panel space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      Mermaid Diagram / Topologie
                    </span>
                    <button
                      onClick={() => {
                        if (activeSection.mermaid_diagram) {
                          updateActiveSection({ mermaid_diagram: undefined });
                        } else {
                          updateActiveSection({
                            mermaid_diagram: 'graph TD\n  A[Klient] -->|TCP 8080| B[Server]'
                          });
                        }
                      }}
                      className="btn-ghost text-xs px-2 py-1"
                    >
                      {activeSection.mermaid_diagram ? 'Odstranit diagram' : '+ Přidat diagram'}
                    </button>
                  </div>

                  {activeSection.mermaid_diagram && (
                    <div className="pt-2">
                      <textarea
                        rows={4}
                        value={activeSection.mermaid_diagram}
                        onChange={(e) => updateActiveSection({ mermaid_diagram: e.target.value })}
                        className="input-field w-full p-2.5 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>

                {/* Vizuální editor tabulky v kapitole */}
                <div className="p-3 rounded-xl panel space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Table className="w-4 h-4 text-[var(--primary)]" />
                      Tabulka v kapitole
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSection.table) {
                          updateActiveSection({ table: undefined });
                        } else {
                          updateActiveSection({
                            table: {
                              headers: ['Parametr', 'Význam'],
                              rows: [['', '']],
                            },
                          });
                        }
                      }}
                      className="btn-ghost text-xs px-2 py-1"
                    >
                      {activeSection.table ? 'Odstranit tabulku' : '+ Přidat tabulku'}
                    </button>
                  </div>
                  {activeSection.table && (
                    <TableBlockEditor
                      value={{
                        headers: activeSection.table.headers,
                        rows: activeSection.table.rows,
                      }}
                      maxRowsPerSlideWarning={999}
                      onChange={(next) =>
                        updateActiveSection({
                          table: {
                            headers: next.headers,
                            rows: next.rows,
                          },
                        })
                      }
                    />
                  )}
                </div>

                {/* Vizuální editor terminálu v kapitole */}
                <div className="p-3 rounded-xl panel space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Terminal className="w-4 h-4 text-[var(--success)]" />
                      Terminálová ukázka
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSection.terminal) {
                          updateActiveSection({ terminal: undefined });
                        } else {
                          updateActiveSection({
                            terminal: { command: '', output: '' },
                          });
                        }
                      }}
                      className="btn-ghost text-xs px-2 py-1"
                    >
                      {activeSection.terminal ? 'Odstranit terminál' : '+ Přidat terminál'}
                    </button>
                  </div>
                  {activeSection.terminal && (
                    <TerminalBlockEditor
                      value={{
                        command: activeSection.terminal.command,
                        output: activeSection.terminal.output,
                      }}
                      onChange={(next) =>
                        updateActiveSection({
                          terminal: {
                            command: next.command,
                            output: next.output,
                          },
                        })
                      }
                    />
                  )}
                </div>

                {/* Převod klasické kapitoly na víceblokový režim */}
                <div className="p-3 rounded-xl panel flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[var(--primary)]" />
                    Strukturované bloky kapitoly (0)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const canonical = legacySectionToCanonical(activeSection);
                      updateActiveSection({ blocks: canonical.blocks });
                    }}
                    className="btn-secondary text-xs px-2.5 py-1"
                  >
                    Převést kapitolu na bloky[]
                  </button>
                </div>
                  </>
                )}
              </>
            ) : (
              <div className="text-center text-xs py-8">
                Vyberte nebo přidejte kapitolu.
              </div>
            )}
          </div>
        </div>
      ) : editorMode === 'questions' ? (
        /* Questions Editor Mode */
        <div className="flex-1 min-h-0 overflow-y-auto">
          <EditorNote icon={<HelpCircle className="w-3.5 h-3.5" />}>
            <strong>Kontrolní otázky</strong> se tisknou na konci výpisků pro samostudium — mají jen
            znění, vzorovou odpověď a obtížnost. Bodované testové úlohy (ABCD, více správných,
            pravda/nepravda) patří do <strong>Banky úloh</strong> v Návrháři testů. Tlačítkem níže je
            tam můžeš jedním klikem přenést.
          </EditorNote>
          <div className="p-6 pt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">
                Kontrolní a maturitní otázky
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Otázky zobrazené na konci výpisků pro samostudium.
              </p>
            </div>
            <div className="flex items-center gap-2">
            <button
              onClick={handleSendReviewToQuizBank}
              className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-xs"
              title="Zkopíruje kontrolní otázky do Banky úloh v Návrháři testů"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Odeslat do Banky úloh
            </button>
            <button
              onClick={() => {
                const newQ: ReviewQuestion = {
                  id: createId('q'),
                  question: 'Nová kontrolní otázka k tématu...',
                  answer: 'Vzorová odpověď pro studenty...',
                  difficulty: 'medium',
                  category: 'teorie'
                };
                onUpdateDocument({
                  ...doc,
                  review_questions: [...(doc.review_questions || []), newQ]
                });
              }}
              className="btn-primary flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Přidat otázku
            </button>
            </div>
          </div>

          <div className="space-y-3">
            {(doc.review_questions || []).map((q, idx) => (
              <div key={q.id || idx} className="p-3.5 rounded-xl panel space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--warning)]">Otázka {idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={q.difficulty}
                      onChange={(e) => {
                        const difficulty = e.target.value;
                        if (difficulty !== 'easy' && difficulty !== 'medium' && difficulty !== 'hard') return;
                        const newQuestions = [...doc.review_questions];
                        newQuestions[idx].difficulty = difficulty;
                        onUpdateDocument({ ...doc, review_questions: newQuestions });
                      }}
                      className="input-field text-xs px-2 py-0.5"
                    >
                      <option value="easy">Easy (Snadná)</option>
                      <option value="medium">Medium (Střední)</option>
                      <option value="hard">Hard (Pokročilá)</option>
                    </select>
                    <button
                      onClick={() => {
                        const newQuestions = doc.review_questions.filter((_, i) => i !== idx);
                        onUpdateDocument({ ...doc, review_questions: newQuestions });
                      }}
                      className="btn-ghost p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={q.question}
                  onChange={(e) => {
                    const newQuestions = [...doc.review_questions];
                    newQuestions[idx].question = e.target.value;
                    onUpdateDocument({ ...doc, review_questions: newQuestions });
                  }}
                  className="input-field w-full px-3 py-1.5 text-xs"
                  placeholder="Znění otázky..."
                />
                <textarea
                  rows={2}
                  value={q.answer || ''}
                  onChange={(e) => {
                    const newQuestions = [...doc.review_questions];
                    newQuestions[idx].answer = e.target.value;
                    onUpdateDocument({ ...doc, review_questions: newQuestions });
                  }}
                  className="input-field w-full p-2.5 text-xs font-mono"
                  placeholder="Vzorová odpověď..."
                />
              </div>
            ))}
          </div>
          </div>
        </div>
      ) : (
        <JsonWorkbench
          title="JSON výpisků"
          hint="Vlož strukturu výpisků z NotebookLM / Gemini, nebo si zde uprav aktuální dokument."
          value={jsonString}
          onChange={setJsonString}
          onApply={(parsed, kind) => applyDocumentJson(parsed, kind, false)}
          applyLabel="Aplikovat JSON"
          onMerge={(parsed, kind) => applyDocumentJson(parsed, kind, true)}
          mergeLabel="Přidat kapitoly"
          promptText={buildDocumentPrompt(doc.title, doc.subject)}
          promptLabel="Kopírovat prompt pro výpisky"
          downloadName={`vypisky-${docSlug}.json`}
          acceptedKinds={['document', 'bundle', 'questions']}
          placeholder={'{\n  "title": "...",\n  "sections": [ ... ],\n  "review_questions": [ ... ]\n}'}
          extraActions={
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    buildQuestionsPrompt(doc.title, doc.subject)
                  );
                  notifications.success('Prompt pro generování testových otázek zkopírován.');
                } catch {
                  notifications.error('Kopírování promptu se nezdařilo.');
                }
              }}
              className="btn-ghost px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
              title="Prompt pro banku úloh (Návrhář testů)"
            >
              Prompt pro otázky
            </button>
          }
        />
      )}
    </div>
  );
};
