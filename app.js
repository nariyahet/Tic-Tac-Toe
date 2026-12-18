(function () {
  "use strict";

  const Engine = window.TicTacToeEngine;
  const AI = window.TicTacToeAI;
  const Sound = window.TicTacToeSound;
  const Storage = window.TicTacToeStorage;

  const cells = Array.from(document.querySelectorAll(".cell"));
  const gameGrid = document.querySelector(".game");
  const resetButton = document.querySelector(".reset-button");
  const resetScoresButton = document.querySelector("#reset-scores-button");
  const newGameButton = document.querySelector(".new-button");
  const viewBoardButton = document.querySelector("#view-board-button");

  const msgContainer = document.querySelector(".msg-container");
  const msg = document.querySelector("#msg");
  const resultIcon = document.querySelector("#result-icon");
  const resultSubmsg = document.querySelector("#result-submsg");

  const scoreOElement = document.querySelector("#score-o");
  const scoreXElement = document.querySelector("#score-x");
  const scoreDrawElement = document.querySelector("#score-draw");
  const scoreCardO = document.querySelector("#score-card-o");
  const scoreCardX = document.querySelector("#score-card-x");
  const labelO = document.querySelector("#label-o");
  const labelX = document.querySelector("#label-x");

  const turnText = document.querySelector("#turn-text");
  const turnDot = document.querySelector("#turn-dot");
  const modeSubtitle = document.querySelector("#mode-subtitle");
  const seriesBadge = document.querySelector("#series-badge");
  const seriesRoundEl = document.querySelector("#series-round");
  const seriesScoreText = document.querySelector("#series-score-text");

  const winLineSvg = document.querySelector("#win-line-svg");
  const winLine = document.querySelector("#win-line");

  const modeButtons = Array.from(document.querySelectorAll("[data-mode]"));
  const seriesSelect = document.querySelector("#series-select");
  const aiBar = document.querySelector("#ai-bar");
  const difficultyButtons = Array.from(
    document.querySelectorAll("[data-difficulty]")
  );
  const humanMarkButtons = Array.from(
    document.querySelectorAll("[data-human-mark]")
  );

  const soundToggle = document.querySelector("#sound-toggle");
  const soundIconOn = document.querySelector("#sound-icon-on");
  const soundIconOff = document.querySelector("#sound-icon-off");
  const settingsSoundToggle = document.querySelector("#settings-sound-toggle");

  const statsButton = document.querySelector("#stats-button");
  const statsModal = document.querySelector("#stats-modal");
  const closeStatsModal = document.querySelector("#close-stats-modal");
  const statTotal = document.querySelector("#stat-total");
  const statORate = document.querySelector("#stat-o-rate");
  const statXRate = document.querySelector("#stat-x-rate");
  const statOLabel = document.querySelector("#stat-o-label");
  const statXLabel = document.querySelector("#stat-x-label");
  const statStreak = document.querySelector("#stat-streak");
  const historyList = document.querySelector("#history-list");
  const clearHistoryButton = document.querySelector("#clear-history-button");

  const settingsButton = document.querySelector("#settings-button");
  const settingsModal = document.querySelector("#settings-modal");
  const closeSettingsModal = document.querySelector("#close-settings-modal");
  const inputNameO = document.querySelector("#input-name-o");
  const inputNameX = document.querySelector("#input-name-x");
  const themeButtons = Array.from(
    document.querySelectorAll("[data-theme-choice]")
  );

  const soundCtrl = Sound.createSoundController();
  let state = Storage.loadState();

  let board = Engine.createEmptyBoard();
  let turnO = true;
  let gameOver = false;
  let aiThinking = false;
  let aiTimer = null;
  let activeWinPattern = null;
  let roundCompleted = false;
  let clearScoresTimer = null;
  let clearHistoryTimer = null;

  function getMarkName(mark) {
    if (state.settings.mode === "ai") {
      const aiMark = state.settings.humanMark === "O" ? "X" : "O";
      if (mark === aiMark) {
        const custom =
          mark === "O"
            ? state.settings.playerOName
            : state.settings.playerXName;
        const defaultName = mark === "O" ? "Player O" : "Player X";
        return custom !== defaultName ? custom : "Computer";
      }
    }
    return mark === "O"
      ? state.settings.playerOName
      : state.settings.playerXName;
  }

  function currentMark() {
    return turnO ? "O" : "X";
  }

  function isAITurn() {
    if (state.settings.mode !== "ai") return false;
    const aiMark = state.settings.humanMark === "O" ? "X" : "O";
    return currentMark() === aiMark;
  }

  function cancelAITimer() {
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    aiThinking = false;
  }

  function persist() {
    Storage.saveState(state);
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.settings.theme);
    themeButtons.forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-theme-choice") === state.settings.theme
      );
    });
  }

  function applySoundUI() {
    const muted = state.settings.muted;
    soundCtrl.setMuted(muted);
    soundToggle.setAttribute("aria-pressed", String(muted));
    soundToggle.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
    soundIconOn.classList.toggle("hide", muted);
    soundIconOff.classList.toggle("hide", !muted);

    settingsSoundToggle.setAttribute("aria-pressed", String(!muted));
    settingsSoundToggle.textContent = muted ? "Off" : "On";
  }

  function updateControlsUI() {
    const isAI = state.settings.mode === "ai";
    modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-mode") === state.settings.mode);
    });
    aiBar.classList.toggle("hide", !isAI);

    difficultyButtons.forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-difficulty") === state.settings.difficulty
      );
    });

    humanMarkButtons.forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-human-mark") === state.settings.humanMark
      );
    });

    seriesSelect.value = state.series.mode;

    const seriesInfo = Engine.getSeriesInfo(state.series.mode);
    const diffLabel =
      state.settings.difficulty.charAt(0).toUpperCase() +
      state.settings.difficulty.slice(1);
    modeSubtitle.textContent = isAI
      ? `vs Computer (${diffLabel}) · ${seriesInfo.label}`
      : `2 Players · ${seriesInfo.label}`;

    if (state.series.mode === "free") {
      seriesBadge.classList.add("hide");
    } else {
      seriesBadge.classList.remove("hide");
      seriesRoundEl.textContent = String(state.series.round);
      seriesScoreText.textContent = `${state.series.O}–${state.series.X}`;
    }

    labelO.textContent = getMarkName("O");
    labelX.textContent = getMarkName("X");
  }

  function updateScore() {
    if (scoreOElement) scoreOElement.innerText = String(state.scores.O);
    if (scoreXElement) scoreXElement.innerText = String(state.scores.X);
    if (scoreDrawElement) scoreDrawElement.innerText = String(state.scores.draw);
  }

  function updateTurn() {
    const mark = currentMark();
    const isO = mark === "O";

    if (turnText) {
      if (aiThinking && isAITurn()) {
        turnText.innerText = `${getMarkName(mark)} is thinking…`;
      } else {
        turnText.innerText = getMarkName(mark);
      }
      turnText.style.color = isO ? "var(--player-o)" : "var(--player-x)";
    }

    if (turnDot) {
      turnDot.classList.toggle("is-x", !isO);
    }

    if (scoreCardO && scoreCardX) {
      scoreCardO.classList.toggle("active-score", !gameOver && isO);
      scoreCardX.classList.toggle("active-score", !gameOver && !isO);
    }

    if (gameGrid) {
      gameGrid.setAttribute("data-turn", mark);
    }

    cells.forEach((cellEl, idx) => {
      if (board[idx] === "" && !gameOver) {
        cellEl.setAttribute("data-preview", mark);
      } else {
        cellEl.removeAttribute("data-preview");
      }
    });
  }

  function updateCellAria(cellEl, index, mark) {
    const row = Math.floor(index / 3) + 1;
    const col = (index % 3) + 1;
    const stateLabel = mark ? mark : "empty";
    cellEl.setAttribute("aria-label", `Row ${row}, Column ${col}, ${stateLabel}`);
  }

  function drawWinLine(pattern) {
    if (!winLineSvg || !winLine || !gameGrid || !pattern) return;
    const firstCell = cells[pattern[0]];
    const lastCell = cells[pattern[2]];
    if (!firstCell || !lastCell) return;

    const gridWidth = gameGrid.clientWidth;
    const gridHeight = gameGrid.clientHeight;
    if (!gridWidth || !gridHeight) return;

    const x1 = firstCell.offsetLeft + firstCell.offsetWidth / 2;
    const y1 = firstCell.offsetTop + firstCell.offsetHeight / 2;
    const x2 = lastCell.offsetLeft + lastCell.offsetWidth / 2;
    const y2 = lastCell.offsetTop + lastCell.offsetHeight / 2;

    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    winLineSvg.setAttribute("viewBox", `0 0 ${gridWidth} ${gridHeight}`);
    winLine.setAttribute("x1", String(x1));
    winLine.setAttribute("y1", String(y1));
    winLine.setAttribute("x2", String(x2));
    winLine.setAttribute("y2", String(y2));
    winLine.style.strokeDasharray = String(length);
    winLine.style.strokeDashoffset = String(length);

    winLineSvg.classList.remove("hide");
    // Force layout before animating strokeDashoffset to 0
    winLine.getBoundingClientRect();
    winLine.style.strokeDashoffset = "0";
  }

  function hideWinLine() {
    if (!winLineSvg || !winLine) return;
    winLineSvg.classList.add("hide");
    winLine.style.strokeDasharray = "";
    winLine.style.strokeDashoffset = "";
  }

  function enableCells() {
    cells.forEach((cellEl, idx) => {
      cellEl.disabled = false;
      cellEl.innerText = "";
      cellEl.classList.remove("o", "x", "winner");
      updateCellAria(cellEl, idx, "");
    });
  }

  function disableCells() {
    cells.forEach((cellEl) => {
      cellEl.disabled = true;
      cellEl.removeAttribute("data-preview");
    });
  }

  function recordMatch(winner, moveCount) {
    state.stats.totalGames += 1;
    if (winner === "O") {
      state.stats.oWins += 1;
      if (state.stats.currentStreakHolder === "O") {
        state.stats.currentStreak += 1;
      } else {
        state.stats.currentStreakHolder = "O";
        state.stats.currentStreak = 1;
      }
    } else if (winner === "X") {
      state.stats.xWins += 1;
      if (state.stats.currentStreakHolder === "X") {
        state.stats.currentStreak += 1;
      } else {
        state.stats.currentStreakHolder = "X";
        state.stats.currentStreak = 1;
      }
    } else {
      state.stats.draws += 1;
      state.stats.currentStreak = 0;
      state.stats.currentStreakHolder = null;
    }

    if (state.stats.currentStreak > state.stats.bestStreak) {
      state.stats.bestStreak = state.stats.currentStreak;
      state.stats.bestStreakHolder = state.stats.currentStreakHolder;
    }

    const winnerLabel =
      winner === "draw" ? "Draw" : `${getMarkName(winner)} (${winner})`;

    state.history.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      winner,
      winnerLabel,
      mode: state.settings.mode,
      difficulty:
        state.settings.mode === "ai" ? state.settings.difficulty : null,
      moves: moveCount,
      timestamp: Date.now(),
    });
    if (state.history.length > Storage.MAX_HISTORY) {
      state.history = state.history.slice(0, Storage.MAX_HISTORY);
    }
  }

  function showWinner(winner, winningPattern, moveCount) {
    gameOver = true;
    roundCompleted = true;
    activeWinPattern = winningPattern.slice();
    cancelAITimer();

    if (winner === "O") {
      state.scores.O += 1;
    } else {
      state.scores.X += 1;
    }

    let seriesWinner = null;
    if (state.series.mode !== "free") {
      state.series[winner] += 1;
      seriesWinner = Engine.checkSeriesWinner(state.series.mode, state.series);
    }

    recordMatch(winner, moveCount);
    persist();
    updateScore();
    updateControlsUI();

    winningPattern.forEach((index) => {
      cells[index].classList.add("winner");
    });
    disableCells();
    drawWinLine(winningPattern);
    updateTurn();

    soundCtrl.playWin();

    const winnerName = getMarkName(winner);
    const seriesInfo = Engine.getSeriesInfo(state.series.mode);

    if (seriesWinner) {
      resultIcon.textContent = "🏆";
      msg.innerText = `${winnerName} Wins the Series!`;
      resultSubmsg.textContent = `${seriesInfo.label} completed · Final series score ${state.series.O}–${state.series.X}`;
      newGameButton.textContent = "New Series";
    } else {
      resultIcon.textContent = "🏆";
      msg.innerText = `Congratulations! ${winnerName} Wins!`;
      resultSubmsg.textContent =
        state.series.mode === "free"
          ? `Won in ${moveCount} moves`
          : `Won in ${moveCount} moves · ${seriesInfo.label} (${state.series.O}–${state.series.X}, first to ${seriesInfo.targetWins})`;
      newGameButton.textContent = "New Game";
    }

    msgContainer.classList.remove("hide");
  }

  function showDraw(moveCount) {
    gameOver = true;
    roundCompleted = true;
    activeWinPattern = null;
    cancelAITimer();

    state.scores.draw += 1;
    if (state.series.mode !== "free") {
      state.series.draws += 1;
    }

    recordMatch("draw", moveCount);
    persist();
    updateScore();
    updateControlsUI();
    disableCells();
    updateTurn();

    soundCtrl.playDraw();

    resultIcon.textContent = "🤝";
    msg.innerText = "It's a Draw! 🤝";
    resultSubmsg.textContent =
      state.series.mode === "free"
        ? "Well played by both sides"
        : `Round ${state.series.round} tied · Series ${state.series.O}–${state.series.X}`;
    newGameButton.textContent = "New Game";
    msgContainer.classList.remove("hide");
  }

  function placeMark(index) {
    if (gameOver || !Engine.isValidMove(board, index)) return false;

    const mark = currentMark();
    board[index] = mark;
    const cellEl = cells[index];
    cellEl.innerText = mark;
    cellEl.classList.add(mark.toLowerCase());
    cellEl.disabled = true;
    cellEl.removeAttribute("data-preview");
    updateCellAria(cellEl, index, mark);
    soundCtrl.playMove(mark);

    turnO = !turnO;

    const evaluation = Engine.evaluateBoard(board);
    if (evaluation.status === "win") {
      showWinner(evaluation.winner, evaluation.pattern, evaluation.moveCount);
      return true;
    }
    if (evaluation.status === "draw") {
      showDraw(evaluation.moveCount);
      return true;
    }

    updateTurn();
    scheduleAIIfNeeded();
    return true;
  }

  function scheduleAIIfNeeded() {
    if (gameOver || !isAITurn()) return;
    aiThinking = true;
    updateTurn();

    const aiMark = currentMark();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (gameOver || !isAITurn()) {
        aiThinking = false;
        return;
      }
      aiThinking = false;
      const move = AI.chooseAIMove(board, state.settings.difficulty, aiMark);
      if (move !== -1) {
        placeMark(move);
      }
    }, 260);
  }

  function resetGame(playResetSound) {
    cancelAITimer();

    if (state.series.mode !== "free") {
      const seriesWinner = Engine.checkSeriesWinner(
        state.series.mode,
        state.series
      );
      if (seriesWinner) {
        state.series.O = 0;
        state.series.X = 0;
        state.series.draws = 0;
        state.series.round = 1;
      } else if (roundCompleted) {
        state.series.round += 1;
      }
      persist();
    }

    board = Engine.createEmptyBoard();
    turnO = true;
    gameOver = false;
    roundCompleted = false;
    activeWinPattern = null;

    hideWinLine();
    enableCells();
    msgContainer.classList.add("hide");
    updateControlsUI();
    updateTurn();

    if (playResetSound) {
      soundCtrl.playReset();
    }

    scheduleAIIfNeeded();
  }

  function renderStatsModal() {
    const s = state.stats;
    statTotal.textContent = String(s.totalGames);
    statORate.textContent = `${Engine.computeWinRate(s.oWins, s.totalGames)}%`;
    statXRate.textContent = `${Engine.computeWinRate(s.xWins, s.totalGames)}%`;
    statOLabel.textContent = `${getMarkName("O")} Win Rate`;
    statXLabel.textContent = `${getMarkName("X")} Win Rate`;
    statStreak.textContent =
      s.bestStreak > 0 && s.bestStreakHolder
        ? `${s.bestStreak} (${s.bestStreakHolder})`
        : "0";

    historyList.innerHTML = "";
    if (!state.history.length) {
      const empty = document.createElement("li");
      empty.className = "history-empty";
      empty.textContent = "No matches completed yet.";
      historyList.appendChild(empty);
      return;
    }

    state.history.forEach((entry) => {
      const li = document.createElement("li");
      li.className = "history-item";

      const left = document.createElement("span");
      left.className = "history-winner";
      left.textContent =
        entry.winner === "draw" ? "Draw" : `${entry.winnerLabel} won`;

      const right = document.createElement("span");
      right.className = "history-meta";
      const modeTag =
        entry.mode === "ai" && entry.difficulty
          ? `vs AI (${entry.difficulty})`
          : "2P";
      right.textContent = `${modeTag} · ${entry.moves} moves`;

      li.appendChild(left);
      li.appendChild(right);
      historyList.appendChild(li);
    });
  }

  let lastFocusedElement = null;

  function openModal(modalEl, focusTarget) {
    lastFocusedElement = document.activeElement;
    modalEl.classList.remove("hide");
    if (focusTarget && typeof focusTarget.focus === "function") {
      focusTarget.focus();
    }
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hide");
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
      lastFocusedElement = null;
    }
  }

  // Cell clicks
  cells.forEach((cellEl, index) => {
    cellEl.addEventListener("click", () => {
      if (gameOver || aiThinking || isAITurn()) return;
      placeMark(index);
    });
  });

  // Reset & New Game buttons
  newGameButton.addEventListener("click", () => resetGame(false));
  resetButton.addEventListener("click", () => resetGame(true));

  viewBoardButton.addEventListener("click", () => {
    msgContainer.classList.add("hide");
  });

  // Two-step Clear Scores to prevent accidental score loss
  resetScoresButton.addEventListener("click", () => {
    if (!resetScoresButton.classList.contains("confirming")) {
      resetScoresButton.classList.add("confirming");
      resetScoresButton.textContent = "Confirm Clear?";
      clearScoresTimer = setTimeout(() => {
        resetScoresButton.classList.remove("confirming");
        resetScoresButton.textContent = "Clear Scores";
      }, 3000);
      return;
    }

    clearTimeout(clearScoresTimer);
    resetScoresButton.classList.remove("confirming");
    resetScoresButton.textContent = "Clear Scores";

    state.scores = { O: 0, X: 0, draw: 0 };
    state.series.O = 0;
    state.series.X = 0;
    state.series.draws = 0;
    state.series.round = 1;
    persist();
    updateScore();
    updateControlsUI();
    soundCtrl.playReset();
  });

  // Mode, Series, Difficulty, Side controls
  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextMode = btn.getAttribute("data-mode");
      if (nextMode === state.settings.mode) return;
      state.settings.mode = nextMode;
      persist();
      roundCompleted = false;
      resetGame(false);
    });
  });

  seriesSelect.addEventListener("change", () => {
    state.series.mode = seriesSelect.value;
    state.series.O = 0;
    state.series.X = 0;
    state.series.draws = 0;
    state.series.round = 1;
    roundCompleted = false;
    persist();
    resetGame(false);
  });

  difficultyButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const diff = btn.getAttribute("data-difficulty");
      if (diff === state.settings.difficulty) return;
      state.settings.difficulty = diff;
      persist();
      roundCompleted = false;
      resetGame(false);
    });
  });

  humanMarkButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mark = btn.getAttribute("data-human-mark");
      if (mark === state.settings.humanMark) return;
      state.settings.humanMark = mark;
      persist();
      roundCompleted = false;
      resetGame(false);
    });
  });

  // Sound toggle
  function toggleMute() {
    state.settings.muted = !state.settings.muted;
    persist();
    applySoundUI();
  }
  soundToggle.addEventListener("click", toggleMute);
  settingsSoundToggle.addEventListener("click", toggleMute);

  // Stats modal
  statsButton.addEventListener("click", () => {
    renderStatsModal();
    openModal(statsModal, closeStatsModal);
  });
  closeStatsModal.addEventListener("click", () => closeModal(statsModal));
  statsModal.addEventListener("click", (ev) => {
    if (ev.target === statsModal) closeModal(statsModal);
  });

  clearHistoryButton.addEventListener("click", () => {
    if (clearHistoryButton.dataset.confirming !== "true") {
      clearHistoryButton.dataset.confirming = "true";
      clearHistoryButton.textContent = "Confirm Clear?";
      clearHistoryTimer = setTimeout(() => {
        clearHistoryButton.dataset.confirming = "false";
        clearHistoryButton.textContent = "Clear History";
      }, 3000);
      return;
    }

    clearTimeout(clearHistoryTimer);
    clearHistoryButton.dataset.confirming = "false";
    clearHistoryButton.textContent = "Clear History";

    state.history = [];
    state.stats = Storage.createDefaultState().stats;
    persist();
    renderStatsModal();
  });

  // Settings modal
  settingsButton.addEventListener("click", () => {
    inputNameO.value = state.settings.playerOName;
    inputNameX.value = state.settings.playerXName;
    openModal(settingsModal, inputNameO);
  });
  closeSettingsModal.addEventListener("click", () => closeModal(settingsModal));
  settingsModal.addEventListener("click", (ev) => {
    if (ev.target === settingsModal) closeModal(settingsModal);
  });

  inputNameO.addEventListener("input", () => {
    state.settings.playerOName = Engine.formatPlayerName(
      inputNameO.value,
      "Player O"
    );
    persist();
    updateControlsUI();
    updateTurn();
  });

  inputNameX.addEventListener("input", () => {
    state.settings.playerXName = Engine.formatPlayerName(
      inputNameX.value,
      "Player X"
    );
    persist();
    updateControlsUI();
    updateTurn();
  });

  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = btn.getAttribute("data-theme-choice");
      state.settings.theme = theme;
      persist();
      applyTheme();
    });
  });

  // Keyboard navigation & shortcuts
  document.addEventListener("keydown", (ev) => {
    const activeTag = document.activeElement
      ? document.activeElement.tagName
      : "";
    const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";

    if (ev.key === "Escape") {
      if (!statsModal.classList.contains("hide")) closeModal(statsModal);
      else if (!settingsModal.classList.contains("hide"))
        closeModal(settingsModal);
      else if (!msgContainer.classList.contains("hide"))
        msgContainer.classList.add("hide");
      return;
    }

    if (isTyping || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (
      !statsModal.classList.contains("hide") ||
      !settingsModal.classList.contains("hide")
    ) {
      return;
    }

    if (ev.key >= "1" && ev.key <= "9") {
      if (gameOver || aiThinking || isAITurn()) return;
      const idx = Number(ev.key) - 1;
      if (Engine.isValidMove(board, idx)) {
        cells[idx].focus();
        placeMark(idx);
      }
      return;
    }

    if (ev.key === "r" || ev.key === "R") {
      resetGame(true);
      return;
    }

    if (ev.key === "m" || ev.key === "M") {
      toggleMute();
      return;
    }

    const focusedIndex = cells.indexOf(document.activeElement);
    if (focusedIndex !== -1) {
      let nextIdx = -1;
      if (ev.key === "ArrowRight") nextIdx = (focusedIndex + 1) % 9;
      else if (ev.key === "ArrowLeft") nextIdx = (focusedIndex + 8) % 9;
      else if (ev.key === "ArrowDown") nextIdx = (focusedIndex + 3) % 9;
      else if (ev.key === "ArrowUp") nextIdx = (focusedIndex + 6) % 9;

      if (nextIdx !== -1) {
        ev.preventDefault();
        cells[nextIdx].focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (activeWinPattern) {
      drawWinLine(activeWinPattern);
    }
  });

  // Initial render
  applyTheme();
  applySoundUI();
  updateScore();
  updateControlsUI();
  enableCells();
  updateTurn();
  scheduleAIIfNeeded();
})();
