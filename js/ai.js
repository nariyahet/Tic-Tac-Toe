(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    const engine = require("./engine.js");
    module.exports = factory(engine);
  } else {
    root.TicTacToeAI = factory(root.TicTacToeEngine);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (Engine) {
  "use strict";

  const DIFFICULTIES = ["easy", "medium", "hard", "unbeatable"];

  function findImmediateWinningMove(board, mark) {
    const available = Engine.getAvailableMoves(board);
    for (let i = 0; i < available.length; i++) {
      const idx = available[i];
      board[idx] = mark;
      const res = Engine.evaluateBoard(board);
      board[idx] = "";
      if (res.status === "win" && res.winner === mark) {
        return idx;
      }
    }
    return -1;
  }

  function minimax(board, depth, isMaximizing, aiMark, humanMark, alpha, beta) {
    const result = Engine.evaluateBoard(board);
    if (result.status === "win") {
      return result.winner === aiMark ? 10 - depth : depth - 10;
    }
    if (result.status === "draw") {
      return 0;
    }

    const available = Engine.getAvailableMoves(board);
    if (isMaximizing) {
      let best = -Infinity;
      for (let i = 0; i < available.length; i++) {
        const idx = available[i];
        board[idx] = aiMark;
        const score = minimax(
          board,
          depth + 1,
          false,
          aiMark,
          humanMark,
          alpha,
          beta
        );
        board[idx] = "";
        if (score > best) best = score;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < available.length; i++) {
        const idx = available[i];
        board[idx] = humanMark;
        const score = minimax(
          board,
          depth + 1,
          true,
          aiMark,
          humanMark,
          alpha,
          beta
        );
        board[idx] = "";
        if (score < best) best = score;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function getBestMinimaxMove(board, aiMark, humanMark, rng) {
    const available = Engine.getAvailableMoves(board);
    if (available.length === 0) return -1;

    // Fast path for empty board: center or corners are all mathematically optimal
    if (available.length === 9) {
      const openings = [0, 2, 4, 6, 8];
      return rng
        ? openings[Math.floor(rng() * openings.length)]
        : 4;
    }

    let bestScore = -Infinity;
    let bestMoves = [];

    for (let i = 0; i < available.length; i++) {
      const idx = available[i];
      board[idx] = aiMark;
      const score = minimax(
        board,
        0,
        false,
        aiMark,
        humanMark,
        -Infinity,
        Infinity
      );
      board[idx] = "";

      if (score > bestScore) {
        bestScore = score;
        bestMoves = [idx];
      } else if (score === bestScore) {
        bestMoves.push(idx);
      }
    }

    if (rng && bestMoves.length > 1) {
      return bestMoves[Math.floor(rng() * bestMoves.length)];
    }
    return bestMoves[0];
  }

  function pickStrategicFallback(board, rng) {
    const available = Engine.getAvailableMoves(board);
    if (available.length === 0) return -1;
    if (board[4] === "") return 4;
    const corners = [0, 2, 6, 8].filter((idx) => board[idx] === "");
    if (corners.length > 0) {
      return corners[Math.floor(rng() * corners.length)];
    }
    return available[Math.floor(rng() * available.length)];
  }

  function pickRandomMove(board, rng) {
    const available = Engine.getAvailableMoves(board);
    if (available.length === 0) return -1;
    return available[Math.floor(rng() * available.length)];
  }

  function chooseAIMove(boardInput, difficulty, aiMark, rng = Math.random) {
    const board = boardInput.slice();
    const humanMark = aiMark === "O" ? "X" : "O";
    const available = Engine.getAvailableMoves(board);
    if (available.length === 0) return -1;

    const level = DIFFICULTIES.includes(difficulty) ? difficulty : "medium";

    if (level === "unbeatable") {
      return getBestMinimaxMove(board, aiMark, humanMark, rng);
    }

    const winMove = findImmediateWinningMove(board, aiMark);
    const blockMove = findImmediateWinningMove(board, humanMark);

    if (level === "hard") {
      if (winMove !== -1) return winMove;
      if (blockMove !== -1) return blockMove;
      if (rng() < 0.75) {
        return getBestMinimaxMove(board, aiMark, humanMark, rng);
      }
      return pickStrategicFallback(board, rng);
    }

    if (level === "medium") {
      if (winMove !== -1 && rng() < 0.75) return winMove;
      if (blockMove !== -1 && rng() < 0.65) return blockMove;
      if (rng() < 0.45) {
        return pickStrategicFallback(board, rng);
      }
      return pickRandomMove(board, rng);
    }

    // Easy: occasional tactical awareness, mostly random
    if (winMove !== -1 && rng() < 0.25) return winMove;
    if (blockMove !== -1 && rng() < 0.2) return blockMove;
    return pickRandomMove(board, rng);
  }

  return {
    DIFFICULTIES,
    findImmediateWinningMove,
    getBestMinimaxMove,
    chooseAIMove,
  };
});
