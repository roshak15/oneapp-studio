// ============================================================
// ClassroomExport.js – Integrace s Google Classroom & Výpisky
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { formatRAGJsonToText } from "./DocumentReader.js";
import { createModal, downloadFile } from "./domUtils.js";
import { sanitizeFilename, escapeHtml } from "./stringUtils.js";

/**
 * Otevře oficiální dialog Google Classroom pro publikaci materiálu / úkolu do kurzu
 * @param {Object} params
 * @param {string} params.title - Název testu / materiálu
 * @param {string} [params.url] - Přímý odkaz na test nebo aplikaci
 * @param {string} [params.description] - Popis zadání / studijní výpisky
 */
export function shareToGoogleClassroom({ title, url, description = "" }) {
  const targetUrl = url || window.location.origin;
  const classroomShareUrl = `https://classroom.google.com/share?url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(title || "Studijní materiál")}&body=${encodeURIComponent(description || "")}`;
  
  window.open(classroomShareUrl, "_blank", "width=850,height=750,scrollbars=yes,resizable=yes");
}

/**
 * Vygeneruje čitelný formátovaný text výpisků z otázek, RAG dat nebo praktického cvičení
 */
export function buildStudyNotesText({ title, subject, questions = [], ragData = null, rawNotes = "", isLab = false }) {
  if (rawNotes && rawNotes.trim()) {
    return rawNotes.trim();
  }

  if (ragData && typeof ragData === "object") {
    return formatRAGJsonToText(ragData);
  }

  let out = [];
  out.push(`📚 STUDIJNÍ VÝPISKY: ${title}`);
  out.push(`Předmět: ${subject || "Odborný předmět"} · VOŠ a SPŠE Františka Křižíka`);
  out.push(`========================================================\n`);

  if (isLab) {
    out.push(`Praktické cvičení a laboratorní úlohy pro samostudium a procvičení.`);
  } else if (questions.length > 0) {
    out.push(`PŘEHLED TÉMAT A KLÍČOVÝCH POZNATKŮ:\n`);
    questions.forEach((q, idx) => {
      const num = idx + 1;
      out.push(`${num}. ${q.cat ? `[${q.cat}] ` : ""}${q.q}`);
      if (q.exp) {
        out.push(`   💡 Klíčový poznatek: ${q.exp}`);
      }
      out.push("");
    });
  }

  return out.join("\n").trim();
}

/**
 * Otevře interaktivní modální okno pro publikaci do Google Classroom
 * s kompletními studijními výpisky, volbou formátu a přímým odkazem
 */
export function openClassroomModal({
  title = "Studijní materiál",
  subject = "POS",
  testId = "",
  questions = [],
  ragData = null,
  rawNotes = "",
  isLab = false
}) {
  const origin = window.location.origin;
  const testUrl = testId ? `${origin}/#test=${testId}` : origin;
  const questionsCount = questions.length;
  const points = questionsCount || 10;

  // Vygenerujeme kompletní studijní výpisky
  const studyNotes = buildStudyNotesText({ title, subject, questions, ragData, rawNotes, isLab });

  const buildFullMessage = (includeNotes = true) => {
    let msg = [];
    msg.push(`VOŠ a SPŠE Františka Křižíka • ${isLab ? "Praktické cvičení" : "Studijní materiál a test"}`);
    msg.push(`Předmět: ${subject}`);
    if (!isLab && questionsCount > 0) {
      msg.push(`Počet otázek v testu: ${questionsCount} (${points} bodů)`);
    }
    msg.push(`\n--------------------------------------------------------`);
    
    if (includeNotes && studyNotes) {
      msg.push(`\n📖 VÝPISKY K PROSTUDOVÁNÍ:\n\n${studyNotes}\n`);
      msg.push(`--------------------------------------------------------`);
    }
    
    msg.push(`\n🔗 ODKAZ NA TEST / ZADÁNÍ: ${testUrl}`);
    msg.push(`(Přihlaste se školním Google účtem @skolakrizik.cz)`);

    return msg.join("\n");
  };

  const { modalEl: modal, close } = createModal({
    maxWidth: "780px",
    contentHtml: `
      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--c-border);padding-bottom:14px;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:40px;height:40px;border-radius:12px;background:#00832d;color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;box-shadow:0 3px 10px rgba(0,131,45,.25);">🎓</div>
          <div>
            <h3 style="font-size:18px;font-weight:900;color:var(--c-text);margin:0;">Publikovat Výpisky & Test do Google Classroom</h3>
            <p style="font-size:12px;color:var(--c-text-muted);margin:2px 0 0 0;">${escapeHtml(title)} · VOŠ a SPŠE Františka Křižíka</p>
          </div>
        </div>
        <button id="classroom-modal-close" class="btn btn-ghost btn-sm" style="font-size:16px;">✕</button>
      </div>

      <!-- Přepínač obsahu -->
      <div style="background:var(--c-surface-2);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:12px 16px;margin-bottom:16px;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--c-text-muted);letter-spacing:.06em;margin-bottom:8px;">
          ⚙️ Co publikovat v Google Classroom:
        </div>
        <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;font-weight:700;color:#00832d;">
            <input type="checkbox" id="toggle-include-notes" checked>
            <span>📑 Zahrnout studijní výpisky / text přímo do zprávy</span>
          </label>
        </div>
      </div>

      <!-- Formulář pro úpravu před publikací -->
      <div style="display:flex;flex-direction:column;gap:14px;margin-bottom:20px;">
        <div>
          <label class="label" style="font-weight:800;font-size:12px;">Název materiálu v Google Classroom</label>
          <input type="text" id="cr-title" class="input" value="${escapeHtml(title)}" style="font-size:13px;">
        </div>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <label class="label" style="font-weight:800;font-size:12px;margin:0;">Text materiálu / Výpisky pro studenty</label>
            <div style="display:flex;gap:6px;">
              <button type="button" id="btn-copy-notes" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 8px;color:#00832d;font-weight:700;">
                📋 Kopírovat výpisky
              </button>
              <button type="button" id="btn-dl-notes" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 8px;color:#2563eb;font-weight:700;">
                ⬇️ Stáhnout .md
              </button>
            </div>
          </div>
          <textarea id="cr-desc" class="input mono" rows="8" style="font-size:12px;resize:vertical;line-height:1.5;">${buildFullMessage(true)}</textarea>
        </div>

        <div>
          <label class="label" style="font-weight:800;font-size:12px;">Připojený odkaz na test</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="cr-url" class="input mono" value="${testUrl}" readonly style="font-size:12px;background:var(--c-surface-2);">
            <button type="button" id="btn-copy-cr-link" class="btn btn-secondary btn-sm" style="white-space:nowrap;">
              📋 Kopírovat odkaz
            </button>
          </div>
        </div>
      </div>

      <!-- Návod -->
      <div style="background:var(--c-surface-2);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:12px 16px;margin-bottom:20px;font-size:12.5px;line-height:1.6;color:var(--c-text);">
        <div style="font-weight:800;color:#00832d;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
          <span>💡 Jak publikace proběhne:</span>
        </div>
        <ol style="margin:0;padding-left:20px;">
          <li>Klikněte na <strong>"🚀 Vybrat kurz a publikovat v Google Classroom"</strong>.</li>
          <li>V novém okně vyberte svůj kurz (např. <em>POS - 4.A</em>).</li>
          <li>Zvolte akci: <strong>"Vytvořit materiál"</strong> (výpisky + odkaz) nebo <strong>"Vytvořit úkol"</strong>.</li>
          <li>Klikněte na <strong>Publikovat</strong>.</li>
        </ol>
      </div>

      <!-- Akční tlačítka -->
      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--c-border);padding-top:16px;flex-wrap:wrap;gap:10px;">
        <button id="classroom-modal-close-2" class="btn btn-secondary">Zavřít</button>
        <button id="btn-open-classroom" class="btn btn-primary" style="background:#00832d;border:none;font-weight:800;padding:10px 22px;display:inline-flex;align-items:center;gap:8px;box-shadow:0 3px 12px rgba(0,131,45,.3);">
          <span>🚀 Vybrat kurz a publikovat v Google Classroom</span>
        </button>
      </div>
    `
  });

  modal.querySelector("#classroom-modal-close").addEventListener("click", close);
  modal.querySelector("#classroom-modal-close-2").addEventListener("click", close);

  const descTextarea = modal.querySelector("#cr-desc");
  const toggleNotes = modal.querySelector("#toggle-include-notes");

  toggleNotes.addEventListener("change", (e) => {
    descTextarea.value = buildFullMessage(e.target.checked);
  });

  modal.querySelector("#btn-copy-notes").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(studyNotes);
      alert("✓ Výpisky byly zkopírovány do schránky!");
    } catch (e) {
      alert("Nepodařilo se automaticky zkopírovat.");
    }
  });

  modal.querySelector("#btn-dl-notes").addEventListener("click", () => {
    const filename = sanitizeFilename(title, "vypisky") + "_vypisky.md";
    downloadFile(filename, studyNotes, "text/markdown;charset=utf-8");
  });

  modal.querySelector("#btn-copy-cr-link").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(testUrl);
      btn.textContent = "✓ Zkopírováno!";
      setTimeout(() => { btn.textContent = "📋 Kopírovat odkaz"; }, 2000);
    } catch (err) {
      alert("Odkaz: " + testUrl);
    }
  });

  modal.querySelector("#btn-open-classroom").addEventListener("click", () => {
    const pubTitle = modal.querySelector("#cr-title").value.trim();
    const pubDesc = modal.querySelector("#cr-desc").value.trim();
    const pubUrl = modal.querySelector("#cr-url").value.trim();

    shareToGoogleClassroom({
      title: pubTitle,
      url: pubUrl,
      description: pubDesc
    });
  });
}
