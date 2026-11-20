import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { markdownToBundle, cleanPerplexityCitations } from '../features/ingest/markdownImport';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import { generateMoodleGIFT } from '../features/publish/exporters/moodleGenerator';
import { generateGoogleFormsScript } from '../features/publish/exporters/gasGenerator';
import { CURRICULUM_CLASSES, SYLLABUS_GRADE_4_KY } from '../features/curriculum/thematicPlans';

describe('Milestone 6: E2E Curriculum Samples & Material Pack Ingestion', () => {
  const samplesDir = path.resolve(__dirname, '../../public/samples');
  const perplexityPath = path.join(samplesDir, '2op_mikrotik_vlan_perplexity.md');
  const antigravityPath = path.join(samplesDir, '4ky_zerotrust_owasp_antigravity.md');

  it('confirms both curriculum sample markdown files exist on disk in public/samples/', () => {
    expect(fs.existsSync(perplexityPath), `Missing ${perplexityPath}`).toBe(true);
    expect(fs.existsSync(antigravityPath), `Missing ${antigravityPath}`).toBe(true);
  });

  describe('Sample 1: Perplexity 2.Op - MikroTik RouterOS & VLANs (2op_mikrotik_vlan_perplexity.md)', () => {
    const rawContent = fs.readFileSync(perplexityPath, 'utf-8');

    it('contains realistic Perplexity-style in-text citation markers', () => {
      expect(rawContent).toMatch(/\[\d+\]/);
      expect(rawContent).toMatch(/\[\d+,\s*\d+\]/);
    });

    it('cleans Perplexity citations cleanly without breaking sentence structure', () => {
      const sampleSnippet = 'směrovačů MikroTik RouterOS v7 [1]. Materiál pokrývá principy [2] a [3–5].';
      const cleaned = cleanPerplexityCitations(sampleSnippet);
      expect(cleaned).toBe('směrovačů MikroTik RouterOS v7. Materiál pokrývá principy a.');
    });

    it('parses raw Perplexity markdown into a complete bundle with slides, sections and quiz', () => {
      const parsed = markdownToBundle(rawContent, {
        subject: 'Počítačové sítě (2.Op)',
        author: 'Mgr. Filip Hanel',
      });

      expect(parsed.bundle.schema).toBe('spse-studio/v1');
      expect(parsed.stats.slides).toBeGreaterThanOrEqual(4);
      expect(parsed.stats.sections).toBeGreaterThanOrEqual(4);
      expect(parsed.stats.questions).toBeGreaterThanOrEqual(5);
      expect(parsed.stats.tables).toBeGreaterThanOrEqual(1);
      expect(parsed.stats.codeBlocks).toBeGreaterThanOrEqual(2);
      expect(parsed.stats.sources).toBeGreaterThanOrEqual(3);
    });

    it('successfully imports into unified Material model without validation errors', () => {
      const parsed = markdownToBundle(rawContent, {
        subject: 'Počítačové sítě (2.Op)',
        author: 'Mgr. Filip Hanel',
      });

      const importResult = prepareMaterialImport(parsed.bundle);
      expect(importResult.ok, `Import failed: ${!importResult.ok ? importResult.error : ''}`).toBe(true);
      if (!importResult.ok) return;

      const mat = importResult.material;
      expect(mat.document.title).toContain('MikroTik RouterOS');
      expect(mat.document.learning_objectives.length).toBeGreaterThanOrEqual(3);
      expect(mat.document.summary).toContain('MikroTik');

      // Slides inspection
      const slides = mat.deck.slides;
      expect(slides.some((s) => s.type === 'network_topology')).toBe(true);
      expect(slides.some((s) => s.type === 'terminal_output' || s.type === 'code_walkthrough')).toBe(true);
      expect(slides.some((s) => s.type === 'table')).toBe(true);

      // Quiz Bank inspection
      const questions = mat.document.quiz_bank || [];
      expect(questions.length).toBeGreaterThanOrEqual(5);

      const types = questions.map((q) => q.type);
      expect(types).toContain('multiple_choice');
      expect(types).toContain('multiple_select');
      expect(types).toContain('true_false');
      expect(types).toContain('short_answer');
      expect(types).toContain('open_ended');

      // Verify specific question properties
      const mc = questions.find((q) => q.type === 'multiple_choice');
      expect(mc?.options).toBeDefined();
      expect(mc?.correct_index).toBe(1); // 192.168.88.1

      const ms = questions.find((q) => q.type === 'multiple_select');
      expect(ms?.correct_indices?.length).toBeGreaterThanOrEqual(2);

      const tf = questions.find((q) => q.type === 'true_false');
      expect(tf?.correct_index).toBe(0);

      const sa = questions.find((q) => q.type === 'short_answer');
      expect(sa?.correct_answer).toContain('vlan-filtering=yes');
    });

    it('exports quiz bank to Moodle GIFT and Google Forms GAS seamlessly', () => {
      const parsed = markdownToBundle(rawContent);
      const importResult = prepareMaterialImport(parsed.bundle);
      expect(importResult.ok).toBe(true);
      if (!importResult.ok) return;

      const questions = importResult.material.document.quiz_bank || [];

      // Moodle GIFT format export
      const gift = generateMoodleGIFT(questions, 'MikroTik VLAN 2.Op');
      expect(gift).toContain('// Moodle GIFT formát pro import');
      expect(gift).toContain('192.168.88.1');
      expect(gift).toContain('TRUE');

      // Google Forms Apps Script export
      const gas = generateGoogleFormsScript(questions, 'MikroTik VLAN Test');
      expect(gas).toContain('function createSPSEQuiz()');
      expect(gas).toContain('FormApp.create');
      expect(gas).toContain('addMultipleChoiceItem');
    });

    it('aligns with 2.Op curriculum in thematic plans', () => {
      const syllabusGrade2 = CURRICULUM_CLASSES['2Op'].items;
      const vlanUnit = syllabusGrade2.find((u) => u.unit.includes('MikroTik') || u.unit.includes('podsítí'));
      expect(vlanUnit).toBeDefined();
      expect(vlanUnit?.topics.some((t) => t.includes('MikroTik') || t.includes('VLSM'))).toBe(true);
    });
  });

  describe('Sample 2: Antigravity 4.Ky - Zero Trust & OWASP Top 10 (4ky_zerotrust_owasp_antigravity.md)', () => {
    const rawContent = fs.readFileSync(antigravityPath, 'utf-8');

    it('contains comprehensive curriculum artifact structure from Antigravity agent', () => {
      expect(rawContent).toContain('# Kybernetická bezpečnost: Zero Trust Architektura a OWASP Top 10');
      expect(rawContent).toContain('## Vzdělávací cíle');
      expect(rawContent).toContain('## Souhrn');
      expect(rawContent).toContain('## Základní axiomy Zero Trust');
      expect(rawContent).toContain('## OWASP Top 10');
    });

    it('parses raw Antigravity markdown into a complete bundle with all components', () => {
      const parsed = markdownToBundle(rawContent, {
        subject: 'Kybernetická bezpečnost (4.Ky)',
        author: 'Ing. Zbyněk Suchý',
      });

      expect(parsed.bundle.schema).toBe('spse-studio/v1');
      expect(parsed.stats.slides).toBeGreaterThanOrEqual(4);
      expect(parsed.stats.sections).toBeGreaterThanOrEqual(4);
      expect(parsed.stats.questions).toBeGreaterThanOrEqual(5);
      expect(parsed.stats.tables).toBeGreaterThanOrEqual(1);
      expect(parsed.stats.codeBlocks).toBeGreaterThanOrEqual(2);
      expect(parsed.stats.sources).toBeGreaterThanOrEqual(3);
    });

    it('successfully imports into unified Material model without validation errors', () => {
      const parsed = markdownToBundle(rawContent, {
        subject: 'Kybernetická bezpečnost (4.Ky)',
        author: 'Ing. Zbyněk Suchý',
      });

      const importResult = prepareMaterialImport(parsed.bundle);
      expect(importResult.ok, `Import failed: ${!importResult.ok ? importResult.error : ''}`).toBe(true);
      if (!importResult.ok) return;

      const mat = importResult.material;
      expect(mat.document.title).toContain('Zero Trust');
      expect(mat.document.learning_objectives.length).toBeGreaterThanOrEqual(4);
      expect(mat.document.summary).toContain('NIST SP 800-207');

      // Slides inspection
      const slides = mat.deck.slides;
      expect(slides.some((s) => s.type === 'network_topology')).toBe(true);
      expect(slides.some((s) => s.type === 'code_walkthrough' || s.type === 'terminal_output')).toBe(true);
      expect(slides.some((s) => s.type === 'table')).toBe(true);

      // Quiz Bank inspection
      const questions = mat.document.quiz_bank || [];
      expect(questions.length).toBeGreaterThanOrEqual(5);

      const types = questions.map((q) => q.type);
      expect(types).toContain('multiple_choice');
      expect(types).toContain('multiple_select');
      expect(types).toContain('true_false');
      expect(types).toContain('short_answer');
      expect(types).toContain('open_ended');

      // Verify specific question details
      const mc = questions.find((q) => q.type === 'multiple_choice');
      expect(mc?.text).toContain('NIST SP 800-207');
      expect(mc?.correct_index).toBe(1); // Never Trust, Always Verify

      const ms = questions.find((q) => q.type === 'multiple_select');
      expect(ms?.correct_indices).toEqual([0, 1, 2]);

      const tf = questions.find((q) => q.type === 'true_false');
      expect(tf?.correct_index).toBe(0);

      const sa = questions.find((q) => q.type === 'short_answer');
      expect(sa?.correct_answer?.toLowerCase()).toContain('server-side request forgery');
    });

    it('exports quiz bank to Moodle GIFT and Google Forms GAS seamlessly', () => {
      const parsed = markdownToBundle(rawContent);
      const importResult = prepareMaterialImport(parsed.bundle);
      expect(importResult.ok).toBe(true);
      if (!importResult.ok) return;

      const questions = importResult.material.document.quiz_bank || [];

      // Moodle GIFT export
      const gift = generateMoodleGIFT(questions, 'Zero Trust 4.Ky');
      expect(gift).toContain('// Moodle GIFT formát pro import');
      expect(gift).toContain('Never Trust, Always Verify');

      // Google Forms Apps Script export
      const gas = generateGoogleFormsScript(questions, 'Zero Trust & OWASP Test');
      expect(gas).toContain('function createSPSEQuiz()');
      expect(gas).toContain('FormApp.create');
      expect(gas).toContain('Zero Trust & OWASP Test');
    });

    it('aligns with 4.Ky curriculum in thematic plans', () => {
      const syllabus4Ky = SYLLABUS_GRADE_4_KY;
      const unit7 = syllabus4Ky.find((u) => u.id === 'g4ky-7');
      const unit8 = syllabus4Ky.find((u) => u.id === 'g4ky-8');

      expect(unit7).toBeDefined();
      expect(unit7?.topics.some((t) => t.includes('Zero Trust'))).toBe(true);

      expect(unit8).toBeDefined();
      expect(unit8?.topics.some((t) => t.includes('OWASP'))).toBe(true);
    });
  });
});
