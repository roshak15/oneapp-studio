# OneAPP-krz: Presentation Studio & Teaching Material Generator
> Technická a vývojářská dokumentace aplikace `testovaci/presenter`.

---

## 🏗 Architektura a technologický stack

Aplikace je postavena na moderním webovém stacku bez těžkých runtime závislostí:
- **UI Framework:** React 19.0 + TypeScript 5.7
- **Bundler & Dev Server:** Vite 6.1
- **Styling:** Tailwind CSS v4 se specifickými tokeny školního vizuálního stylu SPŠE Františka Křižíka (hlavní barva `#1674bb`, logo OP2, tmavý i světlý režim)
- **Testovací framework:** Vitest 4.1 s in-memory test runnerem
- **Exportní enginy:**
  - `pptxgenjs` (nativní PowerPoint PPTX generátor)
  - `html2pdf.js` (A4 tiskové výstupy do PDF)
  - Vlastní šablonovací enginy pro Moodle GIFT a Google Apps Script (GAS)

---

## 📁 Adresářová struktura

```
testovaci/presenter/
├── public/
│   ├── samples/                     # Realistické vzorkové Markdown soubory pro ověření vstupu
│   │   ├── 2op_mikrotik_vlan_perplexity.md   # Perplexity Pro vzor (2.Op Sítě: MikroTik & VLAN)
│   │   └── 4ky_zerotrust_owasp_antigravity.md # Antigravity vzor (4.Ky: Zero Trust & OWASP Top 10)
│   └── templates/                   # Šablony snímků a grafických layoutů
├── src/
│   ├── components/                  # React komponenty aplikace
│   │   ├── UniversalIngestHub.tsx   # R3 Ingest rozhraní s živou analýzou vstupu
│   │   ├── StudentQuizRunner.tsx    # Integrovaný testovač pro studenty s Anti-Cheat ochranou
│   │   ├── AiStudio.tsx             # R2 AI generátor (Gemini, OpenAI, Claude, Ollama)
│   │   ├── SlideEditor.tsx          # Vizuální editor snímků prezentace
│   │   ├── PresentationViewer.tsx   # Přehrávač prezentace na celou obrazovku
│   │   ├── DocumentEditor.tsx       # Editor studijních výpisků a kapitol
│   │   ├── DocumentViewer.tsx       # Čtečka studijního textu s callouty a diagramy
│   │   ├── ExportModal.tsx          # Dialog pro export do PPTX, Reveal.js, PDF, Moodle, GAS
│   │   ├── Header.tsx               # Hlavní navigace a přepínání modulů
│   │   └── notifications/           # Notifikační toast systém
│   ├── data/
│   │   └── thematicPlans.ts         # Oficiální učební plány SPŠE (2.Op, 3.Op, 4.Op, 4.Ky)
│   ├── export/                      # Konsolidované exportní moduly
│   │   ├── moodleExport.ts          # Moodle GIFT formát pro všech 5 typů otázek
│   │   ├── gasExport.ts             # Google Apps Script generátor auto-opravovacího testu
│   │   ├── pptxExport.ts            # PowerPoint generátor se školním designem
│   │   ├── revealHtml.ts            # Reveal.js HTML export
│   │   └── registry.ts              # Centrální registr exportních funkcí
│   ├── state/                       # Stavový management
│   │   ├── materialContext.tsx      # React Context poskytovatel stavu
│   │   ├── materialReducer.ts       # Čistý reducer pro správu prezentace a dokumentu
│   │   └── prepareMaterialImport.ts # Normalizační pipeline před provedením dispatch
│   ├── types/                       # TypeScript rozhraní a typové definice
│   │   ├── presentation.ts          # Typy pro prezentaci (Slide, TableBlock, TerminalBlock atd.)
│   │   └── document.ts              # Typy pro dokument a test (QuizQuestion, StudyDocument atd.)
│   ├── utils/                       # Pomocné knihovny a algoritmy
│   │   ├── markdownImport.ts        # GFM Markdown tokenizer a parser (R3)
│   │   ├── jsonExtract.ts           # Detekce a oprava poškozených JSON formátů
│   │   ├── jsonSchema.ts            # Validace schématu spse-studio/v1 a normalizace otázek
│   │   ├── aiProviders.ts           # Implementace klientů pro Gemini, OpenAI, Claude a Ollama
│   │   ├── sanitizer.ts             # Bezpečnostní sanitizace HTML a vstupů (XSS ochrana)
│   │   └── moodleGenerator.ts       # Re-exporty pro zpětnou kompatibilitu
│   └── __tests__/                   # 31 testovacích souborů (590+ testů)
│       ├── e2eCurriculumSamples.test.ts # E2E test načítání Perplexity a Antigravity vzorů
│       ├── universalIngestHub.test.ts   # Testy Markdown parseru a čištění Perplexity citací
│       ├── quizRunnerAndCurriculum.test.ts # Testy Anti-Cheatu, hodnocení a kurikula
│       └── ...
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 🧩 Klíčové architektonické koncepty

### 1. Unified Material Model (`MaterialState`)
Celý materiál je reprezentován jednotným stavovým objektem obsahujícím dvě úzce propojené entity:
- **`deck: LectureDeck`** — pole snímků (`Slide`) určené pro prezentaci učitele.
- **`document: StudyDocument`** — strukturovaný výkladový text s kapitolami (`sections`), bankou testových úloh (`quiz_bank`), opakovacími kartami (`review_questions`) a zdroji (`sources`).

Oba pohledy jsou vždy synchronizované; úprava v jedné části se okamžitě promítá do celého balíčku.

### 2. Zero-JSON Ingest Pipeline (`markdownImport.ts`)
Parser pracuje v následujících krocích:
1. **Tokenizace:** Převod surového textu na proud tokenů (`heading`, `paragraph`, `bullets`, `code`, `table`, `quote`, `image`).
2. **Čištění Perplexity citací (`cleanPerplexityCitations`):** Odstraňuje numerické indexy (`[1]`, `[2]`, `[1–3]`, `[4, 5]`) a zarovnává interpunkci bez narušení regulérních Markdown odkazů `[text](url)`.
3. **Detekce komponent:**
   - Kódové bloky `mermaid` se stávají interaktivními schématy (`network_topology`).
   - Kódové bloky `bash / terminal` se stávají terminálovými ukázkami (`terminal_output`).
   - GitHub callouty `> [!TIP] / > [!WARNING] / > [!EXAM]` se stávají stylizovanými kartami.
4. **Rozpoznání 5 typů otázek:**
   - Checklisty s jedním `[x]` $\rightarrow$ `multiple_choice`
   - Checklisty s více `[x]` $\rightarrow$ `multiple_select`
   - Dvojice možností `[x] Pravda / [ ] Nepravda` $\rightarrow$ `true_false`
   - Řádky s klíčem `Správně: ...` $\rightarrow$ `short_answer`
   - Otázky bez voleb a klíče $\rightarrow$ `open_ended`
5. **Jediný atomický dispatch (`prepareMaterialImport`):** Výsledný JSON je normalizován a vložen do stavu v jediném kroku bez mezistavů.

### 3. Modulární AI API (`aiProviders.ts`)
Aplikace využívá jednotné rozhraní `AiProvider`:
```typescript
export interface AiProvider {
  name: string;
  generateCompletion(prompt: string, apiKey: string, model?: string): Promise<string>;
}
```
Podporuje modely Google Gemini (přes REST API s automatickým přepínáním modelů při chybě 404/429), OpenAI, Anthropic Claude i lokální Ollama endpoint (`http://localhost:11434`). Klíče jsou bezpečně uchovávány v `localStorage`.

### 4. Reaktivní Student Test Runner (`StudentQuizRunner.tsx`)
- Plně nahrazuje starý vanilla JS testovač z `testovaci/public`.
- Řeší anti-cheat mechanismy pomocí event listenerů na události okna `blur` a `document.visibilitychange`.
- Zabraňuje podvodům, eviduje pokusy o přepnutí záložky a automaticky vyhodnocuje výsledky podle oficiální české sekundární stupnice.

---

## 🧪 Spuštění testů a validace

```bash
# Spuštění celé testovací sady (31 souborů, 590+ testů)
npm test

# Spuštění s interaktivním sledováním změn
npm run test:watch

# Spuštění konkrétního testovacího souboru
npx vitest run src/__tests__/e2eCurriculumSamples.test.ts
```

### Pokrytí testů
- **Unit testy:** validátory, jsonGuards, sanitizér, PPTX a Reveal exportéry
- **Integrační testy:** AI poskytovatelé s mockovanými HTTP odpověďmi a fallbacky
- **Adversariální testy:** poškozené JSON vstupy, neúplné markdowny, XSS útoky v kódu
- **E2E testy kurikula (`e2eCurriculumSamples.test.ts`):** ověření zpracování skutečných Markdown souborů z Perplexity (2.Op) a Antigravity (4.Ky) z disku až po export do Moodle a Google Forms.

---

## 🚀 Produkční sestavení (Build)

```bash
# Kontrola TypeScriptu a Vite produkční bundling
npm run build
```
Výsledné soubory jsou uloženy v `testovaci/presenter/dist/`. Aplikaci lze nasadit na libovolný statický hosting (Firebase Hosting, GitHub Pages, Netlify, Vercel, Nginx/Apache).
