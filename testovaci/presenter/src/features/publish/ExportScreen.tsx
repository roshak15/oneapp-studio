import React from 'react';
import {
  Download,
  Presentation,
  FileText,
  GraduationCap,
  Database,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { LectureDeck } from '../../core/types/presentation';
import { StudyDocument } from '../../core/types/document';

interface ExportScreenProps {
  deck: LectureDeck;
  document: StudyDocument;
  onBack: () => void;
  onOpenExportDialog: (tab: 'slides' | 'document' | 'classroom' | 'tests') => void;
}

const CARDS: {
  key: 'slides' | 'document' | 'classroom' | 'tests';
  title: string;
  desc: string;
  icon: React.ReactNode;
  tileClass: string;
}[] = [
  {
    key: 'slides',
    title: 'Prezentace',
    desc: 'Interaktivní HTML (Reveal.js) nebo klasické PowerPoint (.pptx) s podklady pro promítání ve třídě.',
    icon: <Presentation className="w-5 h-5" />,
    tileClass: 'bg-[var(--primary-highlight)] text-[var(--primary-hover)]',
  },
  {
    key: 'document',
    title: 'Výpisky (Dokument)',
    desc: 'A4 studijní skripta ve formátu Markdown nebo Print/PDF s obsahem, boxy a otázkami.',
    icon: <FileText className="w-5 h-5" />,
    tileClass: 'bg-sky-500/12 text-sky-800 dark:text-sky-300',
  },
  {
    key: 'classroom',
    title: 'Google Classroom',
    desc: 'Publikace prezentace nebo výpisků na web (GitHub Pages) a přímé sdílení do kurzu Google Classroom.',
    icon: <GraduationCap className="w-5 h-5" />,
    tileClass: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300',
  },
  {
    key: 'tests',
    title: 'Banka úloh',
    desc: 'Export testových otázek jako JSON nebo Moodle GIFT pro import do LMS systému školy.',
    icon: <Database className="w-5 h-5" />,
    tileClass: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
  },
];

export const ExportScreen: React.FC<ExportScreenProps> = ({
  deck,
  document: doc,
  onBack,
  onOpenExportDialog,
}) => {
  return (
    <div className="flex-1 overflow-y-auto py-10 px-6">
      <div className="max-w-5xl mx-auto">
        {/* Step badge */}
        <div className="flex justify-center mb-6">
          <span
            className="inline-flex items-center px-3.5 py-1 rounded-md text-xs font-bold tracking-wider bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/20"
          >
            SDÍLENÍ &amp; EXPORT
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
          Vyber si formát a stáhni si materiály
        </h1>
        <p
          className="text-center mb-4 max-w-2xl mx-auto"
          style={{
            fontSize: '1.0625rem',
            lineHeight: 1.55,
            color: 'var(--text-secondary)',
          }}
        >
          Studio vygeneruje všechny podklady ze zdrojových podkladů — snímky, skripta, testy i integraci
          do Google Classroom.
        </p>

        {/* Kontext */}
        <div className="flex justify-center mb-10">
          <div
            className="flex flex-wrap items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold [font-variant-numeric:tabular-nums] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
          >
            <Download className="w-3.5 h-3.5 text-[var(--primary-hover)]" />
            Připraveno k exportu: <strong className="text-[var(--text-primary)]">{deck.title}</strong>
            <span className="text-[var(--text-secondary)]">• {deck.slides.length} snímků</span>
            {doc.sections && (
              <span className="text-[var(--text-secondary)]">• {doc.sections.length} kapitol</span>
            )}
          </div>
        </div>

        {/* Export cards grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          {CARDS.map((card) => (
            <button
              key={card.key}
              onClick={() => onOpenExportDialog(card.key)}
              className="panel card-hover p-6 rounded-xl text-left group cursor-pointer"
            >
              <div className="flex items-start justify-between mb-4">
                <div
                  className={`w-11 h-11 rounded-lg flex items-center justify-center ${card.tileClass}`}
                >
                  {card.icon}
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[var(--text-secondary)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--primary-hover)] group-hover:translate-x-1 transition-all"
                />
              </div>
              <h3
                className="text-lg font-bold mb-2"
                style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}
              >
                {card.title}
              </h3>
              <p
                className="text-sm"
                style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}
              >
                {card.desc}
              </p>
            </button>
          ))}
        </div>

        {/* Back */}
        <div className="flex justify-center">
          <button
            onClick={onBack}
            className="btn-ghost flex items-center gap-2 px-4 py-2 text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Zpět na editor
          </button>
        </div>
      </div>
    </div>
  );
};
