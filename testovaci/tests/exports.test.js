import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMoodleGift } from "../public/js/utils/MoodleGiftExport.js";
import { buildSetupScript, buildCheckScript, isLinuxEnvironment } from "../public/js/utils/BashScriptExport.js";
import { buildGoogleAppsScript } from "../public/js/utils/GoogleFormsExport.js";
import { adaptQuestionForOpenResponse } from "../public/js/utils/TestPrintExport.js";
import { buildStudyNotesText } from "../public/js/utils/ClassroomExport.js";

test("TEST-EXP-01: buildMoodleGift generuje validní GIFT s escapovanými znaky", () => {
  const out = buildMoodleGift("Test", [
    { cat: "Síť", q: "Co znamená {x} = 1?", opts: ["A", "B ~ C", "D"], a: 1, exp: "Vysvětlení #1" },
    { q: "Bez voleb", opts: [], a: 0 },
  ]);
  assert.match(out, /\/\/ Počet otázek: 2/);
  assert.ok(out.includes("::Otázka 1 - Síť:: Co znamená \\{x\\} \\= 1? {"));
  assert.ok(out.includes("  ~A"));
  assert.ok(out.includes("  =B \\~ C # Vysvětlení \\#1"), "správná odpověď má = a feedback");
  assert.ok(out.includes("  ~D"));
  assert.ok(out.includes("::Otázka 2:: Bez voleb {\n}"));
  assert.equal(buildMoodleGift(undefined).includes("Banka úloh"), true, "výchozí název");
});

test("TEST-EXP-02: Bash skripty mají shebang, bez CRLF a nepadají na prázdných vstupech", () => {
  const lab = {
    title: "Cvičení $(rm -rf /) `id`",
    objectives: ["cíl"],
    environment: "AlmaLinux 9",
    tasks: [{ step: 1, title: "Úkol", instruction: "Udělej", commandHint: "ls -l" }],
  };
  const setup = buildSetupScript(lab);
  const check = buildCheckScript(lab);
  for (const script of [setup, check]) {
    assert.ok(script.startsWith("#!/bin/bash\n"));
    assert.equal(script.includes("\r"), false);
  }
  assert.equal(isLinuxEnvironment("AlmaLinux 9"), true);
  assert.equal(isLinuxEnvironment("Windows 11"), false);
  assert.equal(isLinuxEnvironment(""), false);
  // prázdné vstupy nesmí vyhodit výjimku
  assert.doesNotThrow(() => buildSetupScript({}));
  assert.doesNotThrow(() => buildCheckScript({}));
});

test("TEST-EXP-03: Validní generování Google Apps Scriptu (buildGoogleAppsScript) včetně escapování řetězců", () => {
  const title = 'Test "Linux & Sítě"';
  const questions = [
    {
      cat: 'Kapitola "1"',
      q: 'Který příkaz vypíše soubory se speciálním znakem \\ a "?',
      opts: ['ls -la', 'dir /w', 'cat "soubor"', 'rm -rf /'],
      a: 0,
      exp: 'Příkaz "ls -la" zobrazí detailní seznam souborů.'
    }
  ];
  const script = buildGoogleAppsScript(title, questions, { subject: 'Informatika "POS"', pointsPerQuestion: 2 });
  assert.ok(script.includes("function createGoogleFormQuiz()"));
  assert.ok(script.includes('var formTitle = "Test \\"Linux & Sítě\\"";'));
  assert.ok(script.includes("form.setIsQuiz(true)"));
  assert.ok(script.includes("item1.createChoice"));
  assert.ok(script.includes("fbCorrect1"));
  assert.ok(script.includes("fbIncorrect1"));

  // Prázdný vstup nesmí spadnout
  const emptyScript = buildGoogleAppsScript(undefined, []);
  assert.ok(emptyScript.includes("function createGoogleFormQuiz()"));
  assert.ok(emptyScript.includes('var formTitle = "Test";'));
});

test("TEST-EXP-04: Adaptace otázek pro tisk (adaptQuestionForOpenResponse) s ošetřením null a klišé", () => {
  assert.equal(adaptQuestionForOpenResponse(null), "");
  assert.equal(adaptQuestionForOpenResponse(undefined), "");
  assert.equal(adaptQuestionForOpenResponse(""), "");

  // Odstranění klišé z ABCD otázek
  const q1 = "Která z následujících možností definuje IP adresu?";
  assert.equal(adaptQuestionForOpenResponse(q1), "Jaký definuje IP adresu?");

  const q2 = "Který z níže uvedených příkazů restartuje službu?";
  assert.equal(adaptQuestionForOpenResponse(q2), "Jaký restartuje službu?");

  const q3 = "Vyberte nejlepší řešení z následujících možností pro zálohování";
  assert.equal(adaptQuestionForOpenResponse(q3), "Vyberte nejlepší řešení pro zálohování");

  const q4 = "Označte, který protokol je bezestavový:";
  assert.equal(adaptQuestionForOpenResponse(q4), "Který protokol je bezestavový:");

  // Normální otázka zůstává nezměněna
  const q5 = "Vysvětlete rozdíl mezi TCP a UDP.";
  assert.equal(adaptQuestionForOpenResponse(q5), "Vysvětlete rozdíl mezi TCP a UDP.");
});

test("TEST-EXP-05: Formátování výpisků pro Classroom (buildStudyNotesText) pro testy i laboratorní cvičení", () => {
  // 1. Režim testu (otázky a poznatky)
  const testNotes = buildStudyNotesText({
    title: "Počítačové sítě",
    subject: "POS",
    questions: [
      { cat: "TCP/IP", q: "Co je to port 80?", exp: "Standardní port pro HTTP." },
      { q: "Co je to port 443?", exp: "Standardní port pro HTTPS." }
    ],
    isLab: false
  });
  assert.ok(testNotes.includes("STUDIJNÍ VÝPISKY: Počítačové sítě"));
  assert.ok(testNotes.includes("Předmět: POS"));
  assert.ok(testNotes.includes("1. [TCP/IP] Co je to port 80?"));
  assert.ok(testNotes.includes("Klíčový poznatek: Standardní port pro HTTP."));
  assert.ok(testNotes.includes("2. Co je to port 443?"));

  // 2. Režim laboratorního cvičení
  const labNotes = buildStudyNotesText({
    title: "Konfigurace firewallu",
    subject: "POS",
    isLab: true
  });
  assert.ok(labNotes.includes("STUDIJNÍ VÝPISKY: Konfigurace firewallu"));
  assert.ok(labNotes.includes("Praktické cvičení a laboratorní úlohy pro samostudium a procvičení."));

  // 3. Režim s existujícími rawNotes
  const custom = buildStudyNotesText({ rawNotes: "  Vlastní poznámky studenta  " });
  assert.equal(custom, "Vlastní poznámky studenta");
});
