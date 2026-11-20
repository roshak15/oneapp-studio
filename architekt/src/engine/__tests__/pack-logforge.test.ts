import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ContentPackSchema } from '../../types/content';
import { executePipeline } from '../shell/pipeline';
import { computeOutputDiff } from '../../components/logforge/DiffViewer';

describe('log-forge pack integrity & solution execution', () => {
  const packPath = resolve(__dirname, '../../../public/content/log-forge.json');
  const rawData = readFileSync(packPath, 'utf-8');
  const packJson = JSON.parse(rawData);

  it('validates strictly against ContentPackSchema', () => {
    const result = ContentPackSchema.safeParse(packJson);
    if (!result.success) {
      console.error(JSON.stringify(result.error.issues, null, 2));
    }
    expect(result.success).toBe(true);
  });

  it('contains 10 logforge tasks with valid datasets', () => {
    expect(packJson.tasks).toHaveLength(10);
    for (const task of packJson.tasks) {
      expect(task.mode).toBe('logforge');
      expect(packJson.datasets[task.dataset]).toBeDefined();
    }
  });

  it('every task referenceSolution produces the exact targetPreview on its dataset', () => {
    for (const task of packJson.tasks) {
      const dataset = packJson.datasets[task.dataset].lines;
      const refSolution = task.referenceSolution;
      const res = executePipeline(dataset, refSolution);

      const diff = computeOutputDiff(res.finalOutput, task.targetPreview);
      if (!diff.isExactMatch) {
        console.error(`Task ${task.id} output mismatch!`);
        console.error('Actual:', res.finalOutput);
        console.error('Target:', task.targetPreview);
      }
      expect(diff.isExactMatch).toBe(true);
    }
  });
});
