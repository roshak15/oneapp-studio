export const DEFAULT_GRADING_SCALE = { 1: 91, 2: 75, 3: 58, 4: 41 };

export function calculateGrade(score, maxScore, gradingScale = DEFAULT_GRADING_SCALE, cheated = false) {
  if (cheated) return 5;
  if (!maxScore || maxScore <= 0 || score <= 0) return 5;
  const pct = (score * 100) / maxScore;
  const scale = gradingScale || DEFAULT_GRADING_SCALE;
  if (pct >= (scale[1] ?? 91)) return 1;
  if (pct >= (scale[2] ?? 75)) return 2;
  if (pct >= (scale[3] ?? 58)) return 3;
  if (pct >= (scale[4] ?? 41)) return 4;
  return 5;
}
