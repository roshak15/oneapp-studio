/**
 * Publikace materiálu na GitHub Pages a předání odkazu do Google Classroom.
 *
 * Společný postup pro vygenerovanou prezentaci i pro ručně nahraný HTML soubor:
 *  1. nahrát obsah do repozitáře (githubPublisher)
 *  2. počkat, než GitHub Pages URL skutečně začne odpovídat
 *     (jinak si Classroom stáhne náhled 404 stránky)
 *  3. otevřít sdílecí odkaz Classroom
 */

import { publishContentToGitHubPages } from '../githubPublishClient';

const LIVE_CHECK_ATTEMPTS = 5;
const LIVE_CHECK_INTERVAL_MS = 1500;

/** Opakovaně zkouší HEAD požadavek, dokud URL neodpoví 2xx/3xx nebo nevyprší pokusy. */
export async function waitUntilLive(
  url: string,
  attempts = LIVE_CHECK_ATTEMPTS,
  intervalMs = LIVE_CHECK_INTERVAL_MS
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      if (res.ok && res.status !== 404) return true;
    } catch {
      /* síťové chyby během čekání ignorujeme */
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

export function buildClassroomShareUrl(publicUrl: string, title: string): string {
  return `https://classroom.google.com/share?url=${encodeURIComponent(publicUrl)}&title=${encodeURIComponent(title)}`;
}

export interface ClassroomPublishResult {
  publicUrl: string;
  shareUrl: string;
  /** Zda se odkaz podařilo otevřít (false = zablokovaný popup). */
  opened: boolean;
}

/** Bezpečný název souboru pro GitHub Pages z titulku prezentace. */
export function deckPagesFilename(title: string): string {
  const safe = (title || 'prezentace')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
  return `${safe}.html`;
}

/** Bezpečný název pro publikované výpisky (dokument). */
export function documentPagesFilename(title: string): string {
  const safe = (title || 'vypisky')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
  return `doc_${safe}.html`;
}

/** Bezpečný název pro ručně nahraný soubor. */
export function uploadPagesFilename(originalName: string): string {
  const safe = (originalName || 'file')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '_');
  return `custom_${safe}`;
}

export async function publishHtmlToClassroom(
  filename: string,
  html: string,
  shareTitle: string,
  targetBranch?: string,
  deckJson?: string
): Promise<ClassroomPublishResult> {
  const publicUrl = await publishContentToGitHubPages({
    filename,
    content: html,
    targetClass: targetBranch,
  });

  if (deckJson) {
    const jsonFilename = filename.replace('.html', '.json');
    try {
      await publishContentToGitHubPages({
        filename: jsonFilename,
        content: deckJson,
        targetClass: targetBranch,
      });
    } catch (err) {
      console.warn('Failed to upload JSON to GitHub', err);
    }
  }

  await waitUntilLive(publicUrl);
  const shareUrl = buildClassroomShareUrl(publicUrl, shareTitle);
  const win = window.open(shareUrl, '_blank', 'noopener,noreferrer');
  return { publicUrl, shareUrl, opened: !!win };
}
