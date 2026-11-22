import { getCurrentIdToken } from '../../services/auth/authService';
import {
  getEffectivePublishConfig,
  publishWithPersonalPat,
  validatePublishPath,
} from './githubPublisher';

export type PublishErrorCode =
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN_DOMAIN'
  | 'MISSING_PAT'
  | 'PROXY_UNAVAILABLE'
  | 'VALIDATION_ERROR'
  | 'GITHUB_ERROR';

export class PublishClientError extends Error {
  constructor(
    public readonly code: PublishErrorCode,
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = 'PublishClientError';
  }
}

export interface PublishRequest {
  filename: string;
  content: string;
  targetClass?: string;
}

export interface PublishClientDeps {
  getPublishConfig?: typeof getEffectivePublishConfig;
  getIdToken?: () => Promise<string | null>;
  publishWithPat?: (
    filename: string,
    content: string,
    targetClass?: string
  ) => Promise<string>;
  fetchImpl?: typeof fetch;
  proxyUrl?: string;
}

export { validatePublishPath };

export function resolvePublishProxyUrl(): string {
  const custom = import.meta.env.VITE_PUBLISH_PROXY_URL?.trim();
  if (custom) return custom;
  return '/api/publishToGitHubPages';
}

function mapProxyErrorCode(status: number, serverCode?: string): PublishErrorCode {
  if (status === 401 || serverCode === 'UNAUTHENTICATED' || serverCode === 'INVALID_TOKEN') {
    return 'AUTH_REQUIRED';
  }
  if (
    status === 403 &&
    (serverCode === 'FORBIDDEN_DOMAIN' || serverCode === 'TEACHER_NOT_ALLOWLISTED')
  ) {
    return 'FORBIDDEN_DOMAIN';
  }
  if (status === 400 || status === 413 || serverCode === 'VALIDATION_ERROR' || serverCode === 'PAYLOAD_TOO_LARGE') {
    return 'VALIDATION_ERROR';
  }
  if (status === 503 || serverCode === 'PROXY_UNCONFIGURED') {
    return 'PROXY_UNAVAILABLE';
  }
  return 'GITHUB_ERROR';
}

export async function publishContentToGitHubPages(
  req: PublishRequest,
  deps?: PublishClientDeps
): Promise<string> {
  const pathCheck = validatePublishPath(req.filename, req.targetClass);
  if (!pathCheck.ok) {
    throw new PublishClientError('VALIDATION_ERROR', pathCheck.error, 400);
  }

  const getConfig = deps?.getPublishConfig || getEffectivePublishConfig;
  const config = getConfig();

  if (config.mode === 'personal_pat') {
    const patFn = deps?.publishWithPat || publishWithPersonalPat;
    try {
      return await patFn(req.filename, req.content, req.targetClass);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Chybí GitHub token') || msg.includes('Bad credentials')) {
        throw new PublishClientError('MISSING_PAT', msg, 401);
      }
      throw new PublishClientError('GITHUB_ERROR', msg);
    }
  }

  // Režim school_proxy: používá pouze Firebase ID token přes fetch()
  const getIdToken = deps?.getIdToken || (() => getCurrentIdToken(false));
  const idToken = await getIdToken();
  if (!idToken) {
    throw new PublishClientError(
      'AUTH_REQUIRED',
      'Pro publikaci přes školní proxy se přihlaste školním účtem @skolakrizik.cz nebo v Nastavení přepněte na vlastní PAT.',
      401
    );
  }

  const proxyUrl = deps?.proxyUrl || resolvePublishProxyUrl();
  const fetchImpl = deps?.fetchImpl || fetch;

  let res: Response;
  try {
    res = await fetchImpl(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        filename: pathCheck.filename,
        content: req.content,
        ...(pathCheck.folder ? { targetClass: pathCheck.folder } : {}),
        owner: config.owner,
        repo: config.repo,
        branch: config.branch,
      }),
    });
  } catch (err) {
    throw new PublishClientError(
      'PROXY_UNAVAILABLE',
      `Školní publikační proxy je nedostupná: ${err instanceof Error ? err.message : String(err)}`,
      503
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    publicUrl?: string;
    code?: string;
    error?: string;
  };

  if (!res.ok || !data.publicUrl) {
    const code = mapProxyErrorCode(res.status, data.code);
    throw new PublishClientError(
      code,
      data.error || `Publikace přes školní proxy selhala (${res.status}).`,
      res.status
    );
  }

  return data.publicUrl;
}
