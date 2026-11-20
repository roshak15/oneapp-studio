import { describe, it, expect } from 'vitest';
import { tokenizeShell, expandFlags, parsePipeline, unquote } from '../parser';

describe('parser.ts', () => {
  it('tokenizes basic shell commands', () => {
    const tokens = tokenizeShell('ls -l -a /var/log');
    expect(tokens).toEqual(['ls', '-l', '-a', '/var/log']);
  });

  it('respects single and double quotes', () => {
    const tokens = tokenizeShell("grep 'error 404' \"my log.txt\" | sort -r");
    expect(tokens).toEqual(['grep', "'error 404'", '"my log.txt"', '|', 'sort', '-r']);
  });

  it('tokenizes operators and redirections', () => {
    const tokens = tokenizeShell('cat in.txt | grep 404 > out.txt 2>&1 && head -n 5 out.txt');
    expect(tokens).toEqual([
      'cat', 'in.txt', '|', 'grep', '404', '>', 'out.txt', '2>&1', '&&', 'head', '-n', '5', 'out.txt'
    ]);
  });

  it('unquotes correctly', () => {
    expect(unquote("'hello'")).toBe('hello');
    expect(unquote('"world"')).toBe('world');
    expect(unquote('plain')).toBe('plain');
  });

  it('expands bundled flags correctly', () => {
    expect(expandFlags('-la')).toEqual(['-l', '-a']);
    expect(expandFlags('-rn')).toEqual(['-r', '-n']);
    expect(expandFlags('--all')).toEqual(['--all']);
    expect(expandFlags('-5')).toEqual(['-5']);
  });

  it('parses pipeline into AST segments', () => {
    const parsed = parsePipeline('grep -i -v "test" file.txt | sort -rn > result.txt');
    expect(parsed.operators).toEqual(['|']);
    expect(parsed.segments).toHaveLength(2);

    const seg0 = parsed.segments[0];
    expect(seg0.command).toBe('grep');
    expect(seg0.flags).toEqual(['-i', '-v']);
    expect(seg0.args).toEqual(['test', 'file.txt']);

    const seg1 = parsed.segments[1];
    expect(seg1.command).toBe('sort');
    expect(seg1.flags).toEqual(['-n', '-r']);
    expect(seg1.redirections).toEqual([{ type: '>', target: 'result.txt' }]);
  });
});
