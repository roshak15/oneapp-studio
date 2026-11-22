'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createPublishToGitHubPagesHandler } = require('../publishToGitHubPages');

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    ended: false,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      this.ended = true;
      return this;
    },
    send(raw) {
      this.body = raw;
      this.ended = true;
      return this;
    },
    end() {
      this.ended = true;
    },
  };
  return res;
}

function makeDeps(overrides = {}) {
  const fetchCalls = [];
  const defaultFetch = async (url, init) => {
    fetchCalls.push({ url, init });
    if (init.method === 'GET') {
      return { ok: false, status: 404, json: async () => ({}) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ commit: { sha: 'abc123commit' } }),
    };
  };

  const teachers = new Set([
    'filip.hanel@skolakrizik.cz',
    'adam.ryba@skolakrizik.cz',
    'zbynek.suchy@skolakrizik.cz',
  ]);

  const handler = createPublishToGitHubPagesHandler({
    verifyIdToken: async (token) => {
      if (token === 'valid-ryba') {
        return { uid: 'u-ryba', email: 'Adam.Ryba@skolakrizik.cz', email_verified: true };
      }
      if (token === 'valid-gmail') {
        return { uid: 'u-ext', email: 'hacker@gmail.com', email_verified: true };
      }
      if (token === 'valid-unverified') {
        return { uid: 'u-unv', email: 'novy@skolakrizik.cz', email_verified: false };
      }
      if (token === 'valid-not-teacher') {
        return { uid: 'u-stu', email: 'student@skolakrizik.cz', email_verified: true };
      }
      throw new Error('bad token');
    },
    isTeacherAllowed: async (email) => teachers.has(email),
    getToken: () => 'server_only_secret_token',
    fetchImpl: overrides.fetchImpl || defaultFetch,
    ...overrides,
  });

  return { handler, fetchCalls };
}

test('rejects non-POST methods, disallowed CORS origin, and missing/invalid Bearer token', async () => {
  const { handler } = makeDeps();

  const resGet = createMockRes();
  await handler({ method: 'GET', headers: {} }, resGet);
  assert.equal(resGet.statusCode, 405);

  const resCors = createMockRes();
  await handler({ method: 'POST', headers: { origin: 'https://evil.example' } }, resCors);
  assert.equal(resCors.statusCode, 403);
  assert.equal(resCors.body.code, 'FORBIDDEN_ORIGIN');

  const resNoAuth = createMockRes();
  await handler({ method: 'POST', headers: {} }, resNoAuth);
  assert.equal(resNoAuth.statusCode, 401);

  const resBadToken = createMockRes();
  await handler({ method: 'POST', headers: { authorization: 'Bearer invalid' } }, resBadToken);
  assert.equal(resBadToken.statusCode, 401);
});

test('enforces @skolakrizik.cz email_verified and /teachers/{email} allowlist', async () => {
  const { handler } = makeDeps();

  const reqBase = {
    method: 'POST',
    body: {
      filename: 'bash.html',
      content: '<h1>Bash</h1>',
      targetClass: '3OP',
    },
  };

  const resGmail = createMockRes();
  await handler({ ...reqBase, headers: { authorization: 'Bearer valid-gmail' } }, resGmail);
  assert.equal(resGmail.statusCode, 403);
  assert.equal(resGmail.body.code, 'FORBIDDEN_DOMAIN');

  const resUnverified = createMockRes();
  await handler({ ...reqBase, headers: { authorization: 'Bearer valid-unverified' } }, resUnverified);
  assert.equal(resUnverified.statusCode, 403);
  assert.equal(resUnverified.body.code, 'FORBIDDEN_DOMAIN');

  const resNotAllowlisted = createMockRes();
  await handler(
    { ...reqBase, headers: { authorization: 'Bearer valid-not-teacher' } },
    resNotAllowlisted
  );
  assert.equal(resNotAllowlisted.statusCode, 403);
  assert.equal(resNotAllowlisted.body.code, 'TEACHER_NOT_ALLOWLISTED');
});

test('rejects non-allowlisted repo/branch, path traversal, dangerous extensions, oversized payload, and missing server token', async () => {
  const { handler } = makeDeps();
  const headers = { authorization: 'Bearer valid-ryba' };

  // Non-allowlisted target repo/branch
  const resTarget = createMockRes();
  await handler(
    {
      method: 'POST',
      headers,
      body: {
        filename: 'test.html',
        content: '<p>ok</p>',
        owner: 'attacker',
        repo: 'repo',
        branch: 'main',
      },
    },
    resTarget
  );
  assert.equal(resTarget.statusCode, 403);

  const resBranch = createMockRes();
  await handler(
    {
      method: 'POST',
      headers,
      body: {
        filename: 'test.html',
        content: '<p>ok</p>',
        owner: 'filiphanel-art',
        repo: 'spse-materialy',
        branch: 'gh-pages',
      },
    },
    resBranch
  );
  assert.equal(resBranch.statusCode, 403);

  // Path traversal & dangerous extensions
  for (const badReq of [
    { filename: '../secret.html', targetClass: '3OP' },
    { filename: '.github/workflows/pwn.yml', targetClass: 'main' },
    { filename: 'a/b.html', targetClass: 'main' },
    { filename: 'payload.js', targetClass: 'main' },
    { filename: 'ok.html', targetClass: '../' },
    { filename: 'ok.html', targetClass: 'foo/bar' },
  ]) {
    const resBadPath = createMockRes();
    await handler(
      { method: 'POST', headers, body: { ...badReq, content: '<p>x</p>' } },
      resBadPath
    );
    assert.equal(resBadPath.statusCode, 400, `Expected 400 for ${JSON.stringify(badReq)}`);
  }

  // Oversized payload (> 5 MiB)
  const resBig = createMockRes();
  await handler(
    {
      method: 'POST',
      headers,
      body: { filename: 'big.html', content: 'a'.repeat(5 * 1024 * 1024 + 10) },
    },
    resBig
  );
  assert.equal(resBig.statusCode, 413);

  // Missing server token -> 503 without leaking secret names
  const { handler: noTokenHandler } = makeDeps({ getToken: () => '' });
  const resNoToken = createMockRes();
  await noTokenHandler(
    { method: 'POST', headers, body: { filename: 'ok.html', content: '<p>ok</p>' } },
    resNoToken
  );
  assert.equal(resNoToken.statusCode, 503);
  assert.equal(JSON.stringify(resNoToken.body).includes('GITHUB_PUBLISH_TOKEN'), false);
});

test('commits new and existing files via GitHub Contents API with UTF-8 Czech diacritics and sha handling', async () => {
  const czechText = '<h1>Příliš žluťoučký kůň úpěl ďábelské ódy</h1>';

  // Case A: new file (GET 404 -> PUT without sha)
  const { handler: newHandler, fetchCalls: newCalls } = makeDeps();
  const resNew = createMockRes();
  await newHandler(
    {
      method: 'POST',
      headers: {
        authorization: 'Bearer valid-ryba',
        origin: 'https://krizik-prezenter.web.app',
      },
      body: {
        filename: 'bash_vypisky.html',
        content: czechText,
        targetClass: '3OP',
      },
    },
    resNew
  );
  assert.equal(resNew.statusCode, 200);
  assert.equal(resNew.body.ok, true);
  assert.equal(
    resNew.body.publicUrl,
    'https://filiphanel-art.github.io/spse-materialy/3OP/bash_vypisky.html'
  );
  assert.equal(newCalls.length, 2);
  assert.equal(newCalls[1].init.headers.Authorization, 'Bearer server_only_secret_token');
  const putBodyNew = JSON.parse(newCalls[1].init.body);
  assert.equal(putBodyNew.sha, undefined);
  assert.equal(Buffer.from(putBodyNew.content, 'base64').toString('utf8'), czechText);

  // Case B: existing file (GET 200 { sha } -> PUT with sha)
  const { handler: updateHandler, fetchCalls: updateCalls } = makeDeps({
    fetchImpl: async (url, init) => {
      updateCalls.push({ url, init });
      if (init.method === 'GET') {
        return { ok: true, status: 200, json: async () => ({ sha: 'existing-sha-999' }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ commit: { sha: 'updated-commit-sha' } }),
      };
    },
  });
  const resUpd = createMockRes();
  await updateHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-ryba' },
      body: {
        filename: 'doc_bash.json',
        content: '{"title":"Síť"}',
        targetClass: 'main',
      },
    },
    resUpd
  );
  assert.equal(resUpd.statusCode, 200);
  assert.equal(
    resUpd.body.publicUrl,
    'https://filiphanel-art.github.io/spse-materialy/doc_bash.json'
  );
  const putBodyUpd = JSON.parse(updateCalls[1].init.body);
  assert.equal(putBodyUpd.sha, 'existing-sha-999');
});
