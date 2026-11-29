import React, { useEffect } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { GraduationCap, Moon, Sun, Terminal, KeyRound } from 'lucide-react';
import { OP2_BLUE, OP2_LOGO_PNG_DATA_URI } from '../shared/theme/op2Brand';
import { useSettingsStore } from '../core/store/useSettingsStore';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';

export const StudentShell: React.FC = () => {
  const colorScheme = useSettingsStore((s) => s.settings.colorScheme);
  const setColorScheme = useSettingsStore((s) => s.setColorScheme);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);
  const initStudentAuthListeners = useAuthSyncStore((s) => s.initStudentAuthListeners);

  useEffect(() => {
    void hydrateSettings();
    return initStudentAuthListeners();
  }, [hydrateSettings, initStudentAuthListeners]);

  const isDark =
    colorScheme === 'dark' ||
    (colorScheme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] [font-family:var(--font-body)]">
      <header
        className="sticky top-0 z-40 px-4 md:px-6 py-2.5 border-b border-[var(--border-subtle)]"
        style={{
          background: 'var(--header-bg)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
        }}
      >
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-3">
          <Link to="/play" className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center p-1.5 shadow-sm overflow-hidden shrink-0"
              style={{ background: OP2_BLUE }}
            >
              <img
                src={OP2_LOGO_PNG_DATA_URI}
                alt="SPŠE Františka Křižíka"
                className="w-full h-full object-contain filter brightness-0 invert"
              />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-[var(--text-primary)]">
                  SPŠE Františka Křižíka
                </span>
                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 inline-flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5" /> Studentský portál
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Okamžitý přístup bez přihlášení
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to="/play"
              className="px-3 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5 text-[var(--primary-hover)]" /> PIN hodiny
            </Link>
            <Link
              to="/play/lab"
              className="px-3 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <Terminal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" /> CmdLab
            </Link>
            <button
              type="button"
              onClick={() => void setColorScheme(isDark ? 'light' : 'dark')}
              title={isDark ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
              className="p-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[var(--text-secondary)]" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
};
