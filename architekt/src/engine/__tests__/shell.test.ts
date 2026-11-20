import { describe, it, expect } from 'vitest';
import {
  execGrep,
  execCut,
  execAwk,
  execSort,
  execUniq,
  execTr,
  execSed,
  execWc,
  execJq,
  execColumn,
} from '../shell/coreutils';
import { executePipeline } from '../shell/pipeline';

describe('coreutils in-memory implementation vs golden fixtures', () => {
  const sampleLog = [
    '10.0.0.5 - - [12/Sep/2026:09:14:02] "GET /index.html" 200 512',
    '10.0.0.8 - - [12/Sep/2026:09:14:05] "GET /admin" 404 199',
    '10.0.0.5 - - [12/Sep/2026:09:14:09] "GET /kurz" 404 199',
    '10.0.0.12 - - [12/Sep/2026:09:15:10] "POST /login" 500 320',
    '10.0.0.8 - - [12/Sep/2026:09:15:22] "GET /favicon.ico" 200 1200'
  ];

  it('grep filters correctly with -v, -i, and -c', () => {
    // Standard grep
    expect(execGrep(sampleLog, '404')).toEqual([
      '10.0.0.8 - - [12/Sep/2026:09:14:05] "GET /admin" 404 199',
      '10.0.0.5 - - [12/Sep/2026:09:14:09] "GET /kurz" 404 199'
    ]);

    // Grep -v (invert match)
    expect(execGrep(sampleLog, '404', { v: true })).toHaveLength(3);

    // Grep -i (case insensitive)
    expect(execGrep(sampleLog, 'post', { i: true })).toEqual([
      '10.0.0.12 - - [12/Sep/2026:09:15:10] "POST /login" 500 320'
    ]);

    // Grep -c (count)
    expect(execGrep(sampleLog, '404', { c: true })).toEqual(['2']);
  });

  it('cut extracts delimited fields', () => {
    const csv = ['apple,10,red', 'banana,20,yellow', 'cherry,30,red'];
    expect(execCut(csv, ',', 1)).toEqual(['apple', 'banana', 'cherry']);
    expect(execCut(csv, ',', 2)).toEqual(['10', '20', '30']);
  });

  it('awk extracts columns and handles simple conditions', () => {
    // print $1
    expect(execAwk(sampleLog, '{print $1}')).toEqual([
      '10.0.0.5',
      '10.0.0.8',
      '10.0.0.5',
      '10.0.0.12',
      '10.0.0.8'
    ]);

    // print $1, $7 (IP and HTTP code)
    expect(execAwk(sampleLog, '{print $1, $7}')).toEqual([
      '10.0.0.5 200',
      '10.0.0.8 404',
      '10.0.0.5 404',
      '10.0.0.12 500',
      '10.0.0.8 200'
    ]);

    // conditional: $7 == "404" {print $1}
    expect(execAwk(sampleLog, '$7 == "404" {print $1}')).toEqual([
      '10.0.0.8',
      '10.0.0.5'
    ]);
  });

  it('sort performs numeric, reverse, and column sorting', () => {
    const numbers = ['10', '2', '35', '1', '100', '5'];
    // Lexicographic sort
    expect(execSort(numbers)).toEqual(['1', '10', '100', '2', '35', '5']);
    // Numeric sort
    expect(execSort(numbers, { n: true })).toEqual(['1', '2', '5', '10', '35', '100']);
    // Numeric reverse sort
    expect(execSort(numbers, { n: true, r: true })).toEqual(['100', '35', '10', '5', '2', '1']);
  });

  it('uniq -c counts adjacent duplicates and formats according to GNU coreutils', () => {
    const sortedIPs = ['10.0.0.5', '10.0.0.5', '10.0.0.8', '10.0.0.8', '10.0.0.8'];
    const counted = execUniq(sortedIPs, { c: true });
    expect(counted).toEqual([
      '      2 10.0.0.5',
      '      3 10.0.0.8'
    ]);
  });

  it('tr, sed, and wc function as expected', () => {
    const lines = ['Hello World', 'Foo Bar'];
    // tr
    expect(execTr(lines, 'a-z', 'A-Z')).toEqual(['HELLO WORLD', 'FOO BAR']);
    // sed
    expect(execSed(lines, 's/World/Linux/g')).toEqual(['Hello Linux', 'Foo Bar']);
    // wc -l
    expect(execWc(lines, true)).toEqual(['2']);
    // wc -w
    expect(execWc(lines, false, true)).toEqual(['4']);
  });

  it('jq parses json fields and arrays', () => {
    const jsonLines = [
      '{"user": "alice", "role": "admin"}',
      '{"user": "bob", "role": "user"}'
    ];
    expect(execJq(jsonLines, '.user')).toEqual(['alice', 'bob']);
  });

  it('column -t aligns whitespace tables', () => {
    const unaligned = ['a 100', 'longerword 5'];
    const aligned = execColumn(unaligned, true);
    expect(aligned[0]).toMatch(/^a\s+100$/);
    expect(aligned[1]).toMatch(/^longerword\s+5$/);
  });
});

describe('live pipeline performance & end-to-end evaluation', () => {
  it('executes full Mode B pipeline and produces stages under 50 ms for 500 lines', () => {
    // Generate 500 realistic log lines
    const largeDataset: string[] = [];
    const ips = ['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4', '10.0.0.5'];
    const codes = ['200', '200', '200', '404', '500'];
    for (let i = 0; i < 500; i++) {
      const ip = ips[i % ips.length];
      const code = codes[i % codes.length];
      largeDataset.push(`${ip} - - [12/Sep/2026:09:14:${String(i % 60).padStart(2, '0')}] "GET /page${i}" ${code} 512`);
    }

    const pipelineStr = "grep 404 | awk '{print $1}' | sort | uniq -c | sort -rn | head -3";
    const result = executePipeline(largeDataset, pipelineStr);

    expect(result.stages).toHaveLength(7); // initial stage 0 + 6 commands
    expect(result.finalOutput.length).toBeLessThanOrEqual(3);
    expect(result.executionTimeMs).toBeLessThan(50); // MUST be < 50ms!
  });
});
