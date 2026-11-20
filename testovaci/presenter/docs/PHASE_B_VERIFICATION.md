# Fáze B: změny a ověření

Datum: 9. září 2026. Výchozí commit: `fe1fac953446928732c5ccacb185adc10e470d9e`,
pracovní větev: `claude-dev`. Cílem byl architektonický refaktoring bez změny
výukového obsahu a exportních formátů.

## Implementovaný rozsah

- **Stav materiálů:** čistý reducer, atomický import prezentace a dokumentu,
  oddělené datové kontexty a stabilní akce. Lokální stav obrazovky zůstává v App.
- **Registr snímků:** metadata a výchozí obsah sedmi typů, oddělené bloky
  náhledu se zachováním původních podmínek zobrazení. Odrážky jsou nezávislé;
  specializovaný obsah se řídí typem snímku.
- **Registr exportních příkazů:** skutečně používané typované příkazy
  s oddělenými vedlejšími účinky. PPTX a publikace se importují až při použití.
- **Oznámení a styly:** zavíratelné neblokující zprávy namísto `alert()`,
  trvalé chyby, uklízené časovače a potvrzení kopírování až po dokončení zápisu.
  Statické styly byly převedeny cíleně, nikoli plošně.
- **Typové hranice:** vstupní JSON a API odpovědi jako `unknown`, oficiální
  typy PPTX a odstranění explicitního `any`. Historicky podporované neúplné
  bloky a skalární výjimky zachovávají komentované lokální assertions.
- **Kontrola kvality:** lint s nulovou tolerancí varování a GitHub Actions
  pro lint, testy a produkční sestavení, bez nasazování nebo publikačních tokenů.

## Automatické ověření

| Kontrola | Výsledek |
|---|---|
| `npm test` | 234/234 testů, 13 souborů; původně 35 testů |
| `npm run lint` | 0 chyb, 0 varování |
| `npm run build` | TypeScript i Vite úspěšné |
| `git diff --check` | Bez chyb whitespace |
| Diferenciální kontrola normalizace vůči výchozímu commitu | 641/641 porovnání |
| SSR porovnání editoru a náhledu vůči výchozímu commitu | 42/42 shod po odstranění atributů class/style |

Hlavní JavaScript bundle má 456,01 kB, gzip 137,68 kB. Vite nadále upozorňuje
na velké dynamické chunky Mermaid a zvýrazňování kódu; úspěšný build tedy
neznamená odstranění tohoto upozornění.

Nové testy pokrývají reducer a import, registry, životnost oznámení,
JSON normalizaci, Gemini odpovědi, ingest a PPTX helpery. Mockované testy
nevolají živé AI služby ani nezapisují na GitHub.

## Browser QA produkčního sestavení

Chromium, desktop 1440 × 1000 a mobilní viewport 375 × 812. Kontrola proběhla
nad produkčním `dist`, nikoli jen nad vývojovým serverem.

- **Editace:** změna titulku a zachování při přepnutí mezi prezentací,
  výpisky a testy; přidání otázky a zachování po návratu.
- **Snímky:** přidání kódu a Mermaid diagramu, živé vykreslení SVG,
  klonování snímku. Přepnutí kódového snímku na teorii kód skryje,
  návrat na kód jej opět zobrazí bez ztráty dat.
- **Motivy:** světlý/tmavý režim, změna předmětového motivu včetně vodotisku
  memoizovaného náhledu.
- **Import a schránka:** syntakticky vadný JSON nezmění existující náhled;
  zamítnutý zápis do schránky zobrazí zavíratelnou chybu, úspěšný zápis
  potvrdí dokončení.
- **Exportní modal:** všechny obsahové záložky, stažení HTML, Markdownu,
  GIFT a standardního PPTX. Při ověřovaných cestách nebyly zaznamenány
  neobsloužené chyby stránky.
- **Promítání:** vstup a opuštění režimu, kontrola navigace; nalezený
  původní problém s dvojitým posunem je uveden níže.

## Porovnání exportů

Stejný ukázkový materiál, stejné výchozí nastavení motivu a dvě samostatně
servírovaná sestavení: výchozí commit a konečná fáze B.

| Formát | Výsledek |
|---|---|
| Reveal HTML | Bajtově shodné soubory |
| Markdown výpisků | Bajtově shodné soubory |
| Moodle GIFT | Bajtově shodné soubory |
| Standardní PPTX | Shodný seznam ZIP částí a obsah všech částí kromě časových metadat |

V PPTX se lišily pouze hodnoty `dcterms:created` a `dcterms:modified`
v `docProps/core.xml`. To není vizuální kontrola otevřeného PowerPointu
ani důkaz shody všech možných uživatelských materiálů.

## Opravy zachycené při review

Před dokončením byly odstraněny regresní změny, které by zahodily seznam
odrážek obsahující číslo, číselnou odpověď kontrolní otázky, iframe s číselnou
výškou nebo kód s číselným označením zvýrazněného řádku. Byly také obnoveny
přesné původní predikáty rendererů, aby změna typu snímku nově nezobrazovala
obsah, který HTML export nadále skrývá.

## Známé limity a navazující práce

- **Bezpečnost:** klientský `VITE_GITHUB_PAT` a Gemini klíč v localStorage
  jsou původní dluh, nikoli vyřešená část fáze B. Náhled se sestavuje bez
  publikačních tajemství.
- **Živé integrace:** neproběhla skutečná publikace do Classroom/GitHub Pages
  ani volání Gemini. Neproběhla vizuální kontrola školní PPTX šablony v Office.
- **Mobilní layout:** při 375 px je horní exportní tlačítko v prezentačním
  režimu částečně oříznuté a editor výpisků stísněný. Stejný stav byl
  potvrzen ve výchozím sestavení.
- **Klávesová navigace:** v promítání mohou překrývající se handlery
  posunout jednu šipku z prvního na třetí snímek. Reprodukováno i před
  refaktoringem; vyžaduje samostatnou opravu.
- **Rozsah registrů:** registr exportů negeneruje automaticky formuláře
  pro nové formáty. Reveal a PPTX mají nadále vlastní formátové generátory.
- **Doménové schéma:** odstranění `any` není úplná runtime validace všech
  historických dat. Sjednocení typů s tolerantním importem patří do
  verzovaného schématu a migrací.

Podrobnosti struktury a bezpečnostního dluhu jsou v `ARCHITECTURE.md`.
Tento protokol zachycuje lokální ověření; stav konkrétního vzdáleného běhu
CI se ověřuje samostatně v GitHub Actions.
