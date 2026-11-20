// ============================================================
// StudyNotesExport.js – Export & Publikace Materiálů
// (Prezentace, Výpisky, Google Classroom, Banka Úloh)
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { formatRAGJsonToText } from "./DocumentReader.js";
import { openGoogleFormsModal } from "./GoogleFormsExport.js";
import { buildMoodleGift, downloadMoodleGift } from "./MoodleGiftExport.js";
import { shareToGoogleClassroom } from "./ClassroomExport.js";
import { createModal, downloadFile } from "./domUtils.js";
import { sanitizeFilename, escapeHtml } from "./stringUtils.js";

/**
 * Tisk výukových skript (A4 s kapitolami, diagramy a kontrolními otázkami)
 */
export function printStudyGuide({ title = "Výuková skripta", subject = "POS", ragData = null, questions = [], rawText = "" }) {
  const printWin = window.open("", "_blank", "width=920,height=880");
  if (!printWin) {
    alert("Povolte prosím vyskakovací okna pro otevření tiskového náhledu.");
    return;
  }

  const currentYear = new Date().getFullYear();
  const meta = ragData?.meta || {};
  const topicTitle = meta.topic || title || "Výuková skripta";
  const subjectName = meta.subject || subject || "Odborný předmět";

  let chaptersHtml = "";

  if (ragData && Array.isArray(ragData.slides)) {
    chaptersHtml = ragData.slides.map((s, idx) => {
      const num = s.slide_number || (idx + 1);
      const titleText = s.title || `Kapitola ${num}`;
      const typeBadge = s.type ? `<span style="font-size:10px;text-transform:uppercase;background:#e0e7ff;color:#3730a3;padding:2px 6px;border-radius:4px;font-weight:700;margin-left:6px;">${escapeHtml(s.type)}</span>` : "";

      const keyPointsHtml = Array.isArray(s.key_points) && s.key_points.length > 0
        ? `<ul style="margin:8px 0;padding-left:22px;line-height:1.6;">
            ${s.key_points.map(p => `<li style="margin-bottom:4px;">${escapeHtml(p)}</li>`).join("")}
          </ul>`
        : (s.content ? `<p style="line-height:1.6;margin:8px 0;">${escapeHtml(s.content)}</p>` : "");

      const codeHtml = s.code_block ? `
        <div style="background:#0f172a;color:#e2e8f0;padding:10px 14px;border-radius:6px;font-family:monospace;font-size:11px;line-height:1.45;margin:10px 0;max-width:100%;overflow-x:auto;box-sizing:border-box;">
          <div style="font-size:10px;color:#94a3b8;margin-bottom:4px;text-transform:uppercase;font-weight:bold;">${escapeHtml(s.code_block.language || "Kód / Příkaz")}:</div>
          <pre style="margin:0;white-space:pre-wrap;word-break:break-word;">${escapeHtml(s.code_block.snippet || s.code_block)}</pre>
        </div>
      ` : "";

      const diagramHtml = s.mermaid_diagram ? `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px;margin:10px 0;font-family:monospace;font-size:11px;color:#334155;max-width:100%;overflow-x:auto;box-sizing:border-box;">
          <div style="font-size:10px;color:#64748b;margin-bottom:4px;font-weight:bold;text-transform:uppercase;">📊 Schéma / Diagram:</div>
          <pre style="margin:0;white-space:pre-wrap;word-break:break-word;">${escapeHtml(s.mermaid_diagram)}</pre>
        </div>
      ` : "";

      return `
        <div style="page-break-inside:avoid;border:1px solid #cbd5e1;border-radius:8px;padding:14px 18px;margin-bottom:18px;background:#fff;">
          <h2 style="font-size:15px;font-weight:800;color:#1e1b4b;margin:0 0 8px 0;display:flex;align-items:center;">
            <span style="width:24px;height:24px;border-radius:50%;background:#4f46e5;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;margin-right:8px;flex-shrink:0;">${num}</span>
            <span>${escapeHtml(titleText)}</span>
            ${typeBadge}
          </h2>
          ${keyPointsHtml}
          ${codeHtml}
          ${diagramHtml}
        </div>
      `;
    }).join("");
  } else if (rawText && rawText.trim()) {
    chaptersHtml = `
      <div style="border:1px solid #cbd5e1;border-radius:8px;padding:16px 20px;background:#fff;line-height:1.65;font-size:13px;white-space:pre-wrap;word-break:break-word;">
        ${escapeHtml(rawText)}
      </div>
    `;
  }

  let questionsHtml = "";
  if (questions.length > 0) {
    questionsHtml = `
      <div style="page-break-before:always;margin-top:24px;">
        <div style="border-bottom:2px solid #4f46e5;padding-bottom:6px;margin-bottom:14px;">
          <h2 style="font-size:16px;font-weight:900;color:#1e1b4b;margin:0;text-transform:uppercase;">
            ✍️ Kontrolní otázky a ověření znalostí
          </h2>
          <div style="font-size:11px;color:#64748b;">Otázky k prostudovanému učivu a klíčové koncepty</div>
        </div>
        ${questions.map((q, idx) => `
          <div style="page-break-inside:avoid;border-bottom:1px dotted #cbd5e1;padding:8px 0;font-size:12.5px;">
            <div style="font-weight:bold;color:#0f172a;">
              <span style="color:#4f46e5;">${idx + 1}.</span> ${escapeHtml(q.q)}
            </div>
            ${q.cat ? `<div style="font-size:10px;color:#64748b;font-style:italic;margin-top:2px;">Kategorie: ${escapeHtml(q.cat)}</div>` : ""}
            ${q.exp ? `<div style="font-size:11px;color:#047857;background:#f0fdf4;padding:4px 8px;border-radius:4px;margin-top:4px;">💡 <em>Klíčový poznatek:</em> ${escapeHtml(q.exp)}</div>` : ""}
          </div>
        `).join("")}
      </div>
    `;
  }

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="cs">
    <head>
      <meta charset="utf-8">
      <title>${escapeHtml(topicTitle)} - Výuková skripta</title>
      <style>
        @page { size: A4; margin: 14mm 16mm; }
        body {
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #0f172a;
          line-height: 1.5;
          margin: 0;
          padding: 20px;
          background: #fff;
          font-size: 13px;
        }
        @media print {
          body { padding: 0; }
          .no-print { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="background:#f1f5f9;border:1px solid #cbd5e1;padding:12px 18px;border-radius:8px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <strong style="font-size:14px;color:#0f172a;">📖 Výuková skripta & Výpisky (A4 Dokument):</strong>
          <span style="font-size:12px;color:#64748b;margin-left:8px;">Pro tisk nebo uložení do PDF klikněte na tlačítko vpravo.</span>
        </div>
        <button onclick="window.print()" style="background:#4f46e5;color:#fff;border:none;padding:9px 18px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:13px;box-shadow:0 2px 8px rgba(79,70,229,.3);">
          🖨️ Vytisknout / Uložit PDF
        </button>
      </div>

      <div style="border-bottom:3px solid #4f46e5;padding-bottom:10px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          <div style="font-size:11px;font-weight:900;color:#4f46e5;text-transform:uppercase;letter-spacing:1px;">
            VOŠ a SPŠE Františka Křižíka
          </div>
          <h1 style="font-size:22px;font-weight:900;color:#0f172a;margin:4px 0 0 0;">
            ${escapeHtml(topicTitle)}
          </h1>
          <div style="font-size:12px;color:#64748b;margin-top:2px;">
            Předmět: <strong>${escapeHtml(subjectName)}</strong> · Výukový materiál & studijní výpisky
          </div>
        </div>
        <div style="text-align:right;font-size:11px;color:#64748b;line-height:1.4;">
          <strong>VÝUKOVÁ SKRIPTA</strong><br>
          Rok: ${currentYear}
        </div>
      </div>

      <div>${chaptersHtml}</div>
      ${questionsHtml}
    </body>
    </html>
  `);

  printWin.document.close();
}

/**
 * Tisk prezentace / slidů na šířku (PDF / Prezentace)
 */
export function printPresentationSlides({ title = "Prezentace", subject = "POS", ragData = null }) {
  const printWin = window.open("", "_blank", "width=1000,height=750");
  if (!printWin) {
    alert("Povolte prosím vyskakovací okna pro otevření náhledu prezentace.");
    return;
  }

  const meta = ragData?.meta || {};
  const topicTitle = meta.topic || title || "Prezentace";
  const slides = Array.isArray(ragData?.slides) ? ragData.slides : [];

  const slidesHtml = slides.map((s, idx) => {
    const num = s.slide_number || (idx + 1);
    const keyPoints = Array.isArray(s.key_points) ? s.key_points : [];
    const code = s.code_block ? (s.code_block.snippet || s.code_block) : null;
    const diagram = s.mermaid_diagram;

    return `
      <div class="slide-page" style="page-break-after:always;box-sizing:border-box;padding:25px 35px;background:#0b132b;color:#e2e8f0;border-radius:12px;margin-bottom:20px;min-height:92vh;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden;">
        <!-- Top bar -->
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #38bdf8;padding-bottom:8px;margin-bottom:18px;">
            <span style="font-size:11px;font-weight:bold;color:#38bdf8;text-transform:uppercase;letter-spacing:1px;">VOŠ a SPŠE Františka Křižíka · ${escapeHtml(meta.subject || subject)}</span>
            <span style="font-size:12px;color:#94a3b8;font-weight:bold;">${num} / ${slides.length}</span>
          </div>

          <h2 style="font-size:24px;font-weight:900;color:#38bdf8;margin:0 0 16px 0;line-height:1.3;">
            ${escapeHtml(s.title || `Slide ${num}`)}
          </h2>

          ${keyPoints.length > 0 ? `
            <ul style="font-size:15px;line-height:1.7;margin:0 0 16px 0;padding-left:24px;color:#cbd5e1;">
              ${keyPoints.map(p => `<li style="margin-bottom:6px;">${escapeHtml(p)}</li>`).join("")}
            </ul>
          ` : ""}
        </div>

        <!-- Code & Diagram (Fixed Overflow) -->
        <div style="max-height:48vh;overflow-y:auto;box-sizing:border-box;">
          ${code ? `
            <div style="background:#020617;border:1px solid #334155;border-radius:8px;padding:12px 16px;font-family:monospace;font-size:12px;color:#34d399;margin-top:10px;overflow-x:auto;max-width:100%;box-sizing:border-box;">
              <pre style="margin:0;white-space:pre-wrap;word-break:break-word;">${escapeHtml(code)}</pre>
            </div>
          ` : ""}

          ${diagram ? `
            <div style="background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:12px 16px;font-family:monospace;font-size:11.5px;color:#38bdf8;margin-top:10px;overflow-x:auto;max-width:100%;box-sizing:border-box;">
              <div style="font-size:10px;color:#94a3b8;margin-bottom:4px;font-weight:bold;text-transform:uppercase;">Diagram / Schéma:</div>
              <pre style="margin:0;white-space:pre-wrap;word-break:break-word;">${escapeHtml(diagram)}</pre>
            </div>
          ` : ""}
        </div>

        <!-- Footer -->
        <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #1e293b;padding-top:10px;font-size:11px;color:#64748b;margin-top:14px;">
          <span>${escapeHtml(topicTitle)}</span>
          <span>Škola Křižík</span>
        </div>
      </div>
    `;
  }).join("");

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="cs">
    <head>
      <meta charset="utf-8">
      <title>${escapeHtml(topicTitle)} - Prezentace</title>
      <style>
        @page { size: landscape; margin: 8mm; }
        body {
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          margin: 0;
          padding: 15px;
          background: #020617;
        }
        @media print {
          body { padding: 0; background: #fff; }
          .no-print { display: none !important; }
          .slide-page { margin-bottom: 0; min-height: 98vh; page-break-after: always; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="background:#0f172a;border:1px solid #334155;padding:12px 18px;border-radius:8px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;color:#fff;">
        <div>
          <strong style="font-size:14px;color:#38bdf8;">📺 Tisk Prezentace / Slidů (Na šířku):</strong>
          <span style="font-size:12px;color:#94a3b8;margin-left:8px;">V dialogu tisku zvolte formát na šířku (Landscape) a "Uložit jako PDF".</span>
        </div>
        <button onclick="window.print()" style="background:#2563eb;color:#fff;border:none;padding:9px 18px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:13px;">
          🖨️ Vytisknout / Uložit PDF
        </button>
      </div>

      ${slidesHtml}
    </body>
    </html>
  `);

  printWin.document.close();
}

/**
 * Otevře 4-panelový interaktivní modal "Export & Publikace Materiálů"
 * [ 📺 Prezentace | 📄 Výpisky | 🎓 Google Classroom | 🗄️ Banka Úloh ]
 */
export function openStudyNotesModal({ title = "Výukový materiál", subject = "POS", ragData = null, questions = [], rawText = "" }) {
  const notesText = ragData ? formatRAGJsonToText(ragData) : (rawText || "Výukový materiál");

  const { modalEl: modal, close } = createModal({
    maxWidth: "820px",
    extraStyle: "padding:24px;",
    contentHtml: `
      
      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--c-border);padding-bottom:14px;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;">📥</div>
          <div>
            <h3 style="font-size:18px;font-weight:900;color:var(--c-text);margin:0;">Export & Publikace Materiálů</h3>
            <p style="font-size:12px;color:var(--c-text-muted);margin:2px 0 0 0;">${escapeHtml(title)} · VOŠ a SPŠE Františka Křižíka</p>
          </div>
        </div>
        <button id="notes-modal-close" class="btn btn-ghost btn-sm" style="font-size:16px;">✕</button>
      </div>

      <!-- 4 Hlavní záložky -->
      <div style="display:flex;gap:6px;border-bottom:1px solid var(--c-border);margin-bottom:20px;overflow-x:auto;">
        <button class="tab-btn active" data-tab="tab-pres" style="padding:8px 16px;border:none;background:none;font-weight:800;font-size:13px;cursor:pointer;border-bottom:3px solid #2563eb;color:#2563eb;">
          📺 Prezentace
        </button>
        <button class="tab-btn" data-tab="tab-notes" style="padding:8px 16px;border:none;background:none;font-weight:700;font-size:13px;cursor:pointer;color:var(--c-text-muted);">
          📄 Výpisky
        </button>
        <button class="tab-btn" data-tab="tab-cr" style="padding:8px 16px;border:none;background:none;font-weight:700;font-size:13px;cursor:pointer;color:var(--c-text-muted);">
          🎓 Google Classroom
        </button>
        <button class="tab-btn" data-tab="tab-bank" style="padding:8px 16px;border:none;background:none;font-weight:700;font-size:13px;cursor:pointer;color:var(--c-text-muted);">
          🗄️ Banka Úloh
        </button>
      </div>

      <!-- OBSAH 1: PREZENTACE -->
      <div id="tab-pres" class="tab-content" style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px;border:1px solid var(--c-border);border-radius:var(--r-xl);background:var(--c-surface);gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:44px;height:44px;border-radius:12px;background:rgba(37,99,235,.1);color:#2563eb;display:flex;align-items:center;justify-content:center;font-size:22px;">🖨️</div>
            <div>
              <div style="font-size:15px;font-weight:800;color:var(--c-text);">Export Prezentace do PDF (Slidy)</div>
              <div style="font-size:12px;color:var(--c-text-muted);">Tisková verze prezentace na šířku (Landscape) se všemi slidy, diagramy a kódem.</div>
            </div>
          </div>
          <button id="btn-export-pres-pdf" class="btn btn-primary btn-sm" style="background:#2563eb;border:none;font-weight:800;padding:8px 18px;">
            🖨️ Vytisknout / PDF
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px;border:1px solid var(--c-border);border-radius:var(--r-xl);background:var(--c-surface);gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:44px;height:44px;border-radius:12px;background:rgba(14,165,233,.1);color:#0284c7;display:flex;align-items:center;justify-content:center;font-size:22px;">📄</div>
            <div>
              <div style="font-size:15px;font-weight:800;color:var(--c-text);">Stáhnout Markdown (.md)</div>
              <div style="font-size:12px;color:var(--c-text-muted);">Kompletní zdrojový text v Markdownu pro studium nebo import do prezentačních nástrojů.</div>
            </div>
          </div>
          <button id="btn-export-pres-md" class="btn btn-secondary btn-sm" style="font-weight:800;padding:8px 18px;">
            ⬇️ Stáhnout .md
          </button>
        </div>
      </div>

      <!-- OBSAH 2: VÝPISKY -->
      <div id="tab-notes" class="tab-content" style="display:none;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px;border:1px solid var(--c-border);border-radius:var(--r-xl);background:var(--c-surface);gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:44px;height:44px;border-radius:12px;background:rgba(79,70,229,.1);color:#4f46e5;display:flex;align-items:center;justify-content:center;font-size:22px;">🖨️</div>
            <div>
              <div style="font-size:15px;font-weight:800;color:var(--c-text);">Tisk Výpisků do A4 PDF</div>
              <div style="font-size:12px;color:var(--c-text-muted);">Sázka skript s kapitolami, diagramy, formátovaným kódem a kontrolními otázkami.</div>
            </div>
          </div>
          <button id="btn-print-script" class="btn btn-primary btn-sm" style="background:#4f46e5;border:none;font-weight:800;padding:8px 18px;">
            🖨️ Vytisknout / PDF
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px;border:1px solid var(--c-border);border-radius:var(--r-xl);background:var(--c-surface);gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:44px;height:44px;border-radius:12px;background:rgba(56,189,248,.1);color:#0284c7;display:flex;align-items:center;justify-content:center;font-size:22px;">📄</div>
            <div>
              <div style="font-size:15px;font-weight:800;color:var(--c-text);">Stáhnout Markdown (.md)</div>
              <div style="font-size:12px;color:var(--c-text-muted);">Kompletní zdrojový text výpisků ve formátu Markdown.</div>
            </div>
          </div>
          <button id="btn-dl-md" class="btn btn-secondary btn-sm" style="font-weight:800;padding:8px 18px;">
            ⬇️ Stáhnout .md
          </button>
        </div>
      </div>

      <!-- OBSAH 3: GOOGLE CLASSROOM -->
      <div id="tab-cr" class="tab-content" style="display:none;flex-direction:column;gap:12px;">
        <div style="text-align:center;padding:24px;border:1.5px solid rgba(0,131,45,.4);border-radius:var(--r-xl);background:linear-gradient(135deg,rgba(0,131,45,.04),rgba(16,185,129,.04));">
          <div style="width:54px;height:54px;border-radius:16px;background:#00832d;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:28px;margin-bottom:12px;box-shadow:0 4px 14px rgba(0,131,45,.3);">🎓</div>
          <h4 style="font-size:17px;font-weight:900;color:var(--c-text);margin:0 0 6px 0;">Publikovat do Google Classroom</h4>
          <p style="font-size:13px;color:var(--c-text-muted);max-width:520px;margin:0 auto 18px auto;line-height:1.5;">
            Vygeneruje materiály a výpisky a automaticky je připojí jako nový materiál nebo úkol ve vašem kurzu v Google Classroom.
          </p>
          <button id="btn-open-cr" class="btn btn-primary" style="background:#00832d;border:none;font-weight:800;padding:10px 24px;font-size:14px;box-shadow:0 3px 12px rgba(0,131,45,.3);">
            🚀 Sdílet do Učebny
          </button>
        </div>
      </div>

      <!-- OBSAH 4: BANKA ÚLOH -->
      <div id="tab-bank" class="tab-content" style="display:none;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border:1px solid var(--c-border);border-radius:var(--r-xl);background:var(--c-surface);gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:42px;height:42px;border-radius:10px;background:rgba(147,51,234,.1);color:#9333ea;display:flex;align-items:center;justify-content:center;font-size:20px;">📄</div>
            <div>
              <div style="font-size:14px;font-weight:800;color:var(--c-text);">Google Forms Kvíz (Apps Script)</div>
              <div style="font-size:12px;color:var(--c-text-muted);">Vygeneruje kód pro samoopravovací Google Formulář se stupnicí a body.</div>
            </div>
          </div>
          <button id="btn-bank-gforms" class="btn btn-sm" style="background:#9333ea;color:#fff;border:none;font-weight:800;padding:8px 16px;">
            Zobrazit Kód
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border:1px solid var(--c-border);border-radius:var(--r-xl);background:var(--c-surface);gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:42px;height:42px;border-radius:10px;background:rgba(2,132,199,.1);color:#0284c7;display:flex;align-items:center;justify-content:center;font-size:20px;">🗄️</div>
            <div>
              <div style="font-size:14px;font-weight:800;color:var(--c-text);">Export pro Moodle (GIFT)</div>
              <div style="font-size:12px;color:var(--c-text-muted);">Stáhne banku úloh pro import do Moodle Kvízu ve standardním formátu GIFT.</div>
            </div>
          </div>
          <button id="btn-bank-moodle" class="btn btn-secondary btn-sm" style="font-weight:800;padding:8px 16px;">
            ⬇️ Stáhnout .txt
          </button>
        </div>

        <!-- Podrobný návod jak postupovat -->
        <div style="background:var(--c-surface-2);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:14px 18px;font-size:12px;line-height:1.6;color:var(--c-text);">
          <div style="font-weight:800;color:#9333ea;text-transform:uppercase;margin-bottom:8px;letter-spacing:.05em;">
            📖 Návod jak postupovat při importu do Google Forms & Moodle:
          </div>
          
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;" class="ai-form-grid">
            <div style="background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--r-md);padding:10px 12px;">
              <strong style="color:#0f9d58;display:block;margin-bottom:4px;">📋 Postup pro Google Forms:</strong>
              <ol style="margin:0;padding-left:18px;">
                <li>Klikněte na <strong>Zobrazit Kód</strong> a zkopírujte Apps Script.</li>
                <li>Otevřete <a href="https://script.google.com" target="_blank" style="color:#2563eb;text-decoration:underline;">script.google.com</a> a založte nový projekt.</li>
                <li>Vložte kód a klikněte na <strong>Spustit</strong>. Formulář se ihned vytvoří na vašem Google Disku.</li>
              </ol>
            </div>

            <div style="background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--r-md);padding:10px 12px;">
              <strong style="color:#0284c7;display:block;margin-bottom:4px;">🗄️ Postup pro Moodle:</strong>
              <ol style="margin:0;padding-left:18px;">
                <li>Klikněte na <strong>Stáhnout .txt</strong> (soubor GIFT).</li>
                <li>V kurzu Moodle klikněte na <strong>Banka úloh</strong> → <strong>Importovat</strong>.</li>
                <li>Jako typ formátu zvolte <strong>Formát GIFT</strong> a přetáhněte stažený .txt soubor.</li>
              </ol>
            </div>
          </div>
        </div>

      </div>

      <!-- Spodní lišta -->
      <div style="display:flex;justify-content:flex-end;border-top:1px solid var(--c-border);padding-top:16px;margin-top:18px;">
        <button id="notes-modal-close-2" class="btn btn-secondary">Zavřít</button>
      </div>

    `
  });

  modal.querySelector("#notes-modal-close").addEventListener("click", close);
  modal.querySelector("#notes-modal-close-2").addEventListener("click", close);

  // Přepínání záložek
  const tabs = modal.querySelectorAll(".tab-btn");
  const tabContents = modal.querySelectorAll(".tab-content");

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      tabs.forEach(t => {
        t.classList.remove("active");
        t.style.borderBottom = "none";
        t.style.color = "var(--c-text-muted)";
      });
      tab.classList.add("active");
      tab.style.borderBottom = "3px solid #2563eb";
      tab.style.color = "#2563eb";

      const target = tab.dataset.tab;
      tabContents.forEach(tc => {
        tc.style.display = tc.id === target ? "flex" : "none";
      });
    });
  });

  // Handlers
  modal.querySelector("#btn-export-pres-pdf").addEventListener("click", () => {
    printPresentationSlides({ title, subject, ragData });
  });

  modal.querySelector("#btn-export-pres-md").addEventListener("click", () => {
    const filename = sanitizeFilename(title, "prezentace") + ".md";
    downloadMarkdownFile(filename, notesText);
  });

  modal.querySelector("#btn-print-script").addEventListener("click", () => {
    printStudyGuide({ title, subject, ragData, questions, rawText });
  });

  modal.querySelector("#btn-dl-md").addEventListener("click", () => {
    const filename = sanitizeFilename(title, "vypisky") + "_vypisky.md";
    downloadMarkdownFile(filename, notesText);
  });

  modal.querySelector("#btn-open-cr").addEventListener("click", () => {
    close();
    shareToGoogleClassroom({ title, description: notesText });
  });

  modal.querySelector("#btn-bank-gforms").addEventListener("click", () => {
    close();
    openGoogleFormsModal({ title, questions, subject });
  });

  modal.querySelector("#btn-bank-moodle").addEventListener("click", () => {
    const giftCode = buildMoodleGift(title, questions);
    const filename = sanitizeFilename(title, "moodle_banka") + "_gift.txt";
    downloadMoodleGift(filename, giftCode);
  });
}

function downloadMarkdownFile(filename, content) {
  downloadFile(filename, content, "text/markdown;charset=utf-8");
}
