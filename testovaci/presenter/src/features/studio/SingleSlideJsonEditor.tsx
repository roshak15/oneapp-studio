import { useId, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import type { Slide } from '../../core/types/presentation';
import { parseSingleSlideJson } from './singleSlideJson';

interface SingleSlideJsonEditorProps {
  id: string;
  slide: Slide;
  slideIndex: number;
  onApply: (slide: Slide) => void;
}

/**
 * Rodič musí komponentu klíčovat ID i pozicí snímku, aby se rozpracovaný JSON
 * při změně výběru nikdy nepoužil na jiný snímek. Lokální stav funguje i bez
 * NotificationProvider a při serverovém renderování.
 */
export function SingleSlideJsonEditor({ id, slide, slideIndex, onApply }: SingleSlideJsonEditorProps) {
  const fieldId = useId();
  const currentJson = JSON.stringify(slide, null, 2);
  const [draft, setDraft] = useState<{ text: string; baseJson: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const text = draft?.text ?? currentJson;
  const versionChanged = draft !== null && draft.baseJson !== currentJson;

  const apply = () => {
    setStatus(null);
    const result = parseSingleSlideJson(text, slide);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onApply(result.slide);
    setDraft(null);
    setError(null);
    setStatus(`JSON byl použit pouze na snímek ${slideIndex + 1}.`);
  };

  const copy = async () => {
    setError(null);
    setStatus(null);
    setCopying(true);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard is unavailable');
      }
      await navigator.clipboard.writeText(text);
      setStatus('JSON snímku byl zkopírován do schránky.');
    } catch {
      setError('JSON se nepodařilo zkopírovat. Označte text a zkopírujte ho ručně.');
    } finally {
      setCopying(false);
    }
  };

  return (
    <section id={id} aria-labelledby={`${fieldId}-heading`} className="panel p-3 space-y-3">
      <div>
        <h3 id={`${fieldId}-heading`} className="text-sm font-semibold">
          JSON snímku {slideIndex + 1}
        </h3>
        <p id={`${fieldId}-hint`} className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
          Upravujete pouze vybraný snímek. Použití JSONu nahradí jeho obsah a nastavení,
          nikoli ostatní snímky, jejich pořadí ani metadata či zdroje prezentace. ID snímku zůstane zachováno.
        </p>
      </div>
      <label htmlFor={fieldId} className="block text-xs font-semibold">JSON vybraného snímku</label>
      <textarea
        id={fieldId}
        data-testid="input-single-slide-json"
        value={text}
        onChange={(event) => {
          setDraft({ text: event.target.value, baseJson: draft?.baseJson ?? currentJson });
          setError(null);
          setStatus(null);
        }}
        aria-describedby={`${fieldId}-hint${error ? ` ${fieldId}-error` : ''}`}
        aria-invalid={error ? true : undefined}
        spellCheck={false}
        rows={15}
        className="input-field w-full p-3 text-xs font-mono leading-relaxed resize-y"
      />
      {versionChanged && (
        <p className="text-xs text-[var(--text-secondary)]" role="status">
          Snímek se mezitím změnil ve vizuálním editoru. Rozpracovaný JSON zůstává zachován;
          jeho použití tyto změny přepíše. Tlačítkem „Načíst aktuální snímek“ obnovíte aktuální verzi.
        </p>
      )}
      {error && <p id={`${fieldId}-error`} role="alert" className="text-xs text-[var(--error)]">{error}</p>}
      {status && <p role="status" className="text-xs text-[var(--text-secondary)]">{status}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="button-apply-single-slide-json" onClick={apply} className="btn-primary px-3 py-2 text-xs flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" aria-hidden="true" /> Použít JSON snímku
        </button>
        <button type="button" data-testid="button-copy-single-slide-json" onClick={copy} disabled={copying} className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50">
          <Copy className="w-3.5 h-3.5" aria-hidden="true" /> {copying ? 'Kopíruji…' : 'Kopírovat JSON snímku'}
        </button>
        <button
          type="button"
          data-testid="button-reset-single-slide-json"
          onClick={() => {
            setDraft(null);
            setError(null);
            setStatus('Načten aktuální snímek. Rozpracované změny JSONu byly zahozeny.');
          }}
          className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Načíst aktuální snímek
        </button>
      </div>
    </section>
  );
}
