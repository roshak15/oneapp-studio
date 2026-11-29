import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BookOpen,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  KeyRound,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { QuizBank } from '../../core/types/content';
import type { StudyDocument } from '../../core/types/document';
import type { ProjectWorkspace } from '../../core/types/workspace';
import { useAuthSyncStore } from '../../core/store/useAuthSyncStore';
import { useNotifications } from '../../shared/ui/notifications';
import { buildClassroomShareUrl } from './exporters/classroomPublish';
import {
  buildStudentQuizShareUrl,
  buildStudentReadShareUrl,
  exportAttemptsCsv,
  fetchQuizAttempts,
  publishDocumentSnapshot,
  publishQuizToStudentPortal,
  toggleQuizActive,
  type QuizAttemptRecord,
} from './studentShareService';

interface StudentSharePanelProps {
  workspace: ProjectWorkspace;
  quizBank?: QuizBank | null;
  document: StudyDocument;
}

export const StudentSharePanel: React.FC<StudentSharePanelProps> = ({
  workspace,
  quizBank,
  document: docModel,
}) => {
  const notifications = useNotifications();
  const authStatus = useAuthSyncStore((s) => s.authStatus);
  const isTeacherVerified = useAuthSyncStore((s) => s.isTeacherVerified);
  const user = useAuthSyncStore((s) => s.user);
  const isOnline = useAuthSyncStore((s) => s.isOnline);
  const signInWithSchoolGoogle = useAuthSyncStore((s) => s.signInWithSchoolGoogle);

  const targets = workspace.publishedTargets;
  const currentPin = targets?.studentQuizPin;
  const currentQuizId = targets?.studentQuizId || workspace.quizBankId || workspace.id;
  const currentQuizActive = targets?.studentQuizActive ?? true;
  const currentShareId = targets?.studentShareId;
  const hasQuestions = Boolean(
    (quizBank?.questions.length || 0) > 0 || (docModel.quiz_bank?.length || 0) > 0
  );

  const [requireSchoolAuth, setRequireSchoolAuth] = useState<boolean>(
    Boolean(
      targets?.studentQuizRequireSchoolAuth ??
        quizBank?.settings.requireSchoolAuth ??
        docModel.quiz_settings?.requireSchoolAuth
    )
  );
  const [maxAttempts, setMaxAttempts] = useState<number>(
    quizBank?.settings.maxAttempts ?? docModel.quiz_settings?.maxAttempts ?? 1
  );
  const [isPublishingQuiz, setIsPublishingQuiz] = useState(false);
  const [isTogglingActive, setIsTogglingActive] = useState(false);
  const [isPublishingDoc, setIsPublishingDoc] = useState(false);
  const [quizPublishMode, setQuizPublishMode] = useState<'cloud' | 'local_fallback' | null>(
    null
  );
  const [docPublishMode, setDocPublishMode] = useState<'cloud' | 'local_fallback' | null>(null);
  const [quizQrState, setQuizQrState] = useState<{ url: string; dataUrl: string }>({
    url: '',
    dataUrl: '',
  });
  const [docQrState, setDocQrState] = useState<{ url: string; dataUrl: string }>({
    url: '',
    dataUrl: '',
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showAttempts, setShowAttempts] = useState(false);
  const [attempts, setAttempts] = useState<QuizAttemptRecord[]>([]);
  const [isLoadingAttempts, setIsLoadingAttempts] = useState(false);

  const isCloudReady = authStatus === 'authenticated' && isTeacherVerified && isOnline;
  const isQuizPublishedInCloud =
    quizPublishMode === 'cloud' ||
    (quizPublishMode === null && targets?.studentQuizPublishMode === 'cloud');
  const isDocPublishedInCloud =
    docPublishMode === 'cloud' ||
    (docPublishMode === null && targets?.studentSharePublishMode === 'cloud');
  const quizShareUrl = currentPin ? buildStudentQuizShareUrl(currentPin) : '';
  const docShareUrl = currentShareId ? buildStudentReadShareUrl(currentShareId) : '';
  const quizQrDataUrl = quizQrState.url === quizShareUrl ? quizQrState.dataUrl : '';
  const docQrDataUrl = docQrState.url === docShareUrl ? docQrState.dataUrl : '';

  useEffect(() => {
    if (!quizShareUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(quizShareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQuizQrState({ url: quizShareUrl, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setQuizQrState({ url: quizShareUrl, dataUrl: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [quizShareUrl]);

  useEffect(() => {
    if (!docShareUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(docShareUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setDocQrState({ url: docShareUrl, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setDocQrState({ url: docShareUrl, dataUrl: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [docShareUrl]);

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
        notifications.success('Odkaz zkopírován do schránky.');
      });
    }
  };

  const handlePublishQuiz = async (rotatePin = false) => {
    setIsPublishingQuiz(true);
    try {
      const res = await publishQuizToStudentPortal({
        workspace,
        quizBank,
        document: docModel,
        requireSchoolAuth,
        maxAttempts: requireSchoolAuth ? maxAttempts : undefined,
        rotatePin,
      });
      setQuizPublishMode(res.mode);
      notifications.success(
        res.mode === 'cloud'
          ? `Kvíz publikován do cloudu! PIN pro studenty: ${res.pin}`
          : `PIN ${res.pin} uložen pro lokální náhled (pro studenty na jiných zařízeních se přihlaste @skolakrizik.cz).`
      );
    } catch (err) {
      notifications.error(
        err instanceof Error ? err.message : 'Publikování kvízu selhalo.'
      );
    } finally {
      setIsPublishingQuiz(false);
    }
  };

  const handleToggleActive = async () => {
    if (!currentPin) return;
    setIsTogglingActive(true);
    try {
      await toggleQuizActive({
        quizId: currentQuizId,
        pin: currentPin,
        isActive: !currentQuizActive,
      });
      notifications.info(
        !currentQuizActive ? 'Kvíz byl znovu otevřen pro studenty.' : 'Kvíz byl uzavřen.'
      );
    } catch (err) {
      notifications.error(
        err instanceof Error ? err.message : 'Změna stavu kvízu selhala.'
      );
    } finally {
      setIsTogglingActive(false);
    }
  };

  const handlePublishDoc = async () => {
    setIsPublishingDoc(true);
    try {
      const res = await publishDocumentSnapshot({
        workspace,
        document: docModel,
        quizPin: currentPin,
      });
      setDocPublishMode(res.mode);
      notifications.success(
        res.mode === 'cloud'
          ? 'Studijní výpisky byly publikovány do Studentského portálu!'
          : 'Odkaz výpisků uložen pro lokální náhled.'
      );
    } catch (err) {
      notifications.error(
        err instanceof Error ? err.message : 'Publikování výpisků selhalo.'
      );
    } finally {
      setIsPublishingDoc(false);
    }
  };

  const handleLoadAttempts = async () => {
    if (!user?.uid) {
      notifications.info('Pro načtení odevzdaných výsledků se přihlaste účtem @skolakrizik.cz.');
      return;
    }
    setShowAttempts(true);
    setIsLoadingAttempts(true);
    try {
      const list = await fetchQuizAttempts(currentQuizId, user.uid);
      setAttempts(list);
    } catch (err) {
      notifications.error(
        err instanceof Error ? err.message : 'Nepodařilo se načíst výsledky studentů.'
      );
    } finally {
      setIsLoadingAttempts(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 pt-8 space-y-5">
      {/* Cloud / Local status bar */}
      <div className="p-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <Cloud className={`w-4 h-4 ${isCloudReady ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`} />
          <div>
            <div className="font-bold text-[var(--text-primary)]">
              Studentský portál (/play) — PIN, QR kódy a výsledky
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {isCloudReady
                ? `Připraveno k publikaci do cloudu jako ${user?.email}`
                : 'Lokální náhled — pro studenty na jiných zařízeních se přihlaste @skolakrizik.cz'}
            </div>
          </div>
        </div>

        {!isCloudReady && (
          <button
            type="button"
            onClick={() => void signInWithSchoolGoogle()}
            className="btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer"
          >
            Přihlásit @skolakrizik.cz
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1: Kvíz pro studenty (PIN + QR) */}
        <div className="p-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[var(--primary-hover)]" />
                Kvíz pro studenty (PIN + QR)
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Studenti zadají 6místný PIN na <code>/play</code>; správné odpovědi zůstávají bezpečně na serveru.
              </p>
            </div>
            {currentPin && (
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-bold border shrink-0 ${
                  isQuizPublishedInCloud
                    ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/25'
                    : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                }`}
              >
                {isQuizPublishedInCloud ? 'Publikováno v cloudu' : 'Lokální náhled'}
              </span>
            )}
          </div>

          <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] space-y-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={requireSchoolAuth}
                onChange={(e) => setRequireSchoolAuth(e.target.checked)}
              />
              <span>Zkouškový režim (@skolakrizik.cz)</span>
            </label>
            {requireSchoolAuth && (
              <div className="flex items-center gap-2 pl-6">
                <span className="text-xs text-[var(--text-secondary)]">Max. pokusů na studenta:</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Math.max(1, Number(e.target.value) || 1))}
                  className="input-field w-16 px-2 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {currentPin ? (
            <div className="p-4 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-highlight)] flex flex-col sm:flex-row items-center gap-4">
              {quizQrDataUrl && (
                <div className="p-2 bg-white rounded-lg shrink-0 shadow-xs">
                  <img src={quizQrDataUrl} alt="QR kód kvízu" className="w-28 h-28" />
                </div>
              )}
              <div className="flex-1 space-y-2 text-center sm:text-left min-w-0">
                <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-bold">
                  PIN hodiny
                </div>
                <div className="text-3xl font-black font-mono [font-variant-numeric:tabular-nums] tracking-[0.2em] text-[var(--primary-hover)]">
                  {currentPin}
                </div>
                <div className="text-xs font-mono text-[var(--text-secondary)] truncate">
                  {quizShareUrl}
                </div>
                <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopy('quiz', quizShareUrl)}
                    className="btn-secondary px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'quiz' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Kopírovat odkaz
                  </button>
                  <button
                    type="button"
                    disabled={isTogglingActive}
                    onClick={() => void handleToggleActive()}
                    className="btn-secondary px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {currentQuizActive ? (
                      <>
                        <Lock className="w-3.5 h-3.5 text-amber-800 dark:text-amber-300" /> Uzavřít
                      </>
                    ) : (
                      <>
                        <LockOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" /> Otevřít
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-[var(--border-default)] text-center text-xs text-[var(--text-secondary)]">
              {hasQuestions
                ? 'Klikněte níže pro vygenerování 6místného PIN kódu a QR kódu pro třídu.'
                : 'Tento materiál zatím neobsahuje žádné otázky v Bance úloh.'}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!hasQuestions || isPublishingQuiz}
              onClick={() => void handlePublishQuiz(false)}
              className="btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {isPublishingQuiz
                ? 'Publikuji...'
                : currentPin
                  ? 'Publikovat / Aktualizovat kvíz'
                  : 'Vygenerovat PIN a publikovat'}
            </button>
            {currentPin && (
              <button
                type="button"
                disabled={isPublishingQuiz}
                onClick={() => void handlePublishQuiz(true)}
                className="btn-secondary px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Nový PIN
              </button>
            )}
            {isCloudReady && currentPin && (
              <button
                type="button"
                onClick={() => void handleLoadAttempts()}
                className="btn-secondary px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
              >
                <Users className="w-3.5 h-3.5" /> Výsledky studentů
              </button>
            )}
          </div>
        </div>

        {/* Card 2: Studijní výpisky pro studenty (/play/read/:shareId) */}
        <div className="p-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                Studijní výpisky pro studenty (/play/read)
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Čistý read-only odkaz s osnovou H1–H3 a bibliografií (bez odpovědí testu).
              </p>
            </div>
            {currentShareId && (
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-bold border shrink-0 ${
                  isDocPublishedInCloud
                    ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/25'
                    : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                }`}
              >
                {isDocPublishedInCloud ? 'Sdíleno v cloudu' : 'Lokální náhled'}
              </span>
            )}
          </div>

          {currentShareId ? (
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex flex-col sm:flex-row items-center gap-4">
              {docQrDataUrl && (
                <div className="p-2 bg-white rounded-lg shrink-0 shadow-xs">
                  <img src={docQrDataUrl} alt="QR kód výpisků" className="w-24 h-24" />
                </div>
              )}
              <div className="flex-1 space-y-2 min-w-0">
                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  Odkaz na výpisky
                </div>
                <div className="text-xs font-mono text-[var(--text-secondary)] break-all">
                  {docShareUrl}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopy('doc', docShareUrl)}
                    className="btn-secondary px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'doc' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Kopírovat odkaz
                  </button>
                  <a
                    href={buildClassroomShareUrl(docShareUrl, docModel.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" /> Sdílet do Google Classroom
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-[var(--border-default)] text-center text-xs text-[var(--text-secondary)]">
              Vytvořte čistý studentský odkaz na výpisky bez odpovědníku testu.
            </div>
          )}

          <button
            type="button"
            disabled={isPublishingDoc}
            onClick={() => void handlePublishDoc()}
            className="btn-secondary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
            {isPublishingDoc
              ? 'Publikuji...'
              : currentShareId
                ? 'Aktualizovat výpisky pro studenty'
                : 'Publikovat výpisky do /play/read'}
          </button>
        </div>
      </div>

      {/* Attempts table */}
      {showAttempts && (
        <div className="p-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--primary-hover)]" />
              Výsledky studentů ({attempts.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleLoadAttempts()}
                disabled={isLoadingAttempts}
                className="btn-secondary px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAttempts ? 'animate-spin' : ''}`} />
                Obnovit
              </button>
              {attempts.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportAttemptsCsv(attempts, docModel.title)}
                  className="btn-primary px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Stáhnout CSV
                </button>
              )}
            </div>
          </div>

          {isLoadingAttempts ? (
            <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
              Načítám pokusy studentů...
            </div>
          ) : attempts.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
              Zatím nebyly odevzdány žádné pokusy pro tento kvíz.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-xs uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Skóre</th>
                    <th className="py-2 pr-3">Úspěšnost</th>
                    <th className="py-2 pr-3">Známka</th>
                    <th className="py-2 pr-3">Čas</th>
                    <th className="py-2">Anti-Cheat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {attempts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 pr-3">
                        <div className="font-bold text-[var(--text-primary)]">{a.studentName}</div>
                        {(a.studentEmail || a.studentClass) && (
                          <div className="text-xs text-[var(--text-secondary)]">
                            {[a.studentClass, a.studentEmail].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-3 font-mono [font-variant-numeric:tabular-nums]">
                        {a.score} / {a.maxScore}
                      </td>
                      <td className="py-2 pr-3 font-bold [font-variant-numeric:tabular-nums] text-[var(--primary-hover)]">{a.percent} %</td>
                      <td className="py-2 pr-3 font-black [font-variant-numeric:tabular-nums]">{a.grade}</td>
                      <td className="py-2 pr-3 font-mono [font-variant-numeric:tabular-nums]">{a.durationSec} s</td>
                      <td className="py-2">
                        {a.cheated ? (
                          <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300 font-bold">
                            <ShieldAlert className="w-3.5 h-3.5" /> Diskvalifikováno
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--text-secondary)]">
                            Penalizováno: {a.antiCheatLog?.penalizedIncidents ?? 0} · Tol.:{' '}
                            {a.antiCheatLog?.toleratedIncidents ?? 0}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
