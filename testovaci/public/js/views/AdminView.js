// ============================================================
// AdminView.js – Admin dashboard (testy, otázky, výsledky, reset)
// ============================================================

import {
  adminGetAllTests, adminCreateTest, adminUpdateTest, adminDeleteTest,
  adminAddQuestion, adminUpdateQuestion, adminDeleteQuestion,
  adminGetAllAttempts, adminGetAttemptsByTest,
  adminResetAttempts, adminResetAllAttempts, exportAttemptsCSV
} from "../controllers/AdminController.js";
import { shortUid, formatDuration } from "../models/AttemptModel.js";
import { getCurrentUser } from "../controllers/AuthController.js";
import { generateQuestionsWithAI, generateQuestionsFromDocument, generateQuestionsFromRAGJson, getActiveApiKey } from "../config/GeminiService.js";
import { extractTextFromDocument } from "../utils/DocumentReader.js";
import { escapeHtml } from "../utils/stringUtils.js";

export class AdminView {
  constructor(container) {
    this._container = container;
    this._activeTab = "tests";
    this._tests = [];
    this._attempts = [];
    this._editingTest = null;   // testId nebo null
  }

  async render() {
    this._container.innerHTML = `
      <div class="slide-up">
        <!-- Admin header -->
        <div class="flex items-center justify-between mb-6" style="flex-wrap:wrap;gap:12px;">
          <div>
            <span class="badge badge-danger mb-2">Admin</span>
            <h1 style="font-size:22px;font-weight:900;color:var(--c-text);">Administrace testů</h1>
            <p style="font-size:12px;color:var(--c-text-muted);">Přihlášen: ${getCurrentUser()?.email || "–"}</p>
          </div>
          <button id="btn-admin-logout" class="btn btn-outline btn-sm">Odhlásit</button>
        </div>

        <!-- Tab nav -->
        <div class="admin-nav">
          <button class="admin-nav-btn active" data-tab="tests">📋 Testy</button>
          <button class="admin-nav-btn" data-tab="results">📊 Výsledky</button>
          <button class="admin-nav-btn" data-tab="reset">🔄 Reset pokusů</button>
          <button class="admin-nav-btn" data-tab="ai" style="background:linear-gradient(135deg,rgba(79,70,229,.15),rgba(124,58,237,.15));border-color:rgba(79,70,229,.4);color:#a5b4fc;">✨ AI Generátor</button>
          <button class="admin-nav-btn" data-tab="chat">💬 Chatbot Asistent</button>
          <button class="admin-nav-btn" data-tab="labs" style="background:linear-gradient(135deg,rgba(16,185,129,.15),rgba(6,182,212,.15));border-color:rgba(16,185,129,.4);color:#6ee7b7;">🛠️ Praktická cvičení</button>
        </div>

        <!-- Tab content -->
        <div id="admin-tab-content">
          <div class="loading-screen" style="min-height:200px;">
            <div class="spinner"></div>
            <span>Načítání...</span>
          </div>
        </div>
      </div>
    `;

    // Tab navigation
    this._container.querySelectorAll(".admin-nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        this._container.querySelectorAll(".admin-nav-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this._activeTab = btn.dataset.tab;
        this._renderTab();
      });
    });

    // Logout
    this._container.querySelector("#btn-admin-logout")?.addEventListener("click", async () => {
      const { logOut } = await import("../controllers/AuthController.js");
      await logOut();
    });

    await this._renderTab();
  }

  async _renderTab() {
    const content = this._container.querySelector("#admin-tab-content");
    content.innerHTML = `<div class="loading-screen" style="min-height:200px;"><div class="spinner"></div><span>Načítání...</span></div>`;

    try {
      if (this._activeTab === "tests") await this._renderTestsTab(content);
      else if (this._activeTab === "results") await this._renderResultsTab(content);
      else if (this._activeTab === "reset") this._renderResetTab(content);
      else if (this._activeTab === "ai") this._renderAITab(content);
      else if (this._activeTab === "chat") await this._renderChatTab(content);
      else if (this._activeTab === "labs") this._renderLabsTab(content);
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  // ── Tab: Testy ─────────────────────────────────────────────

  async _renderTestsTab(content) {
    this._tests = await adminGetAllTests();

    content.innerHTML = `
      <div class="flex items-center justify-between mb-4" style="flex-wrap:wrap;gap:12px;">
        <h2 style="font-size:16px;font-weight:800;">Všechny testy (${this._tests.length})</h2>
        <button id="btn-new-test" class="btn btn-primary btn-sm">+ Nový test</button>
      </div>

      <div id="tests-table-container" class="overflow-x-auto" style="border:1px solid var(--c-border);border-radius:var(--r-xl);overflow:hidden;">
        ${this._tests.length === 0 ? `
          <div style="padding:40px;text-align:center;color:var(--c-text-muted);">
            <p style="font-size:14px;font-weight:600;">Žádné testy</p>
            <p style="font-size:12px;margin-top:4px;">Klikni na "Nový test" pro vytvoření prvního testu.</p>
          </div>
        ` : `
          <table class="admin-table">
            <thead>
              <tr>
                <th>Název testu</th>
                <th>Předmět</th>
                <th>Otázek</th>
                <th>Pokusy</th>
                <th>Status</th>
                <th>Akce</th>
              </tr>
            </thead>
            <tbody>
              ${this._tests.map(test => `
                <tr>
                  <td style="font-weight:700;max-width:200px;">
                    <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(test.title)}</div>
                    <div style="font-size:11px;color:var(--c-text-muted);margin-top:2px;" class="mono">${test.id}</div>
                  </td>
                  <td style="color:var(--c-text-muted);font-size:12px;">${escapeHtml(test.subject || "–")}</td>
                  <td style="text-align:center;font-weight:700;">${test.questions?.length || 0}</td>
                  <td style="text-align:center;">${test.maxAttempts ?? 3}</td>
                  <td>
                    <button type="button" class="badge ${test.isActive ? 'badge-success' : 'badge-slate'} btn-toggle-active"
                            data-id="${test.id}" data-active="${test.isActive ? "1" : "0"}"
                            title="${test.isActive ? "Kliknutím test skryjete" : "Kliknutím test zpřístupníte studentům"}"
                            style="cursor:pointer;border:none;">
                      ${test.isActive ? "Aktivní · skrýt" : "Skryto · zobrazit"}
                    </button>
                  </td>
                  <td>
                     <div class="flex gap-2" style="flex-wrap:wrap;">
                       <button class="btn btn-outline btn-sm btn-qr-test" data-id="${test.id}" data-title="${encodeURIComponent(test.title)}" data-subject="${encodeURIComponent(test.subject||'')}" title="Zobrazit QR kód" style="background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;border:none;border-radius:var(--r-sm);padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;">
                          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z"/><path stroke-linecap="round" stroke-linejoin="round" d="M6.75 6.75h.75v.75h-.75v-.75zM6.75 16.5h.75v.75h-.75V16.5zM16.5 6.75h.75v.75h-.75v-.75zM13.5 13.5h.75v.75h-.75v-.75zM13.5 19.5h.75v.75h-.75v-.75zM19.5 13.5h.75v.75h-.75v-.75zM19.5 19.5h.75v.75h-.75v-.75zM16.5 16.5h.75v.75h-.75v-.75z"/></svg>
                          QR kód
                        </button>
                        <button class="btn btn-outline btn-sm btn-stats-test" data-id="${test.id}" title="Statistika chybovosti otázek" style="background:rgba(56,189,248,.1);color:#0284c7;border:1px solid rgba(56,189,248,.3);border-radius:var(--r-sm);padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">
                            📊 Statistika
                          </button>
                        <button class="btn btn-outline btn-sm btn-preview-test" data-id="${test.id}" title="Náhled testu">
                         <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right:4px;">
                           <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                           <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                         </svg>Náhled
                       </button>
                        <button class="btn btn-outline btn-sm btn-print-test" data-id="${test.id}" title="Tisk testu / PDF" style="border-radius:var(--r-sm);padding:6px 10px;font-size:12px;font-weight:700;">
                          🖨️ Tisk / PDF
                        </button>
                        <button class="btn btn-outline btn-sm btn-classroom-test" data-id="${test.id}" title="Publikovat do Google Classroom" style="background:rgba(0,131,45,.08);color:#00832d;border:1px solid rgba(0,131,45,.3);border-radius:var(--r-sm);padding:6px 10px;font-size:12px;font-weight:700;">
                          🎓 Classroom
                        </button>
                       <button class="btn btn-outline btn-sm btn-edit-test" data-id="${test.id}">Upravit</button>
                       <button class="btn btn-sm btn-delete-test" data-id="${test.id}" data-title="${escapeHtml(test.title)}"
                               style="color:var(--c-danger);border:1.5px solid var(--c-danger-border);border-radius:var(--r-sm);padding:6px 12px;font-size:12px;font-weight:700;">
                         Smazat
                       </button>
                     </div>
                   </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        `}
      </div>
    `;

    content.querySelector("#btn-new-test")?.addEventListener("click", () => this._openTestEditor(null));

    content.querySelectorAll(".btn-qr-test").forEach(btn => {
      btn.addEventListener("click", () => {
        const url = `qr.html?id=${btn.dataset.id}&name=${btn.dataset.title}&subject=${btn.dataset.subject}`;
        window.open(url, "_blank");
      });
    });

    content.querySelectorAll(".btn-stats-test").forEach(btn => {
      btn.addEventListener("click", async () => {
        const test = this._tests.find(t => t.id === btn.dataset.id);
        if (test) this._openTestStatsModal(test);
      });
    });

    content.querySelectorAll(".btn-preview-test").forEach(btn => {
      btn.addEventListener("click", async () => {
        const test = this._tests.find(t => t.id === btn.dataset.id);
        if (test) this._openPreviewModal(test);
      });
    });

    content.querySelectorAll(".btn-print-test").forEach(btn => {
      btn.addEventListener("click", async () => {
        const test = this._tests.find(t => t.id === btn.dataset.id);
        if (test) {
          const { openTestPrintModal } = await import("../utils/TestPrintExport.js");
          openTestPrintModal({ title: test.title, subject: test.subject || "POS", questions: test.questions || [] });
        }
      });
    });

    content.querySelectorAll(".btn-classroom-test").forEach(btn => {
      btn.addEventListener("click", async () => {
        const test = this._tests.find(t => t.id === btn.dataset.id);
        if (test) {
          const { openClassroomModal } = await import("../utils/ClassroomExport.js");
          openClassroomModal({ title: test.title, subject: test.subject || "POS", testId: test.id, questions: test.questions || [] });
        }
      });
    });

    // Rychlé přepnutí viditelnosti testu (Aktivní / Skryto)
    content.querySelectorAll(".btn-toggle-active").forEach(btn => {
      btn.addEventListener("click", async () => {
        const makeActive = btn.dataset.active !== "1";
        btn.disabled = true;
        try {
          await adminUpdateTest(btn.dataset.id, { isActive: makeActive });
          await this._renderTab();
        } catch (err) {
          btn.disabled = false;
          alert("Změna stavu se nepodařila: " + (err.code || "") + " " + err.message);
        }
      });
    });

    content.querySelectorAll(".btn-edit-test").forEach(btn => {
      btn.addEventListener("click", () => this._openTestEditor(btn.dataset.id));
    });

    content.querySelectorAll(".btn-delete-test").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!confirm(`Opravdu smazat test "${btn.dataset.title}"? Tato akce je nevratná.`)) return;
        try {
          await adminDeleteTest(btn.dataset.id);
          await this._renderTab();
        } catch (err) {
          alert("Chyba: " + err.message);
        }
      });
    });
  }

  // ── Test editor modal ─────────────────────────────────────

  async _openTestEditor(testId) {
    let test = null;
    if (testId) {
      const { adminGetTest } = await import("../controllers/AdminController.js");
      test = await adminGetTest(testId);
    }

    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal-box" style="max-width:680px;">
        <div class="flex items-center justify-between mb-6">
          <h3 style="font-size:18px;font-weight:800;">${test ? "Upravit test" : "Nový test"}</h3>
          <button id="modal-close" class="btn btn-ghost btn-sm">✕</button>
        </div>

        <!-- Test metadata -->
        <div class="space-y-4 mb-6">
          <div class="form-group">
            <label class="form-label">Název testu *</label>
            <input class="form-input" id="test-title" placeholder="např. Virtualizace a zálohování" value="${test?.title || ""}">
          </div>
          <div class="flex gap-3">
            <div class="form-group" style="flex:1;">
              <label class="form-label">Předmět</label>
              <input class="form-input" id="test-subject" placeholder="např. Informatika" value="${test?.subject || ""}">
            </div>
            <div class="form-group" style="width:120px;">
              <label class="form-label">Max. pokusů</label>
              <input class="form-input" type="number" id="test-max-attempts" min="1" max="10" value="${test?.maxAttempts ?? 3}">
            </div>
            <div class="form-group" style="width:120px;">
              <label class="form-label">Čas. limit (min)</label>
              <input class="form-input" type="number" id="test-time-limit" min="0" placeholder="0=bez" value="${test?.timeLimit ?? 0}">
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Popis (volitelný)</label>
            <textarea class="form-input" id="test-desc" placeholder="Krátký popis testu...">${test?.description || ""}</textarea>
          </div>
          <div class="flex gap-4" style="flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="test-active" ${test?.isActive !== false ? "checked" : ""}>
              <span>Test je aktivní (viditelný pro studenty)</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="test-shuffle-q" ${test?.shuffleQuestions !== false ? "checked" : ""}>
              <span>Zamíchat pořadí otázek</span>
            </label>
          </div>
          
          <!-- Hodnotící stupnice -->
          <div style="background:var(--c-surface-2);border-radius:var(--r-lg);padding:16px;border:1px solid var(--c-border);">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--c-text-muted);margin-bottom:12px;">Hodnotící stupnice (minimální % pro danou známku)</div>
            <div class="flex gap-3" style="flex-wrap:wrap;">
              ${[1,2,3,4].map(g => `
                <div class="form-group" style="width:80px;">
                  <label class="form-label">Zn. ${g}</label>
                  <input class="form-input" type="number" id="grade-${g}" min="0" max="100" value="${test?.gradingScale?.[g] ?? [91,75,58,41][g-1]}">
                </div>
              `).join("")}
            </div>
          </div>
        </div>

        <!-- Otázky -->
        ${testId ? `
          <hr class="divider">
          <div class="flex items-center justify-between mb-4">
            <h4 style="font-size:15px;font-weight:800;">Otázky (${test?.questions?.length || 0})</h4>
            <button id="btn-add-question" class="btn btn-outline btn-sm">+ Přidat otázku</button>
          </div>
          <div id="questions-list">
            ${(test?.questions || []).map((q, i) => this._renderQuestionCard(q, i, testId)).join("") || 
              `<p style="font-size:13px;color:var(--c-text-muted);text-align:center;padding:20px;">Žádné otázky. Přidej první!</p>`
            }
          </div>
        ` : `<div class="alert alert-info" style="font-size:12px;">Po vytvoření testu budeš moci přidávat otázky.</div>`}

        <!-- Akce -->
        <div class="flex gap-3 mt-6">
          <button id="modal-close-2" class="btn btn-secondary flex-1">Zrušit</button>
          <button id="btn-save-test" class="btn btn-primary flex-1">
            ${test ? "Uložit změny" : "Vytvořit test"}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add("open"));

    const close = () => {
      modal.classList.remove("open");
      setTimeout(() => modal.remove(), 300);
    };

    modal.querySelector("#modal-close").addEventListener("click", close);
    modal.querySelector("#modal-close-2").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

    // Save test
    modal.querySelector("#btn-save-test").addEventListener("click", async () => {
      const title = modal.querySelector("#test-title").value.trim();
      if (!title) { alert("Zadej název testu"); return; }

      const data = {
        title,
        subject: modal.querySelector("#test-subject").value.trim(),
        description: modal.querySelector("#test-desc").value.trim(),
        maxAttempts: parseInt(modal.querySelector("#test-max-attempts").value) || 3,
        timeLimit: parseInt(modal.querySelector("#test-time-limit").value) || 0,
        isActive: modal.querySelector("#test-active").checked,
        shuffleQuestions: modal.querySelector("#test-shuffle-q").checked,
        gradingScale: {
          1: parseInt(modal.querySelector("#grade-1").value) || 91,
          2: parseInt(modal.querySelector("#grade-2").value) || 75,
          3: parseInt(modal.querySelector("#grade-3").value) || 58,
          4: parseInt(modal.querySelector("#grade-4").value) || 41,
        }
      };

      try {
        if (test) {
          await adminUpdateTest(testId, data);
        } else {
          await adminCreateTest(data);
        }
        close();
        await this._renderTab();
      } catch (err) {
        alert("Chyba: " + err.message);
      }
    });

    // Add question
    if (testId) {
      modal.querySelector("#btn-add-question")?.addEventListener("click", () => {
        this._openQuestionEditor(testId, null, null, async () => {
          const { adminGetTest } = await import("../controllers/AdminController.js");
          const updated = await adminGetTest(testId);
          const list = modal.querySelector("#questions-list");
          list.innerHTML = (updated?.questions || []).map((q, i) => this._renderQuestionCard(q, i, testId)).join("");
          this._bindQuestionActions(modal, testId);
        });
      });

      this._bindQuestionActions(modal, testId);
    }
  }

  _renderQuestionCard(q, index, testId) {
    return `
      <div class="question-card" data-index="${index}">
        <div class="question-card-header">
          <div>
            <span class="badge badge-slate" style="margin-right:8px;">${index + 1}</span>
            <span style="font-size:13px;font-weight:700;">${escapeHtml(q.q?.substring(0, 80))}${q.q?.length > 80 ? "..." : ""}</span>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-sm btn-edit-q btn-outline" data-index="${index}" style="padding:5px 10px;font-size:11px;">Upravit</button>
            <button class="btn btn-sm btn-delete-q" data-index="${index}" style="padding:5px 10px;font-size:11px;color:var(--c-danger);border:1.5px solid var(--c-danger-border);border-radius:var(--r-sm);">Smazat</button>
          </div>
        </div>
      </div>
    `;
  }

  _bindQuestionActions(modal, testId) {
    modal.querySelectorAll(".btn-delete-q").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.index);
        if (!confirm("Smazat tuto otázku?")) return;
        try {
          await adminDeleteQuestion(testId, idx);
          const { adminGetTest } = await import("../controllers/AdminController.js");
          const updated = await adminGetTest(testId);
          const list = modal.querySelector("#questions-list");
          list.innerHTML = (updated?.questions || []).map((q, i) => this._renderQuestionCard(q, i, testId)).join("");
          this._bindQuestionActions(modal, testId);
        } catch (err) { alert("Chyba: " + err.message); }
      });
    });

    modal.querySelectorAll(".btn-edit-q").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.index);
        const { adminGetTest } = await import("../controllers/AdminController.js");
        const test = await adminGetTest(testId);
        const q = test?.questions?.[idx];
        if (!q) return;

        this._openQuestionEditor(testId, idx, q, async () => {
          const updated = await adminGetTest(testId);
          const list = modal.querySelector("#questions-list");
          list.innerHTML = (updated?.questions || []).map((qi, i) => this._renderQuestionCard(qi, i, testId)).join("");
          this._bindQuestionActions(modal, testId);
        });
      });
    });
  }

  // ── Question editor ───────────────────────────────────────

  _openQuestionEditor(testId, index, existing, onSaved) {
    const isNew = index === null;

    const qModal = document.createElement("div");
    qModal.className = "modal-overlay";
    qModal.style.zIndex = "300";
    qModal.innerHTML = `
      <div class="modal-box">
        <div class="flex items-center justify-between mb-5">
          <h4 style="font-size:16px;font-weight:800;">${isNew ? "Nová otázka" : "Upravit otázku"}</h4>
          <button id="qm-close" class="btn btn-ghost btn-sm">✕</button>
        </div>

        <div class="space-y-4">
          <div class="form-group">
            <label class="form-label">Kategorie / téma</label>
            <input class="form-input" id="q-cat" placeholder="např. Pravidlo 3-2-1" value="${existing?.cat || ""}">
          </div>
          <div class="form-group">
            <label class="form-label">Text otázky *</label>
            <textarea class="form-input" id="q-text" rows="3" placeholder="Zadejte text otázky...">${existing?.q || ""}</textarea>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:8px;">Možnosti odpovědí (označte správnou)</div>
            ${[0,1,2,3].map(i => `
              <div class="flex gap-2 mb-2" style="align-items:center;">
                <input type="radio" name="correct-ans" value="${i}" id="opt-radio-${i}" 
                       ${existing?.a === i ? "checked" : ""} 
                       style="width:16px;height:16px;flex-shrink:0;cursor:pointer;">
                <input class="form-input" id="opt-${i}" placeholder="Možnost ${String.fromCharCode(65+i)}" 
                       value="${existing?.opts?.[i] || ""}" style="flex:1;">
              </div>
            `).join("")}
          </div>
          <div class="form-group">
            <label class="form-label">Vysvětlení správné odpovědi (volitelné)</label>
            <textarea class="form-input" id="q-exp" rows="2" placeholder="Pedagogické vysvětlení...">${existing?.exp || ""}</textarea>
          </div>
        </div>

        <div class="flex gap-3 mt-6">
          <button id="qm-cancel" class="btn btn-secondary flex-1">Zrušit</button>
          <button id="qm-save" class="btn btn-primary flex-1">${isNew ? "Přidat otázku" : "Uložit"}</button>
        </div>
      </div>
    `;

    document.body.appendChild(qModal);
    requestAnimationFrame(() => qModal.classList.add("open"));

    const close = () => { qModal.classList.remove("open"); setTimeout(() => qModal.remove(), 300); };
    qModal.querySelector("#qm-close").addEventListener("click", close);
    qModal.querySelector("#qm-cancel").addEventListener("click", close);

    qModal.querySelector("#qm-save").addEventListener("click", async () => {
      const text = qModal.querySelector("#q-text").value.trim();
      const opts = [0,1,2,3].map(i => qModal.querySelector(`#opt-${i}`).value.trim());
      const correct = qModal.querySelector('input[name="correct-ans"]:checked');

      if (!text) { alert("Vyplňte text otázky"); return; }
      if (opts.some(o => !o)) { alert("Vyplňte všechny 4 možnosti odpovědí"); return; }
      if (!correct) { alert("Označte správnou odpověď"); return; }

      const question = {
        cat: qModal.querySelector("#q-cat").value.trim(),
        q: text,
        opts,
        a: parseInt(correct.value),
        exp: qModal.querySelector("#q-exp").value.trim()
      };

      try {
        if (isNew) {
          await adminAddQuestion(testId, question);
        } else {
          await adminUpdateQuestion(testId, index, question);
        }
        close();
        if (onSaved) await onSaved();
      } catch (err) {
        alert("Chyba: " + err.message);
      }
    });
  }

  // ── Tab: Výsledky ─────────────────────────────────────────

  async _renderResultsTab(content) {
    const [attempts, tests] = await Promise.all([
      adminGetAllAttempts(),
      adminGetAllTests()
    ]);

    const testMap = Object.fromEntries(tests.map(t => [t.id, t.title]));

    content.innerHTML = `
      <div class="flex items-center justify-between mb-4" style="flex-wrap:wrap;gap:12px;">
        <h2 style="font-size:16px;font-weight:800;">Všechny výsledky (${attempts.length})</h2>
        <button id="btn-export-csv" class="btn btn-outline btn-sm">⬇ Export CSV</button>
      </div>

      ${attempts.length === 0 ? `
        <div class="alert alert-info">Zatím žádné výsledky.</div>
      ` : `
        <div class="overflow-x-auto" style="border:1px solid var(--c-border);border-radius:var(--r-xl);overflow:hidden;">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Student UID</th>
                <th>Test</th>
                <th>Pokus</th>
                <th>Datum</th>
                <th>Skóre</th>
                <th>%</th>
                <th>Známka</th>
                <th>Čas</th>
                <th>Status</th>
                <th>Akce</th>
              </tr>
            </thead>
            <tbody>
              ${attempts.map(a => `
                <tr>
                  <td class="mono-cell" style="font-size:11px;">
                    <span title="${escapeHtml(a.uid)}" style="cursor:pointer;" class="copy-uid" data-uid="${escapeHtml(a.uid)}">
                      ${shortUid(a.uid)} 📋
                    </span>
                  </td>
                  <td style="max-width:150px;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    ${escapeHtml(testMap[a.testId] || a.testId)}
                  </td>
                  <td style="text-align:center;font-weight:700;">${a.attemptNumber ?? "–"}</td>
                  <td style="font-size:11px;white-space:nowrap;">
                    ${a.startedAt?.toDate?.()?.toLocaleDateString("cs-CZ") ?? "–"}
                  </td>
                  <td style="text-align:center;font-weight:700;">${a.score ?? "–"}/${a.maxScore ?? "–"}</td>
                  <td style="text-align:center;">${a.percent ?? "–"}%</td>
                  <td style="text-align:center;">
                    <span class="badge grade-${a.grade ?? 5}">${a.grade ?? "–"}</span>
                  </td>
                  <td class="mono-cell" style="font-size:11px;">${formatDuration(a.duration)}</td>
                  <td>
                    ${a.status === "in_progress" 
                      ? `<span class="badge badge-warning">⏳ Nedokončeno</span>`
                      : a.cheated
                        ? `<span class="badge badge-danger" title="${escapeHtml(a.cheatReason || "")}">⚠ Podvod</span>`
                        : `<span class="badge badge-success">✓ OK</span>`
                    }
                  </td>
                  <td>
                    <div style="display:flex;gap:4px;">
                      <button class="btn btn-outline btn-sm btn-view-attempt" data-attempt-id="${a.id}" style="padding:4px 8px;font-size:11px;background:rgba(79,70,229,.1);color:var(--c-primary);border-color:rgba(79,70,229,.3);">
                        🔍 Detail
                      </button>
                      <button class="btn btn-outline btn-sm btn-quick-reset" data-uid="${a.uid}" data-test-id="${a.testId}" style="padding:4px 8px;font-size:11px;">
                        🔄 Reset
                      </button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}
    `;

    // Copy UID handler
    content.querySelectorAll(".copy-uid").forEach(el => {
      el.addEventListener("click", () => {
        navigator.clipboard.writeText(el.dataset.uid);
        alert(`UID "${el.dataset.uid}" zkopírováno do schránky!`);
      });
    });

    // View attempt detail handler
    content.querySelectorAll(".btn-view-attempt").forEach(btn => {
      btn.addEventListener("click", () => {
        const attempt = attempts.find(a => a.id === btn.dataset.attemptId);
        if (attempt) this._openAttemptDetailModal(attempt);
      });
    });

    // Quick reset handler
    content.querySelectorAll(".btn-quick-reset").forEach(btn => {
      btn.addEventListener("click", async () => {
        const { uid, testId } = btn.dataset;
        if (!confirm(`Opravdu resetovat pokusy pro toto UID u daného testu?`)) return;
        try {
          await adminResetAttempts(uid, testId);
          alert("✓ Pokusy byly úspěšně resetovány!");
          await this._renderTab();
        } catch (err) {
          alert("Chyba při resetu: " + err.message);
        }
      });
    });

    content.querySelector("#btn-export-csv")?.addEventListener("click", () => {
      try {
        exportAttemptsCSV(attempts, "vsechny_testy");
      } catch (err) {
        alert("Chyba exportu: " + err.message);
      }
    });
  }

  // ── Tab: Reset pokusů ─────────────────────────────────────

  _renderResetTab(content) {
    content.innerHTML = `
      <div style="max-width:480px;">
        <div class="card">
          <h2 style="font-size:16px;font-weight:800;margin-bottom:6px;">Reset pokusů studenta</h2>
          <p style="font-size:13px;color:var(--c-text-muted);margin-bottom:20px;">
            Zadej UID studenta a vyber test pro reset počítadla pokusů.
            UID najdeš ve výsledkové tabulce nebo ho student uvidí po přihlášení.
          </p>

          <div class="space-y-4">
            <div class="form-group">
              <label class="form-label">UID Studenta</label>
              <input class="form-input mono" id="reset-uid" placeholder="např. abc12...xyz9 (celé UID)">
            </div>
            <div class="form-group">
              <label class="form-label">Test</label>
              <select class="form-input" id="reset-test-id">
                <option value="">Načítání testů...</option>
              </select>
            </div>
            <button id="btn-do-reset" class="btn btn-outline btn-full mb-3">
              🔄 Resetovat pokusy pro zvoleného studenta
            </button>
            <button id="btn-do-reset-all" class="btn btn-danger btn-full">
              🚨 RESETOVAT POKUSY VŠEM STUDENTŮM U VŠECH TESTŮ
            </button>
            <div id="reset-result" class="hidden"></div>
          </div>
        </div>

        <div class="alert alert-warning mt-4" style="font-size:12px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
          </svg>
          <div>Reset pokusů je nevratný. Student bude moci test znovu absolvovat od začátku (max. pokusy se obnoví).</div>
        </div>
      </div>
    `;

    // Naplnit selectbox testy
    adminGetAllTests().then(tests => {
      const select = content.querySelector("#reset-test-id");
      select.innerHTML = tests.map(t => `<option value="${t.id}">${escapeHtml(t.title)}</option>`).join("");
    });

    content.querySelector("#btn-do-reset")?.addEventListener("click", async () => {
      const uid = content.querySelector("#reset-uid").value.trim();
      const testId = content.querySelector("#reset-test-id").value;
      const result = content.querySelector("#reset-result");

      if (!uid || !testId) {
        result.className = "alert alert-danger mt-4";
        result.textContent = "Vyplňte UID studenta a vyberte test.";
        return;
      }

      try {
        await adminResetAttempts(uid, testId);
        result.className = "alert alert-success mt-4";
        result.textContent = `✓ Pokusy pro UID "${uid}" byly v databázi nulovány. Student má opět plný počet pokusů!`;
      } catch (err) {
        result.className = "alert alert-danger mt-4";
        result.textContent = "Chyba při resetu: " + err.message;
      }
    });

    content.querySelector("#btn-do-reset-all")?.addEventListener("click", async () => {
      const result = content.querySelector("#reset-result");
      if (!confirm("OPRAVDU RESETOVAT POKUSY VŠEM STUDENTŮM U VŠECH TESTŮ?\nStisknutím se vynulují všechny vyčerpané pokusy.")) return;

      try {
        await adminResetAllAttempts();
        result.className = "alert alert-success mt-4";
        result.textContent = "✓ Všechny pokusy VŠECH studentů u všech testů byly úspěšně resetovány!";
      } catch (err) {
        result.className = "alert alert-danger mt-4";
        result.textContent = "Chyba při hromadném resetu: " + err.message;
      }
    });
  }

  // ── Náhled testu (read-only modal se všemi otázkami) ─────

  // ── Tab: AI Generátor (Téma, Dokument & RAG / JSON) ───────

  async _renderAITab(content) {
    const tests = this._tests.length ? this._tests : (this._tests = await adminGetAllTests());

    content.innerHTML = `
      <div class="card" style="border:1px solid rgba(79,70,229,.35);background:linear-gradient(135deg,rgba(79,70,229,.06),rgba(124,58,237,.06));">
        <!-- Header -->
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:24px;">
          <div style="width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#4f46e5,#7c3aed);display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">✨</div>
          <div>
            <h2 style="font-size:18px;font-weight:900;color:var(--c-text);margin-bottom:2px;">AI & RAG Generátor testových otázek</h2>
            <p style="font-size:12px;color:var(--c-text-muted);">Vytvořte test z tématu, nahrajte studijní dokument (PDF/Word) nebo importujte strukturovaný RAG JSON (slidy, prezentace)</p>
          </div>
        </div>

        <!-- 3 režimy generování (Pills / Switcher) -->
        <div style="display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap;background:var(--c-surface);padding:6px;border-radius:var(--r-xl);border:1px solid var(--c-border);">
          <button type="button" id="mode-btn-topic" class="btn btn-sm" style="flex:1;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;border:none;font-weight:700;padding:8px 12px;">
            ✍️ Dle tématu
          </button>
          <button type="button" id="mode-btn-doc" class="btn btn-sm btn-ghost" style="flex:1;font-weight:700;padding:8px 12px;">
            📄 Z dokumentu (PDF/Word/TXT)
          </button>
          <button type="button" id="mode-btn-rag" class="btn btn-sm btn-ghost" style="flex:1;font-weight:700;padding:8px 12px;">
            🧠 RAG / JSON (Prezentace & Slidy)
          </button>
          <button type="button" id="mode-btn-notebooklm" class="btn btn-sm btn-ghost" style="flex:1;font-weight:700;padding:8px 12px;">
            📘 NotebookLM Import
          </button>
        </div>

        <!-- Form -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;" class="ai-form-grid">
          
          <!-- 1. Téma a popis (pro režim tématu) -->
          <div id="box-topic" style="grid-column:1/-1;">
            <label class="label" style="display:block;margin-bottom:6px;">Téma / předmět *</label>
            <input id="ai-topic" class="input" placeholder="např. Souborové systémy a adresářová struktura v OS Windows a Linux…" style="font-size:14px;width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;">
          </div>
          <div id="box-desc" style="grid-column:1/-1;">
            <label class="label" style="display:block;margin-bottom:6px;">Kontext / zaměření (volitelné)</label>
            <textarea id="ai-desc" class="input" rows="2" placeholder="např. Zaměřit se na rozdíly mezi NTFS a EXT4, FHS standard v Linuxu a správu přístupových práv…" style="font-size:13px;resize:vertical;width:100%;min-height:80px;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;"></textarea>
          </div>

          <!-- 2. Režim: Nahrání dokumentu (PDF/Word/TXT) -->
          <div id="box-doc-upload" style="display:none; grid-column: 1 / -1; background: var(--c-surface-2); border: 2px dashed var(--c-border); border-radius: var(--r-xl); padding: 18px; text-align: center;">
            <label class="label" style="margin-bottom: 6px; font-weight: 800; font-size: 13px; display:block;">
              📄 Nahrát studijní materiál (PDF, DOCX, TXT, MD)
            </label>
            <p style="font-size: 12px; color: var(--c-text-muted); margin-bottom: 12px;">
              Nahrajte přednášku, skripta nebo textový dokument. AI vytvoří otázky přímo z vašeho textu.
            </p>
            <input type="file" id="ai-file-input" accept=".pdf,.docx,.txt,.md,.json" style="display:none;">
            <button type="button" id="btn-select-file" class="btn btn-secondary btn-sm" style="gap: 6px; margin: 0 auto;">
              📁 Vybrat soubor (.pdf, .docx, .txt)
            </button>
            <div id="ai-file-status" style="display:none; margin-top: 10px; font-size: 12px; color: #38bdf8; font-weight: 700;"></div>
          </div>

          <!-- 3. Režim: RAG / JSON Generátor -->
          <div id="box-rag-upload" style="display:none; grid-column: 1 / -1; background: linear-gradient(135deg,rgba(16,185,129,.05),rgba(6,182,212,.05)); border: 2px dashed rgba(16,185,129,.4); border-radius: var(--r-xl); padding: 18px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
              <label class="label" style="font-weight: 800; font-size: 13px; color:#10b981; margin:0;display:block;">
                🧠 RAG JSON Import (Prezentace se slidy a klíčovými body)
              </label>
              <div style="font-size:11px;color:var(--c-text-muted);">Podporuje JSON s <code>meta</code> a <code>slides</code></div>
            </div>
            <p style="font-size: 12px; color: var(--c-text-muted); margin-bottom: 12px;">
              Nahrajte <strong>.json</strong> soubor nebo vložte JSON kód prezentace. AI vygeneruje testové otázky, které přesně testují zadané slidy a klíčové body.
            </p>
            
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
              <input type="file" id="ai-rag-file-input" accept=".json" style="display:none;">
              <button type="button" id="btn-select-rag-file" class="btn btn-sm" style="background:#0f172a;color:#38bdf8;border:1px solid #334155;gap:6px;">
                📁 Nahrát .json soubor
              </button>
              <button type="button" id="btn-toggle-json-paste" class="btn btn-outline btn-sm">
                📋 Vložit / upravit JSON kód
              </button>
            </div>

            <!-- Textarea pro vložení JSON -->
            <div id="rag-paste-container" style="display:none;margin-top:10px;">
              <textarea id="ai-rag-json-text" class="input mono" rows="6" placeholder='Vložte sem JSON strukturu (např. { "meta": { "topic": "..." }, "slides": [...] })' style="font-size:12px;resize:vertical;width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;"></textarea>
              <div style="display:flex;justify-content:flex-end;margin-top:6px;">
                <button type="button" id="btn-apply-pasted-json" class="btn btn-primary btn-sm" style="background:#10b981;border:none;">
                  ✓ Načíst vložený JSON
                </button>
              </div>
            </div>

            <!-- Status RAG dat -->
            <div id="ai-rag-status" style="display:none; margin-top: 10px; padding:10px 14px; background:var(--c-surface); border:1px solid #10b981; border-radius:var(--r-lg); font-size: 12px;"></div>
          </div>

          <!-- 4. Režim: NotebookLM Import -->
          <div id="box-notebooklm" style="display:none; grid-column: 1 / -1; background: linear-gradient(135deg,rgba(59,130,246,.05),rgba(37,99,235,.05)); border: 2px dashed rgba(59,130,246,.4); border-radius: var(--r-xl); padding: 18px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
              <label class="label" style="font-weight: 800; font-size: 13px; color:#3b82f6; margin:0;display:block;">
                📘 Import otázek z NotebookLM
              </label>
            </div>
            <p style="font-size: 12px; color: var(--c-text-muted); margin-bottom: 12px;">
              1. Zkopírujte náš speciální prompt a vložte ho do NotebookLM spolu s vaším dokumentem.<br>
              2. Výsledný JSON zkopírujte z NotebookLM a vložte sem.
            </p>
            <div style="margin-bottom:12px;">
              <button type="button" id="btn-notebooklm-prompt" class="btn btn-outline btn-sm" style="border-color:#3b82f6; color:#3b82f6;">
                📋 Zkopírovat prompt pro NotebookLM
              </button>
            </div>
            <textarea id="notebooklm-json-text" class="input mono" rows="6" placeholder="Vložte vygenerovaný JSON z NotebookLM..." style="font-size:12px;resize:vertical;width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;"></textarea>
            <div style="display:flex;justify-content:flex-end;margin-top:6px;">
              <button type="button" id="btn-process-notebooklm" class="btn btn-primary btn-sm" style="background:#3b82f6;border:none;">
                ✓ Zpracovat JSON
              </button>
            </div>
          </div>

          <!-- Společné parametry -->
          <div>
            <label class="label" style="display:block;margin-bottom:6px;">Počet otázek</label>
            <select id="ai-count" class="input" style="width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;">
              ${[3,4,5,6,8,10,12,15,20].map(n => `<option value="${n}" ${n===5?'selected':''}>${n} otázek</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label" style="display:block;margin-bottom:6px;">Obtížnost</label>
            <select id="ai-difficulty" class="input" style="width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;">
              <option value="lehká">🟢 Lehká (základy)</option>
              <option value="střední" selected>🟡 Střední (praxe)</option>
              <option value="těžká">🔴 Těžká (pokročilá)</option>
            </select>
          </div>
          <div>
            <label class="label" style="display:block;margin-bottom:6px;">Přidat do testu</label>
            <select id="ai-target-test" class="input" style="width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;">
              <option value="">— Vytvořit nový test —</option>
              ${tests.map(t => `<option value="${t.id}">${escapeHtml(t.title)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label" style="display:block;margin-bottom:6px;">Jazyk otázek</label>
            <select id="ai-language" class="input" style="width:100%;padding:10px 14px;border-radius:var(--r-md);border:1px solid var(--c-border);box-sizing:border-box;">
              <option value="česky" selected>🇨🇿 Česky</option>
              <option value="anglicky">🇬🇧 Anglicky</option>
            </select>
          </div>
        </div>

        <button id="btn-ai-generate" class="btn btn-primary mt-4" style="width:100%;background:linear-gradient(135deg,#4f46e5,#7c3aed);font-size:15px;padding:14px;gap:8px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
          <span id="btn-ai-generate-text">Generovat testové otázky</span>
        </button>

        <!-- Status / progress -->
        <div id="ai-status" style="display:none;margin-top:16px;" class="alert alert-info">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="spinner" style="width:20px;height:20px;border-width:2px;flex-shrink:0;"></div>
            <span id="ai-status-text">Gemini přemýšlí…</span>
          </div>
        </div>
        <div id="ai-error" style="display:none;margin-top:16px;" class="alert alert-danger"></div>
      </div>

      <!-- Výsledek generování -->
      <div id="ai-result" style="display:none;margin-top:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
          <h3 style="font-size:16px;font-weight:800;color:var(--c-text);">
            ✅ Vygenerované otázky
            <span id="ai-result-count" class="badge badge-success" style="margin-left:8px;"></span>
          </h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-ai-save" class="btn btn-primary btn-sm" style="background:linear-gradient(135deg,#4f46e5,#7c3aed);">
              💾 Uložit do testu
            </button>
            <button id="btn-ai-export-gforms" class="btn btn-sm" style="background:#0f9d58;color:#fff;border:none;font-weight:700;">
              📋 Google Forms (Skript)
            </button>
            <button id="btn-ai-print-test" class="btn btn-sm" style="background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;border:none;font-weight:700;">
              🖨️ PDF / Tisk testu
            </button>
            <button id="btn-ai-vypisky" class="btn btn-sm" style="background:#4f46e5;color:#fff;border:none;font-weight:700;">
              📖 Výpisky (A4 Skripta)
            </button>
            <button id="btn-ai-classroom" class="btn btn-sm" style="background:#00832d;color:#fff;border:none;font-weight:700;">
              🎓 Google Classroom
            </button>
            <button id="btn-ai-regenerate" class="btn btn-outline btn-sm">🔄 Regenerovat</button>
            <button id="btn-ai-discard" class="btn btn-ghost btn-sm">✕ Zahodit</button>
          </div>
        </div>
        <div id="ai-questions-preview"></div>
      </div>
    `;

    // Responsive grid
    const style = document.createElement("style");
    style.textContent = `@media(max-width:600px){.ai-form-grid{grid-template-columns:1fr!important;}.ai-form-grid>div{grid-column:1/-1!important;}}`;
    content.appendChild(style);

    let currentMode = "topic"; // "topic" | "doc" | "rag"
    let generatedQuestions = [];
    let uploadedDocText = "";
    let uploadedFileName = "";
    let ragParsedData = null;
    let ragExtractedSubject = "";

    // Switcher Elements
    const modeBtnTopic = content.querySelector("#mode-btn-topic");
    const modeBtnDoc   = content.querySelector("#mode-btn-doc");
    const modeBtnRag   = content.querySelector("#mode-btn-rag");
    const modeBtnNotebooklm = content.querySelector("#mode-btn-notebooklm");

    const boxTopic     = content.querySelector("#box-topic");
    const boxDesc      = content.querySelector("#box-desc");
    const boxDocUpload = content.querySelector("#box-doc-upload");
    const boxRagUpload = content.querySelector("#box-rag-upload");
    const boxNotebooklm = content.querySelector("#box-notebooklm");
    const btnGenText   = content.querySelector("#btn-ai-generate-text");
    const btnGenMain   = content.querySelector("#btn-ai-generate");

    const setMode = (mode) => {
      currentMode = mode;
      [modeBtnTopic, modeBtnDoc, modeBtnRag, modeBtnNotebooklm].forEach(b => {
        if (b) {
          b.className = "btn btn-sm btn-ghost";
          b.style.background = "";
          b.style.color = "";
          b.style.border = "";
        }
      });

      if (mode === "topic") {
        modeBtnTopic.className = "btn btn-sm";
        modeBtnTopic.style.background = "linear-gradient(135deg,#4f46e5,#7c3aed)";
        modeBtnTopic.style.color = "#fff";
        boxTopic.style.display = "block";
        boxDesc.style.display = "block";
        boxDocUpload.style.display = "none";
        boxRagUpload.style.display = "none";
        if (boxNotebooklm) boxNotebooklm.style.display = "none";
        if (btnGenMain) btnGenMain.style.display = "flex";
        btnGenText.textContent = "Generovat otázky z tématu";
      } else if (mode === "doc") {
        modeBtnDoc.className = "btn btn-sm";
        modeBtnDoc.style.background = "linear-gradient(135deg,#4f46e5,#7c3aed)";
        modeBtnDoc.style.color = "#fff";
        boxTopic.style.display = "block";
        boxDesc.style.display = "none";
        boxDocUpload.style.display = "block";
        boxRagUpload.style.display = "none";
        if (boxNotebooklm) boxNotebooklm.style.display = "none";
        if (btnGenMain) btnGenMain.style.display = "flex";
        btnGenText.textContent = "Generovat otázky z dokumentu";
      } else if (mode === "rag") {
        modeBtnRag.className = "btn btn-sm";
        modeBtnRag.style.background = "linear-gradient(135deg,#10b981,#06b6d4)";
        modeBtnRag.style.color = "#fff";
        boxTopic.style.display = "block";
        boxDesc.style.display = "none";
        boxDocUpload.style.display = "none";
        boxRagUpload.style.display = "block";
        if (boxNotebooklm) boxNotebooklm.style.display = "none";
        if (btnGenMain) btnGenMain.style.display = "flex";
        btnGenText.textContent = "🧠 Generovat test z RAG / JSON";
      } else if (mode === "notebooklm") {
        if (modeBtnNotebooklm) {
          modeBtnNotebooklm.className = "btn btn-sm";
          modeBtnNotebooklm.style.background = "linear-gradient(135deg,#3b82f6,#2563eb)";
          modeBtnNotebooklm.style.color = "#fff";
        }
        boxTopic.style.display = "block";
        boxDesc.style.display = "none";
        boxDocUpload.style.display = "none";
        boxRagUpload.style.display = "none";
        if (boxNotebooklm) boxNotebooklm.style.display = "block";
        if (btnGenMain) btnGenMain.style.display = "none";
      }
    };

    modeBtnTopic.addEventListener("click", () => setMode("topic"));
    modeBtnDoc.addEventListener("click", () => setMode("doc"));
    modeBtnRag.addEventListener("click", () => setMode("rag"));
    if (modeBtnNotebooklm) modeBtnNotebooklm.addEventListener("click", () => setMode("notebooklm"));

    // ── Dokument upload handler ──
    const fileInput = content.querySelector("#ai-file-input");
    const selectFileBtn = content.querySelector("#btn-select-file");
    const fileStatus = content.querySelector("#ai-file-status");

    selectFileBtn?.addEventListener("click", () => fileInput?.click());

    fileInput?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      selectFileBtn.disabled = true;
      selectFileBtn.textContent = "⏳ Čtu soubor…";

      try {
        const doc = await extractTextFromDocument(file);
        uploadedDocText = doc.text;
        uploadedFileName = doc.fileName;

        if (doc.ragData) {
          // Pokud je to JSON, přepneme rovnou na RAG režim
          ragParsedData = doc.ragData.raw;
          applyLoadedRagData(doc.ragData.raw, doc.fileName);
          setMode("rag");
        } else {
          fileStatus.style.display = "block";
          fileStatus.innerHTML = `✅ Připraveno: <strong>${escapeHtml(doc.fileName)}</strong> (${doc.fileType}, ${doc.charCount.toLocaleString()} znaků)`;
          
          const topicInput = content.querySelector("#ai-topic");
          if (!topicInput.value.trim()) {
            topicInput.value = doc.fileName.replace(/\.[^/.]+$/, "");
          }
        }
      } catch (err) {
        alert("Chyba při načítání souboru: " + err.message);
        fileInput.value = "";
        uploadedDocText = "";
        uploadedFileName = "";
        fileStatus.style.display = "none";
      } finally {
        selectFileBtn.disabled = false;
        selectFileBtn.innerHTML = "📁 Vybrat jiný soubor";
      }
    });

    // ── RAG / JSON Handler ──
    const ragFileInput     = content.querySelector("#ai-rag-file-input");
    const selectRagFileBtn = content.querySelector("#btn-select-rag-file");
    const togglePasteBtn   = content.querySelector("#btn-toggle-json-paste");
    const pasteContainer   = content.querySelector("#rag-paste-container");
    const applyPasteBtn    = content.querySelector("#btn-apply-pasted-json");
    const ragJsonTextarea  = content.querySelector("#ai-rag-json-text");
    const ragStatus        = content.querySelector("#ai-rag-status");

    selectRagFileBtn?.addEventListener("click", () => ragFileInput?.click());

    togglePasteBtn?.addEventListener("click", () => {
      const isVisible = pasteContainer.style.display === "block";
      pasteContainer.style.display = isVisible ? "none" : "block";
      togglePasteBtn.textContent = isVisible ? "📋 Vložit / upravit JSON kód" : "✕ Skrýt pole pro kód";
    });

    const applyLoadedRagData = (jsonObj, sourceName = "JSON") => {
      ragParsedData = jsonObj;
      const meta = jsonObj.meta || {};
      const topic = meta.topic || "";
      const subject = meta.subject || "";
      ragExtractedSubject = subject;

      if (topic) {
        content.querySelector("#ai-topic").value = topic;
      }

      let slidesCount = 0;
      let totalKeyPoints = 0;

      if (Array.isArray(jsonObj.slides)) {
        slidesCount = jsonObj.slides.length;
        jsonObj.slides.forEach(s => {
          if (Array.isArray(s.key_points)) totalKeyPoints += s.key_points.length;
          else if (s.content) totalKeyPoints += 1;
        });

        // Automaticky doporučíme počet otázek odpovídající slidům (např. 8)
        const countSelect = content.querySelector("#ai-count");
        if (countSelect) {
          const matchingOpt = [...countSelect.options].find(o => parseInt(o.value) === slidesCount);
          if (matchingOpt) countSelect.value = String(slidesCount);
        }
      }

      ragStatus.style.display = "block";
      ragStatus.querySelector("#btn-quick-vypisky")?.addEventListener("click", async () => {
        const { openStudyNotesModal } = await import("../utils/StudyNotesExport.js");
        openStudyNotesModal({ title: topic || "Výukový materiál", subject, ragData: jsonObj });
      });
      ragStatus.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div>
            <span style="font-weight:800;color:#10b981;">✓ RAG JSON načten (${sourceName}):</span>
            <strong style="color:var(--c-text);">${topic || "Strukturovaná data"}</strong>
            ${subject ? `<span class="badge" style="margin-left:6px;background:rgba(16,185,129,.15);color:#059669;">${subject}</span>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="font-size:11px;color:var(--c-text-muted);">
              📊 <strong>${slidesCount} slidů</strong> · <strong>${totalKeyPoints} klíčových faktů</strong>
            </div>
            <button type="button" id="btn-quick-vypisky" class="btn btn-sm" style="background:#4f46e5;color:#fff;border:none;font-weight:700;padding:3px 10px;font-size:11px;">
              📖 Otevřít Výpisky & Skripta
            </button>
          </div>
        </div>
      `;
    };

    ragFileInput?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      selectRagFileBtn.disabled = true;
      selectRagFileBtn.textContent = "⏳ Čtu JSON…";

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        ragJsonTextarea.value = JSON.stringify(parsed, null, 2);
        applyLoadedRagData(parsed, file.name);
      } catch (err) {
        alert("Chyba při parsování JSON souboru: " + err.message);
      } finally {
        selectRagFileBtn.disabled = false;
        selectRagFileBtn.innerHTML = "📁 Nahrát jiný .json soubor";
      }
    });

    applyPasteBtn?.addEventListener("click", () => {
      const raw = ragJsonTextarea.value.trim();
      if (!raw) {
        alert("Nejprve vložte JSON kód.");
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        applyLoadedRagData(parsed, "Vložený kód");
      } catch (err) {
        alert("Neplatný JSON formát: " + err.message);
      }
    });

    content.querySelector("#btn-copy-rag-prompt")?.addEventListener("click", async (e) => {
      const topic = content.querySelector("#ai-topic").value.trim() || "Zvolené odborné téma";
      const promptText = `Vygeneruj výukovou prezentaci ve formátu JSON podle následujícího přesného schématu pro téma: „${topic}“.

JSON schéma:
{
  "meta": {
    "topic": "${topic}",
    "subject": "POS",
    "target_slides_count": 8
  },
  "slides": [
    {
      "slide_number": 1,
      "title": "Název snímku",
      "type": "concept",
      "key_points": [
        "Klíčový bod 1.",
        "Klíčový bod 2."
      ],
      "code_block": {
        "language": "bash",
        "snippet": "příkaz"
      },
      "mermaid_diagram": "graph TD; A-->B;"
    }
  ]
}

Pravidla:
- Vrať POUZE validní JSON bez markdownu okolo.
- Uveď přesné technické příkazy a klíčové fakty pro studenty VOŠ a SPŠE Františka Křižíka.`;
      
      try {
        await navigator.clipboard.writeText(promptText);
        const btn = e.currentTarget;
        btn.textContent = "✓ Prompt zkopírován!";
        setTimeout(() => { btn.textContent = "📋 Kopírovat Prompt pro NotebookLM (RAG JSON)"; }, 2000);
      } catch (err) {
        alert("Zkopírujte: " + promptText);
      }
    });

    content.querySelector("#btn-copy-playbook-prompt")?.addEventListener("click", async (e) => {
      const topic = content.querySelector("#ai-topic").value.trim() || "Zvolené téma";
      const playbookPrompt = `Vytvoř vzdělávací infografiku v češtině na téma:

„${topic}“

Styl: ručně kreslený technický playbook / study guide.
Použij světlé krémové papírové pozadí, jemnou texturu, pastelové barevné zvýraznění, černé ručně kreslené linky, šipky, rámečky, kartičky a malé relevantní ikonky.

Kompozice:

Velký a jasný nadpis nahoře.

Hlavní myšlenka nebo přehled uprostřed.

Rozděl téma do 3 až 5 logických částí.

Používej krátké výstižné body, ne dlouhé odstavce.

Znázorni vztahy mezi pojmy šipkami, jednoduchým procesem, srovnáním nebo diagramem podle povahy tématu.

Zvýrazni klíčové pojmy barevným štítkem nebo kartičkou.

Přidej rámeček „Tip pro praxi“ s jedním konkrétním doporučením.

Pokud se hodí, přidej minisekci „Častá chyba“ nebo „Na co si dát pozor“.

Obsahová pravidla:

Vycházej pouze z přiložených zdrojů.

Piš správně česky a používej přesné odborné termíny.

Nevymýšlej neověřené informace.

U technických názvů, příkazů, zkratek, verzí a názvů produktů zachovej přesné znění ze zdrojů.

Upřednostni srozumitelnost pro studenty střední školy.

Formát:

Na šířku.

Detailní, ale dobře čitelný.

Výsledek má působit jako profesionální výukový tahák, který lze použít přímo ve školní prezentaci.`;

      try {
        await navigator.clipboard.writeText(playbookPrompt);
        const btn = e.currentTarget;
        btn.textContent = "✓ Prompt zkopírován!";
        setTimeout(() => { btn.textContent = "🎨 Kopírovat Prompt pro Playbook (Infografika)"; }, 2000);
      } catch (err) {
        alert("Zkopírujte: " + playbookPrompt);
      }
    });

    const renderGeneratedQuestionsPreview = () => {
      const preview = content.querySelector("#ai-questions-preview");
      preview.innerHTML = generatedQuestions.map((q, i) => `
        <div class="generated-q-item" data-index="${i}" style="border:1px solid var(--c-border);border-radius:var(--r-xl);overflow:hidden;margin-bottom:12px;">
          <div style="background:var(--c-surface-2);padding:12px 16px;border-bottom:1px solid var(--c-border);display:flex;align-items:flex-start;gap:10px;">
            <input type="checkbox" class="q-include-cb" data-index="${i}" checked style="margin-top:4px;cursor:pointer;transform:scale(1.2);">
            <span style="background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border-radius:var(--r-sm);flex-shrink:0;">${i+1}</span>
            <div>
              ${q.cat ? `<div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--c-primary);margin-bottom:3px;">${escapeHtml(q.cat)}</div>` : ''}
              <div style="font-size:14px;font-weight:700;color:var(--c-text);line-height:1.5;">${escapeHtml(q.q)}</div>
            </div>
          </div>
          <div style="padding:12px 16px;">
            ${q.opts.map((opt, oi) => `
              <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:var(--r-md);margin-bottom:5px;
                background:${oi===q.a?'rgba(34,197,94,.12)':'var(--c-surface-2)'};
                border:1.5px solid ${oi===q.a?'#22c55e':'var(--c-border)'};
                font-size:13px;color:${oi===q.a?'#15803d':'var(--c-text-muted)'};font-weight:${oi===q.a?700:500};">
                <span style="width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;flex-shrink:0;
                  background:${oi===q.a?'#22c55e':'var(--c-surface)'};border:2px solid ${oi===q.a?'#22c55e':'var(--c-border)'};
                  color:${oi===q.a?'#fff':'var(--c-text-muted)'};">${String.fromCharCode(65+oi)}</span>
                <span style="flex:1;">${escapeHtml(opt)}</span>
                ${oi===q.a?'<span style="font-size:10px;font-weight:800;color:#15803d;">✓</span>':''}
              </div>`).join('')}
            ${q.exp ? `<div style="background:rgba(79,70,229,.08);border:1px solid rgba(79,70,229,.2);border-radius:var(--r-md);padding:8px 12px;margin-top:8px;">
              <span style="font-size:9px;font-weight:800;text-transform:uppercase;color:var(--c-primary);">💡 </span>
              <span style="font-size:12px;color:var(--c-text-muted);">${escapeHtml(q.exp)}</span>
            </div>` : ''}
          </div>
        </div>`).join('');

      content.querySelector("#ai-result-count").textContent = `${generatedQuestions.length} otázek`;
      const result = content.querySelector("#ai-result");
      result.style.display = "block";
      result.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    content.querySelector("#btn-notebooklm-prompt")?.addEventListener("click", async (e) => {
      const promptText = `Vygeneruj testové otázky z tohoto dokumentu ve formátu JSON podle následujícího přesného schématu.

Schéma:
[
  {
    "questionText": "Text otázky?",
    "options": ["Možnost A", "Možnost B", "Možnost C", "Možnost D"],
    "correctIndex": 0,
    "explanation": "Stručné vysvětlení proč je to správně."
  }
]

Pravidla:
- Vrať POUZE validní pole JSON objektů. Vynech veškerý jiný text a markdown formátování.
- Každá otázka MUSÍ mít přesně 4 možnosti odpovědi.
- correctIndex je index správné odpovědi v poli options (0, 1, 2 nebo 3).
- Vytvoř alespoň 5 otázek pokrývajících klíčová fakta.`;
      try {
        await navigator.clipboard.writeText(promptText);
        const btn = e.currentTarget;
        btn.textContent = "✓ Prompt zkopírován!";
        setTimeout(() => { btn.textContent = "📋 Zkopírovat prompt pro NotebookLM"; }, 2000);
      } catch (err) { alert("Zkopírujte: " + promptText); }
    });

    content.querySelector("#btn-process-notebooklm")?.addEventListener("click", () => {
      const raw = content.querySelector("#notebooklm-json-text").value.trim();
      const errorDiv = content.querySelector("#ai-error");
      errorDiv.style.display = "none";

      if (!raw) {
         errorDiv.style.display = "block";
         errorDiv.textContent = "Vložte nejprve JSON z NotebookLM.";
         return;
      }

      let cleanJson = raw;
      if (cleanJson.startsWith("\`\`\`json")) cleanJson = cleanJson.substring(7);
      else if (cleanJson.startsWith("\`\`\`")) cleanJson = cleanJson.substring(3);
      if (cleanJson.endsWith("\`\`\`")) cleanJson = cleanJson.substring(0, cleanJson.length - 3);

      try {
        const parsed = JSON.parse(cleanJson);
        if (!Array.isArray(parsed)) throw new Error("Očekáváno pole (array) objektů.");

        generatedQuestions = parsed.map(item => {
           if (!item.questionText || !item.options || !Array.isArray(item.options) || item.options.length !== 4 || typeof item.correctIndex !== 'number') {
              throw new Error("Položka nemá správnou strukturu (vyžaduje questionText, options[4], correctIndex).");
           }
           return {
             q: item.questionText,
             opts: item.options,
             a: item.correctIndex,
             exp: item.explanation || ""
           };
        });

        renderGeneratedQuestionsPreview();
      } catch (err) {
        errorDiv.style.display = "block";
        errorDiv.textContent = "Chyba při parsování JSONu: " + err.message;
      }
    });

    // ── Spuštění generování ──
    const doGenerate = async () => {
      const topic        = content.querySelector("#ai-topic").value.trim();
      const desc         = content.querySelector("#ai-desc").value.trim();
      const count        = parseInt(content.querySelector("#ai-count").value);
      const difficulty   = content.querySelector("#ai-difficulty").value;
      const language     = content.querySelector("#ai-language").value;

      if (currentMode === "rag" && !ragParsedData && !ragJsonTextarea.value.trim()) {
        content.querySelector("#ai-error").style.display = "block";
        content.querySelector("#ai-error").textContent = "Nahrajte prosím .json soubor nebo vložte JSON kód prezentace/slidů.";
        return;
      }

      if (currentMode === "doc" && !uploadedDocText) {
        content.querySelector("#ai-error").style.display = "block";
        content.querySelector("#ai-error").textContent = "Nahrajte prosím studijní dokument (PDF, DOCX, TXT).";
        return;
      }

      if (currentMode === "topic" && !topic) {
        content.querySelector("#ai-error").style.display = "block";
        content.querySelector("#ai-error").textContent = "Zadejte prosím téma testu.";
        return;
      }

      const btn    = content.querySelector("#btn-ai-generate");
      const status = content.querySelector("#ai-status");
      const error  = content.querySelector("#ai-error");
      const result = content.querySelector("#ai-result");

      btn.disabled = true;
      btn.innerHTML = `<div class="spinner" style="width:18px;height:18px;border-width:2px;"></div> Generuji otázky…`;
      status.style.display = "block";
      error.style.display  = "none";
      result.style.display = "none";

      const statuses = currentMode === "rag" ? [
        "Analyzuji slidy a klíčové body z RAG JSONu…",
        "Přiřazuji otázky k jednotlivým tématům a kódům…",
        "Vytvářím testové možnosti a věrohodné distraktory…",
        "Generuji zdůvodnění odpovědí s referencemi na slidy…",
        "Finalizuji test…"
      ] : [
        uploadedDocText ? "Čtu zadaný studijní materiál…" : "AI přemýšlí…",
        "Analyzuji obsah a klíčové koncepty…",
        "Vytvářím testové otázky a možnosti…",
        "Kontroluji správnost podle předlohy…",
        "Finalizuji výsledky…"
      ];

      let si = 0;
      const statusInterval = setInterval(() => {
        content.querySelector("#ai-status-text").textContent = statuses[Math.min(si++, statuses.length - 1)];
      }, 2000);

      try {
        if (currentMode === "rag") {
          generatedQuestions = await generateQuestionsFromRAGJson({
            jsonData: ragParsedData,
            jsonText: ragJsonTextarea.value.trim(),
            topic: topic || ragParsedData?.meta?.topic || "RAG Test",
            count,
            difficulty,
            language
          });
        } else if (currentMode === "doc" && uploadedDocText) {
          generatedQuestions = await generateQuestionsFromDocument({
            documentText: uploadedDocText,
            topic: topic || uploadedFileName,
            count,
            difficulty,
            language
          });
        } else {
          generatedQuestions = await generateQuestionsWithAI({
            topic,
            description: desc,
            count,
            difficulty,
            language
          });
        }
        clearInterval(statusInterval);

        renderGeneratedQuestionsPreview();
      } catch (err) {
        clearInterval(statusInterval);
        error.style.display = "block";
        if (err.message?.includes("denied access") || err.message?.includes("403") || err.message?.includes("PERMISSION_DENIED") || err.message?.includes("API_KEY_SERVICE_BLOCKED")) {
          error.innerHTML = `
            <div style="font-weight:800;font-size:14px;color:#f87171;margin-bottom:6px;">⚠️ Přístup k AI API byl odepřen (Chyba 403)</div>
            <div style="font-size:13px;line-height:1.6;">
              Projekt nemá oprávnění k přístupu k AI modelům.<br><br>
              <strong>👉 Řešení:</strong>
              <div style="margin:6px 0 6px 0px;padding:0;line-height:1.6;">
                Kontaktujte administrátora pro vyřešení problému s API klíči.
              </div>
            </div>
          `;
        } else {
          error.innerHTML = `<strong>Chyba při generování:</strong> ${escapeHtml(err.message)}`;
        }
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg> <span id="btn-ai-generate-text">${currentMode === 'rag' ? '🧠 Generovat test z RAG / JSON' : (currentMode === 'doc' ? 'Generovat otázky z dokumentu' : 'Generovat otázky z tématu')}</span>`;
        status.style.display = "none";
      }
    };

    content.querySelector("#btn-ai-generate").addEventListener("click", doGenerate);
    content.querySelector("#btn-ai-regenerate")?.addEventListener("click", doGenerate);
    content.querySelector("#btn-ai-discard")?.addEventListener("click", () => {
      generatedQuestions = [];
      content.querySelector("#ai-result").style.display = "none";
    });

    content.querySelector("#btn-ai-export-gforms")?.addEventListener("click", async () => {
      if (!generatedQuestions.length) return;
      const topic = content.querySelector("#ai-topic").value.trim() || "Test";
      const subject = ragExtractedSubject || "Odborný předmět";
      const { openGoogleFormsModal } = await import("../utils/GoogleFormsExport.js");
      openGoogleFormsModal({ title: topic, questions: generatedQuestions, subject });
    });

    content.querySelector("#btn-ai-print-test")?.addEventListener("click", async () => {
      if (!generatedQuestions.length) return;
      const topic = content.querySelector("#ai-topic").value.trim() || "Test";
      const subject = ragExtractedSubject || "Odborný předmět";
      const { openTestPrintModal } = await import("../utils/TestPrintExport.js");
      openTestPrintModal({ title: topic, subject, questions: generatedQuestions });
    });

    content.querySelector("#btn-ai-classroom")?.addEventListener("click", async () => {
      if (!generatedQuestions.length) return;
      const topic = content.querySelector("#ai-topic").value.trim() || "Test";
      const subject = ragExtractedSubject || "Odborný předmět";
      const { openClassroomModal } = await import("../utils/ClassroomExport.js");
      openClassroomModal({ title: topic, subject, questions: generatedQuestions, ragData: ragParsedData, rawNotes: uploadedDocText });
    });

    content.querySelector("#btn-ai-vypisky")?.addEventListener("click", async () => {
      const topic = content.querySelector("#ai-topic").value.trim() || "Výukový materiál";
      const subject = ragExtractedSubject || "Odborný předmět";
      const { openStudyNotesModal } = await import("../utils/StudyNotesExport.js");
      openStudyNotesModal({ title: topic, subject, ragData: ragParsedData, questions: generatedQuestions, rawText: uploadedDocText });
    });

    content.querySelector("#btn-ai-save")?.addEventListener("click", async () => {
      const checkedBoxes = Array.from(content.querySelectorAll(".q-include-cb:checked"));
      const selectedQuestions = checkedBoxes.map(cb => generatedQuestions[parseInt(cb.dataset.index)]);

      if (!selectedQuestions.length) {
        alert("Vyberte alespoň jednu otázku k uložení.");
        return;
      }

      const targetId = content.querySelector("#ai-target-test").value;
      const topic    = content.querySelector("#ai-topic").value.trim();
      const saveBtn  = content.querySelector("#btn-ai-save");

      saveBtn.disabled = true;
      saveBtn.textContent = "Ukládám…";

      try {
        if (targetId) {
          // Přidej do existujícího testu
          const { adminGetTest } = await import("../controllers/AdminController.js");
          const test = await adminGetTest(targetId);
          const merged = [...(test.questions || []), ...selectedQuestions];
          await adminUpdateTest(targetId, { questions: merged });
          alert(`✅ ${selectedQuestions.length} otázek přidáno do testu "${test.title}"`);
        } else {
          // Vytvoř nový test
          const subject = ragExtractedSubject || (currentMode === "rag" ? "RAG / Prezentace" : "AI generovaný obsah");
          const newId = await adminCreateTest({
            title:            topic || (currentMode === "rag" ? "Test ze studijních slidů" : "Test vygenerovaný AI"),
            subject:          subject,
            description:      currentMode === "rag" ? "Vygenerováno z RAG JSON prezentace se slidy" : "Automaticky vygenerováno pomocí Gemini AI",
            questions:        selectedQuestions,
            maxAttempts:      3,
            shuffleQuestions: true,
            shuffleOptions:   false,
            isActive:         false,   // skrytý – admin ho ručně aktivuje
          });
          alert(`✅ Nový test vytvořen! (ID: ${newId})\nTest je zatím skrytý – aktivuj ho v záložce Testy.`);
        }
        generatedQuestions = [];
        content.querySelector("#ai-result").style.display = "none";
        this._activeTab = "tests";
        this._container.querySelectorAll(".admin-nav-btn").forEach(b => {
          b.classList.toggle("active", b.dataset.tab === "tests");
        });
        await this._renderTab();
      } catch (err) {
        alert("Chyba při ukládání: " + err.message);
        saveBtn.disabled = false;
        saveBtn.textContent = "💾 Uložit do testu";
      }
    });
  }

    _openPreviewModal(test) {
    const questions = test.questions || [];
    const modal = document.createElement("div");
    modal.className = "modal-overlay";

    const renderOption = (opt, oi, correctIdx) => {
      const isCorrect = oi === correctIdx;
      return `<div style="
          display:flex;align-items:flex-start;gap:10px;
          padding:10px 12px;border-radius:var(--r-md);margin-bottom:6px;
          background:${isCorrect ? 'rgba(34,197,94,.12)' : 'var(--c-surface-2)'};
          border:1.5px solid ${isCorrect ? '#22c55e' : 'var(--c-border)'};
          font-size:13px;font-weight:${isCorrect ? '700' : '500'};
          color:${isCorrect ? '#15803d' : 'var(--c-text-muted)'};
        ">
          <span style="
            min-width:22px;height:22px;border-radius:50%;flex-shrink:0;
            display:flex;align-items:center;justify-content:center;
            font-size:11px;font-weight:800;
            background:${isCorrect ? '#22c55e' : 'var(--c-surface)'};
            border:2px solid ${isCorrect ? '#22c55e' : 'var(--c-border)'};
            color:${isCorrect ? '#fff' : 'var(--c-text-muted)'};
          ">${String.fromCharCode(65 + oi)}</span>
          <span style="flex:1;line-height:1.5;">${escapeHtml(opt)}</span>
          ${isCorrect ? '<span style="margin-left:auto;font-size:10px;font-weight:800;color:#15803d;white-space:nowrap;">✓ Správně</span>' : ''}
        </div>`;
    };

    const renderQuestion = (q, i) => `
      <div style="border:1px solid var(--c-border);border-radius:var(--r-xl);overflow:hidden;margin-bottom:12px;">
        <div style="background:var(--c-surface-2);padding:14px 16px;border-bottom:1px solid var(--c-border);">
          <div style="display:flex;align-items:flex-start;gap:10px;">
            <span style="background:var(--c-primary);color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border-radius:var(--r-sm);flex-shrink:0;margin-top:2px;">${i + 1}</span>
            <div>
              ${q.cat ? `<div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--c-primary);margin-bottom:4px;">${escapeHtml(q.cat)}</div>` : ''}
              <div style="font-size:14px;font-weight:700;color:var(--c-text);line-height:1.5;">${escapeHtml(q.q)}</div>
            </div>
          </div>
        </div>
        <div style="padding:12px 16px;">
          ${(q.opts || []).map((opt, oi) => renderOption(opt, oi, q.a)).join('')}
          ${q.exp ? `<div style="background:rgba(79,70,229,.08);border:1px solid rgba(79,70,229,.2);border-radius:var(--r-md);padding:10px 12px;margin-top:8px;">
            <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:var(--c-primary);margin-bottom:4px;">💡 Vysvětlení</div>
            <div style="font-size:12px;color:var(--c-text-muted);line-height:1.7;">${escapeHtml(q.exp)}</div>
          </div>` : ''}
        </div>
      </div>`;

    modal.innerHTML = `
      <div class="modal-box" style="max-width:720px;max-height:90vh;overflow-y:auto;">
        <div style="position:sticky;top:0;background:var(--c-surface);padding-bottom:16px;border-bottom:1px solid var(--c-border);z-index:1;margin-bottom:20px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
            <div>
              ${test.subject ? `<span class="badge badge-indigo" style="margin-bottom:6px;">${escapeHtml(test.subject)}</span>` : ''}
              <h3 style="font-size:18px;font-weight:900;color:var(--c-text);">${escapeHtml(test.title)}</h3>
              <div class="flex gap-2 mt-2" style="flex-wrap:wrap;">
                <span class="badge badge-slate">${questions.length} otázek</span>
                ${test.timeLimit ? `<span class="badge badge-slate">⏱ ${test.timeLimit} min</span>` : `<span class="badge badge-slate">Bez limitu</span>`}
                <span class="badge badge-slate">Max. ${test.maxAttempts ?? 3} pokusy</span>
                <span class="badge ${test.isActive ? 'badge-success' : 'badge-danger'}">${test.isActive ? 'Aktivní' : 'Skryto'}</span>
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <button id="btn-preview-print-test" class="btn btn-sm" style="background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;border:none;font-weight:700;">
                🖨️ PDF / Tisk testu
              </button>
              <button id="btn-preview-export-gforms" class="btn btn-sm" style="background:#0f9d58;color:#fff;border:none;font-weight:700;">
                📋 Google Forms
              </button>
              <button id="btn-preview-classroom" class="btn btn-sm" style="background:#00832d;color:#fff;border:none;font-weight:700;">
                🎓 Google Classroom
              </button>
              <button id="preview-close" class="btn btn-ghost btn-sm" style="flex-shrink:0;">✕ Zavřít</button>
            </div>
          </div>
        </div>
        ${questions.length === 0
          ? `<div class="alert alert-warning">Tento test zatím nemá žádné otázky.</div>`
          : `<div class="flex gap-3 mb-5" style="font-size:11px;color:var(--c-text-muted);flex-wrap:wrap;align-items:center;">
              <span style="display:flex;align-items:center;gap:5px;"><span style="width:14px;height:14px;border-radius:3px;background:#22c55e;display:inline-block;"></span> Správná odpověď</span>
              <span style="display:flex;align-items:center;gap:5px;"><span style="width:14px;height:14px;border-radius:3px;background:var(--c-surface-2);border:1.5px solid var(--c-border);display:inline-block;"></span> Špatná odpověď</span>
            </div>
            ${questions.map((q, i) => renderQuestion(q, i)).join('')}`
        }
        <div class="mt-6"><button id="preview-close-2" class="btn btn-secondary btn-full">Zavřít náhled</button></div>
      </div>`;

    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add("open"));
    const close = () => { modal.classList.remove("open"); setTimeout(() => modal.remove(), 300); };
    modal.querySelector("#btn-preview-print-test")?.addEventListener("click", async () => {
      const { openTestPrintModal } = await import("../utils/TestPrintExport.js");
      openTestPrintModal({ title: test.title, subject: test.subject || "POS", questions });
    });
    modal.querySelector("#btn-preview-export-gforms")?.addEventListener("click", async () => {
      const { openGoogleFormsModal } = await import("../utils/GoogleFormsExport.js");
      openGoogleFormsModal({ title: test.title, questions, subject: test.subject || "POS" });
    });
    modal.querySelector("#btn-preview-classroom")?.addEventListener("click", async () => {
      const { openClassroomModal } = await import("../utils/ClassroomExport.js");
      openClassroomModal({ title: test.title, subject: test.subject || "POS", testId: test.id, questions });
    });
    modal.querySelector("#preview-close").addEventListener("click", close);
    modal.querySelector("#preview-close-2").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  }

  _openQRModal(test) {
    const modal = document.createElement("div");
    modal.className = "modal-overlay open";
    const targetUrl = `${window.location.origin}/?test=${encodeURIComponent(test.id)}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(targetUrl)}`;
    const standaloneUrl = `qr.html?id=${test.id}&name=${encodeURIComponent(test.title)}&subject=${encodeURIComponent(test.subject||'')}`;

    modal.innerHTML = `
      <div class="modal-box" style="
        max-width:460px;width:100%;text-align:center;padding:32px;
        background:#0f172a;color:#f8fafc;border:1px solid rgba(99,102,241,0.4);
        position:relative;overflow:hidden;box-shadow:0 25px 60px -15px rgba(0,0,0,0.8), 0 0 35px rgba(99,102,241,0.3);
      ">
        <!-- 🌀 Jasně rotující modro-fialová plocha na pozadí modalu -->
        <div class="qr-bg-spinner"></div>

        <div style="position:relative;z-index:1;">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px;">
            ${escapeHtml(test.subject || "Test")} &mdash; QR Kód
          </div>
          <h2 style="font-size:22px;font-weight:800;color:#ffffff;margin-bottom:20px;line-height:1.3;">${escapeHtml(test.title)}</h2>
          
          <div style="background:#ffffff;padding:18px;border-radius:20px;display:inline-block;box-shadow:0 15px 35px rgba(0,0,0,0.5);margin-bottom:24px;">
            <img src="${qrUrl}" alt="QR kód" style="width:240px;height:240px;display:block;border-radius:8px;" onerror="this.src='https://quickchart.io/qr?size=240&text=${encodeURIComponent(targetUrl)}'">
          </div>

          <div style="display:flex;gap:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(99,102,241,0.35);padding:10px 14px;border-radius:12px;margin-bottom:24px;align-items:center;">
            <input type="text" value="${targetUrl}" readonly class="mono" style="background:transparent;border:none;color:#38bdf8;font-size:12px;width:100%;outline:none;">
            <button id="qr-copy-btn" class="btn btn-secondary btn-sm" style="padding:6px 12px;font-size:11px;flex-shrink:0;background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2);">📋 Kopírovat</button>
          </div>

          <div class="flex gap-3 justify-center" style="flex-wrap:wrap;">
            <a href="${standaloneUrl}" target="_blank" class="btn btn-primary btn-sm" style="text-decoration:none;padding:10px 18px;font-size:13px;background:linear-gradient(135deg,#6366f1,#38bdf8);color:#fff;border-radius:12px;display:inline-flex;align-items:center;gap:6px;font-weight:700;box-shadow:0 4px 16px rgba(99,102,241,0.4);">
              📺 Promítnout / Tisknout
            </a>
            <button id="qr-close-btn" class="btn btn-secondary btn-sm" style="padding:10px 18px;font-size:13px;border-radius:12px;background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2);">✕ Zavřít</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    const close = () => { modal.classList.remove("open"); setTimeout(() => modal.remove(), 200); };
    modal.querySelector("#qr-close-btn").addEventListener("click", close);
    modal.querySelector("#qr-copy-btn").addEventListener("click", () => {
      navigator.clipboard.writeText(targetUrl);
      alert("Odkaz na test byl zkopírován do schránky!");
    });
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  }

  // ── Modál: Statistika chybovosti testu ─────────────────────────
  async _openTestStatsModal(test) {
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal-box" style="max-width:760px;max-height:90vh;overflow-y:auto;">
        <div class="loading-screen" style="min-height:200px;"><div class="spinner"></div><span>Počítám statistiku chybovosti otázek...</span></div>
      </div>
    `;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add("open"));

    const close = () => { modal.classList.remove("open"); setTimeout(() => modal.remove(), 250); };

    try {
      const { adminGetAttemptsByTest } = await import("../controllers/AdminController.js");
      const attempts = await adminGetAttemptsByTest(test.id);
      const completed = attempts.filter(a => a.status !== "in_progress");
      const totalCount = completed.length;

      let totalPercentSum = 0;
      let totalDurationSum = 0;
      let totalGradeSum = 0;

      completed.forEach(a => {
        totalPercentSum += (a.percent || 0);
        totalDurationSum += (a.duration || 0);
        totalGradeSum += (a.grade || 5);
      });

      const avgPercent = totalCount > 0 ? Math.round(totalPercentSum / totalCount) : 0;
      const avgGrade = totalCount > 0 ? (totalGradeSum / totalCount).toFixed(2) : "–";
      const avgTime = totalCount > 0 ? formatDuration(Math.round(totalDurationSum / totalCount)) : "–";

      const qStats = (test.questions || []).map((q, idx) => {
        let correct = 0;
        let wrong = 0;
        const optCounts = [0, 0, 0, 0];

        completed.forEach(a => {
          const studentAns = a.userAnswers?.[idx];
          if (studentAns !== undefined && studentAns !== null) {
            optCounts[studentAns] = (optCounts[studentAns] || 0) + 1;
            if (studentAns === q.a) correct++;
            else wrong++;
          }
        });

        const totalAns = correct + wrong;
        const errorRate = totalAns > 0 ? Math.round((wrong / totalAns) * 100) : 0;

        let mostWrongIdx = -1;
        let maxWrongCnt = 0;
        optCounts.forEach((cnt, oIdx) => {
          if (oIdx !== q.a && cnt > maxWrongCnt) {
            maxWrongCnt = cnt;
            mostWrongIdx = oIdx;
          }
        });

        return {
          q,
          idx,
          correct,
          wrong,
          totalAns,
          errorRate,
          mostWrongOpt: mostWrongIdx !== -1 ? q.opts[mostWrongIdx] : null,
          mostWrongCount: maxWrongCnt
        };
      });

      modal.querySelector(".modal-box").innerHTML = `
        <div style="position:sticky;top:0;background:var(--c-surface);padding-bottom:16px;border-bottom:1px solid var(--c-border);z-index:1;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--c-primary);margin-bottom:4px;">📊 Analýza testu & Chybovost otázek</div>
            <h3 style="font-size:18px;font-weight:800;color:var(--c-text);">${escapeHtml(test.title)}</h3>
          </div>
          <button id="stats-close" class="btn btn-ghost btn-sm">✕ Zavřít</button>
        </div>

        <div class="stats-grid mb-6">
          <div class="stat-card">
            <div class="stat-label">Dokončených pokusů</div>
            <div class="stat-value">${totalCount}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Průměrná úspěšnost</div>
            <div class="stat-value">${avgPercent}%</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Průměrná známka</div>
            <div class="stat-value">${avgGrade}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Průměrný čas</div>
            <div class="stat-value mono" style="font-size:18px;">${avgTime}</div>
          </div>
        </div>

        <h4 style="font-size:15px;font-weight:800;margin-bottom:12px;color:var(--c-text);">Analýza chybovosti jednotlivých otázek:</h4>
        ${qStats.length === 0 ? `<div class="alert alert-info">Test nemá žádné otázky ke statistice.</div>` : `
          <div class="space-y-4">
            ${qStats.map(s => {
              let badgeClass = "badge-success";
              if (s.errorRate >= 60) badgeClass = "badge-danger";
              else if (s.errorRate >= 25) badgeClass = "badge-warning";

              return `
                <div style="border:1px solid var(--c-border);border-radius:var(--r-xl);padding:14px;background:var(--c-surface-2);">
                  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:8px;">
                    <div style="font-weight:800;font-size:13px;color:var(--c-text);">
                      <span style="color:var(--c-primary);margin-right:6px;">#${s.idx+1}</span> ${escapeHtml(s.q.q)}
                    </div>
                    <span class="badge ${badgeClass}" style="flex-shrink:0;">${s.errorRate}% chybovost</span>
                  </div>
                  <div style="font-size:12px;color:var(--c-text-muted);display:flex;gap:14px;flex-wrap:wrap;">
                    <span>✓ Správně: <strong>${s.correct}x</strong></span>
                    <span>✗ Chybně: <strong>${s.wrong}x</strong></span>
                    <span>Celkem odpovědí: <strong>${s.totalAns}x</strong></span>
                  </div>
                  ${s.mostWrongOpt ? `
                    <div style="margin-top:8px;padding:8px 10px;background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.2);border-radius:var(--r-md);font-size:12px;color:#b91c1c;">
                      ⚠️ <strong>Nejčastější špatná volba studentů (${s.mostWrongCount}x):</strong> "${escapeHtml(s.mostWrongOpt)}"
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}

        <div class="mt-6"><button id="stats-close-2" class="btn btn-secondary btn-full">Zavřít statistiku</button></div>
      `;

      modal.querySelector("#stats-close").addEventListener("click", close);
      modal.querySelector("#stats-close-2").addEventListener("click", close);
      modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    } catch (err) {
      modal.querySelector(".modal-box").innerHTML = `<div class="alert alert-danger">Chyba: ${escapeHtml(err.message)}</div>`;
    }
  }

  // ── Modál: Detailní náhled vypracovaného testu studenta ─────────
  async _openAttemptDetailModal(attempt) {
    const modal = document.createElement("div");
    modal.className = "modal-overlay open";

    let test = this._tests?.find(t => t.id === attempt.testId);
    if (!test) {
      const { adminGetTest } = await import("../controllers/AdminController.js");
      test = await adminGetTest(attempt.testId);
    }

    const questions = test?.questions || [];
    const userAnswers = attempt.userAnswers || [];

    const close = () => { modal.classList.remove("open"); setTimeout(() => modal.remove(), 250); };

    modal.innerHTML = `
      <div class="modal-box" style="max-width:720px;max-height:90vh;overflow-y:auto;">
        <div style="position:sticky;top:0;background:var(--c-surface);padding-bottom:16px;border-bottom:1px solid var(--c-border);z-index:1;margin-bottom:20px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--c-primary);margin-bottom:4px;">🔍 Detail vypracování studenta</div>
            <h3 style="font-size:18px;font-weight:800;color:var(--c-text);">${escapeHtml(test?.title || "Test")}</h3>
            <div style="font-size:12px;color:var(--c-text-muted);margin-top:2px;">
              Student (UID): <span class="mono">${shortUid(attempt.uid)}</span> &bull; Pokus č. ${attempt.attemptNumber || 1}
            </div>
          </div>
          <button id="attempt-detail-close" class="btn btn-ghost btn-sm">✕ Zavřít</button>
        </div>

        <div class="stats-grid mb-6">
          <div class="stat-card">
            <div class="stat-label">Skóre</div>
            <div class="stat-value">${attempt.score ?? 0} / ${attempt.maxScore ?? "–"}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Úspěšnost</div>
            <div class="stat-value">${attempt.percent ?? 0}%</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Známka</div>
            <div class="stat-value"><span class="badge grade-${attempt.grade ?? 5}">${attempt.grade ?? 5}</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Čas</div>
            <div class="stat-value mono" style="font-size:18px;">${formatDuration(attempt.duration)}</div>
          </div>
        </div>

        ${attempt.cheated ? `
          <div class="alert alert-danger mb-5">
            <strong>⛔ DISKVALIFIKACE Z DŮVODU PODVODU:</strong><br>
            ${escapeHtml(attempt.cheatReason || "Detekováno porušení pravidel testu")}
          </div>
        ` : ""}

        <h4 style="font-size:15px;font-weight:800;margin-bottom:12px;">Zodpovězené otázky:</h4>
        ${questions.length === 0 ? `<div class="alert alert-info">K tomuto testu nejsou k dispozici detailní otázky.</div>` : `
          <div class="space-y-4">
            ${questions.map((q, i) => {
              const studentAns = userAnswers[i];
              const isCorrect = studentAns === q.a;

              return `
                <div style="border:1.5px solid ${isCorrect ? "rgba(34,197,94,.4)" : "rgba(239,68,68,.4)"};border-radius:var(--r-xl);overflow:hidden;background:var(--c-surface-2);">
                  <div style="padding:10px 14px;background:${isCorrect ? "rgba(34,197,94,.08)" : "rgba(239,68,68,.08)"};border-bottom:1px solid var(--c-border);display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:12px;font-weight:800;">Otázka ${i+1}: ${escapeHtml(q.q)}</span>
                    <span class="badge ${isCorrect ? "badge-success" : "badge-danger"}">${isCorrect ? "✓ Správně" : "✗ Chyba"}</span>
                  </div>
                  <div style="padding:12px 14px;">
                    ${(q.opts || []).map((opt, oi) => {
                      const isStudentSelected = studentAns === oi;
                      const isCorrectOpt = q.a === oi;
                      
                      let bg = "var(--c-surface)";
                      let border = "var(--c-border)";
                      let badgeText = "";

                      if (isStudentSelected && isCorrectOpt) {
                        bg = "rgba(34,197,94,.15)"; border = "#22c55e"; badgeText = "✓ Volba studenta (Správná)";
                      } else if (isStudentSelected && !isCorrectOpt) {
                        bg = "rgba(239,68,68,.15)"; border = "#ef4444"; badgeText = "✗ Volba studenta (Špatná)";
                      } else if (isCorrectOpt) {
                        bg = "rgba(34,197,94,.1)"; border = "#22c55e"; badgeText = "✓ Správná odpověď";
                      }

                      return `
                        <div style="padding:8px 12px;border-radius:var(--r-md);border:1.5px solid ${border};background:${bg};font-size:12px;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
                          <span><strong>${String.fromCharCode(65+oi)}:</strong> ${escapeHtml(opt)}</span>
                          ${badgeText ? `<span style="font-size:10px;font-weight:800;">${badgeText}</span>` : ""}
                        </div>
                      `;
                    }).join("")}
                    ${q.exp ? `<div style="font-size:11px;color:var(--c-text-muted);margin-top:6px;">💡 <em>${escapeHtml(q.exp)}</em></div>` : ""}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}

        <div class="mt-6"><button id="attempt-detail-close-2" class="btn btn-secondary btn-full">Zavřít detail</button></div>
      </div>
    `;

    document.body.appendChild(modal);
    modal.querySelector("#attempt-detail-close").addEventListener("click", close);
    modal.querySelector("#attempt-detail-close-2").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  }

  // ── Tab: Praktická cvičení ──────────────────────────────────────────────────

  _renderLabsTab(content) {
    // Pomocná funkce: HTML escape (sdílená implementace ze stringUtils)
    const esc = (s) => escapeHtml(s || "");

    content.innerHTML = `
      <!-- ═══ KARTA A: ZADÁNÍ & PARAMETRY ═══════════════════════════════════════ -->
      <div class="card mb-6" style="border:1px solid rgba(16,185,129,.35);background:linear-gradient(135deg,rgba(16,185,129,.04),rgba(6,182,212,.04));">

        <!-- Header -->
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:22px;">
          <div style="width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#10b981,#06b6d4);display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff;flex-shrink:0;">📝</div>
          <div>
            <h2 style="font-size:18px;font-weight:900;color:var(--c-text);margin-bottom:2px;">Generátor praktických cvičení</h2>
            <p style="font-size:12px;color:var(--c-text-muted);">AI vytvoří strukturovaná data → statická DOCX/PDF šablona je vyplní. Přepínače fungují bez opětovného volání AI.</p>
          </div>
        </div>

        <!-- ── Sekce 1: Základní parametry ───── -->
        <div style="background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:18px;margin-bottom:16px;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--c-text-muted);letter-spacing:.06em;margin-bottom:12px;">📋 Základní parametry</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;" class="ai-form-grid">
            <div style="grid-column:1/-1;">
              <label class="form-label">Téma cvičení / Název *</label>
              <input id="lab-topic" class="form-input" placeholder="např. chmod, DHCP server, Active Directory…">
            </div>
            <div>
              <label class="form-label">Předmět / Třída</label>
              <input id="lab-subject" class="form-input" placeholder="POS, OS, SÍTĚ, 4.A…" value="POS">
            </div>
            <div>
              <label class="form-label">OS / Prostředí</label>
              <select id="lab-env" class="form-input">
                <option value="AlmaLinux 9" selected>AlmaLinux 9</option>
                <option value="Ubuntu 24.04 LTS">Ubuntu 24.04 LTS</option>
                <option value="Debian 12">Debian 12</option>
                <option value="Windows Server 2022">Windows Server 2022</option>
                <option value="Windows 11 Enterprise">Windows 11 Enterprise</option>
                <option value="Cisco Packet Tracer">Cisco Packet Tracer</option>
                <option value="MikroTik RouterOS v7">MikroTik RouterOS v7</option>
              </select>
            </div>
          </div>
        </div>

        <!-- ── Sekce 2: Didaktické nastavení ───── -->
        <div style="background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:18px;margin-bottom:16px;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--c-text-muted);letter-spacing:.06em;margin-bottom:12px;">🎓 Didaktické nastavení</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;" class="ai-form-grid">
            <div>
              <label class="form-label">Režim výuky</label>
              <select id="lab-style" class="form-input">
                <option value="hands_on" selected>🛠️ Krok za krokem (Hands-on)</option>
                <option value="scenario">🏢 Scénář z praxe (Projekt)</option>
                <option value="troubleshooting">🔍 Diagnostika (Troubleshooting)</option>
              </select>
            </div>
            <div>
              <label class="form-label">Obtížnost</label>
              <select id="lab-difficulty" class="form-input">
                <option value="easy">🟢 Základní</option>
                <option value="intermediate" selected>🟡 Středně pokročilá</option>
                <option value="advanced">🔴 Pokročilá</option>
              </select>
            </div>
            <div>
              <label class="form-label">Počet úkolů</label>
              <select id="lab-task-count" class="form-input">
                <option value="3">3 úkoly</option>
                <option value="4">4 úkoly</option>
                <option value="5" selected>5 úkolů</option>
                <option value="6">6 úkolů</option>
                <option value="7">7 úkolů</option>
                <option value="8">8 úkolů</option>
              </select>
            </div>
            <div>
              <label class="form-label">Časový limit</label>
              <input id="lab-time" class="form-input" placeholder="např. 45 min, 90 min">
            </div>
            <div>
              <label class="form-label">Formát práce</label>
              <select id="lab-team" class="form-input">
                <option value="Jednotlivec" selected>Jednotlivec</option>
                <option value="Dvojice">Dvojice</option>
                <option value="Tým 3 studentů">Tým (3 studenti)</option>
              </select>
            </div>
            <div>
              <label class="form-label">Bloomova taxonomie</label>
              <div id="bloom-checkboxes" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
                <label style="display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;background:var(--c-surface-2);padding:3px 8px;border-radius:6px;border:1px solid var(--c-border);">
                  <input type="checkbox" class="bloom-cb" value="Zapamatovat"> Zapamatovat
                </label>
                <label style="display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;background:var(--c-surface-2);padding:3px 8px;border-radius:6px;border:1px solid var(--c-border);">
                  <input type="checkbox" class="bloom-cb" value="Porozumět"> Porozumět
                </label>
                <label style="display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;background:var(--c-surface-2);padding:3px 8px;border-radius:6px;border:1px solid var(--c-border);">
                  <input type="checkbox" class="bloom-cb" value="Aplikovat" checked> Aplikovat
                </label>
                <label style="display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;background:var(--c-surface-2);padding:3px 8px;border-radius:6px;border:1px solid var(--c-border);">
                  <input type="checkbox" class="bloom-cb" value="Analyzovat"> Analyzovat
                </label>
                <label style="display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;background:var(--c-surface-2);padding:3px 8px;border-radius:6px;border:1px solid var(--c-border);">
                  <input type="checkbox" class="bloom-cb" value="Tvořit"> Tvořit
                </label>
              </div>
            </div>
          </div>
        </div>

        <!-- ── Sekce 3: Poznámka pro AI ───── -->
        <div style="background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--r-lg);padding:18px;margin-bottom:18px;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--c-text-muted);letter-spacing:.06em;margin-bottom:8px;">💡 Doplňující instrukce pro AI (volitelné)</div>
          <textarea id="lab-teacher-note" class="form-input" rows="2" placeholder="např. Zaměř se na SUID bit, přidej firewall pravidla, použij Apache…" style="resize:vertical;"></textarea>
        </div>

        <!-- Tlačítko generovat -->
        <button id="btn-generate-lab" class="btn btn-primary" style="background:linear-gradient(135deg,#10b981,#06b6d4);border:none;box-shadow:0 4px 14px rgba(16,185,129,.35);width:100%;padding:14px;font-size:15px;font-weight:800;">
          ✨ Vygenerovat praktické cvičení (AI)
        </button>
      </div>

      <!-- ═══ VÝSTUP ═══════════════════════════════════════════════════════════ -->
      <div id="lab-output-container" class="hidden"></div>
    `;

    // ── Event: Generování ──────────────────────────────────────────────────────
    content.querySelector("#btn-generate-lab").addEventListener("click", async () => {
      const topic = content.querySelector("#lab-topic").value.trim();
      const labStyle = content.querySelector("#lab-style").value;
      const subject = content.querySelector("#lab-subject").value.trim() || "POS";
      const environment = content.querySelector("#lab-env").value;
      const teamSize = content.querySelector("#lab-team").value;
      const difficulty = content.querySelector("#lab-difficulty").value;
      const taskCount = parseInt(content.querySelector("#lab-task-count").value, 10);
      const timeLimit = content.querySelector("#lab-time").value.trim();
      const teacherNote = content.querySelector("#lab-teacher-note").value.trim();
      const bloomLevels = [...content.querySelectorAll(".bloom-cb:checked")].map(cb => cb.value);

      if (!topic) { alert("Vyplňte téma praktického cvičení."); return; }

      const btn = content.querySelector("#btn-generate-lab");
      const container = content.querySelector("#lab-output-container");
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner" style="width:16px;height:16px;margin-right:8px;"></span> Generuji cvičení (AI)…`;
      container.className = "hidden";

      try {
        // Import modulů jednou (ne při každém toggle)
        const [
          { generateLabAssignmentWithAI },
          { exportLabToDocx, printLabAssignment },
          { buildSetupScript, buildCheckScript, downloadBashScript, isLinuxEnvironment }
        ] = await Promise.all([
          import("../config/GeminiService.js"),
          import("../utils/DocxLabExport.js"),
          import("../utils/BashScriptExport.js")
        ]);

        const labData = await generateLabAssignmentWithAI({
          topic, subject, environment, teamSize, labStyle,
          taskCount, difficulty, timeLimit, bloomLevels, teacherNote
        });

        const isLinux = isLinuxEnvironment(environment);

        // Lokální stav přepínačů (přepínání BEZ opětovného AI volání)
        const currentOptions = {
          showScreenshots: true,
          showSolution: false,
          bwMode: false,
          cleanTextMode: false
        };

        // ── Funkce: Vykreslení náhledu ──────────────────────────────────────
        const renderPreviewCard = () => {
          const { showScreenshots = true, showSolution = false, bwMode = false, cleanTextMode = false } = currentOptions;
          const totalPoints = (labData.scoring || []).reduce((s, x) => s + (x.points || 0), 0);

          container.className = "slide-up mb-6";
          container.innerHTML = `
            <!-- ═══ KARTA B: VÝSTUP – Protokol ═════════════════════════════════ -->
            <div class="card mb-4" style="border:1px solid rgba(37,99,235,.25);">

              <!-- Header s titulem a badges -->
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                    <span class="badge badge-success">✓ Vygenerováno</span>
                    <span class="badge" style="background:rgba(37,99,235,.12);color:#2563eb;">${esc(labData.labStyle === "scenario" ? "🏢 Scénář" : labData.labStyle === "troubleshooting" ? "🔍 Diagnostika" : "🛠️ Hands-on")}</span>
                    <span class="badge" style="background:rgba(168,85,247,.12);color:#7c3aed;">${esc(labData.difficulty === "easy" ? "🟢 Základní" : labData.difficulty === "advanced" ? "🔴 Pokročilá" : "🟡 Střední")}</span>
                    ${labData.estimatedTime ? `<span class="badge" style="background:rgba(245,158,11,.12);color:#d97706;">⏱️ ${esc(labData.estimatedTime)}</span>` : ""}
                  </div>
                  <h3 style="font-size:18px;font-weight:900;color:var(--c-text);">${esc(labData.title)}</h3>
                  <div style="font-size:12px;color:var(--c-text-muted);margin-top:2px;">${esc(labData.subject)} · ${esc(labData.environment)} · ${esc(labData.teamFormat)} · ${totalPoints} bodů</div>
                </div>
              </div>

              <!-- Akční tlačítka: Export -->
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--c-border);">
                <button id="btn-export-docx" class="btn btn-primary btn-sm" style="background:#2563eb;border:none;">📄 DOCX (Word)</button>
                <button id="btn-print-pdf" class="btn btn-secondary btn-sm">🖨️ PDF / Tisk</button>
                <button id="btn-lab-classroom" class="btn btn-sm" style="background:#00832d;color:#fff;border:none;font-weight:700;">🎓 Google Classroom</button>
                ${isLinux ? `
                  <span style="width:1px;background:var(--c-border);margin:0 4px;"></span>
                  <button id="btn-dl-setup" class="btn btn-sm" style="background:#0f172a;color:#38bdf8;border:1px solid #334155;">📜 setup.sh</button>
                  <button id="btn-dl-check" class="btn btn-sm" style="background:#065f46;color:#34d399;border:1px solid #059669;">✅ check.sh</button>
                  <button id="btn-view-scripts" class="btn btn-outline btn-sm">👁️ Kód skriptů</button>
                ` : ""}
              </div>

              <!-- Přepínače zobrazení (post-generation, bez AI) -->
              <div style="display:flex;gap:18px;flex-wrap:wrap;background:var(--c-surface);border:1px solid var(--c-border);padding:10px 14px;border-radius:var(--r-lg);margin-bottom:18px;align-items:center;">
                <span style="font-size:11px;font-weight:800;color:var(--c-text-muted);text-transform:uppercase;">Zobrazení:</span>
                <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
                  <input type="checkbox" id="toggle-screenshots" ${currentOptions?.showScreenshots ? "checked" : ""}>
                  <span>📷 Screenshot boxy</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;color:var(--c-primary);font-weight:700;">
                  <input type="checkbox" id="toggle-solution" ${currentOptions?.showSolution ? "checked" : ""}>
                  <span>🔑 Vzorové řešení</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;color:var(--c-text-muted);">
                  <input type="checkbox" id="toggle-bw" ${currentOptions?.bwMode ? "checked" : ""}>
                  <span>🖨️ Černobílý tisk</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;color:var(--c-text-muted);">
                  <input type="checkbox" id="toggle-clean-text" ${currentOptions?.cleanTextMode ? "checked" : ""}>
                  <span>📝 Čistý textový mód</span>
                </label>
              </div>

              <!-- ── Náhled dokumentu ──────────────────────────────────────────── -->
              <div style="background:${bwMode ? "#ffffff" : "var(--c-surface-2)"};color:${bwMode ? "#000" : "var(--c-text)"};border:1px solid var(--c-border);border-radius:var(--r-xl);padding:24px;font-size:13px;">

                <!-- Hlavička -->
                <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:${bwMode ? "#000" : "var(--c-primary)"};letter-spacing:.08em;">
                  VOŠ a SPŠE Františka Křižíka &bull; Laboratorní protokol
                </div>
                <h2 style="font-size:20px;font-weight:900;margin:6px 0 16px 0;color:${bwMode ? "#000" : "var(--c-text)"};">${esc(labData.title)}</h2>

                <!-- Meta info -->
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:${bwMode ? "#fff" : "var(--c-surface)"};padding:12px;border-radius:var(--r-md);border:1px solid #cbd5e1;margin-bottom:20px;font-size:12px;">
                  <div><strong>Předmět:</strong> ${esc(labData.subject)}</div>
                  <div><strong>Prostředí:</strong> ${esc(labData.environment)}</div>
                  <div><strong>Formát:</strong> ${esc(labData.teamFormat)}</div>
                  <div><strong>Datum / Jméno:</strong> ___________________</div>
                  ${labData.estimatedTime ? `<div><strong>Čas na vypracování:</strong> ${esc(labData.estimatedTime)}</div>` : ""}
                  <div><strong>Celkem bodů:</strong> ${totalPoints}</div>
                </div>

                <!-- 1. Cíle -->
                <h4 style="font-size:14px;font-weight:800;margin-bottom:6px;color:${bwMode ? "#000" : "var(--c-primary)"};">1. Cíle cvičení</h4>
                <ul style="padding-left:20px;margin-bottom:16px;">
                  ${(labData.objectives || []).map(o => `<li>${esc(o)}</li>`).join("")}
                </ul>

                <!-- 2. Předpoklady -->
                <h4 style="font-size:14px;font-weight:800;margin-bottom:6px;color:${bwMode ? "#000" : "var(--c-primary)"};">2. Požadované prostředí</h4>
                <ul style="padding-left:20px;margin-bottom:16px;">
                  ${(labData.prerequisites || []).map(p => `<li>${esc(p)}</li>`).join("")}
                </ul>

                <!-- 3. Úkoly -->
                <h4 style="font-size:14px;font-weight:800;margin-bottom:10px;color:${bwMode ? "#000" : "var(--c-primary)"};">3. Úkoly a dokumentace</h4>
                <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:20px;">
                  ${(labData.tasks || []).map(t => `
                    <div style="border:1px solid ${bwMode ? "#999" : "#cbd5e1"};border-radius:var(--r-lg);padding:14px;background:${bwMode ? "#fff" : "var(--c-surface)"};">
                      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                        <span style="background:${bwMode ? "#000" : "var(--c-primary)"};color:#fff;font-size:11px;font-weight:800;padding:2px 8px;border-radius:4px;">Úkol ${t.step}</span>
                        <span style="font-weight:800;color:${bwMode ? "#000" : "var(--c-text)"};">${esc(t.title)}</span>
                      </div>
                      <div style="color:${bwMode ? "#333" : "var(--c-text-muted)"};line-height:1.6;">${esc(t.instruction)}</div>
                      ${t.commandHint ? `<div style="background:${bwMode ? "#f1f5f9" : "#0f172a"};color:${bwMode ? "#000" : "#38bdf8"};border:${bwMode ? "1px solid #cbd5e1" : "none"};padding:6px 10px;border-radius:4px;margin-top:8px;font-size:11px;font-family:monospace;">💻 ${esc(t.commandHint)}</div>` : ""}
                      ${showScreenshots && t.screenshotPrompt !== false ? `
                        <div style="border:1.5px dashed ${bwMode ? "#999" : "#94a3b8"};border-radius:var(--r-md);padding:12px;text-align:center;color:#475569;font-size:11px;margin-top:10px;background:#fff;">
                          📷 Sem vložte screenshot: <em>${esc(t.screenshotPrompt || "výstup z terminálu")}</em>
                        </div>
                      ` : ""}
                      ${showSolution && t.teacherSolution ? `
                        <div style="background:${bwMode ? "#f8f8f8" : "rgba(16,185,129,.1)"};border:1.5px solid ${bwMode ? "#000" : "rgba(16,185,129,.4)"};padding:10px;border-radius:var(--r-md);margin-top:10px;font-size:12px;color:${bwMode ? "#000" : "#059669"};">
                          🔑 <strong>VZOROVÉ ŘEŠENÍ:</strong><br>${esc(t.teacherSolution)}
                        </div>
                      ` : ""}
                    </div>
                  `).join("")}
                </div>

                <!-- 4. Hodnocení -->
                <h4 style="font-size:14px;font-weight:800;margin-bottom:6px;color:${bwMode ? "#000" : "var(--c-primary)"};">4. Bodové hodnocení</h4>
                <table class="admin-table" style="font-size:12px;">
                  <thead><tr><th>Část</th><th style="width:100px;text-align:center;">Max. bodů</th></tr></thead>
                  <tbody>
                    ${(labData.scoring || []).map(s => `<tr><td>${esc(s.task)}</td><td style="text-align:center;font-weight:700;">${s.points} b.</td></tr>`).join("")}
                    <tr style="font-weight:900;border-top:2px solid var(--c-border);"><td>Celkem</td><td style="text-align:center;">${totalPoints} b.</td></tr>
                  </tbody>
                </table>
              </div>
            </div>

            ${isLinux ? `
            <!-- ═══ KARTA C: LINUX LAB AUTOMATION ════════════════════════════════ -->
            <div class="card mb-4" style="border:1px solid rgba(56,189,248,.25);background:linear-gradient(135deg,rgba(15,23,42,.03),rgba(56,189,248,.04));">
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
                <div style="width:40px;height:40px;border-radius:10px;background:#0f172a;display:flex;align-items:center;justify-content:center;font-size:18px;color:#38bdf8;flex-shrink:0;">🐧</div>
                <div>
                  <h3 style="font-size:16px;font-weight:800;color:var(--c-text);margin-bottom:2px;">Linux Lab Automation</h3>
                  <p style="font-size:11px;color:var(--c-text-muted);">Automaticky vygenerované skripty pro přípravu a hodnocení cvičení</p>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;" class="ai-form-grid">
                <!-- setup.sh náhled -->
                <div style="background:#0f172a;border-radius:var(--r-lg);padding:14px;overflow:hidden;">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:#38bdf8;font-size:12px;font-weight:800;">📜 setup.sh</span>
                    <button id="btn-dl-setup-2" class="btn btn-sm" style="background:transparent;color:#38bdf8;border:1px solid #334155;font-size:11px;padding:3px 10px;">⬇️ Stáhnout</button>
                  </div>
                  <pre style="color:#94a3b8;font-size:10px;line-height:1.5;overflow-x:auto;max-height:160px;margin:0;white-space:pre;"><code id="preview-setup"></code></pre>
                </div>
                <!-- check.sh náhled -->
                <div style="background:#0f172a;border-radius:var(--r-lg);padding:14px;overflow:hidden;">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:#34d399;font-size:12px;font-weight:800;">✅ check.sh (Autograder)</span>
                    <button id="btn-dl-check-2" class="btn btn-sm" style="background:transparent;color:#34d399;border:1px solid #059669;font-size:11px;padding:3px 10px;">⬇️ Stáhnout</button>
                  </div>
                  <pre style="color:#94a3b8;font-size:10px;line-height:1.5;overflow-x:auto;max-height:160px;margin:0;white-space:pre;"><code id="preview-check"></code></pre>
                </div>
              </div>

              <div style="margin-top:12px;padding:10px 14px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.25);border-radius:var(--r-md);font-size:11px;color:#d97706;">
                <strong>💡 Použití:</strong> Zkopírujte oba skripty na server studenta. Spusťte <code>sudo ./setup.sh</code> před cvičením, student po dokončení spustí <code>sudo ./check.sh</code> pro automatické hodnocení.
              </div>
            </div>
            ` : ""}
          `;

          // ── Bind toggle checkboxes ──────────────────────────────────────────
          container.querySelector("#toggle-screenshots")?.addEventListener("change", (e) => {
            currentOptions.showScreenshots = e.target.checked;
            renderPreviewCard();
          });
          container.querySelector("#toggle-solution")?.addEventListener("change", (e) => {
            currentOptions.showSolution = e.target.checked;
            renderPreviewCard();
          });
          container.querySelector("#toggle-bw")?.addEventListener("change", (e) => {
            currentOptions.bwMode = e.target.checked;
            renderPreviewCard();
          });
          container.querySelector("#toggle-clean-text")?.addEventListener("change", (e) => {
            currentOptions.cleanTextMode = e.target.checked;
            renderPreviewCard();
          });

          // ── Bind export buttons ─────────────────────────────────────────────
          container.querySelector("#btn-export-docx")?.addEventListener("click", () => exportLabToDocx(labData, currentOptions));
          container.querySelector("#btn-print-pdf")?.addEventListener("click", () => printLabAssignment(labData, currentOptions));
            container.querySelector("#btn-lab-classroom")?.addEventListener("click", async () => {
              const { openClassroomModal } = await import("../utils/ClassroomExport.js");
              openClassroomModal({ title: labData.title, subject: labData.subject || "POS", isLab: true });
            });

          // ── Bind Linux script buttons (pokud existují) ──────────────────────
          if (isLinux) {
            const setupCode = buildSetupScript(labData);
            const checkCode = buildCheckScript(labData);

            // Náhledy kódu
            const preSetup = container.querySelector("#preview-setup");
            const preCheck = container.querySelector("#preview-check");
            if (preSetup) preSetup.textContent = setupCode.substring(0, 600) + (setupCode.length > 600 ? "\n# …(zkráceno)…" : "");
            if (preCheck) preCheck.textContent = checkCode.substring(0, 600) + (checkCode.length > 600 ? "\n# …(zkráceno)…" : "");

            // Stahování z hlavní sekce
            container.querySelector("#btn-dl-setup")?.addEventListener("click", () => downloadBashScript("setup.sh", setupCode));
            container.querySelector("#btn-dl-check")?.addEventListener("click", () => downloadBashScript("check.sh", checkCode));

            // Stahování z Linux automation karty
            container.querySelector("#btn-dl-setup-2")?.addEventListener("click", () => downloadBashScript("setup.sh", setupCode));
            container.querySelector("#btn-dl-check-2")?.addEventListener("click", () => downloadBashScript("check.sh", checkCode));

            // Náhled skriptů – modal
            container.querySelector("#btn-view-scripts")?.addEventListener("click", () => {
              const modal = document.createElement("div");
              modal.className = "modal-overlay open";
              modal.innerHTML = `
                <div class="modal-box" style="max-width:850px;max-height:90vh;overflow-y:auto;">
                  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--c-border);padding-bottom:12px;margin-bottom:16px;">
                    <h3 style="font-size:18px;font-weight:900;">🐧 Linux Automatizační Skripty</h3>
                    <button id="scripts-close" class="btn btn-ghost btn-sm">✕</button>
                  </div>
                  <h4 style="font-size:14px;font-weight:800;color:#38bdf8;margin-bottom:6px;">setup.sh</h4>
                  <pre style="background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;font-size:11px;overflow-x:auto;max-height:250px;"><code>${escapeHtml(setupCode)}</code></pre>
                  <h4 style="font-size:14px;font-weight:800;color:#34d399;margin-top:16px;margin-bottom:6px;">check.sh (Autograder)</h4>
                  <pre style="background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;font-size:11px;overflow-x:auto;max-height:250px;"><code>${escapeHtml(checkCode)}</code></pre>
                  <div class="mt-6 flex justify-end"><button id="scripts-close-2" class="btn btn-secondary">Zavřít</button></div>
                </div>
              `;
              document.body.appendChild(modal);
              const close = () => { modal.classList.remove("open"); setTimeout(() => modal.remove(), 250); };
              modal.querySelector("#scripts-close").addEventListener("click", close);
              modal.querySelector("#scripts-close-2").addEventListener("click", close);
              modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
            });
          }
        };

        renderPreviewCard();

      } catch (err) {
        alert("Chyba při generování: " + err.message);
        console.error(err);
      } finally {
        btn.disabled = false;
        btn.innerHTML = `✨ Vygenerovat praktické cvičení (AI)`;
      }
    });
  }

  async _renderChatTab(content) {
    const [
      { extractTextFromDocument },
      { db, auth },
      { collection, getDocs, doc, setDoc, deleteDoc, updateDoc, getDoc, runTransaction, limit, query },
      { chatWithAssistantWithFallback, getActiveApiKey }
    ] = await Promise.all([
      import("../utils/DocumentReader.js"),
      import("../config/firebase.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js"),
      import("../config/GeminiService.js")
    ]);

    let sessionId = sessionStorage.getItem("chatSessionId");
    if (!sessionId) {
      sessionId = "chat_" + Date.now();
      sessionStorage.setItem("chatSessionId", sessionId);
    }

    content.innerHTML = `
      <div class="card" style="display:flex; flex-direction:column; height: 600px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <h3>💬 AI Asistent</h3>
          <button id="btn-clear-chat" class="btn btn-sm btn-outline btn-danger">Vymazat historii</button>
        </div>
        <div style="margin-bottom:10px;">
           <label class="btn btn-sm btn-outline">
             📄 Nahrát kontext (PDF/DOCX/JSON)
             <input type="file" id="chat-file-input" accept=".pdf,.docx,.json,.txt" style="display:none;">
           </label>
           <span id="chat-file-status" style="font-size:12px; margin-left:10px;"></span>
        </div>
        <div id="chat-messages" style="flex:1; overflow-y:auto; border:1px solid var(--c-border); padding:10px; margin-bottom:10px; border-radius:8px; display:flex; flex-direction:column; gap:10px; background:var(--c-surface-2);">
        </div>
        <div style="display:flex; gap:10px;">
          <input type="text" id="chat-input" class="form-input" style="flex:1;" placeholder="Zeptej se na cokoliv (např. Vytvoř test na téma Ochrana dat)...">
          <button id="btn-send-chat" class="btn btn-primary">Odeslat</button>
        </div>
      </div>
    `;

    const msgsDiv = content.querySelector("#chat-messages");
    const input = content.querySelector("#chat-input");
    const sendBtn = content.querySelector("#btn-send-chat");
    const fileInput = content.querySelector("#chat-file-input");
    const fileStatus = content.querySelector("#chat-file-status");
    
    let contextText = null;

    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      fileStatus.textContent = "Načítám...";
      try {
        contextText = await extractTextFromDocument(file);
        fileStatus.textContent = "✓ Načteno (" + contextText.length + " znaků)";
      } catch (err) {
        fileStatus.textContent = "Chyba načítání";
        console.error(err);
      }
    });

    const addMessage = (text, isUser, skipScroll = false) => {
      const d = document.createElement("div");
      d.style.padding = "10px 14px";
      d.style.borderRadius = "14px";
      d.style.maxWidth = "80%";
      d.style.alignSelf = isUser ? "flex-end" : "flex-start";
      d.style.background = isUser ? "linear-gradient(135deg,#4f46e5,#7c3aed)" : "var(--c-surface)";
      d.style.color = isUser ? "#fff" : "var(--c-text)";
      d.style.border = isUser ? "none" : "1px solid var(--c-border)";
      d.style.boxShadow = "0 2px 5px rgba(0,0,0,0.05)";
      d.style.fontSize = "14px";
      const escapeHtml = (unsafe) => (unsafe||"").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
      d.innerHTML = escapeHtml(String(text || "")).replace(/\n/g, "<br>");
      msgsDiv.appendChild(d);
      if (!skipScroll) msgsDiv.scrollTop = msgsDiv.scrollHeight;
    };

    const chatbotTools = [
      { name: "list_tests", description: "Vrátí seznam existujících testů (ID, titulek, předmět, stav)." },
      { name: "get_test", description: "Vrátí detail testu.", parameters: { type: "OBJECT", properties: { testId: { type: "STRING" } }, required: ["testId"] } },
      { name: "create_test", description: "Vytvoří nový test a vrátí jeho ID.", parameters: { type: "OBJECT", properties: { title: { type: "STRING" }, subject: { type: "STRING" }, timeLimit: { type: "INTEGER" }, maxAttempts: { type: "INTEGER" } }, required: ["title", "subject"] } },
      { name: "update_test", description: "Upraví hlavičku testu.", parameters: { type: "OBJECT", properties: { testId: { type: "STRING" }, title: { type: "STRING" }, subject: { type: "STRING" }, isActive: { type: "BOOLEAN" } }, required: ["testId"] } },
      { name: "delete_test", description: "Smaže test.", parameters: { type: "OBJECT", properties: { testId: { type: "STRING" } }, required: ["testId"] } },
      { name: "add_question", description: "Přidá otázku se 4 možnostmi.", parameters: { type: "OBJECT", properties: { testId: { type: "STRING" }, cat: { type: "STRING" }, q: { type: "STRING" }, opts: { type: "ARRAY", items: { type: "STRING" } }, a: { type: "INTEGER" }, exp: { type: "STRING" } }, required: ["testId", "cat", "q", "opts", "a", "exp"] } }
    ];

    let history = [];

    // Načíst historii chatu
    const loadHistory = async () => {
      try {
        if (!auth.currentUser) return;
        const chatDoc = await getDoc(doc(db, "admins", auth.currentUser.uid, "chats", sessionId));
        if (chatDoc.exists()) {
          history = chatDoc.data().messages || [];
          // Zobrazit historii v UI
          for(const msg of history) {
            if(msg.role === "user") {
              const txt = msg.parts?.[0]?.text;
              if (txt && !txt.startsWith("Systémový kontext")) addMessage(txt, true, true);
            } else if (msg.role === "model") {
              const txt = msg.parts?.[0]?.text;
              if (txt) addMessage(txt, false, true);
            }
          }
          msgsDiv.scrollTop = msgsDiv.scrollHeight;
        }
      } catch(e) { console.error("Chyba při načítání historie:", e); }
    };
    loadHistory();

    content.querySelector("#btn-clear-chat").addEventListener("click", async () => {
      if(!confirm("Opravdu vymazat historii s tímto asistentem?")) return;
      msgsDiv.innerHTML = "";
      try {
        if(auth.currentUser) {
           await deleteDoc(doc(db, "admins", auth.currentUser.uid, "chats", sessionId));
        }
        sessionStorage.removeItem("chatSessionId");
        sessionId = "chat_" + Date.now();
        sessionStorage.setItem("chatSessionId", sessionId);
        history = [];
        addMessage("Historie chatu byla úspěšně smazána.", false);
      } catch(e) { 
        console.error(e);
        addMessage("Chyba při mazání historie.", false);
      }
    });

    sendBtn.addEventListener("click", async () => {
      const text = input.value.trim();
      if (!text) return;
      addMessage(text, true);
      input.value = "";
      sendBtn.disabled = true;
      sendBtn.innerHTML = "<span class='spinner'></span>";
      
      const apiKey = getActiveApiKey();
      if (!apiKey) {
        addMessage("Není nastaven Gemini API klíč. Zadejte jej v administraci AI.", false);
        sendBtn.disabled = false; sendBtn.innerHTML = "Odeslat";
        return;
      }

      if (contextText) {
        history.push({ role: "user", parts: [{ text: "Systémový kontext (dokument): " + contextText.slice(0, 500000) }] });
        history.push({ role: "model", parts: [{ text: "Rozumím. Mám k dispozici vložený dokument jako kontext." }] });
        contextText = null; fileStatus.textContent = ""; fileInput.value = "";
      }
      history.push({ role: "user", parts: [{ text }] });

      let finalResponse = "";
      try {
        const onToolCall = async (name, args = {}) => {
          if (name === "list_tests") {
            const testsSnap = await getDocs(query(collection(db, "tests"), limit(20)));
            return { tests: testsSnap.docs.map(d => ({ id: d.id, title: d.data().title, subject: d.data().subject })) };
          } else if (name === "get_test") {
            const tSnap = await getDoc(doc(db, "tests", args.testId));
            return tSnap.exists() ? tSnap.data() : { error: "Not found" };
          } else if (name === "create_test") {
            const newRef = doc(collection(db, "tests"));
            await setDoc(newRef, { title: args.title, subject: args.subject, timeLimit: args.timeLimit || 60, maxAttempts: args.maxAttempts || 3, isActive: false, questions: [], createdAt: new Date() });
            return { testId: newRef.id, status: "created" };
          } else if (name === "update_test") {
            const up = {};
            if (args.title) up.title = args.title;
            if (args.subject) up.subject = args.subject;
            if (typeof args.isActive === "boolean") up.isActive = args.isActive;
            await updateDoc(doc(db, "tests", args.testId), up);
            return { status: "updated" };
          } else if (name === "delete_test") {
            await deleteDoc(doc(db, "tests", args.testId));
            await deleteDoc(doc(db, "testAnswers", args.testId));
            return { status: "deleted" };
          } else if (name === "add_question") {
            const qId = "q_" + Date.now();
            await runTransaction(db, async (t) => {
              const testRef = doc(db, "tests", args.testId);
              const ansRef = doc(db, "testAnswers", args.testId);
              const snap = await t.get(testRef);
              const qList = snap.data().questions || [];
              qList.push({ id: qId, cat: args.cat, q: args.q, opts: args.opts });
              t.update(testRef, { questions: qList });
              
              const aSnap = await t.get(ansRef);
              let aList = aSnap.exists() ? aSnap.data().answers || [] : [];
              aList.push({ id: qId, a: args.a, exp: args.exp });
              t.set(ansRef, { answers: aList }, { merge: true });
            });
            return { status: "added", questionId: qId };
          } else {
            return { error: "Unknown tool: " + name };
          }
        };

        const result = await chatWithAssistantWithFallback({
          history,
          tools: chatbotTools,
          onToolCall,
          customApiKey: apiKey
        });

        history = result.updatedHistory;
        finalResponse = result.finalResponse || "Rozumím.";
      } catch (err) {
        finalResponse = "Chyba při komunikaci: " + err.message;
      }

      addMessage(finalResponse, false);

      // Save history
      try {
        if(auth.currentUser) {
          await setDoc(doc(db, "admins", auth.currentUser.uid, "chats", sessionId), { messages: history, lastUpdated: new Date() }, { merge: true });
        }
      } catch(e) {}

      sendBtn.disabled = false; sendBtn.innerHTML = "Odeslat";
    });

    input.addEventListener("keydown", (e) => {
      if(e.key === "Enter") sendBtn.click();
    });
  }

}
