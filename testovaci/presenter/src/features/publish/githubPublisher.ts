/**
 * Nahrání souboru do repozitáře s GitHub Pages přes Contents API (režim osobního PAT).
 *
 * V produkčním režimu (`school_proxy`) orchestrátor `githubPublishClient.ts` posílá
 * soubory přes zabezpečenou Cloud Function `publishToGitHubPages` s Firebase ID tokenem
 * učitele (`@skolakrizik.cz`) bez jakéhokoli PAT tokenu v klientském bundlu.
 * Záložní lokální PAT se ukládá výhradně lokálně v IndexedDB (`AppSettings.publish.personalPat`).
 */

import { useSettingsStore } from '../../core/store/useSettingsStore';

const env = import.meta.env;

export const GITHUB_PAGES_CONFIG = {
  owner: env.VITE_GITHUB_PAGES_OWNER || 'filiphanel-art',
  repo: env.VITE_GITHUB_PAGES_REPO || 'spse-materialy',
  branch: env.VITE_GITHUB_PAGES_BRANCH || 'main',
} as const;

export function getEffectivePublishConfig(): {
  owner: string;
  repo: string;
  branch: string;
  mode: 'school_proxy' | 'personal_pat';
} {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    const pub = storeState.settings.publish;
    return {
      owner: pub.githubOwner || GITHUB_PAGES_CONFIG.owner,
      repo: pub.githubRepo || GITHUB_PAGES_CONFIG.repo,
      branch: pub.githubBranch || GITHUB_PAGES_CONFIG.branch,
      mode: pub.mode,
    };
  }
  return {
    owner: GITHUB_PAGES_CONFIG.owner,
    repo: GITHUB_PAGES_CONFIG.repo,
    branch: GITHUB_PAGES_CONFIG.branch,
    mode: 'personal_pat',
  };
}

interface GitHubContentsResponse {
  sha?: string;
  message?: string;
}

/** UTF-8 bezpečný base64 (btoa samo o sobě neumí diakritiku). */
function toBase64Utf8(text: string): string {
  return btoa(unescape(encodeURIComponent(text)));
}

export function clearLegacyGitHubPatKeys(): void {
  try {
    localStorage.removeItem('GITHUB_PAT');
    localStorage.removeItem('spse_github_pat');
  } catch {
    /* ignore */
  }
}

export function getStoredGitHubToken(): string {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    const idbPat = storeState.settings.publish.personalPat?.trim();
    if (idbPat) return idbPat;
    try {
      const oauth = localStorage.getItem('GITHUB_OAUTH_TOKEN');
      if (oauth && oauth.trim()) return oauth.trim();
    } catch {
      /* ignore */
    }
    return '';
  }

  try {
    const pat = localStorage.getItem('GITHUB_PAT') || localStorage.getItem('spse_github_pat');
    if (pat && pat.trim()) return pat.trim();
    const oauth = localStorage.getItem('GITHUB_OAUTH_TOKEN');
    if (oauth && oauth.trim()) return oauth.trim();
  } catch {
    /* ignore */
  }
  return '';
}

export function saveGitHubPat(token: string): void {
  const clean = token.trim();
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    void storeState.updatePublishConfig({ personalPat: clean || undefined });
    if (!clean) {
      clearLegacyGitHubPatKeys();
    }
    return;
  }

  if (clean) {
    localStorage.setItem('GITHUB_PAT', clean);
    localStorage.setItem('spse_github_pat', clean);
  } else {
    clearGitHubPat();
  }
}

export function clearGitHubPat(): void {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    void storeState.updatePublishConfig({ personalPat: undefined });
  }
  clearLegacyGitHubPatKeys();
}

export function clearAllGitHubTokens(): void {
  clearGitHubPat();
  try {
    localStorage.removeItem('GITHUB_OAUTH_TOKEN');
  } catch {
    /* ignore */
  }
}

export function getGitHubTokenSource(): 'pat' | 'oauth' | 'none' {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    if (storeState.settings.publish.personalPat?.trim()) {
      return 'pat';
    }
    try {
      if (localStorage.getItem('GITHUB_OAUTH_TOKEN')?.trim()) return 'oauth';
    } catch {
      /* ignore */
    }
    return 'none';
  }
  try {
    if (
      localStorage.getItem('GITHUB_PAT')?.trim() ||
      localStorage.getItem('spse_github_pat')?.trim()
    ) {
      return 'pat';
    }
    if (localStorage.getItem('GITHUB_OAUTH_TOKEN')?.trim()) return 'oauth';
  } catch {
    /* ignore */
  }
  return 'none';
}

/** Ověří přístup GitHub tokenu do cílového repozitáře. */
export async function verifyGitHubAccess(customToken?: string): Promise<{ ok: boolean; message: string; user?: string }> {
  const token = (customToken ?? getStoredGitHubToken()).trim();
  if (!token) {
    return { ok: false, message: 'Není nastaven žádný GitHub token.' };
  }

  const { owner, repo } = getEffectivePublishConfig();
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github.v3+json',
  };

  try {
    const userRes = await fetch('https://api.github.com/user', { headers, cache: 'no-store' });
    if (!userRes.ok) {
      if (userRes.status === 401) return { ok: false, message: 'Neplatný GitHub token (Bad credentials).' };
      return { ok: false, message: `Chyba ověření uživatele: ${userRes.statusText}` };
    }
    const userData = (await userRes.json()) as { login?: string };
    const username = userData.login || 'neznámý';

    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers, cache: 'no-store' });
    if (!repoRes.ok) {
      if (repoRes.status === 404) return { ok: false, message: `Repozitář ${owner}/${repo} nebyl nalezen nebo token nemá právo 'repo'.`, user: username };
      return { ok: false, message: `Chyba přístupu k repozitáři: ${repoRes.statusText}`, user: username };
    }
    const repoData = (await repoRes.json()) as { permissions?: { push?: boolean } };
    if (repoData.permissions && !repoData.permissions.push) {
      return { ok: false, message: `Token uživatele ${username} nemá oprávnění k zápisu (push) do ${owner}/${repo}.`, user: username };
    }

    return { ok: true, message: `Úspěšně připojeno jako ${username} s právy zápisu do ${owner}/${repo}.`, user: username };
  } catch (e) {
    return { ok: false, message: `Chyba připojení: ${e instanceof Error ? e.message : String(e)}` };
  }
}

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}\.(html|json)$/i;
const SAFE_FOLDER_REGEX = /^(2OP|3OP|4OP|4Ky|[a-zA-Z0-9_-]{1,24})$/;

export function validatePublishPath(
  filename: string,
  targetClass?: string
): { ok: true; filePath: string; folder: string; filename: string } | { ok: false; error: string } {
  const cleanName = String(filename || '').trim();
  if (
    !cleanName ||
    cleanName.length > 160 ||
    cleanName.includes('..') ||
    cleanName.includes('/') ||
    cleanName.includes('\\') ||
    cleanName.includes('%') ||
    cleanName.includes('\0') ||
    !SAFE_FILENAME_REGEX.test(cleanName)
  ) {
    return {
      ok: false,
      error: 'Neplatný název souboru pro publikaci. Povoleny jsou pouze čisté názvy .html nebo .json.',
    };
  }

  let folder = '';
  if (targetClass && targetClass.trim() && targetClass.trim() !== 'main') {
    const cleanFolder = targetClass.trim();
    if (
      cleanFolder === '.' ||
      cleanFolder === '..' ||
      cleanFolder.includes('..') ||
      cleanFolder.includes('/') ||
      cleanFolder.includes('\\') ||
      !SAFE_FOLDER_REGEX.test(cleanFolder)
    ) {
      return {
        ok: false,
        error: 'Neplatný název cílové složky pro publikaci.',
      };
    }
    folder = cleanFolder;
  }

  const filePath = folder ? `${folder}/${cleanName}` : cleanName;
  return { ok: true, filePath, folder, filename: cleanName };
}

export const publishWithPersonalPat = async (
  filename: string,
  contentStr: string,
  targetClass?: string
): Promise<string> => {
  const pathCheck = validatePublishPath(filename, targetClass);
  if (!pathCheck.ok) {
    throw new Error(pathCheck.error);
  }

  const token = getStoredGitHubToken();
  const { owner, repo, branch: defaultBranch } = getEffectivePublishConfig();

  if (!token) {
    throw new Error('Chybí GitHub token. Vložte Personal Access Token (PAT) nebo použijte školní proxy.');
  }

  const { filePath } = pathCheck;

  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github.v3+json',
  };

  let sha: string | undefined;
  try {
    const getRes = await fetch(`${apiUrl}?ref=${defaultBranch}`, { 
      headers, 
      cache: 'no-store'
    });

    if (getRes.status === 401) {
      // Pokud to byl starý OAuth token, odstraňme ho, aby nepřekážel
      if (localStorage.getItem('GITHUB_OAUTH_TOKEN')) {
        localStorage.removeItem('GITHUB_OAUTH_TOKEN');
      }
      throw new Error('Platnost GitHub přihlášení vypršela nebo je token neplatný (Bad credentials). Nastavte platný GitHub PAT v okně sdílení.');
    }

    if (getRes.ok) {
      const data = (await getRes.json()) as GitHubContentsResponse;
      sha = data.sha;
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Bad credentials')) {
      throw err;
    }
    console.warn('File does not exist yet or check failed', err);
  }

  const payload: Record<string, string> = {
    message: `Deploy ${filePath} for Google Classroom`,
    content: toBase64Utf8(contentStr),
    branch: defaultBranch, // VŽDY publikujeme do hlavní větve, jen do jiné složky!
  };
  if (sha) payload.sha = sha;

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!putRes.ok) {
    const errData = (await putRes.json().catch(() => ({}))) as GitHubContentsResponse;
    if (putRes.status === 401) {
      if (localStorage.getItem('GITHUB_OAUTH_TOKEN')) {
        localStorage.removeItem('GITHUB_OAUTH_TOKEN');
      }
      throw new Error('Platnost GitHub přihlášení vypršela (Bad credentials). Nastavte prosím platný GitHub PAT v okně sdílení.');
    }
    throw new Error(`Chyba při publikaci na GitHub: ${errData.message || putRes.statusText}`);
  }

  return `https://${owner}.github.io/${repo}/${filePath}`;
};

export const publishToGitHubPages = publishWithPersonalPat;

export interface GitHubFile {
  name: string;
  path: string;
  download_url: string;
}

export const fetchGitHubJsonFiles = async (targetClass?: string): Promise<GitHubFile[]> => {
  const token = getStoredGitHubToken();
  const { owner, repo, branch: defaultBranch } = getEffectivePublishConfig();

  const isSubfolder = targetClass && targetClass !== 'main';
  const folderPath = isSubfolder ? `${targetClass}` : '';
  
  // Načítáme soubory ze složky v hlavní větvi
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${folderPath}?ref=${defaultBranch}`;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
  };
  if (token) headers.Authorization = `token ${token}`;

  const res = await fetch(apiUrl, { headers, cache: 'no-store' });
  
  // Pokud složka ještě neexistuje, GitHub API vrátí 404 - to není chyba, jen je prázdná
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Chyba při načítání souborů: ${res.statusText}`);
  
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  
  interface RawGitHubItem {
    type?: string;
    name?: string;
    path?: string;
    download_url?: string;
  }
  
  return (data as RawGitHubItem[])
    .filter((f) => f.type === 'file' && typeof f.name === 'string' && f.name.endsWith('.json'))
    .map((f) => ({
      name: f.name || '',
      path: f.path || '',
      download_url: f.download_url || ''
    }));
};

export const fetchGitHubFileContent = async (downloadUrl: string): Promise<string> => {
  const res = await fetch(downloadUrl, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Chyba při stahování souboru: ${res.statusText}`);
  return res.text();
};
