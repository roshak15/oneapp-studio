/**
 * Pure TypeScript implementations of selected GNU coreutils and text processing utilities.
 * All functions operate in-memory on string[] lines.
 */

export interface GrepFlags {
  v?: boolean; // invert match
  i?: boolean; // ignore case
  c?: boolean; // count lines
  E?: boolean; // extended regex
}

export interface SortFlags {
  n?: boolean; // numeric sort
  r?: boolean; // reverse
  u?: boolean; // unique
  k?: number;  // key column (1-indexed)
}

export interface UniqFlags {
  c?: boolean; // count prefix
  d?: boolean; // only duplicates
}

export function execCat(lines: string[]): string[] {
  return [...lines];
}

export function execHead(lines: string[], count: number = 10): string[] {
  return lines.slice(0, Math.max(0, count));
}

export function execTail(lines: string[], count: number = 10, offsetFromStart: boolean = false): string[] {
  if (offsetFromStart) {
    const startIdx = Math.max(0, count - 1);
    return lines.slice(startIdx);
  }
  if (count <= 0) return [];
  return lines.slice(-count);
}

export function execGrep(lines: string[], pattern: string, flags: GrepFlags = {}): string[] {
  let regex: RegExp;
  const regexFlags = flags.i ? 'i' : '';

  try {
    regex = new RegExp(pattern, regexFlags);
  } catch {
    // If not a valid regex, escape special characters
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    regex = new RegExp(escaped, regexFlags);
  }

  const matches = lines.filter((line) => {
    const isMatch = regex.test(line);
    return flags.v ? !isMatch : isMatch;
  });

  if (flags.c) {
    return [matches.length.toString()];
  }

  return matches;
}

export function execCut(lines: string[], delimiter: string = '\t', fieldSpec: string | number = 1): string[] {
  const specStr = String(fieldSpec);
  const fields = specStr.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n));

  return lines.map((line) => {
    const parts = line.split(delimiter);
    const selected = fields.map((f) => {
      const idx = f - 1;
      return idx >= 0 && idx < parts.length ? parts[idx] : '';
    });
    return selected.join(delimiter);
  });
}

/**
 * Supported subset of awk:
 * - '{print $N}' -> prints N-th column (1-indexed, whitespace separated)
 * - '{print $N, $M}' -> prints multiple columns separated by space
 * - '$N == "value" {print $M}' -> conditional equality filter
 * - '$N != "value" {print $M}' -> conditional inequality filter
 * - '/pattern/ {print $N}' or '$N ~ /pattern/ {print $M}'
 */
export function execAwk(lines: string[], program: string): string[] {
  const trimmed = program.trim();

  // Pattern: condition? {print ...}
  const match = trimmed.match(/^(?:([^{]+)\s+)?\{\s*print\s+([^}]+)\s*\}$/);
  if (!match) {
    // If syntax is just '{print}' -> print entire line
    if (/^\{\s*print\s*\}$/.test(trimmed)) {
      return [...lines];
    }
    return lines;
  }

  const conditionStr = match[1]?.trim();
  const printFieldsStr = match[2]?.trim();

  // Parse print fields (e.g. "$1", "$1, $3", "$1, $2")
  const fieldRefs = printFieldsStr
    .split(',')
    .map((s) => s.trim())
    .map((ref) => {
      if (ref.startsWith('$')) {
        return parseInt(ref.slice(1), 10);
      }
      return ref.replace(/^["']|["']$/g, '');
    });

  const results: string[] = [];

  for (const line of lines) {
    // AWK default delimiter collapses all consecutive whitespace
    const cols = line.trim().split(/\s+/).filter(Boolean);

    // Evaluate condition if present
    if (conditionStr) {
      let condPassed = true;
      // Condition: $N == "..."
      const eqMatch = conditionStr.match(/^\$(\d+)\s*==\s*["']([^"']*)["']$/);
      if (eqMatch) {
        const colIdx = parseInt(eqMatch[1], 10) - 1;
        condPassed = cols[colIdx] === eqMatch[2];
      }

      // Condition: $N != "..."
      const neqMatch = conditionStr.match(/^\$(\d+)\s*!=\s*["']([^"']*)["']$/);
      if (neqMatch) {
        const colIdx = parseInt(neqMatch[1], 10) - 1;
        condPassed = cols[colIdx] !== neqMatch[2];
      }

      // Condition: /pattern/
      const regexMatch = conditionStr.match(/^\/(.+)\/$/);
      if (regexMatch) {
        condPassed = new RegExp(regexMatch[1]).test(line);
      }

      if (!condPassed) continue;
    }

    // Format output
    const outputCols = fieldRefs.map((ref) => {
      if (typeof ref === 'number') {
        if (ref === 0) return line;
        return cols[ref - 1] ?? '';
      }
      return ref;
    });

    results.push(outputCols.join(' '));
  }

  return results;
}

export function execSort(lines: string[], flags: SortFlags = {}): string[] {
  const result = [...lines];

  result.sort((a, b) => {
    let valA = a;
    let valB = b;

    if (flags.k) {
      const colsA = a.trim().split(/\s+/);
      const colsB = b.trim().split(/\s+/);
      const idx = flags.k - 1;
      valA = colsA[idx] ?? '';
      valB = colsB[idx] ?? '';
    }

    let cmp: number;
    if (flags.n) {
      // Parse leading numeric value
      const numA = parseFloat(valA.trim());
      const numB = parseFloat(valB.trim());
      const validA = !isNaN(numA);
      const validB = !isNaN(numB);

      if (validA && validB) {
        cmp = numA - numB;
      } else if (validA) {
        cmp = -1;
      } else if (validB) {
        cmp = 1;
      } else {
        cmp = valA.localeCompare(valB);
      }
    } else {
      cmp = valA.localeCompare(valB);
    }

    return flags.r ? -cmp : cmp;
  });

  if (flags.u) {
    return Array.from(new Set(result));
  }

  return result;
}

export function execUniq(lines: string[], flags: UniqFlags = {}): string[] {
  if (lines.length === 0) return [];

  const groups: { line: string; count: number }[] = [];
  let current = lines[0];
  let currentCount = 1;

  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === current) {
      currentCount++;
    } else {
      groups.push({ line: current, count: currentCount });
      current = lines[i];
      currentCount = 1;
    }
  }
  groups.push({ line: current, count: currentCount });

  let filtered = groups;
  if (flags.d) {
    filtered = groups.filter((g) => g.count > 1);
  }

  if (flags.c) {
    // GNU uniq -c formats with 7-space right-aligned count + space + line
    return filtered.map((g) => {
      const countStr = g.count.toString().padStart(7, ' ');
      return `${countStr} ${g.line}`;
    });
  }

  return filtered.map((g) => g.line);
}

export function execTr(lines: string[], set1: string, set2: string = '', deleteOnly: boolean = false): string[] {
  const expandSet = (set: string): string => {
    let res = '';
    for (let i = 0; i < set.length; i++) {
      if (i + 2 < set.length && set[i + 1] === '-') {
        const start = set.charCodeAt(i);
        const end = set.charCodeAt(i + 2);
        for (let c = start; c <= end; c++) {
          res += String.fromCharCode(c);
        }
        i += 2;
      } else {
        res += set[i];
      }
    }
    return res;
  };

  const exp1 = expandSet(set1);
  const exp2 = expandSet(set2);

  return lines.map((line) => {
    let out = '';
    for (const ch of line) {
      const idx = exp1.indexOf(ch);
      if (idx !== -1) {
        if (deleteOnly) {
          continue;
        }
        out += exp2[Math.min(idx, exp2.length - 1)] ?? ch;
      } else {
        out += ch;
      }
    }
    return out;
  });
}

export function execSed(lines: string[], expression: string): string[] {
  // Format: s/find/replace/g or s|find|replace|g
  const sep = expression[1] || '/';
  const parts = expression.split(sep);

  if (parts[0] === 's' && parts.length >= 3) {
    const pattern = parts[1];
    const replacement = parts[2];
    const flags = parts[3] || '';
    const isGlobal = flags.includes('g');

    try {
      const regex = new RegExp(pattern, isGlobal ? 'g' : '');
      return lines.map((line) => line.replace(regex, replacement));
    } catch {
      return lines.map((line) => line.split(pattern).join(replacement));
    }
  }

  return lines;
}

export function execWc(lines: string[], countLines: boolean = false, countWords: boolean = false): string[] {
  if (countLines) {
    return [lines.length.toString()];
  }
  if (countWords) {
    let totalWords = 0;
    for (const line of lines) {
      const words = line.trim().split(/\s+/).filter(Boolean);
      totalWords += words.length;
    }
    return [totalWords.toString()];
  }
  return [lines.length.toString()];
}

export function execJq(lines: string[], query: string): string[] {
  const jsonText = lines.join('\n');
  try {
    const parsed = JSON.parse(jsonText);
    const q = query.trim();

    if (q === '.[]' && Array.isArray(parsed)) {
      return parsed.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item)));
    }

    if (q.startsWith('.')) {
      const field = q.slice(1);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item[field] ?? ''));
      }
      if (parsed && typeof parsed === 'object') {
        return [String(parsed[field] ?? '')];
      }
    }
  } catch {
    // Line-by-line fallback for json-lines
    const out: string[] = [];
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (query.startsWith('.')) {
          const field = query.slice(1);
          out.push(String(obj[field] ?? ''));
        }
      } catch { /* Ignorovat nevalidní řádek JSONL */ }
    }
    if (out.length > 0) return out;
  }

  return lines;
}

export function execColumn(lines: string[], tabulate: boolean = true): string[] {
  if (!tabulate || lines.length === 0) return lines;

  const rows = lines.map((line) => line.trim().split(/\s+/));
  const maxCols = Math.max(...rows.map((r) => r.length));
  const colWidths: number[] = new Array(maxCols).fill(0);

  for (const row of rows) {
    row.forEach((col, idx) => {
      colWidths[idx] = Math.max(colWidths[idx], col.length);
    });
  }

  return rows.map((row) =>
    row
      .map((col, idx) => (idx === row.length - 1 ? col : col.padEnd(colWidths[idx] + 2, ' ')))
      .join('')
  );
}
