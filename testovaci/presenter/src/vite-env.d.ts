/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** GitHub token pro publikaci na Pages – viz bezpečnostní poznámka v utils/githubPublisher.ts */
  readonly VITE_GITHUB_PAT?: string;
  readonly VITE_GITHUB_PAGES_OWNER?: string;
  readonly VITE_GITHUB_PAGES_REPO?: string;
  readonly VITE_GITHUB_PAGES_BRANCH?: string;
}
