// ============================================================
// DocxLabExport.js – Generování DOCX protokolu a PDF/Tisk
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { downloadFile } from "./domUtils.js";
import { sanitizeFilename, escapeHtml } from "./stringUtils.js";

/**
 * Generuje a stáhne plně formátovaný MS Word (.doc / HTML MIME) dokument s protokolovým zadáním
 * @param {Object} labData 
 * @param {Object} options { showScreenshots: true, showSolution: false, bwMode: false, cleanTextMode: false }
 */
export function exportLabToDocx(labData, options = {}) {
  const { showScreenshots = true, showSolution = false, bwMode = false, cleanTextMode = false } = options;
  const title = labData.title || "Praktické cvičení";
  const filename = `${sanitizeFilename(title, "zadani")}_zadani.doc`;

  // Barevná paleta (B&W vs. Barevná)
  const primaryColor = bwMode ? "#000000" : "#4f46e5";
  const headerBorder = bwMode ? "2pt solid #000000" : "2pt solid #4f46e5";
  const sectionBorder = bwMode ? "1pt solid #000000" : "1pt solid #6366f1";
  const thBg = bwMode ? "#f8fafc" : "#f1f5f9";
  const cmdBg = bwMode ? "#f1f5f9" : "#0f172a";
  const cmdColor = bwMode ? "#000000" : "#38bdf8";

  const htmlContent = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' 
          xmlns:w='urn:schemas-microsoft-com:office:word' 
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>${escapeHtml(title)}</title>
      <style>
        @page WordSection1 {
          size: 595.3pt 841.9pt; /* A4 */
          margin: 2.0cm 2.0cm 2.0cm 2.0cm;
          mso-header-margin: 35.4pt;
          mso-footer-margin: 35.4pt;
          mso-paper-source: 0;
        }
        div.WordSection1 { page: WordSection1; }
        body {
          font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
          font-size: 11pt;
          line-height: 1.4;
          color: #0f172a;
        }
        img {
          max-width: 100%;
          height: auto;
          object-fit: contain;
        }
        .school-header {
          border-bottom: ${headerBorder};
          padding-bottom: 8pt;
          margin-bottom: 15pt;
        }
        .school-title {
          font-size: 10pt;
          font-weight: bold;
          color: ${primaryColor};
          text-transform: uppercase;
          letter-spacing: 1pt;
        }
        .doc-title {
          font-size: 18pt;
          font-weight: bold;
          color: #0f172a;
          margin-top: 4pt;
          margin-bottom: 0pt;
        }
        .meta-table {
          width: 100%;
          table-layout: fixed;
          word-wrap: break-word;
          border-collapse: collapse;
          margin-bottom: 15pt;
          border: 1pt solid #cbd5e1;
        }
        .meta-table td, .meta-table th {
          border: 1pt solid #cbd5e1;
          padding: 6pt 8pt;
          font-size: 10pt;
        }
        .meta-table th {
          background-color: ${thBg};
          text-align: left;
          color: #334155;
        }
        .section-title {
          font-size: 12pt;
          font-weight: bold;
          color: ${primaryColor};
          border-bottom: ${sectionBorder};
          padding-bottom: 3pt;
          margin-top: 14pt;
          margin-bottom: 8pt;
        }
        .task-box {
          border: ${cleanTextMode ? "none" : "1pt solid #cbd5e1"};
          background-color: ${cleanTextMode || bwMode ? "#ffffff" : "#f8fafc"};
          padding: ${cleanTextMode ? "6pt 0" : "10pt"};
          margin-bottom: 12pt;
          border-radius: 4pt;
        }
        .task-header {
          font-size: 11pt;
          font-weight: bold;
          color: ${bwMode ? "#000000" : "#312e81"};
          margin-bottom: 4pt;
        }
        .command-box {
          font-family: 'Consolas', 'Courier New', monospace;
          background-color: ${cmdBg};
          color: ${cmdColor};
          padding: 6pt 10pt;
          font-size: 9.5pt;
          border: ${bwMode ? "1pt solid #cbd5e1" : "none"};
          border-radius: 3pt;
          margin-top: 4pt;
          margin-bottom: 6pt;
          max-width: 100%;
          word-break: break-word;
          white-space: pre-wrap;
          box-sizing: border-box;
        }
        .screenshot-box {
          border: 1.5pt dashed #94a3b8;
          background-color: #ffffff;
          padding: 12pt;
          text-align: center;
          color: #475569;
          font-size: 9.5pt;
          margin-top: 8pt;
          border-radius: 4pt;
        }
        .solution-box {
          background-color: ${bwMode ? "#ffffff" : "#ecfdf5"};
          border: 1.5pt solid ${bwMode ? "#000000" : "#10b981"};
          padding: 8pt 10pt;
          margin-top: 8pt;
          border-radius: 4pt;
          color: ${bwMode ? "#000000" : "#065f46"};
          font-size: 9.5pt;
        }
        .scoring-table {
          width: 100%;
          table-layout: fixed;
          word-wrap: break-word;
          border-collapse: collapse;
          margin-top: 10pt;
        }
        .scoring-table td, .scoring-table th {
          border: 1pt solid #cbd5e1;
          padding: 5pt 8pt;
          font-size: 9.5pt;
        }
        .scoring-table th {
          background-color: ${bwMode ? "#f1f5f9" : "#e0e7ff"};
          color: ${bwMode ? "#000000" : "#3730a3"};
        }
        .footer-note {
          font-size: 8.5pt;
          color: #94a3b8;
          text-align: center;
          margin-top: 25pt;
          border-top: 1pt solid #e2e8f0;
          padding-top: 6pt;
        }
      </style>
    </head>
    <body>
      <div class="WordSection1">
        <!-- Hlavička školy -->
        <div class="school-header">
          <div class="school-title">VOŠ a SPŠE Františka Křižíka &bull; Laboratorní protokol</div>
          <h1 class="doc-title">${escapeHtml(title)}</h1>
        </div>

        <!-- Identifikační tabulka pro studenta -->
        <table class="meta-table">
          <tr>
            <th style="width: 20%;">Předmět / Třída:</th>
            <td style="width: 30%;">${escapeHtml(labData.subject || "POS")}</td>
            <th style="width: 20%;">Datum vypracování:</th>
            <td style="width: 30%;">___ . ___ . 2026</td>
          </tr>
          <tr>
            <th>OS / Prostředí:</th>
            <td>${escapeHtml(labData.environment || "AlmaLinux 9")}</td>
            <th>Formát práce:</th>
            <td>${escapeHtml(labData.teamFormat || "Jednotlivec")}</td>
          </tr>
          <tr>
            <th>Jméno studenta:</th>
            <td>___________________________</td>
            <th>Členové týmu:</th>
            <td>___________________________</td>
          </tr>
          <tr>
            <th>Získané body:</th>
            <td>_______ / 100 bodů</td>
            <th>Výsledná známka:</th>
            <td>___________________________</td>
          </tr>
        </table>

        <!-- Cíle cvičení -->
        <div class="section-title">1. Cíle cvičení</div>
        <ul>
          ${(labData.objectives || []).map(obj => `<li>${escapeHtml(obj)}</li>`).join("")}
        </ul>

        <!-- Předpoklady -->
        <div class="section-title">2. Požadované prostředí</div>
        <ul>
          ${(labData.prerequisites || []).map(pre => `<li>${escapeHtml(pre)}</li>`).join("")}
        </ul>

        <!-- Praktické úkoly a screenshoty -->
        <div class="section-title">3. Úkoly a dokumentace</div>
        ${(labData.tasks || []).map(task => `
          <div class="task-box">
            <div class="task-header">Úkol ${task.step}: ${escapeHtml(task.title)}</div>
            <div style="line-height:1.5;">${escapeHtml(task.instruction)}</div>
            ${task.commandHint ? `<div class="command-box">Příkaz / Nápověda: ${escapeHtml(task.commandHint)}</div>` : ""}
            ${!cleanTextMode && showScreenshots && task.screenshotPrompt !== false ? `
              <div class="screenshot-box">
                📷 Sem vložte screenshot: <em>${escapeHtml(task.screenshotPrompt || 'výstup z terminálu')}</em>
              </div>
            ` : ""}
            ${showSolution && task.teacherSolution ? `
              <div class="solution-box">
                🔑 <strong>VZOROVÉ ŘEŠENÍ (KLÍČ UČITELE):</strong><br>
                ${escapeHtml(task.teacherSolution)}
              </div>
            ` : ""}
          </div>
        `).join("")}

        <!-- Bodové hodnocení -->
        <div class="section-title">4. Hodnocení</div>
        <table class="scoring-table">
          <thead>
            <tr>
              <th style="width: 70%;">Úkol</th>
              <th style="width: 30%; text-align: center;">Body</th>
            </tr>
          </thead>
          <tbody>
            ${(labData.scoring || []).map(s => `
              <tr>
                <td>${escapeHtml(s.task)}</td>
                <td style="text-align: center; font-weight: bold;">${escapeHtml(s.points)} b.</td>
              </tr>
            `).join("")}
            <tr style="background-color: #f1f5f9; font-weight: bold;">
              <td>Celkem:</td>
              <td style="text-align: center; color: ${bwMode ? "#000000" : "#4f46e5"};">100 bodů</td>
            </tr>
          </tbody>
        </table>

        <!-- Patička -->
        <div class="footer-note">
          Tento laboratorní protokol byl vygenerován pro potřeby výuky na VOŠ a SPŠE Františka Křižíka.
        </div>
      </div>
    </body>
    </html>
  `;

  // Stáhnout jako .doc soubor
  downloadFile(filename, htmlContent, 'application/msword;charset=utf-8', true);
}

/**
 * Vytiskne zadání do formátu PDF / na tiskárnu přes dialog prohlížeče
 * @param {Object} labData 
 * @param {Object} options 
 */
export function printLabAssignment(labData, options = {}) {
  const { showScreenshots = true, showSolution = false, bwMode = false, cleanTextMode = false } = options;
  const printWin = window.open("", "_blank", "width=900,height=800");
  if (!printWin) {
    alert("Povolte prosím vyskakovací okna pro tisk.");
    return;
  }

  const primaryColor = bwMode ? "#000000" : "#4f46e5";
  const cmdBg = bwMode ? "#f8fafc" : "#0f172a";
  const cmdColor = bwMode ? "#000000" : "#38bdf8";

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="cs">
    <head>
      <meta charset="utf-8">
      <title>${escapeHtml(labData.title || "Praktické cvičení")}</title>
      <style>
        @page { size: A4; margin: 15mm; }
        body {
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #0f172a;
          line-height: 1.5;
          margin: 0;
          padding: 20px;
          background: #fff;
        }
        img {
          max-width: 100%;
          height: auto;
          object-fit: contain;
        }
        .page-break { page-break-before: always; }
        .no-split { page-break-inside: avoid; }
        .school-header {
          border-bottom: 2.5px solid ${primaryColor};
          padding-bottom: 8px;
          margin-bottom: 16px;
        }
        .doc-title {
          font-size: 22px;
          font-weight: 800;
          color: #0f172a;
          margin: 4px 0;
        }
        table {
          width: 100%;
          table-layout: fixed;
          word-wrap: break-word;
          border-collapse: collapse;
          margin-bottom: 16px;
          font-size: 13px;
        }
        th, td {
          border: 1px solid #cbd5e1;
          padding: 6px 10px;
          text-align: left;
        }
        th {
          background: #f8fafc;
          font-weight: 600;
        }
        .section-title {
          font-size: 15px;
          font-weight: 700;
          color: ${primaryColor};
          border-bottom: 1px solid #cbd5e1;
          padding-bottom: 4px;
          margin-top: 18px;
          margin-bottom: 10px;
        }
        .task-box {
          border: ${cleanTextMode ? "none" : "1px solid #cbd5e1"};
          border-radius: 6px;
          padding: ${cleanTextMode ? "6px 0" : "10px 14px"};
          margin-bottom: 14px;
          background: ${cleanTextMode || bwMode ? "#ffffff" : "#f8fafc"};
          page-break-inside: avoid;
        }
        .command-box {
          font-family: monospace;
          background: ${cmdBg};
          color: ${cmdColor};
          padding: 8px 12px;
          border-radius: 4px;
          font-size: 12px;
          margin: 6px 0;
          max-width: 100%;
          word-break: break-word;
          white-space: pre-wrap;
          box-sizing: border-box;
        }
        .screenshot-box {
          border: 2px dashed #94a3b8;
          background: #ffffff;
          padding: 18px;
          text-align: center;
          color: #64748b;
          font-size: 12px;
          margin-top: 8px;
          border-radius: 6px;
        }
        .solution-box {
          background: ${bwMode ? "#fff" : "#ecfdf5"};
          border: 1.5px solid ${bwMode ? "#000" : "#10b981"};
          padding: 8px 12px;
          margin-top: 8px;
          border-radius: 6px;
          color: ${bwMode ? "#000" : "#065f46"};
          font-size: 12px;
        }
        @media print {
          body { padding: 0; }
          .no-print { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="background:#f1f5f9;border:1px solid #cbd5e1;padding:12px;border-radius:8px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <strong style="font-size:14px;">Náhled pro tisk / PDF:</strong>
          <span style="font-size:12px;color:#64748b;margin-left:8px;">Zvolte "Uložit jako PDF" nebo vyberte tiskárnu.</span>
        </div>
        <button onclick="window.print()" style="background:${primaryColor};color:#fff;border:none;padding:8px 16px;border-radius:6px;font-weight:bold;cursor:pointer;">
          🖨️ Vytisknout / Uložit PDF
        </button>
      </div>

      <div class="school-header">
        <div style="font-size:11px;font-weight:800;color:${primaryColor};text-transform:uppercase;letter-spacing:1px;">
          VOŠ a SPŠE Františka Křižíka &bull; Laboratorní protokol
        </div>
        <h1 class="doc-title">${escapeHtml(labData.title || "Praktické cvičení")}</h1>
      </div>

      <table>
        <tr>
          <th style="width:20%;">Předmět / Třída:</th>
          <td style="width:30%;">${escapeHtml(labData.subject || "POS")}</td>
          <th style="width:20%;">Datum:</th>
          <td style="width:30%;">___ . ___ . 2026</td>
        </tr>
        <tr>
          <th>OS / Prostředí:</th>
          <td>${escapeHtml(labData.environment || "AlmaLinux 9")}</td>
          <th>Formát:</th>
          <td>${escapeHtml(labData.teamFormat || "Jednotlivec")}</td>
        </tr>
        <tr>
          <th>Jméno studenta:</th>
          <td>___________________________</td>
          <th>Hodnocení:</th>
          <td>_______ / 100 b.</td>
        </tr>
      </table>

      <div class="section-title">1. Cíle cvičení</div>
      <ul style="font-size:13px;">
        ${(labData.objectives || []).map(obj => `<li>${escapeHtml(obj)}</li>`).join("")}
      </ul>

      <div class="section-title">2. Požadované prostředí</div>
      <ul style="font-size:13px;">
        ${(labData.prerequisites || []).map(pre => `<li>${escapeHtml(pre)}</li>`).join("")}
      </ul>

      <div class="section-title">3. Praktické úlohy</div>
      ${(labData.tasks || []).map(task => `
        <div class="task-box">
          <div style="font-weight:700;font-size:14px;color:${primaryColor};">Úkol ${task.step}: ${escapeHtml(task.title)}</div>
          <div style="font-size:13px;margin:4px 0;">${escapeHtml(task.instruction)}</div>
          ${task.commandHint ? `<div class="command-box">Příkaz: ${escapeHtml(task.commandHint)}</div>` : ""}
          ${!cleanTextMode && showScreenshots && task.screenshotPrompt !== false ? `
            <div class="screenshot-box">
              📷 Sem vložte screenshot: <em>${escapeHtml(task.screenshotPrompt || 'výstup z terminálu')}</em>
            </div>
          ` : ""}
          ${showSolution && task.teacherSolution ? `
            <div class="solution-box">
              🔑 <strong>VZOROVÉ ŘEŠENÍ:</strong><br>
              ${escapeHtml(task.teacherSolution)}
            </div>
          ` : ""}
        </div>
      `).join("")}

      <div class="section-title">4. Hodnocení</div>
      <table>
        <thead>
          <tr>
            <th style="width:75%;">Úkol</th>
            <th style="width:25%;text-align:center;">Body</th>
          </tr>
        </thead>
        <tbody>
          ${(labData.scoring || []).map(s => `
            <tr>
              <td>${escapeHtml(s.task)}</td>
              <td style="text-align:center;font-weight:bold;">${escapeHtml(s.points)} b.</td>
            </tr>
          `).join("")}
          <tr style="background:#f1f5f9;font-weight:bold;">
            <td>Celkem:</td>
            <td style="text-align:center;color:${primaryColor};">100 bodů</td>
          </tr>
        </tbody>
      </table>
    </body>
    </html>
  `);

  printWin.document.close();
}
