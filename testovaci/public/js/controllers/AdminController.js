// ============================================================
// AdminController.js – Admin operace (testy, výsledky, reset)
// ============================================================

import {
  getAllTests, getTestWithAnswers, createTest, updateTest, deleteTest,
  addQuestion, updateQuestion, deleteQuestion
} from "../models/TestModel.js";
import {
  getAllAttempts, getAttemptsByTest
} from "../models/AttemptModel.js";
import { resetAttemptCount, resetAllUsersAttempts } from "../models/UserModel.js";
import { getCurrentUser, getIsAdmin } from "./AuthController.js";

/**
 * Guard – ověří admin práva (vyhazuje Error pokud není admin)
 */
function requireAdmin() {
  if (!getCurrentUser()) throw new Error("Nepřihlášen");
  if (!getIsAdmin()) throw new Error("Nemáte admin oprávnění");
}

// ── Testy ──────────────────────────────────────────────────

export async function adminGetAllTests() {
  requireAdmin();
  return getAllTests();
}

export async function adminGetTest(testId) {
  requireAdmin();
  return getTestWithAnswers(testId);
}

export async function adminCreateTest(data) {
  requireAdmin();
  const uid = getCurrentUser().uid;
  return createTest(data, uid);
}

export async function adminUpdateTest(testId, data) {
  requireAdmin();
  return updateTest(testId, data);
}

export async function adminDeleteTest(testId) {
  requireAdmin();
  return deleteTest(testId);
}

// ── Otázky ─────────────────────────────────────────────────

export async function adminAddQuestion(testId, question) {
  requireAdmin();
  return addQuestion(testId, question);
}

export async function adminUpdateQuestion(testId, index, question) {
  requireAdmin();
  return updateQuestion(testId, index, question);
}

export async function adminDeleteQuestion(testId, index) {
  requireAdmin();
  return deleteQuestion(testId, index);
}

// ── Výsledky ───────────────────────────────────────────────

export async function adminGetAllAttempts() {
  requireAdmin();
  return getAllAttempts();
}

export async function adminGetAttemptsByTest(testId) {
  requireAdmin();
  return getAttemptsByTest(testId);
}

// ── Reset pokusů ───────────────────────────────────────────

export async function adminResetAttempts(uid, testId) {
  requireAdmin();
  return resetAttemptCount(uid, testId);
}

export async function adminResetAllAttempts() {
  requireAdmin();
  return resetAllUsersAttempts();
}

// ── Export výsledků jako CSV ───────────────────────────────

/**
 * Stáhne výsledky jako CSV soubor
 * @param {Array} attempts
 * @param {string} testTitle
 */
export function exportAttemptsCSV(attempts, testTitle = "test") {
  requireAdmin();

  const headers = [
    "UID (zkrácené)", "Číslo pokusu", "Datum", "Skóre", "Max. skóre",
    "Úspěšnost (%)", "Známka", "Čas (s)", "Podvod", "Důvod podvodu"
  ];

  const rows = attempts.map(a => [
    a.uid,
    a.attemptNumber ?? "",
    a.finishedAt?.toDate?.()?.toLocaleDateString("cs-CZ") ?? "",
    a.score ?? "",
    a.maxScore ?? "",
    a.percent ?? "",
    a.grade ?? "",
    a.duration ?? "",
    a.cheated ? "ANO" : "NE",
    a.cheatReason ?? ""
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(";"))
    .join("\n");

  const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `vysledky_${testTitle.replace(/\s+/g, "_")}_${new Date().toISOString().substring(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
