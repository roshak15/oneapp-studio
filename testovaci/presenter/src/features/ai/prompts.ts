/**
 * Zadání pro NotebookLM / Gemini. Popisy polí sdílejí všechny varianty,
 * aby krátký režim neomezoval podporované typy obsahu.
 * Normalizace dat zůstává samostatně v jsonSchema.ts.
 */
import type { Slide } from '../../core/types/presentation';
import type { DocumentSection, QuizQuestion } from '../../core/types/document';

type CompactKind = 'deck' | 'document' | 'questions' | 'bundle';
type OutputKind = CompactKind | 'materials';

const JSON_RULES = `Vrať jen platný JSON bez obalu a komentářů; text escapuj (\\n, \\"). Nepoužitá pole/id vynech. Příklad rozšiř, názvy i obsah nahraď podle TÉMA.`;

const SOURCE_RULES = `Nevymýšlej fakta, zdroje, URL ani obrázky. sources v kořeni i document: [{title,url?,locator?,kind?}]; skutečné názvy podkladů a doložené URL/stránky, jinak vynech. Do odrážek ani textu nevkládej citace ani odkazy na stránku/zdroj; locator patří jen do sources.`;

// Stručný popis typů není vzor JSONu: alternativy nikdy nepatří do hodnoty type.
const DECK_RULES = `8–10 snímků: od problému přes model k úloze, obvykle max. 4 krátké odrážky. Titulní snímek je automatický z title/meta.topic; neduplikuj jej v slides.
Snímek={title,type,content,teacher_notes?}. type→pole v content: theory→bullet_points,code_walkthrough→code,terminal_output→terminal,network_topology→mermaid_diagram,table→table,embed→embed,image→images,blocks→blocks.
Kořen volitelně: template="default" nebo "op2",show_bullet_markers=boolean (false skryje značky); přepínač na snímku má přednost.`;

const DOCUMENT_RULES = `5–7 kapitol: {title,level:1–3,content:Markdown,bullet_points?}; krátká definice, vysvětlení a příklad. Bloky code/terminal/mermaid_diagram/table/embed patří vedle content. Žádné images; obrázek jako ![popis](URL) v content nebo embed ze zdroje.`;

const MEDIA_RULES = `Bloky dle tématu (?=volitelné; bez typu=text): bullet_points:string[];code:{language,snippet,highlight_lines?};terminal:{command,output};mermaid_diagram:string (Mermaid);table:{headers:string[],rows:string[][]};embed:{url,title?,height?};blocks_style?:"grid"|"list"|"timeline". URL ze zdrojů, ne HTML.`;

const IMAGE_RULES = `Pouze snímky: images:[{url,caption?}]; bez doložené URL obrázek vynech.`;

const QUESTION_RULES = `Otázka: text, type, points, volitelně feedback. Typy: multiple_choice má options:string[] a correct_index (číslo od 0); multiple_select má options a correct_indices (pole čísel od 0); true_false má correct_answer jako text "true"/"false"; short_answer má krátkou correct_answer; open_ended má correct_answer jako hodnoticí klíč. U posledních tří options vynech. Zastup všechny typy. ?=volitelné, bez typu=text.`;

const REVIEW_RULES = `document.review_questions:[{question,answer,difficulty}]; difficulty zvol easy/medium/hard.`;

// Didaktický oblouk (revidovaná Bloomova taxonomie). Jen v podrobných zadáních:
// krátká a univerzální zadání mají pevný rozpočet délky.
const PEDAGOGY_RULES = `DIDAKTIKA: 1. snímek = reálný problém či anomálie („Proč se to stalo?“); 2. snímek = 3–4 cíle „Student dokáže…“ s aktivním pozorovatelným slovesem (zakázáno: ví, zná, rozumí, pochopí, orientuje se, seznámí se, ovládá). Většina snímků na úrovni aplikovat/analyzovat/hodnotit: u kódu a terminálu přidej odrážku s otázkou k predikci výstupu nebo hledání chyby; min. 1 snímek s praktickým úkolem; poslední snímek = exit ticket navázaný na cíle. teacher_notes ve tvaru: Čas: X min | Otázka pro třídu: … | Častá chyba: … | Vzorová odpověď: …`;

const DETAIL_RULES = `PODROBNÉ POKYNY:
- Materiál má být srozumitelný studentům SPŠE. Odborný termín a zkratku vysvětli při prvním použití; odliš definici, princip, použití a častou chybu.
- Snímky nejsou přepis skript. Rozsáhlý výklad patří do výpisků nebo teacher_notes. teacher_notes nejsou obecný komentář ani pokyn typu "Vysvětli studentům...": uveď doporučený čas, konkrétní aktivizační otázku pro třídu, nejčastější studentský omyl a vzorovou odpověď. Odrážka zpravidla nepřesáhne 15 slov a neobsahuje citace stránek. NIKDY nepoužívej formátování Markdown (jako **tučně** nebo *kurzíva*) v textových polích JSONu. Nepřidávej druhou titulní stránku.
- Ukázky kódu mají být krátké a odpovídat uvedenému jazyku (např. bash, powershell, c, cpp, python, sql). highlight_lines je text, např. "1,3-5", a musí odkazovat jen na existující řádky. Kód má ošetřovat chyby, nebo být výslovně zadán jako úloha k hledání chyby.
- U terminálu odděl příkaz od výstupu. Modelový výstup označ ve výkladu; nevydávej jej za skutečně provedené měření. U rizikových příkazů vysvětli dopady.
- Mermaid neobaluj do bloků kódu. V tabulce zachovej stejný počet buněk jako záhlaví. Online obsah může odmítat vložení; používej jen doložené odkazy.
- Výpisky mohou mít summary a learning_objectives:string[]; cíle formuluj jako „Student dokáže + aktivní pozorovatelné sloveso + důkaz“ (např. implementuje, diagnostikuje, porovná, navrhne), nikdy „ví, zná, rozumí, pochopí, orientuje se, seznámí se, ovládá“. Otázky směřuj převážně na aplikaci a analýzu (predikce výstupu, hledání chyby, volba řešení), ne jen na definice. Kapitola může mít callout:{type,title,content}; type zvol info, warning, tip, exam nebo success. Podkapitoly lze vnořit do subsections.
- Všechny položky doplň skutečným obsahem k tématu, nevytvářej prázdnou šablonu. Nezaměňuj textové popisy typů za doslovné hodnoty JSONu.
- Před odpovědí zkontroluj JSON.parse: žádné koncové čárky, správné escapování, právě jeden objekt. U výběrových otázek ověř indexy i správnost hodnoticího klíče.
- show_bullet_markers=false skryje značky, ne text; sources.locator je např. skutečná stránka/kapitola, kind druh podkladu. Nejistotu přiznej. Zdroje uváděj pouze v sources na konci, ne v odrážkách.
Příklady bloků: {"code":{"language":"python","snippet":"print(1)"},"terminal":{"command":"echo 1","output":"1"},"mermaid_diagram":"graph LR; A-->B","table":{"headers":["Vstup","Výstup"],"rows":[["1","1"]]}}.`;

const sampleSlide = {
  title: 'Co je síť?',
  type: 'theory',
  content: { bullet_points: ['Síť propojuje zařízení pro výměnu dat.'] },
} satisfies Pick<Slide, 'title' | 'type' | 'content'>;

const sampleSection = {
  title: 'Princip',
  level: 1,
  content: 'Síť propojuje zařízení. Příklad: sdílení souborů.',
} satisfies Pick<DocumentSection, 'title' | 'level' | 'content'>;

const sampleQuestion = {
  text: 'K čemu slouží počítačová síť?',
  type: 'multiple_choice',
  options: ['K výměně dat mezi zařízeními', 'Pouze k napájení', 'Ke chlazení'],
  correct_index: 0,
  points: 1,
} satisfies Omit<QuizQuestion, 'id'>;

function buildJsonPrompt(topic: string, subject: string, kind: OutputKind, detailed = false): string {
  const hasSlides = kind === 'deck' || kind === 'bundle' || kind === 'materials';
  const hasDocument = kind === 'document' || kind === 'bundle' || kind === 'materials';
  const hasQuiz = kind === 'questions' || kind === 'bundle';
  // Univerzální zadání má jediné místo k úpravě; personalizované příklady
  // naopak nesou zadané téma/předmět a JSON.stringify je bezpečně escapuje.
  const exampleTitle = kind === 'materials' ? 'Síť' : topic;
  const example = {
    schema: 'spse-studio/v1',
    ...(hasSlides || hasQuiz ? { meta: { topic: exampleTitle, ...(subject ? { subject } : {}) } } : {}),
    ...(hasSlides ? { slides: [sampleSlide] } : {}),
    ...(hasDocument ? { document: { title: exampleTitle, ...(subject ? { subject } : {}), sections: [sampleSection] } } : {}),
    ...(hasQuiz ? { quiz_bank: [sampleQuestion] } : {}),
  };
  const output = hasSlides && hasDocument
    ? 'prezentaci (slides) a výpisky (document)'
    : hasSlides ? 'prezentaci (slides)' : hasDocument ? 'výpisky (document)' : 'banku úloh (quiz_bank)';

  return [
    `TÉMA: ${topic}`,
    subject ? `PŘEDMĚT: ${subject}` : '',
    `Ze zdrojů připrav česky ${output}${kind === 'bundle' ? ' a 8–12 otázek (quiz_bank)' : ''} pro SPŠE.${kind === 'materials' || kind === 'deck' ? ' Bez kvízu a kontrolních otázek.' : kind === 'questions' ? ' Vytvoř 8–12 otázek.' : ' Přidej 3–5 kontrolních otázek.'}`,
    JSON_RULES,
    'PŘÍKLAD TVARU:',
    JSON.stringify(example),
    hasSlides ? DECK_RULES : '',
    hasDocument ? DOCUMENT_RULES : '',
    hasSlides || hasDocument ? MEDIA_RULES : '',
    hasSlides ? IMAGE_RULES : '',
    hasDocument && kind !== 'materials' ? REVIEW_RULES : '',
    hasQuiz ? QUESTION_RULES : '',
    SOURCE_RULES,
    detailed ? DETAIL_RULES : '',
    detailed && hasSlides ? PEDAGOGY_RULES : '',
  ].filter(Boolean).join('\n');
}

export const UNIVERSAL_NOTEBOOKLM_PROMPT = buildJsonPrompt('[ZMĚŇ TÉMA]', '', 'materials');

const DECK_RULES_V2 = `8–10 snímků: 3–4 prezentační body (úderné odrážky, ne souvětí, max 8–10 slov). Titulní snímek je automatický z title/meta.topic; neduplikuj jej v slides.
Snímek={title,type,content,teacher_notes?}. type→pole v content: theory→bullet_points,code_walkthrough→code,terminal_output→terminal,network_topology→mermaid_diagram,table→table,embed→embed,image→images,blocks→blocks.
Kořen volitelně: template="default" nebo "op2",show_bullet_markers=boolean (false skryje značky); přepínač na snímku má přednost.`;

export const UNIVERSAL_NOTEBOOKLM_PROMPT_V2 = [
  'TÉMA: [ZMĚŇ TÉMA]',
  'Ze zdrojů připrav česky prezentaci (slides) a výpisky (document) pro SPŠE. Bez kvízu a kontrolních otázek.',
  JSON_RULES,
  'PŘÍKLAD TVARU:',
  JSON.stringify({
    schema: 'spse-studio/v1',
    meta: { topic: 'Síť' },
    slides: [sampleSlide],
    document: { title: 'Síť', sections: [sampleSection] },
  }),
  DECK_RULES_V2,
  DOCUMENT_RULES,
  MEDIA_RULES,
  IMAGE_RULES,
  SOURCE_RULES,
].filter(Boolean).join('\n');

export function buildCompactPrompt(topic: string, subject: string, kind: CompactKind): string {
  return buildJsonPrompt(topic, subject, kind);
}

export function buildDeckPrompt(topic: string, subject: string): string {
  return buildJsonPrompt(topic, subject, 'deck', true);
}

export function buildDocumentPrompt(topic: string, subject: string): string {
  return buildJsonPrompt(topic, subject, 'document', true);
}

export function buildQuestionsPrompt(topic: string, subject: string): string {
  return buildJsonPrompt(topic, subject, 'questions', true);
}

export function buildBundlePrompt(topic: string, subject: string): string {
  return buildJsonPrompt(topic, subject, 'bundle', true);
}

/**
 * Alternativa pro učitele, kteří chtějí čitelný text a JSON až potom.
 * Stávající struktura nadpisů je smlouvou s importérem Markdownu.
 */
export function buildMarkdownPrompt(topic: string, subject: string): string {
  return `Jsi zkušený vyučující předmětu ${subject} na VOŠ a SPŠE Františka Křižíka v Praze. Připravuješ materiály pro maturitní ročník.

ÚKOL: Z přiložených zdrojů zpracuj téma "${topic}" jako strukturovaný Markdown.
Studio si z tohoto Markdownu samo poskládá prezentaci, výpisky i test — proto přesně dodrž níže uvedenou strukturu.

STRUKTURA (dodrž pořadí i názvy nadpisů):

# ${topic}

## Shrnutí
Jeden odstavec, 3–5 vět.

## Cíle
- první cíl
- druhý cíl

## 1. Název kapitoly
Výkladový odstavec, 4–8 vět.

- klíčový bod
- další klíčový bod

> Tip: doplňující poznámka učitele

## 2. Další kapitola
Výkladový odstavec.

| Vlastnost | Windows | Linux |
| --- | --- | --- |
| Souborový systém | NTFS | ext4 |

\`\`\`bash
$ lsblk -f
NAME FSTYPE MOUNTPOINT
sda2 ext4   /
\`\`\`

\`\`\`mermaid
graph TD;
  A[Aplikace] --> B[VFS];
\`\`\`

## Otázky
1. Jaká je nejmenší adresovatelná jednotka disku? a) Stopa b) Sektor c) Cylindr
Správně: b
2. Kterým příkazem vypíšeš oddíly v Linuxu?
Správně: lsblk -f

## Zdroje
- Skripta OS, kapitola Diskové oddíly

PRAVIDLA:
- 5–8 kapitol s nadpisem "## číslo. Název".
- Bloky kódu vždy s uvedeným jazykem (bash, powershell, c, python, mermaid).
- Tabulky v GFM formátu s oddělovacím řádkem.
- Sekce "Otázky" a "Zdroje" uveď na konci a pojmenuj je přesně takto.
- Nepiš nic mimo tuto strukturu.`;
}

export const PLAYBOOK_PROMPT = `Vytvoř vzdělávací infografiku v češtině na téma: [DOPLŇTE HLAVNÍ TÉMA]

Styl: Ručně kreslený technický playbook / study guide. Světlé krémové papírové pozadí s jemnou texturou, pastelové barevné zvýraznění, černé ručně kreslené linky, šipky, rámečky, kartičky a malé ikony.

Kompozice a rozvržení:
Nahoře: Velký a jasný nadpis "[DOPLŇTE NÁZEV] "
Uprostřed: Hlavní myšlenka, definice nebo ústřední schéma.
Rozdělení obsahu (3 až 5 logických částí):
[1. PODTÉMA / BOD: 2–3 klíčová slova]
[2. PODTÉMA / BOD: 2–3 klíčová slova]
[3. PODTÉMA / BOD: 2–3 klíčová slova]
[4. PODTÉMA / BOD (volitelné): 2–3 klíčová slova]
Vizualizace vztahů: Vztahy mezi pojmy znázorni šipkami, jednoduchým procesem, srovnáním nebo diagramem. Klíčové pojmy zvýrazni na barevných štítcích.
Speciální bloky:
Rámeček „Tip pro praxi“: [DOPLŇTE JEDNO KONKRÉTNÍ DOPORUČENÍ]
Rámeček „Častá chyba“: [DOPLŇTE NA CO SI DÁT POZOR]
Pravidla pro text a pravopis:
Maximální stručnost: Používej výhradně krátká hesla a štítky (1–4 slova na bod). Vyhni se dlouhým odstavcům textu.
Korekce gramatiky: Všechna česká slova musí mít 100% správnou diakritiku (háčky, čárky) a bezchybný pravopis bez zkomolených písmen.
Terminologie: Zachovej přesné odborné termíny, příkazy a zkratky.
Formát: Na šířku (16:9), přehledný, detailní a čitelný výukový tahák.`;
