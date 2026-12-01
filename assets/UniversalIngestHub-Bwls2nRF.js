import{r as I,j as e}from"./vendor-react-BMwTDO7l.js";import{p as _,a as se,m as ae}from"./markdownImport-CDiM3FlW.js";import{Y as ne,w as V,j as oe,u as ie,D as le,p as Z,Z as D,b as ce,i as de,c as ue}from"./index-DV4DSWeX.js";import{a as H}from"./jsonExtract-DBnVA__-.js";import{h as J,w as me,U as W,F as U,aa as pe,V as xe,$ as ve,ab as Q,u as he,S as G,c as be}from"./vendor-icons-BcPXTLdR.js";import"./html-CkD23J80.js";import"./sanitizer-C_iYtS1p.js";import"./vendor-firebase-C4a52oJ5.js";import"./vendor-zod-0yp7anPg.js";function K(r){return(r||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}function X(r){return K(r).split(/[^a-z0-9_./-]+/).map(s=>s.replace(/^[./-]+|[./-]+$/g,"")).filter(s=>s.length>=2)}function ee(r){const a=[r.title];for(const s of r.blocks)s.kind==="markdown_prose"?a.push(s.markdown):s.kind==="bullets"?a.push(s.items.join(" ")):s.kind==="code"?a.push(`${s.filename||""} ${s.snippet}`):s.kind==="terminal"?a.push(`${s.command} ${s.output}`):s.kind==="table"?(a.push(s.headers.join(" ")),a.push(s.rows.map(h=>h.join(" ")).join(" "))):s.kind==="callout"&&a.push(`${s.title} ${s.markdown}`);for(const s of r.children)a.push(ee(s));return a.join(" ")}function ye(r){for(const a of r.blocks)if(a.kind==="table"&&a.headers.length>=2&&/^(hodina|lekce|cast|blok)\b/i.test(K(a.headers[0]||""))&&a.rows.length>=2)return a;return null}function B(r){var m,z;let a,s=null;for(const p of r.document.sections){const f=ye(p);if(f){a=p.id,s=f;break}}const h=(m=r.sourceMaterial.detectedScope)==null?void 0:m.lessonCount,i=h&&h>=2?h:s&&s.rows.length>=2?s.rows.length:0;if(i<2)return null;const b=((z=r.sourceMaterial.detectedScope)==null?void 0:z.totalMinutes)||i*45,A=Math.max(15,Math.round(b/i)),g=[];if(s&&s.rows.length>=i)for(let p=0;p<i;p++){const f=s.rows[p]||[],x=(f[0]||`Hodina ${p+1}`).trim().replace(/^\d+[.)]\s*/,"").trim()||`Hodina ${p+1}`,N=(f[1]||"").trim()||void 0,w=(f[2]||"").trim()||void 0,c=Array.from(new Set(X(`${x} ${N||""} ${w||""}`)));g.push({partIndex:p+1,title:x,practicalTask:N,deliverable:w,keywords:c})}else for(let p=0;p<i;p++)g.push({partIndex:p+1,title:`Část ${p+1}`,keywords:[]});return{lessonCount:i,totalMinutes:b,durationPerLesson:A,overviewSectionId:a,parts:g}}function F(r,a){a.add(r.id);for(const s of r.children)F(s,a)}function te(r,a){return{...r,lessonPartIndex:a,children:r.children.map(s=>te(s,a))}}function ke(r,a){if(a.keywords.length===0)return 0;const s=new Set(X(r)),h=K(r);let i=0;for(const b of a.keywords)s.has(b)?i+=b.length>=4?3:2:b.length>=4&&h.includes(b)&&(i+=1);return i}function fe(r,a,s){var v;const h=a===void 0?B(r):a,i=((s==null?void 0:s.enableSplit)??!0)&&h!==null&&h.lessonCount>=2&&r.document.sections.length>=h.lessonCount,b=r.projectId,A=ne(r.subject),g=(v=s==null?void 0:s.authors)!=null&&v.length?s.authors:[r.author];if(!i||!h){const t={id:b,title:r.title,subjectTheme:A,authors:g,tags:[r.subject],curriculumRefs:[],sourceIds:[r.sourceMaterial.id],documentIds:[r.document.id],deckIds:[r.deck.id],quizBankId:r.quizBank.id,cmdLabAssignments:[]};return{workspace:{...t,sync:V(t)},sourceMaterial:r.sourceMaterial,document:r.document,decks:[r.deck],quizBank:r.quizBank}}const m=h.lessonCount,z=r.document.sections,p=h.overviewSectionId?z.find(t=>t.id===h.overviewSectionId):void 0,f=p?z.filter(t=>t.id!==p.id):z,S=f.length>=m?f:z,x=S.length,N=S.map(t=>{const o=ee(t);return h.parts.map(k=>ke(o,k))}),w=Array.from({length:m},()=>Array(x+1).fill(0));for(let t=0;t<m;t++)for(let o=0;o<x;o++)w[t][o+1]=w[t][o]+N[o][t];const c=-1e9,T=Array.from({length:m},()=>Array(x+1).fill(c)),$=Array.from({length:m},()=>Array(x+1).fill(0));for(let t=1;t<=x-(m-1);t++)T[0][t]=w[0][t];for(let t=1;t<m;t++){const o=t+1,k=x-(m-1-t);for(let l=o;l<=k;l++)for(let y=t;y<l;y++){const j=T[t-1][y]+(w[t][l]-w[t][y]),re=Math.round((t+1)*x/m),q=-Math.abs(l-re)*.01;j+q>T[t][l]&&(T[t][l]=j+q,$[t][l]=y)}}const O=Array(m);let L=x;for(let t=m-1;t>=0;t--){const o=t===0?0:$[t][L];O[t]=[o,L],L=o}const M=new Map;for(let t=0;t<m;t++){const[o,k]=O[t];for(let l=o;l<k;l++){const y=new Set;F(S[l],y),y.forEach(j=>M.set(j,t+1))}}if(p&&S===f){const t=new Set;F(p,t),t.forEach(o=>M.set(o,m))}const R=r.document.sections.map(t=>{const o=M.get(t.id)||m;return te(t,o)}),E={id:r.document.id,projectId:b,sourceId:r.document.sourceId,title:r.document.title,subtitle:r.document.subtitle,summary:r.document.summary,learningObjectives:r.document.learningObjectives,sections:R,reviewQuestions:r.document.reviewQuestions??r.legacyReviewQuestions,...r.document.school?{school:r.document.school}:{},...r.document.maturitaTopic!==void 0?{maturitaTopic:r.document.maturitaTopic}:{},citationIds:r.document.citationIds},n={...E,sync:V(E)},d=new Map;for(let t=1;t<=m;t++)d.set(t,[]);for(const t of r.deck.slides){const o=t.sourceSectionId&&M.get(t.sourceSectionId)||m;d.get(o).push(t)}const u=h.parts.map(t=>{const o=(d.get(t.partIndex)||[]).map((y,j)=>({...y,id:`deck-${t.partIndex}-slide-${j+1}`,order:j})),k=`${r.title} (${t.partIndex}/${m}): ${t.title}`,l={id:oe(`deck-part-${t.partIndex}`),projectId:b,sourceId:r.sourceMaterial.id,title:k,lessonPartIndex:t.partIndex,lessonPartTotal:m,durationMinutes:h.durationPerLesson,template:r.deck.template,slides:o};return{...l,sync:V(l)}}),P={id:b,title:r.title,subjectTheme:A,authors:g,tags:[r.subject],curriculumRefs:[],sourceIds:[r.sourceMaterial.id],documentIds:[n.id],deckIds:u.map(t=>t.id),quizBankId:r.quizBank.id,cmdLabAssignments:[]};return{workspace:{...P,sync:V(P)},sourceMaterial:r.sourceMaterial,document:n,decks:u,quizBank:r.quizBank}}const Y=`# Počítačové sítě: IP Adresace a VLSM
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
`,je=`# Klientské OS: Linux vs. Windows v enterprise sféře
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
`,ge=`# Kybernetická bezpečnost: Zero Trust Architektura a OWASP Top 10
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
`,Me=({onMaterialsCreated:r,onCreateWorkspace:a,onCreateCanonicalWorkspace:s,defaultEmpty:h=!1})=>{var E;const[i,b]=I.useState(()=>h?"":Y),[A,g]=I.useState(!1),[m,z]=I.useState(!0),[p,f]=I.useState(()=>h?"custom":"perplexity"),S=I.useRef(null),x=ie(),{replaceMaterial:N}=le(),w=I.useCallback(async()=>{try{const n=await fetch("/samples/4op_servery_a_klienti.md");if(!n.ok)throw new Error(`HTTP ${n.status}`);const d=await n.text();b(d),f("servers4op")}catch{x.error("Nepodařilo se načíst vzorový soubor 4.Op (Servery a klienti).")}},[x]);I.useEffect(()=>{if(typeof window>"u"||new URLSearchParams(window.location.search).get("sample")!=="4op_servery_a_klienti")return;let d=!1;return fetch("/samples/4op_servery_a_klienti.md").then(u=>{if(!u.ok)throw new Error(`HTTP ${u.status}`);return u.text()}).then(u=>{d||(b(u),f("servers4op"))}).catch(()=>{d||x.error("Nepodařilo se načíst vzorový soubor 4.Op (Servery a klienti).")}),()=>{d=!0}},[x]);const c=I.useMemo(()=>{var n,d,u,P;if(!i.trim())return null;try{if(i.includes('"oneapp-krz-package"')){const k=Z(i);if(k.ok){const l=k.pkg.workspaces[0];return{isJson:!0,slidesCount:(l==null?void 0:l.decks.reduce((y,j)=>y+j.slides.length,0))??0,sectionsCount:(l==null?void 0:l.document.sections.length)??0,questionsCount:((n=l==null?void 0:l.quizBank)==null?void 0:n.questions.length)??0,tablesCount:0,terminalCount:0,codeCount:0,hasTerminal:!1,hasMermaid:!1,citationsCleaned:0,citationsCount:((d=l==null?void 0:l.sourceMaterial)==null?void 0:d.citations.length)??0,linksExtracted:0,detectedScope:(u=l==null?void 0:l.sourceMaterial)==null?void 0:u.detectedScope,splitPlan:null}}}const C=i.trim();if(C.startsWith("{")||C.startsWith("[")){const k=H(i);if(k){const l=JSON.parse(k),y=D(l);if(y.ok)return{isJson:!0,slidesCount:y.material.deck.slides.length,sectionsCount:y.material.document.sections.length,questionsCount:((P=y.material.document.quiz_bank)==null?void 0:P.length)||0,tablesCount:0,terminalCount:y.material.deck.slides.filter(j=>j.type==="terminal_output").length,codeCount:y.material.deck.slides.filter(j=>j.type==="code_walkthrough").length,hasTerminal:y.material.deck.slides.some(j=>j.type==="terminal_output"),hasMermaid:y.material.deck.slides.some(j=>j.type==="network_topology"),citationsCleaned:0,citationsCount:0,linksExtracted:0,detectedScope:void 0,splitPlan:null}}}const v=_(i,{subject:"Informační technologie SPŠE",author:"Učitel SPŠE"}),t=B(v),o=i.match(/\[\d+(?:\s*[,–-]\s*\d+)*\]/g)||[];return{isJson:!1,slidesCount:v.stats.slides,sectionsCount:v.stats.sections,questionsCount:v.stats.questions,tablesCount:v.stats.tables,terminalCount:v.stats.terminalBlocks,codeCount:v.stats.codeBlocks,hasTerminal:v.stats.terminalBlocks>0,hasMermaid:v.stats.mermaidBlocks>0,citationsCleaned:o.length,citationsCount:v.stats.citationsCount,linksExtracted:v.stats.linksExtracted,detectedScope:v.sourceMaterial.detectedScope,splitPlan:t}}catch{return null}},[i]),T=async()=>{var n;if(!i.trim()){x.error("Vložte prosím text z Perplexity nebo Antigravity.");return}try{if(i.includes('"oneapp-krz-package"')){const t=Z(i);if(!t.ok)throw new Error(t.error);const o=ce.getState().user,k=await de(t.pkg,{currentUser:o});await ue.getState().loadLibrary(),x.success(`Importováno ${k.importedWorkspaceIds.length} lekcí z balíčku .oneapp.json!`),r();return}const d=i.trim();if(d.startsWith("{")||d.startsWith("[")){const t=H(i);if(t){const o=JSON.parse(t),k=D(o);if(!k.ok)throw new Error(k.error);a?await a(k.material):N(k.material),x.success("Materiály byly úspěšně vytvořeny z JSON vstupu!"),r();return}}const u=_(i,{subject:"Informační technologie SPŠE",author:"Učitel SPŠE"}),P=B(u);if(s){const t=fe(u,P,{enableSplit:m});await s(t),x.success(`Vytvořeno: ${t.decks.length} prezentací (${u.stats.slides} snímků), ${u.stats.sections} kapitol, ${u.stats.questions} otázek!`),r();return}const C=se(u),v=D(C);if(!v.ok){const t=ae(i,{subject:"Informační technologie SPŠE",author:"Učitel SPŠE"}),o=D(t.bundle);if(!o.ok)throw new Error(o.error);a?await a(o.material):N(o.material),x.success("Materiály byly vytvořeny!"),r();return}a?await a(v.material):N(v.material),x.success(`Vytvořeno: ${v.material.deck.slides.length} snímků, ${v.material.document.sections.length} kapitol, ${((n=v.material.document.quiz_bank)==null?void 0:n.length)||0} otázek!`),r()}catch(d){x.error(`Chyba při zpracování textu: ${d instanceof Error?d.message:String(d)}`)}},$=n=>{n.preventDefault(),g(!0)},O=()=>{g(!1)},L=n=>{var u;n.preventDefault(),g(!1);const d=(u=n.dataTransfer.files)==null?void 0:u[0];d&&R(d)},M=n=>{var u;const d=(u=n.target.files)==null?void 0:u[0];d&&R(d)},R=n=>{const d=new FileReader;d.onload=u=>{var C;const P=(C=u.target)==null?void 0:C.result;typeof P=="string"&&(b(P),f("custom"),x.success(`Soubor ${n.name} načten!`))},d.readAsText(n,"utf-8")};return e.jsxs("div",{className:"max-w-6xl mx-auto px-6 py-8 space-y-6",children:[e.jsxs("div",{className:"flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-6",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-semibold text-[var(--text-secondary)] mb-1",children:"SPŠE Františka Křižíka"}),e.jsx("h2",{className:"text-2xl font-bold tracking-tight text-[var(--text-primary)]",children:"Vstup materiálů z Perplexity & Antigravity"}),e.jsx("p",{className:"text-sm text-[var(--text-secondary)] mt-1",children:"Zkopírujte Markdown odpověď z AI chatu a Studio z ní okamžitě vytvoří snímky, výpisky i interaktivní test."})]}),e.jsxs("button",{onClick:T,disabled:!i.trim(),className:"btn-primary px-6 py-3 text-sm font-bold flex items-center gap-2.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0",children:[e.jsx(J,{className:"w-5 h-5"}),e.jsx("span",{children:"Vytvořit výukové materiály"}),e.jsx(me,{className:"w-4 h-4 ml-0.5"})]})]}),e.jsxs("div",{className:"flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface-2)] p-3 rounded-xl border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex flex-wrap items-center gap-2",children:[e.jsx("span",{className:"text-xs font-bold text-[var(--text-secondary)] mr-1",children:"Rychlý vzor:"}),e.jsx("button",{onClick:()=>{b(Y),f("perplexity")},className:`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${p==="perplexity"?"bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm":"bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:"Vzor 2.Op (Perplexity Sítě)"}),e.jsx("button",{onClick:()=>{b(je),f("antigravity")},className:`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${p==="antigravity"?"bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm":"bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:"Vzor 3.Op (Antigravity Linux)"}),e.jsx("button",{onClick:()=>{b(ge),f("zerotrust")},className:`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${p==="zerotrust"?"bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm":"bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:"Vzor 4.Ky (Antigravity Zero Trust)"}),e.jsx("button",{onClick:()=>{w()},className:`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${p==="servers4op"?"bg-[var(--primary)] text-[var(--primary-text-on)] shadow-sm":"bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:"Vzor 4.Op (Servery a klienti)"}),e.jsx("button",{onClick:()=>{b(""),f("custom")},className:`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${p==="custom"&&!i?"bg-[var(--bg-inset)] text-[var(--text-primary)]":"bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:"Vyčistit pole"})]}),e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("input",{type:"file",ref:S,onChange:M,accept:".md,.txt,.markdown,.oneapp.json,.json",className:"hidden"}),e.jsxs("button",{onClick:()=>{var n;return(n=S.current)==null?void 0:n.click()},className:"btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer",children:[e.jsx(W,{className:"w-3.5 h-3.5"}),e.jsx("span",{children:"Nahrát soubor (.md, .txt, .oneapp.json)"})]})]})]}),e.jsxs("div",{className:"grid grid-cols-1 lg:grid-cols-3 gap-6",children:[e.jsxs("div",{onDragOver:$,onDragLeave:O,onDrop:L,className:`lg:col-span-2 relative flex flex-col rounded-xl border transition-all ${A?"border-[var(--primary)] ring-4 ring-[var(--primary)]/15 bg-[var(--primary-highlight)]":"border-[var(--border-default)] bg-[var(--bg-surface)]"}`,children:[e.jsxs("div",{className:"px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)] bg-[var(--bg-surface-2)] rounded-t-xl",children:[e.jsxs("span",{className:"font-mono flex items-center gap-2",children:[e.jsx(U,{className:"w-4 h-4 text-[var(--primary-hover)]"}),"Markdown / Textový editor (Ctrl+V)"]}),e.jsxs("span",{className:"[font-variant-numeric:tabular-nums]",children:[i.length," znaků"]})]}),e.jsx("textarea",{value:i,onChange:n=>{b(n.target.value),f("custom")},placeholder:"Zde vložte zkopírovaný text z chatu Perplexity nebo výstup z Antigravity (obsahující nadpisy #, odrážky, bloky kódu a otázky)...",className:"w-full h-[450px] p-4 text-xs font-mono bg-transparent text-[var(--text-primary)] resize-none focus:outline-none focus:ring-0 leading-relaxed"}),A&&e.jsxs("div",{className:"absolute inset-0 bg-[var(--primary-highlight)] backdrop-blur-xs rounded-xl flex flex-col items-center justify-center pointer-events-none text-[var(--primary-hover)]",children:[e.jsx(W,{className:"w-9 h-9 mb-2"}),e.jsx("p",{className:"font-bold text-sm",children:"Sem přetáhněte soubor .md nebo .txt"})]})]}),e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"p-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] space-y-4 shadow-sm",children:[e.jsxs("h3",{className:"text-sm font-bold text-[var(--text-primary)] flex items-center gap-2",children:[e.jsx(pe,{className:"w-4 h-4 text-[var(--primary-hover)]"}),"Přehled připraveného obsahu"]}),c?e.jsxs("div",{className:"space-y-3",children:[e.jsxs("div",{className:"p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-2.5",children:[e.jsx("div",{className:"p-2 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]",children:e.jsx(J,{className:"w-4 h-4"})}),e.jsxs("div",{children:[e.jsx("div",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Snímky prezentace"}),e.jsx("div",{className:"text-xs text-[var(--text-secondary)]",children:"Vytvořeno z nadpisů ## a ###"})]})]}),e.jsx("span",{className:"text-sm font-bold [font-variant-numeric:tabular-nums] text-[var(--primary-hover)]",children:c.slidesCount})]}),e.jsxs("div",{className:"p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-2.5",children:[e.jsx("div",{className:"p-2 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",children:e.jsx(U,{className:"w-4 h-4"})}),e.jsxs("div",{children:[e.jsx("div",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Kapitoly výpisků"}),e.jsx("div",{className:"text-xs text-[var(--text-secondary)]",children:"Pro tisk skript na A4"})]})]}),e.jsx("span",{className:"text-sm font-bold [font-variant-numeric:tabular-nums] text-emerald-700 dark:text-emerald-300",children:c.sectionsCount})]}),e.jsxs("div",{className:"p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-2.5",children:[e.jsx("div",{className:"p-2 rounded-lg bg-purple-500/12 text-purple-700 dark:text-purple-300",children:e.jsx(xe,{className:"w-4 h-4"})}),e.jsxs("div",{children:[e.jsx("div",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Banka otázek"}),e.jsx("div",{className:"text-xs text-[var(--text-secondary)]",children:"Checklisty [- x] a varianty"})]})]}),e.jsx("span",{className:"text-sm font-bold [font-variant-numeric:tabular-nums] text-purple-700 dark:text-purple-300",children:c.questionsCount})]}),e.jsxs("div",{className:"pt-2 border-t border-[var(--border-subtle)] space-y-2",children:[e.jsx("div",{className:"text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider",children:"Rozpoznané prvky v textu:"}),e.jsxs("div",{className:"flex flex-wrap gap-1.5",children:[((E=c.detectedScope)==null?void 0:E.lessonCount)&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-sky-500/12 text-sky-800 dark:text-sky-300 border border-sky-500/25",children:["Rozsah: ",c.detectedScope.lessonCount," ×"," ",Math.round((c.detectedScope.totalMinutes||135)/c.detectedScope.lessonCount)," ","min"]}),c.tablesCount>0&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-cyan-500/12 text-cyan-800 dark:text-cyan-300 border border-cyan-500/25",children:[c.tablesCount," tabulek"]}),c.terminalCount>0&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25 flex items-center gap-1",children:[e.jsx(ve,{className:"w-3.5 h-3.5"})," ",c.terminalCount,"× terminál"]}),c.codeCount>0&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-violet-500/12 text-violet-800 dark:text-violet-300 border border-violet-500/25 flex items-center gap-1",children:[e.jsx(Q,{className:"w-3.5 h-3.5"})," ",c.codeCount,"× kód"]}),c.hasMermaid&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-blue-500/12 text-blue-800 dark:text-blue-300 border border-blue-500/25 flex items-center gap-1",children:[e.jsx(he,{className:"w-3.5 h-3.5"})," Mermaid Schéma"]}),c.citationsCount>0&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-1",children:[e.jsx(G,{className:"w-3.5 h-3.5"})," ",c.citationsCount," zdrojů (",c.linksExtracted," odkazů)"]}),c.citationsCleaned>0&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-1",children:[e.jsx(G,{className:"w-3.5 h-3.5"})," ",c.citationsCleaned," citací Perplexity vyčištěno"]}),c.isJson&&e.jsxs("span",{className:"px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-500/12 text-indigo-800 dark:text-indigo-300 border border-indigo-500/25 flex items-center gap-1",children:[e.jsx(Q,{className:"w-3.5 h-3.5"})," Formát JSON"]})]}),c.questionsCount>0&&!c.isJson&&e.jsxs("div",{className:"text-xs text-emerald-800 dark:text-emerald-300 font-medium",children:[c.questionsCount," otázek, 0 prozrazených odpovědí v zadání"]})]}),c.splitPlan&&e.jsxs("div",{className:"pt-2 border-t border-[var(--border-subtle)] space-y-2",children:[e.jsxs("label",{className:"flex items-start gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:m,onChange:n=>z(n.target.checked),className:"mt-0.5 rounded"}),e.jsxs("span",{children:["Rozdělit do ",c.splitPlan.lessonCount," prezentací podle hodin (",c.splitPlan.durationPerLesson," min/hodina)"]})]}),m&&e.jsx("ul",{className:"space-y-1 pl-5 text-xs text-[var(--text-secondary)]",children:c.splitPlan.parts.map(n=>e.jsxs("li",{children:[e.jsxs("span",{className:"font-bold text-[var(--primary-hover)]",children:["Hodina ",n.partIndex,":"]})," ",n.title]},n.partIndex))})]})]}):e.jsx("div",{className:"p-6 text-center text-xs text-[var(--text-secondary)] italic",children:"Zatím nebyl vložen žádný text pro analýzu."})]}),e.jsxs("div",{className:"p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-secondary)] space-y-2",children:[e.jsxs("h4",{className:"font-bold text-[var(--text-primary)] flex items-center gap-1.5",children:[e.jsx(be,{className:"w-4 h-4 text-emerald-700 dark:text-emerald-300"}),"Podporovaný formát z Perplexity:"]}),e.jsxs("ul",{className:"space-y-1 text-xs list-disc list-inside text-[var(--text-secondary)]",children:[e.jsxs("li",{children:["Nadpisy ",e.jsx("code",{children:"#"})," pro téma, ",e.jsx("code",{children:"##"})," pro jednotlivé slajdy."]}),e.jsxs("li",{children:["Kvízové otázky zapsané jako ",e.jsx("code",{children:"- [x] správná"})," a ",e.jsx("code",{children:"- [ ] chybná"}),"."]}),e.jsxs("li",{children:["Diagramy v blocích ",e.jsx("code",{children:"```mermaid"}),"."]}),e.jsxs("li",{children:["Terminálové příkazy v ",e.jsx("code",{children:"```bash"}),"."]}),e.jsx("li",{children:"Automatické vyčištění citačních značek jako [1], [2] atd."})]})]})]})]})]})};export{Me as UniversalIngestHub};
