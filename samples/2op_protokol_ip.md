# Protokol IP — základy síťové vrstvy (L3)

**Rozsah:** 2 × 45 minut · **Ročník:** 2. ročník SŠ IT (VOŠ a SPŠE Františka Křižíka) · **Oblast:** Počítačové sítě (`net`) · **Cíle:** `C1`–`C8` (IPv4/IPv6, RFC 1918, IANA/RIPE NCC, NAT/CGNAT, maska podsítě, Network ID, Broadcast, Default Gateway, diagnostika `ipconfig` / `ip addr`).

---

## 1. Dvě tváře tvé IP adresy

```text
[ Mobil na Wi-Fi: 192.168.1.42 ] ---> [ Domácí router ] ---> ( Internet ) ---> [ Web vidí: 85.71.120.14 ]
```

- **Otázka:** Proč má telefon v domácí síti jinou IP adresu, než jakou vidí web na internetu?

Poznámka učitele: Aktivace na začátek 1. hodiny (2 min). Nechte žáky nejprve tipovat (Wi-Fi router přepisuje adresu, veřejná vs. soukromá adresa) a navažte tématem vrstvy L3.

---

## 2. Vrstva L3: Proč MAC adresa nestačí?

| Kritérium | MAC adresa (vrstva L2) | IP adresa (vrstva L3) |
|---|---|---|
| **Typ adresy** | Fyzická (výrobce síťové karty) | Logická (správce / DHCP) |
| **Dosah** | Lokální síť (switch) | Globální směrování (routery) |
| **Struktura** | Plochá (bez hierarchie) | Hierarchická (síť + host) |

Poznámka učitele: Zdůrazněte rozdíl mezi přepínáním na L2 (switch zná jen MAC v jedné LAN) a směrováním na L3 (router čte cílovou síť v IP adrese).

---

## 3. Anatomie IPv4 adresy (32 bitů)

```text
Oktet 1 (8 b) . Oktet 2 (8 b) . Oktet 3 (8 b) . Oktet 4 (8 b)  =  32 bitů
     192      .      168      .       10      .       45

Bitová váha 1 oktetu:  128 | 64 | 32 | 16 | 8 | 4 | 2 | 1
192 binárně:             1 |  1 |  0 |  0 | 0 | 0 | 0 | 0   (128 + 64 = 192)
```

- **4 oktety** po 8 bitech (`0–255`), celkem $2^{32} \approx 4{,}3\text{ miliardy}$ adres.

Poznámka učitele: Záměrně ještě nerozlišujte síťovou a hostovou část — to přijde až s maskou podsítě v 2. bloku. Zopakujte rychlý převod dekadika → binár pomocí bitových vah.

---

## 4. Veřejné vs. privátní adresy (RFC 1918)

| Typ adresy | Rozsah (CIDR) | Význam v praxi |
|---|---|---|
| **Veřejná IP** | Mimo rezervované bloky | Unikátní a směrovatelná na internetu. |
| **Privátní IP (RFC 1918)** | `10.0.0.0/8` | Velké firemní sítě (`10.x.x.x`). |
| **Privátní IP (RFC 1918)** | `172.16.0.0/12` | Střední sítě (jen `172.16` až `172.31`!). |
| **Privátní IP (RFC 1918)** | `192.168.0.0/16` | Domácnosti a malé LAN. |

- **Diagnostika:** `Loopback (127.0.0.0/8)` = `localhost` · `APIPA (169.254.0.0/16)` = selhalo DHCP.

Poznámka učitele: Rychlé hlasování ve třídě (30 s): „Je 172.32.0.1 privátní, nebo veřejná?“ Upozorněte, že 172.15.x.x i 172.32.x.x jsou už veřejné adresy.

---

## 5. Hierarchie přidělování IP adres

```text
[ IANA (globální správa pod ICANN) ]
                │
   ┌────────────┼────────────┬────────────┬────────────┐
   ▼            ▼            ▼            ▼            ▼
[RIPE NCC]   [ARIN]      [APNIC]     [LACNIC]     [AFRINIC]
 Evropa/ČR   S. Amerika  Asie/Pacif. Lat. Am.     Afrika
   │
   ▼
[ LIR / ISP (O2, T-Mobile, Vodafone, lokální ISP) ]
   │
   ▼
[ Koncová firma / Domácnost ]
```

- **5 regionálních registrů (RIR):** pro Evropu a ČR přiděluje bloky **RIPE NCC** (Amsterdam).

Poznámka učitele: Vysvětlete kaskádu IANA (pod ICANN) → RIR → LIR / ISP → koncový zákazník. Žáci si často pletou IANA (globální) a RIPE NCC (regionální pro Evropu).

---

## 6. Vyčerpání IPv4, NAT/PAT a past CGNAT

```text
LAN (192.168.1.10 / .11) ─► [ Domácí NAT/PAT (Masquerade) ]
                              ├── Běžný ISP ─► WAN: 85.71.120.14 (veřejná IP)   ─► Internet (port forwarding OK)
                              └── CGNAT ISP ─► WAN: 100.64.x.x (100.64.0.0/10)  ─► [ CGNAT ISP ] ─► sdílená veřejná IP
```

- **NAT/PAT (Masquerade):** desítky privátních zařízení sdílí 1 veřejnou IP díky překladu portů.
- **CGNAT (100.64.0.0/10):** druhý NAT u operátora blokuje příchozí *port forwarding*.
- **Pozor:** NAT šetří adresy, sám o sobě **není firewall**.

Poznámka učitele: Párová aktivita (60 s): Vysvětli sousedovi rozdíl mezi běžným NAT/PAT a CGNAT. Zdůrazněte, že u CGNAT nemá domácí router na WAN rozhraní veřejnou IP, ale adresu z rozsahu 100.64.0.0/10.

---

## 7. IPv6: 128 bitů a éra Dual-Stack

```text
IPv4:  32 bitů  →  ~4,3 × 10^9 adres   (volné bloky vyčerpány)
IPv6: 128 bitů  →  ~3,4 × 10^38 adres  (8 × 16bit skupin, hexadecimální zápis)

Ukázka: 2001:0db8:0000:0000:0000:ff00:0042:8329
```

- **Dual-Stack:** souběžný běh **IPv4 i IPv6** zajišťuje plynulý přechod bez výpadků.

Poznámka učitele: Ukažte, že IPv6 ruší nutnost NAT pro nedostatek adres — každé zařízení může mít vlastní globálně směrovatelnou adresu.

---

## 8. Jak číst a zkracovat IPv6 adresu

```text
Plná adresa:       2001:0db8:0000:0000:0000:ff00:0042:8329
1) Úvodní nuly:    2001:db8:0:0:0:ff00:42:8329
2) Komprese :::    2001:db8::ff00:42:8329
```

- **Úvodní nuly:** v každé skupině vynech nuly na začátku (`0042` → `42`). **Koncové nuly nikdy nemaž!**
- **Komprese `::`:** nejdelší souvislou řadu nul nahraď `::` — nejvýše **1×** (při shodě dle **RFC 5952** první zleva).

Poznámka učitele: V prezentaci použijte krokové odkrývání (klávesa R). Nechte studenty nejdřív odstranit úvodní nuly a zkontrolujte klasickou chybu smazání koncové nuly (např. 0040 → 40, ne 4).

---

## 9. Maska podsítě: Síť vs. Host

| CIDR | Desítková maska | Bity sítě (`1`) | Bity hosta (`0`) |
|---|---|---|---|
| `/8` | `255.0.0.0` | 8 bitů | 24 bitů |
| `/16` | `255.255.0.0` | 16 bitů | 16 bitů |
| `/24` | `255.255.255.0` | 24 bitů | 8 bitů |

```text
IP:    192.168.10.45   → 11000000.10101000.00001010 | 00101101
Maska: 255.255.255.0   → 11111111.11111111.11111111 | 00000000
                         └────── ČÁST SÍTĚ (1) ─────┘ └─ HOST (0) ─┘
```

Poznámka učitele: Začátek 2. vyučovací hodiny. Zdůrazněte, že samotná IP adresa bez masky nestačí — teprve maska určuje hranici mezi sítí a hostem.

---

## 10. Logický součin AND: Jak PC pozná svou síť

```text
IP adresa:    192.168.10.45   →  11000000.10101000.00001010.00101101
Maska (/24):  255.255.255.0   →  11111111.11111111.11111111.00000000
-------------------------------------------------------------------- (AND)
Network ID:   192.168.10.0    →  11000000.10101000.00001010.00000000
```

- **Pravidlo:** `x AND 1 = x` (síťová část zůstává) · `x AND 0 = 0` (hostová část se nuluje → **Network ID (adresa sítě)**).

Poznámka učitele: V HTML použijte krokové odkrývání (klávesa R) pro výsledek logického součinu AND. Studenti si ověří, proč 1 AND 1 = 1 a 1 AND 0 = 0.

---

## 11. 4 kritické adresy každé podsítě

```text
Síť 192.168.10.0/24  (n = 8 bitů hosta → 2^8 - 2 = 254 použitelných hostů)

[.0]            [.1]                          [.2 ........... .254]       [.255]
Network ID      Default Gateway               Ostatní použitelní hosté    Broadcast
(nelze použít)  (1. použitelný host — router) (PC, servery, tiskárny)     (nelze použít)
```

- **Network ID / Broadcast:** krajní adresy podsítě nelze přiřadit zařízení.
- **Počet použitelných adres:** $2^n - 2$ (Default Gateway `.1` je započítán v rozsahu `254`).

Poznámka učitele: Aktivně předcházejte miskoncepci „2^n - 3“! Zdůrazněte, že Default Gateway (zde .1) je normální použitelný host přidělený rozhraní routeru, takže se od 2^n odečítá vždy jen 2 (Network ID a Broadcast).

---

## 12. Pozor na past `/16` vs. `/24`!

| Parametr | `192.168.5.42/24` | `172.16.5.255/16` |
|---|---|---|
| **Maska podsítě** | `255.255.255.0` | `255.255.0.0` |
| **Network ID** | `192.168.5.0` | `172.16.0.0` |
| **Broadcast** | `192.168.5.255` | `172.16.255.255` |
| **Stav adresy** | Platný host | **Platný host!** (`.255` není broadcast) |

- **Závěr:** O tom, co je síť a broadcast, rozhoduje **maska podsítě**, ne tečka před `.255` nebo `.0`.

Poznámka učitele: Krátká diskuze před prací s pracovním listem. Připravuje přímo na Úlohu 2b (172.16.4.255/16 a 192.168.12.0/16).

---

## 13. Default Gateway: Kdy voláme router?

```text
Cílová IP ──► [ Porovnej síť přes IP AND Maska ]
                      │
          ┌───────────┴───────────┐
      Stejná síť              Jiná síť
          ▼                       ▼
   Přímo přes switch       Na Default Gateway
   (ARP → MAC adresa)      (router ve STEJNÉ podsíti)
```

- **Podmínka:** **Default Gateway (výchozí brána)** musí ležet ve **stejné podsíti** jako stanice.

Poznámka učitele: Vysvětlete roli ARP: pokud je cíl v jiné síti, PC neposílá ARP dotaz na vzdálený server, ale na MAC adresu své Default Gateway.

---

## 14. Dílna „Síťový doktor“ & Exit Ticket

```text
Ethernet adapter Ethernet0 (ipconfig / ip addr):
   IPv4 Address. . . . . . . . . . . : 192.168.50.25
   Subnet Mask . . . . . . . . . . . : 255.255.255.0
   Default Gateway . . . . . . . . . : 192.168.51.1
```

1. **Najdi chybu** v rozcvičkovém výpisu (pak Úloha 2b a 3 v pracovním listu).
2. **Zdůvodni**, proč lokální tiskárna v `.50.0/24` funguje a internet ne.
3. **Navrhni opravu** a dokonči závěrečný **Exit Ticket**.

Poznámka učitele: Rozcvičkový příklad záměrně používá jinou síť (192.168.50.0/24), aby neprozradil Úlohu 3 Scénář B (192.168.10.0/24). V HTML prezentaci odkryjte diagnózu klávesou R až poté, co chybu studenti sami najdou: brána 192.168.51.1 leží mimo podsíť 192.168.50.0/24, oprava např. 192.168.50.1.
