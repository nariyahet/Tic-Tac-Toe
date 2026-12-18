(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.TicTacToeEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const WIN_PATTERNS = [
    [0, 1, 2],
    [0, 3, 6],
    [0, 4, 8],
    [1, 4, 7],
    [2, 5, 8],
    [2, 4, 6],
    [3, 4, 5],
    [6, 7, 8],
  ];

  const SERIES_CONFIG = {
    free: { id: "free", label: "Free Play", totalGames: null, targetWins: null },
    bo3: { id: "bo3", label: "Best of 3", totalGames: 3, targetWins: 2 },
    bo5: { id: "bo5", label: "Best of 5", totalGames: 5, targetWins: 3 },
    bo10: { id: "bo10", label: "Best of 10", totalGames: 10, targetWins: 6 },
  };

  function createEmptyBoard() {
    return Array(9).fill("");
  }

  function getAvailableMoves(board) {
    const moves = [];
    for (let i = 0; i < 9; i++) {
      if (board[i] === "") {
        moves.push(i);
      }
    }
    return moves;
  }

  function isValidMove(board, index) {
    return (
      Number.isInteger(index) &&
      index >= 0 &&
      index < 9 &&
      board[index] === ""
    );
  }

  function evaluateBoard(board) {
    for (let i = 0; i < WIN_PATTERNS.length; i++) {
      const [a, b, c] = WIN_PATTERNS[i];
      const v = board[a];
      if (v !== "" && v === board[b] && v === board[c]) {
        return {
          status: "win",
          winner: v,
          pattern: WIN_PATTERNS[i].slice(),
          moveCount: 9 - getAvailableMoves(board).length,
        };
      }
    }

    const available = getAvailableMoves(board);
    const moveCount = 9 - available.length;
    if (available.length === 0) {
      return {
        status: "draw",
        winner: null,
        pattern: null,
        moveCount,
      };
    }

    return {
      status: "playing",
      winner: null,
      pattern: null,
      moveCount,
    };
  }

  function getSeriesInfo(seriesMode) {
    return SERIES_CONFIG[seriesMode] || SERIES_CONFIG.free;
  }

  function checkSeriesWinner(seriesMode, seriesScores) {
    const info = getSeriesInfo(seriesMode);
    if (!info.targetWins) return null;
    if (seriesScores.O >= info.targetWins) return "O";
    if (seriesScores.X >= info.targetWins) return "X";
    return null;
  }

  function formatPlayerName(rawName, fallback) {
    if (typeof rawName !== "string") return fallback;
    const trimmed = rawName.trim().slice(0, 18);
    return trimmed.length > 0 ? trimmed : fallback;
  }

  function computeWinRate(wins, total) {
    if (!total || total <= 0) return 0;
    return Math.round((wins / total) * 100);
  }

  return {
    WIN_PATTERNS,
    SERIES_CONFIG,
    createEmptyBoard,
    getAvailableMoves,
    isValidMove,
    evaluateBoard,
    getSeriesInfo,
    checkSeriesWinner,
    formatPlayerName,
    computeWinRate,
  };
});
