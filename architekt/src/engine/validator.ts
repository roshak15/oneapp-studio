import { Block, Task, ErrorRule } from '../types/content';
import { parsePipeline, ParsedPipeline, CommandSegment } from './parser';

export interface ValidationResult {
  valid: boolean;
  message?: string;
  matchedSolution?: string;
  errorType?: 'syntax' | 'rule' | 'misconception' | 'semantic' | 'output_mismatch';
  diagnostics?: string[];
}

/**
 * Checks if two command segments are semantically equivalent:
 * - Same command name
 * - Same set of flags (order-independent)
 * - Same arguments in order
 * - Same redirections
 */
export function areSegmentsEquivalent(a: CommandSegment, b: CommandSegment): boolean {
  if (a.command !== b.command) return false;

  // Compare flags sets
  const sortedFlagsA = [...a.flags].sort();
  const sortedFlagsB = [...b.flags].sort();
  if (sortedFlagsA.length !== sortedFlagsB.length) return false;
  for (let i = 0; i < sortedFlagsA.length; i++) {
    if (sortedFlagsA[i] !== sortedFlagsB[i]) return false;
  }

  // Compare arguments
  if (a.args.length !== b.args.length) return false;
  for (let i = 0; i < a.args.length; i++) {
    if (a.args[i] !== b.args[i]) return false;
  }

  // Compare redirections
  if (a.redirections.length !== b.redirections.length) return false;
  for (let i = 0; i < a.redirections.length; i++) {
    if (
      a.redirections[i].type !== b.redirections[i].type ||
      a.redirections[i].target !== b.redirections[i].target
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Checks if two parsed pipelines are semantically equivalent:
 * - Same number of segments and operators
 * - Same operators at each step
 * - Each segment equivalent according to areSegmentsEquivalent
 */
export function arePipelinesEquivalent(a: ParsedPipeline, b: ParsedPipeline): boolean {
  if (a.segments.length !== b.segments.length) return false;
  if (a.operators.length !== b.operators.length) return false;

  for (let i = 0; i < a.operators.length; i++) {
    if (a.operators[i] !== b.operators[i]) return false;
  }

  for (let i = 0; i < a.segments.length; i++) {
    if (!areSegmentsEquivalent(a.segments[i], b.segments[i])) return false;
  }

  return true;
}

/**
 * Evaluates a single error rule against the assembled blocks and command string.
 * Returns the error message if the error condition is met (meaning student made a mistake).
 */
export function evaluateErrorRule(
  rule: ErrorRule,
  commandStr: string,
  blocks: Block[]
): string | null {
  const [type, param] = rule.when.split(/:(.+)/);
  if (!type || !param) return null;

  const blockTexts = blocks.map(b => b.text.trim());
  const blockIds = blocks.map(b => b.id);

  switch (type) {
    case 'usesBlock': {
      const target = param.trim();
      const hasBlock =
        blockTexts.some(t => t === target) ||
        blockIds.some(id => id === target);
      if (hasBlock) return rule.message;
      break;
    }

    case 'missing': {
      const target = param.trim();
      const hasBlock =
        blockTexts.some(t => t === target) ||
        blockIds.some(id => id === target) ||
        commandStr.split(/\s+/).some(t => t === target);
      if (!hasBlock) return rule.message;
      break;
    }

    case 'order': {
      // e.g. "order:uniq<sort" (triggers if uniq appears before sort)
      // or "order:sort>uniq" (triggers if sort appears after uniq)
      if (param.includes('<')) {
        const [first, second] = param.split('<').map(s => s.trim());
        const idxFirst = blockTexts.findIndex(t => t.includes(first));
        const idxSecond = blockTexts.findIndex(t => t.includes(second));
        if (idxFirst !== -1 && idxSecond !== -1 && idxFirst < idxSecond) {
          return rule.message;
        }
      } else if (param.includes('>')) {
        const [first, second] = param.split('>').map(s => s.trim());
        const idxFirst = blockTexts.findIndex(t => t.includes(first));
        const idxSecond = blockTexts.findIndex(t => t.includes(second));
        if (idxFirst !== -1 && idxSecond !== -1 && idxFirst > idxSecond) {
          return rule.message;
        }
      }
      break;
    }

    case 'count': {
      // e.g. "count:>3" or "count:<2"
      if (param.startsWith('>')) {
        const max = parseInt(param.slice(1), 10);
        if (blocks.length > max) return rule.message;
      } else if (param.startsWith('<')) {
        const min = parseInt(param.slice(1), 10);
        if (blocks.length < min) return rule.message;
      }
      break;
    }

    case 'regex': {
      try {
        const regex = new RegExp(param);
        if (regex.test(commandStr)) return rule.message;
      } catch (e) {
        console.warn('Invalid error rule regex:', param);
      }
      break;
    }
  }

  return null;
}

/**
 * Validates a student's assembled command in Mode A (Builder).
 */
export function validateCommand(
  blocks: Block[],
  task: Task
): ValidationResult {
  if (!blocks || blocks.length === 0) {
    return {
      valid: false,
      message: 'Příkaz je prázdný. Přetáhněte bloky do terminálu.',
      errorType: 'syntax',
    };
  }

  // Join block texts into raw command string
  const commandStr = blocks
    .map(b => b.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Check custom task error rules first (targeted feedback)
  if (task.errorRules) {
    for (const rule of task.errorRules) {
      const errorMsg = evaluateErrorRule(rule, commandStr, blocks);
      if (errorMsg) {
        return {
          valid: false,
          message: errorMsg,
          errorType: 'rule',
        };
      }
    }
  }

  // 2. Check for distractors that have defined misconceptions
  for (const block of blocks) {
    if (block.role === 'distractor' && block.misconception) {
      return {
        valid: false,
        message: block.misconception,
        errorType: 'misconception',
      };
    }
  }

  // 3. Parse student command
  let studentParsed: ParsedPipeline;
  try {
    studentParsed = parsePipeline(commandStr);
  } catch (e) {
    return {
      valid: false,
      message: 'Chyba syntaxe při zpracování příkazu.',
      errorType: 'syntax',
    };
  }

  // 4. Compare against accepted solutions
  const acceptedSolutions = [...(task.solutions || [])];
  if (task.referenceSolution && !acceptedSolutions.includes(task.referenceSolution)) {
    acceptedSolutions.push(task.referenceSolution);
  }

  for (const sol of acceptedSolutions) {
    const solParsed = parsePipeline(sol);
    if (arePipelinesEquivalent(studentParsed, solParsed)) {
      return {
        valid: true,
        matchedSolution: sol,
      };
    }
  }

  // 5. Fallback diagnostic feedback if no match found
  // Check if student missed required blocks
  const requiredBlocks = task.blocks.filter(b => b.role === 'required');
  const missingRequired = requiredBlocks.filter(
    req => !blocks.some(b => b.id === req.id || b.text === req.text)
  );

  if (missingRequired.length > 0) {
    return {
      valid: false,
      message: `V příkazu chybí nezbytný prvek: ${missingRequired[0].text}`,
      errorType: 'semantic',
    };
  }

  // Check if student used any distractor block without specific misconception
  const usedDistractor = blocks.find(b => b.role === 'distractor');
  if (usedDistractor) {
    return {
      valid: false,
      message: `Blok "${usedDistractor.text}" do tohoto řešení nepatří.`,
      errorType: 'misconception',
    };
  }

  // Order or operator issue fallback
  if (studentParsed.operators.length !== (task.solutions?.[0] ? parsePipeline(task.solutions[0]).operators.length : 0)) {
    return {
      valid: false,
      message: 'Zkontrolujte propojení příkazů (roura | nebo operátory).',
      errorType: 'syntax',
    };
  }

  return {
    valid: false,
    message: 'Příkaz není ve správném tvaru nebo pořadí parametrů.',
    errorType: 'semantic',
  };
}
