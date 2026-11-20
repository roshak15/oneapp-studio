// ============================================================
// PdfExport.js – Generování PDF výsledkového listu
// Používá jsPDF (načtený přes CDN v index.html)
// Pseudoanonymní: zobrazuje zkrácené UID, ne jméno!
// ============================================================

import { shortUid, formatDuration } from "../models/AttemptModel.js";

/**
 * Vygeneruje a stáhne PDF výsledkový list
 * @param {Object} attempt - data pokusu z Firestore
 * @param {Object} test - data testu z Firestore
 */
export function downloadResultPdf(attempt, test) {
  // jsPDF je načteno globálně z CDN
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  let y = margin;

  // ── Barevná hlavička ──────────────────────────────────────
  doc.setFillColor(67, 56, 202); // indigo-700
  doc.rect(0, 0, pageWidth, 38, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("VÝSLEDKOVÝ LIST", margin, 17);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Střední průmyslová škola elektrotechnická, Praha 2, Ječná 30", margin, 24);
  doc.text("Testovací systém – Škola Křižík", margin, 30);

  // Datum vpravo nahoře
  const dateStr = new Date().toLocaleDateString("cs-CZ", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
  doc.text(dateStr, pageWidth - margin, 24, { align: "right" });

  y = 50;

  // ── Identifikace (pseudoanonymní) ─────────────────────────
  doc.setTextColor(30, 30, 30);
  doc.setFillColor(238, 242, 255); // indigo-50
  doc.roundedRect(margin, y, pageWidth - 2 * margin, 28, 3, 3, "F");

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(99, 102, 241); // indigo-500
  doc.text("IDENTIFIKÁTOR STUDENTA (PSEUDOANONYMNÍ)", margin + 5, y + 7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(30, 30, 30);
  doc.setFontSize(14);
  doc.text(shortUid(attempt.uid), margin + 5, y + 18);

  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(
    "Tento dokument neobsahuje jméno ani e-mail. Identifikace probíhá přes UID.",
    margin + 5, y + 25
  );

  y += 36;

  // ── Název testu ───────────────────────────────────────────
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 30, 30);
  doc.text(test.title || "Test", margin, y);
  y += 7;
  if (test.description) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    const descLines = doc.splitTextToSize(test.description, pageWidth - 2 * margin);
    doc.text(descLines, margin, y);
    y += descLines.length * 5;
  }
  y += 4;

  // ── Výsledková tabulka ────────────────────────────────────
  const tableData = [
    ["Dosažené body", `${attempt.score} / ${attempt.maxScore}`],
    ["Úspěšnost", `${attempt.percent}%`],
    ["Uplynulý čas", formatDuration(attempt.duration)],
    ["Číslo pokusu", `${attempt.attemptNumber} / ${test.maxAttempts ?? 3}`],
    ["Status", attempt.cheated ? "⚠ DISKVALIFIKACE – detekce podvádění" : "✓ Regulérní pokus"],
  ];

  // Tabulka
  const colW = (pageWidth - 2 * margin) / 2;
  tableData.forEach(([label, value], i) => {
    const rowY = y + i * 12;
    doc.setFillColor(i % 2 === 0 ? 248 : 255, i % 2 === 0 ? 249 : 255, i % 2 === 0 ? 253 : 255);
    doc.rect(margin, rowY - 5, pageWidth - 2 * margin, 12, "F");
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(80, 80, 80);
    doc.text(label, margin + 3, rowY + 2);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 30, 30);
    doc.text(String(value), margin + colW + 3, rowY + 2);
  });

  y += tableData.length * 12 + 8;

  // ── Výsledná známka (velká) ───────────────────────────────
  const gradeColors = {
    1: [16, 185, 129],  // emerald
    2: [20, 184, 166],  // teal
    3: [245, 158, 11],  // amber
    4: [249, 115, 22],  // orange
    5: [239, 68, 68],   // red
  };
  const gradeLabels = {
    1: "Výborně", 2: "Chvalitebně", 3: "Dobře", 4: "Dostatečně", 5: "Nedostatečně"
  };
  const grade = attempt.grade ?? 5;
  const [r, g, b] = gradeColors[grade] || [239, 68, 68];

  doc.setFillColor(r, g, b);
  doc.roundedRect(margin, y, pageWidth - 2 * margin, 28, 4, 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("VÝSLEDNÁ ZNÁMKA", pageWidth / 2, y + 8, { align: "center" });
  doc.setFontSize(22);
  doc.text(`${grade} — ${gradeLabels[grade] || ""}`, pageWidth / 2, y + 22, { align: "center" });

  y += 38;

  // ── Detailní rozbor otázek (pouze u regulérního pokusu) ──
  if (!attempt.cheated && attempt.answers && test.questions) {
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 30, 30);
    doc.text("Detailní rozbor odpovědí", margin, y);
    y += 7;

    test.questions.forEach((q, i) => {
      const studentAns = attempt.answers[i];
      const isCorrect = studentAns === q.a;

      // Zkontroluj přetečení stránky
      if (y > pageHeight - 50) {
        doc.addPage();
        y = margin;
      }

      // Pozadí řádku
      doc.setFillColor(isCorrect ? 240 : 255, isCorrect ? 253 : 240, isCorrect ? 244 : 240);
      doc.rect(margin, y - 3, pageWidth - 2 * margin, 22, "F");

      // Číslo + kategorie
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(isCorrect ? 5 : 159, isCorrect ? 150 : 18, isCorrect ? 105 : 18);
      doc.text(`${i + 1}. ${q.cat || ""} — ${isCorrect ? "✓ SPRÁVNĚ" : "✗ CHYBA"}`, margin + 2, y + 2);

      // Text otázky
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 30, 30);
      const qLines = doc.splitTextToSize(q.q, pageWidth - 2 * margin - 4);
      doc.text(qLines[0], margin + 2, y + 9); // jen první řádek pro úsporu místa

      // Odpověď studenta
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 80, 80);
      const studentOptText = studentAns !== undefined ? q.opts[studentAns] : "Nezodpovězeno";
      const ansLine = doc.splitTextToSize(`Vaše odpověď: ${studentOptText}`, pageWidth - 2 * margin - 4);
      doc.text(ansLine[0], margin + 2, y + 16);

      y += 26;
    });
  } else if (attempt.cheated) {
    doc.setFillColor(254, 226, 226);
    doc.roundedRect(margin, y, pageWidth - 2 * margin, 22, 3, 3, "F");
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(185, 28, 28);
    doc.text("⚠ POKUS DISKVALIFIKOVÁN – DETEKCE PODVÁDĚNÍ", pageWidth / 2, y + 9, { align: "center" });
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(`Důvod: ${attempt.cheatReason || "Porušení pravidel testu"}`, pageWidth / 2, y + 17, { align: "center" });
    y += 30;
  }

  // ── Patička ───────────────────────────────────────────────
  const footerY = pageHeight - 12;
  doc.setFillColor(67, 56, 202);
  doc.rect(0, footerY - 5, pageWidth, 17, "F");
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(199, 210, 254);
  doc.text(
    `Vygenerováno: ${dateStr} | ID pokusu: ${attempt.id || "–"} | Škola Křižík – Testovací systém`,
    pageWidth / 2, footerY + 3, { align: "center" }
  );

  // ── Stažení ───────────────────────────────────────────────
  const fileName = `vysledek_${shortUid(attempt.uid)}_${new Date().toISOString().substring(0, 10)}.pdf`;
  doc.save(fileName);
}
