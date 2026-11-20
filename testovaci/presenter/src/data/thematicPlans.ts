/**
 * Tématické plány učiva — 2., 3. a 4. ročník
 * Předmět: OPERAČNÍ SYSTÉMY A POČÍTAČOVÉ SÍTĚ
 * VOŠ a SPŠE Františka Křižíka, Praha 1, Na Příkopě 16
 * Školní rok 2026/2027
 * Zpracoval: Mgr. Filip Hanel, Bc. Adam Ryba, Ing. Zbyněk Suchý
 */

export interface SyllabusItem {
  id: string;
  grade: 2 | 3 | 4;
  period: string;
  hours: number;
  unit: string;
  topics: string[];
}

export const SYLLABUS_GRADE_2: SyllabusItem[] = [
  {
    id: 'g2-1',
    grade: 2,
    period: 'Září (3 týdny)',
    hours: 6,
    unit: 'Úvod do sítí',
    topics: [
      'Počítačová síť (definice, funkce, přepojování paketů a okruhů)',
      'Geografické dělení sítí (LAN, MAN, WAN)',
      'Internet (DARPA, služby a funkce, VPS, Cloud server, Webhosting)',
      'Topologie sítí (logická a fyzická, BUS, RING, STAR, MESH)',
    ],
  },
  {
    id: 'g2-2',
    grade: 2,
    period: 'Říjen (4 týdny)',
    hours: 8,
    unit: 'Základy síťové komunikace',
    topics: [
      'Síťové modely komunikace (standardizace sítí, vrstevnatý model)',
      'Architektura Klient-Server',
      'RM ISO/OSI a implementace aktivních prvků sítě',
      'Architektura TCP/IP a protokoly',
    ],
  },
  {
    id: 'g2-3',
    grade: 2,
    period: 'Listopad (4 týdny)',
    hours: 8,
    unit: 'Adresace v síti',
    topics: [
      'Adresování (IP a MAC adresa)',
      'Veřejné a privátní adresy, RIPE NCC, IANA',
      'Maska a broadcast sítě',
    ],
  },
  {
    id: 'g2-4',
    grade: 2,
    period: 'Prosinec (3 týdny)',
    hours: 6,
    unit: 'Vytváření podsítí a principy směrování',
    topics: [
      'Vytváření podsítí (VLSM, CIDR)',
      'Principy směrování (statické, dynamické)',
    ],
  },
  {
    id: 'g2-5',
    grade: 2,
    period: 'Leden (4 týdny)',
    hours: 8,
    unit: 'SOHO routery, drátové a bezdrátové sítě',
    topics: [
      'SOHO router TP-Link: konfigurace domácí sítě (DHCP, Access list, WiFi)',
      'Módy routeru (AP/WiFi, WISP, extender)',
      'Ethernet (generace, ethernetový rámec, CSMA/CD, pasivní prvky sítí)',
      'WiFi (generace, autentizace a autorizace, zabezpečení, CSMA/CA)',
      'Bluetooth (generace, architektura, párování, profily, třídy)',
      'IoT sítě (Zigbee, Thread, NB-IoT, WiFi, LoRa aj.)',
    ],
  },
  {
    id: 'g2-6',
    grade: 2,
    period: 'Únor (3 týdny)',
    hours: 6,
    unit: 'Podnikový router MikroTik',
    topics: [
      'Představení MikroTiku, správa licence, připojení (SSH, Telnet, WinBox, WebFig)',
      'Prostředí RouterOS (správa uživatelů, balíčky, zálohování a aktualizace firmwaru)',
      'Nastavení služeb v RouterOS (rozhraní, bridge, DHCP, QoS, WiFi, NAT, FW)',
      'Konfigurace sítě s MikroTikem',
    ],
  },
  {
    id: 'g2-7',
    grade: 2,
    period: 'Březen (4 týdny)',
    hours: 8,
    unit: 'Routování a NAT',
    topics: [
      'Statické a dynamické routování, port forwarding, NAT',
      'Routování na MikroTiku',
    ],
  },
  {
    id: 'g2-8',
    grade: 2,
    period: 'Duben (4 týdny)',
    hours: 8,
    unit: 'SDN řešení (Ubiquiti, Omada, Capsman MikroTik)',
    topics: [
      'Představení a konfigurace UniFi',
      'Ukázka SDN Omada',
      'Představení a konfigurace Capsman MikroTik',
    ],
  },
  {
    id: 'g2-9',
    grade: 2,
    period: 'Květen (3 týdny)',
    hours: 6,
    unit: 'Cisco Packet Tracer (PT)',
    topics: [
      'Představení Cisco PT (Ovládací panel a jeho prvky, logical, physical mód)',
      'Konfigurace sítě v Cisco Packet Traceru',
    ],
  },
  {
    id: 'g2-10',
    grade: 2,
    period: 'Červen (2 týdny)',
    hours: 4,
    unit: 'Obhajoba závěrečných prací a souhrn 2. ročníku',
    topics: [
      'Obhajoba závěrečných síťových prací',
      'Praktické ověření konfigurace sítí',
    ],
  },
];

export const SYLLABUS_GRADE_3: SyllabusItem[] = [
  {
    id: 'g3-1',
    grade: 3,
    period: 'Září (3 týdny)',
    hours: 6,
    unit: 'Základy OS',
    topics: [
      'Základní pojmy a blokové schéma OS',
      'Souborové systémy Windows a Linux',
      'Diskové oddíly pod MBR a GPT a nástroje pro jejich editaci',
    ],
  },
  {
    id: 'g3-2',
    grade: 3,
    period: 'Říjen (4 týdny)',
    hours: 8,
    unit: 'Historie a vývoj OS',
    topics: [
      'Historie a vývoj OS Windows, UNIX, Linux',
      'Edice a distribuce',
      'Instalace, konfigurace a správa ovladačů OS Windows',
    ],
  },
  {
    id: 'g3-3',
    grade: 3,
    period: 'Listopad (4 týdny)',
    hours: 8,
    unit: 'Porovnání OS Windows a Linuxu (1. část)',
    topics: [
      'Instalace Linuxu ve VM, WSL2',
      'Adresářová struktura Windowsu a Linuxu',
    ],
  },
  {
    id: 'g3-4',
    grade: 3,
    period: 'Prosinec (3 týdny)',
    hours: 6,
    unit: 'Porovnání OS Windows a Linuxu (2. část)',
    topics: [
      'Příkazový řádek, syntaxe, skripty',
      'Instalace SW (.exe, .msi, repozitář, balíčkovací manager pod Linuxem), systemd',
    ],
  },
  {
    id: 'g3-5',
    grade: 3,
    period: 'Leden (4 týdny)',
    hours: 8,
    unit: 'Správa OS a nastavení sítě Windows a Linux',
    topics: [
      'Opakování IP',
      'Nastavení sítě, základy sdílení souborů a tiskáren',
      'Registry, konzola pro správu (MMC), moduly Snap-in, plánování úloh',
    ],
  },
  {
    id: 'g3-6',
    grade: 3,
    period: 'Únor (3 týdny)',
    hours: 6,
    unit: 'Rozšířená správa OS Windows a Linux (1. část)',
    topics: [
      'Správa uživatelů a skupin, atributy souborů',
    ],
  },
  {
    id: 'g3-7',
    grade: 3,
    period: 'Březen (4 týdny)',
    hours: 8,
    unit: 'Rozšířená správa OS Windows a Linux (2. část)',
    topics: [
      'Práva uživatelů a skupin k souborům a adresářům',
      'GUI balíky pod Linuxem',
    ],
  },
  {
    id: 'g3-8',
    grade: 3,
    period: 'Duben (4 týdny)',
    hours: 8,
    unit: 'Správa VM VMware a Hyper-V',
    topics: [
      'Účel virtualizace a druhy virtualizace',
      'Hypervisory (Type 1 vs Type 2)',
      'Správa sítě ve VM',
      'Zálohování a přenášení VM',
    ],
  },
  {
    id: 'g3-9',
    grade: 3,
    period: 'Květen (3 týdny)',
    hours: 6,
    unit: 'Zásady údržby systému',
    topics: [
      'Chování uživatelů a metody zálohování',
      'Klonování po síti a disků',
      'Zálohování dat a obrazy souborových systémů',
    ],
  },
  {
    id: 'g3-10',
    grade: 3,
    period: 'Červen (2 týdny)',
    hours: 4,
    unit: 'Opakování a souhrn 3. ročníku',
    topics: [
      'Souhrnné opakování probírané látky',
      'Praktické úlohy z celého školního roku',
    ],
  },
];

export const SYLLABUS_GRADE_4: SyllabusItem[] = [
  {
    id: 'g4-1',
    grade: 4,
    period: 'Září (3 týdny)',
    hours: 9,
    unit: 'Správa Windows Server',
    topics: [
      'Licence a edice Windows Serveru',
      'Instalace Windows Serveru',
      'Serverové role',
      'DHCP, DNS na Windows Serveru',
    ],
  },
  {
    id: 'g4-2',
    grade: 4,
    period: 'Říjen (4 týdny)',
    hours: 12,
    unit: 'Správa Windows Active Directory & Opakování Linuxu',
    topics: [
      'Základní pojmy AD DS, doména, strom, les',
      'Organizační jednotky (OU), uživatelské účty a skupiny',
      'Zásady skupiny (GPO)',
      'Opakování Linuxu: instalace OS, SW, adresářová struktura, správa disků, systemd',
    ],
  },
  {
    id: 'g4-3',
    grade: 4,
    period: 'Listopad (4 týdny)',
    hours: 12,
    unit: 'Admin centra, pokročilý Linux a kontejnerizace',
    topics: [
      'Windows Admin Center (WAC)',
      'Cockpit pro Linux',
      'DHCP a DNS server pod Linuxem',
      'Kontejnerizace (Docker, podman) a správa kontejnerů',
      'Nextcloud a jeho správa',
    ],
  },
  {
    id: 'g4-4',
    grade: 4,
    period: 'Prosinec (3 týdny)',
    hours: 9,
    unit: 'Vzdálená správa a zabezpečení',
    topics: [
      'Opakování IP, síťová nastavení, firewall',
      'RDP, VNC',
      'OpenSSH a autentizace pomocí SSH klíčů / certifikátů',
    ],
  },
  {
    id: 'g4-5',
    grade: 4,
    period: 'Leden (4 týdny)',
    hours: 12,
    unit: 'Server a klienti, síťové služby',
    topics: [
      'HTTP web server a virtuální hosty (Apache, Nginx)',
      'Zabezpečený přenos souborů SFTP, SCP, FTPS',
      'Mailové služby (SMTP, IMAP, POP3)',
      'Sdílení souborů v Linuxu NFS a Samba',
      'SMB a sdílení ve Windows',
    ],
  },
  {
    id: 'g4-6',
    grade: 4,
    period: 'Únor (3 týdny)',
    hours: 9,
    unit: 'Návrh sítě a Hypervisor Proxmox VE / KVM',
    topics: [
      'Návrh a konfigurace sítě',
      'Hypervisor Proxmox VE / KVM',
      'Tvorba virtuálních strojů a kontejnerů, práce s obrazy',
      'Síťování a VLANy v hypervisorech',
    ],
  },
  {
    id: 'g4-7',
    grade: 4,
    period: 'Březen (4 týdny)',
    hours: 12,
    unit: 'Další operační systémy a specializovaná řešení',
    topics: [
      'macOS (architektura, správa, integrace)',
      'Raspberry Pi OS (ARM), Synology DSM (NAS)',
      'Komplexní srovnání OS Windows, UNIX a Linux',
    ],
  },
  {
    id: 'g4-8',
    grade: 4,
    period: 'Duben (4 týdny)',
    hours: 12,
    unit: 'Příprava a opakování k maturitě',
    topics: [
      'Opakování zkušebních okruhů k ústní maturitní zkoušce',
      'Praktické laboratorní simulace a komplexní úlohy',
    ],
  },
];
