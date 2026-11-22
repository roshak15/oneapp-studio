import React, { useRef, useState } from 'react';
import {
  User,
  Key,
  GitBranch,
  Palette,
  CheckCircle2,
  ShieldCheck,
  Eye,
  EyeOff,
  Trash2,
  RefreshCw,
  LogIn,
  LogOut,
  AlertTriangle,
  Cloud,
  Download,
  Upload,
} from 'lucide-react';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { useAuthSyncStore } from '../../core/store/useAuthSyncStore';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import type { AiProviderId } from '../../core/types/workspace';
import { GEMINI_MODELS } from '../ai/geminiBridge';
import { clearLegacyGitHubPatKeys, verifyGitHubAccess } from '../publish/githubPublisher';
import { runLocalMigration } from '../../services/storage/localMigration';
import {
  downloadPortablePackage,
  exportAllWorkspacesToPortablePackage,
  parsePortablePackage,
} from '../../services/sync/portablePackage';
import { importPortablePackage } from '../../services/sync/mergeEngine';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { useNotifications } from '../../shared/ui/notifications';
import type { SubjectTheme } from '../../shared/theme/subjectTheme';

const OPENAI_MODELS = ['gpt-4o-mini', 'gpt-4o'];
const CLAUDE_MODELS = ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'];
const OLLAMA_MODELS = ['llama3', 'mistral', 'qwen2.5'];

export const SettingsScreen: React.FC = () => {
  const notifications = useNotifications();

  const settings = useSettingsStore((s) => s.settings);
  const isHydrated = useSettingsStore((s) => s.isHydrated);
  const updateTeacherProfile = useSettingsStore((s) => s.updateTeacherProfile);
  const setActiveAiProvider = useSettingsStore((s) => s.setActiveAiProvider);
  const updateAiProviderConfig = useSettingsStore((s) => s.updateAiProviderConfig);
  const clearAiKey = useSettingsStore((s) => s.clearAiKey);
  const updatePublishConfig = useSettingsStore((s) => s.updatePublishConfig);
  const setColorScheme = useSettingsStore((s) => s.setColorScheme);
  const setSubjectTheme = useSettingsStore((s) => s.setSubjectTheme);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);

  const authStatus = useAuthSyncStore((s) => s.authStatus);
  const user = useAuthSyncStore((s) => s.user);
  const isTeacherVerified = useAuthSyncStore((s) => s.isTeacherVerified);
  const isSigningIn = useAuthSyncStore((s) => s.isSigningIn);
  const authError = useAuthSyncStore((s) => s.authError);
  const pendingOutboxCount = useAuthSyncStore((s) => s.pendingOutboxCount);
  const lastSyncedAt = useAuthSyncStore((s) => s.lastSyncedAt);
  const lastSyncError = useAuthSyncStore((s) => s.lastSyncError);
  const syncStatus = useAuthSyncStore((s) => s.syncStatus);
  const isEmbedded = useAuthSyncStore((s) => s.isEmbeddedBrowser);
  const signInWithSchoolGoogle = useAuthSyncStore((s) => s.signInWithSchoolGoogle);
  const triggerSyncNow = useAuthSyncStore((s) => s.triggerSyncNow);
  const logout = useAuthSyncStore((s) => s.logout);

  const workspaceCount = useLibraryStore((s) => s.items.length);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const portableInputRef = useRef<HTMLInputElement>(null);
  const [showFallbackPat, setShowFallbackPat] = useState(false);

  const storageBackend = useAuthSyncStore((s) => s.storageBackend);
  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [schoolNameDraft, setSchoolNameDraft] = useState<string | null>(null);

  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [patDraft, setPatDraft] = useState<string | null>(null);
  const [githubOwnerDraft, setGithubOwnerDraft] = useState<string | null>(null);
  const [githubRepoDraft, setGithubRepoDraft] = useState<string | null>(null);
  const [githubBranchDraft, setGithubBranchDraft] = useState<string | null>(null);
  const [isVerifyingPat, setIsVerifyingPat] = useState(false);
  const [patStatusMsg, setPatStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isCheckingMigration, setIsCheckingMigration] = useState(false);

  const displayName = displayNameDraft ?? (settings.teacherProfile.displayName || '');
  const email = emailDraft ?? (settings.teacherProfile.email || '');
  const schoolName = schoolNameDraft ?? settings.teacherProfile.schoolName;
  const patInput = patDraft ?? (settings.publish.personalPat || '');
  const githubOwner = githubOwnerDraft ?? settings.publish.githubOwner;
  const githubRepo = githubRepoDraft ?? settings.publish.githubRepo;
  const githubBranch = githubBranchDraft ?? settings.publish.githubBranch;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHydrated) return;
    await updateTeacherProfile({
      displayName: displayName.trim(),
      email: email.trim(),
      schoolName: schoolName.trim() || 'VOŠ a SPŠE Františka Křižíka',
    });
    setDisplayNameDraft(null);
    setEmailDraft(null);
    setSchoolNameDraft(null);
    notifications.success('Profil učitele byl uložen.');
  };

  const handleSaveAndVerifyPat = async () => {
    if (!isHydrated) return;
    const cleanPat = patInput.trim();
    await updatePublishConfig({
      githubOwner: githubOwner.trim() || 'filiphanel-art',
      githubRepo: githubRepo.trim() || 'spse-materialy',
      githubBranch: githubBranch.trim() || 'main',
      personalPat: cleanPat || undefined,
    });
    if (!cleanPat) {
      clearLegacyGitHubPatKeys();
    }
    setPatDraft(null);
    setGithubOwnerDraft(null);
    setGithubRepoDraft(null);
    setGithubBranchDraft(null);

    if (!cleanPat) {
      setPatStatusMsg({ ok: true, text: 'Nastavení repozitáře uloženo (bez PAT).' });
      notifications.success('Nastavení publikace bylo uloženo.');
      return;
    }

    setIsVerifyingPat(true);
    try {
      const res = await verifyGitHubAccess(cleanPat);
      setPatStatusMsg({ ok: res.ok, text: res.message });
      if (res.ok) notifications.success(res.message);
      else notifications.error(res.message);
    } finally {
      setIsVerifyingPat(false);
    }
  };

  const handleRemovePat = async () => {
    if (!isHydrated) return;
    setPatDraft(null);
    await updatePublishConfig({ personalPat: undefined });
    clearLegacyGitHubPatKeys();
    setPatStatusMsg(null);
    notifications.info('Lokální GitHub PAT byl odstraněn.');
  };

  const handleMigrationRecheck = async () => {
    setIsCheckingMigration(true);
    try {
      const report = await runLocalMigration({ force: true });
      await hydrateSettings();
      await loadLibrary();
      setDisplayNameDraft(null);
      setEmailDraft(null);
      setSchoolNameDraft(null);
      setPatDraft(null);
      setGithubOwnerDraft(null);
      setGithubRepoDraft(null);
      setGithubBranchDraft(null);
      notifications.success(
        `Kontrola dokončena: migrováno ${report.projectsMigratedCount} projektů, AI sjednoceno.`
      );
    } finally {
      setIsCheckingMigration(false);
    }
  };

  const toggleShowKey = (key: string) =>
    setShowKeys((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleExportPortable = async () => {
    try {
      const pkg = await exportAllWorkspacesToPortablePackage();
      downloadPortablePackage(pkg, 'oneapp-knihovna');
      notifications.success(`Balíček .oneapp.json (${pkg.workspaces.length} lekcí) byl stažen.`);
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : 'Export .oneapp.json selhal.');
    }
  };

  const handleImportPortable = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parsePortablePackage(raw);
      if (!parsed.ok) {
        notifications.error(parsed.error);
        return;
      }
      const res = await importPortablePackage(parsed.pkg, { currentUser: user });
      await loadLibrary();
      if (res.importedWorkspaceIds[0]) {
        await openWorkspace(res.importedWorkspaceIds[0]);
      }
      notifications.success(`Importováno ${res.importedWorkspaceIds.length} lekcí z .oneapp.json.`);
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : 'Import .oneapp.json selhal.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 space-y-6">
      <input
        ref={portableInputRef}
        type="file"
        accept=".oneapp.json,.json,application/json"
        className="hidden"
        onChange={(e) => void handleImportPortable(e)}
      />
      <div className="border-b border-[var(--border-subtle)] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Nastavení aplikace
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Profil učitele, školní Google SSO, sjednocené AI klíče (AppSettings.ai), publikace a vzhled.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge variant={authStatus === 'authenticated' ? 'synced' : 'guest_mode'} />
        </div>
      </div>

      {isEmbedded && (
        <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Embedded prohlížeč detekován:</strong> Pracujete plnohodnotně v lokálním režimu bez přihlášení.
            Pro cloudovou synchronizaci použijte systémový prohlížeč Chrome / Edge nebo export <code>.oneapp.json</code>.
          </div>
        </div>
      )}

      {/* Školní účet & Cloudová synchronizace (@skolakrizik.cz) */}
      <div className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[#1674bb]" />
              Školní účet &amp; Cloudová synchronizace (@skolakrizik.cz)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Volitelné přihlášení Google Workspace účtem učitele pro synchronizaci lekcí a bez-PAT publikování.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {authStatus === 'authenticated' && user ? (
              <>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                  {user.email} · {user.role === 'admin' ? 'Admin' : 'Učitel'}
                </span>
                <button
                  type="button"
                  disabled={!isTeacherVerified || syncStatus === 'syncing'}
                  onClick={() => void triggerSyncNow()}
                  className="btn-secondary px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Synchronizovat nyní
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithSchoolGoogle()}
                className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                {isSigningIn ? 'Přihlašuji...' : 'Přihlásit se školním Google (@skolakrizik.cz)'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
            <div className="text-[11px] text-[var(--text-muted)]">Čekající položky (Outbox)</div>
            <div className="font-bold text-sm text-[var(--text-primary)] mt-0.5">{pendingOutboxCount}</div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
            <div className="text-[11px] text-[var(--text-muted)]">Poslední synchronizace</div>
            <div className="font-bold text-xs text-[var(--text-primary)] mt-0.5">
              {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('cs-CZ') : 'Zatím nesynchronizováno'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Přenosný balíček</div>
              <div className="font-bold text-xs text-[var(--text-primary)] mt-0.5">.oneapp.json</div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleExportPortable()}
                className="btn-secondary px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" /> Export
              </button>
              <button
                type="button"
                onClick={() => portableInputRef.current?.click()}
                className="btn-secondary px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" /> Import
              </button>
            </div>
          </div>
        </div>

        {(authError || lastSyncError) && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400">
            {authError || lastSyncError}
          </div>
        )}
      </div>

      {/* 1. Profil a relace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <User className="w-4 h-4 text-[#1674bb]" />
              Profil učitele
            </h2>
            {authStatus === 'authenticated' && user && (
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-ghost px-2.5 py-1 text-xs text-red-500 flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Odhlásit se
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-[var(--text-secondary)]">Jméno a příjmení</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayNameDraft(e.target.value)}
              placeholder="Např. Mgr. Jan Novák"
              className="input-field w-full px-3 py-2 text-xs rounded-xl"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-[var(--text-secondary)]">Školní e-mail</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmailDraft(e.target.value)}
              placeholder="jmeno.prijmeni@skolakrizik.cz"
              className="input-field w-full px-3 py-2 text-xs rounded-xl"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-[var(--text-secondary)]">Škola</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolNameDraft(e.target.value)}
              className="input-field w-full px-3 py-2 text-xs rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={!isHydrated}
            className="btn-primary px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Uložit profil
          </button>
        </form>

        {/* 2. Vzhled & Migrace */}
        <div className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4">
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#1674bb]" />
            Vzhled a lokální úložiště
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Barevný režim</label>
              <select
                value={settings.colorScheme}
                onChange={(e) =>
                  void setColorScheme(e.target.value as 'light' | 'dark' | 'system')
                }
                className="input-field w-full px-3 py-2 text-xs rounded-xl"
              >
                <option value="light">Světlý</option>
                <option value="dark">Tmavý</option>
                <option value="system">Podle systému</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Výchozí předmět</label>
              <select
                value={settings.defaultSubjectTheme}
                onChange={(e) => void setSubjectTheme(e.target.value as SubjectTheme)}
                className="input-field w-full px-3 py-2 text-xs rounded-xl"
              >
                <option value="os">Operační systémy (OS)</option>
                <option value="net">Počítačové sítě (Sítě)</option>
                <option value="cyber">Kybernetická bezpečnost</option>
              </select>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Aktivní úložiště:</span>
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {storageBackend === 'indexeddb' ? 'IndexedDB (oneapp_krz_v2)' : 'Paměťový fallback'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Uložených lekcí:</span>
              <span className="font-bold text-[var(--text-primary)]">{workspaceCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Migrace AI klíčů (v2):</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {settings.migratedLegacyFlags.aiUnifiedV2 ? 'Dokončeno' : 'Čeká'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Migrace projektů (v2):</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {settings.migratedLegacyFlags.localProjectsV2 ? 'Dokončeno' : 'Čeká'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleMigrationRecheck()}
            disabled={isCheckingMigration}
            className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isCheckingMigration ? 'animate-spin' : ''}`} />
            Spustit kontrolu migrace
          </button>
        </div>
      </div>

      {/* 3. Jednotné AI nastavení */}
      <div className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Key className="w-4 h-4 text-[#1674bb]" />
              Sjednocené nastavení AI poskytovatelů (BYOK)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Sdíleno napříč AI Studiem, Gemini Asistentem, Generátorem promptů i importem PDF. Nikdy se nesynchronizuje do veřejného cloudu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)]">Aktivní:</span>
            <select
              value={settings.ai.activeProvider}
              onChange={(e) => void setActiveAiProvider(e.target.value as AiProviderId)}
              className="input-field px-3 py-1.5 text-xs rounded-xl font-semibold"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI GPT</option>
              <option value="claude">Anthropic Claude</option>
              <option value="ollama">Ollama (lokální)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Gemini */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-primary)]">Google Gemini</span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-[#1674bb] hover:underline"
              >
                Získat klíč
              </a>
            </div>
            <div className="flex gap-1.5">
              <input
                type={showKeys.gemini ? 'text' : 'password'}
                value={settings.ai.providers.gemini.apiKey}
                onChange={(e) =>
                  void updateAiProviderConfig('gemini', { apiKey: e.target.value })
                }
                placeholder="AIza..."
                className="input-field flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg"
              />
              <button
                type="button"
                onClick={() => toggleShowKey('gemini')}
                className="btn-ghost p-1.5 cursor-pointer"
                title="Zobrazit / skrýt klíč"
              >
                {showKeys.gemini ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              {settings.ai.providers.gemini.apiKey && (
                <button
                  type="button"
                  onClick={() => void clearAiKey('gemini')}
                  className="btn-ghost p-1.5 text-red-500 cursor-pointer"
                  title="Smazat klíč"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={settings.ai.providers.gemini.model}
              onChange={(e) => void updateAiProviderConfig('gemini', { model: e.target.value })}
              className="input-field w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* OpenAI */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] space-y-2.5">
            <span className="text-xs font-bold text-[var(--text-primary)] block">OpenAI</span>
            <div className="flex gap-1.5">
              <input
                type={showKeys.openai ? 'text' : 'password'}
                value={settings.ai.providers.openai.apiKey}
                onChange={(e) =>
                  void updateAiProviderConfig('openai', { apiKey: e.target.value })
                }
                placeholder="sk-..."
                className="input-field flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg"
              />
              <button
                type="button"
                onClick={() => toggleShowKey('openai')}
                className="btn-ghost p-1.5 cursor-pointer"
              >
                {showKeys.openai ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              {settings.ai.providers.openai.apiKey && (
                <button
                  type="button"
                  onClick={() => void clearAiKey('openai')}
                  className="btn-ghost p-1.5 text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={settings.ai.providers.openai.model}
              onChange={(e) => void updateAiProviderConfig('openai', { model: e.target.value })}
              className="input-field w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              {OPENAI_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Claude */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] space-y-2.5">
            <span className="text-xs font-bold text-[var(--text-primary)] block">Anthropic Claude</span>
            <div className="flex gap-1.5">
              <input
                type={showKeys.claude ? 'text' : 'password'}
                value={settings.ai.providers.claude.apiKey}
                onChange={(e) =>
                  void updateAiProviderConfig('claude', { apiKey: e.target.value })
                }
                placeholder="sk-ant-..."
                className="input-field flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg"
              />
              <button
                type="button"
                onClick={() => toggleShowKey('claude')}
                className="btn-ghost p-1.5 cursor-pointer"
              >
                {showKeys.claude ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              {settings.ai.providers.claude.apiKey && (
                <button
                  type="button"
                  onClick={() => void clearAiKey('claude')}
                  className="btn-ghost p-1.5 text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={settings.ai.providers.claude.model}
              onChange={(e) => void updateAiProviderConfig('claude', { model: e.target.value })}
              className="input-field w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              {CLAUDE_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Ollama */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] space-y-2.5">
            <span className="text-xs font-bold text-[var(--text-primary)] block">Ollama (Lokální modely)</span>
            <input
              type="text"
              value={settings.ai.providers.ollama.baseUrl}
              onChange={(e) => void updateAiProviderConfig('ollama', { baseUrl: e.target.value })}
              placeholder="http://localhost:11434"
              className="input-field w-full px-2.5 py-1.5 text-xs font-mono rounded-lg"
            />
            <select
              value={settings.ai.providers.ollama.model}
              onChange={(e) => void updateAiProviderConfig('ollama', { model: e.target.value })}
              className="input-field w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              {OLLAMA_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4. Publikace na GitHub Pages */}
      <div className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[#1674bb]" />
              Publikace materiálů (GitHub Pages)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Vstup do aplikace již GitHub nevyžaduje. Osobní PAT se ukládá výhradně lokálně v IndexedDB pro exportní tlačítko.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="publishMode"
                checked={settings.publish.mode === 'personal_pat'}
                onChange={() => void updatePublishConfig({ mode: 'personal_pat' })}
              />
              <span>Vlastní lokální PAT</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="publishMode"
                checked={settings.publish.mode === 'school_proxy'}
                onChange={() => void updatePublishConfig({ mode: 'school_proxy' })}
              />
              <span>Školní proxy (@skolakrizik.cz)</span>
            </label>
          </div>
        </div>

        {settings.publish.mode === 'school_proxy' && (
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-[var(--text-primary)]">
                {authStatus === 'authenticated' && isTeacherVerified && user
                  ? `Školní publikační proxy je připravena (${user.email})`
                  : 'Školní publikační proxy vyžaduje přihlášení @skolakrizik.cz'}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Token GitHubu je bezpečně uložen na serveru; osobní PAT potřebujete jen jako záložní volbu.
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!(authStatus === 'authenticated' && isTeacherVerified) && (
                <button
                  type="button"
                  onClick={() => void signInWithSchoolGoogle()}
                  className="btn-primary px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Přihlásit @skolakrizik.cz
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFallbackPat((v) => !v)}
                className="btn-secondary px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                {showFallbackPat ? 'Skrýt záložní PAT' : 'Záložní vlastní PAT'}
              </button>
            </div>
          </div>
        )}

        {(settings.publish.mode === 'personal_pat' || showFallbackPat) && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Owner</label>
                <input
                  type="text"
                  value={githubOwner}
                  onChange={(e) => setGithubOwnerDraft(e.target.value)}
                  className="input-field w-full px-3 py-1.5 text-xs font-mono rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Repozitář</label>
                <input
                  type="text"
                  value={githubRepo}
                  onChange={(e) => setGithubRepoDraft(e.target.value)}
                  className="input-field w-full px-3 py-1.5 text-xs font-mono rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Větev</label>
                <input
                  type="text"
                  value={githubBranch}
                  onChange={(e) => setGithubBranchDraft(e.target.value)}
                  className="input-field w-full px-3 py-1.5 text-xs font-mono rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]">
                Osobní GitHub Personal Access Token (contents:write)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type={showKeys.pat ? 'text' : 'password'}
                  value={patInput}
                  onChange={(e) => setPatDraft(e.target.value)}
                  placeholder="Vložte svůj GitHub Personal Access Token..."
                  className="input-field flex-1 min-w-[220px] px-3 py-2 text-xs font-mono rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => toggleShowKey('pat')}
                  className="btn-secondary px-3 py-2 text-xs cursor-pointer"
                >
                  {showKeys.pat ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveAndVerifyPat()}
                  disabled={!isHydrated || isVerifyingPat}
                  className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {isVerifyingPat ? 'Ověřuji...' : 'Uložit a ověřit'}
                </button>
                {settings.publish.personalPat && (
                  <button
                    type="button"
                    onClick={() => void handleRemovePat()}
                    disabled={!isHydrated}
                    className="btn-ghost px-3 py-2 text-xs text-red-500 cursor-pointer disabled:opacity-50"
                  >
                    Odstranit PAT
                  </button>
                )}
              </div>
              {patStatusMsg && (
                <div
                  className={`p-2.5 rounded-xl text-xs border ${
                    patStatusMsg.ok
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                      : 'bg-red-500/10 text-red-600 dark:text-red-300 border-red-500/25'
                  }`}
                >
                  {patStatusMsg.text}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
