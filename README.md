# OneAPP-krz: Sjednocená platforma pro tvorbu a správu výukových materiálů
> **VOŠ a SPŠE Františka Křižíka, Praha 1, Na Příkopě 16**  
> Moderní jednotná webová aplikace spojující prezentační studio, studijní materiály, interaktivní testovací systém a terminálovou laboratoř.

---

## 🎯 Cíl a přehled projektu

Projekt **OneAPP-krz** sjednocuje dříve oddělené školní nástroje (prezentační studio pro učitele, webový testovací portál pro studenty a interaktivní terminálový simulátor CmdLab) do jediné moderní aplikace. 

Eliminuje nutnost ručního psaní či opravování složitých JSON formátů díky enginu **Universal Ingest Hub (R3)**, který umožňuje přímé vkládání výstupů v Markdownu z **Perplexity AI** i **Google Antigravity Agentů**. Aplikace rovněž obsahuje rozhraní pro napojení **AI API (R2)** (Gemini, OpenAI, Claude, Ollama) s klientským režimem BYOK a plnou podporu pro export do PowerPointu (PPTX), Reveal.js, A4 PDF, Moodle GIFT a Google Forms.

```
OneAPP-krz/
├── testovaci/presenter/        # Hlavní sjednocená webová aplikace (React 19 + TypeScript + Tailwind v4)
│   ├── src/                    # Zdrojový kód komponent, stavu, AI API a exportů
│   ├── public/samples/         # Vzorkové soubory z Perplexity a Antigravity (2.Op a 4.Ky)
│   └── dist/                   # Optimalizovaný produkční build
├── architekt/                  # Terminálový simulátor CmdLab / Pipeline Forge
├── 2Op_ict.docx                # Tematický plán: Počítačové sítě (2. ročník)
├── 3Op_ict.docx                # Tematický plán: Operační systémy (3. ročník)
├── 4Op_ict.docx                # Tematický plán: Serverové operační systémy (4. ročník)
└── 4Ky_ict.docx                # Tematický plán: Kybernetická bezpečnost (4. ročník)
```

---

## 🚀 Klíčové moduly a funkcionalita

### 1. Universal Ingest Hub (R3: Zero-JSON Ingest Engine)
- **Konec ručního formátování:** Učitel nebo tvůrce obsahu pouze zkopíruje vygenerovaný Markdown z libovolného AI chatu.
- **Podpora výstupů z Perplexity Pro:** Automaticky detekuje a čistí numerické citační indexy (`[1]`, `[2]`, `[1, 2]`, `[3–5]`) z textu tak, aby výsledné prezentace a skripta neobsahovaly rušivé závorky.
- **Podpora strukturovaných artefaktů Antigravity:** Rozpoznává hlavičky, vzdělávací cíle, shrnutí, sekce, tabulky, schémata i kontrolní otázky.
- **Inteligentní parser:**
  - `# Nadpis` $\rightarrow$ Titul materiálu a předmět
  - `## Nadpis` $\rightarrow$ Samostatné snímky prezentace a kapitoly studijního textu
  - ````mermaid` $\rightarrow$ Síťové topologie a schémata (typ snímku `network_topology`)
  - ````bash / terminal` $\rightarrow$ Příkazové bloky s interaktivním terminálovým stylem
  - `| Tabulky |` $\rightarrow$ GFM tabulky (VLSM adresní plány, srovnávací matice)
  - `> [!TIP] / > [!WARNING] / > [!EXAM]` $\rightarrow$ Školní callouty a poznámky k maturitě
  - Checklisty `- [ ] / - [x]` $\rightarrow$ Automatické sestavení testové banky úloh

### 2. Pluggable AI Generation API (R2)
- **Více poskytovatelů:**
  - **Google Gemini:** Podpora modelů `gemini-2.5-pro`, `gemini-2.5-flash`, `gemini-2.0-flash`
  - **OpenAI:** `gpt-4o`, `gpt-4o-mini`
  - **Anthropic Claude:** `claude-3-5-sonnet`
  - **Ollama / Lokální LLM:** Pro offline běh ve školní síti
- **BYOK (Bring Your Own Key):** Klíče API jsou uloženy výhradně v zabezpečeném lokálním úložišti prohlížeče uživatele (`localStorage`), nikdy neodchází na cizí servery.
- **Strukturované generování:** Možnost generovat kompletní výukový balíček (prezentace + výpisky + testové úlohy) z jednoho zadání či tématu ŠVP.

### 3. Student Quiz Runner & Anti-Cheat
- **Interaktivní testovací prostředí pro studenty:** Přepsáno do moderního Reactu v designu SPŠE Františka Křižíka.
- **Podpora 5 typů otázek:**
  1. `multiple_choice` — Výběr jedné správné odpovědi
  2. `multiple_select` — Výběr více správných možností
  3. `true_false` — Pravda / Nepravda
  4. `short_answer` — Krátká textová odpověď nebo CLI příkaz
  5. `open_ended` — Otevřená esejní otázka s nápovědou a kritérii hodnocení
- **Anti-Cheat systém:**
  - Sledování ztráty fokusu okna (`blur` a `visibilitychange`)
  - Počítadlo opuštění testu s varovným hlášením
  - Zákaz kontextového menu a nepovolených klávesových zkratek
  - Časový limit s odpočtem
- **Okamžité hodnocení podle české klasifikační stupnice:**
  - Výborný (1): 91 – 100 %
  - Chvalitebný (2): 75 – 90 %
  - Dobrý (3): 58 – 74 %
  - Dostatečný (4): 41 – 57 %
  - Nedostatečný (5): 0 – 40 %

### 4. Konsolidované exporty (Multi-Format Export Hub)
- **Microsoft PowerPoint (.pptx):** Profesionální 16:9 prezentace se školním brandingem SPŠE Františka Křižíka (modrá `#1674bb`, logo OP2, barevná kódování podle předmětu).
- **Reveal.js HTML:** Samostatně spustitelná webová prezentace pro projektory a interaktivní tabule.
- **A4 Studijní skripta (.pdf / tisk):** Kompletní přehled látky, schémata, tabulky a kontrolní otázky formátované pro tisk.
- **Moodle GIFT (.txt):** Přímý import všech 5 typů otázek do školního LMS Moodle.
- **Google Forms Apps Script (.js):** Kód pro automatické vytvoření auto-opravovacího formuláře na Google Disku jedním klikem.

### 5. CmdLab / Pipeline Forge (`architekt/`)
- Ponechaný praktický trenažér Linuxových příkazů, rour (`cat | grep | sort | uniq | awk`) a správy firewallů (UFW, firewalld, PowerShell, netsh).

---

## 🛠 Instalace a spuštění sjednocené aplikace

### Požadavky
- **Node.js**: verze 20+ (minimálně 18+)
- **npm** (součást instalace Node.js)

### Krok 1: Instalace závislostí
```bash
cd testovaci/presenter
npm install
```

### Krok 2: Spuštění vývojového serveru
```bash
npm run dev
```
Aplikace se spustí na adrese **`http://localhost:5173/`**.

### Krok 3: Spuštění testovací sady (Vitest)
```bash
npm test
```
Spustí všech **590+ automatizovaných testů** pokrývajících parser, anti-cheat, AI poskytovatele, exporty a E2E scénáře.

### Krok 4: Produkční sestavení (Build)
```bash
npm run build
```
Zkompiluje TypeScript a vytvoří optimalizovaný produkční bundle v adresáři `dist/`.

Pro lokální náhled produkčního sestavení:
```bash
npm run preview
```

---

## 📖 Návod k použití aplikace

### Jak importovat materiály přes Ingest Hub
1. Po spuštění aplikace klikněte v horní navigaci na záložku **„Vstup AI / Hub"** (nebo použijte tlačítko na úvodní obrazovce).
2. Vyberte jeden z připravených rychlých vzorů ze ŠVP Františka Křižíka:
   - **Vzor 2.Op (Perplexity Sítě)** — MikroTik RouterOS, VLAN segmentace dle 802.1Q a VLSM podsítě
   - **Vzor 3.Op (Antigravity Linux)** — Porovnání architektur Linux vs Windows a správa přístupových práv
   - **Vzor 4.Ky (Antigravity Zero Trust)** — Zero Trust architektura dle NIST SP 800-207 a OWASP Top 10
3. Nebo vložte vlastní text z chatu Perplexity či Antigravity do textového pole, případně přetáhněte `.md` soubor (Drag & Drop).
4. V pravém panelu okamžitě vidíte **živou analýzu**: počet rozpoznaných snímků, kapitol výpisků, testových úloh, tabulek a terminálových bloků.
5. Klikněte na tlačítko **„Vytvořit výukové materiály"**. Aplikace okamžitě vygeneruje prezentaci, skripta i interaktivní test.

### Jak používat AI Generátor materiálů
1. V navigaci zvolte **„AI Asistent"** nebo klikněte na ikonu kouzelné hůlky v editoru.
2. Zadejte svůj API klíč pro vybraného poskytovatele (Google Gemini, OpenAI, Claude). Klíč se bezpečně uloží do vašeho prohlížeče.
3. Vyberte ročník a téma z tematického plánu SPŠE, případně zadejte vlastní téma.
4. Klikněte na **„Generovat materiály"** — AI vytvoří kompletní sadu připravenou k okamžité výuce.

### Jak spustit test pro studenty (Quiz Runner)
1. V horní navigaci klikněte na **„Test studentů"**.
2. Student zadá své jméno / přezdívku a klikne na **„Zahájit test"**.
3. Během testu běží odpočet času a aktivní Anti-Cheat detekce.
4. Po zodpovězení všech otázek student klikne na **„Odevzdat a vyhodnotit test"**.
5. Zobrazí se detailní hodnocení, procentuální úspěšnost, známka (1–5) a správná řešení s vysvětlením.

### Jak exportovat výukové materiály
1. V navigaci klikněte na **„Exportovat"**.
2. Vyberte požadovaný formát:
   - **PowerPoint (.pptx)** pro přednášku v učebně
   - **Webová prezentace Reveal.js** pro projekci v prohlížeči
   - **Studijní text A4 (.pdf)** pro tisk výpisků žákům
   - **Moodle GIFT (.txt)** pro import otázek do školního systému
   - **Google Forms kód (.js)** pro automatické vygenerování formuláře

---

## 🏫 Propojení s tematickými plány SPŠE

Aplikace plně reflektuje oficiální tematické plány VOŠ a SPŠE Františka Křižíka:
- **2.Op — Počítačové sítě (68 hodin)**:
  - Topologie, ISO/OSI a TCP/IP, IP adresace, CIDR a VLSM podsítě
  - SOHO a podnikové směrovače MikroTik RouterOS v7, 802.1Q VLAN, NAT, firewall
  - Cisco Packet Tracer
- **3.Op — Klientské operační systémy a skriptování (136 hodin)**:
  - Architektury OS (Windows NT vs Linux kernel), souborové systémy NTFS / ext4
  - Správa uživatelů, oprávnění (chmod, chown, ACL)
  - Automatizace a skriptování v Bash a PowerShellu
- **4.Op — Serverové operační systémy a cloud (145 hodin)**:
  - Síťové služby (DNS, DHCP), Active Directory a doménová infrastruktura
  - Virtualizace a kontejnerizace (Proxmox VE, Docker)
- **4.Ky — Kybernetická bezpečnost (58 hodin)**:
  - CIA triáda, role CERT/CSIRT, NÚKIB, legislativa ZoKB a směrnice NIS2
  - Kryptografie (symetrická, asymetrická, TLS handshake, PKI)
  - Bezpečnostní architektura: Zero Trust (NIST SP 800-207), Least Privilege, mikrosegmentace
  - Zabezpečení webů: zranitelnosti OWASP Top 10 (SQLi, XSS, SSRF, Broken Access Control)

---

## 📄 Licence
Projekt byl vytvořen pro **VOŠ a SPŠE Františka Křižíka v Praze**. Všechna práva vyhrazena.
