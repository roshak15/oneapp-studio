# Changelog

## [Unreleased]
### Zabezpečení (Security Audits & Hardening)
- **SEC-01 & SEC-06 (XSS v UI):** Důsledné escapování dynamických hodnot (`test.title`, `cheatReason`, `q.q`, `opts`, `q.exp`, `test.subject`) pomocí `escapeHtml` v `public/js/views/ResultView.js` a `public/js/views/AdminView.js`.
- **SEC-02 (XSS v exportech a tiskových šablonách):** Ošetření dynamických dat před generováním HTML a `document.write` v `TestPrintExport.js`, `DocxLabExport.js`, `StudyNotesExport.js` a `ClassroomExport.js`.
- **SEC-03 (Gemini API & Klíče):** Odstraněn rizikový fallback na `firebaseConfig.apiKey` v `public/js/config/GeminiService.js`. API klíč je nyní předáván výhradně v HTTP hlavičce `x-goog-api-key` (nikoli v URL query parametru `?key=`). Odstraněno logování suffixů API klíčů do konzole a přidána defenzivní kontrola existence `localStorage`.
- **SEC-04 (Backend závislosti):** Proveden `npm audit fix` v `functions/` řešící HIGH CVE zranitelnosti v `body-parser` a `node-forge`.
- **SEC-05 (Firestore Rules):** Doplněna autorizační pravidla pro kolekce `/admins/{adminId}/chats/{sessionId}` a `/testAnswers/{testId}` (přístupné výhradně pro ověřené administrátory).

### Změněno (Refaktoring & Konzistence)
- **Single Source of Truth (SSOT):** Složka `public/` je jediným a autoritativním umístěním klientského kódu (`public/index.html`, `public/qr.html`, `public/css/`, `public/js/`).
- **Čistý kořenový adresář:** Smazány duplicitní kořenové složky a soubory (`js/`, `css/`, `index.html`, `qr.html`) a dočasné skripty (`fix-bugs.cjs`, `fix-history.cjs`, `replace-chat.cjs`, `scratch-chatbot.js`).
- **Synchronizace CI & Testů:** `deploy.sh` validuje soubory v `public/` a importy v `tests/*.test.js` směřují do `../public/js/...`.
- **Konzistence známkování:** Sjednocen výpočet známky v `functions/index.js` s `gradingUtils.js` – odstraněno předčasné zaokrouhlení procent před porovnáním se stupnicí.

### Přidáno (Unit Testy)
- **TEST-EXP-03:** Validní generování Google Apps Scriptu (`buildGoogleAppsScript`) včetně escapování řetězců.
- **TEST-EXP-04:** Adaptace otázek pro tisk (`adaptQuestionForOpenResponse`) s ošetřením null hodnot a klišé.
- **TEST-EXP-05:** Formátování výpisků pro Classroom (`buildStudyNotesText`) pro testy i laboratorní úlohy.
- **TEST-STR-05:** Ověření neutralizace XSS vektorů (`<script>`, `onerror=`, `javascript:`) v `escapeHtml`.
- **TEST-CFG-01:** Bezpečné volání `getActiveApiKey` v Node.js prostředí bez `localStorage`.
- **Chatbot Asistent v administraci:** Nová záložka v `AdminView.js`, přes kterou může učitel komunikovat s AI (Gemini).
- **Backend podpora:** Cloud funkce `chatWithAssistant` v `functions/index.js`, která implementuje Function Calling pro CRUD operace s testy a otázkami. Model spravuje testy, přidává otázky a uchovává historii.
- **Odstranění historie:** Nová funkce `deleteChatSession` pro smazání chatu.
- **Testy pro Chatbot:** Soubor `tests/chatbot.test.js` obsahující test cases pro inicializaci, vytvoření testu, přidání otázky a smazání.
- **Dependencies:** Zavedena backend závislost `@google/genai` (verze `^0.1.1`).

## [1.2.0] – Dark Mode
### Přidáno
- Plnohodnotný Dark Mode v css/styles.css a přepínací logika v js/utils/themeUtils.js
- Tlačítko pro přepínání motivu v headeru v index.html
- Synchronizace motivu přes všechny panely v prohlížeči pomocí storage eventu

## [1.1.0] – Deduplikace a testy
### Přidáno
- `package.json` s testovacím skriptem `node --test` (Node built-in runner, žádné nové závislosti).
- Sdílené utility: `js/utils/stringUtils.js`, `gradingUtils.js`, `domUtils.js` (`downloadFile`, `createModal`), `formatUtils.js`.
- Testy `TEST-STR-01..04`, `TEST-GRD-01..03`, `TEST-DOM-01..02`, `TEST-EXP-01..02`, `TEST-MDL-01` (12 testů) v `tests/`.
- Schválený plán v `work/plans/implementation_plan.md`.

### Změněno (refaktoring, veřejné exporty zachovány)
- Moodle/GoogleForms/Docx/Bash/Classroom/StudyNotes: stahování přes `downloadFile` (odstraněno 7× duplicitní Blob/anchor).
- Classroom/GoogleForms/StudyNotes/TestPrint: modální okna přes `createModal` (nově i zavření klávesou Escape a úklid listeneru).
- `TestModel.calculateGrade` re-exportuje `gradingUtils.calculateGrade`; `AttemptModel` re-exportuje `formatDuration/shortUid/generateNickname` z `formatUtils.js`.
- Názvy stahovaných souborů: `sanitizeFilename` (odstraní diakritiku, ořízne podtržítka) místo ad-hoc regexu.

### Opraveno
- `calculateGrade`: `score*100/maxScore` odstraňuje chybu zaokrouhlení na hranici (58/100 → 57.999… dávalo známku 4 místo 3).
- `sanitizeFilename`: path traversal (`../../etc/passwd` → `etc_passwd`).
- XSS/escapování: AdminView náhled skriptů (`escapeHtml` místo `replace(/</g)`), náhled GAS v GoogleForms modalu, titulek v TestPrint modalu.

### Známé / mimo rozsah
- `functions/index.js` stále počítá známku vlastním kódem (`percent` zaokrouhlené, takže hraniční chyba se tam neprojeví); nesjednoceno (CommonJS vs. ESM).
- Natvrdo zapsané Gemini API klíče v `GeminiService.js` a `functions/index.js` – bezpečnostní incident, je třeba je zrušit a přesunout do Secret Manageru.
- AdminView obsahuje další modální boilerplate, který nebyl refaktorován (rozsah plánu: pouze escapování).

### Security (Audit Prep)
- **API Keys Security:** Removed hardcoded `HARDCODED_GEMINI_KEY` from `functions/index.js` and enforced environment variables (`process.env.GEMINI_API_KEY`). Removed hardcoded `WORKING_KEY` and fallback `CANDIDATE_KEYS` from `js/config/GeminiService.js`, relying strictly on `localStorage` custom keys.
- **XSS & Sanitization:** Added `escapeHtml` to dynamic variables injected into `innerHTML` (e.g. `err.message`, `t.title`, `doc.fileName`) within `AdminView.js`, `WelcomeView.js`, and `ResultView.js`. Added `sanitizeFilename` to the downloaded filename in `downloadBashScript`.

### Optimization & Cleanup (Phase 5)
- **Dead Code Elimination:** Odstraněny nevyužité importy (`shortUid` z `WelcomeView.js`, `formatRAGJsonToText` z `AdminView.js`).
- **DOM Efektivita:** Proveden audit `js/utils/domUtils.js`. Bylo ověřeno, že funkce `createModal` spolehlivě odstraňuje event listenery pro klávesu Esc při zavření modálu a nedochází k paměťovým únikům. Stahování souborů přes `downloadFile` korektně dealokuje URL objekty. Všechny unit testy zachovány a úspěšně prochází.

### UI Redesign & Security (AI Generator)
- **Odebrání API klíčů z frontendu:** Kompletně zrušeno zadávání vlastního Gemini API klíče uživatelem. Z `AdminView.js` (`public/` i zdrojové složky) byl odebrán HTML input `#ai-custom-key`, ukládání do `localStorage` a předávání do služeb (RAG, téma, dokument).
- **Aktualizace chybových hlášení:** Při chybě generování (např. chyba 403 z důvodu zablokovaného API klíče na projektu) se již uživatelům neukazuje návod na vytvoření vlastního klíče v AI Studiu. Místo toho je uživatel vyzván ke kontaktování administrátora.
- **Redesign UI formuláře:** Vylepšen layout formuláře pro generování AI testů. Téma a popis jsou nyní na celou šířku s popisky (labels) nad sebou. Ostatní možnosti (Počet otázek, Obtížnost, Přidat do testu, Jazyk) dostaly sjednocený padding a design.
