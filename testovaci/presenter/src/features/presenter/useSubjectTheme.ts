import { useSyncExternalStore } from 'react';
import { detectSubjectTheme, readSubjectThemeFromDom } from '../../shared/theme/subjectTheme';

function subscribeToSubjectTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-subject-theme'],
  });
  return () => observer.disconnect();
}

/**
 * Hlavička mění motiv přímo na <html>. Odběr funguje i v memoizovaném
 * náhledu a zachytí změnu mezi prvním vykreslením a připojením odběru.
 */
export function useSubjectTheme(subject: string) {
  const fallback = detectSubjectTheme(subject);
  return useSyncExternalStore(
    subscribeToSubjectTheme,
    () => document.documentElement.hasAttribute('data-subject-theme')
      ? readSubjectThemeFromDom()
      : fallback,
    () => fallback,
  );
}
