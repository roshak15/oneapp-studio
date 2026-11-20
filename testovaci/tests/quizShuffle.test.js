// Test mapování zamíchaných otázek/možností zpět do původního pořadí (FIND-01)
// Firebase CDN importy se nahrazují prázdným stubem, aby šly moduly načíst v Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// Stub přes vlastní resolve s konkrétními exporty
register("data:text/javascript," + encodeURIComponent(`
  const names = ["collection","doc","getDoc","getDocs","addDoc","setDoc","updateDoc","deleteDoc","serverTimestamp","query","where","orderBy","increment","limit","writeBatch","runTransaction","getFunctions","httpsCallable","Timestamp","arrayUnion","initializeApp","getAuth","GoogleAuthProvider","getFirestore","signInWithPopup","signInWithRedirect","getRedirectResult","signOut","onAuthStateChanged"];
  export async function resolve(spec, ctx, next) {
    if (spec.startsWith("https://")) {
      const body = names.map(n => "export const " + n + " = function(){ return { setCustomParameters(){} }; };").join("");
      return { url: "data:text/javascript," + encodeURIComponent(body), shortCircuit: true };
    }
    return next(spec, ctx);
  }
`), import.meta.url);

const { prepareQuestions } = await import("../public/js/models/TestModel.js");
const { QuizController } = await import("../public/js/controllers/QuizController.js");

const QUESTIONS = [0, 1, 2, 3, 4, 5].map(i => ({ q: "Q" + i, opts: ["A" + i, "B" + i, "C" + i, "D" + i] }));

test("TEST-QUIZ-01: odpovědi se po zamíchání vrátí do původního pořadí", () => {
  for (let run = 0; run < 50; run++) {
    const prepared = prepareQuestions(QUESTIONS, true, true);
    const ctl = new QuizController();
    ctl._test = { questions: QUESTIONS };
    ctl._questions = prepared;
    // Student vždy klikne na možnost s textem "C<origIdx>" (původní index 2)
    ctl._answers = prepared.map(q => q.opts.findIndex(o => o.startsWith("C")));
    const orig = ctl._answersInOriginalOrder();
    assert.deepEqual(orig, [2, 2, 2, 2, 2, 2]);
  }
});

test("TEST-QUIZ-02: nezodpovězené otázky zůstanou null a nerozbijí mapování", () => {
  const prepared = prepareQuestions(QUESTIONS, true, true);
  const ctl = new QuizController();
  ctl._test = { questions: QUESTIONS };
  ctl._questions = prepared;
  ctl._answers = new Array(prepared.length).fill(undefined);
  assert.deepEqual(ctl._answersInOriginalOrder(), new Array(6).fill(null));
});

test("TEST-QUIZ-03: bez míchání možností odpovídá index původnímu a review doplní klíč", () => {
  const prepared = prepareQuestions(QUESTIONS, true, false);
  const ctl = new QuizController();
  ctl._test = { questions: QUESTIONS };
  ctl._questions = prepared;
  ctl._answers = prepared.map(() => 1);
  assert.deepEqual(ctl._answersInOriginalOrder(), [1, 1, 1, 1, 1, 1]);
  ctl._applyReviewKey(QUESTIONS.map((_, i) => ({ a: i % 4, exp: "e" + i })));
  prepared.forEach(q => assert.equal(q.a, q._origIdx % 4));
});

test("TEST-QUIZ-04: review po míchání možností ukazuje na správný text", () => {
  const prepared = prepareQuestions(QUESTIONS, true, true);
  const ctl = new QuizController();
  ctl._test = { questions: QUESTIONS };
  ctl._questions = prepared;
  ctl._applyReviewKey(QUESTIONS.map(() => ({ a: 3, exp: "" })));
  prepared.forEach(q => assert.equal(q.opts[q.a], "D" + q._origIdx));
});
