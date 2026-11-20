import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Download,
  Info,
  ShieldCheck,
  Upload,
  Wand2,
} from 'lucide-react';
import { detectJsonKind, JSON_KIND_LABEL, JsonKind } from '../ingest/jsonSchema';
import { validateJson, ValidationReport } from '../ingest/jsonValidate';
import { stripCodeFences } from '../ingest/jsonExtract';
import { downloadText } from '../../core/utils/download';
import { ImportHistoryMenu } from '../ingest/ImportHistoryMenu';
import { useNotifications } from '../../shared/ui/notifications';

export interface ApplyResult {
  ok: boolean;
  message: string;
}

interface JsonWorkbenchProps {
  /** Nadpis panelu, např. „JSON prezentace“ */
  title: string;
  /** Krátké vysvětlení pod nadpisem */
  hint: string;
  /** Text v editoru */
  value: string;
  onChange: (text: string) => void;
  /** Hlavní akce — nahradí obsah */
  onApply: (parsed: unknown, kind: JsonKind) => ApplyResult;
  applyLabel?: string;
  /** Volitelná druhá akce — přidá k existujícímu obsahu */
  onMerge?: (parsed: unknown, kind: JsonKind) => ApplyResult;
  mergeLabel?: string;
  /** Prompt pro NotebookLM ke zkopírování */
  promptText: string;
  promptLabel?: string;
  /** Název souboru pro stažení */
  downloadName: string;
  /** Které typy JSONu tento panel přijímá (pro nápovědu) */
  acceptedKinds: JsonKind[];
  /** Doplňkové tlačítko vpravo v liště (např. „Načíst ze snímků“) */
  extraActions?: React.ReactNode;
  /** Ukázka schématu pro placeholder */
  placeholder?: string;
}

type Status = { type: 'ok' | 'err' | 'info'; msg: string } | null;

export const JsonWorkbench: React.FC<JsonWorkbenchProps> = ({
  title,
  hint,
  value,
  onChange,
  onApply,
  applyLabel = 'Aplikovat JSON',
  onMerge,
  mergeLabel = 'Přidat k obsahu',
  promptText,
  promptLabel = 'Kopírovat AI prompt',
  downloadName,
  acceptedKinds,
  extraActions,
  placeholder,
}) => {
  const notifications = useNotifications();
  const [status, setStatus] = useState<Status>(null);
  const [promptCopied, setPromptCopied] = useState(false);
  const [jsonCopied, setJsonCopied] = useState(false);
  const [issuesOpen, setIssuesOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const copyTimers = useRef(new Map<'json' | 'prompt', ReturnType<typeof setTimeout>>());

  useEffect(() => {
    mountedRef.current = true;
    const timers = copyTimers.current;
    return () => {
      mountedRef.current = false;
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const showCopied = (kind: 'json' | 'prompt') => {
    if (!mountedRef.current) return;
    const setCopied = kind === 'json' ? setJsonCopied : setPromptCopied;
    const previousTimer = copyTimers.current.get(kind);
    if (previousTimer !== undefined) clearTimeout(previousTimer);
    setCopied(true);
    copyTimers.current.set(kind, setTimeout(() => {
      copyTimers.current.delete(kind);
      setCopied(false);
    }, kind === 'json' ? 2000 : 2200));
  };

  const trimmed = value.trim();

  /** Živá kontrola schématu — běží při každé změně textu. */
  const check = useMemo<{ kind: JsonKind; error: string | null; report: ValidationReport | null }>(() => {
    if (!trimmed) return { kind: 'unknown', error: null, report: null };
    try {
      const parsed: unknown = JSON.parse(stripCodeFences(trimmed));
      return {
        kind: detectJsonKind(parsed),
        error: null,
        report: validateJson(parsed, acceptedKinds),
      };
    } catch (e: unknown) {
      return { kind: 'unknown', error: e instanceof Error ? e.message : 'Neplatný JSON', report: null };
    }
  }, [trimmed, acceptedKinds]);

  const liveKind = check.kind;
  const liveError = check.error;
  const report = check.report;

  const run = (handler: (parsed: unknown, kind: JsonKind) => ApplyResult) => {
    if (!trimmed) {
      setStatus({ type: 'err', msg: 'Editor je prázdný — vlož nebo nahraj JSON.' });
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripCodeFences(trimmed));
    } catch (e: unknown) {
      setStatus({ type: 'err', msg: `Neplatný JSON: ${e instanceof Error ? e.message : 'chyba syntaxe'}` });
      return;
    }
    const kind = detectJsonKind(parsed);
    try {
      const res = handler(parsed, kind);
      setStatus({ type: res.ok ? 'ok' : 'err', msg: res.message });
    } catch (e: unknown) {
      const message = `Aplikování JSON se nezdařilo: ${e instanceof Error ? e.message : 'neznámá chyba'}`;
      setStatus({ type: 'err', msg: message });
      notifications.error(message);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setStatus({ type: 'err', msg: 'Schránka je prázdná.' });
        return;
      }
      onChange(stripCodeFences(text));
      setStatus({ type: 'info', msg: 'Vloženo ze schránky — zkontroluj a potvrď tlačítkem níže.' });
    } catch {
      setStatus({
        type: 'err',
        msg: 'Prohlížeč nepovolil čtení schránky. Klikni do pole a vlož ručně (Ctrl+V).',
      });
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(value);
      showCopied('json');
      notifications.success('Zkopírováno!');
    } catch {
      setStatus({ type: 'err', msg: 'Kopírování se nezdařilo — označ text a použij Ctrl+C.' });
      notifications.error('Kopírování se nezdařilo — označ text a použij Ctrl+C.');
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      showCopied('prompt');
      notifications.success('Zkopírováno!');
    } catch {
      setStatus({ type: 'err', msg: 'Kopírování promptu se nezdařilo.' });
      notifications.error('Kopírování promptu se nezdařilo.');
    }
  };

  const handleDownload = () => {
    try {
      downloadText(value, downloadName, 'application/json;charset=utf-8');
    } catch (e: unknown) {
      notifications.error(`Stažení se nezdařilo: ${e instanceof Error ? e.message : 'neznámá chyba'}`);
    }
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = String(e.target?.result || '');
      onChange(stripCodeFences(text));
      setStatus({ type: 'info', msg: `Načteno ze souboru ${file.name} — potvrď tlačítkem níže.` });
    };
    reader.readAsText(file);
  };

  const statusBar: Status =
    status ||
    (liveError
      ? { type: 'err', msg: `Neplatný JSON: ${liveError}` }
      : trimmed
        ? {
            type: acceptedKinds.includes(liveKind) ? 'ok' : 'info',
            msg: `Rozpoznáno: ${JSON_KIND_LABEL[liveKind]}${
              acceptedKinds.includes(liveKind) ? ' — připraveno k aplikaci.' : ''
            }`,
          }
        : { type: 'info', msg: 'Vlož JSON ze schránky, nahraj soubor, nebo si zkopíruj AI prompt.' });

  return (
    <div
      className="flex-1 min-h-0 p-4 flex flex-col gap-3 bg-[var(--bg-inset)]"
    >
      {/* Hlavička */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {title}
          </p>
          <p className="text-xs mt-0.5 text-[var(--text-muted)]">
            {hint}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extraActions}
          <ImportHistoryMenu
            compact
            restoreLabel="Vložit"
            onRestore={(entry) => {
              onChange(entry.raw);
              setStatus({
                type: 'info',
                msg: `Vráceno z historie: ${entry.label}. Potvrď tlačítkem „${applyLabel}“.`,
              });
            }}
          />
          <button
            onClick={handleCopyPrompt}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5 text-[var(--accent-cyan)]" />
            {promptCopied ? 'Zkopírováno!' : promptLabel}
          </button>
        </div>
      </div>

      {/* Jednotná lišta akcí — stejná ve všech třech záložkách */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
      >
        <ToolbarButton icon={<ClipboardPaste className="w-3.5 h-3.5" />} onClick={handlePaste}>
          Vložit ze schránky
        </ToolbarButton>
        <ToolbarButton icon={<Copy className="w-3.5 h-3.5" />} onClick={handleCopyJson}>
          {jsonCopied ? 'Zkopírováno!' : 'Zkopírovat JSON'}
        </ToolbarButton>
        <ToolbarButton
          icon={<Upload className="w-3.5 h-3.5" />}
          onClick={() => fileRef.current?.click()}
        >
          Nahrát soubor
        </ToolbarButton>
        <ToolbarButton icon={<Download className="w-3.5 h-3.5" />} onClick={handleDownload}>
          Stáhnout
        </ToolbarButton>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />

        <div className="flex-1" />

        {onMerge && (
          <button
            onClick={() => run(onMerge)}
            className="btn-secondary px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
          >
            {mergeLabel}
          </button>
        )}
        <button
          onClick={() => run(onApply)}
          className="btn-primary px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
        >
          {applyLabel}
        </button>
      </div>

      {/* Odznak validátoru schématu */}
      {report && <SchemaBadge report={report} open={issuesOpen} onToggle={() => setIssuesOpen((v) => !v)} />}

      {/* Editor */}
      <div className="relative flex-1 min-h-[180px]">
        <textarea
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setStatus(null);
          }}
          onPaste={() => setStatus(null)}
          placeholder={placeholder}
          spellCheck={false}
          className={`input-field h-full w-full p-3.5 font-mono text-xs resize-none leading-relaxed ${
            statusBar?.type === 'err' ? 'has-error' : ''
          }`}
          style={{ color: statusBar?.type === 'err' ? 'var(--error)' : 'var(--accent-cyan)' }}
          aria-invalid={statusBar?.type === 'err'}
        />
      </div>

      {/* Stavový řádek */}
      {statusBar && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="flex items-start gap-2 text-xs font-medium rounded-lg px-3 py-2"
          style={
            statusBar.type === 'err'
              ? { background: 'var(--error-highlight)', color: 'var(--error)' }
              : statusBar.type === 'ok'
                ? { background: 'var(--success-highlight)', color: 'var(--success)' }
                : { background: 'var(--primary-highlight)', color: 'var(--primary)' }
          }
        >
          {statusBar.type === 'err' ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : statusBar.type === 'ok' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{statusBar.msg}</span>
        </div>
      )}

      {/* Nápověda k přijímaným formátům */}
      <p
        className="text-[11px] leading-relaxed flex items-start gap-1.5 text-[var(--text-muted)]"
      >
        <ClipboardCopy className="w-3 h-3 shrink-0 mt-0.5" />
        <span>
          Panel přijímá:{' '}
          {acceptedKinds.map((k) => JSON_KIND_LABEL[k]).join(' · ')}. Obal <code>```json</code> se
          odstraní automaticky.
        </span>
      </p>
    </div>
  );
};

/** Živý odznak s výsledkem kontroly schématu — zelený, oranžový nebo červený. */
const SchemaBadge: React.FC<{
  report: ValidationReport;
  open: boolean;
  onToggle: () => void;
}> = ({ report, open, onToggle }) => {
  const level: 'ok' | 'warn' | 'err' =
    report.errors > 0 || !report.accepted ? 'err' : report.warnings > 0 ? 'warn' : 'ok';

  const palette =
    level === 'err'
      ? { bg: 'var(--error-highlight)', fg: 'var(--error)' }
      : level === 'warn'
        ? { bg: 'var(--warning-highlight)', fg: 'var(--warning)' }
        : { bg: 'var(--success-highlight)', fg: 'var(--success)' };

  const Icon = level === 'err' ? AlertCircle : level === 'warn' ? AlertTriangle : ShieldCheck;
  const hasIssues = report.issues.length > 0;

  return (
    <div
      className="rounded-lg overflow-hidden"
      style={{ background: palette.bg, border: `1px solid ${palette.fg}33` }}
    >
      <div className="flex items-start gap-2 px-3 py-2">
        <Icon className="w-3.5 h-3.5 flex-none mt-0.5" style={{ color: palette.fg }} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold break-words" style={{ color: palette.fg }}>
            Kontrola schématu: {report.summary}
          </p>
        </div>
        {hasIssues && (
          <button
            onClick={onToggle}
            className="flex-none flex items-center gap-1 text-[0.6875rem] font-bold whitespace-nowrap"
            style={{ color: palette.fg }}
          >
            {open ? 'Skrýt' : `Detail (${report.issues.length})`}
            <ChevronDown
              className="w-3 h-3 transition-transform"
              style={{ transform: open ? 'rotate(180deg)' : 'none' }}
            />
          </button>
        )}
      </div>

      {open && hasIssues && (
        <ul
          className="px-3 pb-2.5 pt-0.5 space-y-1 max-h-40 overflow-y-auto"
          style={{ borderTop: `1px solid ${palette.fg}22` }}
        >
          {report.issues.map((iss, i) => (
            <li key={i} className="flex items-start gap-1.5 text-[0.6875rem] leading-snug">
              <span
                className="flex-none font-mono font-bold"
                style={{ color: iss.level === 'error' ? 'var(--error)' : 'var(--warning)' }}
              >
                {iss.level === 'error' ? 'chyba' : 'pozor'}
              </span>
              <span className="flex-none font-mono text-[var(--text-secondary)]">
                {iss.path}
              </span>
              <span className="break-words text-[var(--text-secondary)]">
                {iss.msg}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const ToolbarButton: React.FC<{
  icon: React.ReactNode;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ icon, onClick, children }) => (
  <button
    onClick={onClick}
    className="btn-ghost flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
  >
    {icon}
    {children}
  </button>
);
