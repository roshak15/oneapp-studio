# Project: OneAPP-krz (Completion: CmdLab Integration & Build Optimization)

## Architecture
- **Unified App Root**: `/Users/filip/Desktop/OneAPP-krz/testovaci/presenter/` (React 19 + TypeScript 5.7 + Vite 6 + Tailwind CSS v4).
- **Primary Modes (`AppPrimaryMode`)**:
  - `studio`: Material authoring & live preview (`presentation | document | test`)
  - `ingest`: Universal Ingest Hub (Perplexity / Antigravity Markdown & JSON fallback)
  - `quiz`: Student Quiz Runner with strict/non-strict anti-cheat & Czech 1–5 grading
  - `ai`: AI Studio (BYOK providers: Gemini, OpenAI, Claude, Ollama)
  - `export`: Export & Distribution screen (Reveal HTML, PPTX, Print/A4 PDF, Moodle GIFT, GAS, Markdown, Classroom)
  - `cmdlab`: Optional practical CLI/pipeline simulator integrated from `architekt/` (lazy-loaded `CmdLabWorkspace` inside scoped `.cmdlab-root`, backed by isolated Zustand `useGameStore` and `public/content/*.json`).
- **Source Preservation Constraint**: `/Users/filip/Desktop/OneAPP-krz/architekt/` MUST remain 100% unmodified.
- **Code Splitting**: Route/mode-level `React.lazy()` + `<Suspense>` boundaries in `App.tsx` and `MaterialPanels.tsx`, dynamic `import()` for heavy exporters/renderers (`pptxgenjs`, `html2pdf.js` aliased to `html2pdf.js/src/index.js` on build, `mermaid`, `highlight.js`), and `build.rollupOptions.output.manualChunks` in `vite.config.ts`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F1 | CmdLab Dependencies | Install `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `qrcode`, `zod`, `zustand`, `@types/qrcode` in `testovaci/presenter/package.json` | M1 | survey_1 |
| F2 | CmdLab Code & Packs Migration | Copy/adapt `architekt/src/{engine,store,types,components}` to `testovaci/presenter/src/cmdlab/` and 9 JSON packs to `testovaci/presenter/public/content/` leaving `architekt/` untouched | M1 | survey_1 |
| F3 | CmdLab Shell & CSS Isolation | Add `'cmdlab'` to `AppPrimaryMode` (`Header.tsx`, `App.tsx`), lazy-load `CmdLabWorkspace`, support `?pack=<id>` URL param & subject pack quick-links, scope `.cmdlab-root` dark styling, fix Tailwind v4 `h1..h4` cascade, convert CmdLab `Header` to non-sticky `CmdLabToolbar`, add `print:hidden` to `BottomActionBar` | M1 | survey_1, survey_2 |
| F4 | CmdLab TS/ESLint & Tests | Fix 6 explicit `any`s, `useEffect` deps, `alert()` -> inline error state, `BASE_URL` fetch path, and port all 10 CmdLab engine/pack test files + integration tests | M1 | survey_1 |
| F5 | App & Panel Lazy Boundaries | Convert static imports in `App.tsx` (`UniversalIngestHub`, `StudentQuizRunner`, `AiStudio`, `CurriculumSelectorModal`, `GeminiAssistant`) and `MaterialPanels.tsx` (`DocumentEditor`, `DocumentViewer`, `TestEditor`, `TestViewer`, `ExportScreen`, `deckToStudyDocument`) + `pptxMasterInjector.ts` to lazy/dynamic imports while keeping `export/registry.ts` lazy guarantees | M1 | survey_2, survey_3 |
| F6 | Vite Chunk Optimization | Configure `vite.config.ts` (`html2pdf.js/src/index.js` build alias + `manualChunks` for React, Firebase, Lucide, jsPDF, html2canvas, D3/Dagre, es-toolkit, Mermaid utils, dnd-kit) to resolve chunk-size build warnings | M1 | survey_3 |
| F7 | Full Regression & E2E Verification | Verify `npm run lint` (0 warnings), `npm test` (existing 591 + CmdLab tests), `npm run build` (no unintended >500 kB chunks), and verify ingest, quiz runner + anti-cheat, PPTX/Moodle/GAS/PDF/Reveal exports, and CmdLab | M1 | survey_2, survey_3 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|--------------|--------|
| 1 | M1: CmdLab Integration, Chunk Splitting & Full Verification | Implement F1–F7 in `testovaci/presenter/` with full Explorer/Worker/Reviewer/Challenger/Auditor gate | Survey complete | DONE (Iteration 4 Gate PASS: 681/681 tests, lint 0 warn, tsc 0 err, build 0 warn, `architekt/` untouched) |

## Interface Contracts
### `App.tsx` ↔ `CmdLabWorkspace` (`src/cmdlab/CmdLabWorkspace.tsx`)
- Lazy-loaded via `React.lazy(() => import('./cmdlab/CmdLabWorkspace').then(m => ({ default: m.CmdLabWorkspace })))`.
- Props: `{ initialPackId?: string | null; selectedClass?: CurriculumClassId; onClose?: () => void }`.
- Isolated state: uses CmdLab's Zustand `useGameStore` without mutating `MaterialState` (`deck`, `document`).
- Scoped container: wraps all UI in `<div className="cmdlab-root ...">` with non-sticky `CmdLabToolbar` and `print:hidden` `BottomActionBar`.

### `App.tsx` / `MaterialPanels.tsx` ↔ Lazy Views & `vite.config.ts`
- `export/registry.ts` MUST NOT statically import `./pptxExport` or `./classroomPublish` (`phaseBExportRegistry.test.ts`).
- `vite.config.ts` uses `defineConfig(({ command }) => ...)` so `html2pdf.js` resolves to `html2pdf.js/src/index.js` on build without breaking Vitest node tests.

## Code Layout
- `/Users/filip/Desktop/OneAPP-krz/architekt/` — **READ-ONLY REFERENCE** (0 modifications allowed)
- `/Users/filip/Desktop/OneAPP-krz/testovaci/presenter/src/cmdlab/` — Integrated CmdLab engine, store, types, components, and `__tests__/`
- `/Users/filip/Desktop/OneAPP-krz/testovaci/presenter/public/content/` — 9 CmdLab JSON content packs
- `/Users/filip/Desktop/OneAPP-krz/testovaci/presenter/src/App.tsx` & `src/components/Header.tsx` & `src/components/MaterialPanels.tsx` — Lazy boundaries & `'cmdlab'` mode
- `/Users/filip/Desktop/OneAPP-krz/testovaci/presenter/vite.config.ts` — Build alias & `manualChunks` configuration
