import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  GraduationCap,
  QrCode,
  Link,
  Check,
  Download,
  Play,
  FileCode,
  Users,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { LocalAdapter } from '../../types/sync';
import { ContentPack, ContentPackSchema, StudentPackProgress } from '../../types/content';
import { validateCommand } from '../../engine/validator';
import { executePipeline } from '../../engine/shell/pipeline';
import { computeOutputDiff } from '../../engine/shell/diff';

const syncAdapter = new LocalAdapter();

const DEFAULT_PACKS = [
  { id: 'linux-text-tools', title: 'Textové příkazy Linuxu' },
  { id: 'disk-management', title: 'Správa disků a FS' },
  { id: 'processes-services', title: 'Procesy a služby' },
  { id: 'permissions-ownership', title: 'Práva a vlastnictví' },
  { id: 'log-forge', title: 'Log Forge — Analýza logů' },
  { id: 'firewall-ufw', title: 'Firewall — UFW' },
  { id: 'firewall-firewalld', title: 'Firewall — firewalld + zóny' },
  { id: 'firewall-windows', title: 'Firewall — Windows (netsh + PowerShell)' },
  { id: 'firewall-compare', title: 'Firewall — Srovnání' },
];

export const TeacherDashboard: React.FC = () => {
  const { loadCustomPack } = useGameStore();

  const [selectedPackId, setSelectedPackId] = useState('linux-text-tools');
  const [projectorQrUrl, setProjectorQrUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeTab, setActiveTab] = useState<'projector' | 'editor' | 'results'>('projector');

  // Editor states
  const [jsonInput, setJsonInput] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<{ passed: boolean; message: string; failures?: string[] } | null>(null);

  // Results & Offline Import
  const [studentCodeInput, setStudentCodeInput] = useState('');
  const [importedStudents, setImportedStudents] = useState<StudentPackProgress[]>(() => {
    try {
      const stored = localStorage.getItem('cmdlab_teacher_imported_students');
      return stored ? (JSON.parse(stored) as StudentPackProgress[]) : [];
    } catch {
      return [];
    }
  });
  const [importStatus, setImportStatus] = useState<string | null>(null);

  // Generate Projector QR Code
  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareUrl = `${origin}/play/lab/${encodeURIComponent(selectedPackId)}`;

    QRCode.toDataURL(shareUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#020617', light: '#ffffff' },
    })
      .then(setProjectorQrUrl)
      .catch(console.error);
  }, [selectedPackId]);

  const handleCopyLink = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareUrl = `${origin}/play/lab/${encodeURIComponent(selectedPackId)}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  // Offline Student Code Handshake Import
  const handleImportStudentCode = () => {
    if (!studentCodeInput.trim()) return;
    const parsed = syncAdapter.parseOfflineHandshake(studentCodeInput.trim());
    if (!parsed) {
      setImportStatus('Chyba: Neplatný offline kód studenta.');
      return;
    }

    const updated = [parsed, ...importedStudents.filter((s) => s.studentName !== parsed.studentName || s.packId !== parsed.packId)];
    setImportedStudents(updated);
    try {
      localStorage.setItem('cmdlab_teacher_imported_students', JSON.stringify(updated));
    } catch { /* Ignorovat chybu localStorage */ }

    setStudentCodeInput('');
    setImportStatus(`Úspěšně zaznamenán výsledek studenta: ${parsed.studentName} (${parsed.totalScore} b).`);
    setTimeout(() => setImportStatus(null), 4000);
  };

  // Export Class Gradebook CSV
  const handleExportClassCsv = () => {
    if (importedStudents.length === 0) return;
    const rows = [
      ['Student', 'Tema', 'Celkove Skore', 'Pocet Splnenych Uloh', 'Cas Odevzdani'],
    ];

    for (const st of importedStudents) {
      const completedCount = Object.values(st.tasks).filter((t) => t.completed).length;
      const dateStr = new Date(st.completedAt || st.startedAt).toLocaleString('cs-CZ');
      rows.push([st.studentName, st.packId, st.totalScore.toString(), completedCount.toString(), dateStr]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `cmdlab_trida_vysledky_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Editor: Test All Solutions
  const handleTestSolutions = () => {
    setEditorError(null);
    setTestResults(null);

    let parsed: ContentPack;
    try {
      parsed = JSON.parse(jsonInput);
      const schemaCheck = ContentPackSchema.safeParse(parsed);
      if (!schemaCheck.success) {
        setEditorError(`Chyba schématu: ${schemaCheck.error.issues[0]?.message} (${schemaCheck.error.issues[0]?.path.join('.')})`);
        return;
      }
    } catch (e: unknown) {
      setEditorError(`Chyba syntaxe JSON: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }

    const failures: string[] = [];

    for (const task of parsed.tasks) {
      if (task.mode === 'logforge') {
        const dataset = parsed.datasets[task.dataset || '']?.lines || [];
        const ref = task.referenceSolution || '';
        const res = executePipeline(dataset, ref);
        const diff = computeOutputDiff(res.finalOutput, task.targetPreview || task.expectedOutput || []);
        if (!diff.isExactMatch) {
          failures.push(`Úloha ${task.id} (${task.title}): Výstup neodpovídá cíli.`);
        }
      } else {
        const primarySol = task.solutions?.[0];
        if (!primarySol) {
          failures.push(`Úloha ${task.id}: Chybí primární řešení.`);
          continue;
        }
        const tokens = primarySol.split(' ').filter(Boolean);
        const usedBlocks = tokens.map((tok, idx) => {
          const found = task.blocks.find((b) => b.text === tok);
          return found || { id: `auto-${idx}`, text: tok, type: 'cmd' as const, role: 'required' as const };
        });
        const valRes = validateCommand(usedBlocks, task);
        if (!valRes.valid) {
          failures.push(`Úloha ${task.id} (${task.title}): ${valRes.message}`);
        }
      }
    }

    if (failures.length === 0) {
      setTestResults({
        passed: true,
        message: `Všech ${parsed.tasks.length} úloh v balíku úspěšně prošlo sémantickou validací a emulátorem!`,
      });
    } else {
      setTestResults({
        passed: false,
        message: `Nalezeno ${failures.length} chyb při testování řešení:`,
        failures,
      });
    }
  };

  // Editor: Run Custom Pack Immediately
  const handleRunCustomPack = () => {
    try {
      const parsed: ContentPack = JSON.parse(jsonInput);
      const schemaCheck = ContentPackSchema.safeParse(parsed);
      if (!schemaCheck.success) {
        setEditorError('Před spuštěním opravte chyby schématu.');
        return;
      }
      loadCustomPack(parsed);
    } catch (e: unknown) {
      setEditorError(`Chyba JSON: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-6 md:py-8 flex flex-col gap-6">
      {/* Teacher Dashboard Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[var(--primary-highlight)] border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)]">
            <GraduationCap className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
              Učitelský režim
            </h1>
            <p className="text-[var(--text-secondary)] text-xs md:text-sm">
              Promítnutí rozcvičky studentům, editor vlastních úloh a sběr výsledků bez serveru.
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-2)] border border-[var(--border-default)] rounded-lg">
          <button
            onClick={() => setActiveTab('projector')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold font-mono transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'projector'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Promítnutí (QR)</span>
          </button>

          <button
            onClick={() => setActiveTab('editor')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold font-mono transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'editor'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileCode className="w-4 h-4" />
            <span>Editor úloh</span>
          </button>

          <button
            onClick={() => setActiveTab('results')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold font-mono transition-colors flex items-center gap-2 cursor-pointer tabular-nums ${
              activeTab === 'results'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Výsledky třídy ({importedStudents.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Projector & QR code */}
      {activeTab === 'projector' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="md:col-span-5 flex flex-col gap-4">
            <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-5 flex flex-col gap-3 shadow-[var(--shadow-sm)]">
              <label className="text-xs uppercase font-mono font-bold text-[var(--text-secondary)]">
                1. Vyberte sadu úloh pro hodinu:
              </label>

              <div className="flex flex-col gap-2">
                {DEFAULT_PACKS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPackId(p.id)}
                    className={`p-3 rounded-lg border text-left font-mono text-sm transition-colors flex items-center justify-between cursor-pointer ${
                      selectedPackId === p.id
                        ? 'border-[var(--primary)] bg-[var(--primary-highlight)] text-[var(--text-primary)] font-bold'
                        : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{p.title}</span>
                    {selectedPackId === p.id && <Check className="w-4 h-4 text-[var(--primary)]" />}
                  </button>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="btn-secondary w-full py-3 px-4 border-[var(--primary)]/40 text-[var(--primary)] font-bold text-xs font-mono flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 text-[var(--success)]" />
                      <span className="text-[var(--success)]">Přímý odkaz zkopírován!</span>
                    </>
                  ) : (
                    <>
                      <Link className="w-4 h-4" />
                      <span>Kopírovat odkaz pro studenty</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Large Projector Card */}
          <div className="md:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-6 md:p-8 flex flex-col items-center text-center gap-4 shadow-[var(--shadow-md)]">
            <h2 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)]">
              Naskenujte a začněte rozcvičku
            </h2>
            <p className="text-[var(--text-secondary)] text-xs md:text-sm max-w-sm">
              Studenti otevřou fotoaparát telefonu a namíří na projekční plochu. Není potřeba žádná instalace ani registrace.
            </p>

            {projectorQrUrl && (
              <div className="p-4 bg-white rounded-xl border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]">
                <img src={projectorQrUrl} alt="QR kód pro studenty" className="w-64 h-64 md:w-80 md:h-80" />
              </div>
            )}

            <span className="text-xs font-mono text-[var(--primary)] font-semibold bg-[var(--primary-highlight)] px-3 py-1 rounded-md border border-[var(--primary)]/25">
              Téma: {DEFAULT_PACKS.find((p) => p.id === selectedPackId)?.title}
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: Visual Content Editor */}
      {activeTab === 'editor' && (
        <div className="flex flex-col gap-5">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-5 flex flex-col gap-3 shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold text-[var(--text-primary)] font-mono">
                Editor a validátor obsahu (JSON)
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                Vložte vlastní balík úloh nebo upravte stávající
              </span>
            </div>

            <textarea
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='Vložte sem JSON strukturu balíku podle pack.schema.json...'
              className="input-field w-full h-80 rounded-lg p-4 font-mono text-xs resize-y"
            />

            {editorError && (
              <div className="p-3 rounded-lg bg-[var(--error-highlight)] border border-[var(--error)]/40 text-[var(--error)] text-xs font-mono flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editorError}</span>
              </div>
            )}

            {testResults && (
              <div
                className={`p-4 rounded-lg border text-xs font-mono flex flex-col gap-2 ${
                  testResults.passed
                    ? 'bg-[var(--success-highlight)] border-[var(--success)]/45 text-[var(--text-primary)]'
                    : 'bg-[var(--error-highlight)] border-[var(--error)]/45 text-[var(--text-primary)]'
                }`}
              >
                <div className={`flex items-center gap-2 font-bold ${testResults.passed ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}>
                  {testResults.passed ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <AlertCircle className="w-5 h-5" />
                  )}
                  <span>{testResults.message}</span>
                </div>
                {testResults.failures && (
                  <ul className="list-disc pl-5 space-y-1 text-[var(--text-primary)]">
                    {testResults.failures.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={handleTestSolutions}
                disabled={!jsonInput.trim()}
                className="py-3 px-5 rounded-lg font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-[var(--primary-text-on)] text-xs font-mono transition-colors flex items-center gap-2 min-h-[44px] cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Otestovat řešení balíku</span>
              </button>

              <button
                type="button"
                onClick={handleRunCustomPack}
                disabled={!jsonInput.trim()}
                className="py-3 px-5 rounded-lg font-bold bg-[var(--success)] hover:opacity-90 disabled:opacity-40 text-white text-xs font-mono transition-opacity flex items-center gap-2 min-h-[44px] cursor-pointer"
              >
                <span>Spustit v aplikaci bez deploye</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Class Results & Offline Import */}
      {activeTab === 'results' && (
        <div className="flex flex-col gap-6">
          {/* Offline Student Code Importer */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-5 flex flex-col gap-3 shadow-[var(--shadow-sm)]">
            <span className="text-sm font-bold text-[var(--text-primary)] font-mono">
              Offline načtení kódu studenta
            </span>
            <p className="text-xs text-[var(--text-secondary)]">
              Pokud škola nemá internet, student po dokončení zkopíruje svůj offline kód (nebo naskenujete jeho QR) a vložíte jej sem:
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={studentCodeInput}
                onChange={(e) => setStudentCodeInput(e.target.value)}
                placeholder="Vložte offline kód studenta..."
                className="input-field flex-1 rounded-lg px-4 text-xs font-mono min-h-[44px]"
              />
              <button
                type="button"
                onClick={handleImportStudentCode}
                className="py-2.5 px-5 rounded-lg font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-text-on)] text-xs font-mono transition-colors min-h-[44px] cursor-pointer"
              >
                Zaznamenat
              </button>
            </div>

            {importStatus && (
              <p className="text-xs font-mono text-[var(--success)] mt-1">{importStatus}</p>
            )}
          </div>

          {/* Results Table & Export */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-5 flex flex-col gap-4 shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[var(--text-primary)] font-mono tabular-nums">
                Odevzdané výsledky studentů ({importedStudents.length})
              </span>

              {importedStudents.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportClassCsv}
                  className="py-2 px-3.5 rounded-lg border border-[var(--success)]/40 bg-[var(--success-highlight)] hover:opacity-90 text-[var(--success)] text-xs font-mono font-bold transition-opacity flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Stáhnout CSV třídy</span>
                </button>
              )}
            </div>

            {importedStudents.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] font-mono italic py-6 text-center">
                Zatím nebyly zaznamenány žádné výsledky studentů.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono text-[var(--text-secondary)]">
                  <thead className="bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-b border-[var(--border-default)] uppercase text-xs">
                    <tr>
                      <th className="p-3">Jméno studenta</th>
                      <th className="p-3">Téma</th>
                      <th className="p-3">Skóre</th>
                      <th className="p-3">Splněno</th>
                      <th className="p-3">Čas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {importedStudents.map((st, i) => (
                      <tr key={i} className="hover:bg-[var(--bg-surface-hover)]">
                        <td className="p-3 font-bold text-[var(--text-primary)]">{st.studentName}</td>
                        <td className="p-3 text-[var(--primary)]">{st.packId}</td>
                        <td className="p-3 text-[var(--warning)] font-bold tabular-nums">{st.totalScore} b</td>
                        <td className="p-3 tabular-nums">
                          {Object.values(st.tasks).filter((t) => t.completed).length} úloh
                        </td>
                        <td className="p-3 text-[var(--text-muted)] tabular-nums">
                          {new Date(st.completedAt || st.startedAt).toLocaleTimeString('cs-CZ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
