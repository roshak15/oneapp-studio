import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Download,
  ExternalLink,
  FolderOpen,
  LogIn,
  LogOut,
  Moon,
  PenSquare,
  Play,
  Settings,
  Share2,
  Sun,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import { OP2_BLUE, OP2_LOGO_PNG_DATA_URI } from '../shared/theme/op2Brand';
import { StatusBadge } from '../shared/ui/StatusBadge';
import { useNotifications } from '../shared/ui/notifications';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';
import { useSettingsStore } from '../core/store/useSettingsStore';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { MaterialProvider } from '../core/state/MaterialProvider';
import { runLocalMigration } from '../services/storage/localMigration';
import { getProfileInitials } from '../services/auth/authService';
import {
  downloadPortablePackage,
  exportAllWorkspacesToPortablePackage,
  exportWorkspaceToPortablePackage,
  parsePortablePackage,
} from '../services/sync/portablePackage';
import { importPortablePackage } from '../services/sync/mergeEngine';
import { ConflictResolutionModal } from '../features/library/ConflictResolutionModal';
import {
  SUBJECT_THEME_LIST,
  type SubjectTheme,
} from '../shared/theme/subjectTheme';

export const AppShell: React.FC = () => {
  const notifications = useNotifications();
  const authStatus = useAuthSyncStore((s) => s.authStatus);
  const user = useAuthSyncStore((s) => s.user);
  const authError = useAuthSyncStore((s) => s.authError);
  const isSigningIn = useAuthSyncStore((s) => s.isSigningIn);
  const syncBadge = useAuthSyncStore((s) => s.syncBadge);
  const pendingOutboxCount = useAuthSyncStore((s) => s.pendingOutboxCount);
  const isEmbedded = useAuthSyncStore((s) => s.isEmbeddedBrowser);
  const embeddedBannerDismissed = useAuthSyncStore((s) => s.embeddedBannerDismissed);
  const signInWithSchoolGoogle = useAuthSyncStore((s) => s.signInWithSchoolGoogle);
  const dismissAuthError = useAuthSyncStore((s) => s.dismissAuthError);
  const dismissEmbeddedBanner = useAuthSyncStore((s) => s.dismissEmbeddedBanner);
  const logout = useAuthSyncStore((s) => s.logout);
  const initEnvironmentListeners = useAuthSyncStore((s) => s.initEnvironmentListeners);

  const settings = useSettingsStore((s) => s.settings);
  const setColorScheme = useSettingsStore((s) => s.setColorScheme);
  const setSubjectTheme = useSettingsStore((s) => s.setSubjectTheme);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const hydrateStartupWorkspace = useWorkspaceStore((s) => s.hydrateStartupWorkspace);
  const initWorkspaceLifecycleFlush = useWorkspaceStore((s) => s.initWorkspaceLifecycleFlush);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);

  const libraryItems = useLibraryStore((s) => s.items);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [conflictModalWorkspaceId, setConflictModalWorkspaceId] = useState<string | null>(null);
  const portableImportInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const cleanupEnv = initEnvironmentListeners();
    const cleanupLifecycle = initWorkspaceLifecycleFlush();

    let cancelled = false;
    void (async () => {
      await runLocalMigration();
      if (cancelled) return;
      await hydrateSettings();
      if (cancelled) return;
      await loadLibrary();
      if (cancelled) return;
      await hydrateStartupWorkspace();
    })();

    return () => {
      cancelled = true;
      cleanupEnv();
      cleanupLifecycle();
    };
  }, [
    initEnvironmentListeners,
    initWorkspaceLifecycleFlush,
    hydrateSettings,
    loadLibrary,
    hydrateStartupWorkspace,
  ]);

  const lessonSegment = activeWorkspaceId || 'current';
  const displayName =
    user?.displayName ||
    settings.teacherProfile.displayName?.trim() ||
    'Učitel (režim hosta)';
  const displayEmail = user?.email || settings.teacherProfile.email?.trim() || '';
  const initials = getProfileInitials(displayName, displayEmail);

  const isDark =
    settings.colorScheme === 'dark' ||
    (settings.colorScheme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const conflictedItem = libraryItems.find((i) => i.sync.syncStatus === 'conflict');
  const statusBadgeVariant =
    syncBadge === 'conflict' || Boolean(conflictedItem)
      ? ('conflict' as const)
      : syncBadge === 'saved_offline'
        ? ('offline_saved' as const)
        : syncBadge === 'synced' || syncBadge === 'syncing'
          ? ('synced' as const)
          : ('draft_unlinked' as const);

  const handleOpenConflictModal = () => {
    const targetId = conflictedItem?.id || activeWorkspaceId;
    if (targetId) {
      setConflictModalWorkspaceId(targetId);
    }
  };

  const handleOpenInSystemBrowser = () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (!opened && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(
        () => notifications.info('Odkaz aplikace zkopírován do schránky — otevřete ho v Chrome / Edge.'),
        () => notifications.info('Zkopírujte adresu z lišty a otevřete ji v systémovém prohlížeči.')
      );
    }
  };

  const handleExportPortable = async () => {
    try {
      const pkg = activeWorkspaceId
        ? await exportWorkspaceToPortablePackage(activeWorkspaceId)
        : await exportAllWorkspacesToPortablePackage();
      downloadPortablePackage(pkg);
      notifications.success(
        `Přenositelný balíček .oneapp.json (${pkg.workspaces.length} lekcí) byl stažen.`
      );
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : 'Export .oneapp.json selhal.');
    }
  };

  const handleImportPortableFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parsePortablePackage(text);
      if (!parsed.ok) {
        notifications.error(parsed.error);
        return;
      }
      const res = await importPortablePackage(parsed.pkg, { currentUser: user });
      await loadLibrary();
      if (res.importedWorkspaceIds[0]) {
        await openWorkspace(res.importedWorkspaceIds[0]);
      }
      if (res.conflictsCount > 0) {
        notifications.info(
          `Import dokončen s ${res.conflictsCount} konfliktem verzí — klikněte na „Konflikt verzí“ pro výběr.`
        );
      } else {
        notifications.success(
          `Importováno ${res.importedWorkspaceIds.length} lekcí z balíčku .oneapp.json.`
        );
      }
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : 'Import .oneapp.json selhal.');
    }
  };

  const navLinks = [
    { to: '/library', label: '1. Plány & Knihovna', icon: <FolderOpen className="w-3.5 h-3.5" /> },
    { to: '/create', label: '2. Import & AI', icon: <Upload className="w-3.5 h-3.5" /> },
    {
      to: `/lessons/${lessonSegment}/edit`,
      label: '3. Editor',
      icon: <PenSquare className="w-3.5 h-3.5" />,
    },
    {
      to: `/lessons/${lessonSegment}/present`,
      label: '4. Výuka',
      icon: <Play className="w-3.5 h-3.5" />,
    },
    {
      to: `/lessons/${lessonSegment}/share`,
      label: '5. Sdílení',
      icon: <Share2 className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] [font-family:var(--font-body)]">
      <input
        ref={portableImportInputRef}
        type="file"
        accept=".oneapp.json,.json,application/json"
        className="hidden"
        onChange={(e) => void handleImportPortableFile(e)}
      />

      <header
        className="sticky top-0 z-40 px-4 md:px-6 py-2.5 border-b border-[var(--border-subtle)]"
        style={{
          background: 'var(--header-bg)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
        }}
      >
        <div className="max-w-[1920px] w-full mx-auto flex flex-col xl:flex-row items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center justify-between w-full xl:w-auto gap-3">
            <Link to="/library" className="flex items-center gap-2.5">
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
                <div className="flex items-center gap-2">
                  <span
                    className="font-bold text-sm text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    OneAPP Studio
                  </span>
                  <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#1674bb]/10 text-[#1674bb] border border-[#1674bb]/20">
                    SPŠE Křižíka
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {settings.teacherProfile.schoolName}
                </p>
              </div>
            </Link>

            <div className="flex xl:hidden items-center gap-2">
              <StatusBadge
                variant={statusBadgeVariant}
                onClick={statusBadgeVariant === 'conflict' ? handleOpenConflictModal : undefined}
              />
              <Link
                to="/settings"
                title="Nastavení"
                className="p-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]"
              >
                <Settings className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* 5 Canonical Teacher Links */}
          <nav className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1674bb] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
                  }`
                }
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Right Controls & Badges */}
          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto justify-end">
            <Link
              to="/curriculum"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1674bb]" />
              <span>ŠVP Matice</span>
            </Link>
            <Link
              to="/play/lab"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>CmdLab</span>
            </Link>

            <StatusBadge
              variant={statusBadgeVariant}
              onClick={statusBadgeVariant === 'conflict' ? handleOpenConflictModal : undefined}
              title={
                statusBadgeVariant === 'conflict'
                  ? 'Kliknutím vyřešíte konflikt verzí'
                  : pendingOutboxCount > 0
                    ? `Čeká na synchronizaci: ${pendingOutboxCount}`
                    : undefined
              }
            />

            {/* Auth / Guest Pill */}
            <div className="relative">
              {authStatus === 'authenticated' && user ? (
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-bold cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-[#1674bb] text-white flex items-center justify-center text-[10px]">
                    {initials}
                  </span>
                  <span className="hidden md:inline max-w-[140px] truncate">{displayName}</span>
                  <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
                </button>
              ) : (
                <StatusBadge
                  variant="guest_mode"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  title="Local-first nepřihlášený režim — klikněte pro přihlášení @skolakrizik.cz"
                />
              )}

              {isUserMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-76 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 shadow-xl z-50 space-y-3 text-xs">
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
                    <div className="w-9 h-9 rounded-full bg-[#1674bb]/15 text-[#1674bb] font-bold flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--text-primary)] truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {displayEmail || settings.teacherProfile.schoolName}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    {authStatus === 'authenticated'
                      ? `Jste přihlášeni školním účtem (${user?.role === 'admin' ? 'Admin' : 'Učitel'}). Změny se ukládají do IndexedDB a synchronizují do cloudu.`
                      : 'Pracujete v local-first režimu hosta. Všechny změny se automaticky ukládají offline do tohoto prohlížeče.'}
                  </p>

                  {isEmbedded && authStatus !== 'authenticated' && (
                    <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300">
                      Embedded prohlížeč: pro spolehlivou cloudovou synchronizaci použijte systémový prohlížeč nebo přenos přes <code>.oneapp.json</code>.
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 pt-1">
                    {authStatus === 'guest' && (
                      <button
                        type="button"
                        disabled={isSigningIn}
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          void signInWithSchoolGoogle();
                        }}
                        className="btn-primary w-full py-1.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        {isSigningIn
                          ? 'Přihlašuji...'
                          : 'Přihlásit se školním Google (@skolakrizik.cz)'}
                      </button>
                    )}

                    <Link
                      to="/settings"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="btn-secondary w-full py-1.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" /> Upravit profil / AI klíče / Sync
                    </Link>

                    {authStatus === 'authenticated' && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          void logout();
                        }}
                        className="w-full py-1.5 px-3 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 font-bold flex items-center justify-center gap-1.5 hover:bg-red-500/10 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Odhlásit se (zachovat lokální data)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Subject Theme quick select */}
            <select
              aria-label="Předmětové téma"
              value={settings.defaultSubjectTheme}
              onChange={(e) => void setSubjectTheme(e.target.value as SubjectTheme)}
              className="hidden lg:block px-2 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {SUBJECT_THEME_LIST.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.shortLabel}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void setColorScheme(isDark ? 'light' : 'dark')}
              title={isDark ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
              className="p-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            <Link
              to="/settings"
              title="Nastavení"
              className="hidden xl:inline-flex p-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Non-blocking Embedded Browser Banner */}
      {isEmbedded && authStatus !== 'authenticated' && !embeddedBannerDismissed && (
        <div
          role="region"
          aria-label="Upozornění embedded prohlížeče"
          className="px-4 md:px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/25 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="max-w-[1920px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                Přihlášení v embedded prohlížeči může být omezené —{' '}
                <strong>Otevřít přihlášení v systémovém prohlížeči</strong> nebo přeneste lekce přes{' '}
                <code>.oneapp.json</code>.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenInSystemBrowser}
                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold inline-flex items-center gap-1 hover:bg-amber-700 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" /> Otevřít v prohlížeči
              </button>
              <button
                type="button"
                onClick={() => void handleExportPortable()}
                className="px-2.5 py-1 rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" /> Exportovat .oneapp.json
              </button>
              <button
                type="button"
                onClick={() => portableImportInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" /> Importovat .oneapp.json
              </button>
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithSchoolGoogle({ forceRedirect: true })}
                className="px-2.5 py-1 rounded-lg border border-[#1674bb]/40 text-[#1674bb] bg-[var(--bg-surface)] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-3 h-3" /> Pokusit se přihlásit (redirect)
              </button>
              <button
                type="button"
                onClick={dismissEmbeddedBanner}
                aria-label="Zavřít upozornění"
                className="p-1 rounded hover:bg-amber-500/20 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {authError && (
        <div className="px-4 md:px-6 py-2 bg-red-500/10 border-b border-red-500/25 text-xs text-red-700 dark:text-red-300">
          <div className="max-w-[1920px] mx-auto flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button
              type="button"
              onClick={dismissAuthError}
              aria-label="Zavřít chybu přihlášení"
              className="p-1 rounded hover:bg-red-500/20 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col">
        <MaterialProvider>
          <Outlet />
        </MaterialProvider>
      </main>

      <ConflictResolutionModal
        workspaceId={conflictModalWorkspaceId}
        onClose={() => setConflictModalWorkspaceId(null)}
      />
    </div>
  );
};
