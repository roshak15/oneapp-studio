export interface CommandSegment {
  raw: string;
  command: string;
  flags: string[]; // Normalized flags, e.g. ['-l', '-a'] or ['--all']
  args: string[]; // Non-flag arguments, e.g. ['access.log', '404']
  redirections: Redirection[];
}

export interface Redirection {
  type: '>' | '>>' | '2>' | '2>&1' | '<' | '2>>';
  target?: string;
}

export type PipelineOperator = '|' | '&&' | '||' | ';';

export interface ParsedPipeline {
  raw: string;
  segments: CommandSegment[];
  operators: PipelineOperator[];
}

/**
 * Splits a command string into shell tokens while respecting single and double quotes.
 */
export function tokenizeShell(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === '\\' && !inSingleQuote) {
      escaped = true;
      continue;
    }

    if (char === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      current += char;
      continue;
    }

    if (char === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      current += char;
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote) {
      // Check multi-char operators: '&&', '||', '>>', '2>&1'
      const twoChar = input.slice(i, i + 2);
      const fourChar = input.slice(i, i + 4);

      if (fourChar === '2>&1') {
        if (current.trim()) tokens.push(current.trim());
        tokens.push('2>&1');
        current = '';
        i += 3;
        continue;
      }

      if (twoChar === '&&' || twoChar === '||' || twoChar === '>>' || twoChar === '2>') {
        if (current.trim()) tokens.push(current.trim());
        tokens.push(twoChar);
        current = '';
        i += 1;
        continue;
      }

      if (char === '|' || char === ';' || char === '>' || char === '<') {
        if (current.trim()) tokens.push(current.trim());
        tokens.push(char);
        current = '';
        continue;
      }

      if (/\s/.test(char)) {
        if (current.trim()) {
          tokens.push(current.trim());
          current = '';
        }
        continue;
      }
    }

    current += char;
  }

  if (current.trim()) {
    tokens.push(current.trim());
  }

  return tokens;
}

/**
 * Strips wrapping quotes from a token if present: "'foo'" -> "foo"
 */
export function unquote(token: string): string {
  if (
    (token.startsWith("'") && token.endsWith("'")) ||
    (token.startsWith('"') && token.endsWith('"'))
  ) {
    return token.slice(1, -1);
  }
  return token;
}

/**
 * Normalizes short flags: e.g. "-la" -> ["-l", "-a"], "-v" -> ["-v"], "--long" -> ["--long"]
 */
export function expandFlags(flag: string): string[] {
  if (flag.startsWith('--')) {
    return [flag];
  }
  if (flag.startsWith('-') && flag.length > 2 && !/^\d+$/.test(flag.slice(1))) {
    // If it's something like -rn or -la (not negative numbers like -5)
    if (/^-[a-zA-Z]+$/.test(flag)) {
      return flag.slice(1).split('').map(c => `-${c}`);
    }
  }
  return [flag];
}

const REDIRECTION_TOKENS = ['>', '>>', '2>', '2>&1', '<'];

/**
 * PowerShell cmdlets follow the Verb-Noun convention (e.g. New-NetFirewallRule, Where-Object).
 */
export function isPowerShellCmdlet(command: string): boolean {
  return /^[A-Z][a-zA-Z]+-[A-Z][a-zA-Z]+$/.test(command);
}

/**
 * Parses a single command segment's tokens into command, flags, args, redirections.
 *
 * Special cases:
 * - PowerShell cmdlets: named parameters "-Name value" are normalized to "-name=value"
 *   (case-insensitive names, order-independent). Single-letter flag expansion is NOT applied.
 * - netsh: "key=value" arguments are order-independent (keys case-insensitive),
 *   positional context words (advfirewall firewall add rule) keep their order.
 */
export function parseCommandTokens(tokens: string[]): CommandSegment {
  if (tokens.length === 0) {
    return { raw: '', command: '', flags: [], args: [], redirections: [] };
  }

  const command = tokens[0];
  const flags: string[] = [];
  const args: string[] = [];
  const keyValueArgs: string[] = [];
  const redirections: Redirection[] = [];
  const isPowerShell = isPowerShellCmdlet(command);
  const isNetsh = command.toLowerCase() === 'netsh';

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];

    if (REDIRECTION_TOKENS.includes(token)) {
      if (token === '2>&1') {
        redirections.push({ type: '2>&1' });
      } else {
        const target = tokens[i + 1];
        redirections.push({ type: token as Redirection['type'], target: target ? unquote(target) : undefined });
        i++; // skip target token
      }
      continue;
    }

    if (isPowerShell && token.startsWith('-')) {
      const name = token.toLowerCase();
      const next = tokens[i + 1];
      if (next !== undefined && !next.startsWith('-') && !REDIRECTION_TOKENS.includes(next)) {
        flags.push(`${name}=${unquote(next)}`);
        i++;
      } else {
        flags.push(name); // switch parameter
      }
      continue;
    }

    if (isNetsh && /^[a-zA-Z]+=/.test(token)) {
      const eq = token.indexOf('=');
      keyValueArgs.push(`${token.slice(0, eq).toLowerCase()}=${unquote(token.slice(eq + 1))}`);
      continue;
    }

    // Flag detection: starts with '-' but is not purely a negative number like "-5" (though head -5 is sometimes used)
    if (token.startsWith('-')) {
      const expanded = expandFlags(token);
      flags.push(...expanded);
    } else {
      args.push(unquote(token));
    }
  }

  return {
    raw: tokens.join(' '),
    command: isPowerShell ? command.toLowerCase() : command,
    flags: flags.sort(),
    args: [...args, ...keyValueArgs.sort()],
    redirections,
  };
}

/**
 * Parses an entire command or pipeline string into structured AST.
 */
export function parsePipeline(commandStr: string): ParsedPipeline {
  const tokens = tokenizeShell(commandStr.trim());
  const segments: CommandSegment[] = [];
  const operators: PipelineOperator[] = [];

  let currentTokens: string[] = [];

  for (const token of tokens) {
    if (token === '|' || token === '&&' || token === '||' || token === ';') {
      if (currentTokens.length > 0) {
        segments.push(parseCommandTokens(currentTokens));
        currentTokens = [];
      }
      operators.push(token as PipelineOperator);
    } else {
      currentTokens.push(token);
    }
  }

  if (currentTokens.length > 0) {
    segments.push(parseCommandTokens(currentTokens));
  }

  return {
    raw: commandStr,
    segments,
    operators,
  };
}
