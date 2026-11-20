// ============================================================
// QuizView.js – Průběh testu (otázky, timer, progress, anti-cheat overlay)
// ============================================================

import { QuizController } from "../controllers/QuizController.js";
import { formatDuration } from "../models/AttemptModel.js";
import { AntiCheat } from "../utils/AntiCheat.js";

export class QuizView {
  constructor(container, onFinished) {
    this._container = container;
    this._onFinished = onFinished;  // (result) => void
    this._controller = null;
    this._selectedOption = null;
  }

  async loadAndRender(testId) {
    this._controller = new QuizController();

    try {
      const { test, remainingAttempts } = await this._controller.loadTest(testId);

      if (remainingAttempts <= 0) {
        this._renderError("Vyčerpaly jste všechny pokusy pro tento test. Kontaktujte učitele.");
        return;
      }

      this._renderReadyScreen(test, remainingAttempts);

    } catch (err) {
      this._renderError(err.message);
    }
  }

  _renderReadyScreen(test, remaining) {
    this._container.innerHTML = `
      <div class="slide-up" style="max-width:600px;margin:0 auto;">
        <div class="card">
          <!-- Hlavička testu -->
          <div style="text-align:center;margin-bottom:28px;">
            <span class="badge badge-indigo" style="margin-bottom:12px;">${test.subject || "Test"}</span>
            <h2 style="font-size:22px;font-weight:900;color:var(--c-text);margin-bottom:8px;">${test.title}</h2>
            ${test.description ? `<p style="font-size:13px;color:var(--c-text-muted);">${test.description}</p>` : ""}
          </div>

          <!-- Info badges -->
          <div class="flex gap-2 mb-6" style="flex-wrap:wrap;justify-content:center;">
            <span class="badge badge-slate">📝 ${test.questions?.length || 0} otázek</span>
            <span class="badge badge-slate">${test.timeLimit ? `⏱ ${test.timeLimit} min` : "⏱ Bez časového limitu"}</span>
            <span class="badge ${remaining > 1 ? 'badge-indigo' : 'badge-danger'}">
              🎯 Zbývá ${remaining} z ${test.maxAttempts ?? 3} pokusů
            </span>
          </div>

          <!-- Anti-cheat varování -->
          <div class="alert alert-warning mb-6">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 20 20" fill="currentColor" style="flex-shrink:0;margin-top:1px;">
              <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
            </svg>
            <div style="font-size:12px;line-height:1.7;">
              <strong>DŮLEŽITÉ UPOZORNĚNÍ PŘED SPUŠTĚNÍM:</strong><br>
              📱 <strong>Na telefonu si zapněte REŽIM NERUŠIT (Do Not Disturb)</strong> a neodpovídejte na notifikace.<br>
              ${AntiCheat.isMobile()
                ? "Jakékoli opuštění stránky, přepnutí aplikace, zobrazení Asistentu nebo kliknutí na notifikaci způsobí okamžitou diskvalifikaci."
                : "Spuštěním testu vstoupíte do fullscreen režimu. Ukončení fullscreenu nebo přepnutí záložky způsobí okamžitou diskvalifikaci."
              }<br>
              Výsledek bude <strong>automaticky uložen a nahlášen učiteli</strong>.
            </div>
          </div>

          <!-- Tlačítko start -->
          <button id="btn-start-quiz" class="btn btn-primary btn-full btn-lg">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 3l14 9-14 9V3z"/>
            </svg>
            Spustit test
          </button>
          <button id="btn-back-to-welcome" class="btn btn-ghost btn-full mt-2" style="font-size:13px;">← Zpět na výběr testu</button>
        </div>
      </div>
    `;

    this._container.querySelector("#btn-start-quiz").addEventListener("click", () => this._startQuiz());
    this._container.querySelector("#btn-back-to-welcome").addEventListener("click", () => {
      window.location.hash = "welcome";
    });
  }

  async _startQuiz() {
    // Setup callbacků controlleru
    this._controller.onQuestionChange = (q, idx, total) => this._renderQuestion(q, idx, total);
    this._controller.onTimerTick = (sec) => this._updateTimer(sec);
    this._controller.onCheatDetected = (reason) => this._onCheatDetected(reason);
    this._controller.onFinished = (result) => this._onFinished(result);

    try {
      this._renderQuizShell();
      await this._controller.start();
    } catch (err) {
      this._renderError(err.message);
    }
  }

  _renderQuizShell() {
    this._container.innerHTML = `
      <div style="max-width:700px;margin:0 auto;">
        <!-- Progress & Timer bar -->
        <div class="card card-sm flex items-center justify-between gap-4 mb-4" style="flex-wrap:wrap;">
          <div class="flex items-center gap-3" style="flex:1;min-width:180px;">
            <span style="font-size:10px;font-weight:700;color:var(--c-text-muted);text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;">Průběh</span>
            <div class="progress-bar-track" style="flex:1;">
              <div id="progress-fill" class="progress-bar-fill" style="width:0%"></div>
            </div>
            <span id="progress-text" style="font-size:11px;font-weight:700;color:var(--c-text-muted);white-space:nowrap;"></span>
          </div>
          <div class="flex items-center gap-2" style="background:var(--c-surface-2);padding:6px 12px;border-radius:var(--r-md);">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <span id="timer-display" class="mono" style="font-size:13px;font-weight:700;color:var(--c-text);">00:00</span>
          </div>
        </div>

        <!-- Question card -->
        <div id="question-card" class="card" style="position:relative;overflow:hidden;">
          <!-- Gradient top bar -->
          <div style="position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg,#4f46e5,#7c3aed);"></div>
          
          <div style="margin-top:8px;">
            <span id="q-category" class="badge badge-indigo mb-3"></span>
            <h3 id="q-text" style="font-size:17px;font-weight:800;color:var(--c-text);line-height:1.5;margin-bottom:20px;"></h3>
          </div>

          <div id="options-container" class="space-y-3"></div>

          <!-- Navigation -->
          <div class="flex items-center justify-between mt-6 pt-5" style="border-top:1px solid var(--c-border);">
            <div style="font-size:12px;color:var(--c-text-muted);font-weight:600;">
              Otázka <span id="q-num" style="color:var(--c-text);font-weight:800;"></span>
            </div>
            <button id="btn-next" class="btn btn-primary" disabled>
              <span id="btn-next-text">Potvrdit odpověď</span>
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;

    this._container.querySelector("#btn-next").addEventListener("click", () => this._onNext());
  }

  _renderQuestion(q, idx, total) {
    const pct = (idx / total) * 100;
    const el = (id) => this._container.querySelector(`#${id}`);

    const catEl = el("q-category");
    if (catEl) catEl.textContent = q.cat || "";

    const textEl = el("q-text");
    if (textEl) textEl.textContent = `${idx + 1}. ${q.q}`;

    const fillEl = el("progress-fill");
    if (fillEl) fillEl.style.width = `${pct}%`;

    const progTextEl = el("progress-text");
    if (progTextEl) progTextEl.textContent = `${idx + 1} / ${total}`;

    const numEl = el("q-num");
    if (numEl) numEl.textContent = `${idx + 1} z ${total}`;

    // Reset next button
    const nextBtn = el("btn-next");
    nextBtn.disabled = true;
    el("btn-next-text").textContent = idx === total - 1 ? "Odevzdat test" : "Potvrdit odpověď";

    // Render options
    const container = el("options-container");
    container.innerHTML = "";
    this._selectedOption = null;

    q.opts.forEach((opt, i) => {
      const label = document.createElement("div");
      label.className = "quiz-option";
      label.setAttribute("role", "radio");
      label.setAttribute("tabindex", "0");
      label.innerHTML = `
        <div class="radio-ring"><div class="radio-dot"></div></div>
        <span class="quiz-option-text">${opt}</span>
      `;
      label.addEventListener("click", () => this._selectOption(i, container, nextBtn));
      label.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this._selectOption(i, container, nextBtn);
        }
      });
      container.appendChild(label);
    });

    // Scroll to top on mobile
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  _selectOption(idx, container, nextBtn) {
    // Vizuální update
    container.querySelectorAll(".quiz-option").forEach((el, i) => {
      el.classList.toggle("selected", i === idx);
    });
    this._selectedOption = idx;
    this._controller.selectAnswer(idx);
    nextBtn.disabled = false;
  }

  _onNext() {
    this._controller.next();
  }

  _updateTimer(seconds) {
    const el = this._container.querySelector("#timer-display");
    if (el) el.textContent = formatDuration(seconds);
  }

  _onCheatDetected(reason) {
    // Vizuální feedback – přepne header indicator (v app.js)
    // View jenom zaznamená, controller udělá finish
    const card = this._container.querySelector("#question-card");
    if (card) {
      card.style.opacity = ".3";
      card.style.pointerEvents = "none";
    }
  }

  _renderError(msg) {
    this._container.innerHTML = `
      <div class="slide-up" style="max-width:500px;margin:0 auto;">
        <div class="alert alert-danger">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
          </svg>
          <div><strong>Chyba:</strong> ${msg}</div>
        </div>
        <button class="btn btn-secondary btn-full mt-4" onclick="window.location.hash='welcome'">← Zpět</button>
      </div>
    `;
  }
}
