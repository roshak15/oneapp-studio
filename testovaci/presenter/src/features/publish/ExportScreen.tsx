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
  colorVar: string;
  bgVar: string;
}[] = [
  {
    key: 'slides',
    title: 'Prezentace',
    desc: 'Interaktivní HTML (Reveal.js) nebo klasické PowerPoint (.pptx) s podklady pro promítání ve třídě.',
    icon: <Presentation className="w-5 h-5" />,
    colorVar: 'var(--primary)',
    bgVar: 'var(--primary-highlight)',
  },
  {
    key: 'document',
    title: 'Výpisky (Dokument)',
    desc: 'A4 studijní skripta ve formátu Markdown nebo Print/PDF s obsahem, boxy a otázkami.',
    icon: <FileText className="w-5 h-5" />,
    colorVar: 'var(--accent-cyan)',
    bgVar: 'var(--accent-cyan-highlight)',
  },
  {
    key: 'classroom',
    title: 'Google Classroom',
    desc: 'Publikace prezentace nebo výpisků na web (GitHub Pages) a přímé sdílení do kurzu Google Classroom.',
    icon: <GraduationCap className="w-5 h-5" />,
    colorVar: 'var(--success)',
    bgVar: 'var(--success-highlight)',
  },
  {
    key: 'tests',
    title: 'Banka úloh',
    desc: 'Export testových otázek jako JSON nebo Moodle GIFT pro import do LMS systému školy.',
    icon: <Database className="w-5 h-5" />,
    colorVar: 'var(--warning)',
    bgVar: 'var(--warning-highlight)',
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
            className="badge"
            style={{
              background: 'var(--accent-cyan-highlight)',
              color: 'var(--accent-cyan)',
              borderColor: 'transparent',
              padding: '0.375rem 1rem',
              fontSize: '0.75rem',
              letterSpacing: '0.1em',
            }}
          >
            SDÍLENÍ & EXPORT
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
            className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Download className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
            Připraveno k exportu: <strong style={{ color: 'var(--text-primary)' }}>{deck.title}</strong>
            <span style={{ color: 'var(--text-muted)' }}>• {deck.slides.length} snímků</span>
            {doc.sections && (
              <span style={{ color: 'var(--text-muted)' }}>• {doc.sections.length} kapitol</span>
            )}
          </div>
        </div>

        {/* Export cards grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          {CARDS.map((card) => (
            <button
              key={card.key}
              onClick={() => onOpenExportDialog(card.key)}
              className="panel card-hover p-6 text-left group"
              style={{ borderRadius: 'var(--radius-xl)' }}
            >
              <div className="flex items-start justify-between mb-4">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center"
                  style={{ background: card.bgVar, color: card.colorVar }}
                >
                  {card.icon}
                </div>
                <ChevronRight
                  className="w-4 h-4 opacity-40 group-hover:opacity-100 group-hover:translate-x-1 transition-all"
                  style={{ color: card.colorVar }}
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
