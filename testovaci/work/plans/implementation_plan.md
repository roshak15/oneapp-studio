# Plán údržby a refaktoringu repozitáře (Maintenance Plan)

## 1. Summary
Tento plán konsoliduje architekturu aplikace, odstraňuje rizikový "split-brain" stav (paralelní kopie `js/` vs `public/js/`), likviduje dočasné skripty, řeší všechny bezpečnostní nálezy z bezpečnostního auditu (verdikt BLOCK) a doplňuje unit testy pro exportní moduly.

### Cílový stav:
1. **Single Source of Truth (SSOT):** Složka `public/` je jediným umístěním klientského kódu (`public/index.html`, `public/qr.html`, `public/css/`, `public/js/`). Kořenové duplicity jsou odstraněny.
2. **Čistý kořenový adresář:** Smazání dočasných a patchovacích skriptů (`fix-bugs.cjs`, `fix-history.cjs`, `replace-chat.cjs`, `scratch-chatbot.js`).
3. **Synchronizovaný CI/Deploy:** `deploy.sh` a `package.json` testy odkazují výhradně na kód v `public/`.
4. **Bezpečnostní záplaty (odstranění BLOCK):**
   - **XSS sanitizace:** Důsledné obalení `escapeHtml` v `ResultView.js`, `AdminView.js`, `TestPrintExport.js`, `DocxLabExport.js` a `StudyNotesExport.js`.
   - **Gemini API & Klíče:** Odstranění zneužívání `firebaseConfig.apiKey` pro Gemini API, předávání klíčů v hlavičce `x-goog-api-key` namísto URL parametru `?key=...`, odstranění logování částí klíčů, defenzivní kontrola `typeof localStorage !== "undefined"`.
   - **Firestore Rules:** Přidání pravidel pro `/admins/{adminId}/chats/{sessionId}` a `/testAnswers/{testId}`.
   - **Backend závislosti:** Aktualizace zranitelných balíčků v `functions/` (`npm audit fix`).
5. **Konzistence známkování:** Sjednocení výpočtu známky v `functions/index.js` s `gradingUtils.js` (odstranění předčasného zaokrouhlování).
6. **Rozšíření testovací sady:** Nové unit testy pokrývající exportní moduly (Google Forms, Classroom, tisk).

---

## 2. Tasks & Action Items

### Fáze 1: Úklid a Single Source of Truth (SSOT)
1. Ověřit shodu mezi `js/` a `public/js/`.
2. Odstranit duplicity z kořene repozitáře: `rm -rf js/ css/ index.html qr.html`.
3. Odstranit dočasné skripty: `rm -f fix-bugs.cjs fix-history.cjs replace-chat.cjs scratch-chatbot.js`.
4. Aktualizovat `deploy.sh` tak, aby validoval soubory v `public/`.
5. Přesměrovat importy v `tests/*.test.js` na `../public/js/...`.

### Fáze 2: Bezpečnostní opravy (Security Review BLOCK fix)
1. **[SEC-01 & SEC-06] XSS v UI:**
   - `public/js/views/ResultView.js`: escapovat `test.title`, `cheatReason`, `q.q`, `opts`, `q.exp`.
   - `public/js/views/AdminView.js`: escapovat `test.title`, `test.subject`, `q.q` a atribut `title`.
2. **[SEC-02] XSS v exportech:**
   - `public/js/utils/TestPrintExport.js`: escapovat dynamická pole před `printWin.document.write`.
   - `public/js/utils/DocxLabExport.js`: escapovat dynamické parametry úloh.
   - `public/js/utils/StudyNotesExport.js`: escapovat dynamické texty a RAG poznatky.
3. **[SEC-03] Gemini API:**
   - `public/js/config/GeminiService.js`:
     - Odstranit fallback na `firebaseConfig.apiKey`.
     - Používat hlavičku `x-goog-api-key` namísto query parametru `?key=`.
     - Odstranit `console.log` obsahující `key.slice(-6)`.
     - Přidat `if (typeof localStorage === "undefined")`.
4. **[SEC-04] Závislosti backendu:**
   - V `functions/` spustit `npm audit fix` pro odstranění HIGH CVE v `body-parser` a `node-forge`.
5. **[SEC-05] Firestore Rules:**
   - V `firestore.rules` definovat pravidla pro `/admins/{adminId}/chats/{sessionId}` a `/testAnswers/{testId}`.

### Fáze 3: Sjednocení logiky a testy
1. V `functions/index.js` upravit výpočet známky podle `gradingUtils.js`.
2. Doplnit nové testy `TEST-EXP-03`, `TEST-EXP-04`, `TEST-EXP-05`, `TEST-STR-05` do `tests/exports.test.js` a `tests/stringUtils.test.js`.
3. Spustit `npm test` a ověřit 100% zelený výsledek.

---

## 3. Test Specs
- **TEST-EXP-03:** Validní generování Google Apps Scriptu (`buildGoogleAppsScript`) včetně escapování řetězců.
- **TEST-EXP-04:** Adaptace otázek pro tisk (`adaptQuestionForOpenResponse`) s ošetřením null a klišé.
- **TEST-EXP-05:** Formátování výpisků pro Classroom (`buildStudyNotesText`) pro testy i laboratorní cvičení.
- **TEST-STR-05:** Ověření, že `escapeHtml` neutralizuje XSS vektory (`<script>`, `onerror=`, `javascript:`).
- **TEST-CFG-01:** Bezpečné volání `getActiveApiKey` v Node.js prostředí bez `localStorage`.

---

## 4. Open Questions k rozhodnutí
1. **Gemini Chat na klientu vs Cloud Functions:** Přejít u chatu z klientského volání plně na Cloud Function `chatWithAssistant` (doporučeno pro bezpečnost)?
2. **Česká diakritika v PDF exportu:** V `PdfExport.js` nahradit stávající jsPDF s Helvetica písmem za systémový tisk prohlížeče (jako v DocxLabExport/TestPrintExport), nebo importovat UTF-8 font?
