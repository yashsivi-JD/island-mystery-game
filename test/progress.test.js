"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { defaultProgress, normalizeProgress } = require("../progress.js");

test("uses defaults for missing or non-object saved data", () => {
  assert.deepEqual(normalizeProgress(null), defaultProgress());
  assert.deepEqual(normalizeProgress([]), defaultProgress());
});

test("preserves valid scores and unlocks levels after completed expeditions", () => {
  assert.deepEqual(normalizeProgress({
    score: 125,
    highestScore: 100,
    levelScores: { "1": 300, "6": 50, invalid: 90 },
    cluesCollected: 6,
    completed: [1, 1, 6],
    unlocked: 1
  }), {
    score: 125,
    highestScore: 125,
    levelScores: { "1": 300 },
    cluesCollected: 6,
    completed: [1],
    unlocked: 2
  });
});

test("discards malformed values, invalid completions, and fractional unlocks", () => {
  assert.deepEqual(normalizeProgress({
    score: -5,
    highestScore: "900",
    levelScores: [300, 400],
    cluesCollected: -1,
    completed: [1, "2", 2, 3.5, 6],
    unlocked: 1.5
  }), {
    score: 0,
    highestScore: 0,
    levelScores: {},
    cluesCollected: 0,
    completed: [1, 2],
    unlocked: 3
  });
});

test("caps the highest unlocked level at the final expedition", () => {
  assert.equal(normalizeProgress({ unlocked: 99 }).unlocked, 5);
  assert.equal(normalizeProgress({ completed: [5] }).unlocked, 5);
});
