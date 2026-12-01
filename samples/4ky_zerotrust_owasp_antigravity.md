# Kybernetická bezpečnost: Zero Trust Architektura a OWASP Top 10
Předmět: Kybernetická bezpečnost (4.Ky)
Autor: Ing. Zbyněk Suchý

## Souhrn
Komplexní výukový modul pro 4. ročník oboru Kybernetická bezpečnost. Modul se zaměřuje na moderní paradigma zabezpečení Zero Trust Architecture (NIST SP 800-207), eliminaci zastaralého modelu perimetrové obrany, princip nejnižších privilegií (Principle of Least Privilege) a detailní analýzu nejkritičtějších zranitelností webových aplikací dle žebříčku OWASP Top 10 včetně praktické mitigace v kódu.

## Vzdělávací cíle
- Pochopit architektonický přechod od statické perimetrové ochrany k dynamickému modelu Zero Trust.
- Definovat základní komponenty Zero Trust: Policy Engine (PE), Policy Administrator (PA) a Policy Enforcement Point (PEP).
- Analyzovat nejčastější vektory útoků dle OWASP Top 10 (Broken Access Control, Cryptographic Failures, Injection).
- Aplikovat bezpečné vývojové vzorce (parametrizované SQL dotazy, validaci vstupů, správu session tokenů a JWT).

## Základní axiomy Zero Trust Architecture (NIST SP 800-207)
Tradiční bezpečnostní model „hrad a příkop“ (Castle-and-Moat) předpokládal, že všechna zařízení a uživatelé uvnitř lokální sítě jsou důvěryhodní. Architektura Zero Trust tento předpoklad zcela opouští a staví na třech klíčových axiomech:
- **Never Trust, Always Verify:** Žádný požadavek na přístup není implicitně důvěryhodný bez ohledu na síťovou lokaci (interní LAN vs Internet).
- **Assume Breach:** Bezpečnostní architektura počítá s tím, že útočník již pronikl do vnitřního prostředí. Důraz je kladen na mikrosegmentaci a minimalizaci rádiusu výbuchu (Blast Radius).
- **Least Privilege (PoLP):** Uživatelům i procesům jsou přidělena pouze ta oprávnění, která nezbytně potřebují pro danou operaci a pouze na nezbytně nutnou dobu (Just-in-Time access).

## Schéma řízení přístupu Zero Trust
Následující diagram znázorňuje oddělení řídicí roviny (Control Plane) a datové roviny (Data Plane) v architektuře NIST SP 800-207:

```mermaid
flowchart TD
    Subject[Subjekt: Uživatel / Zařízení] --> PEP[Policy Enforcement Point - PEP]
    subgraph ControlPlane [Řídicí rovina - Control Plane]
        PDP[Policy Decision Point - PDP]
        PE[Policy Engine - Algoritmus rozhodování] <--> PA[Policy Administrator - Vydávání tokenů]
        PDP --- PE
    end
    PEP -.->|Ověření identity a kontextu| PDP
    PDP -.->|Povolení / Zamítnutí relace| PEP
    PEP -->|Šifrovaný mTLS kanál| Resource[Chráněný podnikový zdroj / Databáze]
```

## OWASP Top 10: Přehled kritických rizik webových aplikací
Žebříček OWASP Top 10 definuje nejzávažnější bezpečnostní rizika webových systémů a cloudových API:

| Kód OWASP | Kategorie zranitelnosti | Typický dopad (CVSS) | Primární mechanismus mitigace |
|---|---|---|---|
| A01:2021 | Broken Access Control | Vysoký až Kritický (8.5 - 10.0) | Striktní RBAC/ABAC na straně serveru, odmítnutí CORS wildcard |
| A02:2021 | Cryptographic Failures | Vysoký (7.5 - 8.9) | Silné algoritmy (AES-256, Argon2id, TLS 1.3), zákaz MD5 a SHA-1 |
| A03:2021 | Injection (SQLi, Command Injection) | Kritický (9.0 - 10.0) | Parametrizované dotazy (Prepared Statements), striktní whitelist validace |
| A05:2021 | Security Misconfiguration | Střední až Vysoký (5.0 - 8.0) | Zakázání debugovacích režimů, změna výchozích hesel, security headery |
| A10:2021 | Server-Side Request Forgery (SSRF) | Vysoký (7.5 - 9.1) | Izolace sítě, zákaz volání link-local adres (169.254.169.254), egress filtering |

## Praktická ukázka mitigace SQL Injection v Node.js / TypeScript
Zranitelný kód sestavující SQL příkaz pouhým spojováním řetězců umožňuje útočníkovi obejít autentizaci zadáním `' OR '1'='1`:

```typescript
// ZABEZPEČENÁ VARIANTA: Použití parametrizovaného dotazu (Prepared Statement)
import { Pool } from 'pg';
const pool = new Pool();

export async function authenticateUser(username: string, passwordHash: string) {
  const query = `
    SELECT id, username, role, email 
    FROM users 
    WHERE username = $1 AND password_hash = $2 AND is_active = true
  `;
  // Vstupní hodnoty jsou předány odděleně od SQL kódu v poli parametrů:
  const result = await pool.query(query, [username, passwordHash]);
  return result.rows[0] || null;
}
```

```bash
# Ověření bezpečnosti a audit závislostí projektu v terminálu
npm audit --production
trivy fs --severity HIGH,CRITICAL .
```

> [!WARNING]
> Validace vstupů na straně klienta (HTML5 form validation nebo React state) má pouze uživatelský význam a nepředstavuje žádnou bezpečnostní bariéru! Veškerá sanitizace a autorizace musí probíhat na straně serveru.

> [!EXAM]
> K maturitní zkoušce: Rozlišujte mezi autentizací (ověření identity - kým subjekt je) a autorizací (ověření oprávnění - co subjekt smí provádět).

## Testové otázky k ověření znalostí
1. Který z následujících principů je základním axiomem Zero Trust architektury dle normy NIST SP 800-207?
   - [ ] Spoléhání se na ochranu perimetru pomocí hraničního firewallu
   - [x] Never Trust, Always Verify (Nikdy nedůvěřuj, vždy prověřuj)
   - [ ] Povolení přístupu všem zařízením v interní podsíti LAN
   - [ ] Ukládání hesel v databázi pomocí nesoleného algoritmu SHA-256
   *Vysvětlení: Zero Trust vyžaduje neustálé ověřování identity, integrity zařízení a kontextu pro každý jednotlivý přístup.*

2. Které zranitelnosti patří mezi nejkritičtější hrozby žebříčku OWASP Top 10?
   - [x] A01: Broken Access Control
   - [x] A02: Cryptographic Failures
   - [x] A03: Injection (např. SQL Injection)
   - [ ] IEEE 802.11ax Target Wake Time

3. Pro ochranu před útokem typu SQL Injection je nejúčinnější obranou použití parametrizovaných dotazů (Prepared Statements).
   - [x] Pravda
   - [ ] Nepravda

4. Jak se nazývá zranitelnost, kdy útočník donutí webový server odeslat HTTP požadavek na interní zdroj (např. cloud metadata 169.254.169.254)?
Správně 4: Server-Side Request Forgery

5. Vysvětlete rozdíl mezi řídicí rovinou (Control Plane) a datovou rovinou (Data Plane) v kontextu Policy Decision Point (PDP) a Policy Enforcement Point (PEP).

## Použité zdroje a reference
- NIST Special Publication 800-207: Zero Trust Architecture (https://csrc.nist.gov/publications/detail/sp/800-207/final)
- OWASP Foundation: OWASP Top 10:2021 Web Application Security Risks (https://owasp.org/Top10/)
- NÚKIB: Doporučení pro implementaci principů Zero Trust v informačních systémech veřejné správy
- CISA: Zero Trust Maturity Model Version 2.0 (https://www.cisa.gov/zero-trust-maturity-model)
