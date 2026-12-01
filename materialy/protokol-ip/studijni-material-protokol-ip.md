# Studijní materiál: Protokol IP (Tahák síťaře — L3)

**Obor:** Informační technologie (2. ročník) · **Škola:** VOŠ a SPŠE Františka Křižíka · **Téma:** Síťová vrstva (L3), IPv4, IPv6, NAT/CGNAT, IANA/RIPE NCC, adresace podsítí.

---

## 1. L3 kompas: Proč potřebujeme IP adresu?

- **MAC adresa (vrstva L2 — Linková):** Fyzická adresa síťové karty (plochá, bez hierarchie). Slouží jen pro doručení rámce uvnitř jedné lokální sítě přes switch.
- **IP adresa (vrstva L3 — Síťová):** Logická adresa s hierarchií (*síť + host*). Umožňuje routerům směrovat pakety napříč celým internetem (pomocí brány a protokolu **ARP** v lokální síti).

### Anatomie IPv4 (32 bitů = 4 oktety po 8 bitech)

Každý oktet nabývá hodnot `0–255`. Celkový adresní prostor je $2^{32} \approx 4{,}3\text{ miliardy}$ adres.

| Bitová váha | `128` | `64` | `32` | `16` | `8` | `4` | `2` | `1` | Součet |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Příklad `192` | `1` | `1` | `0` | `0` | `0` | `0` | `0` | `0` | `128 + 64 = 192` |
| Příklad `168` | `1` | `0` | `1` | `0` | `1` | `0` | `0` | `0` | `128 + 32 + 8 = 168` |

---

## 2. Kartotéka rozsahů IPv4

| Kategorie | Rozsah (CIDR) | Rozsah adres | Použití v praxi |
|---|---|---|---|
| **Veřejná IP** | Vše mimo vyhrazené bloky | Globálně unikátní | Směrovatelná na internetu (např. `1.1.1.1`, `85.71.120.14`). |
| **Privátní IP (RFC 1918)** | `10.0.0.0/8` | `10.0.0.0 – 10.255.255.255` | Velké firemní a kampusové sítě. |
| **Privátní IP (RFC 1918)** | `172.16.0.0/12` | `172.16.0.0 – 172.31.255.255` | Střední sítě (**pozor:** `172.15.x.x` a `172.32.x.x` jsou veřejné!). |
| **Privátní IP (RFC 1918)** | `192.168.0.0/16` | `192.168.0.0 – 192.168.255.255` | Domácí routery, malé kanceláře, školní laby. |
| **Loopback (diagnostika)** | `127.0.0.0/8` | `127.0.0.1` (`localhost`) | Test vlastního TCP/IP zásobníku na lokálním počítači. |
| **APIPA (diagnostika)** | `169.254.0.0/16` | `169.254.0.1 – 169.254.255.254` | Nouzová adresa ve výpisu `ipconfig` / `ip addr`, když **selhalo DHCP**. |

---

## 3. Hierarchie přidělování IP, NAT/CGNAT a trend IPv6

### Kdo přiděluje veřejné IP adresy?
1. **IANA** *(pod **ICANN**)*: nejvyšší globální autorita pro IP adresy a porty.
2. **RIR (5 regionálních registrů):**
   - **RIPE NCC:** **Evropa (včetně ČR)**, Blízký východ, části střední Asie *(sídlo: Amsterdam)*
   - **ARIN** *(Severní Amerika)* · **APNIC** *(Asie a Pacifik)* · **LACNIC** *(Latinská Amerika)* · **AFRINIC** *(Afrika)*
3. **LIR / ISP:** lokální internetoví operátoři (O2, T-Mobile, Vodafone, regionální ISP), kteří získávají bloky od RIPE NCC.
4. **Koncový uživatel / firma:** dostane veřejnou IP (nebo blok) od svého ISP.

### NAT/PAT vs. CGNAT vs. Dual-Stack
- **NAT/PAT (Masquerade):** Router překládá privátní IP adresy a zdrojové porty více zařízení v LAN na **jednu veřejnou IPv4**. Prodloužil životnost IPv4, ale **nenahrazuje firewall** (blokování příchozích spojení je jen vedlejší efekt překladové tabulky).
- **CGNAT (100.64.0.0/10):** Druhá vrstva NAT u operátora. Domácí router dostane na WAN adresu `100.64.x.x` (nikoli veřejnou IP) → **nefunguje běžný port forwarding** (provoz vlastního herního či webového serveru z domova).
- **Trend & Dual-Stack:** Volné bloky IPv4 u RIPE NCC jsou vyčerpány. Budoucností je **IPv6**; během přechodu sítě provozují **Dual-Stack** (IPv4 i IPv6 souběžně).

---

## 4. Kuchařka adresace IPv4 podsítě (5 kroků)

### Převodní tabulka základních masek

| CIDR | Maska podsítě | Bity sítě (`1`) | Bity hosta (`n`) | Použitelné adresy ($2^n - 2$) |
|---|---|---:|---:|---:|
| `/8` | `255.0.0.0` | 8 | 24 | `16 777 214` |
| `/16` | `255.255.0.0` | 16 | 16 | `65 534` |
| `/24` | `255.255.255.0` | 24 | 8 | `254` |

### Postup výpočtu
1. **Urči hranici masky podsítě:** Jedničky (`1`) v masce označují síť, nuly (`0`) označují hosta.
2. **Network ID (adresa sítě):** Proveď **logický součin AND** (`IP AND Maska`, všechny bity hosta = `0`). *Nelze přiřadit PC.*
3. **Broadcast:** Všechny bity hosta nastav na `1` (poslední adresa v podsíti). *Nelze přiřadit PC.*
4. **Rozsah použitelných hostů:** Od `Network ID + 1` do `Broadcast - 1`. Celkový počet je $2^n - 2$.
5. **Default Gateway (výchozí brána):** IP adresa routeru (obvykle `.1`, tedy **1. použitelný host — router**, započítaný v $2^n - 2$). **Musí ležet ve stejné podsíti jako stanice!** Aktuální nastavení na stanici ověříš příkazem `ipconfig` (Windows) nebo `ip addr` (Linux).

> **Pozor na past `/16` vs. `/24`:** Adresa končící na `.0` nebo `.255` není automaticky síť ani broadcast! Například v síti `172.16.0.0/16` jsou adresy `172.16.4.255` i `172.16.12.0` **běžní platní hosté** (broadcast je až `172.16.255.255`).

---

## 5. Rychlokurz IPv6 (128 bitů)

- **Velikost:** 128 bitů ($2^{128} \approx 3{,}4 \times 10^{38}$ adres) — **hexadecimální zápis** v **8 skupinách po 4 znacích** oddělených dvojtečkou.
- **Pravidlo 1 (Úvodní nuly):** V každé skupině smaž **úvodní nuly** (`0db8` → `db8`, `0040` → `40`, `0000` → `0`). **Koncové nuly nikdy nemaž!** (`0040` ≠ `4`).
- **Pravidlo 2 (Komprese `::`):** Nejdelší souvislou řadu nulových skupin nahraď `::` — v celé adrese nejvýše **1×**! Při shodné délce dvou bloků nul se dle **RFC 5952** zkracuje první blok zleva.

**Ukázka:**
- Plný zápis: `2001:0db8:0000:0000:0000:ff00:0042:8329`
- Krok 1 (úvodní nuly): `2001:db8:0:0:0:ff00:42:8329`
- Krok 2 (komprese `::`): **`2001:db8::ff00:42:8329`**
