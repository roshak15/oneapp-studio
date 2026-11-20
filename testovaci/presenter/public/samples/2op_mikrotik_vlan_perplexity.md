# Konfigurace MikroTik RouterOS: VLAN segmentace (802.1Q) a VLSM podsítě
Předmět: Počítačové sítě (2.Op)
Autor: Mgr. Filip Hanel

## Souhrn
Komplexní průvodce návrhem podnikové síťové infrastruktury s využitím směrovačů MikroTik RouterOS v7 [1]. Materiál pokrývá principy virtuálních lokálních sítí dle standardu IEEE 802.1Q [2], metodiku podsíťování s proměnnou délkou masky (VLSM) [3], mezinávrhové směrování (Inter-VLAN routing) [4] a konfiguraci hardwarově akcelerovaného bridge s filtrováním VLAN rámců [1, 5].

## Vzdělávací cíle
- Porozumět struktuře ethernetového rámce rozšířeného o 802.1Q tag a významu polí VID, PCP a TPID.
- Zvládnout matematický výpočet podsítí metodou VLSM a efektivní alokaci IP adresních rozsahů.
- Konfigurovat rozhraní bridge, VLAN subrozhraní a VLAN filtering v prostředí RouterOS v7 CLI i WinBox.
- Implementovat stavový firewall, maškarádu (src-nat / masquerade) a bezpečné mezinávrhové směrování.

## Principy VLAN segmentace a IEEE 802.1Q
Virtuální lokální sítě (VLAN) představují logické rozdělení jedné fyzické síťové infrastruktury do více nezávislých všesměrových (broadcast) domén [1]. Standard IEEE 802.1Q vkládá do standardního ethernetového rámce čtyřbajtový tag [2]:
- **TPID (Tag Protocol Identifier):** 16bitová hodnota 0x8100 indikující přítomnost 802.1Q hlavičky [2].
- **PCP (Priority Code Point):** 3 bity určující prioritu provozu (Class of Service / QoS) [2, 3].
- **DEI (Drop Eligible Indicator):** 1 bit označující rámce, které lze zahodit při přetížení sítě [2].
- **VID (VLAN Identifier):** 12bitový identifikátor umožňující adresovat až 4094 unikátních VLAN sítí [1, 4].

Rozhraní se dělí na přístupové (Access / Untagged) pro koncové stanice a páteřní (Trunk / Tagged) pro propojení mezi přepínači a směrovači [3, 5].

## Topologie sítě SPŠE: Inter-VLAN a MikroTik Bridge
Následující diagram znázorňuje topologii podnikové sítě s centrálním routerem MikroTik a dvěma oddělenými VLAN segmenty:

```mermaid
flowchart TD
    WAN((Internet / ISP)) -->|ether1 - DHCP Klient| R1[MikroTik CCR2004 / RouterOS v7]
    subgraph LAN [Lokalní sít SPSE - 802.1Q Bridge]
        R1 -->|Trunk ether2 802.1Q| SW1[Switch CRS326]
        SW1 -->|VLAN 10 - Access| PC_STUD[Ucebna zaku: 192.168.10.0/24]
        SW1 -->|VLAN 20 - Access| PC_ADM[Kancelare a vedeni: 192.168.20.0/26]
        SW1 -->|VLAN 99 - Tagged| MGMT[Sprava site: 10.0.99.0/28]
    end
```

## Návrh adresních rozsahů a VLSM plán
Pro optimální využití adresního prostoru sítě 192.168.0.0/22 byl aplikován návrh podsítí s proměnnou délkou masky (VLSM) [3]:

| Segment | VLAN ID | Síťový prefix | Rozsah použitelných IP | Výchozí brána | Počet hostů |
|---|---|---|---|---|---|
| Žákovské laboratoře | 10 | 192.168.10.0/24 | 192.168.10.1 – 192.168.10.254 | 192.168.10.1 | 254 |
| Administrativa a vedení | 20 | 192.168.20.0/26 | 192.168.20.1 – 192.168.20.62 | 192.168.20.1 | 62 |
| VoIP telefonie | 30 | 192.168.30.0/27 | 192.168.30.1 – 192.168.30.30 | 192.168.30.1 | 30 |
| Management infrastruktury | 99 | 10.0.99.0/28 | 10.0.99.1 – 10.0.99.14 | 10.0.99.1 | 14 |

## Praktická konfigurace v RouterOS v7 CLI
Pro správnou funkci hardwarové akcelerace (L2HW offloading) a izolace portů se v RouterOS v7 konfiguruje jednotný bridge s VLAN filteringem [1, 5]:

```bash
# Vytvoření L2 Bridge s vypnutým filteringem během přípravy
/interface bridge add name=bridge1 vlan-filtering=no

# Přiřazení fyzických ethernetových portů do bridge
/interface bridge port add bridge=bridge1 interface=ether2 pvid=1
/interface bridge port add bridge=bridge1 interface=ether3 pvid=10
/interface bridge port add bridge=bridge1 interface=ether4 pvid=20

# Definice členství ve VLAN tabulce bridge
/interface bridge vlan add bridge=bridge1 vlan-ids=10 tagged=bridge1,ether2 untagged=ether3
/interface bridge vlan add bridge=bridge1 vlan-ids=20 tagged=bridge1,ether2 untagged=ether4

# Vytvoření L3 rozhraní na routeru pro Inter-VLAN směrování
/interface vlan add name=vlan10-mgmt interface=bridge1 vlan-id=10
/interface vlan add name=vlan20-adm interface=bridge1 vlan-id=20

# Nastavení IP adres výchozích bran
/ip address add address=192.168.10.1/24 interface=vlan10-mgmt
/ip address add address=192.168.20.1/26 interface=vlan20-adm

# Aktivace bezpečného filtrování VLAN na bridge
/interface bridge set bridge1 vlan-filtering=yes
```

> [!WARNING]
> Před aktivací parametru `vlan-filtering=yes` se ujistěte, že máte přístup přes MAC WinBox nebo servisní port mimo bridge! V opačném případě dojde k okamžitému odpojení administrátora.

> [!TIP]
> Pro maximální propustnost na zařízeních Cloud Router Switch (CRS) vždy ověřte flag `H` (Hardware Offloaded) ve výstupu příkazu `/interface bridge port print`.

## Testové otázky k ověření znalostí
1. Jaká je výchozí IP adresa na portu ether1 nebo bridge u zařízení MikroTik s tovární konfigurací?
   - [ ] 192.168.1.1
   - [x] 192.168.88.1
   - [ ] 10.0.0.1
   - [ ] 172.16.0.1
   *Vysvětlení: RouterOS standardně přiřazuje výchozí IP adresu 192.168.88.1/24 rozhraní bridge.*

2. Které parametry se vkládají do ethernetového rámce podle standardu IEEE 802.1Q pro identifikaci virtuální sítě?
   - [x] TPID (Tag Protocol Identifier 0x8100)
   - [x] VID (VLAN Identifier o délce 12 bitů)
   - [x] PCP (Priority Code Point o délce 3 bity)
   - [ ] CRC (Cyclic Redundancy Check)

3. V režimu Bridge VLAN Filtering na systému RouterOS v7 se trunk porty konfigurují jako tagged rozhraní.
   - [x] Pravda
   - [ ] Nepravda

4. Napište RouterOS CLI příkaz pro zapnutí filtrování VLAN na rozhraní bridge.
Správně 4: /interface bridge set bridge1 vlan-filtering=yes

5. Popište princip fungování Router-on-a-Stick při mezinávrhovém směrování paketů mezi VLAN 10 a VLAN 20.

## Použité zdroje a reference
- MikroTik RouterOS v7 Documentation: Bridging and VLANs (https://help.mikrotik.com/docs/display/ROS/Bridging+and+VLANs)
- IEEE Standard for Local and Metropolitan Area Networks: Bridges and Bridged Networks (IEEE 802.1Q-2022)
- RFC 1918: Address Allocation for Private Internets (https://datatracker.ietf.org/doc/html/rfc1918)
- Cisco Networking Academy: CCNA Enterprise Networking, Security, and Automation
