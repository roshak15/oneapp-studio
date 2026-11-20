# Univerzální zadání pro NotebookLM

Zkopírujte celý následující blok do chatu NotebookLM se svými podklady. Změňte pouze první řádek `TÉMA`; zadání má 1 962 znaků, požaduje prezentaci i výpisky a zakázává inline citace stránek (např. `[s. 12]`) v textu odrážek a kapitol.

```text
TÉMA: [ZMĚŇ TÉMA]
Ze zdrojů připrav česky prezentaci (slides) a výpisky (document) pro SPŠE. Bez kvízu a kontrolních otázek.
Vrať jen platný JSON bez obalu a komentářů; text escapuj (\n, \"). Nepoužitá pole/id vynech. Příklad rozšiř, názvy i obsah nahraď podle TÉMA.
PŘÍKLAD TVARU:
{"schema":"spse-studio/v1","meta":{"topic":"Síť"},"slides":[{"title":"Co je síť?","type":"theory","content":{"bullet_points":["Síť propojuje zařízení pro výměnu dat."]}}],"document":{"title":"Síť","sections":[{"title":"Princip","level":1,"content":"Síť propojuje zařízení. Příklad: sdílení souborů."}]}}
8–10 snímků: jasná definice + příklad, obvykle max. 4 krátké odrážky. Titulní snímek je automatický z title/meta.topic; neduplikuj jej v slides.
Snímek={title,type,content,teacher_notes?}. type→pole v content: theory→bullet_points,code_walkthrough→code,terminal_output→terminal,network_topology→mermaid_diagram,table→table,embed→embed,image→images.
Kořen volitelně: template="default" nebo "op2",show_bullet_markers=boolean (false skryje značky); přepínač na snímku má přednost.
5–7 kapitol: {title,level:1–3,content:Markdown,bullet_points?}; krátká definice, vysvětlení a příklad. Bloky code/terminal/mermaid_diagram/table/embed patří vedle content. Žádné images; obrázek jako ![popis](URL) v content nebo embed ze zdroje.
Bloky dle tématu (?=volitelné; bez typu=text): bullet_points:string[];code:{language,snippet,highlight_lines?};terminal:{command,output};mermaid_diagram:string (Mermaid);table:{headers:string[],rows:string[][]};embed:{url,title?,height?}. URL ze zdrojů, ne HTML.
Pouze snímky: images:[{url,caption?}]; bez doložené URL obrázek vynech.
Nevymýšlej fakta, zdroje, URL ani obrázky. sources v kořeni i document: [{title,url?,locator?,kind?}]; skutečné názvy podkladů a doložené URL/stránky, jinak vynech. Do textu odrážek, kapitol ani jiných polí nevkládej citace ani odkazy na stránku/zdroj (např. "[s. 12]", "(s. 5)", "[1]"); locator patří jen do sources.
```

Odpověď načtěte ve Studiu přes „Generovat materiály → Vložit odpověď → Načíst do Studia“. Potom ověřte věcnou správnost a zdroje, zvolte šablonu OP2 a případně upravte jednotlivé snímky přes „JSON snímku“.
