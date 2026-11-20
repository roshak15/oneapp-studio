# Systémová architektura – Křižík Test (quiz-krizik)

Tento dokument popisuje celkovou technickou architekturu, datový model, bezpečnostní vrstvu a toky dat webové aplikace pro testování a správu kvízů VOŠ a SPŠE Františka Křižíka.

---

## 1. Technologický stack

- **Frontend:** Čistý moderní vanilla JavaScript (ES6+ moduly), HTML5, CSS3 s podporou CSS proměnných (Light/Dark mode).
- **Backend / Cloud Services:** Google Firebase (BaaS)
  - **Firebase Authentication:** Přihlašování uživatelů (Google Workspace OAuth @skolakrizik.cz, email/heslo).
  - **Cloud Firestore:** NoSQL dokumentová databáze s bezpečnostními pravidly `firestore.rules`.
  - **Cloud Functions for Firebase (Node.js 18+):** Backendové cloudové funkce pro bezpečné vyhodnocování testů a AI proxy.
  - **Firebase Hosting:** Distribuce statického frontendu z adresáře `public/`.
- **AI Integrace:** Google Gemini API (`gemini-2.5-flash`, `gemini-1.5-pro` / `gemini-2.0-flash`) pro asistenta a generování otázek.

---

## 2. Adresářová struktura

```
├── public/                 # Kořenový adresář hostovaný na Firebase Hosting
│   ├── index.html          # SPA vstupní bod (Single Page Application)
│   ├── qr.html             # Prezentér QR kódů pro studenty v učebně
│   ├── css/
│   │   └── styles.css      # Globální design systém a styly komponent
│   └── js/
│       ├── app.js          # Inicializace aplikace a směrovač (router)
│       ├── config/         # Konfigurace Firebase SDK a Gemini API
│       ├── controllers/    # Kontrolery stavu (Auth, Quiz, Admin)
│       ├── models/         # Modely dat (UserModel, TestModel, AttemptModel)
│       ├── utils/          # Exporty (Docx, PDF, Gift, Moodle), DOM, anti-cheat
│       └── views/          # Pohledy (WelcomeView, QuizView, ResultView, AdminView)
├── functions/              # Firebase Cloud Functions backend
│   └── index.js            # Serverless endpointy (submitAttempt, generateAIQuestions, chatWithAssistant)
├── tests/                  # Testovací sada běžící přes Node.js test runner (`node --test`)
├── docs/                   # Projektová dokumentace a architektonické podklady
└── firestore.rules         # Deklarativní bezpečnostní pravidla pro Cloud Firestore
```

---

## 3. Komponentová architektura (MVC Pattern)

Aplikace využívá modulární návrhový vzor **Model-View-Controller (MVC)** na klientské straně:

```mermaid
graph TD
    User([Uživatel / Student / Učitel]) <--> Views[Views - UI komponenty]
    Views <--> Controllers[Controllers - QuizController / AdminController / AuthController]
    Controllers <--> Models[Models - TestModel / AttemptModel / UserModel]
    Models <--> Firestore[(Cloud Firestore)]
    Controllers <--> CloudFunctions[Cloud Functions / submitAttempt]
    CloudFunctions <--> GeminiAPI[Gemini API]
```

1. **Models:**
   - Zapouzdřují čtení a zápis do Firestore kolekcí (`tests`, `testAnswers`, `attempts`, `users`).
   - Poskytují jednotné metody pro sanitizaci, validaci a přípravu otázek (`prepareQuestions`).
2. **Views:**
   - Renderují dynamické HTML rozhraní do hlavního kontejneru `#app`.
   - Zajišťují navázání posluchačů událostí (event listeners) a úklid (cleanup/destroy).
   - Ošetřují XSS pomocí sanitizace `escapeHtml`.
3. **Controllers:**
   - Řídí životní cyklus obrazovek (zahájení testu, časovač, navigace mezi otázkami, odeslání výsledků).
   - Správa stavu relace a synchronizace s backendem.

---

## 4. Datový model (Cloud Firestore)

### 4.1. Kolekce `/tests/{testId}`
Veřejně čitelná kolekce pro studenty (obsahuje pouze zadání, bez správných odpovědí):
- `id`: string – unikátní identifikátor
- `title`: string – název testu
- `subject`: string – předmět / téma
- `timeLimit`: number – časový limit v minutách (0 = neomezený)
- `shuffleQuestions`: boolean – náhodné pořadí otázek
- `shuffleOptions`: boolean – náhodné pořadí možností
- `questions`: array objektů:
  - `q`: string – text otázky
  - `opts`: array stringů – možnosti [A, B, C, D]
  - `img`: string (volitelné) – URL obrázku / schématu

### 4.2. Kolekce `/testAnswers/{testId}` (Zabezpečená)
Čitelná a zapisovatelná **pouze učitelem / administrátorem**:
- `answers`: array objektů:
  - `a`: number – index správné možnosti v původním pořadí (0–3)
  - `exp`: string – vysvětlení správného řešení

### 4.3. Kolekce `/attempts/{attemptId}`
Uchovává jednotlivé pokusy studentů:
- `testId`: string
- `uid`: string (ID studenta)
- `startedAt`: timestamp
- `finishedAt`: timestamp
- `duration`: number (doba řešení v sekundách)
- `score`: number (dosažený počet bodů)
- `maxScore`: number (maximální možný počet bodů)
- `percentage`: number (úspěšnost v %)
- `grade`: number (známka 1–5 podle školní stupnice)
- `cheated`: boolean (příznak pokusu o podvádění zachycený AntiCheat systémem)
- `answers`: array odpovědí studenta

---

## 5. Bezpečnostní koncept

1. **Oddělení klíče správných odpovědí:**
   - Studenti v žádném stavu nenačítají správné odpovědi na klienta před nebo během testování.
   - Správné odpovědi jsou vyhodnocovány serverovou funkcí `submitAttempt` v bezpečném prostředí Cloud Functions.
2. **Anti-Cheat ochrana (`AntiCheat.js`):**
   - Sledování opuštění záložky / okna prohlížeče (`visibilitychange`, `blur`).
   - Detekce stisku kláves pro přepínání oken (Alt+Tab, Cmd+Tab) a pokusů o otevření Developer Tools (F12).
   - Automatické započtení penalizace nebo označení pokusu jako neplatného při překročení limitu varování.
3. **Pravidla Firestore (`firestore.rules`):**
   - Granulární autorizace založená na roli uživatele (`request.auth.token.admin == true` nebo kontrola v `/users/{uid}`).
