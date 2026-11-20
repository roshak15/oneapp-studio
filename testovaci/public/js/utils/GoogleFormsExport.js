// ============================================================
// GoogleFormsExport.js – Generátor Google Apps Scriptu pro Google Forms
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { createModal, downloadFile } from "./domUtils.js";
import { escapeHtml, sanitizeFilename } from "./stringUtils.js";

/**
 * Vygeneruje spustitelný Google Apps Script (.gs) kód, který v Google Drive
 * automaticky vytvoří plnohodnotný samoopravovací test v Google Forms včetně bodování,
 * správných odpovědí, vysvětlení a české známkovací stupnice.
 * 
 * @param {string} title - Název testu
 * @param {Array} questions - Pole otázek { cat, q, opts, a, exp }
 * @param {Object} options - Další možnosti { subject, pointsPerQuestion }
 * @returns {string} Google Apps Script kód
 */
export function buildGoogleAppsScript(title, questions = [], options = {}) {
  const safeTitle = (title || "Test").replace(/"/g, '\\"');
  const subject = (options.subject || "Odborný předmět").replace(/"/g, '\\"');
  const totalQuestions = questions.length;
  const pointsPerQuestion = options.pointsPerQuestion || 1;
  const maxScore = totalQuestions * pointsPerQuestion;

  // Sestavení otázek do Apps Scriptu
  const questionsCode = questions.map((q, idx) => {
    const qNum = idx + 1;
    const qCategory = q.cat ? JSON.stringify(`Kategorie / Zdroj: ${q.cat}`) : '""';
    const qExp = q.exp ? JSON.stringify(q.exp) : '""';
    const correctIdx = typeof q.a === "number" ? q.a : 0;
    const opts = Array.isArray(q.opts) ? q.opts : [];

    const choicesCode = opts.map((opt, oi) => {
      const optStr = JSON.stringify(opt);
      const isCorrect = oi === correctIdx;
      return `      item${qNum}.createChoice(${optStr}, ${isCorrect})`;
    }).join(",\n");

    return `  // ── Otázka ${qNum} ──────────────────────────────────────────────────
  var item${qNum} = form.addMultipleChoiceItem();
  item${qNum}.setTitle(${JSON.stringify(`${qNum}. ${q.q || ""}`)});
  if (${qCategory}) {
    item${qNum}.setHelpText(${qCategory});
  }
  item${qNum}.setPoints(${pointsPerQuestion});
  item${qNum}.setRequired(true);
  
  // Možnosti odpovědí (právě 1 správná)
  item${qNum}.setChoices([
${choicesCode}
  ]);
  
  // Zpětná vazba a vysvětlení správné odpovědi
  if (${qExp}) {
    var fbCorrect${qNum} = FormApp.createFeedback()
      .setText("✓ Správně! " + ${qExp})
      .build();
    var fbIncorrect${qNum} = FormApp.createFeedback()
      .setText("✕ Chyba. Správná odpověď byla: " + ${JSON.stringify(opts[correctIdx] || "")} + "\\n💡 Vysvětlení: " + ${qExp})
      .build();
    item${qNum}.setFeedbackForCorrect(fbCorrect${qNum});
    item${qNum}.setFeedbackForIncorrect(fbIncorrect${qNum});
  }`;
  }).join("\n\n");

  return `/**
 * ==============================================================================
 * VOŠ a SPŠE Františka Křižíka
 * Automatický generátor testu do Google Forms (Samoopravovací kvíz)
 * Téma: ${safeTitle}
 * Počet otázek: ${totalQuestions} (${maxScore} bodů)
 * ==============================================================================
 * 
 * NÁVOD K POUŽITÍ (3 jednoduché kroky):
 * 1. Otevřete https://script.google.com (nebo Google Disk -> Nový -> Další -> Google Apps Script)
 * 2. Vložte celý tento kód do editoru a uložte (Ctrl+S / Cmd+S)
 * 3. Klikněte na tlačítko "Spustit" (Run) u funkce createGoogleFormQuiz
 *    -> Formulář se ihned vytvoří na vašem Google Disku a v logu se zobrazí odkaz!
 */

function myFunction() {
  createGoogleFormQuiz();
}

function createGoogleFormQuiz() {
  // 1. Vytvoření formuláře
  var formTitle = "${safeTitle}";
  var form = FormApp.create(formTitle);
  
  // 2. Nastavení jako samoopravovací kvíz (Quiz)
  form.setIsQuiz(true);
  form.setAllowResponseEdits(false);
  form.setLimitOneResponsePerUser(false);
  form.setShuffleQuestions(false);
  
  // Popis testu se školní známkovací stupnicí
  var description = "VOŠ a SPŠE Františka Křižíka • Samoopravovací test\\n" +
    "Předmět: ${subject}\\n" +
    "Celkový počet otázek: ${totalQuestions} (Max. ${maxScore} bodů)\\n\\n" +
    "📊 STUPNICE HODNOCENÍ:\\n" +
    "  • Výborně (1): 85–100 % (min. " + Math.ceil(${maxScore} * 0.85) + " b.)\\n" +
    "  • Chvalitebně (2): 70–84 % (min. " + Math.ceil(${maxScore} * 0.70) + " b.)\\n" +
    "  • Dobře (3): 50–69 % (min. " + Math.ceil(${maxScore} * 0.50) + " b.)\\n" +
    "  • Dostatečně (4): 35–49 % (min. " + Math.ceil(${maxScore} * 0.35) + " b.)\\n" +
    "  • Nedostatečně (5): 0–34 % (méně než " + Math.ceil(${maxScore} * 0.35) + " b.)";
    
  form.setDescription(description);
  
  // 3. Identifikační údaje studenta
  var nameItem = form.addTextItem();
  nameItem.setTitle("Jméno a Příjmení studenta");
  nameItem.setRequired(true);
  
  var classItem = form.addTextItem();
  classItem.setTitle("Třída / Skupina");
  classItem.setRequired(true);
  
  // Oddělovač sekce pro samotný test
  form.addPageBreakItem().setTitle("Testové otázky");
  
  // 4. Přidání testových otázek
${questionsCode}

  // 5. Výpis odkazů do protokolu
  var editUrl = form.getEditUrl();
  var publishedUrl = form.getPublishedUrl();
  
  Logger.log("==================================================================");
  Logger.log("✓ Google Form byl úspěšně vytvořen na vašem Google Disku!");
  Logger.log("📝 Odkaz pro úpravy (učitel): " + editUrl);
  Logger.log("🚀 Odkaz pro studenty (vyplnění): " + publishedUrl);
  Logger.log("==================================================================");
  
  try {
    if (typeof Browser !== "undefined" && Browser.msgBox) {
      Browser.msgBox("Google Form byl vytvořen!\\n\\nOdkaz pro studenty:\\n" + publishedUrl);
    }
  } catch (e) {}
}
`;
}

/**
 * Stáhne Google Apps Script kód jako soubor .gs
 */
export function downloadGoogleAppsScript(filename, code) {
  downloadFile(filename.endsWith(".gs") ? filename : `${filename}.gs`, code, "text/javascript;charset=utf-8");
}

/**
 * Otevře interaktivní modální okno s náhledem Google Apps Scriptu,
 * tlačítkem kopírování a stažení .gs souboru.
 */
export function openGoogleFormsModal({ title, questions, subject = "POS" }) {
  const code = buildGoogleAppsScript(title, questions, { subject });
  const safeFilename = sanitizeFilename(title, "test") + "_google_forms.gs";

  const { modalEl: modal, close } = createModal({
    maxWidth: "820px",
    contentHtml: `
      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--c-border);padding-bottom:14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;border-radius:10px;background:#0f9d58;color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:900;">📋</div>
          <div>
            <h3 style="font-size:18px;font-weight:900;color:var(--c-text);margin:0;">Export do Google Forms (Samoopravovací test)</h3>
            <p style="font-size:12px;color:var(--c-text-muted);margin:2px 0 0 0;">Google Apps Script vytvoří kvíz se správnými odpověďmi, body, vysvětlením a stupnicí</p>
          </div>
        </div>
        <button id="gforms-modal-close" class="btn btn-ghost btn-sm" style="font-size:16px;">✕</button>
      </div>

      <!-- Návod (3 kroky) -->
      <div style="background:var(--c-surface-2);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:14px 16px;margin-bottom:16px;">
        <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#0f9d58;letter-spacing:.06em;margin-bottom:8px;">
          🚀 Jak vytvořit test na Google Disku za 15 sekund:
        </div>
        <ol style="font-size:13px;color:var(--c-text);line-height:1.6;margin:0;padding-left:20px;">
          <li>Klikněte na <strong>"📋 Zkopírovat skript"</strong> níže nebo otevřete <a href="https://script.google.com/home/start" target="_blank" style="color:#2563eb;font-weight:700;text-decoration:underline;">script.google.com</a> (Nový projekt).</li>
          <li>Vložte kód do editoru a stiskněte <strong>Uložit (Ctrl+S / Cmd+S)</strong>.</li>
          <li>Klikněte na <strong>Spustit (Run)</strong> ▶️ — test v Google Forms se automaticky vytvoří na vašem Disku!</li>
        </ol>
      </div>

      <!-- Akční tlačítka -->
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <button id="btn-copy-gscript" class="btn btn-primary btn-sm" style="background:#0f9d58;border:none;font-weight:700;padding:8px 16px;">
          📋 Zkopírovat skript do schránky
        </button>
        <button id="btn-dl-gscript" class="btn btn-secondary btn-sm" style="font-weight:700;">
          ⬇️ Stáhnout .gs soubor
        </button>
        <a href="https://script.google.com/home/start" target="_blank" class="btn btn-outline btn-sm" style="margin-left:auto;text-decoration:none;display:inline-flex;align-items:center;gap:6px;">
          ↗️ Otevřít Google Apps Script
        </a>
      </div>

      <!-- Náhled kódu -->
      <div style="position:relative;">
        <pre class="mono" style="background:#0f172a;color:#e2e8f0;padding:14px;border-radius:var(--r-lg);font-size:11.5px;line-height:1.5;overflow-x:auto;max-height:280px;margin:0;"><code>${escapeHtml(code)}</code></pre>
      </div>

      <div class="mt-6 flex justify-end gap-2">
        <button id="gforms-modal-close-2" class="btn btn-secondary">Zavřít</button>
      </div>
    `
  });

  modal.querySelector("#gforms-modal-close").addEventListener("click", close);
  modal.querySelector("#gforms-modal-close-2").addEventListener("click", close);

  modal.querySelector("#btn-copy-gscript").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = "✓ Zkopírováno!";
      btn.style.background = "#059669";
      setTimeout(() => {
        btn.textContent = "📋 Zkopírovat skript do schránky";
        btn.style.background = "#0f9d58";
      }, 2500);
    } catch (err) {
      alert("Nepodařilo se automaticky zkopírovat do schránky. Zkopírujte kód ručně z náhledu.");
    }
  });

  modal.querySelector("#btn-dl-gscript").addEventListener("click", () => {
    downloadGoogleAppsScript(safeFilename, code);
  });
}
