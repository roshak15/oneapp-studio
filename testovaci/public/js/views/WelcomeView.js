// ============================================================
// WelcomeView.js – Uvítací obrazovka, Google login, výběr testu
// ============================================================

import { signInWithGoogle, getCurrentUser } from "../controllers/AuthController.js";
import { escapeHtml } from "../utils/stringUtils.js";
import { getActiveTests } from "../models/TestModel.js";
import { getRemainingAttempts } from "../models/UserModel.js";
import { generateNickname } from "../models/AttemptModel.js";

export class WelcomeView {
  constructor(container, onTestStart) {
    this._container = container;
    this._onTestStart = onTestStart; // (testId) => void
    this._tests = [];
  }

  async render() {
    const user = getCurrentUser();

    this._container.innerHTML = `
      <div class="slide-up">
        <!-- Hero -->
        <div class="welcome-hero">
          <div class="hero-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="1.8">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
          </div>
          <h1 style="font-size:28px;font-weight:900;color:var(--c-text);line-height:1.2;margin-bottom:10px;">
            Testovací portál<br><span style="color:var(--c-primary);">Škola Křižík</span>
          </h1>
          <p style="color:var(--c-text-muted);font-size:14px;line-height:1.7;">
            Přihlaste se školním Google účtem pro přístup k testům.<br>
            <strong>Vaše jméno není nikde uloženo</strong> – identifikace probíhá pouze přes anonymní ID.
          </p>
        </div>

        ${!user ? this._renderLoginSection() : this._renderTestsSection(user)}
      </div>
    `;

    if (!user) {
      this._container.querySelector("#btn-google-login")?.addEventListener("click", async () => {
        const btn = this._container.querySelector("#btn-google-login");
        btn.disabled = true;
        btn.innerHTML = `<div class="spinner" style="width:20px;height:20px;border-width:2px;"></div> Přihlašování...`;
        try {
          await signInWithGoogle();
        } catch (err) {
          console.error("Login error:", err);
          btn.disabled = false;
          btn.innerHTML = this._googleBtnContent();
          this._showError(err.message || "Přihlášení selhalo. Zkontrolujte, zda používáte e-mail @skolakrizik.cz");
        }
      });
    } else {
      await this._loadTests(user);
    }
  }

  _renderLoginSection() {
    return `
      <div class="card" style="max-width:440px;margin:0 auto;">
        <h2 style="font-size:18px;font-weight:800;margin-bottom:6px;">Přihlásit se</h2>
        <p style="font-size:13px;color:var(--c-text-muted);margin-bottom:24px;">
          Použijte svůj školní účet <strong>@skolakrizik.cz</strong>
        </p>
        <button id="btn-google-login" class="btn btn-google btn-full btn-lg">
          ${this._googleBtnContent()}
        </button>
        <div id="login-error" class="hidden alert alert-danger mt-4" style="font-size:12px;"></div>
        <hr class="divider">
        <div class="alert alert-info" style="font-size:12px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/>
          </svg>
          <div>
            <strong>Pseudoanonymita:</strong> Systém ukládá pouze vaše anonymní ID (UID), nikdy jméno ani e-mail.
            Výsledkový list obsahuje zkrácené ID místo jména.
          </div>
        </div>
      </div>
    `;
  }

  _renderTestsSection(user) {
    return `
      <div style="max-width:600px;margin:0 auto;">
        <!-- Přihlášen jako -->
        <div class="card card-sm flex items-center justify-between gap-3 mb-4" style="background:var(--c-primary-light);border-color:var(--c-primary-border);">
          <div class="flex items-center gap-3">
            <div style="width:36px;height:36px;border-radius:50%;background:var(--c-primary);display:flex;align-items:center;justify-content:center;color:white;font-weight:800;font-size:14px;flex-shrink:0;">
              ${user.email?.[0]?.toUpperCase() || "?"}
            </div>
            <div>
              <div style="font-size:11px;font-weight:700;color:var(--c-primary);text-transform:uppercase;letter-spacing:.04em;">Přihlášen jako: <strong>${generateNickname(user.uid)}</strong></div>
              <div style="font-size:12px;font-weight:700;color:var(--c-text);">Moje ID: <span class="mono copy-student-uid" style="cursor:pointer;background:var(--c-surface-2);padding:2px 6px;border-radius:4px;" title="Klikni pro zkopírování celého ID">${user.uid} 📋</span></div>
            </div>
          </div>
          <button id="btn-logout" class="btn btn-ghost btn-sm">Odhlásit</button>
        </div>

        <div class="alert alert-warning mb-4" style="font-size:12px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
          </svg>
          <div>
            <strong>Systém ochrany integrity:</strong> Před spuštěním testu si na telefonu <strong>ZAPNĚTE REŽIM NERUŠIT (Do Not Disturb)</strong>. Jakékoliv opuštění stránky, přepnutí záložky nebo Asistent způsobí diskvalifikaci se známkou <strong>5 (Nedostatečně)</strong>.
          </div>
        </div>

        <h2 style="font-size:16px;font-weight:800;margin-bottom:12px;">Dostupné testy</h2>
        <div id="tests-list">
          <div class="loading-screen" style="min-height:120px;">
            <div class="spinner"></div>
            <span>Načítání testů...</span>
          </div>
        </div>
      </div>
    `;
  }

  async _loadTests(user) {
    try {
      this._tests = await getActiveTests();
      const container = this._container.querySelector("#tests-list");
      if (!container) return;

      // Pokud student přišel přes přesný odkaz/QR kód pro konkrétní test (?test=ID_TESTU)
      const urlParams = new URLSearchParams(window.location.search);
      const targetTestId = urlParams.get("test");
      if (targetTestId) {
        const filtered = this._tests.filter(t => t.id === targetTestId);
        if (filtered.length > 0) {
          this._tests = filtered;
        }
      }

      if (this._tests.length === 0) {
        container.innerHTML = `
          <div class="alert alert-info">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/>
            </svg>
            <span>Momentálně nejsou k dispozici žádné aktivní testy.</span>
          </div>
        `;
        return;
      }

      // Načti zbývající pokusy pro každý test
      const cards = await Promise.all(this._tests.map(async (test) => {
        const remaining = await getRemainingAttempts(user.uid, test.id, test.maxAttempts ?? 3);
        return { test, remaining };
      }));

      container.innerHTML = cards.map(({ test, remaining }) => `
        <div class="test-select-card ${remaining <= 0 ? 'locked' : ''}" 
             data-test-id="${test.id}" 
             style="margin-bottom:10px;">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div style="font-size:11px;font-weight:700;color:var(--c-primary);text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px;">
                ${test.subject || "Test"}
              </div>
              <h3 style="font-size:15px;font-weight:800;color:var(--c-text);margin-bottom:6px;">${test.title}</h3>
              ${test.description ? `<p style="font-size:12px;color:var(--c-text-muted);">${test.description}</p>` : ""}
            </div>
            <span class="badge ${remaining > 0 ? 'badge-indigo' : 'badge-danger'}" style="flex-shrink:0;margin-top:2px;">
              ${remaining}/${test.maxAttempts ?? 3} pokusů
            </span>
          </div>
          <div class="flex gap-2 mt-4" style="flex-wrap:wrap;">
            ${test.questions?.length ? `<span class="badge badge-slate">${test.questions.length} otázek</span>` : ""}
            ${test.timeLimit ? `<span class="badge badge-slate">⏱ ${test.timeLimit} min</span>` : `<span class="badge badge-slate">Bez limitu</span>`}
            ${remaining <= 0 ? `<span class="badge badge-danger">Zamčeno – kontaktuj učitele</span>` : ""}
          </div>
        </div>
      `).join("");

      // Event listeners
      container.querySelectorAll(".test-select-card:not(.locked)").forEach(card => {
        card.addEventListener("click", () => {
          const testId = card.dataset.testId;
          this._onTestStart(testId);
        });
      });

    } catch (err) {
      console.error(err);
      const container = this._container.querySelector("#tests-list");
      if (container) {
        container.innerHTML = `<div class="alert alert-danger">Chyba při načítání testů: ${escapeHtml(err.message)}</div>`;
      }
    }

    // Copy student UID
    this._container.querySelector(".copy-student-uid")?.addEventListener("click", () => {
      navigator.clipboard.writeText(user.uid);
      alert("Vaše ID bylo zkopírováno do schránky!");
    });

    // Logout
    this._container.querySelector("#btn-logout")?.addEventListener("click", async () => {
      const { logOut } = await import("../controllers/AuthController.js");
      await logOut();
    });
  }

  _googleBtnContent() {
    return `
      <svg width="18" height="18" viewBox="0 0 48 48">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
      Přihlásit se školním účtem
    `;
  }

  _showError(msg) {
    const el = this._container.querySelector("#login-error");
    if (el) { el.textContent = msg; el.classList.remove("hidden"); }
  }
}
