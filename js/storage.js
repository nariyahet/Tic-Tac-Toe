(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.TicTacToeStorage = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "tic_tac_toe_premium_state_v1";
  const MAX_HISTORY = 30;

  function createDefaultState() {
    return {
      scores: {
        O: 0,
        X: 0,
        draw: 0,
      },
      series: {
        mode: "free",
        O: 0,
        X: 0,
        draws: 0,
        round: 1,
      },
      settings: {
        mode: "pvp",
        difficulty: "medium",
        humanMark: "O",
        playerOName: "Player O",
        playerXName: "Player X",
        muted: false,
        theme: "light",
      },
      stats: {
        totalGames: 0,
        oWins: 0,
        xWins: 0,
        draws: 0,
        currentStreak: 0,
        currentStreakHolder: null,
        bestStreak: 0,
        bestStreakHolder: null,
      },
      history: [],
    };
  }

  function safeNonNegInt(val, fallback) {
    return Number.isInteger(val) && val >= 0 ? val : fallback;
  }

  function safeString(val, fallback, maxLen) {
    if (typeof val !== "string") return fallback;
    const trimmed = val.trim().slice(0, maxLen || 24);
    return trimmed.length > 0 ? trimmed : fallback;
  }

  function sanitizeState(raw) {
    const def = createDefaultState();
    if (!raw || typeof raw !== "object") return def;

    const scores = raw.scores && typeof raw.scores === "object" ? raw.scores : {};
    const series = raw.series && typeof raw.series === "object" ? raw.series : {};
    const settings =
      raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    const stats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
    const history = Array.isArray(raw.history) ? raw.history : [];

    const validSeriesModes = ["free", "bo3", "bo5", "bo10"];
    const validModes = ["pvp", "ai"];
    const validDiffs = ["easy", "medium", "hard", "unbeatable"];
    const validMarks = ["O", "X"];
    const validThemes = ["light", "dark"];

    const sanitizedHistory = history
      .filter((item) => item && typeof item === "object")
      .slice(0, MAX_HISTORY)
      .map((item) => ({
        id: safeString(String(item.id || ""), String(Date.now()), 32),
        winner:
          item.winner === "O" || item.winner === "X" || item.winner === "draw"
            ? item.winner
            : "draw",
        winnerLabel: safeString(item.winnerLabel, "Draw", 30),
        mode: validModes.includes(item.mode) ? item.mode : "pvp",
        difficulty: validDiffs.includes(item.difficulty)
          ? item.difficulty
          : null,
        moves: safeNonNegInt(item.moves, 0),
        timestamp: safeNonNegInt(item.timestamp, 0),
      }));

    return {
      scores: {
        O: safeNonNegInt(scores.O, 0),
        X: safeNonNegInt(scores.X, 0),
        draw: safeNonNegInt(scores.draw, 0),
      },
      series: {
        mode: validSeriesModes.includes(series.mode) ? series.mode : "free",
        O: safeNonNegInt(series.O, 0),
        X: safeNonNegInt(series.X, 0),
        draws: safeNonNegInt(series.draws, 0),
        round: Math.max(1, safeNonNegInt(series.round, 1)),
      },
      settings: {
        mode: validModes.includes(settings.mode) ? settings.mode : "pvp",
        difficulty: validDiffs.includes(settings.difficulty)
          ? settings.difficulty
          : "medium",
        humanMark: validMarks.includes(settings.humanMark)
          ? settings.humanMark
          : "O",
        playerOName: safeString(settings.playerOName, "Player O", 18),
        playerXName: safeString(settings.playerXName, "Player X", 18),
        muted: Boolean(settings.muted),
        theme: validThemes.includes(settings.theme) ? settings.theme : "light",
      },
      stats: {
        totalGames: safeNonNegInt(stats.totalGames, 0),
        oWins: safeNonNegInt(stats.oWins, 0),
        xWins: safeNonNegInt(stats.xWins, 0),
        draws: safeNonNegInt(stats.draws, 0),
        currentStreak: safeNonNegInt(stats.currentStreak, 0),
        currentStreakHolder:
          stats.currentStreakHolder === "O" || stats.currentStreakHolder === "X"
            ? stats.currentStreakHolder
            : null,
        bestStreak: safeNonNegInt(stats.bestStreak, 0),
        bestStreakHolder:
          stats.bestStreakHolder === "O" || stats.bestStreakHolder === "X"
            ? stats.bestStreakHolder
            : null,
      },
      history: sanitizedHistory,
    };
  }

  function loadState(storage) {
    const store =
      storage ||
      (typeof window !== "undefined" && window.localStorage
        ? window.localStorage
        : null);
    if (!store) return createDefaultState();

    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return sanitizeState(parsed);
    } catch {
      return createDefaultState();
    }
  }

  function saveState(state, storage) {
    const store =
      storage ||
      (typeof window !== "undefined" && window.localStorage
        ? window.localStorage
        : null);
    if (!store) return false;

    try {
      const clean = sanitizeState(state);
      store.setItem(STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch {
      return false;
    }
  }

  return {
    STORAGE_KEY,
    MAX_HISTORY,
    createDefaultState,
    sanitizeState,
    loadState,
    saveState,
  };
});
