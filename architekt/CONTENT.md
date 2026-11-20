# Příručka autora obsahu (CONTENT.md)

Tento dokument slouží jako návod pro učitele a autory úloh k tvorbě nových témat a obsahových balíků pro aplikaci **CmdLab / Pipeline Forge**.

---

## 1. Architektura obsahu

Veškerý obsah v aplikaci je **čistá data, nikoli kód**. Žádná úloha nesmí obsahovat JavaScript funkce.
- Všechny oficiální balíky jsou uloženy jako samostatné JSON soubory v `public/content/<packId>.json`.
- Schéma balíku je definováno a publikováno v `schema/pack.schema.json`.
- Při spuštění je každý balík validován pomocí knihovny **Zod** (`ContentPackSchema`).

---

## 2. Struktura balíku (JSON Model)

Každý balík obsahuje hlavičku s metadaty, slovník datasetů a pole úloh:

```jsonc
{
  "$schema": "./schema/pack.schema.json",
  "packId": "moje-tema",
  "title": "Název tématu pro studenty",
  "subtitle": "Klíčové příkazy a koncepty",
  "lang": "cs", // "cs" | "en"
  "author": "Jméno Autora",
  "version": "1.0.0",
  "estimatedMinutes": 8,
  "tags": ["linux", "cli", "sit"],
  "datasets": {
    "vstup.txt": {
      "type": "text", // "text" | "csv" | "json" | "table"
      "lines": [
        "první řádek dat",
        "druhý řádek dat"
      ]
    }
  },
  "tasks": [ ... ]
}
```

---

## 3. Typy úloh a konfigurace

### Režim A — „builder" (Command Builder)
Student skládá příkaz do terminálu přetahováním bloků.

```jsonc
{
  "id": "sit-01",
  "mode": "builder",
  "difficulty": 2, // 1 až 5
  "title": "Zjištění IP adresy rozhraní",
  "brief": "Vypište IP adresy a stav síťových rozhraní pomocí ip.",
  "concept": "Příkaz ip a (ip address) nahrazuje zastaralý ifconfig.",
  "dataset": "vstup.txt", // volitelné
  "blocks": [
    { "id": "b1", "text": "ip", "type": "cmd", "role": "required" },
    { "id": "b2", "text": "a", "type": "arg", "role": "required" },
    { "id": "b3", "text": "ifconfig", "type": "cmd", "role": "distractor",
      "misconception": "ifconfig je zastaralý a v moderních distribucích chybí." },
    { "id": "b4", "text": "-v", "type": "flag", "role": "distractor" }
  ],
  "solutions": [
    "ip a",
    "ip address",
    "ip addr"
  ],
  "hints": [
    "Příkaz má 2 bloky.",
    "Moderní náhrada ifconfig se jmenuje 'ip'.",
    "ip a"
  ],
  "explanation": "Příkaz ip a zobrazí všechna síťová rozhraní (eth0, lo, wlan0) a jejich IPv4/IPv6 adresy.",
  "errorRules": [
    { "when": "usesBlock:ifconfig", "message": "Nástroj 'ifconfig' je v novém Linuxu nahrazen utilitou 'ip'." }
  ],
  "safety": "safe" // "safe" | "destructive"
}
```

### Režim B — „logforge" (Log Forge Pipeline)
Student sestavuje analytickou rouru a živě sleduje zmenšování a transformaci logu.

```jsonc
{
  "id": "forge-01",
  "mode": "logforge",
  "difficulty": 3,
  "title": "Top 3 chybové IP",
  "brief": "Ze surového logu vytvořte žebříček IP adres s chybou 404.",
  "dataset": "access.log",
  "targetPreview": [
    "      3 10.0.0.8",
    "      1 10.0.0.5"
  ],
  "blocks": [
    { "id": "c1", "text": "grep 404", "type": "cmd", "role": "required" },
    { "id": "c2", "text": "awk '{print $1}'", "type": "cmd", "role": "required" },
    { "id": "c3", "text": "sort", "type": "cmd", "role": "required" },
    { "id": "c4", "text": "uniq -c", "type": "cmd", "role": "required" },
    { "id": "c5", "text": "sort -rn", "type": "cmd", "role": "required" },
    { "id": "c6", "text": "head -2", "type": "cmd", "role": "required" },
    { "id": "c7", "text": "cut -f1", "type": "cmd", "role": "distractor" },
    { "id": "c8", "text": "uniq", "type": "cmd", "role": "distractor",
      "misconception": "uniq bez -c nespočítá četnosti." },
    { "id": "c9", "text": "wc -l", "type": "cmd", "role": "distractor" },
    { "id": "c10", "text": "|", "type": "op", "role": "connector", "auto": true }
  ],
  "referenceSolution": "grep 404 | awk '{print $1}' | sort | uniq -c | sort -rn | head -2",
  "gradeBy": "output", // porovnání výstupu se zadaným targetPreview
  "explanation": "Klasický postup: filtr -> sloupec -> řazení -> četnost -> sestupně -> ořez."
}
```

---

## 4. Pravidla pro tvorbu didakticky hodnotných úloh

1. **Minimálně 30 % věrohodných distraktorů**:
   - V každé úloze musí být alespoň 30 % bloků falešných (`role: "distractor"`).
   - Distraktory nesmí být nesmyslná slova, ale věrohodné alternativy testující typické studentské omyly (např. `-rf` vs `-r`, `>` vs `>>`, `du` vs `df`, `cut -f2` vs `cut -f1`, `uniq` bez `sort`).

2. **Diagnostické zprávy `misconception`**:
   - U distraktorů vyplňte pole `misconception`. Pokud student tento blok použije, aplikace nevypíše jen „Špatně", ale vysvětlí mu, v čem spočívá jeho omyl.

3. **Deklarativní mini-jazyk `errorRules`**:
   - Umožňuje definovat specifická varování pro typické chyby:
     - `usesBlock:X` — spustí se, pokud student použil blok s textem nebo ID `X`.
     - `missing:X` — spustí se, pokud v řešení chybí klíčový prvek `X`.
     - `order:A<B` nebo `order:A>B` — spustí se při chybném pořadí (např. `order:uniq<sort`).
     - `count:>N` — spustí se, pokud student použil příliš mnoho bloků.
     - `regex:pattern` — ověření shody s regulárním výrazem.

4. **Bezpečnostní prověrka u destruktivních příkazů**:
   - Úlohy s `rm -rf`, `mkfs.*`, `dd`, `fdisk` (zápis) označte jako `"safety": "destructive"`.
   - Vložte objekt `safetyQuiz` se třemi možnostmi a správným indexem. Student musí před spuštěním prokázat, že chápe důsledek příkazu.

---

## 5. Rychlá textová šablona pro tvorbu přes LLM

Pokud chcete nové úlohy vygenerovat pomocí AI, můžete použít tuto promptovací šablonu:

```
TÉMA: Síťová diagnostika v Linuxu
ÚLOHA: Zjištění otevřených naslouchajících TCP portů
OBTÍŽNOST: 2
ZADÁNÍ: Vypište všechny otevřené TCP porty ve stavu LISTEN bez překladu jmen.
SPRÁVNÉ ŘEŠENÍ: ss -tulpn (nebo ss -tlpn)
SPRÁVNÉ BLOKY: ss (cmd), -tulpn (flag)
FALEŠNÉ BLOKY + OMYL:
- netstat (překonaný nástroj, nahrazen ss)
- -a (vypíše i nenaslouchající spojení)
- ping (slouží k ICMP odezvě, ne k portům)
NÁPOVĚDY:
1. Řešení má 2 bloky.
2. Moderní nástroj pro sokety se jmenuje 'ss'.
3. ss -tulpn
VYSVĚTLENÍ: ss (socket statistics) přímo komunikuje s jádrem přes Netlink a je rychlejší než netstat.
BEZPEČNOST: safe
```
