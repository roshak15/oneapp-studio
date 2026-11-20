import React, { useState } from 'react';
import { X, BookOpen, Clock, ChevronRight, Sparkles, CheckCircle2 } from 'lucide-react';
import { CURRICULUM_CLASSES, CurriculumClassInfo, SyllabusItem } from '../data/thematicPlans';

interface CurriculumSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTopic: (topic: string, classInfo: CurriculumClassInfo, unit: string) => void;
  selectedClass?: '2Op' | '3Op' | '4Op' | '4Ky';
}

export const CurriculumSelectorModal: React.FC<CurriculumSelectorModalProps> = ({
  isOpen,
  onClose,
  onSelectTopic,
  selectedClass = '2Op',
}) => {
  const [activeClass, setActiveClass] = useState<'2Op' | '3Op' | '4Op' | '4Ky'>(selectedClass);
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentClassInfo = CURRICULUM_CLASSES[activeClass];

  return (
    <div className="fixed inset-0 z-50 backdrop-blur-md flex items-center justify-center p-4 bg-black/60">
      <div className="w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-default)] flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#1674bb]/10 text-[#1674bb]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Tematické plány SPŠE Františka Křižíka
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Školní rok 2026/2027 · Vyberte téma pro generování materiálů nebo testů
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Class Selection Tabs */}
        <div className="px-6 pt-3 flex gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] overflow-x-auto">
          {(['2Op', '3Op', '4Op', '4Ky'] as const).map((clsKey) => {
            const cls = CURRICULUM_CLASSES[clsKey];
            const isActive = activeClass === clsKey;
            return (
              <button
                key={clsKey}
                onClick={() => {
                  setActiveClass(clsKey);
                  setExpandedUnitId(null);
                }}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[#1674bb] text-[#1674bb]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="px-1.5 py-0.5 rounded bg-[#1674bb]/10 text-[#1674bb] text-[10px] font-mono">
                  {cls.label}
                </span>
                <span>{cls.name}</span>
              </button>
            );
          })}
        </div>

        {/* Class Summary Bar */}
        <div className="px-6 py-2.5 bg-[#1674bb]/5 border-b border-[#1674bb]/10 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[#1674bb] font-semibold">
            <span>Dotace: {currentClassInfo.hours} hodin</span>
            <span>·</span>
            <span className="text-[var(--text-secondary)]">{currentClassInfo.highlight}</span>
          </div>
        </div>

        {/* Syllabus Units List */}
        <div className="p-6 space-y-3 overflow-y-auto flex-1">
          {currentClassInfo.items.map((item: SyllabusItem) => {
            const isExpanded = expandedUnitId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] overflow-hidden transition-all"
              >
                <button
                  onClick={() => setExpandedUnitId(isExpanded ? null : item.id)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] px-2 py-0.5 rounded border border-[var(--border-subtle)]">
                      <Clock className="w-3 h-3" />
                      {item.period} · {item.hours}h
                    </span>
                    <span className="text-sm font-bold text-[var(--text-primary)]">{item.unit}</span>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-200 ${
                      isExpanded ? 'rotate-90 text-[#1674bb]' : ''
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="px-4 pb-3 pt-1 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5 animate-in fade-in duration-150">
                    <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                      Dílčí témata výuky:
                    </p>
                    {item.topics.map((t, tIdx) => (
                      <div
                        key={tIdx}
                        className="group flex items-center justify-between p-2 rounded-lg hover:bg-[#1674bb]/10 border border-transparent hover:border-[#1674bb]/30 transition-all cursor-pointer"
                        onClick={() => {
                          onSelectTopic(t, currentClassInfo, item.unit);
                          onClose();
                        }}
                      >
                        <div className="flex items-start gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-[#1674bb] mt-0.5 shrink-0 opacity-70 group-hover:opacity-100" />
                          <span className="text-xs text-[var(--text-primary)] group-hover:text-[#1674bb] font-medium leading-relaxed">
                            {t}
                          </span>
                        </div>
                        <button className="opacity-0 group-hover:opacity-100 px-2 py-1 rounded bg-[#1674bb] text-white text-[10px] font-bold flex items-center gap-1 transition-opacity">
                          <Sparkles className="w-3 h-3" /> Zvolit téma
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex justify-end">
          <button onClick={onClose} className="btn-secondary px-4 py-1.5 text-xs">
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );
};
