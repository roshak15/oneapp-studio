import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import { Trophy, Star, Download, QrCode, Copy, Check, ArrowLeft } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { LocalAdapter } from '../../types/sync';
import { StudentPackProgress } from '../../types/content';

const syncAdapter = new LocalAdapter();

export const ScoreCard: React.FC = () => {
  const { currentPack, totalScore, studentName, setActiveView } = useGameStore();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [offlineCode, setOfflineCode] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState<StudentPackProgress | null>(null);

  useEffect(() => {
    // Fire confetti celebration on completion!
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
      });
    } catch { /* Ignorovat chybu konfet */ }

    if (currentPack) {
      syncAdapter.getProgress(currentPack.packId).then((prog) => {
        if (prog) {
          setProgress(prog);
          const code = syncAdapter.generateOfflineHandshake(prog);
          setOfflineCode(code);
          QRCode.toDataURL(code, { width: 260, margin: 1, color: { dark: '#020617', light: '#ffffff' } })
            .then(setQrDataUrl)
            .catch(console.error);
        }
      });
    }
  }, [currentPack]);

  const handleCopyCode = () => {
    if (!offlineCode) return;
    navigator.clipboard.writeText(offlineCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  const handleSelfExportCsv = () => {
    if (!currentPack || !progress) return;
    const rows = [
      ['Student', 'Tema', 'Uloha', 'Dokonceno', 'Skore', 'Pokusy', 'Napovedy'],
    ];

    for (const [taskId, taskProg] of Object.entries(progress.tasks)) {
      rows.push([
        progress.studentName,
        currentPack.title,
        taskId,
        taskProg.completed ? 'ANO' : 'NE',
        taskProg.score.toString(),
        taskProg.attempts.toString(),
        taskProg.hintsUsed.toString(),
      ]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `cmdlab_${currentPack.packId}_${studentName || 'student'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalTasks = currentPack?.tasks.length || 0;
  const completedTasks = progress ? Object.values(progress.tasks).filter((t) => t.completed).length : totalTasks;

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-8 flex flex-col gap-6 animate-fade-in-up">
      {/* Header card */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-6 md:p-8 text-center flex flex-col items-center gap-4 shadow-[var(--shadow-lg)] relative overflow-hidden">
        <div className="w-16 h-16 rounded-xl bg-[var(--warning-highlight)] border border-[var(--warning)]/30 flex items-center justify-center text-[var(--warning)]">
          <Trophy className="w-9 h-9" />
        </div>

        <div>
          <span className="text-xs uppercase font-mono tracking-widest text-[var(--success)] font-bold">
            Sada úspěšně dokončena!
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--text-primary)] mt-1">
            {currentPack?.title}
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-1">
            Student: <span className="font-bold text-[var(--text-primary)]">{studentName || 'Student'}</span>
          </p>
        </div>

        {/* Stats Pills */}
        <div className="grid grid-cols-3 gap-3 w-full my-2">
          <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex flex-col items-center">
            <span className="text-xs text-[var(--text-muted)] font-mono">Skóre</span>
            <span className="text-xl font-extrabold text-[var(--warning)] font-mono tabular-nums">{totalScore} b</span>
          </div>

          <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex flex-col items-center">
            <span className="text-xs text-[var(--text-muted)] font-mono">Úlohy</span>
            <span className="text-xl font-extrabold text-[var(--text-primary)] font-mono tabular-nums">{completedTasks}/{totalTasks}</span>
          </div>

          <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex flex-col items-center">
            <span className="text-xs text-[var(--text-muted)] font-mono">Úspěšnost</span>
            <div className="flex items-center gap-0.5 text-[var(--warning)] mt-1">
              <Star className="w-4 h-4 fill-current" />
              <Star className="w-4 h-4 fill-current" />
              <Star className="w-4 h-4 fill-current" />
            </div>
          </div>
        </div>

        {/* Offline Teacher Handshake QR */}
        <div className="w-full bg-[var(--bg-inset)] border border-[var(--border-default)] rounded-xl p-4 flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--primary)] uppercase tracking-wider">
            <QrCode className="w-4 h-4" />
            <span>Předání výsledku učiteli (Offline)</span>
          </div>

          {qrDataUrl && (
            <div className="p-2.5 bg-white rounded-lg border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]">
              <img src={qrDataUrl} alt="Offline kód výsledků studenta" className="w-48 h-48" />
            </div>
          )}

          <p className="text-xs text-[var(--text-secondary)] text-center max-w-sm">
            Ukažte tento QR kód vyučujícímu nebo zkopírujte textový kód níže pro offline záznam bez připojení k internetu.
          </p>

          <button
            type="button"
            onClick={handleCopyCode}
            className="btn-secondary w-full py-2.5 px-4 text-xs font-mono flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[var(--success)]" />
                <span className="text-[var(--success)] font-bold">Kód zkopírován do schránky!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[var(--text-muted)]" />
                <span>Kopírovat textový kód pro odevzdání</span>
              </>
            )}
          </button>
        </div>

        {/* Self-Export CSV */}
        <div className="w-full pt-2 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleSelfExportCsv}
            className="w-full py-3.5 px-4 rounded-lg border border-[var(--success)]/40 bg-[var(--success-highlight)] hover:opacity-90 text-[var(--success)] font-bold text-sm transition-opacity flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Stáhnout CSV výsledky (self-export studenta)</span>
          </button>
          <span className="text-xs text-[var(--text-muted)] text-center font-mono">
            * Osobní export pro záznam studenta nebo vložení do Google Classroom.
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('packs')}
          className="mt-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Vybrat jiné téma</span>
        </button>
      </div>
    </div>
  );
};
