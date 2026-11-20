# CmdLab / Pipeline Forge

> Vzdělávací webová aplikace (PWA) pro nácvik Linux příkazů a rour (pipelines) na středních a vyšších odborných školách. Mobile-first, offline-ready, bez nutnosti backendu a bez přihlašování.

Navrženo pro 5–10minutové rozcvičky na začátku hodiny informatiky / operačních systémů. Studenti otevřou aplikaci na vlastním mobilu přes QR kód promítnutý učitelem, vyberou téma a skládají příkazy přetahováním bloků.

---

## 🚀 Klíčové vlastnosti

### 1. Dva herní režimy
- **Režim A — „Command Builder"**: Skládání shellových příkazů z palety bloků do terminálové dropzóny.
  - Podpora dotyku (touch sensor 250 ms / 5 px), myši i klávesnice (`@dnd-kit`).
  - Minimálně 30 % věrohodných distraktorů v každé úloze (`-rf` vs `-r`, `>` vs `>>`, `grep -v` vs `grep`).
  - Sémantická validace (volné pořadí přepínačů `ls -l -a` == `ls -a -l`, ekvivalentní alternativy).
  - Stupňovité nápovědy (počet bloků → první blok → koncept → řešení).
  - Deterministický simulovaný výstup příkazu nad virtuálním datasetem.
  - Bezpečnostní prověrka (mikro-kvíz) u destruktivních příkazů (`rm -rf`, `mkfs`, `dd`).

- **Režim B — „Log Forge" (strukturalizace logu)**:
  - Sestavování analytické pipeline nad surovými logy (Apache access log, `auth.log`, `journalctl`, CSV).
  - **Živý náhled v reálném čase**: mezivýstup po každém bloku přepočítán pod 5 ms (< 50 ms pro 500 řádků).
  - Klientská in-memory implementace vybraných GNU coreutils: `cat, head, tail, grep, cut, awk, sort, uniq, tr, sed, wc, tee, jq, column`.
  - Vyhodnocení podle výsledku (ne podle doslovného textu příkazu).
  - Vizuální diff viewer (chybějící / přebývající řádky / nesprávné pořadí).

### 2. Mobilní UX & Přístupnost
- **Touch targety $\ge 48 \times 48\text{ px}$**, rozestupy $\ge 8\text{ px}$ (Material 3 / Android, WCAG AAA).
- **Palce-first zóna**: primární tlačítka ukotvená dole nad `env(safe-area-inset-bottom)`.
- **Haptika**: vibrační zpětná vazba při uchopení a položení bloku (`navigator.vibrate`).
- **Přístupnost pro barvoslepé**: barevné kódování kombinované s ikonami (příkaz: modrá + terminál, operátor: růžová + git commit, argument: zelená + dokument, přepínač: oranžová + vlajka).
- **Plná podpora klávesnice** (Space, šipky, Enter, Esc) a čteček obrazovky (ARIA live announcements).

### 3. Učitelský mód & Offline výsledky
- **Route `/teacher`**: promítnutí velkého QR kódu s přímým odkazem na sadu pro studenty.
- **In-browser editor**: možnost vložit vlastní JSON balík úloh, spustit test řešení a okamžitě hrát bez nutnosti deploye.
- **Offline handoff**: student na konci vygeneruje QR kód / textový kód se svými výsledky, který učitel naskenuje na svém zařízení a exportuje do souhrnného CSV pro klasifikaci.

---

## 📦 Obsahové balíky v základu

Aplikace obsahuje 9 kompletních balíků v češtině (umístěných v `public/content/`):
1. **Textové příkazy Linuxu** (`linux-text-tools.json`): 20 úloh (`cat, grep, cut, awk, sort, uniq, tr, sed, wc, tee`, přesměrování `>, >>, 2>&1`).
2. **Správa disků a FS** (`disk-management.json`): 12 úloh (`lsblk, fdisk, df, du, mount, umount, mkfs.ext4, blkid, parted, fstab`).
3. **Procesy a služby** (`processes-services.json`): 12 úloh (`ps aux, top, kill, kill -9, killall, systemctl, journalctl`).
4. **Práva a vlastnictví** (`permissions-ownership.json`): 12 úloh (`chmod 755/644/600, chmod u+x/g-w, chown, chgrp, umask`).
5. **Log Forge** (`log-forge.json`): 10 úloh analýzy logů a transformace dat.
6. **Firewall** – karta s výběrem varianty:
   - **UFW** (`firewall-ufw.json`): 14 úloh (`status verbose/numbered, default deny/allow, allow/deny portů a sítí, delete, sysctl ip_forward, before.rules`).
   - **firewalld + zóny** (`firewall-firewalld.json`): 16 úloh (`--get-zones, --change-interface, --add-service/port, --permanent + --reload, --runtime-to-permanent, --add-masquerade, --add-forward-port, --panic-on`).
   - **Windows** (`firewall-windows.json`): 13 úloh (`netsh advfirewall`, profily, `New/Get/Remove-NetFirewallRule`, `portproxy`).
   - **Srovnání** (`firewall-compare.json`): 10 úloh „přelož pravidlo“ mezi UFW, firewalld, netsh a PowerShellem.

   Validátor u PowerShellu bere pojmenované parametry (`-Name hodnota`) v libovolném pořadí a bez ohledu na velikost písmen, u `netsh` totéž pro argumenty `klíč=hodnota`.

---

## 🛠 Instalace a spuštění

### Požadavky
- Node.js 18+ (testováno na Node 20+)
- npm nebo pnpm

### Vývojový server
```bash
git clone <repo-url>
cd architekt
npm install
npm run dev
```
Aplikace poběží na `http://localhost:5173/`.

### Spuštění testů
```bash
npm test
```
Spustí Vitest testovací sadu (všech 55+ unit testů pokrývajících parser, validátor, shell emulátor a integritu všech 5 balíků).

### Produkční build
```bash
npm run build
```
Vytvoří optimalizovaný produkční bundle v adresáři `dist/` včetně offline service workeru (Workbox) s celkovou velikostí bundlu < 300 kB gzip.

---

## 🌐 Nasazení (Deploy)

Aplikace je čistě statická a nevyžaduje žádný serverový backend.

### GitHub Pages
1. V `package.json` nebo `vite.config.ts` nastavte `base: './'`.
2. Zkompilujte projekt: `npm run build`.
3. Nahrajte obsah složky `dist/` do větve `gh-pages` nebo nastavte GitHub Actions workflow.

### Netlify / Vercel
- **Build command**: `npm run build`
- **Publish directory**: `dist`
