/**
 * Předmětová témata (OS / Sítě / Kyberbezpečnost) – jediný zdroj pravdy.
 *
 * Barvy tady musí odpovídat CSS proměnným v `index.css`
 * (`[data-subject-theme="..."] { --primary: ... }`). Hlavička, náhled
 * i HTML export dřív měly každý vlastní kopii těchto hodnot.
 */

import { readStorage, writeStorage, STORAGE_KEYS } from '../../services/storage/storage';

export type SubjectTheme = 'os' | 'net' | 'cyber';
export type ColorScheme = 'light' | 'dark';

export const SUBJECT_THEME_IDS: SubjectTheme[] = ['os', 'net', 'cyber'];

export interface SubjectThemePalette {
  /** Hlavní barva (shodná s `--primary`). */
  primary: string;
  /** Barva podtržení nadpisů v exportu. */
  border: string;
  /** Barva nadpisů v exportu (světlejší odstín). */
  titleColor: string;
}

export interface SubjectThemeSpec {
  id: SubjectTheme;
  label: string;
  shortLabel: string;
  palette: SubjectThemePalette;
  /** Vnitřek SVG ikony (viewBox 0 0 24 24) použitý jako vodoznak v exportu. */
  watermarkPaths: string;
}

export const SUBJECT_THEMES: Record<SubjectTheme, SubjectThemeSpec> = {
  os: {
    id: 'os',
    label: 'Operační systémy (OS)',
    shortLabel: 'OS',
    palette: { primary: '#1674bb', border: '#125d97', titleColor: '#3b95dc' },
    watermarkPaths:
      '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/>' +
      '<line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/>' +
      '<line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/>' +
      '<line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/>' +
      '<line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
  },
  net: {
    id: 'net',
    label: 'Počítačové sítě (Sítě)',
    shortLabel: 'Sítě',
    palette: { primary: '#0f766e', border: '#0d625b', titleColor: '#14b8a6' },
    watermarkPaths:
      '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>' +
      '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' +
      '<circle cx="12" cy="12" r="3" stroke-width="1.5"/>',
  },
  cyber: {
    id: 'cyber',
    label: 'Kyberbezpečnost',
    shortLabel: 'Kyberbezpečnost',
    palette: { primary: '#4338ca', border: '#3730a3', titleColor: '#6366f1' },
    watermarkPaths:
      '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="11" r="2.5"/>' +
      '<path d="M12 13.5v3" stroke-width="2"/>',
  },
};

export const SUBJECT_THEME_LIST: SubjectThemeSpec[] = SUBJECT_THEME_IDS.map((id) => SUBJECT_THEMES[id]);

export function isSubjectTheme(value: unknown): value is SubjectTheme {
  return value === 'os' || value === 'net' || value === 'cyber';
}

/** Odhad tématu z názvu předmětu (např. „Počítačové sítě“ → net). */
export function detectSubjectTheme(subject: string | undefined): SubjectTheme {
  const sub = (subject || '').toLowerCase();
  if (sub.includes('kyber') || sub.includes('bezpečnost') || sub.includes('security')) return 'cyber';
  if (sub.includes('sítě') || sub.includes('síť') || sub.includes('network') || sub.includes('socket')) return 'net';
  return 'os';
}

/* ------------------------- DOM + localStorage ------------------------- */

export function readSubjectThemeFromDom(): SubjectTheme {
  if (typeof window === 'undefined') return 'os';
  const attr = window.document.documentElement.getAttribute('data-subject-theme');
  return isSubjectTheme(attr) ? attr : 'os';
}

export function readColorSchemeFromDom(): ColorScheme {
  if (typeof window === 'undefined') return 'light';
  return window.document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function loadSavedSubjectTheme(): SubjectTheme | null {
  const saved = readStorage(STORAGE_KEYS.subjectTheme);
  return isSubjectTheme(saved) ? saved : null;
}

export function loadSavedColorScheme(): ColorScheme | null {
  const saved = readStorage(STORAGE_KEYS.colorScheme);
  return saved === 'light' || saved === 'dark' ? saved : null;
}

/** Nastaví atribut na `<html>`; volitelně zapíše do localStorage. */
export function applySubjectTheme(theme: SubjectTheme, persist = false): void {
  window.document.documentElement.setAttribute('data-subject-theme', theme);
  if (persist) writeStorage(STORAGE_KEYS.subjectTheme, theme);
}

export function applyColorScheme(scheme: ColorScheme, persist = false): void {
  window.document.documentElement.setAttribute('data-theme', scheme);
  if (persist) writeStorage(STORAGE_KEYS.colorScheme, scheme);
}

/** Vodoznak pro HTML export – stejná ikona jako v hlavičce, jen jako čisté SVG. */
export function watermarkSvg(theme: SubjectTheme): string {
  const spec = SUBJECT_THEMES[theme];
  return (
    `<svg width="260" height="260" viewBox="0 0 24 24" fill="none" stroke="${spec.palette.primary}" ` +
    'stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" ' +
    'style="position:absolute;right:-20px;bottom:-20px;opacity:0.08;pointer-events:none;">' +
    spec.watermarkPaths +
    '</svg>'
  );
}
