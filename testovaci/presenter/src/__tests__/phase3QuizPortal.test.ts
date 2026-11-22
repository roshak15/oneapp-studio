import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import {
  extractPrivateAnswerKey,
  stripAnswerKeysForStudent,
  stripLegacyDocumentForStudentQuiz,
  stripStudyDocumentForPublicRead,
  verifyNoAnswerKeyLeak,
} from '../features/quiz/quizPayload';
import {
  gradeQuizLocally,
  lookupQuizByPinOrId,
  normalizePin,
  prepareStudentQuizSession,
  submitQuizAttemptClient,
} from '../features/quiz/quizGradingService';
import { StudentQuizRunner } from '../features/quiz/StudentQuizRunner';
import {
  StudentLabPage,
  StudentPlayLanding,
  StudentQuizPage,
  StudentReadPage,
} from '../app/RoutePages';
import { StudentSharePanel } from '../features/publish/StudentSharePanel';
import { publishDocumentSnapshot } from '../features/publish/studentShareService';
import { NotificationProvider } from '../shared/ui/notifications';
import { renderClientToHtml } from './testDomHelper';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';
import type { QuizBank } from '../core/types/content';
import type { StudyDocument } from '../core/types/document';

function sampleQuizBank(): QuizBank {
  return {
    id: 'qb-1',
    projectId: 'ws-1',
    title: 'Linux Bash Test',
    settings: {
      shuffleQuestions: false,
      shuffleOptions: true,
      antiCheatMode: 'warn_threshold',
      maxBlurWarnings: 3,
      timeLimitMinutes: 10,
      passingScorePercent: 60,
      requireSchoolAuth: false,
    },
    questions: [
      {
        id: 'q-mc',
        order: 0,
        type: 'multiple_choice',
        prompt: 'Který příkaz vypíše aktuální adresář?',
        options: ['cd', 'pwd', 'ls', 'cat'],
        points: 1,
        difficulty: 'easy',
        answerKey: { correctIndex: 1 },
        explanation: 'pwd = print working directory',
      },
      {
        id: 'q-ms',
        order: 1,
        type: 'multiple_select',
        prompt: 'Vyber platné shelly:',
        options: ['bash', 'zsh', 'nginx', 'dash'],
        points: 2,
        difficulty: 'medium',
        answerKey: { correctIndices: [0, 1, 3] },
      },
      {
        id: 'q-tf',
        order: 2,
        type: 'true_false',
        prompt: 'Bash je výchozí login shell na většině Linux distribucí.',
        points: 1,
        difficulty: 'easy',
        answerKey: { correctIndex: 0 },
      },
      {
        id: 'q-sa',
        order: 3,
        type: 'short_answer',
        prompt: 'Jaký příkaz filtruje řádky podle regulárního výrazu?',
        points: 2,
        difficulty: 'medium',
        answerKey: { expectedText: 'grep', acceptedVariants: ['egrep', 'grep -E'] },
      },
      {
        id: 'q-oe',
        order: 4,
        type: 'open_ended',
        prompt: 'Vysvětlete rozdíl mezi stdout a stderr.',
        points: 2,
        difficulty: 'hard',
        answerKey: { expectedText: 'FD 1 vs FD 2' },
      },
    ],
    sync: {
      localDraftId: 'draft-1',
      deviceId: 'dev-1',
      ownerUid: 'guest',
      visibility: 'private',
      contentHash: 'h',
      baseRevision: 0,
      localRevision: 1,
      updatedAt: '2026-11-20T12:00:00Z',
      syncStatus: 'local',
    },
  };
}

function sampleLegacyDoc(): StudyDocument {
  return {
    id: 'doc-1',
    title: 'Bash výpisky',
    subject: 'Operační systémy',
    author: 'Učitel',
    school: 'SPŠE Křižíka',
    date: '2026-11-20',
    tags: ['linux'],
    summary: 'Základy shellu',
    learning_objectives: ['Ovládat bash'],
    sections: [{ id: 'sec-1', title: 'Shell', level: 2, content: 'Text lekce' }],
    review_questions: [],
    quiz_bank: [
      {
        id: 'q1',
        type: 'short_answer',
        text: 'Příkaz?',
        correct_answer: 'ls',
        accepted_variants: ['ls -la'],
        points: 1,
        feedback: 'ls vypíše soubory',
      },
    ],
  };
}

describe('Phase 3 Track B — Quiz Payload Stripping, PIN Lookup, Runner & Student Portal', () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetForTests();
    useLibraryStore.getState().resetForTests();
    useAuthSyncStore.setState({ authStatus: 'guest', user: null, isTeacherVerified: false });
    setStorageDriverForTests(createInMemoryStorageDriver());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetStorageClientForTests();
  });

  it('strips answer keys across all 5 question types and passes verifyNoAnswerKeyLeak', () => {
    const qb = sampleQuizBank();
    const stripped = stripAnswerKeysForStudent(qb, {
      quizId: 'quiz-123',
      pin: '482910',
      isActive: true,
    });

    const leakCheck = verifyNoAnswerKeyLeak(stripped);
    expect(leakCheck).toEqual({ safe: true, leakedKeys: [] });
    expect(stripped.questions).toHaveLength(5);
    expect(JSON.stringify(stripped)).not.toContain('grep -E');
    expect(JSON.stringify(stripped)).not.toContain('print working directory');

    const privateKey = extractPrivateAnswerKey(qb, 'uid-1', 'Ucitel@skolakrizik.cz', 'quiz-123');
    expect(privateKey.answers).toHaveLength(5);
    expect(privateKey.answers[3].answerKey.acceptedVariants).toEqual(['egrep', 'grep -E']);

    const strippedLegacy = stripLegacyDocumentForStudentQuiz(sampleLegacyDoc());
    expect(verifyNoAnswerKeyLeak(strippedLegacy)).toEqual({ safe: true, leakedKeys: [] });

    const publicDoc = stripStudyDocumentForPublicRead(sampleLegacyDoc());
    expect(publicDoc.quiz_bank).toBeUndefined();
    expect(publicDoc.quiz_settings).toBeUndefined();
  });

  it('validates 6-digit PINs and resolves local current, cloud mocked PIN, and IDB fallback', async () => {
    expect(normalizePin(' 482910 ')).toBe('482910');
    expect(normalizePin('12345')).toBeNull();
    expect(normalizePin('abcdef')).toBeNull();
    expect(normalizePin('')).toBeNull();

    // Cloud lookup via mocked PIN & quiz doc
    const qb = sampleQuizBank();
    const stripped = stripAnswerKeysForStudent(qb, { quizId: 'cloud-q1', pin: '482910' });
    const cloudRes = await lookupQuizByPinOrId('482910', {
      isConfigured: () => true,
      fetchRemoteQuizPin: async (pin) => (pin === '482910' ? { quizId: 'cloud-q1', isActive: true } : null),
      fetchRemoteQuizDoc: async (id) => (id === 'cloud-q1' ? stripped : null),
    });
    expect(cloudRes.status).toBe('found');
    if (cloudRes.status === 'found') {
      expect(cloudRes.source).toBe('cloud_graded');
      expect(cloudRes.payload.quizId).toBe('cloud-q1');
    }

    // Local IDB fallback via publishedTargets.studentQuizPin when offline/guest
    const bundle = await useLibraryStore.getState().createEmptyLesson({ title: 'PIN lekce' });
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    useWorkspaceStore.getState().updateDocument((d) => ({
      ...d,
      quiz_bank: sampleLegacyDoc().quiz_bank,
    }));
    await useWorkspaceStore.getState().updatePublishedTargets({
      studentQuizPin: '654321',
      studentQuizId: bundle.workspace.id,
      studentQuizActive: true,
    });

    const idbRes = await lookupQuizByPinOrId('654321', { isConfigured: () => false });
    expect(idbRes.status).toBe('found');
    if (idbRes.status === 'found') {
      expect(idbRes.source).toBe('local_preview');
      expect(idbRes.payload.pin).toBe('654321');
    }

    const currentRes = await lookupQuizByPinOrId('current');
    expect(currentRes.status).toBe('found');
  });

  it('prepareStudentQuizSession shuffles options with optionOrders and gradeQuizLocally / submitQuizAttemptClient map answers accurately', async () => {
    const qb = sampleQuizBank();
    const stripped = stripAnswerKeysForStudent(qb);
    const session = prepareStudentQuizSession(
      stripped.questions,
      { shuffleQuestions: false, shuffleOptions: true },
      () => 0.25
    );

    expect(session.optionOrders['q-mc']).toBeDefined();
    const displayedIdxForPwd = session.optionOrders['q-mc'].indexOf(1);
    const displayedIndicesForShells = [0, 1, 3].map((orig) =>
      session.optionOrders['q-ms'].indexOf(orig)
    );

    const localGraded = gradeQuizLocally(
      qb.questions,
      {
        'q-mc': displayedIdxForPwd,
        'q-ms': displayedIndicesForShells,
        'q-tf': 0,
        'q-sa': 'egrep',
        'q-oe': 'Stdout je standardní výstup (FD 1), stderr je chybový výstup (FD 2).',
      },
      qb.settings,
      undefined,
      session.optionOrders
    );

    expect(localGraded.score).toBe(8);
    expect(localGraded.maxScore).toBe(8);
    expect(localGraded.percent).toBe(100);
    expect(localGraded.grade).toBe(1);

    // Cloud graded call delegates to callable
    const callMock = vi.fn().mockResolvedValue({ ...localGraded, quizId: 'cloud-q1', attemptId: 'att-1' });
    const cloudOut = await submitQuizAttemptClient(
      {
        source: 'cloud_graded',
        submission: {
          quizId: 'cloud-q1',
          answers: { 'q-mc': displayedIdxForPwd },
          optionOrders: session.optionOrders,
          durationSec: 30,
          timedOut: false,
          studentSessionId: 's-1',
          antiCheat: {
            mode: 'warn_threshold',
            maxBlurWarnings: 3,
            cheated: false,
            cheatReason: null,
            incidents: [],
          },
        },
      },
      { callSubmitAttempt: callMock }
    );
    expect(callMock).toHaveBeenCalledOnce();
    expect(cloudOut.attemptId).toBe('att-1');
  });

  it('StudentQuizRunner hides anti-cheat override select in gradedMode and shows student name inputs', () => {
    const stripped = stripAnswerKeysForStudent(sampleQuizBank(), { pin: '482910' });
    const gradedHtml = renderToStaticMarkup(
      createElement(StudentQuizRunner, {
        quizPayload: stripped,
        gradedMode: true,
        onSubmitAttempt: async () => ({
          quizId: 'qb-1',
          score: 1,
          maxScore: 1,
          percent: 100,
          grade: 1,
          passed: true,
          cheated: false,
          cheatReason: null,
          antiCheatSummary: {
            mode: 'warn_threshold' as const,
            maxBlurWarnings: 3,
            totalIncidents: 0,
            penalizedIncidents: 0,
            toleratedIncidents: 0,
          },
          review: [],
        }),
      })
    );

    expect(gradedHtml).toContain('Jméno a příjmení studenta');
    expect(gradedHtml).toContain('Zásady testu (nastavil učitel)');
    expect(gradedHtml).not.toContain('aria-label="Režim ochrany testu"');
  });

  it('Student portal routes (/play, /play/quiz/:pin, /play/lab/:packId, /play/read/:shareId) and StudentSharePanel render cleanly without AuthGate', () => {
    const landingHtml = renderToStaticMarkup(
      createElement(
        NotificationProvider,
        null,
        createElement(
          MemoryRouter,
          { initialEntries: ['/play'] },
          createElement(Routes, null, createElement(Route, { path: '/play', element: createElement(StudentPlayLanding) }))
        )
      )
    );
    expect(landingHtml).toContain('Vstup pro studenty');
    expect(landingHtml).toContain('6místný PIN kvízu');

    const quizRouteHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/play/quiz/482910'] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/play/quiz/:quizIdOrPin', element: createElement(StudentQuizPage) })
        )
      )
    );
    expect(quizRouteHtml).toContain('Načítám studentský kvíz');

    const labRouteHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/play/lab/firewall-ufw?class=3Op'] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/play/lab/:packId', element: createElement(StudentLabPage) })
        )
      )
    );
    expect(labRouteHtml.length).toBeGreaterThan(0);

    const readRouteHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/play/read/share-123'] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/play/read/:shareId', element: createElement(StudentReadPage) })
        )
      )
    );
    expect(readRouteHtml).toContain('Načítám studijní výpisky');

    const shareHtml = renderToStaticMarkup(
      createElement(
        NotificationProvider,
        null,
        createElement(StudentSharePanel, {
          workspace: {
            id: 'ws-1',
            title: 'Bash',
            subjectTheme: 'os',
            authors: ['Učitel'],
            tags: [],
            curriculumRefs: [],
            sourceIds: [],
            documentIds: ['doc-1'],
            deckIds: ['d1'],
            cmdLabAssignments: [],
            publishedTargets: { studentQuizPin: '482910' },
            sync: sampleQuizBank().sync,
          },
          quizBank: sampleQuizBank(),
          document: sampleLegacyDoc(),
        })
      )
    );
    expect(shareHtml).toContain('482910');
    expect(shareHtml).toContain('Lokální náhled');
  });

  it('stripStudyDocumentForPublicRead recursively strips nested secret keys and publishDocumentSnapshot blocks leaks', async () => {
    const dirtyDoc = {
      ...sampleLegacyDoc(),
      quizBank: { questions: [{ answerKey: { correctIndex: 0 } }] },
      answers: [{ correctIndex: 1 }],
      sections: [
        {
          id: 'sec-1',
          title: 'Sekce 1',
          level: 2 as const,
          content: 'Bezpečný text výpisků',
          correct_index: 2,
          answerKey: { correctIndex: 2 },
        },
      ],
    } as unknown as StudyDocument;

    const cleanDoc = stripStudyDocumentForPublicRead(dirtyDoc);
    expect(verifyNoAnswerKeyLeak(cleanDoc)).toEqual({ safe: true, leakedKeys: [] });
    expect(cleanDoc.sections[0]?.content).toBe('Bezpečný text výpisků');
    expect((cleanDoc as unknown as Record<string, unknown>).quizBank).toBeUndefined();

    // publishDocumentSnapshot works cleanly on dirty doc because stripStudyDocumentForPublicRead deep-strips
    const bundle = await useLibraryStore.getState().createEmptyLesson({ title: 'Public Doc' });
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);
    const pubRes = await publishDocumentSnapshot({
      workspace: bundle.workspace,
      document: dirtyDoc,
      firestoreOverride: null,
    });
    expect(pubRes.mode).toBe('local_fallback');
  });

  it('gradeQuizLocally true_false rejects whitespace and unrecognized strings when correctIndex === 1', () => {
    const tfFalseQuestion = {
      ...sampleQuizBank().questions[2],
      answerKey: { correctIndex: 1 },
    };

    expect(gradeQuizLocally([tfFalseQuestion], { 'q-tf': '   ' }).score).toBe(0);
    expect(gradeQuizLocally([tfFalseQuestion], { 'q-tf': 'nevim' }).score).toBe(0);
    expect(gradeQuizLocally([tfFalseQuestion], { 'q-tf': 'nepravda' }).score).toBe(1);
    expect(gradeQuizLocally([tfFalseQuestion], { 'q-tf': 1 }).score).toBe(1);
    expect(gradeQuizLocally([tfFalseQuestion], { 'q-tf': 0 }).score).toBe(0);
  });

  it('StudentQuizRunner guards double-submit, preserves timedOut on retry, and prioritizes numeric correctIndex in true_false review', async () => {
    vi.useFakeTimers();
    try {
      let attemptCount = 0;
      const submissions: Array<{ timedOut: boolean }> = [];
      const onSubmitAttempt = vi.fn(async (sub: { timedOut: boolean }) => {
        submissions.push({ timedOut: sub.timedOut });
        attemptCount += 1;
        if (attemptCount === 1) {
          throw new Error('Dočasná chyba sítě');
        }
        return {
          quizId: 'qb-tf',
          score: 0,
          maxScore: 1,
          percent: 0,
          grade: 5,
          passed: false,
          cheated: false,
          cheatReason: null,
          antiCheatSummary: {
            mode: 'off' as const,
            maxBlurWarnings: 3,
            totalIncidents: 0,
            penalizedIncidents: 0,
            toleratedIncidents: 0,
          },
          review: [
            {
              questionId: 'q-tf-1',
              type: 'true_false' as const,
              isCorrect: false,
              earnedPoints: 0,
              maxPoints: 1,
              // Stale expectedText 'true' alongside correctIndex: 1 (False)
              answerKey: { correctIndex: 1, expectedText: 'true' },
            },
          ],
        };
      });

      const payload = stripAnswerKeysForStudent({
        ...sampleQuizBank(),
        id: 'qb-tf',
        settings: {
          shuffleQuestions: false,
          shuffleOptions: false,
          antiCheatMode: 'off',
          maxBlurWarnings: 3,
          timeLimitMinutes: 1 / 60, // 1 second
          passingScorePercent: 60,
        },
        questions: [
          {
            id: 'q-tf-1',
            order: 0,
            type: 'true_false',
            prompt: 'TCP je bezespojový protokol.',
            points: 1,
            difficulty: 'easy',
            answerKey: { correctIndex: 1 },
          },
        ],
      });

      let finalHtml = '';
      await renderClientToHtml(
        createElement(StudentQuizRunner, {
          quizPayload: payload,
          gradedMode: true,
          onSubmitAttempt,
        }),
        {
          interact: async (ctx) => {
            const startBtn = ctx.container
              .querySelectorAll('button')
              .find((b) => b.textContent.includes('Zahájit test'));
            expect(startBtn).toBeDefined();
            await act(async () => {
              startBtn!.dispatchEvent(new Event('click', { bubbles: true }));
            });
            expect(ctx.container.toHtml()).toContain('Odevzdat test');

            // Advance timer to 0 -> triggers useEffect submitAndFinish({ timedOut: true }) once
            await act(async () => {
              await vi.advanceTimersByTimeAsync(1050);
            });
            await act(async () => {
              await vi.advanceTimersByTimeAsync(50);
            });
            expect(onSubmitAttempt).toHaveBeenCalledTimes(1);
            expect(submissions[0]?.timedOut).toBe(true);

            // Retry button should preserve timedOut: true (and double-clicking shouldn't double-submit)
            const retryBtn = ctx.container
              .querySelectorAll('button')
              .find((b) => b.textContent.includes('Zkusit odevzdat znovu'));
            expect(retryBtn).toBeDefined();
            await act(async () => {
              retryBtn!.dispatchEvent(new Event('click', { bubbles: true }));
              retryBtn!.dispatchEvent(new Event('click', { bubbles: true }));
            });

            expect(onSubmitAttempt).toHaveBeenCalledTimes(2);
            expect(submissions[1]?.timedOut).toBe(true);
            finalHtml = ctx.container.toHtml();
          },
        }
      );

      expect(finalHtml).toContain('Nepravda (False)');
      expect(finalHtml).not.toContain('Pravda (True)');
    } finally {
      vi.useRealTimers();
    }
  });

  it('StudentSharePanel does not show cloud-published badge for guest offline PIN even after signing in', () => {
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      isOnline: true,
      user: {
        uid: 'u-1',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
    });

    const html = renderToStaticMarkup(
      createElement(
        NotificationProvider,
        null,
        createElement(StudentSharePanel, {
          workspace: {
            id: 'ws-1',
            title: 'Bash',
            subjectTheme: 'os',
            authors: ['Učitel'],
            tags: [],
            curriculumRefs: [],
            sourceIds: [],
            documentIds: ['doc-1'],
            deckIds: ['d1'],
            cmdLabAssignments: [],
            publishedTargets: {
              studentQuizPin: '482910',
              studentQuizPublishMode: 'local_fallback',
              studentShareId: 'share-1',
              studentSharePublishMode: 'local_fallback',
            },
            sync: sampleQuizBank().sync,
          },
          quizBank: sampleQuizBank(),
          document: sampleLegacyDoc(),
        })
      )
    );

    expect(html).toContain('Lokální náhled');
    expect(html).not.toContain('Publikováno v cloudu');
    expect(html).not.toContain('Sdíleno v cloudu');
  });
});
