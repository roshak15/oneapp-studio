'use strict';

const DEFAULT_GRADING_SCALE = {
  1: 91,
  2: 75,
  3: 58,
  4: 41,
};

const DEFAULT_ANTI_CHEAT = {
  mode: 'warn_threshold',
  maxBlurWarnings: 3,
  graceMs: 1500,
};

function stripHtmlTags(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, '').trim().slice(0, maxLen);
}

function normalizeShortAnswer(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function parseBooleanAnswer(val) {
  if (typeof val === 'number') {
    if (val === 0) return true;
    if (val === 1) return false;
    return null;
  }
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = normalizeShortAnswer(val);
    if (!normalized) return null;
    if (['true', 'pravda', 'ano', '1'].includes(normalized)) return true;
    if (['false', 'nepravda', 'ne', '0'].includes(normalized)) return false;
  }
  return null;
}

function calculateCzechGrade(
  percent,
  cheated,
  gradingScale = DEFAULT_GRADING_SCALE,
  score = 1,
  maxScore = 1
) {
  if (cheated || maxScore <= 0 || score <= 0) return 5;
  const scale = gradingScale || DEFAULT_GRADING_SCALE;
  if (percent >= (scale[1] ?? 91)) return 1;
  if (percent >= (scale[2] ?? 75)) return 2;
  if (percent >= (scale[3] ?? 58)) return 3;
  if (percent >= (scale[4] ?? 41)) return 4;
  return 5;
}

function sanitizeAntiCheatSummary(rawAntiCheat, quizSettings) {
  const rawMode = quizSettings?.antiCheatMode ?? rawAntiCheat?.mode ?? DEFAULT_ANTI_CHEAT.mode;
  const mode =
    rawMode === 'off' || rawMode === 'strict' || rawMode === 'warn_threshold'
      ? rawMode
      : DEFAULT_ANTI_CHEAT.mode;

  const rawMax = Number(quizSettings?.maxBlurWarnings ?? DEFAULT_ANTI_CHEAT.maxBlurWarnings);
  const maxBlurWarnings =
    Number.isFinite(rawMax) && rawMax >= 1 ? Math.floor(rawMax) : DEFAULT_ANTI_CHEAT.maxBlurWarnings;

  const rawIncidents = Array.isArray(rawAntiCheat?.incidents) ? rawAntiCheat.incidents : [];
  const normalizedAll = rawIncidents.map((inc) => {
    const durationRaw = Number(inc?.durationMs ?? 0);
    const durationMs =
      Number.isFinite(durationRaw) && durationRaw >= 0 ? Math.round(durationRaw) : 0;
    const penalized =
      mode !== 'off' && (Boolean(inc?.penalized) || durationMs >= DEFAULT_ANTI_CHEAT.graceMs);
    return {
      time: stripHtmlTags(String(inc?.time || ''), 40),
      reason: stripHtmlTags(String(inc?.reason || ''), 200),
      durationMs,
      penalized,
    };
  });

  const penalizedAll = normalizedAll.filter((i) => i.penalized);
  const toleratedAll = normalizedAll.filter((i) => !i.penalized);
  const penalizedIncidents = penalizedAll.length;
  const toleratedIncidents = toleratedAll.length;
  const totalIncidents = normalizedAll.length;

  const incidents =
    normalizedAll.length <= 100
      ? normalizedAll
      : [
          ...penalizedAll.slice(0, 100),
          ...toleratedAll.slice(0, Math.max(0, 100 - Math.min(100, penalizedAll.length))),
        ];

  let cheated = false;
  if (mode === 'off') {
    cheated = false;
  } else if (mode === 'strict') {
    cheated = Boolean(rawAntiCheat?.cheated) || penalizedIncidents >= 1;
  } else {
    cheated = Boolean(rawAntiCheat?.cheated) || penalizedIncidents > maxBlurWarnings;
  }

  const cheatReason = cheated
    ? stripHtmlTags(
        String(
          rawAntiCheat?.cheatReason ||
            penalizedAll[0]?.reason ||
            'Překročen limit opuštění okna testu'
        ),
        200
      )
    : null;

  return {
    mode,
    maxBlurWarnings,
    graceMs: DEFAULT_ANTI_CHEAT.graceMs,
    totalIncidents,
    penalizedIncidents,
    toleratedIncidents,
    cheated,
    cheatReason,
    incidents,
  };
}

function resolveOptionIndex(rawIdx, optionOrder) {
  if (typeof rawIdx !== 'number' || !Number.isInteger(rawIdx) || rawIdx < 0) {
    return null;
  }
  if (Array.isArray(optionOrder)) {
    if (rawIdx >= optionOrder.length) return null;
    const mapped = optionOrder[rawIdx];
    return typeof mapped === 'number' && Number.isInteger(mapped) ? mapped : null;
  }
  return rawIdx;
}

function gradeQuestion(answerEntry, rawStudentAnswer, optionOrder) {
  const questionId = String(answerEntry?.questionId || answerEntry?.id || '');
  const type = String(answerEntry?.type || 'multiple_choice');
  const rawPoints = Number(answerEntry?.points ?? 1);
  const maxPoints = Number.isFinite(rawPoints) && rawPoints > 0 ? rawPoints : 1;
  const answerKey = answerEntry?.answerKey || {};

  let isCorrect = false;
  let normalizedAnswer = rawStudentAnswer ?? null;
  let needsManualReview = false;

  if (type === 'multiple_choice') {
    const resolved = resolveOptionIndex(rawStudentAnswer, optionOrder);
    normalizedAnswer = resolved;
    const target = typeof answerKey.correctIndex === 'number' ? answerKey.correctIndex : 0;
    isCorrect = resolved !== null && resolved === target;
  } else if (type === 'multiple_select') {
    const arr = Array.isArray(rawStudentAnswer) ? rawStudentAnswer : [];
    const mappedList = arr
      .map((item) => resolveOptionIndex(item, optionOrder))
      .filter((idx) => idx !== null);
    const userSet = new Set(mappedList);
    normalizedAnswer = Array.from(userSet).sort((a, b) => a - b);
    const expectedArr = Array.isArray(answerKey.correctIndices) ? answerKey.correctIndices : [];
    const correctSet = new Set(expectedArr.filter((n) => typeof n === 'number' && Number.isInteger(n)));
    isCorrect =
      correctSet.size > 0 &&
      correctSet.size === userSet.size &&
      Array.from(correctSet).every((idx) => userSet.has(idx));
  } else if (type === 'true_false') {
    const parsedActual = parseBooleanAnswer(rawStudentAnswer);
    if (parsedActual === null) {
      isCorrect = false;
      normalizedAnswer = null;
    } else {
      const expectedTrue =
        typeof answerKey.correctIndex === 'number'
          ? answerKey.correctIndex === 0
          : parseBooleanAnswer(answerKey.expectedText) === true;
      normalizedAnswer = parsedActual ? 0 : 1;
      isCorrect = expectedTrue === parsedActual;
    }
  } else if (type === 'short_answer') {
    const actual = normalizeShortAnswer(rawStudentAnswer);
    normalizedAnswer = stripHtmlTags(String(rawStudentAnswer ?? ''), 500);
    const candidates = [
      answerKey.expectedText,
      ...(Array.isArray(answerKey.acceptedVariants) ? answerKey.acceptedVariants : []),
    ]
      .map(normalizeShortAnswer)
      .filter(Boolean);
    isCorrect = actual.length > 0 && candidates.includes(actual);
  } else if (type === 'open_ended') {
    const actualText = String(rawStudentAnswer ?? '').trim();
    normalizedAnswer = actualText.slice(0, 4000);
    isCorrect = actualText.length >= 15;
    needsManualReview = true;
  }

  return {
    questionId,
    type,
    isCorrect,
    earnedPoints: isCorrect ? maxPoints : 0,
    maxPoints,
    normalizedAnswer,
    needsManualReview,
  };
}

function evaluateQuizSubmission({
  quizData,
  keyAnswers,
  answers = {},
  optionOrders = {},
  durationSec = 0,
  timedOut = false,
  antiCheat = null,
}) {
  const settings = quizData?.settings || {};
  const timeLimitMinutes = Number(settings.timeLimitMinutes ?? quizData?.timeLimit ?? 0);
  const limitSec = timeLimitMinutes > 0 ? timeLimitMinutes * 60 + 60 : 86400;
  const parsedDuration = Number(durationSec) || 0;
  const safeDurationSec = Math.max(0, Math.min(Math.round(parsedDuration), limitSec));
  const resolvedTimedOut = Boolean(timedOut) || (timeLimitMinutes > 0 && parsedDuration > limitSec);

  const antiCheatLog = sanitizeAntiCheatSummary(antiCheat, settings);
  const safeAnswers =
    answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {};
  const safeOptionOrders =
    optionOrders && typeof optionOrders === 'object' && !Array.isArray(optionOrders)
      ? optionOrders
      : {};

  const list = Array.isArray(keyAnswers) ? keyAnswers : [];
  const questionResults = [];
  const normalizedAnswers = {};
  const review = [];

  for (const entry of list) {
    const qId = String(entry.questionId || entry.id || '');
    const rawAns = safeAnswers[qId];
    const optOrder = safeOptionOrders[qId];
    const graded = gradeQuestion(entry, rawAns, optOrder);

    questionResults.push({
      questionId: graded.questionId,
      type: graded.type,
      isCorrect: graded.isCorrect,
      earnedPoints: graded.earnedPoints,
      maxPoints: graded.maxPoints,
      needsManualReview: graded.needsManualReview,
    });
    normalizedAnswers[qId] = graded.normalizedAnswer;

    review.push({
      questionId: qId,
      type: graded.type,
      isCorrect: graded.isCorrect,
      earnedPoints: graded.earnedPoints,
      maxPoints: graded.maxPoints,
      needsManualReview: graded.needsManualReview,
      answerKey: {
        ...(entry.answerKey?.correctIndex !== undefined
          ? { correctIndex: entry.answerKey.correctIndex }
          : {}),
        ...(Array.isArray(entry.answerKey?.correctIndices)
          ? { correctIndices: [...entry.answerKey.correctIndices] }
          : {}),
        ...(entry.answerKey?.expectedText !== undefined
          ? { expectedText: entry.answerKey.expectedText }
          : {}),
        ...(Array.isArray(entry.answerKey?.acceptedVariants)
          ? { acceptedVariants: [...entry.answerKey.acceptedVariants] }
          : {}),
      },
      explanation: entry.explanation || '',
    });
  }

  const maxScore = questionResults.reduce((sum, r) => sum + r.maxPoints, 0);
  const score = questionResults.reduce((sum, r) => sum + r.earnedPoints, 0);
  const pct = maxScore > 0 ? (score * 100) / maxScore : 0;
  const percent = Math.round(pct);
  const grade = calculateCzechGrade(
    pct,
    antiCheatLog.cheated,
    quizData?.gradingScale || DEFAULT_GRADING_SCALE,
    score,
    maxScore
  );

  const passingPercent = Number(settings.passingScorePercent ?? 60);
  const passed = !antiCheatLog.cheated && maxScore > 0 && percent >= passingPercent;

  return {
    score,
    maxScore,
    percent,
    grade,
    passed,
    cheated: antiCheatLog.cheated,
    cheatReason: antiCheatLog.cheatReason,
    safeDurationSec,
    timedOut: resolvedTimedOut,
    antiCheatLog,
    normalizedAnswers,
    questionResults,
    review,
  };
}

module.exports = {
  DEFAULT_GRADING_SCALE,
  DEFAULT_ANTI_CHEAT,
  stripHtmlTags,
  normalizeShortAnswer,
  calculateCzechGrade,
  sanitizeAntiCheatSummary,
  gradeQuestion,
  evaluateQuizSubmission,
};
