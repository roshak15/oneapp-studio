# Architektonická rozhodnutí (DECISIONS.md) — CmdLab / Pipeline Forge

Tento dokument zaznamenává klíčová architektonická rozhodnutí, designové volby a zdůvodnění kompromisů učiněných během návrhu a implementace aplikace **CmdLab / Pipeline Forge**.

---

## ADR 1: Čisté oddělení jádra enginu bez závislosti na UI (`/src/engine`)

- **Kontext**: Prototyp `pipeline.html` měl validační logiku pevně svázanou s DOMem a JavaScript funkcemi definovanými přímo v datových objektech (`validate: (s) => ...`).
- **Rozhodnutí**: Veškerá logika tokenizace, AST parsování, sémantické validace a in-memory emulace utilit je umístěna v `/src/engine` jako čistý TypeScript bez jakékoliv závislosti na Reactu, DOMu či UI knihovnách.
- **Důsledek**:
  - 100% testovatelnost unit testy ve Vitestu.
  - Možnost spouštět validaci a test řešení v headless prostředí (např. automatické CI testy integrity balíků).
  - Obsah je reprezentován výhradně jako serializovatelná data (JSON), validovaná schématem Zod.

---

## ADR 2: Klientská in-memory emulace shellu vs. backendový kontejner

- **Kontext**: V Režimu B (Log Forge) je didaktickým jádrem živý náhled mezivýsledků v reálném čase při každém přidání, přeskupení či odebrání bloku.
- **Alternativy**:
  1. Spouštění reálného bash shellu v Docker kontejneru na serveru přes WebSocket/HTTP.
  2. Spouštění WebAssembly Linuxu (v86, WebVM).
  3. Klientská implementace podmnožiny textových utilit v čistém TypeScriptu nad poli řádků.
- **Rozhodnutí**: Zvolena alternativa 3 (čistý klientský TypeScript emulátor).
- **Zdůvodnění**:
  - **Latence**: Mezivýstup 500 řádků se spočítá pod **3 ms** (požadavek byl < 50 ms). Žádná síťová latence, okamžitá odezva při tahu prstem.
  - **Náklady a škálovatelnost**: Nulové náklady na server. Škola může připojit 30 studentů najednou na slabém Wi-Fi bez přetížení backendu.
  - **Bezpečnost**: Absolutní ochrana — nehrozí únik z kontejneru ani zneužití serverových prostředků.
  - **Offline funkčnost**: Funguje 100% offline jako PWA i v učebnách bez internetu.

---

## ADR 3: DnD senzorový model: Touch Delay 250 ms / 5 px

- **Kontext**: Na mobilních zařízeních dochází při použití drag & drop ke kolizi mezi gestem posunu stránky (scroll) a gestem uchopení bloku. Původní prototyp neumožňoval tah na mobilu vůbec.
- **Rozhodnutí**:
  - Použita knihovna `@dnd-kit` s nastavením `TouchSensor`: `delay: 250ms`, `tolerance: 5px`.
  - Na draggable blocích nastaveno `touch-action: none`.
  - V paletě nastaveno `overscroll-behavior: contain`.
  - Doplněna alternativní cesta: **Tap to add** z palety a **Tap to remove** z řádku pro studenty preferující rychlé klepnutí před tahem.
- **Důsledek**: Běžné tažení prstem po obrazovce plynule scrolluje stránku. Pokud student podrží prst na bloku 250 ms, aktivuje se drag režim a haptická odezva (`navigator.vibrate(10)`).

---

## ADR 4: Workbox PWA precache a umístění obsahových balíků

- **Kontext**: Aplikace musí fungovat offline a splňovat rozpočet velikosti bundlu (< 300 kB gzip).
- **Rozhodnutí**:
  - Obsahové balíky jsou umístěny v `public/content/<packId>.json` a načítány asynchronním `fetch()`. Nejsou vkládány do hlavního JavaScript bundlu (díky čemuž má hlavní JS bundle pod 100 kB gzip).
  - V konfiguraci `vite.config.ts` je nastaven `workbox.globPatterns: ['**/*.{js,css,html,ico,png,svg,json}']` a `maximumFileSizeToCacheInBytes: 3000000` (3 MB).
- **Důsledek**: Po prvním otevření service worker automaticky precachuje všechny JSON balíky. Aplikace následně funguje i v letovém režimu bez připojení k síti.

---

## ADR 5: Architektura SyncAdapter a offline tok předání výsledků

- **Kontext**: Ve školním prostředí je typické nestabilní připojení nebo striktní zákaz přístupu do externích cloudů. Současně zadání požadovalo možnost budoucího napojení na centrální třídní místnost.
- **Rozhodnutí**:
  - Vytvořeno rozhraní `SyncAdapter` s výchozí implementací `LocalAdapter` (perzistence v `localStorage`) a stubem `RemoteAdapter`.
  - Přidán **offline tok předání výsledků**:
    1. Student po dokončení sady obdrží na `ScoreCard` kompaktní Base64 kód a QR kód (`generateOfflineHandshake`).
    2. Učitel v `/teacher` na záložce „Výsledky třídy" vloží nebo naskenuje kód studenta (`parseOfflineHandshake`).
    3. Výsledky se zapíší do přehledové tabulky učitele a umožňují hromadný export do školního klasifikačního CSV.
    4. Tlačítko pro stažení CSV na zařízení studenta je explicitně označeno jako „self-export studenta".

---

## ADR 6: Přístupné barevné kódování s ikonami (pro barvoslepé)

- **Kontext**: Prototyp rozlišoval bloky pouze barvou (modrá, růžová, zelená, oranžová). To porušovalo WCAG 1.4.1 (použití barvy jako jediného nositele informace).
- **Rozhodnutí**: Každý typ bloku nese kromě barvy i jednoznačnou ikonu a textový ARIA štítek:
  - `cmd` (příkaz): Modrá + ikona terminálu (`Terminal`)
  - `op` (operátor/roura): Růžová + ikona git uzlu (`GitCommit`)
  - `arg` (argument/soubor): Zelená + ikona textového dokumentu (`FileText`)
  - `flag` (přepínač): Oranžová + ikona vlajky (`Flag`)
- **Důsledek**: Plná přístupnost pro uživatele s poruchami barvocitu (daltonismus) a uživatele čteček obrazovky.

---

## ADR 7: Vyhodnocení výstupem (Grade by Output) v Režimu B

- **Kontext**: V reálném Linuxu existuje mnoho způsobů, jak dospět k témuž analytickému výsledku (např. `awk '{print $1}'` vs `cut -d' ' -f1`, `grep 404 access.log` vs `cat access.log | grep 404`).
- **Rozhodnutí**:
  - V režimu Log Forge se studentská pipeline vyhodnotí přímo nad zadaným datasetem.
  - Pokud normalizovaný výstup studentovy pipeline přesně odpovídá cílovému vzoru (`targetPreview`), úloha je uznána jako správná, i když student zvolil jinou kombinaci filtrů než referenční řešení.
  - V rozhraní se zobrazí referenční řešení pro srovnání.
