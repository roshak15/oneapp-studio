'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  calculateCzechGrade,
  sanitizeAntiCheatSummary,
  gradeQuestion,
  evaluateQuizSubmission,
} = require('../quizGrading');
const { createSubmitQuizAttemptHandler } = require('../quizHandlers');

test('calculateCzechGrade respects boundaries, zero score, and cheated override', () => {
  assert.equal(calculateCzechGrade(91, false), 1);
  assert.equal(calculateCzechGrade(90.9, false), 2);
  assert.equal(calculateCzechGrade(75, false), 2);
  assert.equal(calculateCzechGrade(58, false), 3);
  assert.equal(calculateCzechGrade(41, false), 4);
  assert.equal(calculateCzechGrade(40, false), 5);
  assert.equal(calculateCzechGrade(100, true), 5);
  assert.equal(calculateCzechGrade(100, false, undefined, 0, 5), 5);
  assert.equal(calculateCzechGrade(100, false, undefined, 0, 0), 5);
});

test('gradeQuestion handles all 5 question types and optionOrders un-mapping', () => {
  // 1. multiple_choice with shuffled optionOrder: displayed idx 0 -> original idx 2
  const mc = gradeQuestion(
    {
      questionId: 'q1',
      type: 'multiple_choice',
      points: 2,
      answerKey: { correctIndex: 2 },
    },
    0,
    [2, 0, 1, 3]
  );
  assert.equal(mc.isCorrect, true);
  assert.equal(mc.earnedPoints, 2);
  assert.equal(mc.normalizedAnswer, 2);

  // 2. multiple_select exact set match with optionOrder, partial = 0
  const msOk = gradeQuestion(
    {
      questionId: 'q2',
      type: 'multiple_select',
      points: 3,
      answerKey: { correctIndices: [0, 3] },
    },
    [1, 2],
    [2, 3, 0, 1]
  );
  assert.equal(msOk.isCorrect, true);
  assert.equal(msOk.earnedPoints, 3);

  const msPartial = gradeQuestion(
    {
      questionId: 'q2',
      type: 'multiple_select',
      points: 3,
      answerKey: { correctIndices: [0, 3] },
    },
    [1],
    [2, 3, 0, 1]
  );
  assert.equal(msPartial.isCorrect, false);
  assert.equal(msPartial.earnedPoints, 0);

  // 3. true_false (0/1 and string forms)
  assert.equal(
    gradeQuestion(
      { questionId: 'q3', type: 'true_false', points: 1, answerKey: { correctIndex: 0 } },
      'pravda'
    ).isCorrect,
    true
  );
  assert.equal(
    gradeQuestion(
      { questionId: 'q3', type: 'true_false', points: 1, answerKey: { correctIndex: 1 } },
      1
    ).isCorrect,
    true
  );

  // 4. short_answer with whitespace, case, and acceptedVariants
  assert.equal(
    gradeQuestion(
      {
        questionId: 'q4',
        type: 'short_answer',
        points: 2,
        answerKey: { expectedText: 'ls -la', acceptedVariants: ['ls -al', 'ls  -l  -a'] },
      },
      '  LS   -AL '
    ).isCorrect,
    true
  );

  // 5. open_ended (>= 15 chars)
  const openShort = gradeQuestion(
    { questionId: 'q5', type: 'open_ended', points: 2, answerKey: { expectedText: 'rubric' } },
    'moc kratke'
  );
  assert.equal(openShort.isCorrect, false);
  assert.equal(openShort.needsManualReview, true);

  const openValid = gradeQuestion(
    { questionId: 'q5', type: 'open_ended', points: 2, answerKey: { expectedText: 'rubric' } },
    'Control plane rozhoduje o autorizaci, data plane přenáší provoz.'
  );
  assert.equal(openValid.isCorrect, true);
});

test('sanitizeAntiCheatSummary enforces warn_threshold (>3 penalized), strict, and off', () => {
  const toleratedAndThreePenalized = {
    incidents: [
      { time: '10:00:01', reason: 'notifikace', durationMs: 500, penalized: false },
      { time: '10:00:10', reason: 'notifikace', durationMs: 900, penalized: false },
      { time: '10:00:20', reason: 'blur 1', durationMs: 2200, penalized: true },
      { time: '10:00:30', reason: 'blur 2', durationMs: 2500, penalized: true },
      { time: '10:00:40', reason: 'blur 3', durationMs: 3000, penalized: true },
    ],
  };

  const resOk = sanitizeAntiCheatSummary(toleratedAndThreePenalized, {
    antiCheatMode: 'warn_threshold',
    maxBlurWarnings: 3,
  });
  assert.equal(resOk.penalizedIncidents, 3);
  assert.equal(resOk.toleratedIncidents, 2);
  assert.equal(resOk.cheated, false);

  const fourPenalized = {
    incidents: [
      ...toleratedAndThreePenalized.incidents,
      { time: '10:00:50', reason: 'blur 4', durationMs: 2600, penalized: true },
    ],
  };
  const resCheated = sanitizeAntiCheatSummary(fourPenalized, {
    antiCheatMode: 'warn_threshold',
    maxBlurWarnings: 3,
  });
  assert.equal(resCheated.cheated, true);

  const resStrict = sanitizeAntiCheatSummary(
    { incidents: [{ time: '10:00:20', reason: '<b>blur</b>', durationMs: 2000, penalized: true }] },
    { antiCheatMode: 'strict', maxBlurWarnings: 3 }
  );
  assert.equal(resStrict.cheated, true);
  assert.equal(resStrict.incidents[0].reason, 'blur');

  const resOff = sanitizeAntiCheatSummary(fourPenalized, { antiCheatMode: 'off' });
  assert.equal(resOff.cheated, false);
});

test('evaluateQuizSubmission clamps durationSec and marks timedOut', () => {
  const res = evaluateQuizSubmission({
    quizData: { settings: { timeLimitMinutes: 5, passingScorePercent: 60 } },
    keyAnswers: [{ questionId: 'q1', type: 'multiple_choice', points: 1, answerKey: { correctIndex: 0 } }],
    answers: { q1: 0 },
    durationSec: 9999,
    timedOut: false,
    antiCheat: { incidents: [] },
  });
  assert.equal(res.safeDurationSec, 360);
  assert.equal(res.timedOut, true);
  assert.equal(res.score, 1);
  assert.equal(res.grade, 1);
});

function createMockDb(initialData) {
  const store = {
    quizPins: new Map(Object.entries(initialData.quizPins || {})),
    quizzes: new Map(Object.entries(initialData.quizzes || {})),
    quizAnswerKeys: new Map(Object.entries(initialData.quizAnswerKeys || {})),
    attempts: new Map(Object.entries(initialData.attempts || {})),
    users: new Map(Object.entries(initialData.users || {})),
  };
  let attemptAutoId = 1;

  function makeQuery(colName, filters = []) {
    return {
      where(field, op, val) {
        return makeQuery(colName, [...filters, { field, op, val }]);
      },
      limit(n) {
        return {
          async get() {
            const docs = Array.from(store[colName].entries())
              .filter(([, data]) =>
                filters.every((f) => (f.op === '==' ? data[f.field] === f.val : true))
              )
              .slice(0, n)
              .map(([id, data]) => ({ id, exists: true, data: () => data }));
            return { empty: docs.length === 0, docs };
          },
        };
      },
      async get() {
        const docs = Array.from(store[colName].entries())
          .filter(([, data]) =>
            filters.every((f) => (f.op === '==' ? data[f.field] === f.val : true))
          )
          .map(([id, data]) => ({ id, exists: true, data: () => data }));
        return { empty: docs.length === 0, docs };
      },
    };
  }

  return {
    store,
    collection(name) {
      return {
        doc(id) {
          const docId = id || `attempt_${attemptAutoId++}`;
          return {
            id: docId,
            __col: name,
            async get() {
              const data = store[name]?.get(docId);
              return { id: docId, exists: Boolean(data), data: () => data };
            },
          };
        },
        where(field, op, val) {
          return makeQuery(name, [{ field, op, val }]);
        },
      };
    },
    async runTransaction(fn) {
      const tx = {
        async get(qOrRef) {
          return qOrRef.get();
        },
        set(ref, data, opts) {
          if (opts?.merge) {
            const prev = store[ref.__col].get(ref.id) || {};
            store[ref.__col].set(ref.id, { ...prev, ...data });
          } else {
            store[ref.__col].set(ref.id, data);
          }
        },
      };
      return fn(tx);
    },
  };
}

const FieldValueStub = {
  serverTimestamp: () => 'SERVER_TS',
  increment: (n) => ({ __inc: n }),
};

test('submitQuizAttempt handler supports PIN lookup, zero-auth, school auth, and reads /quizAnswerKeys only', async () => {
  const db = createMockDb({
    quizPins: {
      '482910': { pin: '482910', quizId: 'quiz-open', isActive: true },
      '999111': { pin: '999111', quizId: 'quiz-exam', isActive: true },
      '000111': { pin: '000111', quizId: 'quiz-closed', isActive: false },
    },
    quizzes: {
      // Notice intentionally NO answerKey on /quizzes/*
      'quiz-open': {
        quizId: 'quiz-open',
        pin: '482910',
        isActive: true,
        requireSchoolAuth: false,
        ownerUid: 'teacher-1',
        settings: { antiCheatMode: 'warn_threshold', maxBlurWarnings: 3, passingScorePercent: 60 },
      },
      'quiz-exam': {
        quizId: 'quiz-exam',
        pin: '999111',
        isActive: true,
        requireSchoolAuth: true,
        maxAttempts: 1,
        ownerUid: 'teacher-1',
        settings: { antiCheatMode: 'warn_threshold', maxBlurWarnings: 3, passingScorePercent: 60 },
      },
      'quiz-closed': {
        quizId: 'quiz-closed',
        pin: '000111',
        isActive: false,
        requireSchoolAuth: false,
        ownerUid: 'teacher-1',
      },
    },
    quizAnswerKeys: {
      'quiz-open': {
        quizId: 'quiz-open',
        answers: [
          {
            questionId: 'q1',
            type: 'short_answer',
            points: 2,
            answerKey: { expectedText: 'grep', acceptedVariants: ['egrep'] },
            explanation: 'grep filtruje řádky.',
          },
        ],
      },
      'quiz-exam': {
        quizId: 'quiz-exam',
        answers: [
          {
            questionId: 'q1',
            type: 'multiple_choice',
            points: 1,
            answerKey: { correctIndex: 1 },
          },
        ],
      },
    },
  });

  const handler = createSubmitQuizAttemptHandler({ db, FieldValue: FieldValueStub });

  // 1. Zero-auth student submits by 6-digit PIN
  const openRes = await handler({
    data: {
      pin: '482910',
      answers: { q1: 'EGREP' },
      studentName: '<b>Karel Nový</b>',
      studentSessionId: 'sess-1',
      durationSec: 42,
    },
    auth: null,
  });
  assert.equal(openRes.quizId, 'quiz-open');
  assert.equal(openRes.score, 2);
  assert.equal(openRes.grade, 1);
  assert.equal(openRes.review[0].explanation, 'grep filtruje řádky.');
  assert.equal(db.store.attempts.get(openRes.attemptId).studentName, 'Karel Nový');
  assert.equal(db.store.attempts.get(openRes.attemptId).authMode, 'zero_auth');

  // 2. Closed PIN rejected
  await assert.rejects(
    () => handler({ data: { pin: '000111', answers: {} }, auth: null }),
    (err) => err.code === 'permission-denied'
  );

  // 3. Unknown PIN rejected
  await assert.rejects(
    () => handler({ data: { pin: '123456', answers: {} }, auth: null }),
    (err) => err.code === 'not-found'
  );

  // 4. Exam mode rejects unauthenticated & gmail.com
  await assert.rejects(
    () => handler({ data: { pin: '999111', answers: { q1: 1 } }, auth: null }),
    (err) => err.code === 'unauthenticated'
  );
  await assert.rejects(
    () =>
      handler({
        data: { pin: '999111', answers: { q1: 1 } },
        auth: { uid: 's1', token: { email: 'student@gmail.com', email_verified: true } },
      }),
    (err) => err.code === 'permission-denied'
  );

  // 5. Exam mode accepts @skolakrizik.cz and enforces maxAttempts = 1
  const examRes = await handler({
    data: { pin: '999111', answers: { q1: 1 }, durationSec: 20 },
    auth: { uid: 'stu-uid', token: { email: 'jan.novak@skolakrizik.cz', email_verified: true } },
  });
  assert.equal(examRes.score, 1);
  assert.equal(db.store.attempts.get(examRes.attemptId).authMode, 'school_sso');

  await assert.rejects(
    () =>
      handler({
        data: { pin: '999111', answers: { q1: 1 }, durationSec: 20 },
        auth: { uid: 'stu-uid', token: { email: 'jan.novak@skolakrizik.cz', email_verified: true } },
      }),
    (err) => err.code === 'resource-exhausted'
  );
});

test('sanitizeAntiCheatSummary counts penalized incidents before 100-item slice and enforces graceMs >= 1500ms', () => {
  const tolerated = Array.from({ length: 100 }, (_, i) => ({
    time: `10:00:${String(i % 60).padStart(2, '0')}`,
    reason: 'brief flicker',
    durationMs: 200,
    penalized: false,
  }));
  const penalizedTrailing = Array.from({ length: 4 }, (_, i) => ({
    time: `10:05:0${i}`,
    reason: `tab switch ${i + 1}`,
    durationMs: 3000,
    penalized: true,
  }));

  const paddedRes = sanitizeAntiCheatSummary(
    { mode: 'off', cheated: false, incidents: [...tolerated, ...penalizedTrailing] },
    { antiCheatMode: 'warn_threshold', maxBlurWarnings: 3 }
  );
  assert.equal(paddedRes.totalIncidents, 104);
  assert.equal(paddedRes.penalizedIncidents, 4);
  assert.equal(paddedRes.toleratedIncidents, 100);
  assert.equal(paddedRes.cheated, true);
  assert.equal(paddedRes.incidents.length, 100);
  assert.equal(paddedRes.incidents.filter((i) => i.penalized).length, 4);

  // Forged penalized: false with durationMs >= 1500ms must still be penalized server-side
  const forgedDurationRes = sanitizeAntiCheatSummary(
    {
      incidents: [
        { time: '10:01:00', reason: 'alt-tab 1', durationMs: 1500, penalized: false },
        { time: '10:02:00', reason: 'alt-tab 2', durationMs: 2500, penalized: false },
        { time: '10:03:00', reason: 'alt-tab 3', durationMs: 4000, penalized: false },
        { time: '10:04:00', reason: 'alt-tab 4', durationMs: 5000, penalized: false },
      ],
    },
    { antiCheatMode: 'warn_threshold', maxBlurWarnings: 3 }
  );
  assert.equal(forgedDurationRes.penalizedIncidents, 4);
  assert.equal(forgedDurationRes.cheated, true);
});

test('gradeQuestion true_false rejects whitespace/unrecognized tokens and submitQuizAttempt requires email_verified === true', async () => {
  const tfKey = { questionId: 'qtf', type: 'true_false', points: 1, answerKey: { correctIndex: 1 } };
  assert.equal(gradeQuestion(tfKey, '   ').isCorrect, false);
  assert.equal(gradeQuestion(tfKey, '   ').normalizedAnswer, null);
  assert.equal(gradeQuestion(tfKey, 'nevim').isCorrect, false);
  assert.equal(gradeQuestion(tfKey, 'nevim').normalizedAnswer, null);
  assert.equal(gradeQuestion(tfKey, 'nepravda').isCorrect, true);
  assert.equal(gradeQuestion(tfKey, 1).isCorrect, true);
  assert.equal(gradeQuestion(tfKey, 0).isCorrect, false);

  const db = createMockDb({
    quizPins: { '999111': { pin: '999111', quizId: 'quiz-exam', isActive: true } },
    quizzes: {
      'quiz-exam': {
        quizId: 'quiz-exam',
        pin: '999111',
        isActive: true,
        requireSchoolAuth: true,
        ownerUid: 'teacher-1',
      },
    },
    quizAnswerKeys: {
      'quiz-exam': {
        quizId: 'quiz-exam',
        answers: [{ questionId: 'q1', type: 'multiple_choice', points: 1, answerKey: { correctIndex: 0 } }],
      },
    },
  });
  const handler = createSubmitQuizAttemptHandler({ db, FieldValue: FieldValueStub });

  await assert.rejects(
    () =>
      handler({
        data: { pin: '999111', answers: { q1: 0 } },
        auth: { uid: 'stu-no-claim', token: { email: 'jan.novak@skolakrizik.cz' } },
      }),
    (err) => err.code === 'permission-denied'
  );
  await assert.rejects(
    () =>
      handler({
        data: { pin: '999111', answers: { q1: 0 } },
        auth: { uid: 'stu-unverified', token: { email: 'jan.novak@skolakrizik.cz', email_verified: false } },
      }),
    (err) => err.code === 'permission-denied'
  );
});
