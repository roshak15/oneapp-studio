import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Download,
  X,
  FileCode,
  Printer,
  Copy,
  Check,
  Loader2,
  Presentation,
  Upload,
  Layers,
  GraduationCap,
  FileText,
  CloudUpload,
  Database,
  Key,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { LectureDeck } from '../../core/types/presentation';
import { StudyDocument } from '../../core/types/document';
import { fireConfetti } from '../../shared/ui/confetti';
import { generateGasScript } from './exporters/gasGenerator';
import { exportRegistry } from './exporters/registry';
import { buildDocumentPrintHtml } from './exporters/printDocument';
import { useNotifications } from '../../shared/ui/notifications';
import {
  saveGitHubPat,
  clearGitHubPat,
  getGitHubTokenSource,
  verifyGitHubAccess,
  getEffectivePublishConfig,
} from './githubPublisher';
import { PublishClientError } from './githubPublishClient';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { useAuthSyncStore } from '../../core/store/useAuthSyncStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import {
  downloadPortablePackage,
  exportWorkspaceToPortablePackage,
} from '../../services/sync/portablePackage';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  deck: LectureDeck;
  document?: StudyDocument;
  activeViewMode?: 'presentation' | 'document' | 'test';
  initialTab?: ExportTab;
  /** Přepne aplikaci na Návrhář testů a spustí tisk — testový list musí být vykreslený. */
  onRequestTestPrint?: () => void;
  onPublished?: (info: { publicUrl: string; shareUrl: string }) => void;
}

type ExportTab = 'slides' | 'document' | 'classroom' | 'tests';

const TAB_FOR_VIEW: Record<'presentation' | 'document' | 'test', ExportTab> = {
  presentation: 'slides',
  document: 'document',
  test: 'tests',
};

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Dialog exportu. Veškerá logika generování žije v `src/export/*`
 * (čisté funkce), tady zůstává jen stav UI a napojení na tlačítka.
 */
export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  deck,
  document: doc,
  activeViewMode,
  initialTab,
  onRequestTestPrint,
  onPublished,
}) => {
  const notifications = useNotifications();
  const defaultTabForView: ExportTab =
    initialTab || (activeViewMode ? TAB_FOR_VIEW[activeViewMode] : 'slides');
  const syncKey = `${isOpen}:${initialTab || activeViewMode}`;
  const [tabOverride, setTabOverride] = useState<{ syncKey: string; tab: ExportTab } | null>(null);
  const activeTab = tabOverride?.syncKey === syncKey ? tabOverride.tab : defaultTabForView;
  const setActiveTab = (tab: ExportTab) => setTabOverride({ syncKey, tab });

  const settingsPublish = useSettingsStore((s) => s.settings.publish);
  const isSettingsHydrated = useSettingsStore((s) => s.isHydrated);
  const updatePublishConfig = useSettingsStore((s) => s.updatePublishConfig);
  const authStatus = useAuthSyncStore((s) => s.authStatus);
  const isTeacherVerified = useAuthSyncStore((s) => s.isTeacherVerified);
  const user = useAuthSyncStore((s) => s.user);
  const isSigningIn = useAuthSyncStore((s) => s.isSigningIn);
  const signInWithSchoolGoogle = useAuthSyncStore((s) => s.signInWithSchoolGoogle);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const fallbackConfig = getEffectivePublishConfig();
  const publishConfig = isSettingsHydrated
    ? {
        owner: settingsPublish.githubOwner || fallbackConfig.owner,
        repo: settingsPublish.githubRepo || fallbackConfig.repo,
        branch: settingsPublish.githubBranch || fallbackConfig.branch,
        mode: settingsPublish.mode,
      }
    : {
        ...fallbackConfig,
        mode: settingsPublish.mode,
      };
  const [selectedBranch, setSelectedBranch] = useState<string>('main');
  const [showGasCode, setShowGasCode] = useState(false);
  const [isExportingDocPdf, setIsExportingDocPdf] = useState(false);
  const [isExportingVisualPdf, setIsExportingVisualPdf] = useState(false);
  const [isExportingPptx, setIsExportingPptx] = useState(false);
  const [isPublishingClassroom, setIsPublishingClassroom] = useState(false);
  const [isPublishingDocument, setIsPublishingDocument] = useState(false);
  const [isUploadingCustomHtml, setIsUploadingCustomHtml] = useState(false);
  const [publishedUrlInfo, setPublishedUrlInfo] = useState<{ publicUrl: string; shareUrl: string } | null>(null);
  
  // GitHub token správa
  const [githubPatInput, setGithubPatInput] = useState('');
  const [showGithubConfig, setShowGithubConfig] = useState(false);
  const [githubTokenSource, setGithubTokenSource] = useState(() => getGitHubTokenSource());
  const [isVerifyingGithub, setIsVerifyingGithub] = useState(false);
  const [githubVerifyMsg, setGithubVerifyMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const printTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (printTimerRef.current !== null) clearTimeout(printTimerRef.current);
  }, []);

  // Šablona PPTX – UI zatím nabízí jen čistou školní šablonu;
  // `exportDeckIntoTemplate` umí i vlastní soubor, až se pro něj přidá ovládání.
  const [textOnlyMode, setTextOnlyMode] = useState(false);
  const [isInjecting, setIsInjecting] = useState(false);

  // Apps Script se počítá pouze když je modal otevřený a sekce kód je rozbalená
  const gasScript = useMemo(() => {
    if (!isOpen || !doc || !showGasCode) return '';
    return generateGasScript(doc);
  }, [isOpen, doc, showGasCode]);

  if (!isOpen) return null;

  /* ------------------------------ prezentace ------------------------------ */

  const handleDownloadHtml = () => {
    try {
      exportRegistry.presentationHtml.run(deck);
      fireConfetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    } catch (err) {
      notifications.error(`Export HTML se nepodařil: ${errorMessage(err)}`);
    }
  };

  /**
   * Export do PPTX — nativní prvky, žádné screenshoty.
   * Kód, terminál, tabulky, obrázky i diagramy se skládají přes pptxComposer,
   * který zároveň hlídá autofit, aby nic nepřetékalo mimo snímek.
   */
  const handleDownloadPptx = async () => {
    setIsExportingPptx(true);
    try {
      await exportRegistry.presentationPptx.run(deck);
      fireConfetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
    } catch (err) {
      console.error('PPTX export error:', err);
      notifications.error(`Export do PPTX se nepodařil: ${errorMessage(err)}`);
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleInjectIntoSelectedTemplate = async () => {
    setIsInjecting(true);
    try {
      await exportRegistry.presentationTemplate.run({
        deck,
        options: { source: 'clean_spse', customFile: null, textOnlyMode },
      });
      fireConfetti({ particleCount: 80, spread: 90, origin: { y: 0.6 } });
    } catch (err) {
      console.error('Template injection error:', err);
      notifications.error(`Chyba při vkládání do šablony: ${errorMessage(err)}`);
    } finally {
      setIsInjecting(false);
    }
  };

  /* ------------------------------- výpisky -------------------------------- */

  const handlePrintDocumentA4 = () => {
    if (!doc) return;
    setIsExportingDocPdf(true);
    try {
      if (!exportRegistry.documentPrint.run(doc)) {
        notifications.error('Tiskové okno bylo zablokováno. Povolte vyskakovací okna a zkuste tisk znovu.');
      }
    } catch (err) {
      notifications.error(`Tisk dokumentu se nepodařil: ${errorMessage(err)}`);
    } finally {
      setIsExportingDocPdf(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!doc) return;
    try {
      exportRegistry.documentMarkdown.run(doc);
    } catch (err) {
      notifications.error(`Export Markdown se nepodařil: ${errorMessage(err)}`);
    }
  };

  const handleDownloadDocHtml = () => {
    if (!doc) return;
    try {
      exportRegistry.documentHtml.run(doc);
      fireConfetti({ particleCount: 30, spread: 40 });
    } catch (err) {
      notifications.error(`Export HTML se nepodařil: ${errorMessage(err)}`);
    }
  };

  const handleDownloadVisualPdf = async () => {
    if (!doc) return;
    setIsExportingVisualPdf(true);
    let targetElement = document.getElementById('spse-document-paper');
    let tempDiv: HTMLDivElement | null = null;

    try {
      if (!targetElement) {
        tempDiv = document.createElement('div');
        tempDiv.id = 'temp-spse-pdf-render';
        tempDiv.style.position = 'absolute';
        tempDiv.style.left = '0';
        tempDiv.style.top = '0';
        tempDiv.style.zIndex = '-9999';
        tempDiv.style.width = '794px';
        tempDiv.style.background = '#ffffff';
        tempDiv.style.color = '#0f172a';
        tempDiv.style.padding = '32px';
        tempDiv.style.fontFamily = 'Arial, sans-serif';
        // Vložíme obsah, ale odstraníme skripty a event handlery, které by mohly vyvolat tiskový dialog nebo XSS
        const rawHtml = buildDocumentPrintHtml(doc);
        const bodyContent = rawHtml.substring(rawHtml.indexOf('<body>') + 6, rawHtml.lastIndexOf('</body>'));
        const cleanContent = bodyContent
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/\bon\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi, '');
        
        tempDiv.innerHTML = `
          <style>
            #temp-spse-pdf-render table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 11px; text-align: left; }
            #temp-spse-pdf-render th, #temp-spse-pdf-render td { border: 1px solid #cbd5e1; padding: 8px; }
            #temp-spse-pdf-render th { font-weight: bold; background: #f1f5f9; }
          </style>
          ${cleanContent}
        `;
        document.body.appendChild(tempDiv);
        targetElement = tempDiv;
      }

      // Dynamický import knihovny pouze když je potřeba
      const html2pdf = (await import('html2pdf.js')).default;
      const safeTitle = (doc.title || 'vypisky').replace(/[^a-z0-9]/gi, '_').toLowerCase();
      const opt = {
        margin:       10,
        filename:     `${safeTitle}_1_1.pdf`,
        image:        { type: 'jpeg' as const, quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true, logging: false },
        jsPDF:        { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
      };
      await html2pdf().set(opt).from(targetElement).save();
      fireConfetti({ particleCount: 50, spread: 60 });
    } catch (err) {
      notifications.error(`Chyba při generování vizuálního PDF: ${errorMessage(err)}`);
    } finally {
      if (tempDiv && tempDiv.parentNode) {
        tempDiv.parentNode.removeChild(tempDiv);
      }
      setIsExportingVisualPdf(false);
    }
  };

  /* ------------------------------- classroom ------------------------------ */

  const handleSaveGithubPat = async () => {
    const clean = githubPatInput.trim();
    if (!clean) {
      notifications.error('Vložte platný GitHub Personal Access Token.');
      return;
    }
    saveGitHubPat(clean);
    setGithubTokenSource(getGitHubTokenSource());
    setIsVerifyingGithub(true);
    setGithubVerifyMsg(null);
    const result = await verifyGitHubAccess(clean);
    setIsVerifyingGithub(false);
    if (result.ok) {
      notifications.success(result.message);
      setGithubVerifyMsg({ ok: true, text: result.message });
      setShowGithubConfig(false);
      setGithubPatInput('');
    } else {
      notifications.error(`Chyba ověření: ${result.message}`);
      setGithubVerifyMsg({ ok: false, text: result.message });
    }
  };

  const handleClearGithubPat = () => {
    clearGitHubPat();
    setGithubTokenSource(getGitHubTokenSource());
    setGithubVerifyMsg(null);
    notifications.info('GitHub PAT byl odstraněn.');
  };

  const handleVerifyCurrentToken = async () => {
    setIsVerifyingGithub(true);
    setGithubVerifyMsg(null);
    const result = await verifyGitHubAccess();
    setIsVerifyingGithub(false);
    if (result.ok) {
      notifications.success(result.message);
      setGithubVerifyMsg({ ok: true, text: result.message });
    } else {
      notifications.error(result.message);
      setGithubVerifyMsg({ ok: false, text: result.message });
      setShowGithubConfig(true);
    }
  };

  const handlePublishError = (err: unknown, prefix: string) => {
    const msg = errorMessage(err);
    notifications.error(`${prefix}: ${msg}`);
    if (err instanceof PublishClientError) {
      if (err.code === 'MISSING_PAT') {
        setShowGithubConfig(true);
      }
      return;
    }
    if (
      publishConfig.mode === 'personal_pat' &&
      (msg.includes('Bad credentials') || msg.includes('token') || msg.includes('Token'))
    ) {
      setShowGithubConfig(true);
    }
  };

  const handlePublishToClassroom = async () => {
    setIsPublishingClassroom(true);
    try {
      const result = await exportRegistry.classroomPresentation.run({ deck, targetBranch: selectedBranch });
      const info = { publicUrl: result.publicUrl, shareUrl: result.shareUrl };
      setPublishedUrlInfo(info);
      onPublished?.(info);
      if (!result.opened) {
        notifications.info('Publikováno na GitHub Pages. Otevřete Google Classroom tlačítkem níže.');
      } else {
        notifications.success('Prezentace byla úspěšně nasdílena do Google Classroom!');
      }
      fireConfetti({ particleCount: 100, spread: 90, origin: { y: 0.6 } });
    } catch (err) {
      handlePublishError(err, 'Nepodařilo se publikovat do Google Classroom');
    } finally {
      setIsPublishingClassroom(false);
    }
  };

  const handlePublishDocumentToClassroom = async () => {
    if (!doc) {
      notifications.error('Výpisky nejsou k dispozici.');
      return;
    }
    setIsPublishingDocument(true);
    try {
      const result = await exportRegistry.classroomDocument.run({ doc, targetBranch: selectedBranch });
      const info = { publicUrl: result.publicUrl, shareUrl: result.shareUrl };
      setPublishedUrlInfo(info);
      onPublished?.(info);
      if (!result.opened) {
        notifications.info('Výpisky publikovány na GitHub Pages. Otevřete Google Classroom tlačítkem níže.');
      } else {
        notifications.success('Výpisky byly úspěšně nasdíleny do Google Classroom!');
      }
      fireConfetti({ particleCount: 100, spread: 90, origin: { y: 0.6 } });
    } catch (err) {
      handlePublishError(err, 'Nepodařilo se publikovat výpisky do Google Classroom');
    } finally {
      setIsPublishingDocument(false);
    }
  };

  const handleCustomHtmlUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCustomHtml(true);
    try {
      const content = await file.text();
      const result = await exportRegistry.classroomHtml.run({ filename: file.name, html: content, targetBranch: selectedBranch });
      const info = { publicUrl: result.publicUrl, shareUrl: result.shareUrl };
      setPublishedUrlInfo(info);
      onPublished?.(info);
      if (!result.opened) {
        notifications.info('HTML publikováno na GitHub Pages. Otevřete Google Classroom tlačítkem níže.');
      } else {
        notifications.success('HTML bylo úspěšně nasdíleno do Google Classroom!');
      }
      fireConfetti({ particleCount: 100, spread: 90, origin: { y: 0.6 } });
    } catch (err) {
      handlePublishError(err, 'Nepodařilo se publikovat do Google Classroom');
    } finally {
      setIsUploadingCustomHtml(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadPortablePackage = async () => {
    if (!activeWorkspaceId) return;
    try {
      const pkg = await exportWorkspaceToPortablePackage(activeWorkspaceId);
      downloadPortablePackage(pkg, deck.title);
      notifications.success('Přenositelný balíček .oneapp.json byl stažen.');
    } catch (err) {
      notifications.error(`Export .oneapp.json selhal: ${errorMessage(err)}`);
    }
  };

  /* ------------------------------ banka úloh ------------------------------ */

  const handleDownloadTestsJson = () => {
    if (!doc || !doc.quiz_bank) return;
    try {
      exportRegistry.testsJson.run(doc);
    } catch (err) {
      notifications.error(`Export banky úloh se nepodařil: ${errorMessage(err)}`);
    }
  };

  const handleDownloadMoodle = () => {
    if (!doc) return;
    try {
      exportRegistry.testsMoodle.run(doc);
      fireConfetti({ particleCount: 30, spread: 40 });
    } catch (err) {
      notifications.error(`Export pro Moodle se nepodařil: ${errorMessage(err)}`);
    }
  };

  const handleCopyGasScript = async () => {
    try {
      await navigator.clipboard.writeText(gasScript);
      notifications.success('Zkopírováno!');
    } catch (err) {
      notifications.error(`Kopírování se nezdařilo: ${errorMessage(err)}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 backdrop-blur-xs flex items-center justify-center p-4 bg-black/60">
      <div className="w-full max-w-xl rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200 bg-[var(--bg-surface)] border border-[var(--border-default)]">
        <div className="px-6 py-4 flex items-center justify-between bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Download className="w-5 h-5 text-[var(--primary-hover)]" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">Export a publikace materiálů</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-6 pt-3 flex gap-2 bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] overflow-x-auto">
          <button onClick={() => setActiveTab('slides')} className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'slides' ? 'border-[var(--primary)] text-[var(--primary-hover)]' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}><Presentation className="w-4 h-4" /> Prezentace</button>
          <button onClick={() => setActiveTab('document')} className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'document' ? 'border-[var(--primary)] text-[var(--primary-hover)]' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}><FileText className="w-4 h-4" /> Výpisky</button>
          <button onClick={() => setActiveTab('classroom')} className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'classroom' ? 'border-emerald-600 text-emerald-700 dark:text-emerald-300' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}><GraduationCap className="w-4 h-4" /> Google Classroom</button>
          <button onClick={() => setActiveTab('tests')} className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'tests' ? 'border-[var(--primary)] text-[var(--primary-hover)]' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}><Database className="w-4 h-4" /> Banka úloh</button>
        </div>

        <div className="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
          {activeTab === 'slides' && (
            <>
              <div className="p-3.5 rounded-xl transition-all flex flex-wrap gap-3 items-center justify-between bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]"><FileCode className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">HTML prezentace</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Reveal.js se speaker notes.</p></div>
                </div>
                <button onClick={handleDownloadHtml} className="btn-primary px-3.5 py-2 text-xs cursor-pointer">Stáhnout interaktivní HTML</button>
              </div>

              <div className="p-3.5 rounded-xl transition-all space-y-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300"><Presentation className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Stáhnout prezentaci (.pptx)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">{deck.template === 'op2' ? 'OP2: modrý pruh a bílé logo školy.' : 'Standardní PowerPoint.'} Titulní strana, obsah a uvedené zdroje.</p></div>
                </div>
                <div className="pt-2 flex flex-wrap gap-3 items-center justify-end border-t border-[var(--border-subtle)]">
                  <button onClick={handleDownloadPptx} disabled={isExportingPptx} className="px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors bg-amber-700 hover:bg-amber-800 text-white cursor-pointer disabled:opacity-50">{isExportingPptx ? <Loader2 className="w-4 h-4 animate-spin" /> : <Presentation className="w-4 h-4" />}{isExportingPptx ? 'Generuji...' : 'Stáhnout prezentaci (.pptx)'}</button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl transition-all space-y-3 bg-[var(--primary-highlight)] border border-[var(--primary)]/35">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] text-[var(--primary-hover)]"><Layers className="w-5 h-5" /></div>
                  <div>
                    <div className="flex items-center gap-2"><h4 className="text-xs font-bold text-[var(--text-primary)]">Původní školní vzhled (.pptx)</h4></div>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">Samostatný starší export se zeleno-oranžovým akcentem. Nepoužívá OP2; pro OP2 zvolte „Stáhnout prezentaci (.pptx)“.</p>
                  </div>
                </div>
                <div className="pt-2 flex flex-wrap gap-3 items-center justify-between border-t border-[var(--border-subtle)]">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-[var(--text-primary)]">
                    <input type="checkbox" checked={textOnlyMode} onChange={(e) => setTextOnlyMode(e.target.checked)} className="w-4 h-4 rounded cursor-pointer accent-[var(--primary)]"/>
                    <span>Čistý textový mód</span>
                  </label>
                  <button onClick={handleInjectIntoSelectedTemplate} disabled={isInjecting} className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer">{isInjecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}{isInjecting ? 'Vkládám data...' : 'Exportovat do šablony'}</button>
                </div>
              </div>
              {activeWorkspaceId && (
                <div className="p-3.5 rounded-xl flex items-center justify-between bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]"><Download className="w-5 h-5" /></div>
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)]">Přenositelný balíček (.oneapp.json)</h4>
                      <p className="text-xs mt-0.5 text-[var(--text-secondary)]">Kompletní lekce (výpisky, snímky, test i vazby ŠVP) bez API klíčů a tokenů.</p>
                    </div>
                  </div>
                  <button onClick={() => void handleDownloadPortablePackage()} className="btn-secondary px-3.5 py-2 text-xs cursor-pointer">
                    Stáhnout .oneapp.json
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === 'document' && (
            <>
              <div className="p-3.5 rounded-xl transition-all flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]"><Printer className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Tisk skript do PDF (A4)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Vysází skripta s kapitolami, diagramy a testovými otázkami.</p></div>
                </div>
                <button onClick={handlePrintDocumentA4} disabled={isExportingDocPdf || !doc} className="btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"><Printer className="w-4 h-4" /> Vytisknout / PDF</button>
              </div>
              <div className="p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300"><Download className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Stáhnout PDF (1:1 Vizuální podoba)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Vygeneruje offline PDF přesně tak, jak to vidíš v editoru bez tiskového dialogu.</p></div>
                </div>
                <button onClick={handleDownloadVisualPdf} disabled={isExportingVisualPdf || !doc} className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"><Download className="w-4 h-4" /> {isExportingVisualPdf ? 'Generuji...' : 'Stáhnout 1:1 PDF'}</button>
              </div>
              <div className="p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-[var(--bg-inset)] text-[var(--text-secondary)]"><FileText className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Stáhnout Markdown (.md)</h4></div>
                </div>
                <button onClick={handleDownloadMarkdown} disabled={!doc} className="btn-secondary px-3.5 py-2 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0">Stáhnout .md</button>
              </div>
              <div className="p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-sky-500/12 text-sky-800 dark:text-sky-300"><FileCode className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Stáhnout HTML (.html)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Offline formát včetně veškeré grafiky, diagramů a barev.</p></div>
                </div>
                <button onClick={handleDownloadDocHtml} disabled={!doc} className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"><Download className="w-4 h-4" /> Stáhnout HTML</button>
              </div>
              <div className="p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"><CloudUpload className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Sdílet výpisky do Google Classroom</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Publikuje interaktivní HTML výpisky online a předá odkaz do Učebny.</p></div>
                </div>
                <button onClick={() => setActiveTab('classroom')} disabled={!doc} className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"><CloudUpload className="w-4 h-4 text-emerald-700 dark:text-emerald-300" /> Sdílet do Učebny</button>
              </div>
            </>
          )}

          {activeTab === 'classroom' && (
            <div className="p-5 rounded-xl flex flex-col items-center text-center space-y-4 bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
              <div className="space-y-1.5">
                <h4 className="text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2">
                  <GraduationCap className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <span>Publikovat do Google Classroom</span>
                </h4>
                <p className="text-xs max-w-md mx-auto text-[var(--text-secondary)]">Vytvoří webovou stránku na GitHub Pages a připojí ji jako nový studijní materiál do kurzu v Google Classroom.</p>
              </div>
              <div className="mt-2 mb-2 flex flex-wrap items-center justify-center gap-3 w-full max-w-lg">
                <div className="flex items-center gap-2">
                  <label htmlFor="branch-select" className="text-xs font-bold text-[var(--text-secondary)]">Cílová složka:</label>
                  <select
                    id="branch-select"
                    value={selectedBranch}
                    onChange={(e) => setSelectedBranch(e.target.value)}
                    className="px-2 py-1 text-xs border border-[var(--border-subtle)] rounded bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  >
                    <option value="main">Hlavní (bez složky)</option>
                    <option value="2OP">2OP</option>
                    <option value="3OP">3OP</option>
                    <option value="4OP">4OP</option>
                    <option value="4Ky">4Ky</option>
                  </select>
                </div>

                {publishConfig.mode === 'school_proxy' ? (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-md border flex items-center gap-1.5 ${
                        authStatus === 'authenticated' && isTeacherVerified && user
                          ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                          : 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {authStatus === 'authenticated' && isTeacherVerified && user ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {authStatus === 'authenticated' && isTeacherVerified && user
                          ? `Školní proxy: ${user.email}`
                          : 'Školní proxy: vyžaduje @skolakrizik.cz přihlášení'}
                      </span>
                    </span>
                    {!(authStatus === 'authenticated' && isTeacherVerified) && (
                      <button
                        type="button"
                        disabled={isSigningIn}
                        onClick={() => void signInWithSchoolGoogle()}
                        className="btn-primary px-2.5 py-1 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isSigningIn ? 'Přihlašuji...' : 'Přihlásit @skolakrizik.cz'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void updatePublishConfig({ mode: 'personal_pat' });
                        setShowGithubConfig(true);
                      }}
                      className="text-xs px-2.5 py-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Použít vlastní PAT
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowGithubConfig(!showGithubConfig)}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-md border flex items-center gap-1.5 transition-colors cursor-pointer ${
                      githubTokenSource !== 'none'
                        ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20'
                    }`}
                  >
                    {githubTokenSource !== 'none' ? <ShieldCheck className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                    <span>
                      GitHub: {githubTokenSource === 'pat' ? 'Vlastní PAT' : githubTokenSource === 'oauth' ? 'OAuth' : 'Nenastaven'}
                    </span>
                    <Key className="w-3 h-3 opacity-70" />
                  </button>
                )}
              </div>

              {/* GitHub Token konfigurace — pouze v režimu personal_pat nebo na vyžádání */}
              {(showGithubConfig || (publishConfig.mode === 'personal_pat' && githubTokenSource === 'none')) && (
                <div className="w-full max-w-lg p-3.5 rounded-xl text-left bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                      <Key className="w-4 h-4 text-[var(--primary-hover)]" /> Nastavení GitHub přístupu ({publishConfig.owner}/{publishConfig.repo})
                    </span>
                    {githubTokenSource !== 'none' && (
                      <button onClick={() => setShowGithubConfig(false)} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs cursor-pointer">
                        Zavřít
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Pro nahrávání na GitHub Pages vložte svůj GitHub <strong>Personal Access Token (classic)</strong> s oprávněním <code>repo</code>. Token se ukládá bezpečně pouze do vašeho prohlížeče.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={githubPatInput}
                      onChange={(e) => setGithubPatInput(e.target.value)}
                      placeholder="Vložte svůj GitHub Personal Access Token..."
                      className="flex-1 bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-lg px-3 py-1.5 text-xs outline-none focus:border-[var(--primary)] font-mono"
                    />
                    <button
                      onClick={handleSaveGithubPat}
                      disabled={isVerifyingGithub || !githubPatInput.trim()}
                      className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1 font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {isVerifyingGithub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Uložit a ověřit
                    </button>
                  </div>
                  {githubVerifyMsg && (
                    <div className={`p-2 rounded text-xs border ${githubVerifyMsg.ok ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25' : 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25'}`}>
                      {githubVerifyMsg.text}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)] text-xs">
                    <button
                      onClick={handleVerifyCurrentToken}
                      disabled={isVerifyingGithub || githubTokenSource === 'none'}
                      className="text-[var(--primary-hover)] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      Otestovat aktuální spojení
                    </button>
                    {githubTokenSource === 'pat' && (
                      <button
                        onClick={handleClearGithubPat}
                        className="text-red-700 dark:text-red-300 hover:underline cursor-pointer"
                      >
                        Odstranit uložený PAT
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg mt-3">
                <button
                  onClick={handlePublishToClassroom}
                  disabled={isPublishingClassroom || isPublishingDocument}
                  className="p-3.5 rounded-xl text-xs font-bold flex flex-col items-center gap-2 justify-center transition-all bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isPublishingClassroom ? <Loader2 className="w-5 h-5 animate-spin" /> : <Presentation className="w-5 h-5" />}
                  <span>{isPublishingClassroom ? 'Nahrávám prezentaci...' : 'Sdílet prezentaci do Učebny'}</span>
                </button>

                <button
                  onClick={handlePublishDocumentToClassroom}
                  disabled={isPublishingClassroom || isPublishingDocument || !doc}
                  className="p-3.5 rounded-xl text-xs font-bold flex flex-col items-center gap-2 justify-center transition-all bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isPublishingDocument ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileText className="w-5 h-5" />}
                  <span>{isPublishingDocument ? 'Nahrávám výpisky...' : 'Sdílet výpisky (HTML) do Učebny'}</span>
                </button>
              </div>

              {publishedUrlInfo && (
                <div className="w-full max-w-lg p-3.5 rounded-xl text-left bg-[var(--bg-surface)] border border-emerald-500/40 space-y-2 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <Check className="w-4 h-4" /> Publikováno na GitHub Pages
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(publishedUrlInfo.publicUrl);
                        notifications.success('Odkaz zkopírován do schránky!');
                      }}
                      className="btn-secondary px-2 py-0.5 text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Kopírovat odkaz
                    </button>
                  </div>
                  <p className="text-xs font-mono break-all text-[var(--text-secondary)] bg-[var(--bg-inset)] p-2 rounded border border-[var(--border-subtle)]">
                    {publishedUrlInfo.publicUrl}
                  </p>
                  <div className="pt-1 flex justify-end">
                    <a
                      href={publishedUrlInfo.shareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5 font-bold"
                    >
                      <GraduationCap className="w-4 h-4" /> Otevřít Google Classroom
                    </a>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-4 w-full flex flex-col items-center border-t border-[var(--border-subtle)]">
                <h5 className="text-xs font-bold mb-1 text-[var(--text-primary)]">Máte vlastní HTML soubor (např. simulaci)?</h5>
                <p className="text-xs mb-3 max-w-sm text-[var(--text-secondary)]">Můžete nahrát libovolný .html soubor z počítače. Aplikace ho nahraje na váš GitHub a nasdílí do Učebny stejným způsobem.</p>
                <input type="file" accept=".html" ref={fileInputRef} onChange={handleCustomHtmlUpload} className="hidden" />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingCustomHtml}
                  className="btn-secondary px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
                >
                  {isUploadingCustomHtml ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {isUploadingCustomHtml ? 'Nahrávám a čekám na GitHub...' : 'Nahrát vlastní HTML'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'tests' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl transition-all flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]"><Printer className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Tisk testu (A4)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Přepněte se do režimu Návrhář testů a tiskněte pomocí Ctrl+P.</p></div>
                </div>
                <button 
                  onClick={() => {
                    onClose();
                    if (onRequestTestPrint) onRequestTestPrint();
                    else {
                      if (printTimerRef.current !== null) clearTimeout(printTimerRef.current);
                      printTimerRef.current = setTimeout(() => {
                        printTimerRef.current = null;
                        window.print();
                      }, 300);
                    }
                  }} 
                  className="btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Printer className="w-4 h-4" /> Vytisknout test
                </button>
              </div>

              <div className="p-3.5 rounded-xl transition-all flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-sky-500/12 text-sky-800 dark:text-sky-300"><Download className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Export do Banky úloh (JSON)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Stáhne otázky v surovém formátu pro další zpracování.</p></div>
                </div>
                <button 
                  onClick={handleDownloadTestsJson} 
                  disabled={!doc?.quiz_bank}
                  className="btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" /> Stáhnout JSON
                </button>
              </div>

              <div className="p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-red-500/12 text-red-700 dark:text-red-300"><FileCode className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Google Formulář (kvíz) (Apps Script)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Vygeneruje kód, který automaticky vytvoří samoopravovací Google Formulář.</p></div>
                </div>
                <button 
                  onClick={() => setShowGasCode(!showGasCode)} 
                  disabled={!doc}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 bg-red-700 hover:bg-red-800 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {showGasCode ? 'Skrýt kód' : 'Zobrazit kód'}
                </button>
              </div>

              {showGasCode && (
                <div className="p-4 rounded-xl animate-in fade-in slide-in-from-top-2 bg-[var(--bg-inset)] border border-[var(--border-default)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-[var(--text-secondary)]">Vložte tento kód do script.new a spusťte jej.</span>
                    <button onClick={handleCopyGasScript} className="btn-ghost text-xs px-2 py-1 flex items-center gap-1 cursor-pointer"><Copy className="w-3.5 h-3.5"/> Kopírovat</button>
                  </div>
                  <pre className="text-xs font-mono overflow-auto max-h-48 p-3 rounded-lg text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">{gasScript}</pre>
                  <a href="https://script.new" target="_blank" rel="noopener noreferrer" className="btn-primary mt-3 block text-center w-full py-2 text-xs">Otevřít script.new (Google Apps Script)</a>
                </div>
              )}

              <div className="p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-[var(--bg-inset)] text-[var(--text-secondary)]"><Database className="w-5 h-5" /></div>
                  <div><h4 className="text-xs font-bold text-[var(--text-primary)]">Export pro Moodle (GIFT)</h4><p className="text-xs mt-0.5 text-[var(--text-secondary)]">Stáhne banku úloh pro import do Moodle kvízu.</p></div>
                </div>
                <button onClick={handleDownloadMoodle} disabled={!doc} className="btn-secondary px-3.5 py-2 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0">Stáhnout .txt</button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
