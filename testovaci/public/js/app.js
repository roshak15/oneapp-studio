// ============================================================
// app.js – Hlavní vstupní bod aplikace (SPA orchestrátor)
// ============================================================

import { initAuth, getCurrentUser, getIsAdmin } from "./controllers/AuthController.js";
import { WelcomeView } from "./views/WelcomeView.js";
import { QuizView } from "./views/QuizView.js";
import { ResultView } from "./views/ResultView.js";
import { AdminView } from "./views/AdminView.js";
import { initTheme, toggleTheme } from "./utils/themeUtils.js";
initTheme();
document.addEventListener("DOMContentLoaded", () => {
  const themeToggleBtn = document.getElementById("theme-toggle");
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", toggleTheme);
  }
});


// Anti-iFrame Guard (Zabránění vložení aplikace do iFramu na cizí stránce)
if (window.self !== window.top) {
  try {
    window.top.location = window.self.location;
  } catch (e) {
    document.body.innerHTML = `
      <div style="padding:40px;text-align:center;font-family:sans-serif;background:#fee2e2;color:#991b1b;">
        <h2>⛔ Bezpečnostní upozornění</h2>
        <p>Tento testovací portál nelze zobrazovat uvnitř rámu (iframe) na cizích stránkách.</p>
      </div>`;
    throw new Error("Embedded in iframe");
  }
}

// ── DOM refs ──────────────────────────────────────────────
const appRoot = document.getElementById("app-root");
const integrityBadge = document.getElementById("integrity-badge");
const integrityDot = document.getElementById("integrity-dot");
const integrityText = document.getElementById("integrity-text");
const loadingScreen = document.getElementById("loading-screen");

// ── App State ─────────────────────────────────────────────
let currentResult = null;

// ── Integrity badge updater ───────────────────────────────
export function setIntegrityViolated(reason) {
  integrityBadge.classList.add("violated");
  integrityDot.classList.add("violated");
  integrityText.textContent = "PORUŠENÍ INTEGRITY";
}

export function resetIntegrityBadge() {
  integrityBadge.classList.remove("violated");
  integrityDot.classList.remove("violated");
  integrityText.textContent = "INTEGRITA AKTIVNÍ";
}

// ── Router (hash-based) ───────────────────────────────────
function navigate(hash, state = {}) {
  window.location.hash = hash;
  if (hash !== "result") {
    resetIntegrityBadge();
  }
  render(hash, state);
}

async function render(hash, state = {}) {
  appRoot.innerHTML = "";

  const user = getCurrentUser();
  const isAdmin = getIsAdmin();

  // Auth guard – přesměruj na welcome pokud není přihlášen
  if (!user && hash !== "welcome") {
    navigate("welcome");
    return;
  }

  // Admin guard – přesměruj na admin pokud je admin a jde na welcome
  if (isAdmin && hash === "welcome") {
    navigate("admin");
    return;
  }

  // Admin guard – blokuj přístup ne-adminů na admin
  if (hash === "admin" && !isAdmin) {
    navigate("welcome");
    return;
  }

  switch (hash) {
    case "welcome": {
      const view = new WelcomeView(appRoot, (testId) => {
        navigate("quiz", { testId });
      });
      await view.render();
      break;
    }

    case "quiz": {
      const testId = state.testId || new URLSearchParams(window.location.search).get("test");
      if (!testId) { navigate("welcome"); return; }

      const view = new QuizView(appRoot, (result) => {
        currentResult = result;
        // Update integrity badge pokud podvod
        if (result.cheated) setIntegrityViolated(result.cheatReason);
        navigate("result");
      });
      await view.loadAndRender(testId);
      // Ulož testId do session pro případ refreshe
      sessionStorage.setItem("currentTestId", testId);
      break;
    }

    case "result": {
      const view = new ResultView(appRoot);
      if (currentResult) {
        view.renderFromResult(currentResult);
      } else {
        // Obnova z URL params (přímý link)
        const attemptId = new URLSearchParams(window.location.search).get("attempt");
        if (attemptId) {
          await view.renderFromAttemptId(attemptId);
        } else {
          navigate("welcome");
        }
      }
      break;
    }

    case "admin": {
      const view = new AdminView(appRoot);
      await view.render();
      break;
    }

    default:
      navigate("welcome");
  }
}

// ── Init ──────────────────────────────────────────────────
async function init() {
  loadingScreen.classList.remove("hidden");
  appRoot.classList.add("hidden");

  let isFirstLoad = true;
  const handleAuthChange = (user, isAdmin) => {
    if (isFirstLoad) {
      isFirstLoad = false;
      loadingScreen.classList.add("hidden");
      appRoot.classList.remove("hidden");
    }

    try {
      const hash = window.location.hash.replace("#", "") || "welcome";
      const testFromUrl = new URLSearchParams(window.location.search).get("test");

      if (!user) {
        // Uživatel se odhlásil nebo není přihlášen
        if (hash !== "welcome") {
          navigate("welcome");
        } else {
          render("welcome");
        }
      } else {
        // Uživatel je přihlášen
        if (isAdmin && (hash === "welcome" || !window.location.hash)) {
          navigate("admin");
        } else if (!isAdmin && testFromUrl && (hash === "welcome" || !window.location.hash)) {
          navigate("quiz", { testId: testFromUrl });
        } else {
          render(hash);
        }
      }
    } catch (err) {
      console.error("Render error during auth change:", err);
      render("welcome");
    }
  };

  // Bezpečnostní timeout 4s – pokud Firebase Auth neodpoví okamžitě, odblokuj obrazovku
  setTimeout(() => {
    if (isFirstLoad) {
      console.warn("Auth initialization timeout fallback triggered.");
      handleAuthChange(getCurrentUser(), getIsAdmin());
    }
  }, 4000);

  // Firebase Auth inicializace – reaguje na počáteční stav i na každou změnu (login, logout)
  try {
    initAuth((user, isAdmin) => {
      handleAuthChange(user, isAdmin);
    });
  } catch (err) {
    console.error("initAuth error:", err);
    handleAuthChange(null, false);
  }

  // Hash change listener
  window.addEventListener("hashchange", () => {
    const hash = window.location.hash.replace("#", "") || "welcome";
    render(hash);
  });
}

init().catch((err) => {
  console.error("Top-level init error:", err);
  loadingScreen.classList.add("hidden");
  appRoot.classList.remove("hidden");
});
