import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { Block, ContentPack, ContentPackSchema } from '../../types/content';
import { validateCommand } from '../validator';

describe('linux-text-tools pack integrity', () => {
  const packPath = resolve(__dirname, '../../../../../public/content/linux-text-tools.json');
  const rawData = readFileSync(packPath, 'utf-8');
  const packJson = JSON.parse(rawData) as ContentPack;

  it('validates strictly against ContentPackSchema', () => {
    const result = ContentPackSchema.safeParse(packJson);
    if (!result.success) {
      console.error(JSON.stringify(result.error.issues, null, 2));
    }
    expect(result.success).toBe(true);
  });

  it('contains at least 20 tasks with at least 30% distractors', () => {
    expect(packJson.tasks.length).toBeGreaterThanOrEqual(20);
    for (const task of packJson.tasks) {
      const distractors = task.blocks.filter((b: Block) => b.role === 'distractor');
      const ratio = distractors.length / task.blocks.length;
      expect(ratio).toBeGreaterThanOrEqual(0.3);
    }
  });

  it('every task primary solution passes semantic validation', () => {
    for (const task of packJson.tasks) {
      const primarySol = task.solutions?.[0] || task.referenceSolution || '';
      const solTokens = primarySol.split(' ').filter(Boolean);
      const usedBlocks: Block[] = solTokens.map((tok: string, idx: number) => {
        const found = task.blocks.find((b: Block) => b.text === tok);
        return found || { id: `auto-${idx}`, text: tok, type: 'cmd', role: 'required' };
      });
      const res = validateCommand(usedBlocks, task);
      if (!res.valid) {
        console.error(`Task ${task.id} failed validation:`, res.message, 'Primary solution:', primarySol);
      }
      expect(res.valid).toBe(true);
    }
  });
});
