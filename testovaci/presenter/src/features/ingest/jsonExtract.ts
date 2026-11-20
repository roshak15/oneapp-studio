/**
 * Neprůstřelné čtení JSONu z toho, co reálně vypadne z NotebookLM / Gemini / ChatGPT.
 *
 * Modely téměř nikdy nevrátí čistý JSON — přidají úvodní větu, obalí to do ```json,
 * použijí české „kudrnaté“ uvozovky, nechají čárku za poslední položkou nebo
 * přidají // komentář. Tohle všechno tady spolehlivě opravíme, aby uživatel
 * nikdy neviděl červené „Text není platný JSON“ jen kvůli obalu.
 */

export interface ExtractResult {
  ok: boolean;
  parsed?: unknown;
  error?: string;
  /** Co jsme museli opravit — zobrazíme uživateli jako poznámku, ne jako chybu. */
  repairs: string[];
}

/** Odstraní Markdown obal ```json ... ``` (i víc bloků za sebou). */
export function stripCodeFences(text: string): string {
  let out = text.trim();

  // Kompletní obal: ```json\n ... \n```
  const fenced = out.match(/^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```$/);
  if (fenced) return fenced[1].trim();

  // Neuzavřený nebo vícenásobný obal — vezmeme nejdelší blok
  const blocks = [...out.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)].map((m) => m[1]);
  if (blocks.length) {
    const longest = blocks.reduce((a, b) => (b.length > a.length ? b : a), '');
    if (longest.trim()) return longest.trim();
  }

  // Jen otvírací fence bez zavírací
  out = out.replace(/^```[a-zA-Z]*\s*\n?/, '').replace(/\n?```\s*$/, '');
  return out.trim();
}

/**
 * Vyřízne z textu první úplný JSON objekt nebo pole.
 * Hlídá uvozovky a escapované znaky, takže „{“ uvnitř textu nic nerozbije.
 */
function sliceFirstJsonValue(text: string): string | null {
  const startObj = text.indexOf('{');
  const startArr = text.indexOf('[');
  if (startObj === -1 && startArr === -1) return null;

  const start =
    startObj === -1 ? startArr : startArr === -1 ? startObj : Math.min(startObj, startArr);
  const open = text[start];
  const close = open === '{' ? '}' : ']';

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      if (inString) escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  // Neuzavřená struktura — zkusíme doplnit chybějící závorky
  if (depth > 0) {
    return text.slice(start) + close.repeat(depth);
  }
  return null;
}

/** Opravy typických odchylek, které JSON.parse neodpustí. */
function repairCommonMistakes(text: string, repairs: string[]): string {
  let out = text;

  // Typografické uvozovky → ASCII (jen mimo řetězce to nejde poznat, tak nahradíme všechny)
  // Pozn.: původní regex obsahoval jen ASCII uvozovky (patrně „opravený“ editorem),
  // takže nic nenahrazoval a hlásil opravu u každého JSONu.
  const TYPO_DOUBLE = /[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g; // “ ” „ ‟ « »
  const TYPO_SINGLE = /[\u2018\u2019\u201A\u201B]/g; // ‘ ’ ‚ ‛
  if (TYPO_DOUBLE.test(out) || TYPO_SINGLE.test(out)) {
    out = out.replace(TYPO_DOUBLE, '"').replace(TYPO_SINGLE, "'");
    repairs.push('typografické uvozovky');
  }

  // Nedělitelná mezera a další neviditelné znaky
  if (/[\u00a0\u200b\ufeff]/.test(out)) {
    out = out.replace(/[\u00a0]/g, ' ').replace(/[\u200b\ufeff]/g, '');
    repairs.push('neviditelné znaky');
  }

  // Řádkové komentáře // a blokové /* */ (mimo řetězce)
  if (/(^|[^:"'\\])\/\//.test(out) || /\/\*/.test(out)) {
    out = out
      .replace(/("(?:[^"\\]|\\.)*")|\/\*[\s\S]*?\*\//g, (m, str) => str || '')
      .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n\r]*/g, (m, str) => str || '');
    repairs.push('komentáře');
  }

  // Čárka před uzavírací závorkou
  if (/,\s*[}\]]/.test(out)) {
    out = out.replace(/,(\s*[}\]])/g, '$1');
    repairs.push('nadbytečné čárky');
  }

  // Python/JS literály (přísně mimo JSON řetězcové literály)
  const pythonLiteralMap: Record<string, string> = {
    None: 'null',
    undefined: 'null',
    NaN: 'null',
    True: 'true',
    False: 'false',
  };
  let replacedPythonLiterals = false;
  out = out.replace(
    /("(?:[^"\\]|\\.)*")|\b(None|undefined|NaN|True|False)\b/g,
    (m, str: string | undefined, lit: string | undefined) => {
      if (str !== undefined) return str;
      if (lit !== undefined) {
        replacedPythonLiterals = true;
        return pythonLiteralMap[lit] ?? m;
      }
      return m;
    }
  );
  if (replacedPythonLiterals) {
    repairs.push('Python literály');
  }

  return out;
}

/**
 * Hlavní vstupní bod. Zkusí postupně:
 *  1) čistý JSON.parse
 *  2) bez Markdown obalu
 *  3) vyříznutý první JSON objekt/pole z okolní prózy
 *  4) po opravách typických chyb
 */
export function extractJson(raw: string): ExtractResult {
  const repairs: string[] = [];
  const input = (raw || '').trim();

  if (!input) {
    return { ok: false, error: 'Vstup je prázdný — vlož JSON nebo Markdown.', repairs };
  }

  const attempt = (candidate: string): unknown | undefined => {
    try {
      return JSON.parse(candidate);
    } catch {
      return undefined;
    }
  };

  // 1) Rovnou
  let parsed = attempt(input);
  if (parsed !== undefined) return { ok: true, parsed, repairs };

  // 2) Bez ``` obalu
  const unfenced = stripCodeFences(input);
  if (unfenced !== input) {
    parsed = attempt(unfenced);
    if (parsed !== undefined) {
      repairs.push('Markdown obal ```');
      return { ok: true, parsed, repairs };
    }
  }

  // 3) Vyříznutí z prózy
  const sliced = sliceFirstJsonValue(unfenced);
  if (sliced) {
    parsed = attempt(sliced);
    if (parsed !== undefined) {
      repairs.push('text okolo JSONu');
      return { ok: true, parsed, repairs };
    }
  }

  // 4) Opravy typických chyb
  const base = sliced || unfenced;
  const repaired = repairCommonMistakes(base, repairs);
  parsed = attempt(repaired);
  if (parsed !== undefined) {
    if (sliced && sliced !== unfenced) repairs.push('text okolo JSONu');
    return { ok: true, parsed, repairs };
  }

  // 5) Poslední pokus — po opravách znovu vyříznout
  const slicedAgain = sliceFirstJsonValue(repaired);
  if (slicedAgain) {
    parsed = attempt(slicedAgain);
    if (parsed !== undefined) return { ok: true, parsed, repairs };
  }

  return {
    ok: false,
    error:
      'Nepodařilo se přečíst JSON. Zkontroluj, že jsou všechny závorky uzavřené ' +
      'a texty v dvojitých uvozovkách. Máš-li výstup v Markdownu, použij import .md.',
    repairs,
  };
}

export function extractJsonValue(raw: string): string | null {
  const res = extractJson(raw);
  return res.ok && res.parsed !== undefined ? JSON.stringify(res.parsed) : null;
}

/** Rozpozná, jestli text vypadá spíš jako Markdown než jako JSON. */
export function looksLikeMarkdown(raw: string): boolean {
  let text = (raw || '').trim();
  if (!text) return false;

  // Odstraníme POUZE obal, který obaluje celý dokument (```json … ```).
  // Vnitřní bloky kódu (```bash uvnitř Markdownu) musí zůstat, jinak bychom
  // z Markdownu omylem vytáhli jen obsah jednoho bloku a detekce by selhala.
  const wholeFence = text.match(/^```([a-zA-Z]*)\s*\n([\s\S]*?)\n?```$/);
  if (wholeFence && !/^```/m.test(wholeFence[2].trim())) {
    const lang = (wholeFence[1] || '').toLowerCase();
    const inner = wholeFence[2].trim();
    if (lang === 'json' || /^[[{]/.test(inner)) {
      // Byl to obalený JSON — o Markdown nejde.
      return false;
    }
    text = inner;
  }

  // Vypadá to jako JSON dokument? Pak Markdown ne.
  if (/^[[{]/.test(text)) return false;

  const markdownSignals = [
    /^#{1,6}\s\S/m, // nadpisy
    /^\s*[-*+]\s\S/m, // odrážky
    /^\s*\|.*\|\s*$/m, // tabulky
    /^\s*\d+[.)]\s\S/m, // číslované seznamy
    /^\s*>\s\S/m, // citace
    /^```[a-zA-Z]*\s*$/m, // blok kódu
    /!\[[^\]]*\]\([^)]+\)/, // obrázek
  ];

  return markdownSignals.some((re) => re.test(text));
}
