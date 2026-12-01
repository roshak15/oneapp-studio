const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/pptxExport-wdz4hIyn.js","assets/vendor-react-BMwTDO7l.js","assets/index-DV4DSWeX.js","assets/vendor-icons-BcPXTLdR.js","assets/vendor-firebase-C4a52oJ5.js","assets/vendor-zod-0yp7anPg.js","assets/index-DHhiKB45.css","assets/classroomPublish-CbwiQVlN.js","assets/githubPublishClient-Dd7Dkypk.js","assets/githubPublisher-DYfVeZ0s.js","assets/index-Ciy1oA9J.js","assets/vendor-jspdf-CZDWwUqe.js","assets/vendor-html2canvas-QH1iLAAe.js","assets/vendor-mermaid-utils-D48pTzNX.js"])))=>i.map(i=>d[i]);
import{_ as te,r as j,j as e}from"./vendor-react-BMwTDO7l.js";import{f as O}from"./confetti-B7CCxkcf.js";import{e as o}from"./html-CkD23J80.js";import{a as pe,e as L}from"./sanitizer-C_iYtS1p.js";import{am as wt,ak as kt,an as Ve,ao as jt,a9 as Q,ap as qe,al as $t,aq as Nt,ar as zt,ad as ge,u as St,a as Ce,b as de,d as _t,X as Ct,f as Tt}from"./index-DV4DSWeX.js";import{g as Te,H as Fe,B as Pt}from"./fonts-BhdHvEt0.js";import{d as Ht}from"./markdownExport-BVi38FOw.js";import{g as Ot,d as Pe,s as Et,v as Ue,e as At}from"./githubPublisher-DYfVeZ0s.js";import{P as Dt}from"./githubPublishClient-Dd7Dkypk.js";import{D as B,X as Mt,h as ve,F as He,i as Oe,j as Re,ab as Ee,N as ee,u as Be,a5 as ye,az as Je,S as Ke,T as We,K as Ye,l as Ze,m as Xe,U as Gt}from"./vendor-icons-BcPXTLdR.js";import"./vendor-firebase-C4a52oJ5.js";import"./vendor-zod-0yp7anPg.js";const De=(t,p)=>{const n=Array.isArray(t)?{title:p||"Výukový test",subject:"Informační technologie",author:"SPŠE",school:"VOŠ a SPŠE Františka Křižíka",summary:"",quiz_bank:t}:t;if(!Array.isArray(n.quiz_bank)||n.quiz_bank.length===0)return"// Tento dokument nemá žádné otázky v Bance úloh.";let r=`// =========================================================================
// AUTO-GENERATOR TESTU PRO GOOGLE FORMS (APPS SCRIPT)
// Dokument: ${(n.title||"").replace(/[\r\n\u2028\u2029]+/g," ")}
// Předmět: ${(n.subject||"").replace(/[\r\n\u2028\u2029]+/g," ")}
// =========================================================================
// Návod:
// 1. Otevřete https://script.new/ (vytvoří nový Google Apps Script).
// 2. Smažte veškerý kód, který tam je.
// 3. Vložte celý tento text.
// 4. Klikněte nahoře na "Spustit" (Run). Povolte přístup.
// 5. Ve spodním logu se vám objeví odkaz na hotový test!
// =========================================================================

function createSPSEQuiz() {
  var formTitle = ${JSON.stringify(`Test: ${n.title}`)};
  var formDescription = ${JSON.stringify(`Automaticky vygenerovaný test.
Škola: ${n.school||"SPŠE Františka Křižíka"}
Autor: ${n.author||"Učitel"}

${n.summary||""}`)};
  
  // Vytvoření nového formuláře
  var form = FormApp.create(formTitle);
  form.setDescription(formDescription);
  
  // Nastavení jako Kvíz (Auto-opravovací)
  form.setIsQuiz(true);
  
  var q;
`;return n.quiz_bank.forEach((a,m)=>{var d,h;const x=a.points||1,i=a.feedback?`
   .setFeedbackForIncorrect(FormApp.createFeedback().setText(${JSON.stringify(a.feedback)}).build())
   .setFeedbackForCorrect(FormApp.createFeedback().setText(${JSON.stringify(a.feedback)}).build());`:";";if(a.type==="multiple_choice"){const c=(d=a.options)!=null&&d.length?a.options:["Možnost A","Možnost B","Možnost C","Možnost D"],y=a.correct_index!==void 0?a.correct_index:0;r+=`
  // Otázka ${m+1}: Výběr z možností
  q = form.addMultipleChoiceItem();
  q.setTitle(${JSON.stringify(a.text)})
   .setPoints(${x})${i}
  q.setChoices([`,c.forEach(($,v)=>{const f=v===y?"true":"false";r+=`
    q.createChoice(${JSON.stringify(String($))}, ${f}),`}),r+=`
  ]);
`}else if(a.type==="multiple_select"){const c=(h=a.options)!=null&&h.length?a.options:["Možnost A","Možnost B","Možnost C","Možnost D"],y=new Set(Array.isArray(a.correct_indices)?a.correct_indices:[0]);r+=`
  // Otázka ${m+1}: Více správných možností
  q = form.addCheckboxItem();
  q.setTitle(${JSON.stringify(a.text)})
   .setPoints(${x})${i}
  q.setChoices([`,c.forEach(($,v)=>{const f=y.has(v)?"true":"false";r+=`
    q.createChoice(${JSON.stringify(String($))}, ${f}),`}),r+=`
  ]);
`}else if(a.type==="true_false"){const c=a.correct_index===0||["true","pravda","ano","1"].includes(String(a.correct_answer||"").trim().toLowerCase());r+=`
  // Otázka ${m+1}: Pravda / Nepravda
  q = form.addMultipleChoiceItem();
  q.setTitle(${JSON.stringify(a.text)})
   .setPoints(${x})${i}
  q.setChoices([
    q.createChoice("Pravda", ${c?"true":"false"}),
    q.createChoice("Nepravda", ${c?"false":"true"})
  ]);
`}else a.type==="short_answer"?(r+=`
  // Otázka ${m+1}: Krátká odpověď
  q = form.addTextItem();
  q.setTitle(${JSON.stringify(a.text)})
   .setPoints(${x});
`,(a.feedback||a.correct_answer)&&(r+=`  q.setHelpText(${JSON.stringify(`Nápověda / Očekávaná odpověď: ${a.correct_answer||a.feedback}`)});
`)):a.type==="open_ended"&&(r+=`
  // Otázka ${m+1}: Otevřená otázka (odstavec)
  q = form.addParagraphTextItem();
  q.setTitle(${JSON.stringify(a.text)})
   .setPoints(${x});
`,(a.feedback||a.correct_answer)&&(r+=`  q.setHelpText(${JSON.stringify(`Kritéria hodnocení: ${a.correct_answer||a.feedback}`)});
`))}),r+=`
  Logger.log('==============================================');
  Logger.log('✅ TEST BYL ÚSPĚŠNĚ VYTVOŘEN NA VAŠEM DISKU!');
  Logger.log('Odkaz pro úpravu (Učitel): ' + form.getEditUrl());
  Logger.log('Odkaz pro odeslání (Student): ' + form.getPublishedUrl());
  Logger.log('==============================================');
}
`,r},It=`/* Shared by the React canvas and the self-contained Reveal export.
   Only the slide is light; the surrounding application keeps its own theme. */
ul[data-bullet-markers="hidden"] {
  list-style: none !important;
  padding-left: 0 !important;
}

ul[data-bullet-markers="hidden"] > li::marker {
  color: transparent;
}

.presentation-preview-header {
  flex-wrap: wrap;
  gap: 0.5rem;
}

.presentation-preview-modes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.presentation-preview-modes button {
  min-height: 2rem;
  padding: 0.25rem 0.625rem;
  border-radius: 0.375rem;
  font-size: 0.75rem;
}

.presentation-preview-modes button[aria-pressed="true"] {
  background: var(--primary-highlight);
  color: var(--primary);
}

.presentation-preview-modes button:focus-visible,
.presentation-sources a:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}

.presentation-cover {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1rem;
  height: 100%;
}

.presentation-cover p,
.presentation-sources p {
  margin: 0;
}

.presentation-cover h2 {
  font-size: clamp(1.5rem, 3vw, 2.5rem);
  line-height: 1.15;
  font-weight: 700;
}

.presentation-sources {
  padding-left: 1.5em;
  list-style: decimal outside;
  overflow-wrap: anywhere;
}

.presentation-sources li {
  margin-bottom: 0.8em;
}

.presentation-sources a {
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 0.15em;
}

.presentation-sources small {
  display: block;
  color: var(--text-muted);
  font-size: 0.85em;
}

.op2-stage {
  container-type: size;
  min-height: 0;
}

.op2-slide,
.panel.op2-slide {
  --op2-blue: #1674bb;
  --op2-footer-height: 11.5%;
  --primary: var(--op2-blue);
  --primary-hover: #125c94;
  --primary-highlight: #e7f2fb;
  --accent-cyan: #125c94;
  --bg-main: #fff;
  --bg-surface: #fff;
  --bg-surface-2: #edf3f8;
  --bg-inset: #f2f6fa;
  --border-default: #cbd5e1;
  --border-strong: #b3c5d5;
  --border-subtle: #dce5ed;
  --text-primary: #203246;
  --text-muted: #4c6277;
  --text-faint: #536b80;
  color-scheme: light;
  color: var(--text-primary);
  background: #fff;
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 0;
  border-radius: 0;
  /* Vertical padding percentages use the width: 11.5% of 9/16 = 6.47%. */
  padding: 4.4% 5.25% 9% 5.25%;
  aspect-ratio: 16 / 9;
  container-type: inline-size;
  flex: none;
  width: 100%;
  max-height: 100%;
  isolation: isolate;
  font-family: "Segoe UI", Calibri, sans-serif;
}

.op2-slide .op2-heading {
  flex: none;
  margin: 0 0 2.4cqw;
  padding: 0;
  border: 0;
}

.op2-slide .op2-heading h2,
.op2-slide .presentation-cover h2 {
  color: var(--primary);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.16;
  overflow-wrap: anywhere;
  margin: 0;
}

.op2-slide .op2-heading h2 {
  font-size: clamp(18px, 4.1cqw, 44px);
}

.op2-slide .op2-content {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 1.8cqw;
  overflow: auto;
  overflow-wrap: anywhere;
  position: relative;
  z-index: 1;
  font-size: clamp(12px, 2.5cqw, 26px);
  line-height: 1.45;
}

.op2-slide .op2-content > * {
  margin-block: 0;
  flex-shrink: 0;
}

.op2-slide .op2-content > .flex-1 {
  flex-shrink: 1;
}

.op2-slide .op2-content ul {
  font-size: inherit;
  line-height: 1.45;
}

.op2-slide .op2-content li + li {
  margin-top: 0.45em;
}

.op2-slide .panel {
  background: var(--bg-inset);
  color: var(--text-primary);
  border-color: var(--border-subtle);
  box-shadow: none;
  border-radius: 0.6cqw;
}

.op2-slide .op2-content pre,
.op2-slide .op2-content code,
.op2-slide .op2-content table {
  font-size: clamp(12px, 1.85cqw, 20px);
}

.op2-slide .op2-content pre {
  white-space: pre-wrap;
}

.op2-slide .op2-content img {
  max-height: 25cqw;
  object-fit: contain;
}

.op2-slide .op2-content svg {
  max-width: 100%;
  max-height: 29cqw;
  height: auto;
}

/* V React náhledu (.op2-stage) musí být padding odvozen od šířky samotného snímku (cqw),
   nikoliv od šířky rodiče (.op2-stage), jinak na širokých monitorech ukrajuje výšku obsahu. */
.op2-stage .op2-slide {
  padding: 0;
}

.fixed .op2-stage .op2-slide {
  width: min(100%, calc(100cqh * 16 / 9));
}

.op2-stage .op2-slide .op2-heading {
  margin: 3.1cqw 4.8cqw 1.5cqw 4.8cqw;
}

.op2-stage .op2-slide .op2-heading h2 {
  font-size: clamp(18px, 3.6cqw, 44px);
}

.op2-stage .op2-slide .op2-content {
  padding: 3.1cqw 4.8cqw 7.2cqw 4.8cqw;
  gap: 1.4cqw;
  font-size: clamp(12px, 2.2cqw, 25px);
}

.op2-stage .op2-slide .op2-heading + .op2-content {
  padding-top: 0;
}

.op2-stage .op2-slide .op2-content .panel.p-4 {
  padding: 1.35cqw 1.6cqw;
}

.op2-stage .op2-slide .op2-content pre,
.op2-stage .op2-slide .op2-content pre code,
.op2-stage .op2-slide .op2-content table {
  font-size: clamp(11px, 1.46cqw, 18.5px);
  line-height: 1.38;
}

.op2-stage .op2-slide .op2-content li code,
.op2-stage .op2-slide .op2-content p code {
  font-size: 0.88em;
}

.op2-stage .op2-slide .op2-content th,
.op2-stage .op2-slide .op2-content td {
  padding: 0.42em 0.8em;
}

.op2-stage .op2-slide .op2-content svg {
  max-height: 27cqw;
}

.op2-slide .op2-content iframe {
  background: #fff;
}

.op2-slide .text-emerald-400,
.op2-slide .text-emerald-500,
.op2-slide .text-blue-400,
.op2-slide .text-amber-400 {
  color: #125c94;
}

/* highlight.js uses dark colours independently of application variables. */
.op2-slide .hljs {
  color: #24384c;
  background: #f2f6fa;
}

.op2-slide .hljs-keyword,
.op2-slide .hljs-selector-tag,
.op2-slide .hljs-built_in,
.op2-slide .hljs-title,
.op2-slide .hljs-attr,
.op2-slide .hljs-variable,
.op2-slide .hljs-meta {
  color: #125c94;
}

.op2-slide .hljs-tag,
.op2-slide .hljs-name,
.op2-slide .hljs-section {
  color: #9a3412;
}

.op2-slide .hljs-string,
.op2-slide .hljs-attribute {
  color: #23633b;
}

.op2-slide .hljs-number,
.op2-slide .hljs-literal {
  color: #8a365c;
}

.op2-slide .hljs-comment {
  color: #52667a;
}

.op2-slide .op2-footer {
  position: absolute;
  inset: auto 0 0;
  height: var(--op2-footer-height);
  box-sizing: border-box;
  padding: 0 5.25%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4%;
  color: #fff;
  z-index: 2;
  font-size: clamp(10px, 1.65cqw, 18px);
}

/* Rozšíření patičky přes celý přesah obrazovky v Reveal.js (letterboxing) */
.op2-slide .op2-footer::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: -5000px;
  left: -5000px;
  right: -5000px;
  background: var(--op2-blue);
  z-index: -1;
  pointer-events: none;
}

.op2-slide .op2-logo {
  display: block;
  width: 26%;
  height: auto;
  aspect-ratio: 594.96 / 141.75;
  object-fit: contain;
  flex-shrink: 0;
  margin: 0;
  border: 0;
  box-shadow: none;
  background: transparent;
}

.op2-slide .op2-footer-subject {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  text-align: right;
}

.op2-slide .op2-footer-page {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.op2-slide .presentation-cover {
  gap: 2.4cqw;
}

.op2-slide .presentation-cover h2 {
  font-size: clamp(24px, 5.6cqw, 62px);
}

.op2-slide .presentation-cover .cover-subject {
  color: var(--primary);
  font-weight: 600;
}

.op2-slide .presentation-cover .cover-author {
  color: var(--text-muted);
  font-size: 0.8em;
}

/* Reveal scales this 1200 × 675 canvas as a whole. Do not pin its section. */
.reveal .op2-slide {
  width: 1200px;
  height: 675px;
  padding: 48px 63px 103px;
  text-align: left;
}

.reveal .op2-slide .op2-content {
  font-size: 27px;
}

.reveal .op2-slide .op2-heading h2 {
  font-size: 44px;
}

.reveal .op2-slide .presentation-cover h2 {
  font-size: 60px;
}

.reveal .op2-slide .presentation-cover {
  align-items: flex-start;
}

.reveal .op2-slide .op2-content > ul {
  display: flex;
  flex-direction: column;
  gap: 0.4em;
  padding-left: 1.5em;
}

.reveal .op2-slide .op2-content li + li {
  margin: 0;
}

.reveal .op2-slide {
  overflow: visible !important;
}

.reveal .op2-slide .op2-footer {
  font-size: 18px;
}

/* Modrý barevný režim OP2 šablony */
.op2-slide[data-op2-scheme="blue"],
.panel.op2-slide[data-op2-scheme="blue"] {
  background: var(--op2-blue, #1674bb) !important;
  color: #ffffff !important;
  --bg-main: var(--op2-blue, #1674bb);
  --bg-surface: var(--op2-blue, #1674bb);
  --bg-surface-2: rgba(255, 255, 255, 0.12);
  --bg-inset: rgba(0, 0, 0, 0.22);
  --border-default: rgba(255, 255, 255, 0.25);
  --border-strong: rgba(255, 255, 255, 0.4);
  --border-subtle: rgba(255, 255, 255, 0.18);
  --text-primary: #ffffff;
  --text-muted: #d0e6f7;
  --text-faint: #b4d8f3;
  color-scheme: dark;
}

.op2-slide[data-op2-scheme="blue"] .op2-heading h2,
.op2-slide[data-op2-scheme="blue"] .presentation-cover h2,
.op2-slide[data-op2-scheme="blue"] .presentation-cover .cover-subject {
  color: #ffffff !important;
}

.op2-slide[data-op2-scheme="blue"] .presentation-cover .cover-author {
  color: #d0e6f7 !important;
}

.op2-slide[data-op2-scheme="blue"] .op2-footer {
  color: #ffffff !important;
}

.op2-slide[data-op2-scheme="blue"] .op2-footer::before {
  background: #0d4e80 !important;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
}

.op2-slide[data-op2-scheme="blue"] .panel {
  background: rgba(0, 0, 0, 0.25) !important;
  border-color: rgba(255, 255, 255, 0.2) !important;
  color: #ffffff !important;
}

.op2-slide[data-op2-scheme="blue"] .slide-terminal {
  background: #061e33 !important;
  border-color: rgba(255, 255, 255, 0.2) !important;
}

.op2-slide[data-op2-scheme="blue"] .slide-terminal pre {
  color: #f1f5f9 !important;
}

.op2-slide[data-op2-scheme="blue"] .terminal-command {
  color: #67e8f9 !important;
}

.op2-slide[data-op2-scheme="blue"] .hljs {
  color: #f1f5f9 !important;
  background: #061e33 !important;
}

.op2-slide[data-op2-scheme="blue"] .hljs-keyword,
.op2-slide[data-op2-scheme="blue"] .hljs-selector-tag,
.op2-slide[data-op2-scheme="blue"] .hljs-built_in,
.op2-slide[data-op2-scheme="blue"] .hljs-title {
  color: #93c5fd !important;
}

.op2-slide[data-op2-scheme="blue"] .hljs-string,
.op2-slide[data-op2-scheme="blue"] .hljs-attribute {
  color: #86efac !important;
}

.op2-slide[data-op2-scheme="blue"] .hljs-comment {
  color: #94a3b8 !important;
}

.op2-slide[data-op2-scheme="blue"] .text-emerald-400,
.op2-slide[data-op2-scheme="blue"] .text-emerald-500,
.op2-slide[data-op2-scheme="blue"] .text-blue-400,
.op2-slide[data-op2-scheme="blue"] .text-amber-400 {
  color: #7dd3fc !important;
}

/* Úprava Mermaid diagramů pro OP2 šablonu (jak světlou, tak modrou) */
.reveal .op2-slide .mermaid,
.op2-slide .op2-mermaid-frame {
  line-height: 1.25;
}

.op2-slide .op2-mermaid-frame {
  background: #f8fafc !important;
  border: 1px solid #dbe5f0 !important;
  box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
}

.op2-slide[data-op2-scheme="blue"] .op2-mermaid-frame {
  background: rgba(6, 30, 51, 0.55) !important;
  border: 1px solid rgba(125, 211, 252, 0.25) !important;
}

.op2-slide .mermaid svg,
.op2-slide .op2-mermaid-frame svg {
  overflow: visible !important;
  max-width: 100% !important;
  max-height: 100% !important;
  height: auto !important;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .node rect,
.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .cluster rect {
  rx: 10px;
  ry: 10px;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .actor {
  rx: 8px;
  ry: 8px;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel rect {
  fill: #ffffff !important;
  opacity: 0.92 !important;
  rx: 6px;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel foreignObject {
  overflow: visible !important;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel .labelBkg {
  background-color: #ffffff !important;
  color: #0f172a !important;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 1px 6px;
  white-space: nowrap;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel,
.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel span,
.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel p,
.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .edgeLabel div {
  color: #0f172a !important;
  fill: #0f172a !important;
  font-weight: 600 !important;
  font-size: 13px !important;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .messageText {
  font-weight: 600 !important;
  fill: #0f172a !important;
}

.op2-slide[data-op2-scheme="white"] .op2-mermaid-frame svg .flowchart-link {
  stroke-width: 2px !important;
}

.op2-slide[data-op2-scheme="blue"] .mermaid svg .node rect,
.op2-slide[data-op2-scheme="blue"] .mermaid svg .node polygon,
.op2-slide[data-op2-scheme="blue"] .mermaid svg .node circle,
.op2-slide[data-op2-scheme="blue"] .mermaid svg .node path {
  fill: #0d4e80 !important;
  stroke: #7dd3fc !important;
  stroke-width: 1.5px !important;
}

.op2-slide[data-op2-scheme="blue"] .mermaid svg .node .label,
.op2-slide[data-op2-scheme="blue"] .mermaid svg .node text,
.op2-slide[data-op2-scheme="blue"] .mermaid svg .node span {
  color: #ffffff !important;
  fill: #ffffff !important;
  font-weight: 500 !important;
}

.op2-slide[data-op2-scheme="blue"] .mermaid svg .edgePath .path,
.op2-slide[data-op2-scheme="blue"] .mermaid svg .flowchart-link {
  stroke: #93c5fd !important;
  stroke-width: 1.5px !important;
}

.op2-slide[data-op2-scheme="blue"] .mermaid svg .marker,
.op2-slide[data-op2-scheme="blue"] .mermaid svg marker path {
  fill: #93c5fd !important;
  stroke: #93c5fd !important;
}

.op2-slide[data-op2-scheme="blue"] .mermaid svg .edgeLabel {
  background-color: #061e33 !important;
  color: #d0e6f7 !important;
  fill: #d0e6f7 !important;
}



/* Vynucení viditelnosti pro letterbox bleed u transformovaných divů (vypne 3D clipping, který občas dělá Chrome) */
.reveal .slides {
  perspective: none !important;
  transform-style: flat !important;
  overflow: visible !important;
}
`,we="https://cdnjs.cloudflare.com/ajax/libs/reveal.js/4.5.0",Lt="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0",Qe="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js";function Vt(){return{subjectTheme:kt(),colorScheme:wt()}}function ce(t,p=!1){if(t){if(p&&/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(t)||p&&/^data:image\/svg\+xml(?:;charset=[\w-]+)?(?:;base64)?,/i.test(t))return t;try{const n=new URL(t);return["https:","http:"].includes(n.protocol)?n.href:void 0}catch{return}}}function Ft(t){var p,n,r,a;if(t.type==="code_walkthrough"&&t.content.code){const m=t.content.code;return`<div class="slide-code" style="text-align:left;margin-top:15px;"><pre style="width:100%;box-sizing:border-box;margin:0;"><code class="language-${o(m.language||"cpp")}"${m.highlight_lines?` data-line-numbers="${o(m.highlight_lines)}"`:""} style="padding:16px;border-radius:10px;font-size:0.55em;line-height:1.4;">${o(m.snippet)}</code></pre></div>`}if(t.type==="terminal_output"&&t.content.terminal)return`<div class="slide-terminal" style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:16px;text-align:left;font-family:monospace;font-size:0.55em;margin-top:15px;box-shadow:0 10px 25px rgba(0,0,0,0.5);"><div class="terminal-command" style="color:#4ade80;font-weight:bold;margin-bottom:8px;display:flex;align-items:center;gap:6px;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#ef4444;"></span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#eab308;"></span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#22c55e;"></span><span style="margin-left:8px;">spse@lab:~$ ${o(t.content.terminal.command)}</span></div><pre style="color:#e2e8f0;margin:0;white-space:pre-wrap;line-height:1.4;">${o(t.content.terminal.output)}</pre></div>`;if(t.type==="embed"&&t.content.embed){const m=t.content.embed,x=ce(m.url);return x?`<div class="slide-embed"><iframe src="${o(x)}" title="${o(m.title||"Vložený obsah")}" allowfullscreen loading="lazy" referrerpolicy="no-referrer"></iframe></div>`:`<p class="media-fallback">${o(m.title||"Vložený obsah")} — chybí platná HTTP(S) adresa.</p>`}if(t.type==="network_topology"&&t.content.mermaid_diagram)return`<div class="mermaid" style="margin-top:15px;text-align:center;">${o(qe(t.content.mermaid_diagram))}</div>`;if(t.type==="table"&&((p=t.content.table)!=null&&p.headers.length)){const m=t.content.table;return`<div class="slide-table"><table><thead><tr>${m.headers.map(x=>`<th scope="col">${o(x)}</th>`).join("")}</tr></thead><tbody>${(m.rows||[]).map(x=>`<tr>${x.map(i=>`<td>${o(i)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`}if(t.type==="image"&&((n=t.content.images)!=null&&n.length))return`<div class="slide-gallery" data-image-count="${t.content.images.length}">${t.content.images.map(m=>{const x=ce(m.url,!0);return`<figure>${x?`<img src="${o(x)}" alt="${o(m.caption||"Obrázek snímku")}" loading="lazy">`:'<p class="media-fallback">Chybí platná adresa obrázku.</p>'}${m.caption?`<figcaption>${o(m.caption)}</figcaption>`:""}</figure>`}).join("")}</div>`;if(t.type==="blocks"&&((r=t.content.blocks)!=null&&r.length)){const m=t.content.blocks_style||"grid";let x;return m==="list"?x=`<div class="slide-blocks" style="display:flex;flex-direction:column;gap:12px;width:100%;max-width:800px;margin:0 auto;padding:0 10px;overflow-y:auto;min-height:0;">${t.content.blocks.map((i,d)=>{const h=i.icon||String(d+1);return`<div class="visual-block" style="display:flex;align-items:center;padding:12px;border-radius:12px;text-align:left;"><div style="${h.length>2?"padding:4px 10px;border-radius:6px;font-size:12px;width:fit-content;":"width:36px;height:36px;border-radius:50%;font-size:16px;"}background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;margin-right:16px;flex-shrink:0;box-shadow:0 2px 4px rgba(0,0,0,0.1);line-height:1;text-align:center;">${o(h)}</div><div>${i.title?`<h4 style="margin:0 0 4px 0;font-size:0.9em;font-weight:bold;">${o(i.title)}</h4>`:""}<p style="margin:0;font-size:0.75em;line-height:1.4;white-space:pre-wrap;opacity:0.9;">${o(i.text)}</p></div></div>`}).join("")}</div>`:m==="timeline"?x=`<div class="slide-blocks" style="display:flex;flex-direction:column;gap:0;width:100%;max-width:700px;margin:0 auto;padding:0 10px;overflow-y:auto;min-height:0;position:relative;">
        <div style="position:absolute;left:34px;top:10px;bottom:10px;width:2px;background:rgba(128,128,128,0.3);"></div>
        ${t.content.blocks.map((i,d)=>{const h=i.icon||String(d+1);return`<div style="display:flex;padding:12px 0;position:relative;"><div style="${h.length>2?"padding:2px 8px;border-radius:6px;font-size:11px;width:fit-content;margin-top:4px;":"width:28px;height:28px;border-radius:50%;font-size:12px;margin-top:4px;margin-left:11px;"}background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;position:relative;z-index:10;box-shadow:0 2px 4px rgba(0,0,0,0.2);line-height:1;text-align:center;">${o(h)}</div><div class="visual-block" style="margin-left:20px;flex:1;padding:12px;border-radius:12px;text-align:left;">${i.title?`<h4 style="margin:0 0 4px 0;font-size:0.9em;font-weight:bold;">${o(i.title)}</h4>`:""}<p style="margin:0;font-size:0.75em;line-height:1.4;white-space:pre-wrap;opacity:0.9;">${o(i.text)}</p></div></div>`}).join("")}</div>`:x=`<div class="slide-blocks" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:16px;width:100%;padding:0 10px;overflow-y:auto;min-height:0;">${t.content.blocks.map((i,d)=>{const h=i.icon||String(d+1);return`<div class="visual-block"><div style="${h.length>2?"padding:4px 10px;border-radius:6px;font-size:12px;width:fit-content;":"width:32px;height:32px;border-radius:50%;font-size:14px;"}background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;margin-bottom:10px;box-shadow:0 2px 4px rgba(0,0,0,0.1);line-height:1;text-align:center;">${o(h)}</div>${i.title?`<h4 style="margin:0 0 6px 0;font-size:0.9em;font-weight:bold;">${o(i.title)}</h4>`:""}<p style="margin:0;font-size:0.75em;line-height:1.4;white-space:pre-wrap;opacity:0.9;">${o(i.text)}</p></div>`}).join("")}</div>`,`<div style="display:flex;flex-direction:column;align-items:center;width:100%;height:100%;">${(a=t.content.bullet_points)!=null&&a[0]?`<p style="text-align:center;font-size:0.9em;opacity:0.8;margin-bottom:16px;flex-shrink:0;">${o(t.content.bullet_points[0])}</p>`:""}${x}${t.content.bullet_points&&t.content.bullet_points.length>1?`<div style="margin-top:20px;background:rgba(234, 179, 8, 0.15);color:#eab308;border:1px solid rgba(234, 179, 8, 0.3);padding:10px 14px;border-radius:8px;display:flex;align-items:center;gap:10px;width:100%;max-width:800px;font-size:0.75em;flex-shrink:0;"><div style="width:20px;height:20px;background:#eab308;color:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;font-size:12px;">⚡</div><p style="margin:0;"><strong>Zapamatuj si:</strong> ${o(t.content.bullet_points.slice(1).join(`
`))}</p></div>`:""}</div>`}return""}function Ut(t,p){const n=Te(t.font_heading,Fe),r=Te(t.font_body,Pt),{subjectTheme:a,colorScheme:m}=p,x=Ve[a].palette,i=jt(a),d=t.template==="op2",h=l=>`<footer class="op2-footer"><img class="op2-logo" src="${o($t)}" alt="SPŠE Františka Křižíka" width="594.96" height="141.75"><span class="op2-footer-subject">${o(t.subject)}</span><span class="op2-footer-page">${o(l)}</span></footer>`,c=l=>d?(l??t.op2_color_scheme??"white")==="blue"?Q:"#ffffff":m==="light"?"#f8fafc":"#0b0f19",y=(l,N,g,b="content",k,z,K,P,ke,je,me,xe)=>{const re=k?`<aside class="notes">${o(k)}</aside>`:"",D=z??n,U=ke??t.op2_color_scheme??"white",W=P??t.watermark_opacity??(U==="blue"?.06:.035),oe=je??t.text_color,M=me??t.color_heading??oe,ae=xe??t.color_body??oe,Y=ae?`color:${o(ae)} !important;`:"",se=[D?`font-family:${o(D)}`:"",M?`color:${o(M)} !important`:""].filter(Boolean).join(";"),Z=se?` style="${se};"`:"",X=c(U);if(d){const ue=K??t.watermark??!0,H=`<svg width="260" height="260" viewBox="0 0 24 24" fill="none" stroke="${U==="blue"?"#ffffff":Q}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;right:-20px;bottom:-20px;opacity:${W};pointer-events:none;z-index:0;">`+Ve[a].watermarkPaths+"</svg>";return`<section data-page-kind="${b}" data-background-color="${X}"><div class="op2-slide" data-op2-scheme="${U}" style="--op2-blue:${Q};${Y}">${ue?H:""}<header class="op2-heading"><h2${Z}>${o(l)}</h2></header><div class="op2-content">${N}</div>${h(g)}</div>${re}</section>`}const ie=M??x.titleColor;return`<section data-page-kind="${b}" data-background-color="${X}"><div style="position:relative;overflow:hidden;box-sizing:border-box;padding:30px 40px;text-align:left;width:100%;height:100%;display:flex;flex-direction:column;${Y}">${i}<h2 style="color:${ie};border-bottom:2px solid ${x.border};padding-bottom:12px;margin-bottom:24px;position:relative;z-index:1;font-size:1.4em;line-height:1.2;text-align:left;flex-shrink:0;${D?`font-family:${o(D)};`:""}">${o(l)}</h2><div style="position:relative;z-index:1;overflow:auto;max-height:500px;">${N}</div></div>${re}</section>`};function $(l,N,g){switch(l.kind){case"markdown_prose":return`<p style="font-size:0.62em;line-height:1.5;margin:0 0 10px 0;">${pe(l.markdown)}</p>`;case"bullets":{if(!l.items.length)return"";const b=l.ordered?"ol":"ul";return`<${b}${!l.ordered&&!N?' data-bullet-markers="hidden"':""}${g?"":` style="text-align:left;font-size:0.62em;line-height:1.55;margin:0 0 10px 0;padding-left:${l.ordered||N?"1.5em":"0"};display:flex;flex-direction:column;gap:8px;${!l.ordered&&!N?"list-style:none;":""}"`}>${l.items.map(k=>`<li style="margin-bottom:3px;">${pe(k)}</li>`).join("")}</${b}>`}case"code":return`<div class="slide-code" style="text-align:left;margin-top:10px;">${l.filename?`<div style="font-size:0.45em;font-family:monospace;opacity:0.75;margin-bottom:4px;">${o(l.filename)}</div>`:""}<pre style="width:100%;box-sizing:border-box;margin:0;"><code class="language-${o(l.language||"text")}" style="padding:14px;border-radius:10px;font-size:0.52em;line-height:1.38;">${o(l.snippet)}</code></pre></div>`;case"terminal":return`<div class="slide-terminal" style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:14px;text-align:left;font-family:monospace;font-size:0.52em;margin-top:10px;"><div class="terminal-command" style="color:#4ade80;font-weight:bold;margin-bottom:6px;"><span>${o(l.prompt||"spse@lab:~$")} ${o(l.command)}</span></div>${l.output?`<pre style="color:#e2e8f0;margin:0;white-space:pre-wrap;line-height:1.38;">${o(l.output)}</pre>`:""}</div>`;case"table":return l.headers.length?`<div class="slide-table"><table><thead><tr>${l.headers.map(b=>`<th scope="col">${o(b)}</th>`).join("")}</tr></thead><tbody>${l.rows.map(b=>`<tr>${b.map(k=>`<td>${o(k)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:"";case"callout":return`<div style="margin-top:10px;padding:10px 14px;border-left:4px solid #3b82f6;background:rgba(59,130,246,0.08);border-radius:6px;font-size:0.58em;"><strong>${o(l.title)}</strong><div>${o(l.markdown)}</div></div>`;case"mermaid":return`<div class="mermaid" style="margin-top:12px;text-align:center;">${o(qe(l.code))}</div>`;case"image":{const b=ce(l.url,!0);return`<figure style="margin:10px 0;text-align:center;">${b?`<img src="${o(b)}" alt="${o(l.alt)}" loading="lazy" style="max-height:280px;">`:'<p class="media-fallback">Chybí platná adresa obrázku.</p>'}${l.caption?`<figcaption>${o(l.caption)}</figcaption>`:""}</figure>`}case"embed":{const b=ce(l.url);return b?`<div class="slide-embed"><iframe src="${o(b)}" title="${o(l.title||"Vložený obsah")}" allowfullscreen loading="lazy" referrerpolicy="no-referrer"></iframe></div>`:`<p class="media-fallback">${o(l.title||"Vložený obsah")} — chybí platná HTTP(S) adresa.</p>`}default:return""}}function v(l,N,g){const b=(l.primaryBlocks||[]).map(z=>$(z,N,g)).join(""),k=(l.secondaryBlocks||[]).map(z=>$(z,N,g)).join("");return(l.layout==="split_2col"||k)&&k?`<div class="slide-split-2col" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start;"><div>${b}</div><div>${k}</div></div>`:b+k}const f=t.slides.map((l,N)=>{var K;const g=l.show_bullet_markers??t.show_bullet_markers??!0,k=Array.isArray(l.primaryBlocks)&&l.primaryBlocks.length>0||Array.isArray(l.secondaryBlocks)&&l.secondaryBlocks.length>0?v(l,g,d):((K=l.content.bullet_points)!=null&&K.length?`<ul${g?"":' data-bullet-markers="hidden"'}${d?"":` style="text-align:left;font-size:0.65em;line-height:1.6;margin:0;padding-left:${g?"1.5em":"0"};display:flex;flex-direction:column;gap:10px;${g?"":"list-style:none;"}"`}>${l.content.bullet_points.map(P=>`<li style="margin-bottom:4px;">${pe(P)}</li>`).join("")}</ul>`:"")+Ft(l),z=Te(l.font_heading,Fe);return y(l.title,k,`${N+1} / ${t.slides.length}`,"content",l.teacher_notes,z,l.watermark,l.watermark_opacity,l.op2_color_scheme,l.text_color,l.color_heading,l.color_body)}).join(`
`),w=t.sources??[],ne=[];for(let l=0;l<w.length;l+=4){const N=w.slice(l,l+4).map(g=>{const b=ce(g.url),k=b?`<a href="${o(b)}" target="_blank" rel="noopener noreferrer">${o(g.title)}</a>`:o(g.title),z=[g.kind,g.locator].filter(Boolean).join(" · ");return`<li><p>${k}</p>${g.url?`<small>${o(g.url)}</small>`:""}${z?`<small>${o(z)}</small>`:""}</li>`}).join("");ne.push(y("Použité zdroje",`<ol class="presentation-sources" start="${l+1}">${N}</ol>`,`Zdroje ${l/4+1} / ${Math.ceil(w.length/4)}`,"sources"))}const A=t.op2_color_scheme??"white",V=c(A),J=d?`<section data-page-kind="cover" data-background-color="${V}"><div class="op2-slide" data-op2-scheme="${A}" style="--op2-blue:${Q}"><div class="op2-content"><div class="presentation-cover"><p class="cover-subject">${o(t.subject)}</p><h2>${o(t.title)}</h2><p class="cover-author">${o(t.author)}</p></div></div>${h("Úvod")}</div></section>`:`<section data-page-kind="cover" data-background-color="${V}">
      <div style="position:relative;overflow:hidden;box-sizing:border-box;padding:30px;text-align:center;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        ${i}
        <h1 style="color:${x.titleColor};font-size:1.7em;line-height:1.2;margin-bottom:0.3em;max-width:900px;position:relative;z-index:1;">${o(t.title)}</h1>
        <h3 style="color:#94a3b8;font-size:0.95em;font-weight:500;margin-bottom:1.5em;position:relative;z-index:1;">${o(t.subject)}</h3>
        <p style="color:#64748b;font-size:0.7em;letter-spacing:0.05em;text-transform:uppercase;position:relative;z-index:1;">${o(t.author||"SPŠE")}</p>
      </div>
    </section>`,F=d?A==="blue"?Q:"#ffffff":m==="light"?"#f8fafc":"#0b0f19";return`<!DOCTYPE html>
<html lang="cs" data-subject-theme="${a}" data-theme="${d?A==="blue"?"dark":"light":m}" data-template="${d?"op2":"default"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>${o(t.title)} - SPŠE</title>
  <link rel="stylesheet" href="${we}/reveal.min.css">
  <link rel="stylesheet" href="${we}/theme/black.min.css">
  <link rel="stylesheet" href="${Lt}/styles/vs2015.min.css">
  <script src="${Qe}"><\/script>
  <style>
    html, body {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
      background-color: ${F};
    }
    .reveal {
      width: 100vw;
      height: 100vh;
      background-color: ${F};
      color: ${d?A==="blue"?"#ffffff":"#203246":"#f1f5f9"};
      font-family: ${r?o(r):d?'"Segoe UI", Calibri, sans-serif':'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'};
    }
    .reveal .slides {
      text-align: left;
    }
    .reveal h1, .reveal h2, .reveal h3 {
      font-weight: 700;
      letter-spacing: -0.02em;
      text-transform: none;
      ${n?`font-family: ${o(n)} !important;`:""}
    }
    .reveal pre {
      box-shadow: none;
      width: 100%;
      margin: 10px 0;
    }
    .reveal .mermaid {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;
      margin: 15px auto;
      overflow: visible;
    }
    .reveal .mermaid svg {
      max-width: 100% !important;
      max-height: 420px !important;
      height: auto !important;
      overflow: visible !important;
    }
    ul[data-bullet-markers="hidden"] { list-style: none !important; padding-left: 0 !important; }
    ul[data-bullet-markers="hidden"] > li::marker { color: transparent; }
    .slide-embed { width:100%;height:400px;border:1px solid #64748b;border-radius:10px;overflow:hidden;margin-top:15px; }
    .slide-table { overflow:auto;margin-top:15px;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.15);border:1px solid rgba(128,128,128,0.2); }
    .slide-table table { width:100%;font-size:0.55em;border-collapse:collapse;background:rgba(255,255,255,0.03); }
    html[data-theme="light"] .slide-table table { background:rgba(0,0,0,0.02); }
    .slide-table th, .slide-table td { padding:0.6em 0.9em;text-align:left;overflow-wrap:anywhere;border:none; }
    .slide-table th { font-weight:700;background:#3b82f6;color:#fff;text-transform:uppercase;letter-spacing:0.05em;font-size:0.9em; }
    .slide-table tr:nth-child(even) { background:rgba(255,255,255,0.02); }
    html[data-theme="light"] .slide-table tr:nth-child(even) { background:rgba(0,0,0,0.03); }
    .slide-table tr:hover { background:rgba(255,255,255,0.06); }
    html[data-theme="light"] .slide-table tr:hover { background:rgba(0,0,0,0.06); }
    .visual-block { background:rgba(255,255,255,0.08);padding:14px;border-radius:12px;text-align:left;min-height:100px;display:flex;flex-direction:column; }
    html[data-theme="light"] .visual-block { background:rgba(0,0,0,0.04);border:1px solid rgba(0,0,0,0.05); }
    .slide-gallery { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:15px; }
    .slide-gallery[data-image-count="1"] { grid-template-columns:minmax(0,1fr); }
    .slide-gallery figure { margin:0;text-align:center;min-width:0; }
    .slide-gallery img { max-width:100%;max-height:320px;object-fit:contain;margin:0; }
    @media (max-width: 768px) { .slide-split-2col { grid-template-columns: minmax(0, 1fr) !important; } }
    .slide-gallery figcaption, .media-fallback { font-size:20px;line-height:1.4; }
    .presentation-sources { font-size:25px;line-height:1.4;overflow-wrap:anywhere;padding-left:1.5em; }
    .presentation-sources p { margin:0; }
    .presentation-sources li { margin-bottom:0.7em; }
    .presentation-sources small { display:block;font-size:0.8em; }
    .presentation-sources a { text-decoration:underline; }
    ${d?It:""}
    ${d?`
    .reveal .op2-slide .slide-terminal { background:#f2f6fa !important;border-color:#cbd5e1 !important;box-shadow:none !important; }
    .reveal .op2-slide .terminal-command { color:#125c94 !important; }
    .reveal .op2-slide .slide-terminal pre { color:#203246 !important; }
    .reveal .op2-slide .slide-code code { font-size:20px !important;max-height:none; }
    .reveal .op2-slide .slide-embed { height:350px; }
    .reveal .op2-slide .mermaid svg { width:100%;max-width:100% !important;max-height:390px;height:auto !important; }
    .reveal .controls, .reveal .progress { color:${Q}; }
    .reveal .slide-number { bottom:90px; }
    `:""}
  </style>
</head>
<body>
  <div class="reveal"><div class="slides">
    ${J}
    ${f}
    ${ne.join(`
`)}
  </div></div>
  <script src="${we}/reveal.min.js"><\/script>
  <script src="${we}/plugin/highlight/highlight.min.js"><\/script>
  <script>
      if (window.mermaid) mermaid.initialize({ startOnLoad: false, theme: '${d?A==="blue"?"dark":"default":"dark"}', securityLevel: 'strict', suppressErrorRendering: true });
      Reveal.initialize({
        width: 1200,
        height: 675,
        margin: 0.04,
        minScale: 0.2,
        maxScale: 2.0,
        controls: true,
        progress: true,
        center: true,
        hash: true,
        slideNumber: ${d?"false":"'c/t'"},
        transition: 'none',
        backgroundTransition: 'none',
        plugins: [ RevealHighlight ]
      }).then(function() {
        // An invalid diagram must not stop the presentation or the other media.
        document.querySelectorAll('.mermaid').forEach(function(node, index) {
          if (!window.mermaid) return;
          var raw = node.textContent || '';
          var cleaned = raw.replace(/\\[([^\\]"'*?\\([^\\"'*?\\)]*?\\)[^\\]"'*?]*?)\\]/g, '["$1"]').replace(/;\\s*$/gm, '');
          mermaid.render('export-diagram-' + index, cleaned).then(function(result) {
            node.innerHTML = result.svg;
          }).catch(function() {
            node.setAttribute('role', 'alert');
            node.textContent = 'Diagram se nepodařilo vykreslit. Zdrojový zápis: ' + raw;
          });
        });
      });
  <\/script>
</body>
</html>`}function Rt(t){switch(t.kind){case"markdown_prose":return`<p>${o(t.markdown)}</p>`;case"bullets":{const p=t.ordered?"ol":"ul";return`<${p} style="margin: 8px 0; padding-left: 20px;">${t.items.map(n=>`<li>${pe(n)}</li>`).join("")}</${p}>`}case"code":return`<pre style="background:#0f172a; color:#4ade80; padding:12px; border-radius:6px; font-size:11px;"><code>${o(t.snippet)}</code></pre>`;case"terminal":return`<div style="background:#020617; color:#4ade80; padding:12px; border-radius:6px; font-family:monospace; font-size:11px; margin: 12px 0;"><div style="color:#22c55e; margin-bottom:4px;">${o(t.prompt?`${t.prompt} `:"$ ")}${o(t.command)}</div><pre style="color:#e2e8f0; margin:0; white-space:pre-wrap;">${o(t.output)}</pre></div>`;case"callout":{let p="#38bdf8",n="#f0f9ff";return t.variant==="tip"?(p="#22c55e",n="#f0fdf4"):t.variant==="warning"?(p="#ef4444",n="#fef2f2"):t.variant==="exam"&&(p="#eab308",n="#fefce8"),`<div style="margin:12px 0; padding:10px 14px; border-left:4px solid ${p}; background:${n}; border-radius: 4px;"><strong style="color:${p}; text-transform:uppercase; font-size:11px; display:block; margin-bottom:4px;">${o(t.title)}</strong><div style="font-size:12px; color:#333; line-height:1.5;">${o(t.markdown)}</div></div>`}case"mermaid":return`<div class="mermaid" style="margin:12px 0; text-align:center;">${o(t.code)}</div>`;case"table":return`<table style="width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 11px; text-align: left;"><thead><tr style="background: #f1f5f9;">${t.headers.map(p=>`<th style="border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${o(p)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(p=>`<tr>${p.map(n=>`<td style="border: 1px solid #cbd5e1; padding: 8px;">${o(n)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;default:return""}}function et(t,p=!1){var x,i;const n=t.level===1?"h2":t.level===3||p?"h3":"h2",r=n==="h3"?"color:#0369a1; font-size:13px; margin-bottom:6px;":"color:#0284c7; font-size:16px;";let a;if(t.blocks&&t.blocks.length>0)a=t.blocks.map(Rt).join("");else{const d=(x=t.bullet_points)!=null&&x.length?`<ul style="margin: 8px 0; padding-left: 20px;">${t.bullet_points.map(f=>`<li>${pe(f)}</li>`).join("")}</ul>`:"",h=t.code?`<pre style="background:#0f172a; color:#4ade80; padding:12px; border-radius:6px; font-size:11px;"><code>${o(t.code.snippet)}</code></pre>`:"",c=t.terminal?`<div style="background:#020617; color:#4ade80; padding:12px; border-radius:6px; font-family:monospace; font-size:11px; margin: 12px 0;"><div style="color:#22c55e; margin-bottom:4px;">$ ${o(t.terminal.command)}</div><pre style="color:#e2e8f0; margin:0; white-space:pre-wrap;">${o(t.terminal.output)}</pre></div>`:"";let y="";if(t.callout){let f="#38bdf8",w="#f0f9ff";t.callout.type==="tip"?(f="#22c55e",w="#f0fdf4"):t.callout.type==="warning"?(f="#ef4444",w="#fef2f2"):t.callout.type==="exam"&&(f="#eab308",w="#fefce8"),y=`<div style="margin:16px 0; padding:12px 16px; border-left:4px solid ${f}; background:${w}; border-radius: 4px;"><strong style="color:${f}; text-transform:uppercase; font-size:11px; letter-spacing:0.5px; display:block; margin-bottom:4px;">${o(typeof t.callout.title=="string"?t.callout.title:JSON.stringify(t.callout.title))}</strong><div style="font-size:12px; color:#333; line-height:1.5;">${o(typeof t.callout.content=="string"?t.callout.content:JSON.stringify(t.callout.content))}</div></div>`}const $=t.mermaid_diagram?`<div class="mermaid" style="margin:12px 0; text-align:center;">${o(typeof t.mermaid_diagram=="string"?t.mermaid_diagram:JSON.stringify(t.mermaid_diagram))}</div>`:"";let v="";t.table&&t.table.headers&&t.table.rows&&(v='<table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 11px; text-align: left;"><thead><tr style="background: #f1f5f9;">'+(Array.isArray(t.table.headers)?t.table.headers:[]).map(f=>`<th style="border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${o(typeof f=="object"?JSON.stringify(f):String(f))}</th>`).join("")+"</tr></thead><tbody>"+(Array.isArray(t.table.rows)?t.table.rows:[]).map(f=>"<tr>"+(Array.isArray(f)?f:[String(f)]).map(w=>`<td style="border: 1px solid #cbd5e1; padding: 8px;">${o(typeof w=="object"?JSON.stringify(w):String(w))}</td>`).join("")+"</tr>").join("")+"</tbody></table>"),a=`<p>${o(t.content)}</p>${d}${y}${h}${c}${v}${$}`}const m=(i=t.subsections)!=null&&i.length?t.subsections.map(d=>et(d,!0)).join(""):"";return`<div style="${p?"margin: 12px 0 12px 16px;":"margin-bottom:24px; page-break-inside:avoid;"}"><${n} style="${r}">${o(t.title)}</${n}>${a}${m}</div>`}function tt(t){var i,d,h;const p=(i=t.learning_objectives)!=null&&i.length?'<div style="margin: 16px 0; padding: 12px 16px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px;"><strong style="color: #166534; font-size: 12px; display: block; margin-bottom: 6px;">CÍLE KAPITOLY:</strong><ul style="margin: 0; padding-left: 20px; font-size: 11px; color: #15803d;">'+t.learning_objectives.map(c=>`<li>${o(c)}</li>`).join("")+"</ul></div>":"",n=t.sections.map(c=>et(c,!1)).join(`
`),r=t.summary?`<div style="margin: 24px 0; padding: 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; page-break-inside: avoid;"><h3 style="color: #334155; font-size: 14px; margin-top:0;">SHRNUTÍ TÉMATU</h3><p style="font-size:12px; line-height:1.5;">${o(t.summary)}</p></div>`:"",a=(d=t.review_questions)!=null&&d.length?'<div style="margin: 24px 0; padding: 16px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; page-break-inside: avoid;"><h3 style="color: #92400e; font-size: 14px; margin-top:0;">KONTROLNÍ OTÁZKY</h3><ol style="padding-left: 20px; font-size: 12px; color: #78350f;">'+t.review_questions.map(c=>`<li style="margin-bottom:4px;">${o(typeof c=="string"?c:c.question||JSON.stringify(c))}</li>`).join("")+"</ol></div>":"",m=(h=t.sources)!=null&&h.length?'<div style="margin: 24px 0; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #64748b; page-break-inside: avoid;"><strong>ZDROJE A LITERATURA:</strong><ul style="margin: 4px 0; padding-left: 16px;">'+t.sources.map(c=>`<li>${o(c.title)}${c.locator?` (${o(c.locator)})`:""}${c.url?` — ${o(c.url)}`:""}</li>`).join("")+"</ul></div>":"";return`<!DOCTYPE html><html lang="cs"><head><title>${o(t.title)}</title><script src="${Qe}"><\/script><style>body{font-family:Arial,sans-serif;font-size:12px;padding:20px;color:#1e293b;} table, th, td { border: 1px solid #cbd5e1; }</style></head><body><h1>${o(t.title)}</h1>${t.subtitle?`<p style="font-size:14px;color:#64748b;">${o(t.subtitle)}</p>`:""}${p}
    <div style="margin: 20px 0; padding: 12px; border: 1px solid #e2e8f0; border-radius: 6px; background: #f8fafc; font-size: 11px; page-break-inside: avoid;">
      <strong style="display:block; margin-bottom: 8px; color: #475569;">LEGENDA K FORMÁTOVÁNÍ:</strong>
      <div style="display: flex; gap: 16px; flex-wrap: wrap;">
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#22c55e; border-radius:2px;"></span> Tip z praxe</span>
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#38bdf8; border-radius:2px;"></span> Doplňující informace</span>
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#ef4444; border-radius:2px;"></span> Pozor na chybu</span>
        <span style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:12px; height:12px; background:#eab308; border-radius:2px;"></span> Maturitní otázka</span>
      </div>
    </div>
  ${n}${r}${a}${m}<script>mermaid.initialize({startOnLoad:false,securityLevel:'strict'});mermaid.run({querySelector:'.mermaid'}).then(()=>setTimeout(()=>window.print(),500));<\/script></body></html>`}function Bt(t){const p=window.open("","_blank");return p?(p.document.write(t),p.document.close(),!0):!1}function Ae(t,p={}){const n=!!p.showKey,r=t.quiz_bank||[],a=r.reduce((i,d)=>i+(d.points||1),0),m=p.schoolName||t.school||"VOŠ a SPŠE Františka Křižíka",x=r.map((i,d)=>{let h="";if(i.type==="multiple_choice"||i.type==="multiple_select")h=`
          <div class="options">
            ${(i.options||[]).map((y,$)=>{const v=i.type==="multiple_choice"?i.correct_index===$:(i.correct_indices||[]).includes($);return`
                  <div class="option-row">
                    <span class="checkbox ${i.type==="multiple_choice"?"circle":"square"}${n&&v?" checked":""}"></span>
                    <span class="option-label${n&&v?" correct-text":""}">
                      <strong>${String.fromCharCode(65+$)})</strong> ${L(y)}
                    </span>
                  </div>
                `}).join("")}
          </div>
        `;else if(i.type==="true_false"){const c=typeof i.correct_index=="number"?i.correct_index===0:["true","pravda","ano","1"].includes(String(i.correct_answer||"").toLowerCase());h=`
          <div class="options">
            <div class="option-row">
              <span class="checkbox circle${n&&c?" checked":""}"></span>
              <span class="option-label${n&&c?" correct-text":""}">Pravda (True)</span>
            </div>
            <div class="option-row">
              <span class="checkbox circle${n&&!c?" checked":""}"></span>
              <span class="option-label${n&&!c?" correct-text":""}">Nepravda (False)</span>
            </div>
          </div>
        `}else i.type==="short_answer"?n?h=`
            <div class="key-box">
              <strong>Klíč:</strong> ${L(i.correct_answer||i.options&&i.options[0]||"")}
            </div>
          `:h='<div class="answer-line"></div>':i.type==="open_ended"&&(n?h=`
            <div class="key-box">
              <strong>Očekávaný klíč / rubrika:</strong>
              <div class="whitespace-pre">${L(i.correct_answer||i.feedback||"")}</div>
            </div>
          `:h=`
            <div class="answer-lines">
              <div class="answer-line"></div>
              <div class="answer-line"></div>
              <div class="answer-line"></div>
              <div class="answer-line"></div>
            </div>
          `);return`
        <div class="question-block">
          <div class="question-header">
            <span class="question-num">${d+1}.</span>
            <span class="question-text">${L(i.text)}</span>
            <span class="points-badge">(${i.points||1} b.)</span>
          </div>
          ${h}
        </div>
      `}).join("");return`<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="utf-8">
  <title>Písemný test: ${L(t.title)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 15mm 15mm 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10pt;
      line-height: 1.4;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    .test-page {
      max-width: 100%;
    }
    .test-header {
      border-bottom: 2px solid #000;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .school-title {
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #1674bb;
      font-weight: bold;
    }
    .test-title {
      font-size: 16pt;
      font-weight: bold;
      margin: 4px 0 8px 0;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 9pt;
      margin-bottom: 12px;
    }
    .student-fields {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 10px;
    }
    .student-info {
      font-size: 9pt;
      line-height: 2;
    }
    .grade-box {
      border: 1px solid #000;
      width: 90px;
      height: 55px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-size: 8pt;
      color: #666;
    }
    .question-block {
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .question-header {
      font-weight: bold;
      margin-bottom: 6px;
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }
    .question-num {
      flex: none;
    }
    .question-text {
      flex: 1;
    }
    .points-badge {
      flex: none;
      font-weight: normal;
      color: #555;
      font-size: 8.5pt;
    }
    .options {
      margin-left: 20px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .option-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .checkbox {
      width: 13px;
      height: 13px;
      border: 1px solid #000;
      display: inline-block;
      flex: none;
    }
    .checkbox.circle {
      border-radius: 50%;
    }
    .checkbox.square {
      border-radius: 2px;
    }
    .checkbox.checked {
      background: #000;
      box-shadow: inset 0 0 0 2px #fff;
    }
    .correct-text {
      font-weight: bold;
      color: #1674bb;
    }
    .answer-line {
      border-bottom: 1px solid #000;
      height: 24px;
      margin-top: 4px;
      width: 100%;
    }
    .answer-lines .answer-line {
      height: 26px;
    }
    .key-box {
      margin-top: 6px;
      padding: 6px 10px;
      border: 1px solid #1674bb;
      background: #f0f7fc;
      color: #0b4975;
      border-radius: 4px;
      font-size: 8.5pt;
    }
    .whitespace-pre {
      white-space: pre-wrap;
      margin-top: 4px;
    }
    @media print {
      body { margin: 0; }
      .correct-text { color: #000; }
    }
  </style>
</head>
<body>
  <div class="test-page">
    <div class="test-header">
      <div class="school-title">${L(m)}</div>
      <div class="test-title">Písemný test: ${L(t.title)}</div>
      <div class="meta-row">
        <span><strong>Předmět:</strong> ${L(t.subject)}</span>
        ${typeof t.maturitaTopic=="number"?`<span><strong>Maturitní okruh:</strong> ${t.maturitaTopic}</span>`:""}
        <span><strong>Celkem bodů:</strong> ${a} b.</span>
        ${n?'<span style="color:#d9534f; font-weight:bold;">[UČITELSKÝ KLÍČ]</span>':""}
      </div>
      <div class="student-fields">
        <div class="student-info">
          Jméno a příjmení: .....................................................................<br>
          Třída: ........................................ Datum: ..................................
        </div>
        <div class="grade-box">
          <span>Hodnocení</span>
        </div>
      </div>
    </div>

    <div class="questions-list">
      ${x}
    </div>
  </div>
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => window.print(), 300);
    });
  <\/script>
</body>
</html>`}const E=t=>t?String(t).replace(/[~=#{}:]/g,"\\$&"):"",Jt=(t,p)=>{const n=Array.isArray(t)?{title:p||"Výukový test",subject:"Informační technologie",quiz_bank:t}:t;if(!n.quiz_bank||n.quiz_bank.length===0)return"// Žádné otázky nebyly nalezeny.";let r=`// Moodle GIFT formát pro import
// Kurz: ${(n.subject||"").replace(/[\r\n\u2028\u2029]+/g," ")}
// Téma: ${(n.title||"").replace(/[\r\n\u2028\u2029]+/g," ")}

`;return n.quiz_bank.forEach((a,m)=>{const x=`::Otázka ${m+1}:: ${E(a.text)}`;if(a.type==="multiple_choice"&&a.options&&a.options.length>0)r+=`${x} {
`,a.options.forEach((i,d)=>{const h=d===(a.correct_index??0);r+=`	${h?"=":"~"}${E(i)}`,h&&a.feedback&&(r+=` #${E(a.feedback)}`),r+=`
`}),r+=`}

`;else if(a.type==="multiple_select"&&a.options&&a.options.length>0){const i=new Set(Array.isArray(a.correct_indices)?a.correct_indices:[0]),d=Math.max(1,i.size),h=Math.max(1,a.options.length-i.size),c=Math.round(100/d),y=Math.round(100/h);r+=`${x} {
`,a.options.forEach(($,v)=>{const f=i.has(v),w=f?`%${c}%`:`%-${y}%`;r+=`	~${w}${E($)}`,f&&a.feedback&&(r+=` #${E(a.feedback)}`),r+=`
`}),r+=`}

`}else if(a.type==="true_false"){const i=a.correct_index===0||["true","pravda","ano","1"].includes(String(a.correct_answer||"").trim().toLowerCase());r+=`${x} {${i?"TRUE":"FALSE"}${a.feedback?` #${E(a.feedback)}`:""}}

`}else if(a.type==="short_answer"){const i=a.correct_answer||a.options&&a.options[0]||"";r+=`${x} { =${E(i)}${a.feedback?` #${E(a.feedback)}`:""} }

`}else a.type==="open_ended"&&(r+=`${x} {}${a.feedback?` // ${E(a.feedback)}`:""}

`)}),r},Kt={buildRevealHtml:Ut,currentRevealHtmlOptions:Vt,buildDocumentPrintHtml:tt,buildTestPrintHtml:Ae,openPrintWindow:Bt,documentToMarkdown:Ht,generateMoodleGift:Jt,generateGasScript:De,downloadJson:zt,downloadText:Nt,exportDeckToPptx:async t=>{await(await te(()=>import("./pptxExport-wdz4hIyn.js").then(n=>n.p),__vite__mapDeps([0,1,2,3,4,5,6]))).exportDeckToPptx(t)},exportDeckIntoTemplate:async(t,p)=>{await(await te(()=>import("./pptxExport-wdz4hIyn.js").then(r=>r.p),__vite__mapDeps([0,1,2,3,4,5,6]))).exportDeckIntoTemplate(t,p)},publishDeck:async(t,p,n)=>{const r=await te(()=>import("./classroomPublish-CbwiQVlN.js"),__vite__mapDeps([7,8,2,1,3,4,5,6,9])),a=JSON.stringify(t,null,2);return r.publishHtmlToClassroom(r.deckPagesFilename(t.title),p,t.title,n,a)},publishDocument:async(t,p,n)=>{const r=await te(()=>import("./classroomPublish-CbwiQVlN.js"),__vite__mapDeps([7,8,2,1,3,4,5,6,9])),a=JSON.stringify(t,null,2);return r.publishHtmlToClassroom(r.documentPagesFilename(t.title),p,`${t.title||"Výpisky"} — výpisky SPŠE`,n,a)},publishHtml:async(t,p,n)=>{const r=await te(()=>import("./classroomPublish-CbwiQVlN.js"),__vite__mapDeps([7,8,2,1,3,4,5,6,9]));return r.publishHtmlToClassroom(r.uploadPagesFilename(t),p,t,n)},now:()=>Date.now()};function S(t,p,n,r){return{id:t,label:p,appliesTo:n,run:r}}function Wt(t=Kt){const p=n=>t.buildRevealHtml(n,t.currentRevealHtmlOptions());return{presentationHtml:S("presentation-html","Stáhnout interaktivní HTML",["presentation"],n=>{t.downloadText(p(n),`${ge(n.title)}_spse.html`,"text/html;charset=utf-8")}),presentationPptx:S("presentation-pptx","Stáhnout prezentaci (.pptx)",["presentation"],n=>t.exportDeckToPptx(n)),presentationTemplate:S("presentation-template","Exportovat do šablony",["presentation"],({deck:n,options:r})=>t.exportDeckIntoTemplate(n,r)),documentPrint:S("document-print","Vytisknout / PDF",["document"],n=>t.openPrintWindow(t.buildDocumentPrintHtml(n))),documentHtml:S("document-html","Stáhnout HTML",["document"],n=>{let r=t.buildDocumentPrintHtml(n);r=r.replace(".then(()=>setTimeout(()=>window.print(),500))",""),t.downloadText(r,`${ge(n.title,"vypisky")}.html`,"text/html;charset=utf-8")}),documentMarkdown:S("document-markdown","Stáhnout .md",["document"],n=>{t.downloadText(t.documentToMarkdown(n),`${ge(n.title,"vypisky")}.md`,"text/markdown;charset=utf-8")}),classroomPresentation:S("classroom-presentation","Sdílet do Učebny",["presentation"],({deck:n,targetBranch:r})=>t.publishDeck(n,p(n),r)),classroomDocument:S("classroom-document","Sdílet výpisky do Učebny",["document"],({doc:n,targetBranch:r})=>{let a=t.buildDocumentPrintHtml(n);return a=a.replace(".then(()=>setTimeout(()=>window.print(),500))",""),t.publishDocument(n,a,r)}),classroomHtml:S("classroom-html","Nahrát vlastní HTML",["html"],({filename:n,html:r,targetBranch:a})=>t.publishHtml(n,r,a)),testsJson:S("tests-json","Stáhnout JSON",["test"],n=>{n.quiz_bank&&t.downloadJson(n.quiz_bank,`test_bank_${t.now()}.json`)}),testsMoodle:S("tests-moodle","Stáhnout .txt",["test"],n=>t.downloadText(t.generateMoodleGift(n),"quiz_moodle_import.txt")),testsGas:S("tests-gas","Stáhnout Google Forms skript (.js)",["test"],n=>t.downloadText((t.generateGasScript??De)(n),`${ge(n.title,"test")}_google_forms.js`)),testsPrint:S("tests-print","Vytisknout test / PDF",["test"],n=>t.openPrintWindow((t.buildTestPrintHtml??Ae)(n))),testsPrintKey:S("tests-print-key","Vytisknout test s klíčem",["test"],n=>t.openPrintWindow((t.buildTestPrintHtml??Ae)(n,{showKey:!0}))),jsonDownload:S("json-download","Stáhnout",["json"],({value:n,filename:r})=>t.downloadText(n,r,"application/json;charset=utf-8"))}}const T=Wt(),Yt={presentation:"slides",document:"document",test:"tests"};function _(t){return t instanceof Error?t.message:String(t)}const pn=({isOpen:t,onClose:p,deck:n,document:r,activeViewMode:a,initialTab:m,onRequestTestPrint:x,onPublished:i})=>{const d=St(),h=m||(a?Yt[a]:"slides"),c=`${t}:${m||a}`,[y,$]=j.useState(null),v=(y==null?void 0:y.syncKey)===c?y.tab:h,f=s=>$({syncKey:c,tab:s}),w=Ce(s=>s.settings.publish),ne=Ce(s=>s.isHydrated),A=Ce(s=>s.updatePublishConfig),V=de(s=>s.authStatus),J=de(s=>s.isTeacherVerified),F=de(s=>s.user),l=de(s=>s.isSigningIn),N=de(s=>s.signInWithSchoolGoogle),g=_t(s=>s.activeWorkspaceId),b=Ot(),k=ne?{owner:w.githubOwner||b.owner,repo:w.githubRepo||b.repo,branch:w.githubBranch||b.branch,mode:w.mode}:{...b,mode:w.mode},[z,K]=j.useState("main"),[P,ke]=j.useState(!1),[je,me]=j.useState(!1),[xe,re]=j.useState(!1),[D,U]=j.useState(!1),[W,oe]=j.useState(!1),[M,ae]=j.useState(!1),[Y,se]=j.useState(!1),[Z,X]=j.useState(null),[ie,ue]=j.useState(""),[$e,H]=j.useState(!1),[G,Me]=j.useState(()=>Pe()),[Ne,he]=j.useState(!1),[ze,R]=j.useState(null),fe=j.useRef(null),q=j.useRef(null);j.useEffect(()=>()=>{q.current!==null&&clearTimeout(q.current)},[]);const[Ge,nt]=j.useState(!1),[Se,Ie]=j.useState(!1),Le=j.useMemo(()=>!t||!r||!P?"":De(r),[t,r,P]);if(!t)return null;const rt=()=>{try{T.presentationHtml.run(n),O({particleCount:50,spread:60,origin:{y:.7}})}catch(s){d.error(`Export HTML se nepodařil: ${_(s)}`)}},ot=async()=>{U(!0);try{await T.presentationPptx.run(n),O({particleCount:60,spread:70,origin:{y:.6}})}catch(s){console.error("PPTX export error:",s),d.error(`Export do PPTX se nepodařil: ${_(s)}`)}finally{U(!1)}},at=async()=>{Ie(!0);try{await T.presentationTemplate.run({deck:n,options:{source:"clean_spse",customFile:null,textOnlyMode:Ge}}),O({particleCount:80,spread:90,origin:{y:.6}})}catch(s){console.error("Template injection error:",s),d.error(`Chyba při vkládání do šablony: ${_(s)}`)}finally{Ie(!1)}},st=()=>{if(r){me(!0);try{T.documentPrint.run(r)||d.error("Tiskové okno bylo zablokováno. Povolte vyskakovací okna a zkuste tisk znovu.")}catch(s){d.error(`Tisk dokumentu se nepodařil: ${_(s)}`)}finally{me(!1)}}},it=()=>{if(r)try{T.documentMarkdown.run(r)}catch(s){d.error(`Export Markdown se nepodařil: ${_(s)}`)}},lt=()=>{if(r)try{T.documentHtml.run(r),O({particleCount:30,spread:40})}catch(s){d.error(`Export HTML se nepodařil: ${_(s)}`)}},dt=async()=>{if(!r)return;re(!0);let s=document.getElementById("spse-document-paper"),u=null;try{if(!s){u=document.createElement("div"),u.id="temp-spse-pdf-render",u.style.position="absolute",u.style.left="0",u.style.top="0",u.style.zIndex="-9999",u.style.width="794px",u.style.background="#ffffff",u.style.color="#0f172a",u.style.padding="32px",u.style.fontFamily="Arial, sans-serif";const I=tt(r),yt=I.substring(I.indexOf("<body>")+6,I.lastIndexOf("</body>")).replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,"").replace(/\bon\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi,"");u.innerHTML=`
          <style>
            #temp-spse-pdf-render table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 11px; text-align: left; }
            #temp-spse-pdf-render th, #temp-spse-pdf-render td { border: 1px solid #cbd5e1; padding: 8px; }
            #temp-spse-pdf-render th { font-weight: bold; background: #f1f5f9; }
          </style>
          ${yt}
        `,document.body.appendChild(u),s=u}const C=(await te(async()=>{const{default:I}=await import("./index-Ciy1oA9J.js");return{default:I}},__vite__mapDeps([10,11,1,12,13]))).default,le={margin:10,filename:`${(r.title||"vypisky").replace(/[^a-z0-9]/gi,"_").toLowerCase()}_1_1.pdf`,image:{type:"jpeg",quality:.98},html2canvas:{scale:2,useCORS:!0,logging:!1},jsPDF:{unit:"mm",format:"a4",orientation:"portrait"}};await C().set(le).from(s).save(),O({particleCount:50,spread:60})}catch(C){d.error(`Chyba při generování vizuálního PDF: ${_(C)}`)}finally{u&&u.parentNode&&u.parentNode.removeChild(u),re(!1)}},pt=async()=>{const s=ie.trim();if(!s){d.error("Vložte platný GitHub Personal Access Token.");return}Et(s),Me(Pe()),he(!0),R(null);const u=await Ue(s);he(!1),u.ok?(d.success(u.message),R({ok:!0,text:u.message}),H(!1),ue("")):(d.error(`Chyba ověření: ${u.message}`),R({ok:!1,text:u.message}))},ct=()=>{At(),Me(Pe()),R(null),d.info("GitHub PAT byl odstraněn.")},mt=async()=>{he(!0),R(null);const s=await Ue();he(!1),s.ok?(d.success(s.message),R({ok:!0,text:s.message})):(d.error(s.message),R({ok:!1,text:s.message}),H(!0))},_e=(s,u)=>{const C=_(s);if(d.error(`${u}: ${C}`),s instanceof Dt){s.code==="MISSING_PAT"&&H(!0);return}k.mode==="personal_pat"&&(C.includes("Bad credentials")||C.includes("token")||C.includes("Token"))&&H(!0)},xt=async()=>{oe(!0);try{const s=await T.classroomPresentation.run({deck:n,targetBranch:z}),u={publicUrl:s.publicUrl,shareUrl:s.shareUrl};X(u),i==null||i(u),s.opened?d.success("Prezentace byla úspěšně nasdílena do Google Classroom!"):d.info("Publikováno na GitHub Pages. Otevřete Google Classroom tlačítkem níže."),O({particleCount:100,spread:90,origin:{y:.6}})}catch(s){_e(s,"Nepodařilo se publikovat do Google Classroom")}finally{oe(!1)}},ut=async()=>{if(!r){d.error("Výpisky nejsou k dispozici.");return}ae(!0);try{const s=await T.classroomDocument.run({doc:r,targetBranch:z}),u={publicUrl:s.publicUrl,shareUrl:s.shareUrl};X(u),i==null||i(u),s.opened?d.success("Výpisky byly úspěšně nasdíleny do Google Classroom!"):d.info("Výpisky publikovány na GitHub Pages. Otevřete Google Classroom tlačítkem níže."),O({particleCount:100,spread:90,origin:{y:.6}})}catch(s){_e(s,"Nepodařilo se publikovat výpisky do Google Classroom")}finally{ae(!1)}},ht=async s=>{var C;const u=(C=s.target.files)==null?void 0:C[0];if(u){se(!0);try{const be=await u.text(),le=await T.classroomHtml.run({filename:u.name,html:be,targetBranch:z}),I={publicUrl:le.publicUrl,shareUrl:le.shareUrl};X(I),i==null||i(I),le.opened?d.success("HTML bylo úspěšně nasdíleno do Google Classroom!"):d.info("HTML publikováno na GitHub Pages. Otevřete Google Classroom tlačítkem níže."),O({particleCount:100,spread:90,origin:{y:.6}})}catch(be){_e(be,"Nepodařilo se publikovat do Google Classroom")}finally{se(!1),fe.current&&(fe.current.value="")}}},ft=async()=>{if(g)try{const s=await Ct(g);Tt(s,n.title),d.success("Přenositelný balíček .oneapp.json byl stažen.")}catch(s){d.error(`Export .oneapp.json selhal: ${_(s)}`)}},bt=()=>{if(!(!r||!r.quiz_bank))try{T.testsJson.run(r)}catch(s){d.error(`Export banky úloh se nepodařil: ${_(s)}`)}},gt=()=>{if(r)try{T.testsMoodle.run(r),O({particleCount:30,spread:40})}catch(s){d.error(`Export pro Moodle se nepodařil: ${_(s)}`)}},vt=async()=>{try{await navigator.clipboard.writeText(Le),d.success("Zkopírováno!")}catch(s){d.error(`Kopírování se nezdařilo: ${_(s)}`)}};return e.jsx("div",{className:"fixed inset-0 z-50 backdrop-blur-xs flex items-center justify-center p-4 bg-black/60",children:e.jsxs("div",{className:"w-full max-w-xl rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200 bg-[var(--bg-surface)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"px-6 py-4 flex items-center justify-between bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-center gap-2.5",children:[e.jsx(B,{className:"w-5 h-5 text-[var(--primary-hover)]"}),e.jsx("h3",{className:"text-base font-bold text-[var(--text-primary)]",children:"Export a publikace materiálů"})]}),e.jsx("button",{onClick:p,className:"p-1 rounded transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer",children:e.jsx(Mt,{className:"w-5 h-5"})})]}),e.jsxs("div",{className:"px-6 pt-3 flex gap-2 bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] overflow-x-auto",children:[e.jsxs("button",{onClick:()=>f("slides"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${v==="slides"?"border-[var(--primary)] text-[var(--primary-hover)]":"border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:[e.jsx(ve,{className:"w-4 h-4"})," Prezentace"]}),e.jsxs("button",{onClick:()=>f("document"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${v==="document"?"border-[var(--primary)] text-[var(--primary-hover)]":"border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:[e.jsx(He,{className:"w-4 h-4"})," Výpisky"]}),e.jsxs("button",{onClick:()=>f("classroom"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${v==="classroom"?"border-emerald-600 text-emerald-700 dark:text-emerald-300":"border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:[e.jsx(Oe,{className:"w-4 h-4"})," Google Classroom"]}),e.jsxs("button",{onClick:()=>f("tests"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${v==="tests"?"border-[var(--primary)] text-[var(--primary-hover)]":"border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`,children:[e.jsx(Re,{className:"w-4 h-4"})," Banka úloh"]})]}),e.jsxs("div",{className:"p-6 space-y-3 max-h-[75vh] overflow-y-auto",children:[v==="slides"&&e.jsxs(e.Fragment,{children:[e.jsxs("div",{className:"p-3.5 rounded-xl transition-all flex flex-wrap gap-3 items-center justify-between bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]",children:e.jsx(Ee,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"HTML prezentace"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Reveal.js se speaker notes."})]})]}),e.jsx("button",{onClick:rt,className:"btn-primary px-3.5 py-2 text-xs cursor-pointer",children:"Stáhnout interaktivní HTML"})]}),e.jsxs("div",{className:"p-3.5 rounded-xl transition-all space-y-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300",children:e.jsx(ve,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Stáhnout prezentaci (.pptx)"}),e.jsxs("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:[n.template==="op2"?"OP2: modrý pruh a bílé logo školy.":"Standardní PowerPoint."," Titulní strana, obsah a uvedené zdroje."]})]})]}),e.jsx("div",{className:"pt-2 flex flex-wrap gap-3 items-center justify-end border-t border-[var(--border-subtle)]",children:e.jsxs("button",{onClick:ot,disabled:D,className:"px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors bg-amber-700 hover:bg-amber-800 text-white cursor-pointer disabled:opacity-50",children:[D?e.jsx(ee,{className:"w-4 h-4 animate-spin"}):e.jsx(ve,{className:"w-4 h-4"}),D?"Generuji...":"Stáhnout prezentaci (.pptx)"]})})]}),e.jsxs("div",{className:"p-3.5 rounded-xl transition-all space-y-3 bg-[var(--primary-highlight)] border border-[var(--primary)]/35",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--bg-surface)] text-[var(--primary-hover)]",children:e.jsx(Be,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("div",{className:"flex items-center gap-2",children:e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Původní školní vzhled (.pptx)"})}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Samostatný starší export se zeleno-oranžovým akcentem. Nepoužívá OP2; pro OP2 zvolte „Stáhnout prezentaci (.pptx)“."})]})]}),e.jsxs("div",{className:"pt-2 flex flex-wrap gap-3 items-center justify-between border-t border-[var(--border-subtle)]",children:[e.jsxs("label",{className:"flex items-center gap-2 text-xs font-semibold cursor-pointer text-[var(--text-primary)]",children:[e.jsx("input",{type:"checkbox",checked:Ge,onChange:s=>nt(s.target.checked),className:"w-4 h-4 rounded cursor-pointer accent-[var(--primary)]"}),e.jsx("span",{children:"Čistý textový mód"})]}),e.jsxs("button",{onClick:at,disabled:Se,className:"btn-primary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer",children:[Se?e.jsx(ee,{className:"w-4 h-4 animate-spin"}):e.jsx(Be,{className:"w-4 h-4"}),Se?"Vkládám data...":"Exportovat do šablony"]})]})]}),g&&e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]",children:e.jsx(B,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Přenositelný balíček (.oneapp.json)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Kompletní lekce (výpisky, snímky, test i vazby ŠVP) bez API klíčů a tokenů."})]})]}),e.jsx("button",{onClick:()=>void ft(),className:"btn-secondary px-3.5 py-2 text-xs cursor-pointer",children:"Stáhnout .oneapp.json"})]})]}),v==="document"&&e.jsxs(e.Fragment,{children:[e.jsxs("div",{className:"p-3.5 rounded-xl transition-all flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]",children:e.jsx(ye,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Tisk skript do PDF (A4)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Vysází skripta s kapitolami, diagramy a testovými otázkami."})]})]}),e.jsxs("button",{onClick:st,disabled:je||!r,className:"btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:[e.jsx(ye,{className:"w-4 h-4"})," Vytisknout / PDF"]})]}),e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300",children:e.jsx(B,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Stáhnout PDF (1:1 Vizuální podoba)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Vygeneruje offline PDF přesně tak, jak to vidíš v editoru bez tiskového dialogu."})]})]}),e.jsxs("button",{onClick:dt,disabled:xe||!r,className:"btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:[e.jsx(B,{className:"w-4 h-4"})," ",xe?"Generuji...":"Stáhnout 1:1 PDF"]})]}),e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--bg-inset)] text-[var(--text-secondary)]",children:e.jsx(He,{className:"w-5 h-5"})}),e.jsx("div",{children:e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Stáhnout Markdown (.md)"})})]}),e.jsx("button",{onClick:it,disabled:!r,className:"btn-secondary px-3.5 py-2 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:"Stáhnout .md"})]}),e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-sky-500/12 text-sky-800 dark:text-sky-300",children:e.jsx(Ee,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Stáhnout HTML (.html)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Offline formát včetně veškeré grafiky, diagramů a barev."})]})]}),e.jsxs("button",{onClick:lt,disabled:!r,className:"btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:[e.jsx(B,{className:"w-4 h-4"})," Stáhnout HTML"]})]}),e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",children:e.jsx(Je,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Sdílet výpisky do Google Classroom"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Publikuje interaktivní HTML výpisky online a předá odkaz do Učebny."})]})]}),e.jsxs("button",{onClick:()=>f("classroom"),disabled:!r,className:"btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:[e.jsx(Je,{className:"w-4 h-4 text-emerald-700 dark:text-emerald-300"})," Sdílet do Učebny"]})]})]}),v==="classroom"&&e.jsxs("div",{className:"p-5 rounded-xl flex flex-col items-center text-center space-y-4 bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"space-y-1.5",children:[e.jsxs("h4",{className:"text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2",children:[e.jsx(Oe,{className:"w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0"}),e.jsx("span",{children:"Publikovat do Google Classroom"})]}),e.jsx("p",{className:"text-xs max-w-md mx-auto text-[var(--text-secondary)]",children:"Vytvoří webovou stránku na GitHub Pages a připojí ji jako nový studijní materiál do kurzu v Google Classroom."})]}),e.jsxs("div",{className:"mt-2 mb-2 flex flex-wrap items-center justify-center gap-3 w-full max-w-lg",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("label",{htmlFor:"branch-select",className:"text-xs font-bold text-[var(--text-secondary)]",children:"Cílová složka:"}),e.jsxs("select",{id:"branch-select",value:z,onChange:s=>K(s.target.value),className:"px-2 py-1 text-xs border border-[var(--border-subtle)] rounded bg-[var(--bg-surface)] text-[var(--text-primary)]",children:[e.jsx("option",{value:"main",children:"Hlavní (bez složky)"}),e.jsx("option",{value:"2OP",children:"2OP"}),e.jsx("option",{value:"3OP",children:"3OP"}),e.jsx("option",{value:"4OP",children:"4OP"}),e.jsx("option",{value:"4Ky",children:"4Ky"})]})]}),k.mode==="school_proxy"?e.jsxs("div",{className:"flex flex-wrap items-center justify-center gap-2",children:[e.jsxs("span",{className:`text-xs font-semibold px-2.5 py-1 rounded-md border flex items-center gap-1.5 ${V==="authenticated"&&J&&F?"border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300":"border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300"}`,children:[V==="authenticated"&&J&&F?e.jsx(Ke,{className:"w-3.5 h-3.5"}):e.jsx(We,{className:"w-3.5 h-3.5"}),e.jsx("span",{children:V==="authenticated"&&J&&F?`Školní proxy: ${F.email}`:"Školní proxy: vyžaduje @skolakrizik.cz přihlášení"})]}),!(V==="authenticated"&&J)&&e.jsx("button",{type:"button",disabled:l,onClick:()=>void N(),className:"btn-primary px-2.5 py-1 text-xs font-bold cursor-pointer disabled:opacity-50",children:l?"Přihlašuji...":"Přihlásit @skolakrizik.cz"}),e.jsx("button",{type:"button",onClick:()=>{A({mode:"personal_pat"}),H(!0)},className:"text-xs px-2.5 py-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer",children:"Použít vlastní PAT"})]}):e.jsxs("button",{type:"button",onClick:()=>H(!$e),className:`text-xs font-semibold px-2.5 py-1 rounded-md border flex items-center gap-1.5 transition-colors cursor-pointer ${G!=="none"?"border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20":"border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20"}`,children:[G!=="none"?e.jsx(Ke,{className:"w-3.5 h-3.5"}):e.jsx(We,{className:"w-3.5 h-3.5"}),e.jsxs("span",{children:["GitHub: ",G==="pat"?"Vlastní PAT":G==="oauth"?"OAuth":"Nenastaven"]}),e.jsx(Ye,{className:"w-3 h-3 opacity-70"})]})]}),($e||k.mode==="personal_pat"&&G==="none")&&e.jsxs("div",{className:"w-full max-w-lg p-3.5 rounded-xl text-left bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-sm space-y-2.5",children:[e.jsxs("div",{className:"flex items-center justify-between",children:[e.jsxs("span",{className:"text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5",children:[e.jsx(Ye,{className:"w-4 h-4 text-[var(--primary-hover)]"})," Nastavení GitHub přístupu (",k.owner,"/",k.repo,")"]}),G!=="none"&&e.jsx("button",{onClick:()=>H(!1),className:"text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs cursor-pointer",children:"Zavřít"})]}),e.jsxs("p",{className:"text-xs text-[var(--text-secondary)] leading-relaxed",children:["Pro nahrávání na GitHub Pages vložte svůj GitHub ",e.jsx("strong",{children:"Personal Access Token (classic)"})," s oprávněním ",e.jsx("code",{children:"repo"}),". Token se ukládá bezpečně pouze do vašeho prohlížeče."]}),e.jsxs("div",{className:"flex gap-2",children:[e.jsx("input",{type:"password",value:ie,onChange:s=>ue(s.target.value),placeholder:"Vložte svůj GitHub Personal Access Token...",className:"flex-1 bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-lg px-3 py-1.5 text-xs outline-none focus:border-[var(--primary)] font-mono"}),e.jsxs("button",{onClick:pt,disabled:Ne||!ie.trim(),className:"btn-primary px-3 py-1.5 text-xs flex items-center gap-1 font-semibold disabled:opacity-50 cursor-pointer",children:[Ne?e.jsx(ee,{className:"w-3.5 h-3.5 animate-spin"}):e.jsx(Ze,{className:"w-3.5 h-3.5"}),"Uložit a ověřit"]})]}),ze&&e.jsx("div",{className:`p-2 rounded text-xs border ${ze.ok?"bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25":"bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25"}`,children:ze.text}),e.jsxs("div",{className:"flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)] text-xs",children:[e.jsx("button",{onClick:mt,disabled:Ne||G==="none",className:"text-[var(--primary-hover)] hover:underline disabled:opacity-40 cursor-pointer",children:"Otestovat aktuální spojení"}),G==="pat"&&e.jsx("button",{onClick:ct,className:"text-red-700 dark:text-red-300 hover:underline cursor-pointer",children:"Odstranit uložený PAT"})]})]}),e.jsxs("div",{className:"grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg mt-3",children:[e.jsxs("button",{onClick:xt,disabled:W||M,className:"p-3.5 rounded-xl text-xs font-bold flex flex-col items-center gap-2 justify-center transition-all bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm disabled:opacity-50 cursor-pointer",children:[W?e.jsx(ee,{className:"w-5 h-5 animate-spin"}):e.jsx(ve,{className:"w-5 h-5"}),e.jsx("span",{children:W?"Nahrávám prezentaci...":"Sdílet prezentaci do Učebny"})]}),e.jsxs("button",{onClick:ut,disabled:W||M||!r,className:"p-3.5 rounded-xl text-xs font-bold flex flex-col items-center gap-2 justify-center transition-all bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white shadow-sm disabled:opacity-50 cursor-pointer",children:[M?e.jsx(ee,{className:"w-5 h-5 animate-spin"}):e.jsx(He,{className:"w-5 h-5"}),e.jsx("span",{children:M?"Nahrávám výpisky...":"Sdílet výpisky (HTML) do Učebny"})]})]}),Z&&e.jsxs("div",{className:"w-full max-w-lg p-3.5 rounded-xl text-left bg-[var(--bg-surface)] border border-emerald-500/40 space-y-2 mt-2",children:[e.jsxs("div",{className:"flex items-center justify-between",children:[e.jsxs("span",{className:"text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5",children:[e.jsx(Ze,{className:"w-4 h-4"})," Publikováno na GitHub Pages"]}),e.jsxs("button",{onClick:()=>{navigator.clipboard.writeText(Z.publicUrl),d.success("Odkaz zkopírován do schránky!")},className:"btn-secondary px-2 py-0.5 text-xs flex items-center gap-1 cursor-pointer",children:[e.jsx(Xe,{className:"w-3.5 h-3.5"})," Kopírovat odkaz"]})]}),e.jsx("p",{className:"text-xs font-mono break-all text-[var(--text-secondary)] bg-[var(--bg-inset)] p-2 rounded border border-[var(--border-subtle)]",children:Z.publicUrl}),e.jsx("div",{className:"pt-1 flex justify-end",children:e.jsxs("a",{href:Z.shareUrl,target:"_blank",rel:"noopener noreferrer",className:"btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5 font-bold",children:[e.jsx(Oe,{className:"w-4 h-4"})," Otevřít Google Classroom"]})})]}),e.jsxs("div",{className:"mt-4 pt-4 w-full flex flex-col items-center border-t border-[var(--border-subtle)]",children:[e.jsx("h5",{className:"text-xs font-bold mb-1 text-[var(--text-primary)]",children:"Máte vlastní HTML soubor (např. simulaci)?"}),e.jsx("p",{className:"text-xs mb-3 max-w-sm text-[var(--text-secondary)]",children:"Můžete nahrát libovolný .html soubor z počítače. Aplikace ho nahraje na váš GitHub a nasdílí do Učebny stejným způsobem."}),e.jsx("input",{type:"file",accept:".html",ref:fe,onChange:ht,className:"hidden"}),e.jsxs("button",{onClick:()=>{var s;return(s=fe.current)==null?void 0:s.click()},disabled:Y,className:"btn-secondary px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer",children:[Y?e.jsx(ee,{className:"w-4 h-4 animate-spin"}):e.jsx(Gt,{className:"w-4 h-4"}),Y?"Nahrávám a čekám na GitHub...":"Nahrát vlastní HTML"]})]})]}),v==="tests"&&e.jsxs("div",{className:"space-y-3",children:[e.jsxs("div",{className:"p-3.5 rounded-xl transition-all flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]",children:e.jsx(ye,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Tisk testu (A4)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Přepněte se do režimu Návrhář testů a tiskněte pomocí Ctrl+P."})]})]}),e.jsxs("button",{onClick:()=>{p(),x?x():(q.current!==null&&clearTimeout(q.current),q.current=setTimeout(()=>{q.current=null,window.print()},300))},className:"btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer shrink-0",children:[e.jsx(ye,{className:"w-4 h-4"})," Vytisknout test"]})]}),e.jsxs("div",{className:"p-3.5 rounded-xl transition-all flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-sky-500/12 text-sky-800 dark:text-sky-300",children:e.jsx(B,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Export do Banky úloh (JSON)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Stáhne otázky v surovém formátu pro další zpracování."})]})]}),e.jsxs("button",{onClick:bt,disabled:!(r!=null&&r.quiz_bank),className:"btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:[e.jsx(B,{className:"w-4 h-4"})," Stáhnout JSON"]})]}),e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-red-500/12 text-red-700 dark:text-red-300",children:e.jsx(Ee,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Google Formulář (kvíz) (Apps Script)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Vygeneruje kód, který automaticky vytvoří samoopravovací Google Formulář."})]})]}),e.jsx("button",{onClick:()=>ke(!P),disabled:!r,className:"px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 bg-red-700 hover:bg-red-800 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer",children:P?"Skrýt kód":"Zobrazit kód"})]}),P&&e.jsxs("div",{className:"p-4 rounded-xl animate-in fade-in slide-in-from-top-2 bg-[var(--bg-inset)] border border-[var(--border-default)]",children:[e.jsxs("div",{className:"flex items-center justify-between mb-2",children:[e.jsx("span",{className:"text-xs text-[var(--text-secondary)]",children:"Vložte tento kód do script.new a spusťte jej."}),e.jsxs("button",{onClick:vt,className:"btn-ghost text-xs px-2 py-1 flex items-center gap-1 cursor-pointer",children:[e.jsx(Xe,{className:"w-3.5 h-3.5"})," Kopírovat"]})]}),e.jsx("pre",{className:"text-xs font-mono overflow-auto max-h-48 p-3 rounded-lg text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]",children:Le}),e.jsx("a",{href:"https://script.new",target:"_blank",rel:"noopener noreferrer",className:"btn-primary mt-3 block text-center w-full py-2 text-xs",children:"Otevřít script.new (Google Apps Script)"})]}),e.jsxs("div",{className:"p-3.5 rounded-xl flex items-center justify-between gap-3 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]",children:[e.jsxs("div",{className:"flex items-start gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-[var(--bg-inset)] text-[var(--text-secondary)]",children:e.jsx(Re,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h4",{className:"text-xs font-bold text-[var(--text-primary)]",children:"Export pro Moodle (GIFT)"}),e.jsx("p",{className:"text-xs mt-0.5 text-[var(--text-secondary)]",children:"Stáhne banku úloh pro import do Moodle kvízu."})]})]}),e.jsx("button",{onClick:gt,disabled:!r,className:"btn-secondary px-3.5 py-2 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0",children:"Stáhnout .txt"})]})]})]})]})})};export{pn as ExportModal};
