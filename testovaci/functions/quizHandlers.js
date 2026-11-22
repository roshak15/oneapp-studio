'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { evaluateQuizSubmission, stripHtmlTags } = require('./quizGrading');

const QUIZ_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const PIN_REGEX = /^\d{6}$/;

function createSubmitQuizAttemptHandler({ db, FieldValue }) {
  return async (request) => {
    const data = request?.data || {};
    const auth = request?.auth || null;

    const rawQuizId = typeof data.quizId === 'string' ? data.quizId.trim() : '';
    const rawPin = typeof data.pin === 'string' ? data.pin.trim() : '';

    if (rawQuizId && !QUIZ_ID_REGEX.test(rawQuizId)) {
      throw new HttpsError('invalid-argument', 'Neplatné ID kvízu.');
    }
    if (rawPin && !PIN_REGEX.test(rawPin)) {
      throw new HttpsError('invalid-argument', 'PIN kód musí mít přesně 6 číslic.');
    }
    if (!rawQuizId && !rawPin) {
      throw new HttpsError('invalid-argument', 'Chybí ID kvízu nebo 6místný PIN kód.');
    }

    if (
      !data.answers ||
      typeof data.answers !== 'object' ||
      Array.isArray(data.answers)
    ) {
      throw new HttpsError('invalid-argument', 'Odpovědi musí být předány jako objekt.');
    }

    let resolvedQuizId = rawQuizId;
    if (!resolvedQuizId && rawPin) {
      const pinSnap = await db.collection('quizPins').doc(rawPin).get();
      if (pinSnap.exists) {
        const pinData = pinSnap.data() || {};
        if (pinData.isActive === false) {
          throw new HttpsError(
            'permission-denied',
            'Tento test byl učitelem uzavřen a nelze jej odevzdat.'
          );
        }
        resolvedQuizId = String(pinData.quizId || '');
      }

      if (!resolvedQuizId) {
        const fallbackQuery = await db
          .collection('quizzes')
          .where('pin', '==', rawPin)
          .where('isActive', '==', true)
          .limit(1)
          .get();
        if (!fallbackQuery.empty) {
          resolvedQuizId = fallbackQuery.docs[0].id;
        }
      }
    }

    if (!resolvedQuizId || !QUIZ_ID_REGEX.test(resolvedQuizId)) {
      throw new HttpsError('not-found', 'Kvíz pro zadaný PIN nebo odkaz nebyl nalezen.');
    }

    const quizSnap = await db.collection('quizzes').doc(resolvedQuizId).get();
    if (!quizSnap.exists) {
      throw new HttpsError('not-found', 'Kvíz nebyl nalezen.');
    }
    const quizData = quizSnap.data() || {};
    if (quizData.isActive === false) {
      throw new HttpsError(
        'permission-denied',
        'Tento test je uzavřen a nelze jej odevzdat.'
      );
    }

    const requireSchoolAuth = Boolean(
      quizData.requireSchoolAuth ?? quizData.settings?.requireSchoolAuth
    );
    const rawEmail = auth?.token?.email ? String(auth.token.email).trim().toLowerCase() : '';
    const isSchoolEmail =
      rawEmail.endsWith('@skolakrizik.cz') && auth?.token?.email_verified === true;

    let authMode = 'zero_auth';
    let studentUid = null;
    let studentEmail = null;

    if (requireSchoolAuth) {
      if (!auth || !rawEmail) {
        throw new HttpsError(
          'unauthenticated',
          'Tento test vyžaduje přihlášení školním účtem @skolakrizik.cz.'
        );
      }
      if (!isSchoolEmail) {
        throw new HttpsError(
          'permission-denied',
          'Přístup povolen pouze pro ověřené školní účty @skolakrizik.cz.'
        );
      }
      authMode = 'school_sso';
      studentUid = auth.uid || null;
      studentEmail = rawEmail;
    } else if (auth && isSchoolEmail) {
      authMode = 'school_sso';
      studentUid = auth.uid || null;
      studentEmail = rawEmail;
    }

    const studentName =
      stripHtmlTags(String(data.studentName || ''), 80) ||
      stripHtmlTags(String(auth?.token?.name || ''), 80) ||
      studentEmail ||
      'Anonymní student';
    const studentClass = stripHtmlTags(String(data.studentClass || ''), 24);
    const studentSessionId = stripHtmlTags(String(data.studentSessionId || ''), 128) || null;

    // Tajný klíč odpovědí se čte VÝHRADNĚ ze serverové kolekce /quizAnswerKeys/{quizId}
    const answerKeySnap = await db.collection('quizAnswerKeys').doc(resolvedQuizId).get();
    if (!answerKeySnap.exists) {
      throw new HttpsError(
        'failed-precondition',
        'Klíč správných odpovědí pro tento kvíz není na serveru připraven.'
      );
    }
    const answerKeyDoc = answerKeySnap.data() || {};
    const keyAnswers = Array.isArray(answerKeyDoc.answers) ? answerKeyDoc.answers : [];

    const evaluation = evaluateQuizSubmission({
      quizData,
      keyAnswers,
      answers: data.answers,
      optionOrders: data.optionOrders,
      durationSec: data.durationSec,
      timedOut: data.timedOut,
      antiCheat: data.antiCheat,
    });

    const maxAttemptsRaw = Number(
      quizData.maxAttempts ?? quizData.settings?.maxAttempts ?? 0
    );
    const maxAttempts =
      Number.isFinite(maxAttemptsRaw) && maxAttemptsRaw > 0
        ? Math.floor(maxAttemptsRaw)
        : 0;

    let attemptId = '';

    await db.runTransaction(async (transaction) => {
      let existingCount = 0;

      if (maxAttempts > 0) {
        if (authMode === 'school_sso' && studentUid) {
          const snap = await transaction.get(
            db
              .collection('attempts')
              .where('quizId', '==', resolvedQuizId)
              .where('studentUid', '==', studentUid)
          );
          existingCount = snap.docs.length;
        } else if (studentSessionId) {
          const snap = await transaction.get(
            db
              .collection('attempts')
              .where('quizId', '==', resolvedQuizId)
              .where('studentSessionId', '==', studentSessionId)
          );
          existingCount = snap.docs.length;
        }

        if (existingCount >= maxAttempts) {
          throw new HttpsError(
            'resource-exhausted',
            `Byl vyčerpán maximální počet pokusů pro tento test (${existingCount}/${maxAttempts}).`
          );
        }
      }

      const attemptRef = db.collection('attempts').doc();
      attemptId = attemptRef.id;

      transaction.set(attemptRef, {
        quizId: resolvedQuizId,
        pin: quizData.pin || rawPin || null,
        workspaceId: quizData.workspaceId || null,
        ownerUid: quizData.ownerUid || answerKeyDoc.ownerUid || null,
        studentUid,
        studentEmail,
        studentName,
        studentClass,
        studentSessionId,
        attemptNumber: existingCount + 1,
        authMode,
        score: evaluation.score,
        maxScore: evaluation.maxScore,
        percent: evaluation.percent,
        grade: evaluation.grade,
        passed: evaluation.passed,
        cheated: evaluation.cheated,
        cheatReason: evaluation.cheatReason,
        antiCheatLog: evaluation.antiCheatLog,
        answers: evaluation.normalizedAnswers,
        questionResults: evaluation.questionResults,
        durationSec: evaluation.safeDurationSec,
        timedOut: evaluation.timedOut,
        submittedAt: FieldValue.serverTimestamp(),
        status: 'finished',
      });

      if (studentUid) {
        const userRef = db.collection('users').doc(studentUid);
        transaction.set(
          userRef,
          {
            attemptCount: {
              [resolvedQuizId]: FieldValue.increment(1),
            },
          },
          { merge: true }
        );
      }
    });

    return {
      attemptId,
      quizId: resolvedQuizId,
      score: evaluation.score,
      maxScore: evaluation.maxScore,
      percent: evaluation.percent,
      grade: evaluation.grade,
      passed: evaluation.passed,
      cheated: evaluation.cheated,
      cheatReason: evaluation.cheatReason,
      antiCheatSummary: {
        mode: evaluation.antiCheatLog.mode,
        maxBlurWarnings: evaluation.antiCheatLog.maxBlurWarnings,
        totalIncidents: evaluation.antiCheatLog.totalIncidents,
        penalizedIncidents: evaluation.antiCheatLog.penalizedIncidents,
        toleratedIncidents: evaluation.antiCheatLog.toleratedIncidents,
      },
      review: evaluation.review,
    };
  };
}

function createSubmitQuizAttemptFunction({ db, FieldValue }) {
  return onCall(
    { region: 'us-central1', cors: true },
    createSubmitQuizAttemptHandler({ db, FieldValue })
  );
}

module.exports = {
  QUIZ_ID_REGEX,
  PIN_REGEX,
  createSubmitQuizAttemptHandler,
  createSubmitQuizAttemptFunction,
};
