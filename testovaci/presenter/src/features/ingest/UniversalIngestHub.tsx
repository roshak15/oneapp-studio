import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  FileCheck2,
  FileText,
  Presentation,
  HelpCircle,
  CheckCircle2,
  Layers,
  ArrowRight,
  ShieldCheck,
  FileCode,
  Terminal,
} from 'lucide-react';
import { markdownToBundle } from './markdownImport';
import {
  astPackageToLegacyBundle,
  parseMarkdownToAstPackage,
} from './markdownAstParser';
import { detectLessonSplitPlan, splitMarkdownPackageIntoDecks } from './lessonSplitter';
import { extractJsonValue } from './jsonExtract';
import { prepareMaterialImport } from './prepareMaterialImport';
import { useMaterialActions } from '../../core/state/materialContext';
import type { MaterialState } from '../../core/state/materialReducer';
import type { WorkspaceBundle } from '../../core/types/workspace';
import { useNotifications } from '../../shared/ui/notifications';
import { useAuthSyncStore } from '../../core/store/useAuthSyncStore';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import { parsePortablePackage } from '../../services/sync/portablePackage';
import { importPortablePackage } from '../../services/sync/mergeEngine';

// Ukázková data z Perplexity a Antigravity pro okamžité otestování jedním klikem
const SAMPLE_PERPLEXITY = `# Počítačové sítě: IP Adresace a VLSM
Předmět: Počítačové sítě (2.Op)
Autor: Mgr. Filip Hanel

Úvod do principů IP adresace verze 4, privátních rozsahů dle RFC 1918 [1] a metodiky podsíťování s proměnnou délkou masky (VLSM) [2].

## Základy IPv4 Adresy
- IPv4 adresa se skládá ze 32 bitů rozdělených do čtyř 8bitových oktetů [1].
- Zápis probíhá v dekadickém tvaru s tečkami (např. 192.168.1.1) [2][3].
- Síťová maska určuje hranici mezi identifikátorem sítě (Network ID) a identifikátorem hostitele (Host ID) [1].
- Speciální adresy: adresa sítě (všechny host bity 0) a broadcast adresa (všechny host bity 1) [3].

## Ověření konfigurace v terminálu
Zde je příkaz pro zobrazení IP adres a masek v operačním systému Linux:
\`\`\`bash
ip -c -br addr show
\`\`\`

## Topologie sítě a směrování
Následující diagram znázorňuje zapojení podsítí přes směrovač:
\`\`\`mermaid
flowchart TD
    Router[MikroTik RouterOS] -->|VLAN 10| SubnetA[Podsíť A: 192.168.10.0/24]
    Router -->|VLAN 20| SubnetB[Podsíť B: 192.168.20.0/24]
    Router -->|WAN / NAT| Internet((Internet / ISP))
\`\`\`

## Privátní a veřejné adresy (RFC 1918)
| Třída | Rozsah adres | Počet adres | Typické použití |
|---|---|---|---|
| A | 10.0.0.0 – 10.255.255.255 | 16 777 216 | Velké korporátní sítě |
| B | 172.16.0.0 – 172.31.255.255 | 1 048 576 | Střední podniky a kampusy |
| C | 192.168.0.0 – 192.168.255.255 | 65 536 | SOHO routery a domácnosti |

> [!TIP]
> Při návrhu podsítí pomocí VLSM vždy začínejte od podsítě s největším požadavkem na počet hostitelů!

## Testové otázky k ověření znalostí
1. Jaká je síťová adresa pro uzel s IP 192.168.1.75/26?
   - [ ] 192.168.1.0
   - [x] 192.168.1.64
   - [ ] 192.168.1.32
   - [ ] 192.168.1.127
   *Vysvětlení: Maska /26 má krok 64. Adresa 75 spadá do bloku 64 až 127.*

2. Které z následujících adres patří mezi privátní rozsahy dle RFC 1918?
   - [x] 10.50.1.1
   - [x] 172.20.0.1
   - [ ] 8.8.8.8
   - [x] 192.168.100.254

3. Adresa 127.0.0.1 je určena pro loopback (zpětnou smyčku).
   - [x] Pravda
   - [ ] Nepravda
`;

const SAMPLE_ANTIGRAVITY = `# Klientské OS: Linux vs. Windows v enterprise sféře
Předmět: Operační systémy (3.Op)
Autor: Mgr. Filip Hanel

Srovnávací analýza architektur moderních operačních systémů, správy uživatelských účtů a oprávnění souborového systému.

## Srovnání architektur jader
- **Windows:** Hybridní jádro (NT Kernel), vrstva HAL (Hardware Abstraction Layer), grafický subsystém částečně v kernel space.
- **Linux:** Monolitické jádro s dynamicky načítatelnými moduly (Kernel Modules - LKM).
- **Souborové systémy:** Windows primárně NTFS (volitelně ReFS), Linux ext4, Btrfs nebo XFS.
- **Identifikátory:** Windows používá GUID a SID uživatelů, Linux používá číselná UID a GID.

## Správa přístupových práv v terminálu
Základní příkazy pro změnu vlastníka a přístupových práv v Linuxu:
\`\`\`bash
chmod 750 /var/www/projekt
chown -R www-data:www-data /var/www/projekt
ls -ld /var/www/projekt
\`\`\`

## Oprávnění k souborům v Linuxu
| Číselný zápis | Symbolický zápis | Práva vlastníka | Práva skupiny | Ostatní |
|---|---|---|---|---|
| 755 | rwxr-xr-x | Čtení, zápis, spuštění | Čtení, spuštění | Čtení, spuštění |
| 700 | rwx------ | Úplný přístup | Žádný | Žádný |
| 644 | rw-r--r-- | Čtení a zápis | Pouze čtení | Pouze čtení |

> [!WARNING]
> Nikdy nenastavujte práva 777 na produkčních serverech! Každý proces i lokální uživatel by mohl modifikovat skripty.

## Kontrolní otázky
1. Který příkaz slouží v Linuxu ke změně vlastníka souboru?
   - [ ] chmod
   - [x] chown
   - [ ] usermod
   - [ ] chgrp
   *Vysvětlení: Příkaz chown (change owner) nastavuje vlastníka a volitelně i skupinu.*

2. Oprávnění 750 znamená:
   - [x] Vlastník rwx, skupina r-x, ostatní žádná práva
   - [ ] Všichni mají plná práva
   - [ ] Vlastník rw-, skupina r--, ostatní r--
   - [ ] Pouze práva pro čtení

3. Oprávnění v souborovém systému NTFS ve Windows se řídí seznamy ACL (Access Control Lists).
   - [x] Pravda
   - [ ] Nepravda
`;

const SAMPLE_4KY_ZEROTRUST = `# Kybernetická bezpečnost: Zero Trust Architektura a OWASP Top 10
Předmět: Kybernetická bezpečnost (4.Ky)
Autor: Ing. Zbyněk Suchý

## Souhrn
Komplexní výukový modul pro 4. ročník oboru Kybernetická bezpečnost zaměřený na moderní architekturu Zero Trust (NIST SP 800-207) a žebříček zranitelností OWASP Top 10.

## Vzdělávací cíle
- Pochopit přechod od perimetrové obrany k Zero Trust modelu (Never Trust, Always Verify).
- Definovat komponenty Policy Engine (PE), Policy Administrator (PA) a Policy Enforcement Point (PEP).
- Analyzovat rizika OWASP Top 10 (Broken Access Control, Cryptographic Failures, SQL Injection).
- Aplikovat bezpečné vývojové vzorce a parametrizované dotazy.

## Schéma řízení přístupu Zero Trust
\`\`\`mermaid
flowchart TD
    Subject[Subjekt: Uživatel / Zařízení] --> PEP[Policy Enforcement Point - PEP]
    PEP -.->|Ověření identity a kontextu| PDP[Policy Decision Point - PDP]
    PDP -.->|Povolení / Zamítnutí relace| PEP
    PEP -->|Šifrovaný mTLS kanál| Resource[Chráněný podnikový zdroj]
\`\`\`

## OWASP Top 10: Kritická rizika webových aplikací
| Kód OWASP | Kategorie zranitelnosti | Typický dopad (CVSS) | Primární mechanismus mitigace |
|---|---|---|---|
| A01:2021 | Broken Access Control | Kritický (8.5 - 10.0) | Striktní RBAC/ABAC na straně serveru |
| A02:2021 | Cryptographic Failures | Vysoký (7.5 - 8.9) | Silné algoritmy (AES-256, Argon2id, TLS 1.3) |
| A03:2021 | Injection (SQLi) | Kritický (9.0 - 10.0) | Parametrizované dotazy (Prepared Statements) |

## Praktická ukázka mitigace SQL Injection v Node.js
\`\`\`typescript
const query = 'SELECT id, username FROM users WHERE username = $1 AND is_active = true';
const result = await pool.query(query, [username]);
\`\`\`

> [!WARNING]
> Validace vstupů na straně klienta nepředstavuje bezpečnostní bariéru! Sanitizace a autorizace musí probíhat na serveru.

## Testové otázky k ověření znalostí
1. Který princip je základním axiomem Zero Trust architektury dle NIST SP 800-207?
   - [ ] Spoléhání se na ochranu perimetru pomocí firewallu
   - [x] Never Trust, Always Verify (Nikdy nedůvěřuj, vždy prověřuj)
   - [ ] Povolení přístupu všem zařízením v interní LAN
   *Vysvětlení: Zero Trust vyžaduje neustálé ověřování identity a kontextu pro každý přístup.*

2. Které zranitelnosti patří mezi nejkritičtější hrozby OWASP Top 10?
   - [x] Broken Access Control
   - [x] Cryptographic Failures
   - [x] Injection (např. SQL Injection)
   - [ ] DHCP Snooping

3. Pro ochranu před útokem SQL Injection je nejúčinnější obranou použití parametrizovaných dotazů (Prepared Statements).
   - [x] Pravda
   - [ ] Nepravda

4. Jak se nazývá zranitelnost, kdy útočník donutí webový server odeslat HTTP požadavek na interní zdroj?
Správně 4: Server-Side Request Forgery

5. Vysvětlete rozdíl mezi řídicí rovinou (Control Plane) a datovou rovinou (Data Plane) v kontextu PDP a PEP.
`;

interface UniversalIngestHubProps {
  onMaterialsCreated: () => void;
  onCreateWorkspace?: (material: MaterialState) => void | Promise<void>;
  onCreateCanonicalWorkspace?: (bundle: WorkspaceBundle) => void | Promise<void>;
  defaultEmpty?: boolean;
}

export const UniversalIngestHub: React.FC<UniversalIngestHubProps> = ({
  onMaterialsCreated,
  onCreateWorkspace,
  onCreateCanonicalWorkspace,
  defaultEmpty = false,
}) => {
  const [inputText, setInputText] = useState(() => (defaultEmpty ? '' : SAMPLE_PERPLEXITY));
  const [isDragging, setIsDragging] = useState(false);
  const [enableLessonSplit, setEnableLessonSplit] = useState(true);
  const [activePreset, setActivePreset] = useState<'perplexity' | 'antigravity' | 'zerotrust' | 'servers4op' | 'custom'>(
    () => (defaultEmpty ? 'custom' : 'perplexity')
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const notifications = useNotifications();
  const { replaceMaterial } = useMaterialActions();

  const loadServers4OpSample = useCallback(async () => {
    try {
      const res = await fetch('/samples/4op_servery_a_klienti.md');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      setInputText(text);
      setActivePreset('servers4op');
    } catch {
      notifications.error('Nepodařilo se načíst vzorový soubor 4.Op (Servery a klienti).');
    }
  }, [notifications]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('sample') !== '4op_servery_a_klienti') return;
    let cancelled = false;
    fetch('/samples/4op_servery_a_klienti.md')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (cancelled) return;
        setInputText(text);
        setActivePreset('servers4op');
      })
      .catch(() => {
        if (!cancelled) {
          notifications.error('Nepodařilo se načíst vzorový soubor 4.Op (Servery a klienti).');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [notifications]);

  // Živá analýza rozpoznaných položek (AST + dělič hodin)
  const analysis = useMemo(() => {
    if (!inputText.trim()) return null;

    try {
      // 0. Zkouška, zda nejde o přenositelný balíček .oneapp.json
      if (inputText.includes('"oneapp-krz-package"')) {
        const portable = parsePortablePackage(inputText);
        if (portable.ok) {
          const ws = portable.pkg.workspaces[0];
          return {
            isJson: true,
            slidesCount: ws?.decks.reduce((s, d) => s + d.slides.length, 0) ?? 0,
            sectionsCount: ws?.document.sections.length ?? 0,
            questionsCount: ws?.quizBank?.questions.length ?? 0,
            tablesCount: 0,
            terminalCount: 0,
            codeCount: 0,
            hasTerminal: false,
            hasMermaid: false,
            citationsCleaned: 0,
            citationsCount: ws?.sourceMaterial?.citations.length ?? 0,
            linksExtracted: 0,
            detectedScope: ws?.sourceMaterial?.detectedScope,
            splitPlan: null,
          };
        }
      }

      // 1. Zkouška, zda nejde o čistý nebo opravený JSON (fallback)
      const rawTrimmed = inputText.trim();
      if (rawTrimmed.startsWith('{') || rawTrimmed.startsWith('[')) {
        const extracted = extractJsonValue(inputText);
        if (extracted) {
          const parsed = JSON.parse(extracted);
          const prepared = prepareMaterialImport(parsed);
          if (prepared.ok) {
            return {
              isJson: true,
              slidesCount: prepared.material.deck.slides.length,
              sectionsCount: prepared.material.document.sections.length,
              questionsCount: prepared.material.document.quiz_bank?.length || 0,
              tablesCount: 0,
              terminalCount: prepared.material.deck.slides.filter((s) => s.type === 'terminal_output').length,
              codeCount: prepared.material.deck.slides.filter((s) => s.type === 'code_walkthrough').length,
              hasTerminal: prepared.material.deck.slides.some((s) => s.type === 'terminal_output'),
              hasMermaid: prepared.material.deck.slides.some((s) => s.type === 'network_topology'),
              citationsCleaned: 0,
              citationsCount: 0,
              linksExtracted: 0,
              detectedScope: undefined,
              splitPlan: null,
            };
          }
        }
      }

      // 2. AST GFM Markdown parsing (Phase 2)
      const pkg = parseMarkdownToAstPackage(inputText, {
        subject: 'Informační technologie SPŠE',
        author: 'Učitel SPŠE',
      });
      const splitPlan = detectLessonSplitPlan(pkg);
      const citationsMatch = inputText.match(/\[\d+(?:\s*[,–-]\s*\d+)*\]/g) || [];

      return {
        isJson: false,
        slidesCount: pkg.stats.slides,
        sectionsCount: pkg.stats.sections,
        questionsCount: pkg.stats.questions,
        tablesCount: pkg.stats.tables,
        terminalCount: pkg.stats.terminalBlocks,
        codeCount: pkg.stats.codeBlocks,
        hasTerminal: pkg.stats.terminalBlocks > 0,
        hasMermaid: pkg.stats.mermaidBlocks > 0,
        citationsCleaned: citationsMatch.length,
        citationsCount: pkg.stats.citationsCount,
        linksExtracted: pkg.stats.linksExtracted,
        detectedScope: pkg.sourceMaterial.detectedScope,
        splitPlan,
      };
    } catch {
      return null;
    }
  }, [inputText]);

  // Převod a spuštění materiálů
  const handleCreateMaterials = async () => {
    if (!inputText.trim()) {
      notifications.error('Vložte prosím text z Perplexity nebo Antigravity.');
      return;
    }

    try {
      // 0. Přenositelný balíček .oneapp.json
      if (inputText.includes('"oneapp-krz-package"')) {
        const portable = parsePortablePackage(inputText);
        if (!portable.ok) {
          throw new Error(portable.error);
        }
        const currentUser = useAuthSyncStore.getState().user;
        const res = await importPortablePackage(portable.pkg, { currentUser });
        await useLibraryStore.getState().loadLibrary();
        notifications.success(
          `Importováno ${res.importedWorkspaceIds.length} lekcí z balíčku .oneapp.json!`
        );
        onMaterialsCreated();
        return;
      }

      // 1. JSON Fallback
      const rawTrimmed = inputText.trim();
      if (rawTrimmed.startsWith('{') || rawTrimmed.startsWith('[')) {
        const extracted = extractJsonValue(inputText);
        if (extracted) {
          const parsed = JSON.parse(extracted);
          const prepared = prepareMaterialImport(parsed);
          if (!prepared.ok) {
            throw new Error(prepared.error);
          }
          if (onCreateWorkspace) {
            await onCreateWorkspace(prepared.material);
          } else {
            replaceMaterial(prepared.material);
          }
          notifications.success('Materiály byly úspěšně vytvořeny z JSON vstupu!');
          onMaterialsCreated();
          return;
        }
      }

      // 2. AST Markdown Transformace + volitelné dělení na více prezentací
      const pkg = parseMarkdownToAstPackage(inputText, {
        subject: 'Informační technologie SPŠE',
        author: 'Učitel SPŠE',
      });
      const splitPlan = detectLessonSplitPlan(pkg);

      if (onCreateCanonicalWorkspace) {
        const bundle = splitMarkdownPackageIntoDecks(pkg, splitPlan, {
          enableSplit: enableLessonSplit,
        });
        await onCreateCanonicalWorkspace(bundle);
        notifications.success(
          `Vytvořeno: ${bundle.decks.length} prezentací (${pkg.stats.slides} snímků), ${pkg.stats.sections} kapitol, ${pkg.stats.questions} otázek!`
        );
        onMaterialsCreated();
        return;
      }

      const legacyBundle = astPackageToLegacyBundle(pkg);
      const prepared = prepareMaterialImport(legacyBundle);
      if (!prepared.ok) {
        const fallbackRes = markdownToBundle(inputText, {
          subject: 'Informační technologie SPŠE',
          author: 'Učitel SPŠE',
        });
        const fallbackPrep = prepareMaterialImport(fallbackRes.bundle);
        if (!fallbackPrep.ok) throw new Error(fallbackPrep.error);
        if (onCreateWorkspace) {
          await onCreateWorkspace(fallbackPrep.material);
        } else {
          replaceMaterial(fallbackPrep.material);
        }
        notifications.success('Materiály byly vytvořeny!');
        onMaterialsCreated();
        return;
      }
      if (onCreateWorkspace) {
        await onCreateWorkspace(prepared.material);
      } else {
        replaceMaterial(prepared.material);
      }
      notifications.success(
        `Vytvořeno: ${prepared.material.deck.slides.length} snímků, ${prepared.material.document.sections.length} kapitol, ${prepared.material.document.quiz_bank?.length || 0} otázek!`
      );
      onMaterialsCreated();
    } catch (err) {
      notifications.error(`Chyba při zpracování textu: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Drag & drop obsluha
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      readUploadedFile(file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      readUploadedFile(file);
    }
  };

  const readUploadedFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        setInputText(content);
        setActivePreset('custom');
        notifications.success(`Soubor ${file.name} načten!`);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      {/* Title & Introduction */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1">
            SPŠE Františka Křižíka
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Vstup materiálů z Perplexity &amp; Antigravity
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Zkopírujte Markdown odpověď z AI chatu a Studio z ní okamžitě vytvoří snímky, výpisky i interaktivní test.
          </p>
        </div>

        <button
          onClick={handleCreateMaterials}
          disabled={!inputText.trim()}
          className="btn-primary px-6 py-3 text-sm font-bold flex items-center gap-2.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          <Presentation className="w-5 h-5" />
          <span>Vytvořit výukové materiály</span>
          <ArrowRight className="w-4 h-4 ml-0.5" />
        </button>
      </div>

      {/* Preset Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface-2)] p-3 rounded-xl border border-[var(--border-default)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[var(--text-secondary)] mr-1">Rychlý vzor:</span>
          <button
            onClick={() => {
              setInputText(SAMPLE_PERPLEXITY);
              setActivePreset('perplexity');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activePreset === 'perplexity'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Vzor 2.Op (Perplexity Sítě)
          </button>
          <button
            onClick={() => {
              setInputText(SAMPLE_ANTIGRAVITY);
              setActivePreset('antigravity');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activePreset === 'antigravity'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Vzor 3.Op (Antigravity Linux)
          </button>
          <button
            onClick={() => {
              setInputText(SAMPLE_4KY_ZEROTRUST);
              setActivePreset('zerotrust');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activePreset === 'zerotrust'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Vzor 4.Ky (Antigravity Zero Trust)
          </button>
          <button
            onClick={() => {
              void loadServers4OpSample();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activePreset === 'servers4op'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Vzor 4.Op (Servery a klienti)
          </button>
          <button
            onClick={() => {
              setInputText('');
              setActivePreset('custom');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activePreset === 'custom' && !inputText
                ? 'bg-[var(--bg-inset)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Vyčistit pole
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInputChange}
            accept=".md,.txt,.markdown,.oneapp.json,.json"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Nahrát soubor (.md, .txt, .oneapp.json)</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Input & Live Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Textarea with Drag & Drop */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`lg:col-span-2 relative flex flex-col rounded-xl border transition-all ${
            isDragging
              ? 'border-[var(--primary)] ring-4 ring-[var(--primary)]/15 bg-[var(--primary-highlight)]'
              : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)] bg-[var(--bg-surface-2)] rounded-t-xl">
            <span className="font-mono flex items-center gap-2">
              <FileText className="w-4 h-4 text-[var(--primary-hover)]" />
              Markdown / Textový editor (Ctrl+V)
            </span>
            <span className="[font-variant-numeric:tabular-nums]">{inputText.length} znaků</span>
          </div>

          <textarea
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              setActivePreset('custom');
            }}
            placeholder="Zde vložte zkopírovaný text z chatu Perplexity nebo výstup z Antigravity (obsahující nadpisy #, odrážky, bloky kódu a otázky)..."
            className="w-full h-[450px] p-4 text-xs font-mono bg-transparent text-[var(--text-primary)] resize-none focus:outline-none focus:ring-0 leading-relaxed"
          />

          {isDragging && (
            <div className="absolute inset-0 bg-[var(--primary-highlight)] backdrop-blur-xs rounded-xl flex flex-col items-center justify-center pointer-events-none text-[var(--primary-hover)]">
              <Upload className="w-9 h-9 mb-2" />
              <p className="font-bold text-sm">Sem přetáhněte soubor .md nebo .txt</p>
            </div>
          )}
        </div>

        {/* Right 1 Col: Live Parser Recognition */}
        <div className="space-y-4">
          <div className="p-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4 shadow-sm">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[var(--primary-hover)]" />
              Přehled připraveného obsahu
            </h3>

            {analysis ? (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]">
                      <Presentation className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">Snímky prezentace</div>
                      <div className="text-xs text-[var(--text-secondary)]">Vytvořeno z nadpisů ## a ###</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold [font-variant-numeric:tabular-nums] text-[var(--primary-hover)]">{analysis.slidesCount}</span>
                </div>

                <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">Kapitoly výpisků</div>
                      <div className="text-xs text-[var(--text-secondary)]">Pro tisk skript na A4</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold [font-variant-numeric:tabular-nums] text-emerald-700 dark:text-emerald-300">{analysis.sectionsCount}</span>
                </div>

                <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-purple-500/12 text-purple-700 dark:text-purple-300">
                      <HelpCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">Banka otázek</div>
                      <div className="text-xs text-[var(--text-secondary)]">Checklisty [- x] a varianty</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold [font-variant-numeric:tabular-nums] text-purple-700 dark:text-purple-300">{analysis.questionsCount}</span>
                </div>

                {/* Detected Features Badges */}
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                    Rozpoznané prvky v textu:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.detectedScope?.lessonCount && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-sky-500/12 text-sky-800 dark:text-sky-300 border border-sky-500/25">
                        Rozsah: {analysis.detectedScope.lessonCount} ×{' '}
                        {Math.round(
                          (analysis.detectedScope.totalMinutes || 135) /
                            analysis.detectedScope.lessonCount
                        )}{' '}
                        min
                      </span>
                    )}
                    {analysis.tablesCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-cyan-500/12 text-cyan-800 dark:text-cyan-300 border border-cyan-500/25">
                        {analysis.tablesCount} tabulek
                      </span>
                    )}
                    {analysis.terminalCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25 flex items-center gap-1">
                        <Terminal className="w-3.5 h-3.5" /> {analysis.terminalCount}× terminál
                      </span>
                    )}
                    {analysis.codeCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-violet-500/12 text-violet-800 dark:text-violet-300 border border-violet-500/25 flex items-center gap-1">
                        <FileCode className="w-3.5 h-3.5" /> {analysis.codeCount}× kód
                      </span>
                    )}
                    {analysis.hasMermaid && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-blue-500/12 text-blue-800 dark:text-blue-300 border border-blue-500/25 flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5" /> Mermaid Schéma
                      </span>
                    )}
                    {analysis.citationsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> {analysis.citationsCount} zdrojů (
                        {analysis.linksExtracted} odkazů)
                      </span>
                    )}
                    {analysis.citationsCleaned > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> {analysis.citationsCleaned} citací Perplexity vyčištěno
                      </span>
                    )}
                    {analysis.isJson && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-500/12 text-indigo-800 dark:text-indigo-300 border border-indigo-500/25 flex items-center gap-1">
                        <FileCode className="w-3.5 h-3.5" /> Formát JSON
                      </span>
                    )}
                  </div>
                  {analysis.questionsCount > 0 && !analysis.isJson && (
                    <div className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                      {analysis.questionsCount} otázek, 0 prozrazených odpovědí v zadání
                    </div>
                  )}
                </div>

                {analysis.splitPlan && (
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    <label className="flex items-start gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableLessonSplit}
                        onChange={(e) => setEnableLessonSplit(e.target.checked)}
                        className="mt-0.5 rounded"
                      />
                      <span>
                        Rozdělit do {analysis.splitPlan.lessonCount} prezentací podle hodin (
                        {analysis.splitPlan.durationPerLesson} min/hodina)
                      </span>
                    </label>
                    {enableLessonSplit && (
                      <ul className="space-y-1 pl-5 text-xs text-[var(--text-secondary)]">
                        {analysis.splitPlan.parts.map((part) => (
                          <li key={part.partIndex}>
                            <span className="font-bold text-[var(--primary-hover)]">
                              Hodina {part.partIndex}:
                            </span>{' '}
                            {part.title}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)] italic">
                Zatím nebyl vložen žádný text pro analýzu.
              </div>
            )}
          </div>

          {/* Quick Guidance Box */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-secondary)] space-y-2">
            <h4 className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
              Podporovaný formát z Perplexity:
            </h4>
            <ul className="space-y-1 text-xs list-disc list-inside text-[var(--text-secondary)]">
              <li>
                Nadpisy <code>#</code> pro téma, <code>##</code> pro jednotlivé slajdy.
              </li>
              <li>
                Kvízové otázky zapsané jako <code>- [x] správná</code> a <code>- [ ] chybná</code>.
              </li>
              <li>
                Diagramy v blocích <code>```mermaid</code>.
              </li>
              <li>
                Terminálové příkazy v <code>```bash</code>.
              </li>
              <li>Automatické vyčištění citačních značek jako [1], [2] atd.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
