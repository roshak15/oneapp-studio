// ============================================================
// MoodleGiftExport.js – Generátor Moodle GIFT formátu pro banku úloh
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { downloadFile } from "./domUtils.js";
import { escapeGift } from "./stringUtils.js";

/**
 * Převede otázky do standardního formátu Moodle GIFT (.txt)
 * @param {string} title
 * @param {Array} questions
 * @returns {string}
 */
export function buildMoodleGift(title, questions = []) {
  let out = [];
  out.push(`// ============================================================`);
  out.push(`// Moodle GIFT Export – VOŠ a SPŠE Františka Křižíka`);
  out.push(`// Test: ${title || "Banka úloh"}`);
  out.push(`// Počet otázek: ${questions.length}`);
  out.push(`// ============================================================\n`);

  questions.forEach((q, idx) => {
    const num = idx + 1;
    const qTitle = `Otázka ${num}${q.cat ? ` - ${q.cat}` : ""}`;
    const qText = escapeGift(q.q || "");
    const correctIdx = typeof q.a === "number" ? q.a : 0;
    const opts = Array.isArray(q.opts) ? q.opts : [];

    out.push(`::${qTitle}:: ${qText} {`);
    opts.forEach((opt, oi) => {
      const cleanOpt = escapeGift(String(opt));
      if (oi === correctIdx) {
        const feedback = q.exp ? ` # ${escapeGift(String(q.exp))}` : "";
        out.push(`  =${cleanOpt}${feedback}`);
      } else {
        out.push(`  ~${cleanOpt}`);
      }
    });
    out.push(`}\n`);
  });

  return out.join("\n");
}

/**
 * Stáhne soubor Moodle GIFT (.txt)
 */
export function downloadMoodleGift(filename, giftContent) {
  downloadFile(filename.endsWith(".txt") ? filename : `${filename}.txt`, giftContent, "text/plain;charset=utf-8");
}
