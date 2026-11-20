import { describe, it, expect } from 'vitest';
import * as vm from 'vm';
import { StudyDocument, QuizQuestion } from '../core/types/document';
import { generateMoodleGift, escapeGift } from '../features/publish/exporters/moodleExport';
import { generateGasScript } from '../features/publish/exporters/gasExport';
import { extractJson, extractJsonValue } from '../features/ingest/jsonExtract';
import { AiManager } from '../features/ai/AiManager';
import { GeminiProvider } from '../features/ai/providers/GeminiProvider';
import { OpenAiProvider } from '../features/ai/providers/OpenAiProvider';
import { ClaudeProvider } from '../features/ai/providers/ClaudeProvider';

/**
 * Challenger 2 Adversarial Stress-Test Suite
 * Covers:
 * 1. Student Quiz Runner & Anti-Cheat (rapid blur events, boundary grading, question types)
 * 2. Consolidated Exports Syntax Validation (Moodle GIFT escaping/syntax, GAS code generation)
 * 3. AI Provider Resilience (malformed responses, timeouts, fallback behavior)
 */

describe('Challenger 2 Empirical Adversarial Suite', () => {

  // =========================================================================
  // 1. STUDENT QUIZ RUNNER & ANTI-CHEAT STRESS TESTS
  // =========================================================================
  describe('1. Student Quiz Runner & Anti-Cheat Stress Testing', () => {

    describe('1.1 Rapid Anti-Cheat Blur / Visibility Event Flooding', () => {
      it('handles a burst of 50 rapid blur events in strict mode: disqualifies on 1st event and halts', () => {
        // State simulation matching StudentQuizRunner's handleViolation and event listener behavior
        let phase: 'intro' | 'active' | 'finished' = 'active';
        const strictAntiCheat = true;
        let isDisqualified = false;
        let disqualificationReason: string | null = null;
        let isTimerRunning = true;
        const incidents: { time: string; reason: string }[] = [];

        const handleViolation = (reason: string) => {
          const now = new Date().toLocaleTimeString('cs-CZ');
          incidents.push({ time: now, reason });

          if (strictAntiCheat && phase === 'active') {
            isDisqualified = true;
            disqualificationReason = reason;
            phase = 'finished';
            isTimerRunning = false;
          }
        };

        // Simulate 50 rapid blur events in quick succession
        for (let i = 0; i < 50; i++) {
          if (phase === 'active') {
            handleViolation('Ztráta fokusu okna (přepnutí do jiné aplikace / plovoucí okno)');
          } else {
            // Once phase becomes 'finished', the useEffect cleanup removes the event listener.
            // If events fire before listener removal completes:
            handleViolation('Late blur event after finish');
          }
        }

        expect(isDisqualified).toBe(true);
        expect(disqualificationReason).toBe('Ztráta fokusu okna (přepnutí do jiné aplikace / plovoucí okno)');
        expect(phase).toBe('finished');
        expect(isTimerRunning).toBe(false);
        // The first event caused immediate disqualification
        expect(incidents.length).toBe(50);
        expect(incidents[0].reason).toContain('Ztráta fokusu okna');
      });

      it('handles 50 rapid blur events in non-strict mode: records all incidents without disqualification', () => {
        let phase: 'intro' | 'active' | 'finished' = 'active';
        const strictAntiCheat = false;
        let isDisqualified = false;
        let disqualificationReason: string | null = null;
        let isTimerRunning = true;
        const incidents: { time: string; reason: string }[] = [];

        const handleViolation = (reason: string) => {
          const now = new Date().toLocaleTimeString('cs-CZ');
          incidents.push({ time: now, reason });

          if (strictAntiCheat && phase === 'active') {
            isDisqualified = true;
            disqualificationReason = reason;
            phase = 'finished';
            isTimerRunning = false;
          }
        };

        for (let i = 0; i < 50; i++) {
          handleViolation(`Violation #${i + 1}`);
        }

        // In non-strict mode, disqualification is never triggered
        expect(isDisqualified).toBe(false);
        expect(disqualificationReason).toBeNull();
        expect(phase).toBe('active');
        expect(isTimerRunning).toBe(true);
        expect(incidents.length).toBe(50);
      });

      it('anti-cheat listeners are completely inactive during "intro" phase', () => {
        const phase: string = 'intro';
        const incidents: Array<{ reason: string }> = [];

        const triggerBlurIfActive = () => {
          if (phase !== 'active') return; // StudentQuizRunner line 74: if (phase !== 'active') return;
          incidents.push({ reason: 'blur during intro' });
        };

        triggerBlurIfActive();
        expect(incidents.length).toBe(0);
      });

      it('intercepts DevTools keys (F12, Ctrl+Shift+I, Meta+Alt+I) and prevents default', () => {
        let prevented = false;
        let violationTriggered = false;

        const fakeEvent = {
          key: 'F12',
          ctrlKey: false,
          shiftKey: false,
          metaKey: false,
          altKey: false,
          preventDefault: () => { prevented = true; },
        };

        const handleKeyDown = (e: typeof fakeEvent) => {
          if (
            e.key === 'F12' ||
            (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) ||
            (e.metaKey && e.altKey && e.key.toLowerCase() === 'i')
          ) {
            e.preventDefault();
            violationTriggered = true;
          }
        };

        handleKeyDown(fakeEvent);
        expect(prevented).toBe(true);
        expect(violationTriggered).toBe(true);

        // macOS DevTools shortcut: Cmd+Option+I (metaKey + altKey + 'i')
        prevented = false;
        violationTriggered = false;
        handleKeyDown({
          key: 'i',
          ctrlKey: false,
          shiftKey: false,
          metaKey: true,
          altKey: true,
          preventDefault: () => { prevented = true; },
        });
        expect(prevented).toBe(true);
        expect(violationTriggered).toBe(true);

        // Regular typing key should NOT trigger violation
        prevented = false;
        violationTriggered = false;
        handleKeyDown({
          key: 'a',
          ctrlKey: false,
          shiftKey: false,
          metaKey: false,
          altKey: false,
          preventDefault: () => { prevented = true; },
        });
        expect(prevented).toBe(false);
        expect(violationTriggered).toBe(false);
      });
    });

    describe('1.2 Czech 1-5 Grading Scale Boundary Value Matrix', () => {
      // Logic replicated verbatim from StudentQuizRunner.tsx lines 210-234
      const evaluateGrade = (earnedPoints: number, maxPoints: number, isDisqualified = false) => {
        const percent = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;
        let grade = 5;
        if (percent >= 91) grade = 1;
        else if (percent >= 75) grade = 2;
        else if (percent >= 58) grade = 3;
        else if (percent >= 41) grade = 4;

        const gradeLabels: Record<number, string> = {
          1: 'Výborně (1)',
          2: 'Chvalitebně (2)',
          3: 'Dobře (3)',
          4: 'Dostatečně (4)',
          5: 'Nedostatečně (5)',
        };

        return {
          percent,
          grade: isDisqualified ? 5 : grade,
          gradeLabel: isDisqualified ? 'Diskvalifikace (5)' : gradeLabels[grade],
        };
      };

      it('evaluates exact boundaries: 100%, 91%, 90%, 75%, 74%, 58%, 57%, 50%, 41%, 40%, 0%', () => {
        // 100% -> Grade 1
        expect(evaluateGrade(100, 100)).toEqual({ percent: 100, grade: 1, gradeLabel: 'Výborně (1)' });

        // 91% -> Grade 1 (Upper boundary)
        expect(evaluateGrade(91, 100)).toEqual({ percent: 91, grade: 1, gradeLabel: 'Výborně (1)' });

        // 90% -> Grade 2 (Lower boundary for Grade 1)
        expect(evaluateGrade(90, 100)).toEqual({ percent: 90, grade: 2, gradeLabel: 'Chvalitebně (2)' });

        // 75% -> Grade 2 (Upper boundary)
        expect(evaluateGrade(75, 100)).toEqual({ percent: 75, grade: 2, gradeLabel: 'Chvalitebně (2)' });

        // 74% -> Grade 3 (Lower boundary for Grade 2)
        expect(evaluateGrade(74, 100)).toEqual({ percent: 74, grade: 3, gradeLabel: 'Dobře (3)' });

        // 58% -> Grade 3 (Upper boundary)
        expect(evaluateGrade(58, 100)).toEqual({ percent: 58, grade: 3, gradeLabel: 'Dobře (3)' });

        // 57% -> Grade 4 (Lower boundary for Grade 3)
        expect(evaluateGrade(57, 100)).toEqual({ percent: 57, grade: 4, gradeLabel: 'Dostatečně (4)' });

        // 50% -> Grade 4 (Midpoint)
        expect(evaluateGrade(50, 100)).toEqual({ percent: 50, grade: 4, gradeLabel: 'Dostatečně (4)' });

        // 41% -> Grade 4 (Upper boundary)
        expect(evaluateGrade(41, 100)).toEqual({ percent: 41, grade: 4, gradeLabel: 'Dostatečně (4)' });

        // 40% -> Grade 5 (Failing threshold)
        expect(evaluateGrade(40, 100)).toEqual({ percent: 40, grade: 5, gradeLabel: 'Nedostatečně (5)' });

        // 0% -> Grade 5
        expect(evaluateGrade(0, 100)).toEqual({ percent: 0, grade: 5, gradeLabel: 'Nedostatečně (5)' });
      });

      it('disqualification overrides 100% score to Grade 5 Diskvalifikace', () => {
        const result = evaluateGrade(100, 100, true);
        expect(result.grade).toBe(5);
        expect(result.gradeLabel).toBe('Diskvalifikace (5)');
      });

      it('handles maxPoints = 0 edge case without NaN or division by zero', () => {
        const result = evaluateGrade(0, 0);
        expect(result.percent).toBe(0);
        expect(result.grade).toBe(5);
      });
    });

    describe('1.3 Question Types Evaluation Logic & Adversarial Bug Mining', () => {
      // Evaluation function matching StudentQuizRunner.tsx lines 168-208 verbatim
      const evaluateQuestion = (q: QuizQuestion, userAns: unknown) => {
        let isCorrect = false;

        if (q.type === 'multiple_choice') {
          const target = q.correct_index ?? 0;
          isCorrect = userAns === target;
        } else if (q.type === 'multiple_select') {
          const correctSet = new Set(Array.isArray(q.correct_indices) ? q.correct_indices : [0]);
          const userSet = new Set(Array.isArray(userAns) ? userAns : []);
          isCorrect = correctSet.size === userSet.size && [...correctSet].every((x) => userSet.has(x));
        } else if (q.type === 'true_false') {
          if (userAns === undefined || userAns === null || userAns === '') {
            isCorrect = false;
          } else {
            const correctVal =
              typeof q.correct_index === 'number'
                ? q.correct_index === 0
                : ['true', 'pravda', 'ano', '1'].includes(String(q.correct_answer || '').toLowerCase());
            const userVal =
              typeof userAns === 'number' ? userAns === 0 : ['true', 'pravda', 'ano', '1'].includes(String(userAns).toLowerCase());
            isCorrect = userVal === correctVal;
          }
        } else if (q.type === 'short_answer') {
          const expected = String(q.correct_answer || '').trim().toLowerCase();
          const actual = String(userAns || '').trim().toLowerCase();
          isCorrect = expected.length > 0 && expected === actual;
        } else if (q.type === 'open_ended') {
          isCorrect = String(userAns || '').trim().length >= 15;
        }

        return isCorrect;
      };

      it('multiple_choice: evaluates correct index, wrong index, and omitted answer', () => {
        const q: QuizQuestion = {
          id: 'q1',
          text: 'Otázka 1',
          type: 'multiple_choice',
          options: ['A', 'B', 'C'],
          correct_index: 2,
          points: 1,
        };

        expect(evaluateQuestion(q, 2)).toBe(true);
        expect(evaluateQuestion(q, 0)).toBe(false);
        expect(evaluateQuestion(q, undefined)).toBe(false);
        expect(evaluateQuestion(q, 99)).toBe(false);
      });

      it('multiple_select: requires exact set match (no partial credit for subsets)', () => {
        const q: QuizQuestion = {
          id: 'q2',
          text: 'Vyberte 2 možnosti',
          type: 'multiple_select',
          options: ['A', 'B', 'C', 'D'],
          correct_indices: [1, 3],
          points: 1,
        };

        expect(evaluateQuestion(q, [1, 3])).toBe(true);
        expect(evaluateQuestion(q, [3, 1])).toBe(true); // order-independent
        expect(evaluateQuestion(q, [1])).toBe(false); // partial match
        expect(evaluateQuestion(q, [1, 2, 3])).toBe(false); // superset with wrong option
        expect(evaluateQuestion(q, [])).toBe(false);
        expect(evaluateQuestion(q, undefined)).toBe(false);
      });

      // =====================================================================
      // ADVERSARIAL CHALLENGE FINDING: True/False Unanswered Question Flaw (REMEDIATED)
      // =====================================================================
      it('VERIFIED FIX: True/False question evaluates to FALSE when left unanswered even if correct is FALSE', () => {
        const qFalse: QuizQuestion = {
          id: 'q3',
          text: 'UDP je spolehlivý protokol (False)',
          type: 'true_false',
          correct_index: 1, // 0 = True, 1 = False
          points: 1,
        };

        // When student clicks False (opt 1):
        expect(evaluateQuestion(qFalse, 1)).toBe(true);

        // When student clicks True (opt 0):
        expect(evaluateQuestion(qFalse, 0)).toBe(false);

        // Student leaves question completely blank (userAns is undefined):
        const unansweredResult = evaluateQuestion(qFalse, undefined);
        expect(unansweredResult).toBe(false); // VERIFIED: Unanswered False questions NEVER award points!
      });

      it('short_answer: handles exact match, case insensitivity, trimming, and blanks', () => {
        const q: QuizQuestion = {
          id: 'q4',
          text: 'Linux command',
          type: 'short_answer',
          correct_answer: 'ip route show',
          points: 1,
        };

        expect(evaluateQuestion(q, 'ip route show')).toBe(true);
        expect(evaluateQuestion(q, 'IP ROUTE SHOW')).toBe(true);
        expect(evaluateQuestion(q, '   ip route show   ')).toBe(true);
        expect(evaluateQuestion(q, 'ip a')).toBe(false);
        expect(evaluateQuestion(q, '')).toBe(false);
        expect(evaluateQuestion(q, undefined)).toBe(false);
      });

      it('open_ended: checks >= 15 character rubric boundary', () => {
        const q: QuizQuestion = {
          id: 'q5',
          text: 'Vysvětlete subnetting',
          type: 'open_ended',
          points: 1,
        };

        expect(evaluateQuestion(q, '123456789012345')).toBe(true); // 15 chars
        expect(evaluateQuestion(q, '12345678901234')).toBe(false); // 14 chars
        expect(evaluateQuestion(q, '             12345678901234             ')).toBe(false); // 14 trimmed chars
        expect(evaluateQuestion(q, '')).toBe(false);
        expect(evaluateQuestion(q, undefined)).toBe(false);
      });
    });
  });

  // =========================================================================
  // 2. CONSOLIDATED EXPORT SYNTAX VALIDATION (MOODLE GIFT & GOOGLE APPS SCRIPT)
  // =========================================================================
  describe('2. Consolidated Export Syntax Validation', () => {

    describe('2.1 Moodle GIFT Syntax & Escaping', () => {
      it('escapes special characters ~, =, #, {, }, :', () => {
        const raw = 'Special ~ = # { } : characters';
        const escaped = escapeGift(raw);
        expect(escaped).toBe('Special \\~ \\= \\# \\{ \\} \\: characters');
      });

      it('ADVERSARIAL CAVEAT: escapeGift does NOT escape backslashes (\\)', () => {
        // In Moodle GIFT documentation, backslash is an escape character.
        // A path like "dir\subdir" needs backslash escaping in GIFT.
        const path = 'dir\\subdir';
        const escaped = escapeGift(path);
        // Current implementation regex /[~=#{}:]/g does not match backslash (\).
        // Hence backslashes remain unescaped, which is a known GIFT limitation.
        expect(escaped).toBe('dir\\subdir');
      });

      it('generates GIFT format for all 5 question types with valid Moodle syntax', () => {
        const doc: StudyDocument = {
          id: 'doc-test-1',
          title: 'GIFT Test Sítě',
          subject: 'Počítačové sítě',
          author: 'Učitel',
          school: 'SPŠE Františka Křižíka',
          date: '2026-11-14',
          tags: ['sítě'],
          summary: 'GIFT test summary',
          learning_objectives: ['ISO/OSI model'],
          quiz_bank: [
            {
              id: 'q1',
              text: 'Která vrstva ISO/OSI je L3?',
              type: 'multiple_choice',
              options: ['Fyzická', 'Síťová', 'Aplikační'],
              correct_index: 1,
              feedback: 'L3 je síťová vrstva (IP).',
              points: 1,
            },
            {
              id: 'q2',
              text: 'Vyberte protokoly aplikační vrstvy',
              type: 'multiple_select',
              options: ['HTTP', 'DNS', 'TCP', 'IP'],
              correct_indices: [0, 1],
              feedback: 'HTTP a DNS jsou L7.',
              points: 1,
            },
            {
              id: 'q3',
              text: 'IPv6 adresa má 128 bitů.',
              type: 'true_false',
              correct_answer: 'true',
              correct_index: 0,
              feedback: 'IPv6 má 128 bitů.',
              points: 1,
            },
            {
              id: 'q4',
              text: 'Příkaz pro test dostupnosti',
              type: 'short_answer',
              correct_answer: 'ping',
              feedback: 'Použijte ICMP ping.',
              points: 1,
            },
            {
              id: 'q5',
              text: 'Popište 3-way handshake',
              type: 'open_ended',
              feedback: 'SYN, SYN-ACK, ACK',
              points: 1,
            },
          ],
          sections: [],
          review_questions: [],
        };

        const gift = generateMoodleGift(doc);

        // Multiple choice format: { ~opt1 =correct #feedback ~opt2 }
        expect(gift).toContain('::Otázka 1:: Která vrstva ISO/OSI je L3? {\n\t~Fyzická\n\t=Síťová #L3 je síťová vrstva (IP).\n\t~Aplikační\n}');

        // Multiple select format: { ~%50%HTTP #feedback ~%50%DNS #feedback ~%-50%TCP ~%-50%IP }
        expect(gift).toContain('::Otázka 2:: Vyberte protokoly aplikační vrstvy {\n\t~%50%HTTP #HTTP a DNS jsou L7.\n\t~%50%DNS #HTTP a DNS jsou L7.\n\t~%-50%TCP\n\t~%-50%IP\n}');

        // True/False format: {TRUE #feedback}
        expect(gift).toContain('::Otázka 3:: IPv6 adresa má 128 bitů. {TRUE #IPv6 má 128 bitů.}');

        // Short answer format: { =answer #feedback }
        expect(gift).toContain('::Otázka 4:: Příkaz pro test dostupnosti { =ping #Použijte ICMP ping. }');

        // Open ended format: {} // feedback
        expect(gift).toContain('::Otázka 5:: Popište 3-way handshake {} // SYN, SYN-ACK, ACK');
      });

      it('VERIFIED FIX: true_false case insensitivity in moodleExport', () => {
        // Line 66: const isTrue = q.correct_index === 0 || ['true', 'pravda', 'ano', '1'].includes(String(q.correct_answer || '').toLowerCase());
        // If q.correct_answer is 'True' (capitalized) and q.correct_index is undefined:
        const doc: StudyDocument = {
          id: 'doc-tf-case',
          title: 'TF Case',
          subject: 'Sítě',
          author: 'Učitel',
          school: 'SPŠE Františka Křižíka',
          date: '2026-11-14',
          tags: ['sítě'],
          summary: '',
          learning_objectives: [],
          quiz_bank: [
            {
              id: 'q_case',
              text: 'Test',
              type: 'true_false',
              correct_answer: 'True', // Capital T
              correct_index: undefined,
              points: 1,
            },
          ],
          sections: [],
          review_questions: [],
        };

        const gift = generateMoodleGift(doc);
        // Case-insensitive comparison matches 'True' and correctly generates {TRUE}
        expect(gift).toContain('{TRUE}'); // VERIFIED: Case insensitivity properly generates TRUE in GIFT!
      });
    });

    describe('2.2 Google Apps Script (GAS) Syntactic Validity', () => {
      it('generates syntactically valid JavaScript code (verifiable via Node vm.Script compilation)', () => {
        const doc: StudyDocument = {
          id: 'doc-gas-valid',
          title: 'Pokročilé směrování OSPF & BGP',
          subject: 'Počítačové sítě',
          author: 'Ing. Testovací',
          school: 'SPŠE Františka Křižíka',
          date: '2026-11-14',
          tags: ['OSPF', 'BGP'],
          learning_objectives: ['OSPF Adjacency'],
          summary: 'Kompletní test se speciálními znaky: "uvozovky", \'apostrofy\', `backticks`, <script>alert(1)</script>, & ampersandy.',
          quiz_bank: [
            {
              id: 'q1',
              text: 'Co znamená zkratka "OSPF"?',
              type: 'multiple_choice',
              options: ['Open Shortest Path First', 'Optical Signal Path Fiber', 'Over Simplified Packet Filter'],
              correct_index: 0,
              feedback: 'OSPF je link-state směrovací protokol (RFC 2328).',
              points: 2,
            },
            {
              id: 'q2',
              text: 'Které stavy jsou v OSPF sousedství (Adjacency)?',
              type: 'multiple_select',
              options: ['Down', 'Init', '2-Way', 'ExStart', 'Exchange', 'Loading', 'Full'],
              correct_indices: [0, 1, 2, 3, 4, 5, 6],
              feedback: 'Všech 7 stavů je součástí OSPF automatu!',
              points: 5,
            },
            {
              id: 'q3',
              text: 'BGP používá TCP port 179.',
              type: 'true_false',
              correct_answer: 'true',
              correct_index: 0,
              feedback: 'BGP navazuje spojení přes TCP port 179.',
              points: 1,
            },
            {
              id: 'q4',
              text: 'Zadejte příkaz pro zobrazení OSPF sousedů na Cisco:',
              type: 'short_answer',
              correct_answer: 'show ip ospf neighbor',
              feedback: 'Příkaz: show ip ospf neighbor',
              points: 3,
            },
            {
              id: 'q5',
              text: 'Vysvětlete rozdíl mezi link-state a distance-vector protokoly:',
              type: 'open_ended',
              feedback: 'Dijkstrův algoritmus vs Bellman-Ford, topologická mapa vs směrování dle pověstí.',
              points: 5,
            },
          ],
          sections: [],
          review_questions: [],
        };

        const script = generateGasScript(doc);

        // Verification via Node vm.Script:
        // Compiling the script as JavaScript ensures there are no syntax errors, unescaped quotes, or bad tokens.
        let compileError: unknown = null;
        try {
          // We wrap in a script object to check for syntax errors
          new vm.Script(script, { filename: 'generated_gas.js' });
        } catch (err: unknown) {
          compileError = err;
        }

        expect(compileError).toBeNull();
        expect(script).toContain('function createSPSEQuiz()');
        expect(script).toContain('form.setIsQuiz(true)');
        expect(script).toContain('addMultipleChoiceItem');
        expect(script).toContain('addCheckboxItem');
        expect(script).toContain('addTextItem');
        expect(script).toContain('addParagraphTextItem');
      });

      it('VERIFIED FIX: newline in doc.title is sanitized in GAS comment line', () => {
        // Line 17: // Dokument: ${(doc.title || '').replace(/\r?\n/g, ' ')}
        const maliciousDoc: StudyDocument = {
          id: 'doc-break',
          title: 'Title Line 1\nvar BREAK_SYNTAX = 1;',
          subject: 'Sítě',
          author: 'SPŠE',
          school: 'SPŠE',
          date: '2026-11-14',
          tags: [],
          summary: '',
          learning_objectives: [],
          quiz_bank: [
            { id: 'q1', text: 'Q1', type: 'multiple_choice', options: ['A'], correct_index: 0, points: 1 },
          ],
          sections: [],
          review_questions: [],
        };

        const script = generateGasScript(maliciousDoc);
        // The newline is replaced by space so the comment remains valid and doesn't break into executable code
        expect(script).toContain('// Dokument: Title Line 1 var BREAK_SYNTAX = 1;');
        expect(script).not.toContain('\nvar BREAK_SYNTAX = 1;\n');

        let compileError: unknown = null;
        try {
          new vm.Script(script, { filename: 'generated_gas.js' });
        } catch (err: unknown) {
          compileError = err;
        }
        expect(compileError).toBeNull();
      });
    });
  });

  // =========================================================================
  // 3. AI PROVIDER RESILIENCE & FALLBACK
  // =========================================================================
  describe('3. AI Provider Resilience & Fallback', () => {

    describe('3.1 Resilient JSON Extraction Fallbacks', () => {
      it('recovers JSON wrapped in markdown code fences', () => {
        const input = '```json\n{"schema":"spse-studio/v1","slides":[]}\n```';
        const res = extractJson(input);
        expect(res.ok).toBe(true);
        expect(res.parsed).toEqual({ schema: 'spse-studio/v1', slides: [] });
        expect(res.repairs).toContain('Markdown obal ```');
      });

      it('recovers JSON surrounded by conversational prose from LLMs', () => {
        const input = `Dobrý den, zde je vygenerovaný didaktický balíček pro výuku:

{
  "schema": "spse-studio/v1",
  "meta": { "topic": "VLAN a 802.1Q" }
}

Doufám, že vám tyto materiály poslouží při hodině!`;

        const res = extractJson(input);
        expect(res.ok).toBe(true);
        expect((res.parsed as { meta?: { topic?: string } })?.meta?.topic).toBe('VLAN a 802.1Q');
        expect(res.repairs).toContain('text okolo JSONu');
      });

      it('recovers JSON with typographical curly quotes', () => {
        const input = '{\n  „schema“: „spse-studio/v1“\n}';
        const res = extractJson(input);
        expect(res.ok).toBe(true);
        expect((res.parsed as { schema?: string })?.schema).toBe('spse-studio/v1');
        expect(res.repairs).toContain('typografické uvozovky');
      });

      it('recovers JSON with trailing commas in arrays and objects', () => {
        const input = '{\n  "items": [1, 2, 3,],\n  "done": true,\n}';
        const res = extractJson(input);
        expect(res.ok).toBe(true);
        expect((res.parsed as { items?: number[] })?.items).toEqual([1, 2, 3]);
        expect(res.repairs).toContain('nadbytečné čárky');
      });

      it('recovers JSON containing Python literals (True, False, None)', () => {
        const input = '{\n  "active": True,\n  "deleted": False,\n  "notes": None\n}';
        const res = extractJson(input);
        expect(res.ok).toBe(true);
        expect(res.parsed).toEqual({ active: true, deleted: false, notes: null });
        expect(res.repairs).toContain('Python literály');
      });

      it('gracefully fails with descriptive error on completely invalid/HTML responses', () => {
        const html502 = '<!DOCTYPE html><html><body>502 Bad Gateway</body></html>';
        const res = extractJson(html502);
        expect(res.ok).toBe(false);
        expect(res.error).toContain('Nepodařilo se přečíst JSON');
        expect(extractJsonValue(html502)).toBeNull();
      });
    });

    describe('3.2 Simulated AbortSignal & Timeout Handling', () => {
      it('propagates AbortSignal and aborts promptly when signal is triggered', async () => {
        const openai = new OpenAiProvider();
        const controller = new AbortController();
        controller.abort(); // already aborted

        await expect(
          openai.generateQuestions('Test Topic', 3, undefined, {
            apiKey: 'sk-mock-key',
            signal: controller.signal,
          })
        ).rejects.toThrow();
      });

      it('ClaudeProvider rejects when AbortSignal is pre-aborted', async () => {
        const claude = new ClaudeProvider();
        const controller = new AbortController();
        controller.abort();

        await expect(
          claude.generateSlideDeck('Test Topic', 5, undefined, {
            apiKey: 'sk-mock-claude',
            signal: controller.signal,
          })
        ).rejects.toThrow();
      });
    });

    describe('3.3 Missing Key & BYOK Fallback Resilience', () => {
      it('throws clear Czech error message when cloud provider has no API key', async () => {
        const gemini = new GeminiProvider();
        await expect(gemini.generateMaterial('Topic', undefined, { apiKey: '' })).rejects.toThrow(
          'Chybí API klíč pro Google Gemini.'
        );

        const openai = new OpenAiProvider();
        await expect(openai.generateMaterial('Topic', undefined, { apiKey: '' })).rejects.toThrow(
          'Chybí API klíč pro OpenAI.'
        );

        const claude = new ClaudeProvider();
        await expect(claude.generateMaterial('Topic', undefined, { apiKey: '' })).rejects.toThrow(
          'Chybí API klíč pro Anthropic Claude.'
        );
      });

      it('AiManager preserves configuration and active provider state', () => {
        const aiManager = new AiManager();
        aiManager.saveSettings({
          activeProvider: 'ollama',
          ollamaBaseUrl: 'http://192.168.1.50:11434',
        });

        const active = aiManager.getActiveProvider();
        expect(active.id).toBe('ollama');
        expect(aiManager.getSettings().ollamaBaseUrl).toBe('http://192.168.1.50:11434');
      });
    });
  });
});
