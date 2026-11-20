import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ContentPack, Block, Task } from '../../types/content';
import { parsePipeline, tokenizeShell } from '../parser';
import { arePipelinesEquivalent, validateCommand } from '../validator';

const eq = (a: string, b: string) => arePipelinesEquivalent(parsePipeline(a), parsePipeline(b));

function loadPack(id: string): ContentPack {
  return JSON.parse(readFileSync(resolve(__dirname, `../../../../../public/content/${id}.json`), 'utf-8'));
}

/** Builds the student's block list from a command string using the task's blocks. */
function blocksFor(task: Task, cmd: string): Block[] {
  const pool = [...task.blocks];
  return tokenizeShell(cmd).map((tok, i) => {
    const idx = pool.findIndex((b) => b.text === tok);
    if (idx === -1) return { id: `x${i}`, text: tok, type: 'arg', role: 'required' } as Block;
    return pool.splice(idx, 1)[0];
  });
}

describe('Firewall syntax normalization', () => {
  it('PowerShell: named parameters are order-independent and case-insensitive', () => {
    expect(
      eq(
        'New-NetFirewallRule -DisplayName "Block 23" -Direction Inbound -LocalPort 23 -Protocol TCP -Action Block',
        'New-NetFirewallRule -Action Block -Protocol TCP -localport 23 -Direction Inbound -DisplayName "Block 23"'
      )
    ).toBe(true);
  });

  it('PowerShell: swapping parameter values is NOT equivalent', () => {
    expect(
      eq(
        'New-NetFirewallRule -Direction Inbound -Action Block',
        'New-NetFirewallRule -Direction Block -Action Inbound'
      )
    ).toBe(false);
  });

  it('netsh: key=value args are order-independent, positional context is not', () => {
    expect(
      eq(
        'netsh advfirewall firewall add rule name="Block Telnet" protocol=TCP dir=in localport=23 action=block',
        'netsh advfirewall firewall add rule action=block localport=23 dir=in protocol=TCP name="Block Telnet"'
      )
    ).toBe(true);
    expect(
      eq('netsh advfirewall firewall add rule name=x', 'netsh firewall advfirewall add rule name=x')
    ).toBe(false);
  });

  it('firewall-cmd: --long=value flags are order-independent', () => {
    expect(
      eq('firewall-cmd --zone=public --add-service=http', 'firewall-cmd --add-service=http --zone=public')
    ).toBe(true);
  });

  it('ufw: positional arguments keep their order', () => {
    expect(eq('sudo ufw default deny incoming', 'sudo ufw deny default incoming')).toBe(false);
  });
});

describe('Firewall packs – targeted feedback', () => {
  it('firewalld: --permanent without --reload is caught by error rule', () => {
    const task = loadPack('firewall-firewalld').tasks.find((t) => t.id === 'fwd-09')!;
    const res = validateCommand(blocksFor(task, 'sudo firewall-cmd --permanent --add-port=5000/tcp'), task);
    expect(res.valid).toBe(false);
    expect(res.message).toContain('--reload');
  });

  it('Windows: netsh rule accepts shuffled key=value parameters', () => {
    const task = loadPack('firewall-windows').tasks.find((t) => t.id === 'win-03')!;
    const res = validateCommand(
      blocksFor(task, 'netsh advfirewall firewall add rule action=block dir=in localport=23 protocol=TCP name="Block Telnet"'),
      task
    );
    expect(res.valid).toBe(true);
  });

  it('compare: ufw syntax in a netsh task reports the misconception', () => {
    const task = loadPack('firewall-compare').tasks.find((t) => t.id === 'cmp-02')!;
    const res = validateCommand(
      blocksFor(task, 'netsh advfirewall firewall add rule name="Block Telnet" protocol=TCP dir=in localport=23 action=deny'),
      task
    );
    expect(res.valid).toBe(false);
    expect(res.message).toContain('action=block');
  });

  it('destructive tasks have a safety quiz', () => {
    for (const id of ['firewall-ufw', 'firewall-firewalld', 'firewall-windows', 'firewall-compare']) {
      for (const task of loadPack(id).tasks) {
        if (task.safety === 'destructive') expect(task.safetyQuiz).toBeDefined();
      }
    }
  });

  it('every firewall task has at least 30 % distractors', () => {
    for (const id of ['firewall-ufw', 'firewall-firewalld', 'firewall-windows', 'firewall-compare']) {
      for (const task of loadPack(id).tasks) {
        const ratio = task.blocks.filter((b) => b.role === 'distractor').length / task.blocks.length;
        expect(ratio, `${id}/${task.id}`).toBeGreaterThanOrEqual(0.3);
      }
    }
  });
});
