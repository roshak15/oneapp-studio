/**
 * Maturitní témata ústní zkoušky — Operační systémy a počítačové sítě
 * VOŠ a SPŠE Františka Křižíka, Praha 1, Na Příkopě 16
 * Školní rok 2025/26, třídy 4C a 4D
 *
 * Zdroj: oficiální seznam maturitních témat (matop-2.pdf).
 * Tenhle seznam je jediné místo, kde se okruhy definují — generátor promptů,
 * návrhář testů i výpisky se na něj napojují, aby všechny materiály nesly
 * stejné číslo okruhu.
 */

export type MaturitaArea = 'os' | 'site' | 'hw';

export interface MaturitaTopic {
  /** Číslo okruhu podle oficiálního seznamu (1–25). */
  number: number;
  /** Celý oficiální text okruhu. */
  title: string;
  /** Krátký název pro štítky a nadpisy. */
  short: string;
  area: MaturitaArea;
}

export const MATURITA_AREA_LABEL: Record<MaturitaArea, string> = {
  os: 'Operační systémy',
  site: 'Počítačové sítě',
  hw: 'Hardware a periferie',
};

export const MATURITA_SUBJECT = 'Operační systémy a počítačové sítě';
export const MATURITA_SCHOOL_YEAR = '2025/26';
export const MATURITA_CLASSES = '4C, 4D';

export const MATURITA_TOPICS: MaturitaTopic[] = [
  {
    number: 1,
    short: 'Funkce a struktura OS',
    area: 'os',
    title:
      'Funkce a struktura operačního systému, blokové schéma OS Windows a Unix, verze Windows, distribuce Linuxu',
  },
  {
    number: 2,
    short: 'Diskové oddíly a souborové systémy',
    area: 'os',
    title:
      'Diskové oddíly, fyzická a logická struktura disku, souborové systémy',
  },
  {
    number: 3,
    short: 'Počítačová síť a topologie',
    area: 'site',
    title:
      'Pojem počítačová síť, topologie sítí, LAN / MAN / WAN / Internet, výpočetní modely',
  },
  {
    number: 4,
    short: 'ISO/OSI, TCP/IP a Ethernet',
    area: 'site',
    title:
      'Základy síťové komunikace, modely ISO/OSI a TCP/IP, protokoly, ethernet / fastethernet / gigabitethernet, 802.11 WIFI, bluetooth',
  },
  {
    number: 5,
    short: 'Adresace v síti',
    area: 'site',
    title:
      'Adresace v síti — hardwarová adresa, IPv4, třídy adres, maska sítě, podsítě, veřejné a soukromé IP adresy, překlad adres',
  },
  {
    number: 6,
    short: 'BIOS a start počítače',
    area: 'os',
    title:
      'BIOS a jeho nastavení, start počítače, zavádění operačního systému, služby na pozadí',
  },
  {
    number: 7,
    short: 'Adresářová struktura',
    area: 'os',
    title: 'Adresářová struktura Windows a Unix, srovnání',
  },
  {
    number: 8,
    short: 'Instalace OS a software',
    area: 'os',
    title:
      'Instalace Windows, ovladače hardware, instalace Linuxu a software, balíčkovací systémy',
  },
  {
    number: 9,
    short: 'Správa systémů Windows',
    area: 'os',
    title:
      'Správa systémů Windows — registry, konzola pro správu, Snap-in, plánování úloh',
  },
  {
    number: 10,
    short: 'Příkazový řádek a skripty',
    area: 'os',
    title:
      'Příkazový řádek Windows, příkazy linuxového shellu, dávkové soubory',
  },
  {
    number: 11,
    short: 'Windows Server a ADDS',
    area: 'os',
    title: 'Windows server — role serveru, Active Directory Domain Services',
  },
  {
    number: 12,
    short: 'Sdílení souborů a tiskáren',
    area: 'site',
    title:
      'Nastavení sítě a sdílení souborů, tiskáren a síťových připojení pod Windows',
  },
  {
    number: 13,
    short: 'Uživatelé, skupiny a práva',
    area: 'os',
    title:
      'Uživatelé a skupiny, práva k souborům a adresářům, srovnání Windows a Linux',
  },
  {
    number: 14,
    short: 'Síťové služby',
    area: 'site',
    title:
      'Síťové služby (server a klient) — ftp, http, https, ssh, smb, smtp, pop3, imap',
  },
  {
    number: 15,
    short: 'Vzdálená správa',
    area: 'site',
    title:
      'Vzdálená správa počítače a serveru, komunikace mezi Windows a Unix',
  },
  {
    number: 16,
    short: 'Virtualizace a zálohování',
    area: 'os',
    title:
      'Virtualizace, zálohování systému a dat, obrazy souborových systémů',
  },
  {
    number: 17,
    short: 'Konfigurace sestavy',
    area: 'hw',
    title: 'Konfigurace sestavy podle účelu použití',
  },
  {
    number: 18,
    short: 'Historie a schéma počítače',
    area: 'hw',
    title:
      'Historie počítačů, schéma počítače (von Neumann, Harvard), číselné soustavy, bit, byte, ASCII, Unicode',
  },
  {
    number: 19,
    short: 'Paměti v PC',
    area: 'hw',
    title: 'Paměti v PC, polovodičové paměti',
  },
  {
    number: 20,
    short: 'HDD, SSD a disková pole',
    area: 'hw',
    title:
      'HDD — princip, parametry, mechanika, připojení; SSD; disková pole',
  },
  {
    number: 21,
    short: 'Kamery a fotoaparáty',
    area: 'hw',
    title:
      'Digitální kamery a fotoaparáty, snímače, objektivy, blokové schéma, formáty dat',
  },
  {
    number: 22,
    short: 'Tiskárny a tisk',
    area: 'hw',
    title: 'Tiskárny, tisk a hustota rastru, CMYK',
  },
  {
    number: 23,
    short: 'Skener a digitalizace',
    area: 'hw',
    title:
      'Skener, velikost předlohy, rozlišení, RGB, barevná hloubka, OCR, postup skenování',
  },
  {
    number: 24,
    short: 'Monitory a dataprojektory',
    area: 'hw',
    title: 'Monitory, dataprojektory',
  },
  {
    number: 25,
    short: 'Aktivní a pasivní prvky sítí',
    area: 'site',
    title: 'Hardwarové aktivní a pasivní prvky sítí',
  },
];

export const findTopic = (n: number): MaturitaTopic | undefined =>
  MATURITA_TOPICS.find((t) => t.number === n);

/** Text pro prompt: „Okruh 5 — Adresace v síti (celý oficiální text)“ */
export const topicPromptLabel = (t: MaturitaTopic): string =>
  `Maturitní okruh ${t.number} — ${t.title}`;
