import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Engine = require("../js/engine.js");
const AI = require("../js/ai.js");
const Storage = require("../js/storage.js");

test("Engine: all 8 winning patterns detected for O and X", () => {
  for (const winner of ["O", "X"]) {
    for (const pattern of Engine.WIN_PATTERNS) {
      const board = Engine.createEmptyBoard();
      for (const idx of pattern) {
        board[idx] = winner;
      }
      const res = Engine.evaluateBoard(board);
      assert.equal(res.status, "win");
      assert.equal(res.winner, winner);
      assert.deepEqual(res.pattern, pattern);
    }
  }
});

test("Engine: draw detection on full board with no winner", () => {
  const drawBoards = [
    ["O", "X", "O", "O", "X", "X", "X", "O", "O"],
    ["X", "O", "X", "X", "O", "O", "O", "X", "X"],
    ["O", "O", "X", "X", "X", "O", "O", "X", "O"],
  ];
  for (const board of drawBoards) {
    const res = Engine.evaluateBoard(board);
    assert.equal(res.status, "draw");
    assert.equal(res.winner, null);
    assert.equal(res.pattern, null);
    assert.equal(res.moveCount, 9);
  }
});

test("Engine: invalid and occupied moves are rejected", () => {
  const board = ["O", "", "X", "", "", "", "", "", ""];
  assert.equal(Engine.isValidMove(board, 0), false);
  assert.equal(Engine.isValidMove(board, 2), false);
  assert.equal(Engine.isValidMove(board, -1), false);
  assert.equal(Engine.isValidMove(board, 9), false);
  assert.equal(Engine.isValidMove(board, 1.5), false);
  assert.equal(Engine.isValidMove(board, 1), true);
  assert.deepEqual(Engine.getAvailableMoves(board), [1, 3, 4, 5, 6, 7, 8]);
});

test("Engine: Best-of series target win thresholds", () => {
  assert.equal(Engine.checkSeriesWinner("free", { O: 10, X: 0 }), null);
  assert.equal(Engine.checkSeriesWinner("bo3", { O: 1, X: 1 }), null);
  assert.equal(Engine.checkSeriesWinner("bo3", { O: 2, X: 1 }), "O");
  assert.equal(Engine.checkSeriesWinner("bo5", { O: 2, X: 3 }), "X");
  assert.equal(Engine.checkSeriesWinner("bo10", { O: 5, X: 5 }), null);
  assert.equal(Engine.checkSeriesWinner("bo10", { O: 6, X: 4 }), "O");
});

test("AI Hard: always takes winning move and blocks immediate threats", () => {
  // AI is X, O threatens row 0 (0, 1) -> must block 2
  const threatBoard = ["O", "O", "", "", "X", "", "", "", ""];
  assert.equal(AI.chooseAIMove(threatBoard, "hard", "X", () => 0.99), 2);

  // AI is X and has winning move at 8 (0, 4, 8), even if O threatens row 2
  const winPriorityBoard = ["X", "", "", "", "X", "", "O", "O", ""];
  assert.equal(AI.chooseAIMove(winPriorityBoard, "hard", "X", () => 0.99), 8);
});

test("AI Easy & Medium: always return a valid empty cell", () => {
  const board = ["O", "X", "", "", "O", "", "X", "", ""];
  const valid = new Set(Engine.getAvailableMoves(board));
  for (const diff of ["easy", "medium"]) {
    for (let i = 0; i < 40; i++) {
      const move = AI.chooseAIMove(board, diff, "X");
      assert.ok(valid.has(move), `${diff} picked invalid move ${move}`);
    }
  }
});

test("AI Unbeatable: exhaustive game-tree check proves 0 losses as X (2nd) and O (1st)", () => {
  let statesChecked = 0;

  function verifyNeverLoses(board, isHumanTurn, humanMark, aiMark) {
    const evalRes = Engine.evaluateBoard(board);
    if (evalRes.status === "win") {
      assert.notEqual(
        evalRes.winner,
        humanMark,
        `Unbeatable AI lost on board: ${board.join(",")}`
      );
      statesChecked++;
      return;
    }
    if (evalRes.status === "draw") {
      statesChecked++;
      return;
    }

    if (isHumanTurn) {
      const moves = Engine.getAvailableMoves(board);
      for (const idx of moves) {
        board[idx] = humanMark;
        verifyNeverLoses(board, false, humanMark, aiMark);
        board[idx] = "";
      }
    } else {
      // Deterministic minimax (rng = null) checks optimal response across all branches
      const aiMove = AI.getBestMinimaxMove(board, aiMark, humanMark, null);
      assert.ok(Engine.isValidMove(board, aiMove));
      board[aiMove] = aiMark;
      verifyNeverLoses(board, true, humanMark, aiMark);
      board[aiMove] = "";
    }
  }

  // Case 1: Human is O (plays first), AI is X (plays second)
  verifyNeverLoses(Engine.createEmptyBoard(), true, "O", "X");
  // Case 2: AI is O (plays first), Human is X (plays second)
  verifyNeverLoses(Engine.createEmptyBoard(), false, "X", "O");

  assert.ok(statesChecked > 500, `Expected >500 terminal paths checked, got ${statesChecked}`);
});

test("Storage: save, reload, and sanitize corrupted localStorage safely", () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  const state = Storage.createDefaultState();
  state.scores.O = 4;
  state.scores.X = 2;
  state.scores.draw = 1;
  state.settings.playerOName = "Alice";
  assert.equal(Storage.saveState(state, mockStorage), true);

  const reloaded = Storage.loadState(mockStorage);
  assert.deepEqual(reloaded.scores, { O: 4, X: 2, draw: 1 });
  assert.equal(reloaded.settings.playerOName, "Alice");

  // Corrupt JSON
  mockStorage.setItem(Storage.STORAGE_KEY, "{broken json!!!");
  const afterCorrupt = Storage.loadState(mockStorage);
  assert.deepEqual(afterCorrupt.scores, { O: 0, X: 0, draw: 0 });
  assert.equal(afterCorrupt.settings.mode, "pvp");

  // Malformed negative/invalid fields
  mockStorage.setItem(
    Storage.STORAGE_KEY,
    JSON.stringify({
      scores: { O: -5, X: "nan", draw: 3 },
      settings: { mode: "hacked", difficulty: "impossible", theme: "neon" },
    })
  );
  const sanitized = Storage.loadState(mockStorage);
  assert.deepEqual(sanitized.scores, { O: 0, X: 0, draw: 3 });
  assert.equal(sanitized.settings.mode, "pvp");
  assert.equal(sanitized.settings.difficulty, "medium");
  assert.equal(sanitized.settings.theme, "light");
});
