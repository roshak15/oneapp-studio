import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateGrade, DEFAULT_GRADING_SCALE } from "../public/js/utils/gradingUtils.js";

test("TEST-GRD-01: calculateGrade boundary conditions", () => {
  assert.equal(calculateGrade(91, 100, DEFAULT_GRADING_SCALE, false), 1);
  assert.equal(calculateGrade(75, 100, DEFAULT_GRADING_SCALE, false), 2);
  assert.equal(calculateGrade(58, 100, DEFAULT_GRADING_SCALE, false), 3);
  assert.equal(calculateGrade(41, 100, DEFAULT_GRADING_SCALE, false), 4);
  assert.equal(calculateGrade(40, 100, DEFAULT_GRADING_SCALE, false), 5);
});

test("TEST-GRD-02: calculateGrade edge cases (maxScore zero or negative)", () => {
  assert.equal(calculateGrade(0, 0, DEFAULT_GRADING_SCALE, false), 5);
  assert.equal(calculateGrade(-5, 100, DEFAULT_GRADING_SCALE, false), 5);
  assert.equal(calculateGrade(10, -10, DEFAULT_GRADING_SCALE, false), 5);
});

test("TEST-GRD-03: calculateGrade cheated flag always returns 5", () => {
  assert.equal(calculateGrade(100, 100, DEFAULT_GRADING_SCALE, true), 5);
});
