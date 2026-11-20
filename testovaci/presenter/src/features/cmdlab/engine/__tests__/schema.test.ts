import { describe, it, expect } from 'vitest';
import { ContentPackSchema } from '../../types/content';

describe('schema validation with Zod', () => {
  it('validates a complete, conforming content pack', () => {
    const pack = {
      packId: 'linux-text-tools',
      title: 'Textové příkazy Linuxu',
      subtitle: 'grep, cut, sort, uniq, awk',
      lang: 'cs',
      author: 'Filip Hanel',
      version: '1.0.0',
      estimatedMinutes: 8,
      tags: ['linux', 'cli', 'text'],
      datasets: {
        'access.log': {
          type: 'text',
          lines: [
            '10.0.0.5 - - [12/Sep/2026:09:14:02] "GET /index.html" 200 512',
            '10.0.0.8 - - [12/Sep/2026:09:14:05] "GET /admin" 404 199'
          ]
        }
      },
      tasks: [
        {
          id: 't-01',
          mode: 'builder',
          difficulty: 2,
          title: 'Filtr chybových požadavků',
          brief: 'Z access.log vyber jen řádky s kódem 404.',
          concept: 'grep filtruje řádky podle vzoru.',
          dataset: 'access.log',
          blocks: [
            { id: 'b1', text: 'grep', type: 'cmd', role: 'required' },
            { id: 'b2', text: '404', type: 'arg', role: 'required' },
            { id: 'b3', text: 'access.log', type: 'arg', role: 'required' },
            { id: 'b4', text: '-v', type: 'flag', role: 'distractor', misconception: '-v vypíše pravý opak.' }
          ],
          solutions: ['grep 404 access.log'],
          hints: ['Řešení má 3 bloky.'],
          explanation: 'grep projde soubor a vypíše řádky se shodou.',
          safety: 'safe'
        }
      ]
    };

    const parsed = ContentPackSchema.safeParse(pack);
    expect(parsed.success).toBe(true);
  });

  it('rejects an invalid pack missing required fields', () => {
    const invalidPack = {
      packId: 'bad-pack',
      title: 'Missing Fields'
      // missing lang, version, estimatedMinutes, datasets, tasks
    };
    const parsed = ContentPackSchema.safeParse(invalidPack);
    expect(parsed.success).toBe(false);
  });
});
