/** Malé kontroly pro čtení nedůvěryhodného JSONu; neprovádějí konverze dat. */
export const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  isObject(value) && !Array.isArray(value);

export const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);

/** Pole mohou mít vlastnosti také; zachováváme dosavadní čtení obálek. */
export const objectValue = (value: unknown): Record<string, unknown> =>
  isObject(value) ? value : {};

export const stringValue = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

export const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

type TextScalar = string | number | boolean;
const isTextScalar = (value: unknown): value is TextScalar =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/**
 * Import historicky předává i skalární hodnoty v textových polích (např. answer: 8).
 * Nepřevádíme je na text ani je nezahazujeme; úzká assertion zachovává starší kontrakt.
 */
export const passthroughText = (value: unknown, fallback = ''): string =>
  isTextScalar(value) ? value as string : fallback;

export const passthroughOptionalText = (value: unknown): string | undefined =>
  isTextScalar(value) ? value as string : undefined;

/** Odrážky a ostatní textové seznamy mohou obsahovat čísla; ponecháváme celé původní pole. */
export function passthroughTextArray(value: unknown, fallback: string[] = []): string[] {
  if (!isUnknownArray(value) || !value.every((item) => item === null || isTextScalar(item))) return fallback;
  return value as string[];
}
