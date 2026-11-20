/**
 * Nahrání souboru do repozitáře s GitHub Pages přes Contents API.
 *
 * !!! BEZPEČNOSTNÍ UPOZORNĚNÍ !!!
 * Token z `VITE_GITHUB_PAT` Vite zapeče do klientského bundle – každý, kdo
 * otevře DevTools, ho vidí a může zapisovat do repozitáře. Pro produkční
 * nasazení patří publikace za malý server / Cloudflare Worker, který token
 * drží u sebe, nebo se má použít GitHub App s OAuth přihlášením uživatele.
 * Do té doby: token pouze s právem `contents:write` na jediný repozitář,
 * pravidelná rotace.
 */

const env = import.meta.env;

export const GITHUB_PAGES_CONFIG = {
  owner: env.VITE_GITHUB_PAGES_OWNER || 'filiphanel-art',
  repo: env.VITE_GITHUB_PAGES_REPO || 'spse-materialy',
  branch: env.VITE_GITHUB_PAGES_BRANCH || 'main',
} as const;

interface GitHubContentsResponse {
  sha?: string;
  message?: string;
}

/** UTF-8 bezpečný base64 (btoa samo o sobě neumí diakritiku). */
function toBase64Utf8(text: string): string {
  return btoa(unescape(encodeURIComponent(text)));
}

export function getStoredGitHubToken(): string {
  const pat = localStorage.getItem('GITHUB_PAT') || localStorage.getItem('spse_github_pat');
  if (pat && pat.trim()) return pat.trim();
  const oauth = localStorage.getItem('GITHUB_OAUTH_TOKEN');
  if (oauth && oauth.trim()) return oauth.trim();
  const envPat = env.VITE_GITHUB_PAT;
  if (envPat && envPat.trim()) return envPat.trim();
  return '';
}

export function saveGitHubPat(token: string): void {
  const clean = token.trim();
  if (clean) {
    localStorage.setItem('GITHUB_PAT', clean);
    localStorage.setItem('spse_github_pat', clean);
  } else {
    clearGitHubPat();
  }
}

export function clearGitHubPat(): void {
  localStorage.removeItem('GITHUB_PAT');
  localStorage.removeItem('spse_github_pat');
}

export function clearAllGitHubTokens(): void {
  clearGitHubPat();
  localStorage.removeItem('GITHUB_OAUTH_TOKEN');
}

export function getGitHubTokenSource(): 'pat' | 'oauth' | 'env' | 'none' {
  if (localStorage.getItem('GITHUB_PAT') || localStorage.getItem('spse_github_pat')) return 'pat';
  if (localStorage.getItem('GITHUB_OAUTH_TOKEN')) return 'oauth';
  if (env.VITE_GITHUB_PAT) return 'env';
  return 'none';
}

/** Ověří přístup GitHub tokenu do cílového repozitáře. */
export async function verifyGitHubAccess(customToken?: string): Promise<{ ok: boolean; message: string; user?: string }> {
  const token = (customToken ?? getStoredGitHubToken()).trim();
  if (!token) {
    return { ok: false, message: 'Není nastaven žádný GitHub token.' };
  }

  const { owner, repo } = GITHUB_PAGES_CONFIG;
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

export const publishToGitHubPages = async (filename: string, contentStr: string, targetClass?: string): Promise<string> => {
  const token = getStoredGitHubToken();
  const { owner, repo, branch: defaultBranch } = GITHUB_PAGES_CONFIG;

  if (!token) {
    throw new Error('Chybí GitHub token. Vložte Personal Access Token (PAT) nebo se přihlaste přes GitHub.');
  }

  // Uložíme do podsložky (např. 4OP/), pokud to není main
  const isSubfolder = targetClass && targetClass !== 'main';
  const filePath = isSubfolder ? `${targetClass}/${filename}` : filename;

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

  // GitHub Pages nyní nativně funguje pro všechny třídy díky složkám
  if (isSubfolder) {
    return `https://${owner}.github.io/${repo}/${targetClass}/${filename}`;
  } else {
    return `https://${owner}.github.io/${repo}/${filename}`;
  }
};

export interface GitHubFile {
  name: string;
  path: string;
  download_url: string;
}

export const fetchGitHubJsonFiles = async (targetClass?: string): Promise<GitHubFile[]> => {
  const token = getStoredGitHubToken();
  const { owner, repo, branch: defaultBranch } = GITHUB_PAGES_CONFIG;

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
