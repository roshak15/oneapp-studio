export function computeOutputDiff(actual: string[], expected: string[]) {
  const normActual = actual.map((l) => l.trim());
  const normExpected = expected.map((l) => l.trim());

  const isExactMatch = normActual.join('\n') === normExpected.join('\n');
  if (isExactMatch) {
    return { isExactMatch: true, missing: [], extra: [], isOrderOnly: false };
  }

  const missing = expected.filter((exp) => !actual.some((act) => act.trim() === exp.trim()));
  const extra = actual.filter((act) => !expected.some((exp) => exp.trim() === act.trim()));

  const actualSorted = [...normActual].sort().join('\n');
  const expectedSorted = [...normExpected].sort().join('\n');
  const isOrderOnly = actualSorted === expectedSorted && !isExactMatch;

  return {
    isExactMatch: false,
    missing,
    extra,
    isOrderOnly,
  };
}
