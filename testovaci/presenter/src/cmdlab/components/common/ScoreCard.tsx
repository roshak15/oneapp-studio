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
    <div className="w-full max-w-xl mx-auto px-4 py-8 flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4">
      {/* Header card */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-950 border-2 border-emerald-500/40 rounded-3xl p-6 md:p-8 text-center flex flex-col items-center gap-4 shadow-2xl relative overflow-hidden">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
          <Trophy className="w-9 h-9" />
        </div>

        <div>
          <span className="text-xs uppercase font-mono tracking-widest text-emerald-400 font-bold">
            Sada úspěšně dokončena!
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-1">
            {currentPack?.title}
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Student: <span className="font-bold text-white">{studentName || 'Student'}</span>
          </p>
        </div>

        {/* Stats Pills */}
        <div className="grid grid-cols-3 gap-3 w-full my-2">
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col items-center">
            <span className="text-xs text-slate-400 font-mono">Skóre</span>
            <span className="text-xl font-extrabold text-amber-400 font-mono">{totalScore} b</span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col items-center">
            <span className="text-xs text-slate-400 font-mono">Úlohy</span>
            <span className="text-xl font-extrabold text-white font-mono">{completedTasks}/{totalTasks}</span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col items-center">
            <span className="text-xs text-slate-400 font-mono">Úspěšnost</span>
            <div className="flex items-center gap-0.5 text-amber-400 mt-1">
              <Star className="w-4 h-4 fill-current" />
              <Star className="w-4 h-4 fill-current" />
              <Star className="w-4 h-4 fill-current" />
            </div>
          </div>
        </div>

        {/* Offline Teacher Handshake QR */}
        <div className="w-full bg-slate-950/90 border border-slate-800 rounded-2xl p-4 flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-400 uppercase tracking-wider">
            <QrCode className="w-4 h-4" />
            <span>Předání výsledku učiteli (Offline)</span>
          </div>

          {qrDataUrl && (
            <div className="p-2.5 bg-white rounded-xl shadow-md">
              <img src={qrDataUrl} alt="Offline kód výsledků studenta" className="w-48 h-48" />
            </div>
          )}

          <p className="text-[11px] text-slate-400 text-center max-w-sm">
            Ukažte tento QR kód vyučujícímu nebo zkopírujte textový kód níže pro offline záznam bez připojení k internetu.
          </p>

          <button
            type="button"
            onClick={handleCopyCode}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-700 bg-slate-900 text-xs font-mono text-slate-200 hover:text-white hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 min-h-[44px]"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400 font-bold">Kód zkopírován do schránky!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-400" />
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
            className="w-full py-3.5 px-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 hover:bg-emerald-900/40 text-emerald-300 font-bold text-sm transition-all flex items-center justify-center gap-2 min-h-[48px]"
          >
            <Download className="w-4 h-4" />
            <span>Stáhnout CSV výsledky (self-export studenta)</span>
          </button>
          <span className="text-[10px] text-slate-500 text-center font-mono">
            * Osobní export pro záznam studenta nebo vložení do Google Classroom.
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('packs')}
          className="mt-2 text-sm text-slate-400 hover:text-white flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Vybrat jiné téma</span>
        </button>
      </div>
    </div>
  );
};
