"use strict";

(() => {
  const defaultProgress = () => ({
    score: 0,
    highestScore: 0,
    levelScores: {},
    cluesCollected: 0,
    completed: [],
    unlocked: 1
  });
  const nonNegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;

  function normalizeProgress(saved) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return defaultProgress();
    const completed = Array.isArray(saved.completed)
      ? [...new Set(saved.completed.filter((level) => Number.isInteger(level) && level >= 1 && level <= 5))]
      : [];
    const levelScores = {};
    if (saved.levelScores && typeof saved.levelScores === "object" && !Array.isArray(saved.levelScores)) {
      for (const [level, score] of Object.entries(saved.levelScores)) {
        const number = Number(level);
        if (Number.isInteger(number) && number >= 1 && number <= 5 && Number.isSafeInteger(score) && score >= 0) {
          levelScores[number] = score;
        }
      }
    }
    const score = nonNegativeInteger(saved.score);
    const highestCompleted = completed.length ? Math.max(...completed) : 0;
    const unlocked = Number.isFinite(saved.unlocked) ? Math.floor(saved.unlocked) : 1;
    return {
      score,
      highestScore: Math.max(score, nonNegativeInteger(saved.highestScore)),
      levelScores,
      cluesCollected: nonNegativeInteger(saved.cluesCollected),
      completed,
      unlocked: Math.max(1, Math.min(5, Math.max(unlocked, highestCompleted + 1)))
    };
  }

  const api = { defaultProgress, normalizeProgress };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.islandMysteryProgress = api;
})();
