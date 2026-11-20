import { Block } from '../../types/content';
import {
  execCat,
  execHead,
  execTail,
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
} from './coreutils';
import { tokenizeShell, unquote } from '../parser';

export interface PipelineStageResult {
  stageIndex: number;
  commandText: string;
  output: string[];
  lineCount: number;
  explanation: string;
}

export interface PipelineExecutionResult {
  stages: PipelineStageResult[];
  finalOutput: string[];
  executionTimeMs: number;
  error?: string;
}

/**
 * Executes a single command string on an array of input lines.
 */
export function executeCommandOnLines(lines: string[], cmdString: string): { output: string[]; explanation: string } {
  const tokens = tokenizeShell(cmdString.trim());
  if (tokens.length === 0) {
    return { output: lines, explanation: '' };
  }

  const binary = tokens[0];
  const args = tokens.slice(1);

  switch (binary) {
    case 'cat': {
      return {
        output: execCat(lines),
        explanation: 'cat: Načte a předá celý proud dat.',
      };
    }

    case 'head': {
      let count = 10;
      for (let i = 0; i < args.length; i++) {
        if (args[i].startsWith('-') && /^\d+$/.test(args[i].slice(1))) {
          count = parseInt(args[i].slice(1), 10);
        } else if (args[i] === '-n' && args[i + 1]) {
          count = parseInt(args[i + 1], 10);
        }
      }
      return {
        output: execHead(lines, count),
        explanation: `head -${count}: Ponechá pouze prvních ${count} řádků.`,
      };
    }

    case 'tail': {
      let count = 10;
      let offsetFromStart = false;
      for (let i = 0; i < args.length; i++) {
        if (args[i].startsWith('-') && /^\d+$/.test(args[i].slice(1))) {
          count = parseInt(args[i].slice(1), 10);
        } else if (args[i] === '-n' && args[i + 1]) {
          if (args[i + 1].startsWith('+')) {
            offsetFromStart = true;
            count = parseInt(args[i + 1].slice(1), 10) || 1;
          } else {
            count = parseInt(args[i + 1], 10) || 10;
          }
        }
      }
      return {
        output: execTail(lines, count, offsetFromStart),
        explanation: offsetFromStart
          ? `tail -n +${count}: Začne výpis od řádku ${count} do konce souboru.`
          : `tail -${count}: Ponechá pouze posledních ${count} řádků.`,
      };
    }

    case 'grep': {
      const isV = args.includes('-v');
      const isI = args.includes('-i');
      const isC = args.includes('-c');
      const isE = args.includes('-E');
      const patternArg = args.find((a) => !a.startsWith('-')) || '';
      const pattern = unquote(patternArg);

      const out = execGrep(lines, pattern, { v: isV, i: isI, c: isC, E: isE });
      const exp = isV
        ? `grep -v "${pattern}": Vyloučí všechny řádky obsahující vzor "${pattern}".`
        : `grep "${pattern}": Ponechá pouze řádky obsahující "${pattern}".`;
      return { output: out, explanation: exp };
    }

    case 'cut': {
      let delim = '\t';
      let fieldSpec = '1';
      for (const a of args) {
        if (a.startsWith("-d'") && a.endsWith("'")) {
          delim = a.slice(3, -1);
        } else if (a.startsWith('-d')) {
          delim = a.slice(2).replace(/^["']|["']$/g, '');
        } else if (a.startsWith('-f')) {
          fieldSpec = a.slice(2);
        }
      }
      return {
        output: execCut(lines, delim, fieldSpec),
        explanation: `cut -d'${delim}' -f${fieldSpec}: Rozdělí řádek podle '${delim}' a vybere sloupec ${fieldSpec}.`,
      };
    }

    case 'awk': {
      const progArg = args.find((a) => a.startsWith('{') || a.includes('{')) || args[0] || '';
      const prog = unquote(progArg);
      return {
        output: execAwk(lines, prog),
        explanation: `awk "${prog}": Provede extrakci nebo transformaci sloupců.`,
      };
    }

    case 'sort': {
      const isN = args.includes('-n') || args.includes('-rn') || args.includes('-nr');
      const isR = args.includes('-r') || args.includes('-rn') || args.includes('-nr');
      const isU = args.includes('-u');
      let kCol: number | undefined;
      const kIdx = args.indexOf('-k');
      if (kIdx !== -1 && args[kIdx + 1]) {
        kCol = parseInt(args[kIdx + 1], 10);
      }
      return {
        output: execSort(lines, { n: isN, r: isR, u: isU, k: kCol }),
        explanation: `sort${isR ? ' -r' : ''}${isN ? ' -n' : ''}: Seřadí řádky ${isN ? 'numericky' : 'abecedně'}${isR ? ' sestupně' : ' vzestupně'}.`,
      };
    }

    case 'uniq': {
      const isC = args.includes('-c');
      const isD = args.includes('-d');
      return {
        output: execUniq(lines, { c: isC, d: isD }),
        explanation: `uniq${isC ? ' -c' : ''}: ${isC ? 'Spočítá četnost sousedních duplicitních řádků.' : 'Odstraní sousední duplicity.'}`,
      };
    }

    case 'tr': {
      const nonFlagArgs = args.filter((a) => !a.startsWith('-')).map(unquote);
      const set1 = nonFlagArgs[0] || '';
      const set2 = nonFlagArgs[1] || '';
      const isDelete = args.includes('-d');
      return {
        output: execTr(lines, set1, set2, isDelete),
        explanation: `tr ${set1} ${set2}: Převede znaky ze sady 1 do sady 2.`,
      };
    }

    case 'sed': {
      const exprArg = args.find((a) => a.startsWith('s')) || args[0] || '';
      const expr = unquote(exprArg);
      return {
        output: execSed(lines, expr),
        explanation: `sed "${expr}": Nahradí text v každém řádku.`,
      };
    }

    case 'wc': {
      const isL = args.includes('-l');
      const isW = args.includes('-w');
      return {
        output: execWc(lines, isL, isW),
        explanation: `wc${isL ? ' -l' : ''}: Spočítá počet ${isL ? 'řádků' : 'slov'}.`,
      };
    }

    case 'tee': {
      const file = args[0] || 'file';
      return {
        output: lines,
        explanation: `tee ${file}: Uloží kopii do souboru a proud předá beze změny dál.`,
      };
    }

    case 'jq': {
      const query = unquote(args[0] || '.');
      return {
        output: execJq(lines, query),
        explanation: `jq "${query}": Zpracuje JSON strukturu dle filtru.`,
      };
    }

    case 'column': {
      const isT = args.includes('-t');
      return {
        output: execColumn(lines, isT),
        explanation: 'column -t: Zarovná sloupce do přehledné tabulky.',
      };
    }

    default:
      return { output: lines, explanation: `Spuštěn příkaz: ${cmdString}` };
  }
}

/**
 * Executes a pipeline of commands or blocks sequentially over raw input data.
 * Produces live intermediate outputs after each command step.
 */
export function executePipeline(
  inputLines: string[],
  blocksOrPipeline: Block[] | string
): PipelineExecutionResult {
  const startTime = performance.now();
  let commands: string[] = [];

  if (typeof blocksOrPipeline === 'string') {
    commands = blocksOrPipeline
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    // In Log Forge, filter blocks are chained.
    // Connectors like '|' separate commands. If user didn't place '|', we treat each non-op block as a pipeline step.
    const currentCmdTokens: string[] = [];
    for (const b of blocksOrPipeline) {
      if (b.text === '|') {
        if (currentCmdTokens.length > 0) {
          commands.push(currentCmdTokens.join(' '));
          currentCmdTokens.length = 0;
        }
      } else {
        currentCmdTokens.push(b.text);
      }
    }
    if (currentCmdTokens.length > 0) {
      commands.push(currentCmdTokens.join(' '));
    }
  }

  let currentLines = [...inputLines];
  const stages: PipelineStageResult[] = [];

  // Stage 0: raw input data
  stages.push({
    stageIndex: 0,
    commandText: '[Vstupní data]',
    output: currentLines,
    lineCount: currentLines.length,
    explanation: 'Původní nestrukturovaný log.',
  });

  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i];
    const { output, explanation } = executeCommandOnLines(currentLines, cmd);
    currentLines = output;
    stages.push({
      stageIndex: i + 1,
      commandText: cmd,
      output: currentLines,
      lineCount: currentLines.length,
      explanation,
    });
  }

  const executionTimeMs = performance.now() - startTime;

  return {
    stages,
    finalOutput: currentLines,
    executionTimeMs,
  };
}
