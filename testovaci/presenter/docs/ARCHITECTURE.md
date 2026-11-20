# Architektura KřižíkPrez Engine

Stav po fázích A a B ve větvi `claude-dev` (září 2026). Dokument popisuje, jak
aplikace funguje, kudy tečou data a kde jsou známé slabiny.

## Co aplikace dělá

Učitel vloží JSON nebo Markdown (typicky výstup z NotebookLM / Gemini), Studio
z něj vytvoří **prezentaci** (LectureDeck), **výpisky** (StudyDocument) a
**banku úloh** (QuizQuestion[]), nechá je upravit a exportuje:
Reveal.js HTML, PPTX (vlastní nebo vložené do školní šablony), tisk A4,
Markdown, Google Apps Script pro Forms a publikaci na GitHub Pages pro
Google Classroom.

## Stack

React 19 · TypeScript 5.7 · Vite 6 · Tailwind 4 · mermaid · highlight.js ·
pptxgenjs · Vitest · ESLint (typescript-eslint, react-hooks).

## Adresářová struktura

```
src/
  App.tsx                 – orchestrace workflow, navigace a viditelnosti modálů
  state/                  – MaterialProvider, čistý reducer, oddělené kontexty a příprava importu
  components/             – UI; editory a viewery pro každý druh obsahu, modály
    MaterialPanels.tsx    – memoizované adaptéry mezi kontexty a původními props editorů
    notifications/        – oznámení, izolovaný store, správa životnosti časovačů
  slides/                 – typovaný registr snímků a renderer bloků náhledu
  export/                 – generátory souborů, registr příkazů a adaptéry vedlejších účinků
  theme/subjectTheme.ts   – jediný zdroj pravdy pro barvy předmětů (OS / sítě / kyber) a barevné schéma
  utils/
    jsonExtract.ts        – vyříznutí a oprava JSONu z „ukecaného“ výstupu modelu
    jsonSchema.ts         – detekce druhu JSONu + normalizace do interních typů
    prompts.ts            – texty promptů pro NotebookLM / Gemini
    jsonValidate.ts       – validační report pro JsonWorkbench
    markdownImport.ts / markdownExport.ts – Markdown ↔ bundle
    geminiBridge.ts       – volání Gemini API z prohlížeče (klíč v localStorage)
    githubPublisher.ts    – Contents API GitHub (viz bezpečnost)
    pptxComposer.ts, pptxMasterInjector.ts – skládání PPTX
    mermaid.ts, highlight.ts, html.ts, ids.ts, download.ts, storage.ts – sdílené utility
  types/                  – presentation.ts (deck, snímky, bloky), document.ts (výpisky, otázky)
  data/                   – ukázkové materiály, maturitní témata, tematické plány
  __tests__/              – Vitest testy čistých funkcí
public/templates/         – školní PPTX šablona
```

## Datový tok

```
 vstup (JSON / Markdown / Gemini)
   │  JsonInputScreen · JsonWorkbench · GeneratorModal
   ▼
 jsonExtract.extractJson  ──►  jsonSchema.detectJsonKind
   │                              │ deck / document / questions / bundle
   ▼                              ▼
 normalizeDeck · normalizeDocument · normalizeQuestions
   │   (doplní id, typy snímků, body otázek, vyčistí Mermaid)
   ▼
 prepareMaterialImport  ──►  MaterialProvider: materialReducer
   │                          │ deck / document (quiz_bank je součást dokumentu)
   │                          ▼
   │                   oddělené kontexty dat + stabilních akcí
   │                          │
   └──────────────────────────┘
   │
   ├─ SlideEditor / PresentationViewer        (highlight.ts, mermaid.ts – načítané dynamicky)
   ├─ DocumentEditor / DocumentViewer
   ├─ TestEditor / TestViewer
   │
   ▼  ExportModal (React.lazy) → export/registry.ts → konkrétní generátor / adaptér
 buildRevealHtml ──► downloadText / publishHtmlToClassroom (GitHub Pages + waitUntilLive)
 exportDeckToPptx / exportDeckIntoTemplate (pptxgenjs dynamicky)
 buildDocumentPrintHtml ──► openPrintWindow
 documentToMarkdown · generateGasScript
```

Pravidlo: **komponenty nesestavují výstupní soubory**. Generování žije
v `src/export/*` nebo `src/utils/*`; čisté části jsou testovatelné bez DOM.
Celá složka `export/` ale není čistá: stahování, tisk a publikace jsou
vedlejší účinky. Registry je odděluje rozhraním `ExportServices`, které
testy nahrazují bez stahování nebo zápisu na GitHub.

## Klíčová rozhodnutí

- **Normalizace na vstupu, ne při renderu.** Každý JSON od modelu projde
  `normalize*`, takže editory a exporty pracují s jedním tvarem dat.
- **Prompt a normalizace jsou dvojčata.** Když se mění tvar JSONu, upravují se
  `prompts.ts` a `jsonSchema.ts` společně – proto jsou v samostatných souborech
  a normalizace má testy.
- **Reveal.js, highlight.js a mermaid v exportu z CDN** – exportované HTML je
  jeden soubor bez závislostí; verze CDN jsou konstanty v `export/revealHtml.ts`.
- **Velké knihovny na vyžádání.** highlight.js (~1 MB), mermaid, pptxgenjs a
  oba modály se stahují až při prvním použití; hlavní bundle je přibližně 456 kB.
- **Paleta předmětů jednou.** `theme/subjectTheme.ts` používá Header (UI),
  export HTML i viewer, dřív byla nakopírovaná na třech místech s odchylkami.
- **Materiály a stav obrazovky odděleně.** Reducer spravuje prezentaci a
  dokument; aktivní krok, vybraný snímek a modály zůstávají lokální v App.
  Testové otázky mají nadále jediný zdroj pravdy v `document.quiz_bank`.
- **Atomický import.** Normalizace a odvození výpisků proběhne před dispatch.
  Reducer nemá generování ID, aktuální čas ani konfety. Díky tomu může React
  reducer opakovat bez vedlejších účinků.
- **Kontexty podle odběratele.** `useDeck`, `useStudyDocument` a
  `useMaterialActions` mají vlastní kontext. Akce mají stabilní reference,
  reducer zachovává nezměněné větve stavu a adaptéry panelů používají `memo`.
  Orchestrace importu zatím čte obě datové větve; nejde o store se selektory.
  Původní props editorů a viewerů zůstaly zachované pro samostatné použití.
- **Registr zachovává původní pravidla náhledu.** Odrážky jsou nezávislé na
  typu snímku. Kód, terminál a ostatní specializované bloky se zobrazují
  jen pro odpovídající typ. Změna typu nesmaže uložená data jiných bloků,
  ale nepřidává jim novou viditelnost.
- **Typování není změna importního formátu.** JSON se čte jako `unknown`
  s kontrolami jednotlivých polí. Starší import přijímá také neúplné bloky,
  číselné buňky a skalární textové hodnoty. Dokumentované úzké assertions
  v `jsonGuards.ts` a `jsonContentGuards.ts` tyto hodnoty zachovávají.
  Doménové typy tedy zatím nejsou úplným popisem všech historických vstupů;
  jejich sjednocení vyžaduje samostatnou migraci schématu.
- **Styly bez redesignu.** Opakované statické styly přecházejí do Tailwind
  tříd, dynamické rozměry a hodnoty zůstávají v `style`. Původní
  `index.css` obsahuje pravidla mimo CSS vrstvy; při převodu inline
  override je nutné ověřit prioritu vůči Tailwind utilities.

## Známé slabiny a plán

### Bezpečnost (řešit první)

- `VITE_GITHUB_PAT` se zapeče do klientského bundle → kdokoli může zapisovat do
  repozitáře `spse-materialy`. Řešení: publikaci přesunout za malý server /
  Cloudflare Worker s tokenem, nebo GitHub App s OAuth přihlášením učitele.
  Do té doby token pouze `contents: write` na jeden repozitář a rotace.
- Gemini API klíč v `localStorage` – přijatelné pro osobní použití, ne pro
  sdílený počítač v učebně.

### Architektura po fázi B

- Reducer, kontexty, registry a oznámení jsou oddělené od konkrétních
  editorů. Nové bloky registrujte se zachováním pořadí a podmínek zobrazení.
- Registry exportérů definuje příkazy `{ id, label, appliesTo, run }`.
  Není to automatický generátor formulářů: nový formát s novými volbami
  stále potřebuje příslušné ovládání v ExportModalu.
- Renderer náhledu a formátově specifické generátory mají rozdílné výstupní
  modely. Reveal HTML a PPTX nadále používají vlastní kompozici, aby se
  bezpečný refaktor nestal přepisem exportních formátů.
- Oznámení nahrazují původní blokující hlášky. Chyby zůstávají do ručního
  zavření; běžné zprávy mají omezenou životnost. Úspěch kopírování se hlásí
  až po dokončení zápisu do schránky.
- Převod inline stylů je postupný, nikoli plošný. Dynamické hodnoty,
  styly exportovaných dokumentů a zbývající obrazovky mají zůstat předmětem
  dalších malých změn s vizuálním porovnáním.
- Při šířce 375 px je v prezentačním režimu část horního exportního
  tlačítka oříznutá a editor výpisků je stísněný. Porovnání s výchozím
  commitem potvrdilo původní stav; mobilní redesign nebyl součástí fáze B.
- Klávesové handlery App a PresentationViewer se při promítání překrývají.
  V browser QA šipka doprava přeskočila z prvního na třetí snímek také
  ve výchozí verzi `fe1fac9`. Sjednocení obsluhy kláves vyžaduje navazující
  samostatnou opravu a interakční regresní test.

### Data (fáze C)

- Verzování schématu (`schema: "spse-studio/v1"`) s migracemi.
- Persistování rozpracovaného materiálu do IndexedDB (dnes se ztrácí s reloadem).
- Snapshot testy exportů (HTML/PPTX) proti ukázkovým materiálům.

## Jak pracovat

```bash
npm run dev        # vývoj
npm run build      # tsc + vite build
npm run lint       # eslint (0 chyb je podmínka)
npm test           # vitest
```

Před commitem: `npm run lint && npm test && npm run build`.

Stejnou kontrolu spouští `.github/workflows/quality.yml` při push do `dev`
a `claude-dev` a při pull requestu do `dev`, `main` nebo `claude-dev`.
Workflow má pouze `contents: read`, nic nenasazuje a nevyžaduje publikační
token. Větev `dev` se při práci ve `claude-dev` nemění.
