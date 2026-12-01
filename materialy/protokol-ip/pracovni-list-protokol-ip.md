# Pracovní list: Protokol IP — adresace, NAT, IPv6 a diagnostika

**Jméno a příjmení:** `_____________________________` | **Třída / Datum:** `____________` | **Hodnocení:** `____ / 50 b`  
**Cílová skupina:** 2. ročník SŠ IT (VOŠ a SPŠE Františka Křižíka) · **Dotace:** 2 × 45 min · **Cíle:** `C1`–`C8`

---

## Úloha 1: Rozcvička — třídění IPv4 a hierarchie přidělování (10 b)

### 1a) Roztřiď IPv4 adresy *(C2 · 6 b)*
Ke každé adrese napiš kategorii: **Veřejná IP**, **Privátní IP (RFC 1918)**, nebo **Diagnostická (Loopback / APIPA)**.

| # | IPv4 adresa | Kategorie | Poznámka (u privátní rozsah / u diagnostické účel) |
|---|---|---|---|
| 1 | `10.250.0.1` | | |
| 2 | `172.15.1.1` | | |
| 3 | `172.31.255.10` | | |
| 4 | `172.32.0.1` | | |
| 5 | `192.168.88.1` | | |
| 6 | `192.169.1.5` | | |
| 7 | `169.254.12.3` | | |
| 8 | `127.0.0.1` | | |

### 1b) Hierarchie přidělování veřejných IP *(C1 · 4 b)*
1. Doplň chybějící články řetězce pro českou firmu:  
   `[ ________ ]` (globální správa pod ICANN) → `[ __________ ]` (RIR pro Evropu/ČR) → `[ LIR / ISP ]` → `[ Koncová firma ]`
2. Přiřaď správný RIR ke kontinentu (`RIPE NCC`, `ARIN`, `APNIC`):
   - Evropa a ČR: `______________` | Severní Amerika: `______________` | Asie a Pacifik: `______________`

---

## Úloha 2: Laboratoř IPv6 a adresace IPv4 podsítí (20 b)

### 2a) Zkracování a rozbalování IPv6 *(C4 · 6 b)*
Dodrž pravidla mazání úvodních nul a maximálně jedné komprese `::` (dle RFC 5952). **Pozor na koncové nuly!**

1. **Zkrať:** `2001:0db8:0000:0000:0000:0040:0000:0001`  
   → `____________________________________________________`
2. **Zkrať:** `fe80:0000:0000:0000:020c:29ff:fe10:00a0`  
   → `____________________________________________________`
3. **Rozbal do plného 32znakového hexadecimálního zápisu:** `2001:db8:a::1:0:80`  
   → `____________________________________________________`

### 2b) Adresní tabulka podsítí IPv4 *(C5, C6 · 14 b)*
Pro každou zadanou adresu dopočítej parametry podsítě. **Pozor na masku `/16`!**

| Zadaná IP / CIDR | Maska podsítě | Network ID (adresa sítě) | Broadcast | 1. – poslední host | Počet hostů ($2^n - 2$) | Návrh Default GW |
|---|---|---|---|---|---|---|
| `192.168.50.100/24` | | | | | | |
| `10.0.0.5/8` | | | | | | |
| `172.16.4.255/16` | | | | | | |
| `192.168.12.0/16` | | | | | | |

- **Kontrolní otázka:** Jsou zadané adresy `172.16.4.255/16` a `192.168.12.0/16` platnými adresami hostů? **ANO / NE** — zdůvodni 1 větou:  
  `_________________________________________________________________________________________`

---

## Úloha 3: Mise „Síťový doktor“: diagnostika chyb (16 b)

U každého scénáře **urči příčinu problému**, **zdůvodni** ji a **navrhni platnou opravu** *(C7, C8 · 4 b za scénář)*.

### Scénář A: Kolize s hraniční adresou
Stanice dostala statickou konfiguraci: `IP: 192.168.15.255`, `Maska: 255.255.255.0`, `GW: 192.168.15.1`. Síť vůbec nefunguje.
- **Příčina:** `_____________________________________________________________________________`
- **Oprava:** `______________________________________________________________________________`

### Scénář B: Nedosažitelná brána
Výpis `ipconfig`: `IP: 192.168.10.25`, `Maska: 255.255.255.0`, `Default Gateway: 192.168.11.1`. Lokální tiskárna na `192.168.10.50` tiskne, ale internet nefunguje.
- **Příčina:** `_____________________________________________________________________________`
- **Oprava:** `______________________________________________________________________________`

### Scénář C: Nesoulad masek na jednom switchi
Na stejném switchi jsou dvě PC: **PC1** má `172.16.1.10/24` a **PC2** má `172.16.2.10/16`. Proč si mezi sebou přímo neodpoví na `ping`?
- **Příčina:** `_____________________________________________________________________________`
- **Oprava:** `______________________________________________________________________________`

### Scénář D: Past jménem CGNAT
Student chce doma spustit herní server. Na domácím routeru nastavil *port forwarding*, ale z internetu se nikdo nepřipojí. Na WAN rozhraní routeru vidí adresu `100.64.25.18`, zatímco web `mojeip.cz` ukazuje `85.71.120.14`.
- **Příčina:** `_____________________________________________________________________________`
- **Návrh řešení (alespoň 2 možnosti):** `_____________________________________________________`

---

## Formativní Exit Ticket (závěr 2. hodiny · 4 b)

1. Jaká je adresa sítě (Network ID) a broadcast pro `172.20.8.15/16`?  
   Network ID: `_________________` | Broadcast: `_________________`
2. Zkrať IPv6 adresu `2001:0db8:0000:0000:0010:0000:0000:0005`:  
   `_____________________________________________`
3. Co znamená, když v `ipconfig` vidíš adresu `169.254.44.12`?  
   `_____________________________________________________________________________`

---

# KLÍČ PRO UČITELE (bodování celkem 50 b + typické žákovské chyby)

**Souhrn hodnocení (50 b):** Úloha 1a = `6 b` (`0,75 b/položka`) · Úloha 1b = `4 b` (`1 b` za každou doplněnou část řetězce + `2 b` za trojici RIR) · Úloha 2a = `6 b` (`2 b/adresa`) · Úloha 2b = `14 b` (`3 b/řádek` + `2 b` kontrolní otázka) · Úloha 3 = `16 b` (`4 b/scénář`: `2 b` příčina + `2 b` oprava) · Exit Ticket = `4 b` (`Q1 = 2 b`, `Q2 = 1 b`, `Q3 = 1 b`).

### Úloha 1a: Třídění IPv4 *(6 b: 8 × 0,75 b = 0,25 b kategorie + 0,5 b rozsah/účel)*
1. `10.250.0.1` — **Privátní (RFC 1918, `10.0.0.0/8`)**.
2. `172.15.1.1` — **Veřejná**. *Typická chyba:* žáci mylně považují celý rozsah `172.x.x.x` za privátní; RFC 1918 začíná až `172.16.0.0`.
3. `172.31.255.10` — **Privátní (RFC 1918, `172.16.0.0/12`)** (horní hranice privátního rozsahu).
4. `172.32.0.1` — **Veřejná** (leží již těsně nad horní hranicí `172.31.255.255`).
5. `192.168.88.1` — **Privátní (RFC 1918, `192.168.0.0/16`)**.
6. `192.169.1.5` — **Veřejná**. *Typická chyba:* přehlédnutí `169` místo `168`.
7. `169.254.12.3` — **Diagnostická (APIPA, `169.254.0.0/16`)** (indikuje, že stanice nedostala adresu od DHCP serveru).
8. `127.0.0.1` — **Diagnostická (Loopback, `127.0.0.0/8`)** (test vlastního TCP/IP zásobníku, `localhost`).

### Úloha 1b: Hierarchie *(4 b: 1 b za IANA + 1 b za RIPE NCC v řetězci + 2 b za trojici RIR)*
- Řetězec: **IANA** *(1 b)* → **RIPE NCC** *(1 b)* → LIR / ISP → Koncová firma.
- Trojice RIR *(2 b)*: Evropa a ČR = **RIPE NCC**, Severní Amerika = **ARIN**, Asie a Pacifik = **APNIC**.

### Úloha 2a: IPv6 *(6 b: 3 × 2 b)*
1. **`2001:db8::40:0:1`** — *Zdůvodnění:* delší blok 3 nulových skupin se nahradí `::`, druhý blok zůstane `:0:`; `0040` → `40`. *Typická chyba:* použití `::` dvakrát nebo smazání koncové nuly (`40` → `4`).
2. **`fe80::20c:29ff:fe10:a0`** — *Zdůvodnění:* úvodní nuly smazány, koncová nula v `a0` zachována. *Typická chyba:* zkrácení `00a0` na `a`.
3. **`2001:0db8:000a:0000:0000:0001:0000:0080`** — *Zdůvodnění:* před `::` jsou 3 skupiny, za `::` jsou 3 skupiny, takže `::` doplní 2 nulové skupiny do celkových 8. *Typická chyba:* špatné spočítání počtu chybějících skupin.

### Úloha 2b: Adresní tabulka podsítí *(14 b: 4 × 3 b za řádek [0,5 b/pole] + 2 b kontrolní otázka)*

| Zadaná IP / CIDR | Maska | Network ID | Broadcast | 1. – poslední host | Počet hostů | Default GW (příklad) |
|---|---|---|---|---|---|---|
| `192.168.50.100/24` | `255.255.255.0` | `192.168.50.0` | `192.168.50.255` | `192.168.50.1 – .254` | `254` | `192.168.50.1` |
| `10.0.0.5/8` | `255.0.0.0` | `10.0.0.0` | `10.255.255.255` | `10.0.0.1 – 10.255.255.254` | `16 777 214` | `10.0.0.1` |
| `172.16.4.255/16` | `255.255.0.0` | `172.16.0.0` | `172.16.255.255` | `172.16.0.1 – 172.16.255.254` | `65 534` | `172.16.0.1` |
| `192.168.12.0/16` | `255.255.0.0` | `192.168.0.0` | `192.168.255.255` | `192.168.0.1 – 192.168.255.254` | `65 534` | `192.168.0.1` |

- **Kontrolní otázka *(2 b)*:** **ANO.** U masky `/16` jsou hostové oba poslední oktety, takže `.4.255` ani `.12.0` nejsou hraniční adresy sítě. *Typická chyba:* žák si splete `/16` s `/24` a označí `.255` za broadcast.

### Úloha 3: „Síťový doktor“ *(16 b: 4 × 4 b = 2 b příčina + 2 b oprava)*
- **Scénář A:** Adresa `192.168.15.255` je při masce `/24` **broadcastová adresa** podsítě, nelze ji přiřadit hostovi. *Oprava:* nastavit platnou adresu z rozsahu `192.168.15.2 – 192.168.15.254` (např. `192.168.15.20`).
- **Scénář B:** Default Gateway `192.168.11.1` leží v **jiné podsíti** než PC (`192.168.10.0/24`), proto PC nemůže bráně poslat rámec přes L2 (lokální tiskárna v `.10.0/24` však funguje přímo přes switch). *Oprava:* nastavit platnou GW v podsíti PC, např. `192.168.10.1`. *Typická chyba:* snaha nastavit jako GW veřejnou IP typu `8.8.8.8`.
- **Scénář C:** PC2 (`/16`) si myslí, že PC1 je ve stejné síti `172.16.0.0/16` a posílá dotaz přímo (ARP), ale PC1 (`/24`) vidí `172.16.2.10` jako **jinou síť** a odpověď směruje na svou Default Gateway (která ji buď nemá, nebo ji zahodí). *Oprava:* sjednotit masky (buď obě `/16`, nebo přesunout obě PC do stejné `/24` podsítě, např. `172.16.1.10/24` a `172.16.1.20/24`).
- **Scénář D:** Rozsah `100.64.0.0/10` na WAN rozhraní prokazuje **CGNAT** u operátora (dvojitý NAT): příchozí spojení z internetu končí na routeru ISP a nikdy nedorazí k domácímu routeru. *Řešení:* 1) objednat u ISP veřejnou IPv4 adresu, 2) provozovat službu přes **IPv6 (Dual-Stack)**, 3) použít reverzní tunel / VPN (např. WireGuard/Tailscale/Cloudflare Tunnel).

### Exit Ticket: Klíč *(4 b: Q1 = 2 b [1 b Network ID + 1 b Broadcast], Q2 = 1 b, Q3 = 1 b)*
1. Network ID: **`172.20.0.0`** | Broadcast: **`172.20.255.255`** *(2 b)*.
2. **`2001:db8::10:0:0:5`** *(preferováno dle RFC 5952)* i **`2001:db8:0:0:10::5`** *(rovněž technicky platné při základních pravidlech)* *(1 b)*.
3. **APIPA** (`169.254.0.0/16`): stanice nedostala IP konfiguraci od DHCP serveru (chyba DHCP / kabelu / VLAN) a přidělila si nouzovou lokální adresu *(1 b)*.
