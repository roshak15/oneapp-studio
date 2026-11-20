// ============================================================
// TestPrintExport.js – Generátor tiskové verze testu a PDF protokolu
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { createModal } from "./domUtils.js";
import { escapeHtml } from "./stringUtils.js";

/**
 * Pomocná funkce: Navrhne vhodnější znění otázky pro tvořivou / otevřenou odpověď
 * (odstraní formulace typu "Která z následujících možností...", "Který z níže uvedených...")
 */
export function adaptQuestionForOpenResponse(originalQ) {
  let q = String(originalQ || "").trim();
  
  // Odstranění častých klišé z ABCD otázek
  q = q.replace(/^Kter[ýáé]\s+z\s+následujících\s+(možností|zápisů|příkazů|kódů|tvrzení)\s+/i, "Jaký ")
       .replace(/^Kter[ýáé]\s+z\s+níže\s+uvedených\s+(možností|zápisů|příkazů|kódů|tvrzení)\s+/i, "Jaký ")
       .replace(/\s+z\s+následujících\s+možností(?=[\s.,;:!?]|$)/gi, "")
       .replace(/\s+z\s+níže\s+uvedených(?=[\s.,;:!?]|$)/gi, "")
       .replace(/^Označte,\s+kter[ýáé]\s+/i, "Který ");
  
  return q;
}

/**
 * Otevře interaktivní konfigurační modal pro tisk testu / export do PDF
 * s možností editovat otázky a odpovědi pro tiskovou variantu
 * @param {Object} params
 * @param {string} params.title - Název testu
 * @param {string} [params.subject] - Předmět / Třída
 * @param {Array} params.questions - Pole otázek { cat, q, opts, a, exp }
 */
export function openTestPrintModal({ title = "Test", subject = "POS", questions = [] }) {
  const currentYear = new Date().getFullYear();
  const totalQuestions = questions.length;

  // Pracovní kopie otázek pro tisk (umožňuje úpravy znění specificky pro papírovou verzi)
  const workingQuestions = questions.map((q, idx) => ({
    ...q,
    format: "choice", // "choice" | "open"
    printQ: q.q || `Otázka ${idx + 1}`,
    printExpected: Array.isArray(q.opts) ? (q.opts[q.a] || "") : "",
    printExp: q.exp || "",
    printPoints: 1
  }));

  const { modalEl: modal, close } = createModal({
    maxWidth: "820px",
    contentHtml: `
      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--c-border);padding-bottom:14px;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;">🖨️</div>
          <div>
            <h3 style="font-size:18px;font-weight:900;color:var(--c-text);margin:0;">Tisk testu & Export do PDF</h3>
            <p style="font-size:12px;color:var(--c-text-muted);margin:2px 0 0 0;">${escapeHtml(title)} (${totalQuestions} otázek) · VOŠ a SPŠE Františka Křižíka</p>
          </div>
        </div>
        <button id="print-modal-close" class="btn btn-ghost btn-sm" style="font-size:16px;">✕</button>
      </div>

      <!-- Konfigurační mřížka -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;" class="ai-form-grid">
        
        <!-- 1. Varianta dokumentu -->
        <div>
          <label class="label" style="font-weight:800;font-size:12px;">Varianta dokumentu</label>
          <select id="print-doc-type" class="input" style="font-size:13px;">
            <option value="student" selected>👤 Zadání pro studenty (k vyplnění)</option>
            <option value="teacher">🔑 Klíč pro učitele (správné odpovědi + řešení)</option>
            <option value="both">📑 Obě varianty (Zadání + Klíč na další stránce)</option>
          </select>
        </div>

        <!-- 2. Typ otázek globálně -->
        <div>
          <label class="label" style="font-weight:800;font-size:12px;">Výchozí typ odpovědí pro tisk</label>
          <select id="print-q-format" class="input" style="font-size:13px;">
            <option value="choice" selected>🔘 Výběr z možností (ABCD s kroužkováním [ ])</option>
            <option value="open">✍️ Tvořivá / otevřená odpověď (linkované řádky)</option>
            <option value="mixed">🔀 Kombinovaný režim (nastavit u každé otázky)</option>
          </select>
        </div>

        <!-- 3. Doplňková nastavení -->
        <div style="grid-column:1/-1;background:var(--c-surface-2);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:12px 16px;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--c-text-muted);letter-spacing:.06em;margin-bottom:8px;">
            ⚙️ Parametry tiskové stránky
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:18px;align-items:center;">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="print-toggle-scale" checked>
              <span>📊 Známkovací stupnice v záhlaví (1–5)</span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="print-toggle-bw" checked>
              <span>🖨️ Černobílý režim pro úsporný tisk</span>
            </label>
            <div id="line-count-box" style="display:flex;align-items:center;gap:8px;font-size:13px;">
              <span>Počet řádků pro odpověď:</span>
              <select id="print-line-count" class="input" style="width:70px;padding:3px 8px;font-size:12px;">
                <option value="3">3 řádky</option>
                <option value="4" selected>4 řádky</option>
                <option value="6">6 řádků</option>
                <option value="8">8 řádků</option>
              </select>
            </div>
          </div>
        </div>

      </div>

      <!-- 4. Seznam a úprava otázek pro tisk -->
      <div style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <span style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--c-text-muted);letter-spacing:.06em;">
            📝 Úprava otázek pro tisk (znění, body a typ odpovědi)
          </span>
          <span style="font-size:11px;color:var(--c-text-muted);">
            Změny platí pouze pro tiskovou verzi
          </span>
        </div>

        <div id="questions-edit-list" style="display:flex;flex-direction:column;gap:10px;max-height:300px;overflow-y:auto;padding-right:4px;">
          <!-- Dynamicky renderováno níže -->
        </div>
      </div>

      <!-- Akční tlačítka -->
      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--c-border);padding-top:16px;flex-wrap:wrap;gap:10px;">
        <div style="font-size:12px;color:var(--c-text-muted);">
          💡 V dialogu tisku zvolte <strong>"Uložit jako PDF"</strong> nebo vyberte tiskárnu.
        </div>
        <div style="display:flex;gap:8px;">
          <button id="btn-do-print" class="btn btn-primary" style="background:linear-gradient(135deg,#2563eb,#4f46e5);border:none;font-weight:800;padding:10px 20px;">
            🖨️ Otevřít tiskový náhled / PDF
          </button>
          <button id="print-modal-close-2" class="btn btn-secondary">Zavřít</button>
        </div>
      </div>
    `
  });

  modal.querySelector("#print-modal-close").addEventListener("click", close);
  modal.querySelector("#print-modal-close-2").addEventListener("click", close);

  const qFormatSelect = modal.querySelector("#print-q-format");
  const qEditList = modal.querySelector("#questions-edit-list");

  // Vykreslení seznamu otázek s možností úpravy
  const renderQuestionsList = () => {
    qEditList.innerHTML = workingQuestions.map((q, i) => {
      const isOpen = q.format === "open";
      const hasOptionsCliché = /z\s+následujících|z\s+těchto|která\s+možnost/i.test(q.printQ);

      return `
        <div style="border:1px solid var(--c-border);border-radius:var(--r-lg);padding:10px 12px;background:var(--c-surface);font-size:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <div style="display:flex;align-items:center;gap:6px;font-weight:800;color:var(--c-text);">
              <span style="width:20px;height:20px;border-radius:50%;background:#2563eb;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;">${i + 1}</span>
              <span>Otázka ${i + 1}</span>
              ${q.cat ? `<span style="font-size:10px;font-weight:normal;color:var(--c-text-muted);">(${escapeHtml(q.cat)})</span>` : ""}
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:11px;color:var(--c-text-muted);">Body:</span>
              <input type="number" class="q-pts-input input" data-idx="${i}" value="${q.printPoints}" min="1" max="10" style="width:50px;padding:2px 6px;font-size:11px;text-align:center;">
              <select class="q-format-select input" data-idx="${i}" style="width:150px;padding:2px 6px;font-size:11px;font-weight:700;">
                <option value="choice" ${!isOpen ? "selected" : ""}>🔘 Výběr ABCD</option>
                <option value="open" ${isOpen ? "selected" : ""}>✍️ Tvořivá (linky)</option>
              </select>
            </div>
          </div>

          <!-- Editace textu otázky -->
          <div style="margin-top:4px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2px;">
              <label style="font-size:10.5px;font-weight:700;color:var(--c-text-muted);">Znění otázky pro tisk:</label>
              ${isOpen && hasOptionsCliché ? `
                <button type="button" class="btn-auto-adapt btn-ghost" data-idx="${i}" style="font-size:10.5px;color:#2563eb;padding:0 4px;cursor:pointer;font-weight:700;border:none;background:none;">
                  ✨ Upravit formulaci pro otevřenou odpověď
                </button>
              ` : ""}
            </div>
            <input type="text" class="q-text-input input" data-idx="${i}" value="${escapeHtml(q.printQ)}" style="font-size:12px;padding:6px 10px;width:100%;">
          </div>

          <!-- Doplňková editace pro tvořivou odpověď (klíč řešení) -->
          ${isOpen ? `
            <div style="margin-top:8px;background:var(--c-surface-2);border:1px dashed #10b981;border-radius:var(--r-md);padding:8px 10px;font-size:11.5px;">
              <label style="font-weight:700;color:#059669;display:block;margin-bottom:3px;">🔑 Vzorová odpověď pro hodnotící klíč:</label>
              <input type="text" class="q-expected-input input" data-idx="${i}" value="${escapeHtml(q.printExpected)}" style="font-size:11.5px;padding:4px 8px;width:100%;margin-bottom:6px;">
              
              <label style="font-weight:700;color:var(--c-text-muted);display:block;margin-bottom:3px;">💡 Kritéria hodnocení / vysvětlení:</label>
              <input type="text" class="q-exp-input input" data-idx="${i}" value="${escapeHtml(q.printExp)}" style="font-size:11.5px;padding:4px 8px;width:100%;">
            </div>
          ` : ""}
        </div>
      `;
    }).join("");

    // Bind listeners pro inline editace
    qEditList.querySelectorAll(".q-text-input").forEach(input => {
      input.addEventListener("input", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        workingQuestions[idx].printQ = e.target.value;
      });
    });

    qEditList.querySelectorAll(".q-expected-input").forEach(input => {
      input.addEventListener("input", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        workingQuestions[idx].printExpected = e.target.value;
      });
    });

    qEditList.querySelectorAll(".q-exp-input").forEach(input => {
      input.addEventListener("input", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        workingQuestions[idx].printExp = e.target.value;
      });
    });

    qEditList.querySelectorAll(".q-pts-input").forEach(input => {
      input.addEventListener("change", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        workingQuestions[idx].printPoints = Math.max(1, parseInt(e.target.value, 10) || 1);
      });
    });

    qEditList.querySelectorAll(".btn-auto-adapt").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const idx = parseInt(e.currentTarget.dataset.idx, 10);
        const adapted = adaptQuestionForOpenResponse(workingQuestions[idx].printQ);
        workingQuestions[idx].printQ = adapted;
        renderQuestionsList();
      });
    });

    qEditList.querySelectorAll(".q-format-select").forEach(select => {
      select.addEventListener("change", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        const newFormat = e.target.value;
        workingQuestions[idx].format = newFormat;
        if (newFormat === "open") {
          // Automaticky přizpůsobíme text, pokud obsahuje klišé z ABCD
          workingQuestions[idx].printQ = adaptQuestionForOpenResponse(workingQuestions[idx].printQ);
        }
        renderQuestionsList();
      });
    });
  };

  // Změna globálního typu formátu
  qFormatSelect.addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "choice") {
      workingQuestions.forEach(q => q.format = "choice");
    } else if (val === "open") {
      workingQuestions.forEach(q => {
        q.format = "open";
        q.printQ = adaptQuestionForOpenResponse(q.printQ);
      });
    }
    renderQuestionsList();
  });

  renderQuestionsList();

  // Tlačítko tisku
  modal.querySelector("#btn-do-print").addEventListener("click", () => {
    const docType = modal.querySelector("#print-doc-type").value;
    const showScale = modal.querySelector("#print-toggle-scale").checked;
    const bwMode = modal.querySelector("#print-toggle-bw").checked;
    const lineCount = parseInt(modal.querySelector("#print-line-count").value, 10) || 4;

    executePrint({
      title,
      subject,
      questions: workingQuestions,
      docType,
      showScale,
      bwMode,
      lineCount,
      currentYear
    });
  });
}

/**
 * Vygeneruje kompletní HTML dokument pro tisk a spustí tiskové okno
 */
function executePrint({
  title,
  subject,
  questions,
  docType,
  showScale,
  bwMode,
  lineCount,
  currentYear
}) {
  const printWin = window.open("", "_blank", "width=920,height=850");
  if (!printWin) {
    alert("Prohlížeč zablokoval vyskakovací okno pro tisk. Povolte prosím vyskakovací okna.");
    return;
  }

  const primaryColor = bwMode ? "#000000" : "#2563eb";
  const borderColor = bwMode ? "#000000" : "#cbd5e1";
  const totalPoints = questions.reduce((sum, q) => sum + (q.printPoints || 1), 0);

  const renderQuestionBlock = (q, idx, isTeacher) => {
    const qNum = idx + 1;
    const isOpen = q.format === "open";
    const correctIdx = typeof q.a === "number" ? q.a : 0;
    const opts = Array.isArray(q.opts) ? q.opts : [];
    const pts = q.printPoints || 1;
    const qText = q.printQ || q.q;

    let answerHtml = "";

    if (isOpen) {
      // Tvořivá / otevřená odpověď (linkované řádky)
      if (isTeacher) {
        // Klíč pro učitele
        answerHtml = `
          <div style="margin-top:8px;background:${bwMode ? "#f8f8f8" : "#ecfdf5"};border:1.5px solid ${bwMode ? "#000" : "#10b981"};padding:8px 12px;border-radius:6px;font-size:12px;">
            <div style="color:${bwMode ? "#000" : "#065f46"};font-weight:bold;margin-bottom:2px;">🔑 VZOROVÁ ODPOVĚĎ:</div>
            <div style="font-weight:600;">${escapeHtml(q.printExpected || opts[correctIdx] || "")}</div>
            ${q.printExp ? `<div style="margin-top:4px;font-size:11px;color:${bwMode ? "#333" : "#047857"};">💡 <em>Kritéria / vysvětlení:</em> ${escapeHtml(q.printExp)}</div>` : ""}
          </div>
        `;
      } else {
        // Linkované řádky pro studenta
        const lines = [];
        for (let i = 0; i < lineCount; i++) {
          lines.push(`<div style="border-bottom:1px dotted #64748b;height:24px;margin-top:2px;"></div>`);
        }
        answerHtml = `
          <div style="margin-top:8px;">
            <div style="font-size:11px;color:#64748b;margin-bottom:2px;">Odpověď studenta / výpočet / kód:</div>
            ${lines.join("")}
          </div>
        `;
      }
    } else {
      // Standardní uzavřené ABCD možnosti
      answerHtml = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin-top:8px;">
          ${opts.map((opt, oi) => {
            const isCorrect = oi === correctIdx;
            const letter = String.fromCharCode(65 + oi);

            if (isTeacher) {
              return `
                <div style="display:flex;align-items:flex-start;gap:6px;font-size:12px;padding:4px 6px;border-radius:4px;background:${isCorrect ? (bwMode ? "#eee" : "#dcfce7") : "transparent"};border:1px solid ${isCorrect ? (bwMode ? "#000" : "#22c55e") : "transparent"};font-weight:${isCorrect ? "bold" : "normal"};color:${isCorrect ? (bwMode ? "#000" : "#15803d") : "#333"};">
                  <span style="font-family:monospace;font-weight:900;">${isCorrect ? "[✓]" : "[  ]"} ${letter})</span>
                  <span style="flex:1;">${escapeHtml(opt)}</span>
                </div>
              `;
            } else {
              return `
                <div style="display:flex;align-items:flex-start;gap:6px;font-size:12px;padding:2px 0;">
                  <span style="font-family:monospace;font-weight:bold;font-size:13px;">[  ] ${letter})</span>
                  <span style="flex:1;">${escapeHtml(opt)}</span>
                </div>
              `;
            }
          }).join("")}
        </div>
        ${isTeacher && q.printExp ? `
          <div style="margin-top:6px;background:${bwMode ? "#f8f8f8" : "rgba(79,70,229,.06)"};border-left:3px solid ${primaryColor};padding:4px 8px;font-size:11px;color:${bwMode ? "#333" : "#4338ca"};">
            💡 <strong>Vysvětlení:</strong> ${escapeHtml(q.printExp)}
          </div>
        ` : ""}
      `;
    }

    return `
      <div style="page-break-inside:avoid;border-bottom:1px solid ${bwMode ? "#ccc" : "#e2e8f0"};padding:10px 0;margin-bottom:4px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
          <div style="font-size:13px;font-weight:bold;color:${bwMode ? "#000" : "#0f172a"};">
            <span style="color:${primaryColor};">${qNum}.</span> ${escapeHtml(qText)}
          </div>
          <div style="font-size:11px;font-weight:bold;color:#64748b;white-space:nowrap;">
            (${pts} ${pts === 1 ? "bod" : (pts < 5 ? "body" : "bodů")})
          </div>
        </div>
        ${q.cat ? `<div style="font-size:10px;color:#64748b;margin-top:2px;font-style:italic;">${escapeHtml(q.cat)}</div>` : ""}
        ${answerHtml}
      </div>
    `;
  };

  const renderDocumentSection = (isTeacher) => `
    <div class="${isTeacher && docType === "both" ? "page-break-before" : ""}">
      <!-- Hlavička školy a testu -->
      <div style="border-bottom:2.5px solid ${primaryColor};padding-bottom:8px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          <div style="font-size:11px;font-weight:900;color:${primaryColor};text-transform:uppercase;letter-spacing:1px;">
            VOŠ a SPŠE Františka Křižíka
          </div>
          <h1 style="font-size:20px;font-weight:900;margin:3px 0 0 0;color:#000;">
            ${escapeHtml(title)} ${isTeacher ? '<span style="color:#059669;font-size:15px;margin-left:8px;">[KLÍČ SPRÁVNÝCH ODPOVĚDÍ]</span>' : ''}
          </h1>
        </div>
        <div style="text-align:right;font-size:11px;color:#475569;line-height:1.4;">
          <strong>${isTeacher ? "HODNOTÍCÍ KLÍČ" : "PÍSEMNÝ TEST"}</strong><br>
          Datum: ___ . ___ . ${currentYear}
        </div>
      </div>

      <!-- Identifikační mřížka a stupnice -->
      <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:10px;border:1px solid ${borderColor};border-radius:6px;padding:10px;margin-bottom:16px;background:${bwMode ? "#fff" : "#f8fafc"};font-size:12px;">
        <div style="display:flex;flex-direction:column;gap:6px;">
          <div><strong>Předmět / Třída:</strong> ${escapeHtml(subject || "Odborný předmět")}</div>
          <div><strong>Jméno a příjmení:</strong> ${isTeacher ? "<em>VZOROVÉ ŘEŠENÍ</em>" : "_______________________________"}</div>
          <div><strong>Hodnocení:</strong> _______ / ${totalPoints} bodů &nbsp;&nbsp; <strong>Známka:</strong> _______</div>
        </div>
        ${showScale ? `
          <div style="border-left:1px solid ${borderColor};padding-left:10px;font-size:10.5px;line-height:1.45;">
            <div style="font-weight:bold;color:${primaryColor};margin-bottom:2px;text-transform:uppercase;">Stupnice hodnocení:</div>
            <div>• <strong>1 (Výborně):</strong> 85–100 % (${Math.ceil(totalPoints * 0.85)}–${totalPoints} b.)</div>
            <div>• <strong>2 (Chvalitebně):</strong> 70–84 % (${Math.ceil(totalPoints * 0.70)}–${Math.ceil(totalPoints * 0.85) - 1} b.)</div>
            <div>• <strong>3 (Dobře):</strong> 50–69 % (${Math.ceil(totalPoints * 0.50)}–${Math.ceil(totalPoints * 0.70) - 1} b.)</div>
            <div>• <strong>4 (Dostatečně):</strong> 35–49 % (${Math.ceil(totalPoints * 0.35)}–${Math.ceil(totalPoints * 0.50) - 1} b.)</div>
            <div>• <strong>5 (Nedostatečně):</strong> 0–34 % (&lt; ${Math.ceil(totalPoints * 0.35)} b.)</div>
          </div>
        ` : '<div></div>'}
      </div>

      <!-- Seznam otázek -->
      <div>
        ${questions.map((q, idx) => renderQuestionBlock(q, idx, isTeacher)).join("")}
      </div>
    </div>
  `;

  let bodyContent = "";
  if (docType === "student") {
    bodyContent = renderDocumentSection(false);
  } else if (docType === "teacher") {
    bodyContent = renderDocumentSection(true);
  } else if (docType === "both") {
    bodyContent = renderDocumentSection(false) + renderDocumentSection(true);
  }

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="cs">
    <head>
      <meta charset="utf-8">
      <title>${escapeHtml(title)} - ${docType === "teacher" ? "Klíč řešení" : "Test pro tisk"}</title>
      <style>
        @page { size: A4; margin: 12mm 15mm; }
        body {
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #000;
          line-height: 1.45;
          margin: 0;
          padding: 20px;
          background: #fff;
        }
        .page-break-before {
          page-break-before: always;
          margin-top: 30px;
          padding-top: 20px;
        }
        @media print {
          body { padding: 0; }
          .no-print { display: none !important; }
          .page-break-before { page-break-before: always; margin-top: 0; padding-top: 0; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="background:#f1f5f9;border:1px solid #cbd5e1;padding:12px 18px;border-radius:8px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <strong style="font-size:14px;color:#0f172a;">🖨️ Tiskový náhled (${docType === "student" ? "Zadání" : docType === "teacher" ? "Klíč učitele" : "Zadání + Klíč"}):</strong>
          <span style="font-size:12px;color:#64748b;margin-left:8px;">Pro uložení jako PDF vyberte v tiskovém okně "Uložit jako PDF".</span>
        </div>
        <button onclick="window.print()" style="background:${primaryColor};color:#fff;border:none;padding:9px 18px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.15);">
          🖨️ Vytisknout / Uložit PDF
        </button>
      </div>

      ${bodyContent}
    </body>
    </html>
  `);

  printWin.document.close();
}
