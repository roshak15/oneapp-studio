import { describe, it, expect } from 'vitest';
import { validateCommand, arePipelinesEquivalent } from '../validator';
import { parsePipeline } from '../parser';
import { Task } from '../../types/content';

describe('validator.ts', () => {
  const sampleTask: Task = {
    id: 't-01',
    mode: 'builder',
    difficulty: 2,
    title: 'Filtr 404 chyb',
    brief: 'Z access.log vyberte jen chyby 404.',
    blocks: [
      { id: 'b1', text: 'grep', type: 'cmd', role: 'required' },
      { id: 'b2', text: '404', type: 'arg', role: 'required' },
      { id: 'b3', text: 'access.log', type: 'arg', role: 'required' },
      { id: 'b4', text: '-v', type: 'flag', role: 'distractor', misconception: '-v vypíše pravý opak.' },
      { id: 'b5', text: '-i', type: 'flag', role: 'optional' },
      { id: 'b6', text: 'sort', type: 'cmd', role: 'distractor' },
    ],
    solutions: [
      'grep 404 access.log',
      'grep -i 404 access.log',
      'cat access.log | grep 404'
    ],
    hints: ['Řešení má 3 bloky.'],
    explanation: 'grep filtruje řádky.',
    errorRules: [
      { when: 'usesBlock:-v', message: 'Pozor, -v shody vylučuje.' },
      { when: 'missing:access.log', message: 'Příkaz nemá odkud číst data.' },
      { when: 'order:404<grep', message: 'Příkaz grep musí být na začátku před argumenty.' }
    ],
    safety: 'safe',
  };

  it('validates exact matching solution', () => {
    const blocks = [
      { id: 'b1', text: 'grep', type: 'cmd' as const, role: 'required' as const },
      { id: 'b2', text: '404', type: 'arg' as const, role: 'required' as const },
      { id: 'b3', text: 'access.log', type: 'arg' as const, role: 'required' as const },
    ];
    const res = validateCommand(blocks, sampleTask);
    expect(res.valid).toBe(true);
    expect(res.matchedSolution).toBe('grep 404 access.log');
  });

  it('validates free flag ordering (e.g. ls -l -a vs ls -a -l)', () => {
    const p1 = parsePipeline('ls -a -l /var');
    const p2 = parsePipeline('ls -l -a /var');
    expect(arePipelinesEquivalent(p1, p2)).toBe(true);
  });

  it('validates bundled flags (-la vs -l -a)', () => {
    const p1 = parsePipeline('ls -la /var');
    const p2 = parsePipeline('ls -l -a /var');
    expect(arePipelinesEquivalent(p1, p2)).toBe(true);
  });

  it('triggers specific errorRule for usesBlock', () => {
    const blocks = [
      { id: 'b1', text: 'grep', type: 'cmd' as const, role: 'required' as const },
      { id: 'b4', text: '-v', type: 'flag' as const, role: 'distractor' as const },
      { id: 'b2', text: '404', type: 'arg' as const, role: 'required' as const },
      { id: 'b3', text: 'access.log', type: 'arg' as const, role: 'required' as const },
    ];
    const res = validateCommand(blocks, sampleTask);
    expect(res.valid).toBe(false);
    expect(res.message).toBe('Pozor, -v shody vylučuje.');
  });

  it('triggers specific errorRule for missing block', () => {
    const blocks = [
      { id: 'b1', text: 'grep', type: 'cmd' as const, role: 'required' as const },
      { id: 'b2', text: '404', type: 'arg' as const, role: 'required' as const },
    ];
    const res = validateCommand(blocks, sampleTask);
    expect(res.valid).toBe(false);
    expect(res.message).toBe('Příkaz nemá odkud číst data.');
  });

  it('triggers specific errorRule for wrong order', () => {
    const blocks = [
      { id: 'b2', text: '404', type: 'arg' as const, role: 'required' as const },
      { id: 'b1', text: 'grep', type: 'cmd' as const, role: 'required' as const },
      { id: 'b3', text: 'access.log', type: 'arg' as const, role: 'required' as const },
    ];
    const res = validateCommand(blocks, sampleTask);
    expect(res.valid).toBe(false);
    expect(res.message).toBe('Příkaz grep musí být na začátku před argumenty.');
  });

  it('shows distractor misconception if no explicit errorRule caught it', () => {
    const taskWithoutRules = { ...sampleTask, errorRules: [] };
    const blocks = [
      { id: 'b1', text: 'grep', type: 'cmd' as const, role: 'required' as const },
      { id: 'b4', text: '-v', type: 'flag' as const, role: 'distractor' as const, misconception: '-v vypíše pravý opak.' },
      { id: 'b2', text: '404', type: 'arg' as const, role: 'required' as const },
      { id: 'b3', text: 'access.log', type: 'arg' as const, role: 'required' as const },
    ];
    const res = validateCommand(blocks, taskWithoutRules);
    expect(res.valid).toBe(false);
    expect(res.message).toBe('-v vypíše pravý opak.');
  });
});
