import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const memoryStore = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, val: string) => { memoryStore.set(key, val); },
  removeItem: (key: string) => { memoryStore.delete(key); },
  clear: () => { memoryStore.clear(); },
  get length() { return memoryStore.size; },
  key: (i: number) => Array.from(memoryStore.keys())[i] ?? null,
};

vi.stubGlobal('localStorage', localStorageMock);

import {
  getStoredGitHubToken,
  saveGitHubPat,
  clearGitHubPat,
  getGitHubTokenSource,
  clearAllGitHubTokens,
} from '../features/publish/githubPublisher';

describe('githubPublisher - token management', () => {
  beforeEach(() => {
    memoryStore.clear();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    memoryStore.clear();
    vi.unstubAllEnvs();
  });

  it('vrací prázdný řetězec a source "none", pokud není žádný token nastaven', () => {
    expect(getStoredGitHubToken()).toBe('');
    expect(getGitHubTokenSource()).toBe('none');
  });

  it('uloží a načte uživatelský PAT s prioritou před OAuth tokenem', () => {
    localStorageMock.setItem('GITHUB_OAUTH_TOKEN', 'oauth_token_123');
    expect(getStoredGitHubToken()).toBe('oauth_token_123');
    expect(getGitHubTokenSource()).toBe('oauth');

    saveGitHubPat('ghp_my_personal_pat_456');
    expect(getStoredGitHubToken()).toBe('ghp_my_personal_pat_456');
    expect(getGitHubTokenSource()).toBe('pat');
  });

  it('vymazání PATu vrátí fallback na OAuth token', () => {
    localStorageMock.setItem('GITHUB_OAUTH_TOKEN', 'oauth_token_123');
    saveGitHubPat('ghp_test_token');
    expect(getStoredGitHubToken()).toBe('ghp_test_token');

    clearGitHubPat();
    expect(getStoredGitHubToken()).toBe('oauth_token_123');
    expect(getGitHubTokenSource()).toBe('oauth');
  });

  it('clearAllGitHubTokens vymaže jak PAT tak OAuth token', () => {
    localStorageMock.setItem('GITHUB_OAUTH_TOKEN', 'oauth_token_123');
    saveGitHubPat('ghp_test_token');
    clearAllGitHubTokens();

    expect(getStoredGitHubToken()).toBe('');
    expect(getGitHubTokenSource()).toBe('none');
  });
});
