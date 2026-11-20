// ============================================================
// AntiCheat.js – Detekce podvádění (iOS/Android safe)
// Na mobilu NELZE použít Fullscreen API → alternativní ochrana
// ============================================================

export class AntiCheat {
  constructor(onViolation) {
    this._onViolation = onViolation;
    this._active = false;
    this._violated = false;
    this._reason = null;

    // Bound handler references pro pozdější removeEventListener
    this._onVisibility = this._handleVisibility.bind(this);
    this._onBlur = this._handleBlur.bind(this);
    this._onFsChange = this._handleFsChange.bind(this);
    this._onContextMenu = (e) => e.preventDefault();
    this._onKeyDown = this._handleKeyDown.bind(this);
  }

  /**
   * Zjistí jestli zařízení podporuje Fullscreen API
   */
  static supportsFullscreen() {
    return !!(
      document.documentElement.requestFullscreen ||
      document.documentElement.webkitRequestFullscreen ||
      document.documentElement.mozRequestFullScreen ||
      document.documentElement.msRequestFullscreen
    );
  }

  /**
   * Detekuje mobilní zařízení (iOS / Android)
   */
  static isMobile() {
    return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  }

  /**
   * Spustí anti-cheat systém
   * @param {boolean} useFullscreen – pokusit se o fullscreen (jen desktop)
   */
  async init(useFullscreen = true) {
    this._active = true;
    this._violated = false;

    // Sledování orientace displeje
    this._lastWidth = window.innerWidth;
    this._lastHeight = window.innerHeight;

    // Fullscreen – jen na desktopu kde to dává smysl
    if (useFullscreen && !AntiCheat.isMobile() && AntiCheat.supportsFullscreen()) {
      try {
        await this._requestFullscreen();
        document.addEventListener("fullscreenchange", this._onFsChange);
        document.addEventListener("webkitfullscreenchange", this._onFsChange);
        document.addEventListener("mozfullscreenchange", this._onFsChange);
        document.addEventListener("MSFullscreenChange", this._onFsChange);
      } catch (e) {
        console.warn("Fullscreen zamítnut:", e.message);
      }
    }

    // 1. Detekce opuštění stránky / přepnutí záložky (visibilitychange)
    document.addEventListener("visibilitychange", this._onVisibility);

    // 2. Detekce ztráty fokusu (Google Assistant, Circle to Search, plovoucí okna)
    window.addEventListener("blur", this._onBlur);

    // 3. Ignorovat legitimní otočení telefonu (orientationchange / resize)
    this._onResize = this._handleResize.bind(this);
    window.addEventListener("resize", this._onResize);

    // 4. Blokovat kopírování, označování textu a vyhledávání
    document.addEventListener("contextmenu", this._onContextMenu);
    this._onSelectStart = (e) => e.preventDefault();
    document.addEventListener("selectstart", this._onSelectStart);
    document.addEventListener("copy", this._onContextMenu);

    // 5. Blokovat klávesové zkratky pro vývojářské nástroje
    document.addEventListener("keydown", this._onKeyDown);
  }

  async destroy() {
    this._active = false;

    document.removeEventListener("visibilitychange", this._onVisibility);
    window.removeEventListener("blur", this._onBlur);
    if (this._onResize) window.removeEventListener("resize", this._onResize);
    document.removeEventListener("contextmenu", this._onContextMenu);
    if (this._onSelectStart) document.removeEventListener("selectstart", this._onSelectStart);
    document.removeEventListener("copy", this._onContextMenu);
    document.removeEventListener("keydown", this._onKeyDown);
    document.removeEventListener("fullscreenchange", this._onFsChange);
    document.removeEventListener("webkitfullscreenchange", this._onFsChange);
    document.removeEventListener("mozfullscreenchange", this._onFsChange);
    document.removeEventListener("MSFullscreenChange", this._onFsChange);

    try {
      const isFs = document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement;
      if (isFs) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        else if (document.mozCancelFullScreen) document.mozCancelFullScreen();
      }
    } catch (e) { /* ignoruj */ }
  }

  get isViolated() { return this._violated; }
  get violationReason() { return this._reason; }

  // -------------------------------------------------------
  // Privátní handlery
  // -------------------------------------------------------

  _trigger(reason) {
    if (!this._active || this._violated) return;
    this._violated = true;
    this._reason = reason;
    this._onViolation(reason);
  }

  _handleVisibility() {
    if (document.visibilityState === "hidden") {
      this._trigger("Přepnutí aplikace / zobrazení asistentu na obrazovce");
    }
  }

  _handleBlur() {
    if (!this._active || this._violated) return;
    this._trigger("Ztráta fokusu aplikace (Google Asistent / přepnutí okna)");
  }

  _handleResize() {
    if (!this._active || this._violated) return;

    // Otočení displeje (Portrait <-> Landscape) prohodí šířku a výšku:
    // Příklad: 390x844 -> 844x390. Toto JE LEGITIMNÍ a NENÍ PODVOD.
    const isOrientationSwap = (
      Math.abs(window.innerWidth - this._lastHeight) < 50 &&
      Math.abs(window.innerHeight - this._lastWidth) < 50
    );

    this._lastWidth = window.innerWidth;
    this._lastHeight = window.innerHeight;

    // Při pouhém překlopení telefonu ignoruj a NEREAGUJ jako na podvod!
    if (isOrientationSwap) return;
  }

  _handleFsChange() {
    const isFullscreen = !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
    if (this._active && !isFullscreen) {
      this._trigger("Ukončení režimu celé obrazovky (Fullscreen)");
    }
  }

  _handleKeyDown(e) {
    // Blokuj: F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+U (zdroj)
    if (
      e.key === "F12" ||
      (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "J" || e.key === "C")) ||
      (e.ctrlKey && e.key === "u") ||
      (e.metaKey && e.altKey && e.key === "i") // macOS DevTools
    ) {
      e.preventDefault();
    }
  }

  async _requestFullscreen() {
    const el = document.documentElement;
    if (el.requestFullscreen) return el.requestFullscreen();
    if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen();
    if (el.mozRequestFullScreen) return el.mozRequestFullScreen();
    if (el.msRequestFullscreen) return el.msRequestFullscreen();
  }
}
