// ============================================================
// QuizController.js – Řídí průběh testu, anti-cheat, scoring
// ============================================================

import { getCurrentUser } from "./AuthController.js";
import { getTest, prepareQuestions, calculateGrade } from "../models/TestModel.js";
import { startAttempt, saveAttempt } from "../models/AttemptModel.js";
import { getRemainingAttempts } from "../models/UserModel.js";
import { AntiCheat } from "../utils/AntiCheat.js";

export class QuizController {
  constructor() {
    this._test = null;
    this._questions = [];      // připravené (zamíchané) otázky
    this._answers = [];        // odpovědi studenta [index|undefined]
    this._currentIdx = 0;
    this._startTime = null;
    this._timerInterval = null;
    this._attemptId = null;
    this._antiCheat = null;
    this._cheated = false;
    this._cheatReason = null;
    this._finished = false;

    // Callbacks pro View
    this.onQuestionChange = null;   // (question, idx, total) => void
    this.onTimerTick = null;        // (elapsedSeconds) => void
    this.onCheatDetected = null;    // (reason) => void
    this.onFinished = null;         // (result) => void
  }

  // ─────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────

  /**
   * Načte test a zkontroluje zbývající pokusy
   * @param {string} testId
   * @returns {{ test, remainingAttempts }}
   */
  async loadTest(testId) {
    const user = getCurrentUser();
    if (!user) throw new Error("Uživatel není přihlášen");

    this._test = await getTest(testId);
    if (!this._test) throw new Error("Test nenalezen");

    const remaining = await getRemainingAttempts(user.uid, testId, this._test.maxAttempts ?? 3);
    return { test: this._test, remainingAttempts: remaining };
  }

  /**
   * Spustí test (po kliknutí na "Začít test")
   */
  async start() {
    const user = getCurrentUser();
    if (!user || !this._test) throw new Error("Test není načten");

    const remaining = await getRemainingAttempts(user.uid, this._test.id, this._test.maxAttempts ?? 3);
    if (remaining <= 0) throw new Error("Vyčerpány všechny pokusy");

    // Příprava otázek (shuffle)
    this._questions = prepareQuestions(
      this._test.questions,
      this._test.shuffleQuestions ?? true,
      this._test.shuffleOptions ?? false
    );
    this._answers = new Array(this._questions.length).fill(undefined);
    this._currentIdx = 0;
    this._cheated = false;
    this._cheatReason = null;
    this._finished = false;

    // Čítač pokusů zvyšuje atomicky Cloud Function submitAttempt (žádný klientský inkrement – dříve se počítalo dvakrát)
    const usedAttempts = (this._test.maxAttempts ?? 3) - remaining + 1;

    // Vytvořit záznam v Firestore
    try {
      this._attemptId = await startAttempt(user.uid, this._test.id, usedAttempts);
    } catch (e) {
      console.warn("startAttempt warn:", e);
      this._attemptId = "local-" + Date.now();
    }

    // Čas
    this._startTime = Date.now();
    this._startTimerTick();

    // Anti-cheat
    this._antiCheat = new AntiCheat((reason) => {
      this._triggerCheat(reason);
    });
    await this._antiCheat.init(!AntiCheat.isMobile());

    // Zobraz první otázku
    this._emitQuestion();
  }

  /**
   * Uloží odpověď na aktuální otázku
   * @param {number} optionIndex
   */
  selectAnswer(optionIndex) {
    if (this._finished || this._cheated) return;
    this._answers[this._currentIdx] = optionIndex;
  }

  /**
   * Přejde na další otázku nebo ukončí test
   */
  async next() {
    if (this._finished) return;

    if (this._currentIdx < this._questions.length - 1) {
      this._currentIdx++;
      this._emitQuestion();
    } else {
      await this._finish();
    }
  }

  /**
   * Vrátí index aktuálně vybrané odpovědi
   */
  getCurrentAnswer() {
    return this._answers[this._currentIdx];
  }

  /**
   * Vrátí aktuální index otázky (0-based)
   */
  get currentIndex() { return this._currentIdx; }

  /**
   * Vrátí celkový počet otázek
   */
  get totalQuestions() { return this._questions.length; }

  /**
   * Vrátí zda byl detekován podvod
   */
  get cheated() { return this._cheated; }

  /**
   * Vrátí ID pokusu
   */
  get attemptId() { return this._attemptId; }

  /**
   * Vrátí ID testu
   */
  get testId() { return this._test?.id; }

  // ─────────────────────────────────────────────────────────
  // Privátní
  // ─────────────────────────────────────────────────────────

  _triggerCheat(reason) {
    if (this._cheated || this._finished) return;
    this._cheated = true;
    this._cheatReason = reason;
    if (this.onCheatDetected) this.onCheatDetected(reason);
    this._finish();
  }

  async _finish() {
    if (this._finished) return;
    this._finished = true;

    clearInterval(this._timerInterval);
    if (this._antiCheat) await this._antiCheat.destroy();

    const duration = Math.round((Date.now() - (this._startTime || Date.now())) / 1000);
    let result = null;

    // Pokus o serverové vyhodnocení přes Cloud Function (100% neprůstřelné)
    try {
      const { getFunctions, httpsCallable } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js");
      const functions = getFunctions();
      const submitAttemptFn = httpsCallable(functions, "submitAttempt");
      
      const cfRes = await submitAttemptFn({
        testId: this._test.id,
        userAnswers: this._answersInOriginalOrder(),
        duration,
        cheated: this._cheated,
        cheatReason: this._cheatReason
      });

      if (cfRes?.data) {
        this._applyReviewKey(cfRes.data.review);
        result = {
          attemptId: cfRes.data.attemptId || this._attemptId,
          testId: this._test.id,
          score: cfRes.data.score,
          maxScore: cfRes.data.maxScore,
          percent: cfRes.data.percent,
          grade: cfRes.data.grade,
          duration,
          cheated: cfRes.data.cheated,
          cheatReason: cfRes.data.cheatReason,
          answers: [...this._answers],
          questions: this._questions,
          test: this._test
        };
      }
    } catch (err) {
      console.warn("[QuizController] Cloud Function submitAttempt záložní výpočet:", err.message);
    }

    // Záložní klientský výpočet pokud Cloud Function nebyla nasazena
    if (!result) {
      let score = 0;
      this._questions.forEach((q, i) => {
        if (this._answers[i] === q.a) score++;
      });

      const maxScore = this._questions.length;
      const percent = Math.round((score / maxScore) * 100);
      const grade = calculateGrade(score, maxScore, this._test.gradingScale, this._cheated);

      result = {
        attemptId: this._attemptId,
        testId: this._test.id,
        score,
        maxScore,
        percent,
        grade,
        duration,
        cheated: this._cheated,
        cheatReason: this._cheatReason,
        answers: [...this._answers],
        questions: this._questions,
        test: this._test
      };

      if (this._attemptId && !this._attemptId.startsWith("local-")) {
        try {
          await saveAttempt(this._attemptId, result);
        } catch (e) {
          console.warn("saveAttempt warn:", e);
        }
      }
    }

    if (this.onFinished) this.onFinished(result);
  }

  /**
   * Převede odpovědi studenta (v zamíchaném pořadí otázek i možností)
   * zpět do původního pořadí, v jakém je klíč uložen na serveru.
   */
  _answersInOriginalOrder() {
    const out = new Array(this._test.questions.length).fill(null);
    this._questions.forEach((q, i) => {
      const ans = this._answers[i];
      if (ans === undefined || ans === null) return;
      out[q._origIdx] = q._optOrder ? q._optOrder[ans] : ans;
    });
    return out;
  }

  /**
   * Po odevzdání doplní správné odpovědi a vysvětlení (ze serveru) do otázek pro přehled.
   */
  _applyReviewKey(review) {
    if (!Array.isArray(review)) return;
    this._questions.forEach(q => {
      const k = review[q._origIdx];
      if (!k) return;
      q.a = q._optOrder ? q._optOrder.indexOf(k.a) : k.a;
      q.exp = k.exp || "";
    });
  }

  _emitQuestion() {
    if (this.onQuestionChange) {
      this.onQuestionChange(
        this._questions[this._currentIdx],
        this._currentIdx,
        this._questions.length
      );
    }
  }

  _startTimerTick() {
    this._timerInterval = setInterval(() => {
      if (this._finished) return;
      const elapsed = Math.round((Date.now() - this._startTime) / 1000);
      if (this.onTimerTick) this.onTimerTick(elapsed);

      // Časový limit (pokud je nastaven)
      if (this._test.timeLimit > 0 && elapsed >= this._test.timeLimit * 60) {
        this._finish();
      }
    }, 1000);
  }
}
