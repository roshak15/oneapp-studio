import React from 'react';

/**
 * Sdílená hlavička editoru — díky ní vypadají Prezentace, Výpisky
 * i Návrhář testů naprosto stejně.
 */

export interface EditorMode {
  key: string;
  label: string;
  icon?: React.ReactNode;
}

interface EditorHeaderProps {
  icon: React.ReactNode;
  title: string;
  /** Text vpravo od nadpisu, např. „12 snímků“ */
  meta?: string;
  modes: EditorMode[];
  activeMode: string;
  onModeChange: (key: string) => void;
  /** Tlačítka vlevo od přepínače režimů (např. „Načíst ze snímků“) */
  actions?: React.ReactNode;
}

export const EditorHeader: React.FC<EditorHeaderProps> = ({
  icon,
  title,
  meta,
  modes,
  activeMode,
  onModeChange,
  actions,
}) => (
  <div
    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b shrink-0"
    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
  >
    <div className="flex items-center gap-2 min-w-0">
      <span className="shrink-0" style={{ color: 'var(--primary)' }}>
        {icon}
      </span>
      <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
        {title}
      </span>
      {meta && (
        <span className="text-xs font-mono tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
          · {meta}
        </span>
      )}
    </div>

    <div className="flex flex-wrap items-center gap-2">
      {actions}
      <div
        className="flex items-center gap-0.5 p-1 rounded-lg"
        style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
      >
        {modes.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => onModeChange(m.key)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            style={
              activeMode === m.key
                ? {
                    background: 'var(--primary)',
                    color: 'var(--primary-text-on)',
                    boxShadow: 'var(--shadow-sm)',
                  }
                : { background: 'transparent', color: 'var(--text-secondary)' }
            }
          >
            {m.icon}
            {m.label}
          </button>
        ))}
      </div>
    </div>
  </div>
);

/** Jednotný vysvětlující proužek nad obsahem editoru. */
export const EditorNote: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({
  icon,
  children,
}) => (
  <div
    className="mx-4 mt-3 flex items-start gap-2 px-3 py-2 rounded-lg text-xs leading-relaxed shrink-0 border"
    style={{
      background: 'var(--primary-highlight)',
      color: 'var(--text-primary)',
      borderColor: 'color-mix(in srgb, var(--primary) 22%, transparent)',
    }}
  >
    <span className="shrink-0 mt-0.5" style={{ color: 'var(--primary)' }}>
      {icon}
    </span>
    <span>{children}</span>
  </div>
);
