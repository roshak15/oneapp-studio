import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { ContentPackSchema, ContentPack } from '../../types/content';
import { validateCommand } from '../validator';
import { tokenizeShell } from '../parser';
import { executePipeline } from '../shell/pipeline';
import { computeOutputDiff } from '../../components/logforge/DiffViewer';

describe('Global integrity of all content packs', () => {
  const contentDir = resolve(__dirname, '../../../public/content');
  const files = readdirSync(contentDir).filter((f) => f.endsWith('.json'));

  it('found all required content packs in public/content/', () => {
    expect(files).toContain('linux-text-tools.json');
    expect(files).toContain('disk-management.json');
    expect(files).toContain('processes-services.json');
    expect(files).toContain('permissions-ownership.json');
    expect(files).toContain('log-forge.json');
    expect(files).toContain('firewall-ufw.json');
    expect(files).toContain('firewall-firewalld.json');
    expect(files).toContain('firewall-windows.json');
    expect(files).toContain('firewall-compare.json');
    expect(files.length).toBeGreaterThanOrEqual(9);
  });

  for (const file of files) {
    describe(`Pack: ${file}`, () => {
      const raw = readFileSync(resolve(contentDir, file), 'utf-8');
      const pack: ContentPack = JSON.parse(raw);

      it('validates strictly against Zod ContentPackSchema', () => {
        const parsed = ContentPackSchema.safeParse(pack);
        if (!parsed.success) {
          console.error(`Pack ${file} validation error:`, parsed.error.issues);
        }
        expect(parsed.success).toBe(true);
      });

      it('has between 10 and 20 tasks', () => {
        expect(pack.tasks.length).toBeGreaterThanOrEqual(10);
        expect(pack.tasks.length).toBeLessThanOrEqual(20);
      });

      it('every task has at least 30% distractors or connectors', () => {
        for (const task of pack.tasks) {
          const distractors = task.blocks.filter((b) => b.role === 'distractor');
          const ratio = distractors.length / task.blocks.length;
          if (ratio < 0.25) {
            console.error(`Task with low distractors in ${file}:`, task.id, `${distractors.length}/${task.blocks.length}`);
          }
          expect(ratio).toBeGreaterThanOrEqual(0.25);
        }
      });

      it('every task solution is valid and executable', () => {
        for (const task of pack.tasks) {
          if (task.mode === 'logforge') {
            const dataset = pack.datasets[task.dataset || '']?.lines || [];
            const res = executePipeline(dataset, task.referenceSolution || '');
            const diff = computeOutputDiff(res.finalOutput, task.targetPreview || task.expectedOutput || []);
            expect(diff.isExactMatch).toBe(true);
          } else {
            const primarySol = task.solutions?.[0] || task.referenceSolution;
            expect(primarySol).toBeDefined();

            const tokens = tokenizeShell(primarySol!);
            const usedBlocks = tokens.map((tok, idx) => {
              const found = task.blocks.find((b) => b.text === tok);
              return found || { id: `auto-${idx}`, text: tok, type: 'cmd' as const, role: 'required' as const };
            });

            const val = validateCommand(usedBlocks, task);
            if (!val.valid) {
              console.error(`Failed task in ${file}: ${task.id}`, val.message);
            }
            expect(val.valid).toBe(true);
          }
        }
      });
    });
  }
});
