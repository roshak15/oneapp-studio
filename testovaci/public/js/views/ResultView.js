// ============================================================
// ResultView.js – Výsledkový list, PDF export, přehled odpovědí
// ============================================================

import { downloadResultPdf } from "../utils/PdfExport.js";
import { escapeHtml } from "../utils/stringUtils.js";
import { shortUid, formatDuration } from "../models/AttemptModel.js";
import { getAttempt } from "../models/AttemptModel.js";
import { getTest } from "../models/TestModel.js";
import { getCurrentUser } from "../controllers/AuthController.js";

export class ResultView {
  constructor(container) {
    this._container = container;
  }

  /**
   * Render výsledků přímo z objektu (po dokončení testu)
   * @param {Object} result – z QuizController.onFinished
   */
  renderFromResult(result) {
    this._render(result, result.test);
  }

  /**
   * Render výsledků z Firestore (z historie)
   * @param {string} attemptId
   */
  async renderFromAttemptId(attemptId) {
    this._container.innerHTML = `<div class="loading-screen"><div class="spinner"></div><span>Načítání výsledků...</span></div>`;
    try {
      const attempt = await getAttempt(attemptId);
      if (!attempt) throw new Error("Pokus nenalezen");
      const test = await getTest(attempt.testId);
      this._render(attempt, test);
    } catch (err) {
      this._container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  // ───────────────────────────────────────────────────────
  _render(attempt, test) {
    const user = getCurrentUser();
    const cheated = attempt.cheated;
    const grade = attempt.grade ?? 5;

    const gradeLabels = { 1: "Výborně", 2: "Chvalitebně", 3: "Dobře", 4: "Dostatečně", 5: "Nedostatečně" };
    const gradeColors = {
      1: "#ecfdf5", 2: "#f0fdfa", 3: "#fffbeb", 4: "#fff7ed", 5: "#fef2f2"
    };
    const gradeTextColors = {
      1: "#065f46", 2: "#134e4a", 3: "#92400e", 4: "#9a3412", 5: "#991b1b"
    };

    const scale = test?.gradingScale ?? { 1: 91, 2: 75, 3: 58, 4: 41 };

    this._container.innerHTML = `
      <div class="slide-up ${cheated ? 'glitch-bg' : ''}" style="max-width:700px;margin:0 auto;">
        <div class="card" style="position:relative;overflow:hidden;${cheated ? 'border-color:#ef4444;' : ''}">
          
          ${cheated ? `<div style="position:absolute;inset:0;background:rgba(127,29,29,.08);pointer-events:none;"></div>` : ""}

          <!-- Záhlaví -->
          <div style="text-align:center;padding-bottom:24px;border-bottom:1px solid var(--c-border);margin-bottom:24px;">
            <span class="badge ${cheated ? 'badge-danger' : 'badge-success'}" style="margin-bottom:12px;">
              ${cheated ? "⛔ Diskvalifikace" : "✓ Dokončeno"}
            </span>
            <h2 style="font-size:26px;font-weight:900;letter-spacing:-.02em;color:${cheated ? '#ef4444' : 'var(--c-text)'};${cheated ? 'animation:glitch 1s linear infinite;' : ''}">
              ${cheated ? "DISKVALIFIKACE" : "VÝSLEDKOVÁ LISTINA"}
            </h2>
            <p style="font-size:13px;color:var(--c-text-muted);margin-top:6px;">
              Test: <strong>${escapeHtml(test?.title || "–")}</strong>
            </p>
            <p style="font-size:12px;color:var(--c-text-subtle);margin-top:2px;">
              ID: <span class="mono">${shortUid(user?.uid || attempt.uid || "")}</span>
            </p>
          </div>

          <!-- Cheat zpráva -->
          ${cheated ? `
            <div class="alert alert-danger mb-6">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="flex-shrink:0;animation:ping-dot 1s infinite;">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
              </svg>
              <div>
                <strong style="font-size:14px;">DETEKCE PODVÁDĚNÍ</strong><br>
                <span style="font-size:12px;line-height:1.7;">
                  Detekované porušení: <strong>${escapeHtml(attempt.cheatReason || "Porušení pravidel testu")}</strong>.<br>
                  Váš pokus byl automaticky uzamčen, uložen a nahlášen administrátorovi.
                </span>
              </div>
            </div>
          ` : ""}

          <!-- Stats grid -->
          <div class="stats-grid mb-6">
            <div class="stat-card">
              <div class="stat-label">Dosažené body</div>
              <div class="stat-value">${attempt.score ?? 0} / ${attempt.maxScore ?? "–"}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Úspěšnost</div>
              <div class="stat-value">${attempt.percent ?? 0}%</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Uplynulý čas</div>
              <div class="stat-value mono" style="font-size:20px;">${formatDuration(attempt.duration)}</div>
            </div>
            <div class="stat-card" style="background:${gradeColors[grade]};border-color:transparent;">
              <div class="stat-label" style="color:${gradeTextColors[grade]};">Výsledná známka</div>
              <div class="stat-value" style="font-size:28px;color:${gradeTextColors[grade]};">${grade}</div>
              <div style="font-size:10px;font-weight:700;color:${gradeTextColors[grade]};margin-top:2px;">${gradeLabels[grade]}</div>
            </div>
          </div>

          <!-- Hodnotící stupnice -->
          <div style="background:var(--c-surface-2);border-radius:var(--r-xl);padding:16px;border:1px solid var(--c-border);margin-bottom:24px;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--c-text-muted);margin-bottom:10px;">
              Hodnotící stupnice
            </div>
            <div class="grade-scale">
              <div class="grade-scale-item grade-1">1<br><span style="font-size:9px;">≥${scale[1]}%</span></div>
              <div class="grade-scale-item grade-2">2<br><span style="font-size:9px;">≥${scale[2]}%</span></div>
              <div class="grade-scale-item grade-3">3<br><span style="font-size:9px;">≥${scale[3]}%</span></div>
              <div class="grade-scale-item grade-4">4<br><span style="font-size:9px;">≥${scale[4]}%</span></div>
              <div class="grade-scale-item grade-5">5<br><span style="font-size:9px;">&lt;${scale[4]}%</span></div>
            </div>
          </div>

          <!-- Akce -->
          <div class="flex gap-3 mb-8" style="flex-wrap:wrap;">
            <button id="btn-download-pdf" class="btn btn-primary flex-1" style="min-width:140px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              Stáhnout PDF
            </button>
            <button id="btn-share-classroom" class="btn btn-secondary flex-1" style="min-width:160px;background:rgba(34,197,94,.1);border-color:rgba(34,197,94,.3);color:#15803d;font-weight:700;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
              </svg>
              Odevzdat do Učebny (Classroom)
            </button>
            <button id="btn-send-email" class="btn btn-secondary flex-1" style="min-width:140px;background:rgba(56,189,248,.1);border-color:rgba(56,189,248,.3);color:#0369a1;font-weight:700;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
              </svg>
              Odeslat e-mailem
            </button>
            <button id="btn-back-welcome" class="btn btn-ghost flex-1" style="min-width:120px;">
              ← Zpět na testy
            </button>
          </div>

          <!-- Detailní rozbor -->
          ${!cheated && attempt.answers && test?.questions ? `
            <hr class="divider">
            <h3 style="font-size:16px;font-weight:800;margin-bottom:16px;display:flex;align-items:center;gap:8px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="var(--c-primary)" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              Detailní rozbor odpovědí
            </h3>
            <div style="border:1px solid var(--c-border);border-radius:var(--r-xl);overflow:hidden;">
              ${this._renderReview(attempt.answers, test.questions)}
            </div>
          ` : ""}
        </div>
      </div>
    `;

    // PDF download
    this._container.querySelector("#btn-download-pdf")?.addEventListener("click", () => {
      try {
        downloadResultPdf(attempt, test);
      } catch (err) {
        alert("Chyba při generování PDF: " + err.message);
      }
    });

    // Google Classroom share
    this._container.querySelector("#btn-share-classroom")?.addEventListener("click", () => {
      const shareUrl = encodeURIComponent(window.location.href);
      const title = encodeURIComponent(`Výsledkový protokol z testu: ${test?.title || "Test"}`);
      window.open(`https://classroom.google.com/share?url=${shareUrl}&title=${title}`, "_blank");
    });

    // Send via email (mailto link with prefilled subject and protocol body)
    this._container.querySelector("#btn-send-email")?.addEventListener("click", () => {
      const subject = encodeURIComponent(`Výsledek testu: ${test?.title || "Test"} (${attempt.percent ?? 0}%)`);
      const bodyText = 
        `Dobrý den,\n\n` +
        `posílám výsledek svého testu z portálu Škola Křižík:\n\n` +
        `• Test: ${test?.title || "-"}\n` +
        `• Student (ID): ${user?.uid || attempt.uid}\n` +
        `• Získané body: ${attempt.score ?? 0} / ${attempt.maxScore ?? "-"}\n` +
        `• Úspěšnost: ${attempt.percent ?? 0}%\n` +
        `• Známka: ${grade}\n` +
        `• Čas: ${formatDuration(attempt.duration)}\n\n` +
        `Odkaz na protocol: ${window.location.href}\n`;
      window.location.href = `mailto:?subject=${subject}&body=${encodeURIComponent(bodyText)}`;
    });

    // Back
    this._container.querySelector("#btn-back-welcome")?.addEventListener("click", () => {
      window.location.hash = "welcome";
    });
  }

  _renderReview(answers, questions) {
    return questions.map((q, i) => {
      const studentAns = answers[i];
      const isCorrect = studentAns === q.a;
      return `
        <div class="review-item ${isCorrect ? "correct" : "wrong"}">
          <div class="flex items-start justify-between gap-4 mb-3">
            <div>
              <span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--c-text-muted);">
                Otázka ${i + 1} — ${escapeHtml(q.cat || "")}
              </span>
              <h4 style="font-size:13px;font-weight:700;color:var(--c-text);margin-top:4px;line-height:1.5;">${escapeHtml(q.q)}</h4>
            </div>
            <span class="badge ${isCorrect ? "badge-success" : "badge-danger"}" style="flex-shrink:0;">
              ${isCorrect ? "✓ Správně" : "✗ Chyba"}
            </span>
          </div>

          <div style="font-size:12px;color:var(--c-text-muted);">
            <div style="margin-bottom:4px;">
              <strong>Vaše odpověď:</strong>
              <span style="color:${isCorrect ? "var(--c-success)" : "var(--c-danger)"};font-weight:600;">
                ${studentAns !== undefined ? escapeHtml(q.opts[studentAns]) : "Nezodpovězeno"}
              </span>
            </div>
            ${!isCorrect ? `
              <div style="margin-bottom:8px;">
                <strong>Správná odpověď:</strong>
                <span style="color:var(--c-success);font-weight:600;">${escapeHtml(q.opts[q.a])}</span>
              </div>
            ` : ""}
            ${q.exp ? `
              <div style="background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--r-md);padding:10px;margin-top:8px;font-style:italic;line-height:1.7;">
                <span style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--c-text-subtle);display:block;margin-bottom:4px;font-style:normal;">Vysvětlení</span>
                ${escapeHtml(q.exp)}
              </div>
            ` : ""}
          </div>
        </div>
      `;
    }).join("");
  }
}
