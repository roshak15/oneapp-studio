import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Auth } from 'firebase/auth';
import {
  PublishClientError,
  publishContentToGitHubPages,
  validatePublishPath,
} from '../features/publish/githubPublishClient';
import { publishHtmlToClassroom } from '../features/publish/exporters/classroomPublish';
import { useSettingsStore } from '../core/store/useSettingsStore';
import * as firebaseApp from '../services/auth/firebaseApp';

describe('Phase 3 Track C — githubPublishClient (Dual-Mode school_proxy vs personal_pat)', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettingsForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('school_proxy mode sends POST with Bearer ID token and never calls api.github.com directly', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        publicUrl: 'https://filiphanel-art.github.io/spse-materialy/3OP/bash.html',
      }),
    });

    const url = await publishContentToGitHubPages(
      {
        filename: 'bash.html',
        content: '<h1>Bash</h1>',
        targetClass: '3OP',
      },
      {
        getPublishConfig: () => ({
          owner: 'filiphanel-art',
          repo: 'spse-materialy',
          branch: 'main',
          mode: 'school_proxy',
        }),
        getIdToken: async () => 'firebase-id-token-123',
        fetchImpl: fetchMock as unknown as typeof fetch,
        proxyUrl: '/api/publishToGitHubPages',
      }
    );

    expect(url).toBe('https://filiphanel-art.github.io/spse-materialy/3OP/bash.html');
    expect(fetchMock).toHaveBeenCalledOnce();
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe('/api/publishToGitHubPages');
    expect(calledUrl).not.toContain('api.github.com');
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer firebase-id-token-123',
      'Content-Type': 'application/json',
    });
  });

  it('school_proxy throws AUTH_REQUIRED without calling fetch when user is guest', async () => {
    const fetchMock = vi.fn();

    await expect(
      publishContentToGitHubPages(
        { filename: 'bash.html', content: '<h1>Bash</h1>' },
        {
          getPublishConfig: () => ({
            owner: 'filiphanel-art',
            repo: 'spse-materialy',
            branch: 'main',
            mode: 'school_proxy',
          }),
          getIdToken: async () => null,
          fetchImpl: fetchMock as unknown as typeof fetch,
        }
      )
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps server proxy error responses (401, 403 FORBIDDEN_DOMAIN, 503 PROXY_UNCONFIGURED) to PublishClientError', async () => {
    const cases: Array<{ status: number; serverCode: string; expected: string }> = [
      { status: 401, serverCode: 'UNAUTHENTICATED', expected: 'AUTH_REQUIRED' },
      { status: 403, serverCode: 'FORBIDDEN_DOMAIN', expected: 'FORBIDDEN_DOMAIN' },
      { status: 403, serverCode: 'TEACHER_NOT_ALLOWLISTED', expected: 'FORBIDDEN_DOMAIN' },
      { status: 503, serverCode: 'PROXY_UNCONFIGURED', expected: 'PROXY_UNAVAILABLE' },
    ];

    for (const c of cases) {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: c.status,
        json: async () => ({ code: c.serverCode, error: 'Chyba proxy' }),
      });

      await expect(
        publishContentToGitHubPages(
          { filename: 'ok.html', content: '<p>ok</p>' },
          {
            getPublishConfig: () => ({
              owner: 'filiphanel-art',
              repo: 'spse-materialy',
              branch: 'main',
              mode: 'school_proxy',
            }),
            getIdToken: async () => 'tok',
            fetchImpl: fetchMock as unknown as typeof fetch,
          }
        )
      ).rejects.toSatisfy(
        (err: unknown) => err instanceof PublishClientError && err.code === c.expected
      );
    }
  });

  it('personal_pat mode skips getIdToken and delegates to publishWithPersonalPat even as guest', async () => {
    const getIdTokenMock = vi.fn();
    const patMock = vi.fn().mockResolvedValue('https://filiphanel-art.github.io/spse-materialy/test.html');

    const url = await publishContentToGitHubPages(
      { filename: 'test.html', content: '<p>pat</p>' },
      {
        getPublishConfig: () => ({
          owner: 'filiphanel-art',
          repo: 'spse-materialy',
          branch: 'main',
          mode: 'personal_pat',
        }),
        getIdToken: getIdTokenMock,
        publishWithPat: patMock,
      }
    );

    expect(url).toBe('https://filiphanel-art.github.io/spse-materialy/test.html');
    expect(getIdTokenMock).not.toHaveBeenCalled();
    expect(patMock).toHaveBeenCalledWith('test.html', '<p>pat</p>', undefined);
  });

  it('validates client paths against traversal and disallowed extensions', () => {
    expect(validatePublishPath('../secret.html', '3OP').ok).toBe(false);
    expect(validatePublishPath('sub/file.html', 'main').ok).toBe(false);
    expect(validatePublishPath('workflow.yml', 'main').ok).toBe(false);
    expect(validatePublishPath('.env', 'main').ok).toBe(false);
    expect(validatePublishPath('evil.js', 'main').ok).toBe(false);
    expect(validatePublishPath('ok.html', '..').ok).toBe(false);

    expect(validatePublishPath('bash_vypisky.html', '3OP')).toEqual({
      ok: true,
      filePath: '3OP/bash_vypisky.html',
      folder: '3OP',
      filename: 'bash_vypisky.html',
    });
    expect(validatePublishPath('doc_bash.json', 'main')).toEqual({
      ok: true,
      filePath: 'doc_bash.json',
      folder: '',
      filename: 'doc_bash.json',
    });
  });

  it('classroomPublish uses publishContentToGitHubPages for both .html and .json assets in school_proxy mode', async () => {
    useSettingsStore.setState({
      isHydrated: true,
      settings: {
        ...useSettingsStore.getState().settings,
        publish: {
          mode: 'school_proxy',
          githubOwner: 'filiphanel-art',
          githubRepo: 'spse-materialy',
          githubBranch: 'main',
        },
      },
    });

    vi.spyOn(firebaseApp, 'getFirebaseAuth').mockReturnValue({
      currentUser: {
        getIdToken: async () => 'school-proxy-id-token-abc',
      },
    } as unknown as Auth);

    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        return { ok: true, status: 200 };
      }
      if (String(url).includes('/api/publishToGitHubPages') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as {
          filename?: string;
          targetClass?: string;
        };
        const path = body.targetClass ? `${body.targetClass}/${body.filename}` : body.filename;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            publicUrl: `https://filiphanel-art.github.io/spse-materialy/${path}`,
          }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${String(url)}`);
    });

    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { open: vi.fn(() => ({})) });

    const result = await publishHtmlToClassroom(
      'lekce.html',
      '<h1>Lekce</h1>',
      'Lekce',
      '3OP',
      '{"slides":[]}'
    );

    expect(result.publicUrl).toBe('https://filiphanel-art.github.io/spse-materialy/3OP/lekce.html');
    expect(result.opened).toBe(true);
    const postCalls = fetchMock.mock.calls.filter(
      ([u, init]) =>
        String(u).includes('/api/publishToGitHubPages') &&
        (init as RequestInit | undefined)?.method === 'POST'
    );
    expect(postCalls).toHaveLength(2);
    expect((postCalls[0][1] as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer school-proxy-id-token-abc',
    });
    expect(String(postCalls[0][1]?.body)).toContain('"filename":"lekce.html"');
    expect(String(postCalls[1][1]?.body)).toContain('"filename":"lekce.json"');
    expect(
      fetchMock.mock.calls.some(([u]) => String(u).includes('api.github.com'))
    ).toBe(false);
  });

  it('classroomPublish uses personal_pat mode for both .html and .json assets when configured', async () => {
    useSettingsStore.setState({
      isHydrated: true,
      settings: {
        ...useSettingsStore.getState().settings,
        publish: {
          mode: 'personal_pat',
          githubOwner: 'filiphanel-art',
          githubRepo: 'spse-materialy',
          githubBranch: 'main',
          personalPat: 'ghp_test_classroom_pat',
        },
      },
    });

    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        return { ok: true, status: 200 };
      }
      if (init?.method === 'PUT') {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      if (String(url).includes('api.github.com')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { open: vi.fn(() => ({})) });

    const result = await publishHtmlToClassroom(
      'lekce.html',
      '<h1>Lekce</h1>',
      'Lekce',
      '3OP',
      '{"slides":[]}'
    );

    expect(result.publicUrl).toBe('https://filiphanel-art.github.io/spse-materialy/3OP/lekce.html');
    expect(result.opened).toBe(true);
    const putUrls = fetchMock.mock.calls
      .filter(([, init]) => (init as RequestInit | undefined)?.method === 'PUT')
      .map(([u]) => String(u));
    expect(putUrls).toHaveLength(2);
    expect(putUrls[0]).toContain('3OP/lekce.html');
    expect(putUrls[1]).toContain('3OP/lekce.json');
  });
});
