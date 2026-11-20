export interface FontOption {
  id: string;
  label: string;
  family: string;
}

export const HEADING_FONTS: FontOption[] = [
  { id: 'default', label: 'Výchozí šablony', family: '' },
  { id: 'cabinet', label: 'Cabinet Grotesk (výrazný)', family: "'Cabinet Grotesk', 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" },
  { id: 'plus-jakarta', label: 'Plus Jakarta Sans (moderní)', family: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" },
  { id: 'segoe', label: 'Segoe UI / Calibri (OP2)', family: '"Segoe UI", Calibri, sans-serif' },
  { id: 'jetbrains', label: 'JetBrains Mono (kód)', family: "'JetBrains Mono', 'Fira Code', monospace" },
  { id: 'serif', label: 'Georgia (patkový)', family: 'Georgia, Cambria, "Times New Roman", serif' },
  { id: 'system', label: 'Systémový bezpatkový', family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
];

export const BODY_FONTS: FontOption[] = [
  { id: 'default', label: 'Výchozí šablony', family: '' },
  { id: 'plus-jakarta', label: 'Plus Jakarta Sans (moderní)', family: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" },
  { id: 'segoe', label: 'Segoe UI / Calibri (OP2)', family: '"Segoe UI", Calibri, sans-serif' },
  { id: 'jetbrains', label: 'JetBrains Mono (kód)', family: "'JetBrains Mono', 'Fira Code', monospace" },
  { id: 'serif', label: 'Georgia (patkový)', family: 'Georgia, Cambria, "Times New Roman", serif' },
  { id: 'system', label: 'Systémový bezpatkový', family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
];

export function getFontFamily(fontId: string | undefined, list: FontOption[]): string | undefined {
  if (!fontId || fontId === 'default') return undefined;
  const match = list.find((f) => f.id === fontId);
  return match ? match.family : fontId;
}
