# OP2, NotebookLM a JSON jednotlivého snímku

## Použití

- **OP2:** V editoru prezentace zvolte „Šablona prezentace → OP2“. Světlé plátno doplňuje spodní pruh `#1674bb` s dodaným bílým logem školy. Výběr nemění barevný motiv okolní aplikace.
- **Titulní strana:** Vyplňte název prezentace, autora a předmět. Tlačítko „Úvodní snímek“ ukáže titul; export HTML i standardní PowerPoint jej vytvoří automaticky právě jednou. Vstupní `slides` nemá obsahovat jeho kopii.
- **Zdroje:** Pole `sources` v JSONu prezentace obsahuje skutečné použité podklady. Náhled je přístupný tlačítkem „Zdroje“; HTML a standardní PowerPoint je připojí za obsah. Bez dodaných zdrojů se prázdná stránka negeneruje.
- **Puntíky:** „Zobrazit puntíky (celá prezentace)“ nastaví výchozí zobrazení. U snímku lze zvolit „Dle prezentace“, „Zobrazit“ nebo „Skrýt“. Skrývají se pouze značky seznamu, nikoli text.
- **JSON snímku:** U vybraného snímku klikněte na „JSON snímku“. „Použít JSON snímku“ nahradí pouze vybraný objekt a zachová jeho původní ID, pořadí, sousední snímky i metadata prezentace. Celý deck nebo pole snímků do tohoto panelu nepatří.
- **Rozpracované změny:** Při přechodu na jiný snímek se jeho JSON načte samostatně; neaplikovaný text se nepřenese. „Načíst aktuální snímek“ obnoví uloženou verzi a zahodí rozpracovaný text.
- **NotebookLM:** „Generovat materiály“ se otevře ve volbě „Jen krátké zadání“. Klikněte na „Kopírovat krátké zadání“, vložte text do chatu NotebookLM a změňte jediný řádek `TÉMA`. Univerzální text má 1 962 znaků; vrací prezentaci i výpisky a zakazuje inline citace stránek (např. „[s. 12]“) v textu odrážek a kapitol. „Vlastní nastavení“ nabízí samostatné výstupy a přepínač krátkého/podrobného zadání. Počet znaků je informativní, nejde o záruku limitu konkrétní verze NotebookLM.
- **PowerPoint:** Pro OP2 použijte „Stáhnout prezentaci (.pptx)“. „Původní školní vzhled“ je oddělený starší export se zeleno-oranžovými akcenty, nikoli šablona OP2.

## Doplňková pole JSON

Všechny nové volby jsou nepovinné. Starší prezentace se načítají bez nutnosti změn.

```json
{
  "title": "Téma výuky",
  "subject": "Předmět",
  "author": "Vyučující",
  "template": "op2",
  "show_bullet_markers": false,
  "slides": [
    {
      "id": "s1",
      "title": "Definice pojmu",
      "type": "theory",
      "show_bullet_markers": true,
      "content": {
        "bullet_points": ["Jedna stručná definice.", "Jeden konkrétní příklad."]
      }
    }
  ],
  "sources": [
    {"title": "Název skutečně použitého podkladu", "locator": "Kapitola nebo strana"}
  ]
}
```

`template` přijímá `default` nebo `op2`. Chybějící `show_bullet_markers` na snímku dědí volbu celé prezentace; chybějící volba celé prezentace znamená zapnuté značky. Při importu nového obsahu bez vzhledových voleb zůstává zvolená šablona a globální nastavení puntíků, nikoli zdroje předchozí prezentace.

Zdroje přijímají `title` a volitelně `url`, `locator`, `kind`. Online odkazy se mají uvádět jen tehdy, jsou-li doložené; názvy lokálních podkladů URL nevyžadují. V balíčku může mít prezentace kořenové `sources` a dokument vlastní `document.sources`.

## Média a hranice formátů

- **Prezentace:** Typy `theory`, `code_walkthrough`, `terminal_output`, `network_topology`, `table`, `embed` a `image`. Jejich pole patří do `content`.
- **Výpisky:** `code`, `terminal`, `mermaid_diagram`, `table` a `embed` patří přímo do kapitoly. Obrázek se zapisuje do textového `content` pomocí Markdownu, nikoli do nepodporovaného pole `images`.
- **PowerPoint:** Text, kód a tabulky jsou editovatelné objekty; Mermaid se rasterizuje a vložená webová aplikace je odkaz, nikoli živý iframe.
- **HTML:** Reveal.js, zvýrazňování kódu a Mermaid používají dosavadní CDN závislosti. Logo OP2 je vložené přímo v souboru; externí obrázky a iframe nadále závisejí na dostupnosti svého serveru a jeho pravidlech.
- **GitHub a AI:** Způsob připojení ke GitHubu ani architektura AI integrace se touto změnou nepřestavují. Zrušená fáze C se neprovádí.

## Ověření změny

- **Automatické kontroly:** 450 testů ve 19 souborech, TypeScript, ESLint a produkční sestavení prošly. Vite nadále upozorňuje na velikost některých existujících balíků.
- **Prohlížeč:** Ověřeno kopírování zadání, přepínání krátké/podrobné varianty, neplatný a platný JSON jednoho snímku, zachování sousedních dat, dědění puntíků, šablony, titulka, zdroje a ovládání fullscreen. Kontrola proběhla na desktopu a mobilní šířce 390 px.
- **Export:** Skutečně stažené HTML a PPTX byly ověřeny na sadě všech sedmi typů obsahu, titulce a zdrojích. PPTX byl vizuálně otevřen přes LibreOffice, nikoli Microsoft PowerPoint pro Windows. Mermaid je v PPTX obrázek; SVG podklady se převádějí na PNG. Vzdálené SVG vyžaduje dostupný server a povolené CORS.
- **Obsah AI:** Nebyl proveden živý požadavek do Gemini ani generování v přihlášeném NotebookLM. Správnost definic a zdrojů vytvořených modelem musí vyučující zkontrolovat.
