'use strict';

const path = require('node:path');
const { onRequest } = require('firebase-functions/v2/https');

const DEFAULT_ALLOWED_ORIGINS = [
  'https://krizik-prezenter.web.app',
  'https://krizik-prezenter.firebaseapp.com',
  'https://skolakriziktesty.web.app',
  'https://skolakriziktesty.firebaseapp.com',
  'http://localhost:3000',
  'http://localhost:5173',
];

const DEFAULT_ALLOWED_TARGETS = ['filiphanel-art/spse-materialy@main'];
const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024;
const FILENAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}\.(html|json)$/i;
const FOLDER_REGEX = /^(2OP|3OP|4OP|4Ky|[a-zA-Z0-9_-]{1,24})$/;

function getConfiguredAllowedOrigins() {
  const extra = String(process.env.PUBLISH_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]));
}

function getConfiguredAllowedTargets() {
  const raw = String(process.env.PUBLISH_ALLOWLIST_TARGETS || '').trim();
  if (!raw) return DEFAULT_ALLOWED_TARGETS;
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_TARGETS;
}

function sendJson(res, statusCode, body) {
  if (typeof res.status === 'function') {
    res.status(statusCode);
  } else {
    res.statusCode = statusCode;
  }
  if (typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  if (typeof res.json === 'function') {
    res.json(body);
  } else if (typeof res.send === 'function') {
    res.send(JSON.stringify(body));
  } else if (typeof res.end === 'function') {
    res.end(JSON.stringify(body));
  }
}

function isAllowedTeacherEmail(email, emailVerified) {
  const normalized = String(email || '').trim().toLowerCase();
  return Boolean(emailVerified === true && normalized.endsWith('@skolakrizik.cz'));
}

function validatePublishTarget(owner, repo, branch, allowedTargets = DEFAULT_ALLOWED_TARGETS) {
  const cleanOwner = String(owner || 'filiphanel-art').trim();
  const cleanRepo = String(repo || 'spse-materialy').trim();
  const cleanBranch = String(branch || 'main').trim();
  const key = `${cleanOwner}/${cleanRepo}@${cleanBranch}`;
  if (!allowedTargets.includes(key)) {
    return {
      ok: false,
      error: `Cílový repozitář nebo větev (${key}) není na seznamu povolených cílů.`,
    };
  }
  return { ok: true, owner: cleanOwner, repo: cleanRepo, branch: cleanBranch };
}

function validatePublishPath(filename, targetClass) {
  const rawName = String(filename || '').trim();
  if (
    !rawName ||
    rawName.length > 160 ||
    rawName.includes('..') ||
    rawName.includes('/') ||
    rawName.includes('\\') ||
    rawName.includes('%') ||
    rawName.includes('\0') ||
    !FILENAME_REGEX.test(rawName)
  ) {
    return {
      ok: false,
      error: 'Neplatný název souboru. Povoleny jsou pouze čisté názvy s příponou .html nebo .json.',
    };
  }

  let folder = '';
  if (targetClass !== undefined && targetClass !== null && String(targetClass).trim() !== '') {
    const rawFolder = String(targetClass).trim();
    if (rawFolder !== 'main') {
      if (
        rawFolder === '.' ||
        rawFolder === '..' ||
        rawFolder.includes('..') ||
        rawFolder.includes('/') ||
        rawFolder.includes('\\') ||
        !FOLDER_REGEX.test(rawFolder)
      ) {
        return {
          ok: false,
          error: 'Neplatný název cílové složky.',
        };
      }
      folder = rawFolder;
    }
  }

  const filePath = folder ? `${folder}/${rawName}` : rawName;
  if (
    path.posix.normalize(filePath) !== filePath ||
    filePath.startsWith('.') ||
    filePath.startsWith('/')
  ) {
    return {
      ok: false,
      error: 'Cesta k souboru neprošla bezpečnostní kontrolou.',
    };
  }

  return { ok: true, filePath, folder, filename: rawName };
}

function encodePathSegments(filePath) {
  return filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function createPublishToGitHubPagesHandler(deps) {
  const verifyIdToken = deps.verifyIdToken;
  const isTeacherAllowed = deps.isTeacherAllowed;
  const getToken = deps.getToken || (() => process.env.GITHUB_PUBLISH_TOKEN);
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const getAllowedOrigins = deps.getAllowedOrigins || getConfiguredAllowedOrigins;
  const getAllowedTargets = deps.getAllowedTargets || getConfiguredAllowedTargets;

  return async (req, res) => {
    const origin = req.headers?.origin || req.headers?.Origin || '';
    const allowedOrigins = getAllowedOrigins();

    if (origin) {
      if (!allowedOrigins.includes(origin)) {
        return sendJson(res, 403, {
          code: 'FORBIDDEN_ORIGIN',
          error: 'Nepovolený původ požadavku (CORS).',
        });
      }
      if (typeof res.setHeader === 'function') {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      }
    }

    if (req.method === 'OPTIONS') {
      if (typeof res.status === 'function') {
        res.status(204);
      } else {
        res.statusCode = 204;
      }
      if (typeof res.end === 'function') res.end();
      return;
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, {
        code: 'METHOD_NOT_ALLOWED',
        error: 'Povolena je pouze metoda POST.',
      });
    }

    const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    if (!match || !match[1]) {
      return sendJson(res, 401, {
        code: 'UNAUTHENTICATED',
        error: 'Chybí Firebase ID token.',
      });
    }

    let decoded;
    try {
      decoded = await verifyIdToken(match[1]);
    } catch {
      return sendJson(res, 401, {
        code: 'INVALID_TOKEN',
        error: 'Neplatný nebo expirovaný Firebase ID token.',
      });
    }

    const email = String(decoded?.email || '').trim().toLowerCase();
    if (!isAllowedTeacherEmail(email, decoded?.email_verified)) {
      return sendJson(res, 403, {
        code: 'FORBIDDEN_DOMAIN',
        error: 'Přístup povolen pouze pro ověřené školní účty @skolakrizik.cz.',
      });
    }

    let teacherAllowed = false;
    try {
      teacherAllowed = await isTeacherAllowed(email, decoded.uid);
    } catch {
      teacherAllowed = false;
    }
    if (!teacherAllowed) {
      return sendJson(res, 403, {
        code: 'TEACHER_NOT_ALLOWLISTED',
        error: 'Účet není v seznamu oprávněných učitelů (/teachers).',
      });
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return sendJson(res, 400, {
          code: 'VALIDATION_ERROR',
          error: 'Tělo požadavku není platný JSON.',
        });
      }
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendJson(res, 400, {
        code: 'VALIDATION_ERROR',
        error: 'Chybí JSON payload.',
      });
    }

    const targetCheck = validatePublishTarget(
      body.owner,
      body.repo,
      body.branch,
      getAllowedTargets()
    );
    if (!targetCheck.ok) {
      return sendJson(res, 403, {
        code: 'FORBIDDEN_TARGET',
        error: targetCheck.error,
      });
    }

    const pathCheck = validatePublishPath(body.filename, body.targetClass);
    if (!pathCheck.ok) {
      return sendJson(res, 400, {
        code: 'VALIDATION_ERROR',
        error: pathCheck.error,
      });
    }

    if (typeof body.content !== 'string' || body.content.length === 0) {
      return sendJson(res, 400, {
        code: 'VALIDATION_ERROR',
        error: 'Obsah souboru musí být neprázdný řetězec.',
      });
    }

    if (Buffer.byteLength(body.content, 'utf8') > MAX_PAYLOAD_BYTES) {
      return sendJson(res, 413, {
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Velikost souboru překračuje limit 5 MiB.',
      });
    }

    const githubToken = String(getToken() || '').trim();
    if (!githubToken) {
      return sendJson(res, 503, {
        code: 'PROXY_UNCONFIGURED',
        error: 'Serverová publikace zatím není nakonfigurována.',
      });
    }

    const { owner, repo, branch } = targetCheck;
    const { filePath } = pathCheck;
    const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodePathSegments(filePath)}`;
    const ghHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'OneAPP-krz-PublishProxy/1.0',
    };

    let existingSha;
    try {
      const getRes = await fetchImpl(`${apiBase}?ref=${encodeURIComponent(branch)}`, {
        method: 'GET',
        headers: ghHeaders,
      });
      if (getRes.ok) {
        const getData = await getRes.json();
        existingSha = getData?.sha;
      } else if (getRes.status === 401 || getRes.status === 403) {
        return sendJson(res, 502, {
          code: 'GITHUB_AUTH_ERROR',
          error: 'Serverový publikační klíč nemá oprávnění k zápisu do repozitáře.',
        });
      }
    } catch {
      return sendJson(res, 502, {
        code: 'GITHUB_UPSTREAM_ERROR',
        error: 'Nepodařilo se ověřit stav souboru v GitHub repozitáři.',
      });
    }

    const putPayload = {
      message: `Deploy ${filePath} via OneAPP (${email})`,
      content: Buffer.from(body.content, 'utf8').toString('base64'),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    };

    try {
      const putRes = await fetchImpl(apiBase, {
        method: 'PUT',
        headers: {
          ...ghHeaders,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(putPayload),
      });

      if (!putRes.ok) {
        return sendJson(res, 502, {
          code: 'GITHUB_ERROR',
          error: `GitHub API vrátilo chybu (${putRes.status}).`,
        });
      }

      const putData = await putRes.json().catch(() => ({}));
      const publicUrl = `https://${owner}.github.io/${repo}/${filePath}`;
      return sendJson(res, 200, {
        ok: true,
        publicUrl,
        filePath,
        commitSha: putData?.commit?.sha || null,
      });
    } catch {
      return sendJson(res, 502, {
        code: 'GITHUB_ERROR',
        error: 'Chyba komunikace při zápisu na GitHub Pages.',
      });
    }
  };
}

function createPublishToGitHubPagesFunction({ adminAuth, db }) {
  const handler = createPublishToGitHubPagesHandler({
    verifyIdToken: (idToken) => adminAuth.verifyIdToken(idToken, true),
    isTeacherAllowed: async (email) => {
      const snap = await db.collection('teachers').doc(email).get();
      return snap.exists && snap.data()?.active === true;
    },
  });

  // Pozn.: Funkce čte `process.env.GITHUB_PUBLISH_TOKEN` z `functions/.env`.
  // Pokud místo `.env` použijete Secret Manager (`firebase functions:secrets:set GITHUB_PUBLISH_TOKEN`),
  // přidejte do options níže `secrets: ['GITHUB_PUBLISH_TOKEN']` a klíč nedefinujte v `.env`.
  return onRequest({ region: 'europe-west1', maxInstances: 10 }, handler);
}

module.exports = {
  DEFAULT_ALLOWED_ORIGINS,
  DEFAULT_ALLOWED_TARGETS,
  MAX_PAYLOAD_BYTES,
  isAllowedTeacherEmail,
  validatePublishTarget,
  validatePublishPath,
  createPublishToGitHubPagesHandler,
  createPublishToGitHubPagesFunction,
};
