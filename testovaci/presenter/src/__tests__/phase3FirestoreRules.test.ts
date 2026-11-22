// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const rulesPath = join(process.cwd(), '..', 'firestore.rules');
const rulesText = readFileSync(rulesPath, 'utf8');

describe('Phase 3 Track A — firestore.rules Security & Allowlist Audit', () => {
  it('contains zero hardcoded single-user emails or GitHub usernames', () => {
    expect(rulesText).not.toContain('filip.hanel@skolakrizik.cz');
    expect(rulesText).not.toContain('filiphanel-art');
  });

  it('authenticates teachers via /teachers/{email.lower()} with active == true and verified @skolakrizik.cz domain', () => {
    expect(rulesText).toContain('@skolakrizik\\\\.cz$');
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(rulesText).toContain('/databases/$(database)/documents/teachers/$(request.auth.token.email.lower())');
    expect(rulesText).toContain('get(teacherDocPath()).data.active == true');
    expect(rulesText).toContain("get(teacherDocPath()).data.role == 'admin'");
  });

  it('protects /teachers, /workspaces (+ subcollections), /plans, /quizzes, /quizPins, /quizAnswerKeys, /attempts, and /sharedDocuments', () => {
    expect(rulesText).toContain('match /teachers/{email}');
    expect(rulesText).toContain('match /workspaces/{workspaceId}');
    expect(rulesText).toContain("subcol in ['sources', 'documents', 'decks', 'quizBanks', 'plans']");
    expect(rulesText).toContain('match /plans/{planId}');
    expect(rulesText).toContain('match /quizzes/{quizId}');
    expect(rulesText).toContain('match /quizPins/{pin}');
    expect(rulesText).toContain('match /quizAnswerKeys/{quizId}');
    expect(rulesText).toContain('match /attempts/{attemptId}');
    expect(rulesText).toContain('match /sharedDocuments/{shareId}');
  });

  it('strictly forbids answerKey leaks on /quizzes, forbids quiz_bank on /sharedDocuments, locks /attempts writes, and enforces immutable ownerUid on updates', () => {
    // /quizzes forbids answer fields
    expect(rulesText).toContain("!('answerKey' in data)");
    expect(rulesText).toContain("!('answers' in data)");
    expect(rulesText).toContain("!('correctIndex' in data)");
    expect(rulesText).toContain("!('correctIndices' in data)");
    expect(rulesText).toContain("!('expectedText' in data)");

    // /sharedDocuments forbids quiz_bank
    expect(rulesText).toContain("!('quiz_bank' in data)");
    expect(rulesText).toContain("!('quiz_bank' in data.document)");

    // /quizAnswerKeys restricted to teachers
    expect(rulesText).toMatch(/match \/quizAnswerKeys\/\{quizId\}[\s\S]*?allow read: if isTeacher\(\)/);

    // /attempts blocks all client writes (Cloud Function Admin SDK only)
    expect(rulesText).toMatch(/match \/attempts\/\{attemptId\}[\s\S]*?allow create, update, delete: if false;/);

    // ownerUid immutability check used on updates
    expect(rulesText).toContain('function immutableOwnerUid()');
    expect(rulesText).toContain('request.resource.data.ownerUid == resource.data.ownerUid');
  });

  it('uses existsAfter()/getAfter() on workspace subcollection create/update and enforces owner/admin check on /plans update', () => {
    expect(rulesText).toContain('function parentWorkspaceAfter()');
    expect(rulesText).toContain(
      'getAfter(/databases/$(database)/documents/workspaces/$(workspaceId)).data'
    );
    expect(rulesText).toMatch(
      /allow create, update:\s*if isTeacher\(\) &&\s*existsAfter\(\/databases\/\$\(database\)\/documents\/workspaces\/\$\(workspaceId\)\) &&\s*parentWorkspaceAfter\(\)\.ownerUid == request\.auth\.uid/
    );
    expect(rulesText).toMatch(
      /match \/plans\/\{planId\}[\s\S]*?allow update:\s*if isTeacher\(\) &&\s*\(resource\.data\.ownerUid == request\.auth\.uid \|\| isAdmin\(\)\) &&\s*immutableOwnerUid\(\) &&\s*isValidCurriculumPlan\(request\.resource\.data\);/
    );
  });
});
