import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const TMP_PROFILE = path.join(
  os.tmpdir(),
  `ttt-chrome-e2e-${Date.now()}`
);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

const VIEWPORTS = [
  { name: "Desktop 1920x1080", width: 1920, height: 1080 },
  { name: "Desktop 1366x768", width: 1366, height: 768 },
  { name: "Tablet 1024x768", width: 1024, height: 768 },
  { name: "Tablet 768x1024", width: 768, height: 1024 },
  { name: "Mobile 430x932", width: 430, height: 932 },
  { name: "Mobile 390x844", width: 390, height: 844 },
  { name: "Mobile 375x812", width: 375, height: 812 },
  { name: "Mobile 320x568", width: 320, height: 568 },
];

const server = http.createServer((req, res) => {
  const urlPath = req.url === "/" ? "/index.html" : req.url.split("?")[0];
  const filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;

const debugPort = 9222 + Math.floor(Math.random() * 500);
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${TMP_PROFILE}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);

async function waitForCDP() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === "page");
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("CDP timeout");
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = rej;
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    };
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          "Eval error"
      );
    }
    return res.result.value;
  }
  close() {
    this.ws.close();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const wsUrl = await waitForCDP();
  const cdp = new CDP(wsUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Log.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1366,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await cdp.send("Page.navigate", { url: baseUrl });
  await sleep(500);

  // 1. Core 2-Player Gameplay & Zero Regression E2E
  const core = await cdp.eval(`(() => {
    const cells = () => Array.from(document.querySelectorAll('.cell'));
    const click = (i) => cells()[i].click();
    const out = {};

    out.initialTurn = document.querySelector('#turn-text').innerText.trim();
    out.initialActiveO = document.querySelector('#score-card-o').classList.contains('active-score');
    out.initialScores = [
      document.querySelector('#score-o').innerText,
      document.querySelector('#score-x').innerText,
      document.querySelector('#score-draw').innerText,
    ];

    // O moves cell 0 -> turn becomes X
    click(0);
    out.afterMove0Text = cells()[0].innerText;
    out.turnAfterMove0 = document.querySelector('#turn-text').innerText.trim();
    out.activeXAfterMove0 = document.querySelector('#score-card-x').classList.contains('active-score');

    // Occupied cell click ignored
    click(0);
    out.afterDuplicateClick0 = cells()[0].innerText;
    out.turnAfterDup = document.querySelector('#turn-text').innerText.trim();

    // O wins horizontally: X=3, O=1, X=4, O=2
    click(3); click(1); click(4); click(2);
    out.oHorizMsg = document.querySelector('#msg').innerText;
    out.oHorizPopupVisible = !document.querySelector('.msg-container').classList.contains('hide');
    out.oWinLineVisible = !document.querySelector('#win-line-svg').classList.contains('hide');
    out.oWinCellsHaveClass = [0,1,2].every(i => cells()[i].classList.contains('winner'));

    // Click after game over ignored
    click(5);
    out.cell5AfterGameOver = cells()[5].innerText;

    // New Game preserves scores
    document.querySelector('.new-button').click();
    out.scoresAfterNewGame = [
      document.querySelector('#score-o').innerText,
      document.querySelector('#score-x').innerText,
      document.querySelector('#score-draw').innerText,
    ];
    out.popupHiddenAfterNewGame = document.querySelector('.msg-container').classList.contains('hide');

    // X wins vertically (1, 4, 7): O=0, X=1, O=2, X=4, O=3, X=7
    [0,1,2,4,3,7].forEach(click);
    out.xVertMsg = document.querySelector('#msg').innerText;
    document.querySelector('.new-button').click();

    // O wins diagonally (0, 4, 8): O=0, X=1, O=4, X=2, O=8
    [0,1,4,2,8].forEach(click);
    out.oDiagMsg = document.querySelector('#msg').innerText;
    document.querySelector('.new-button').click();

    // Draw: 0,1,2,4,3,5,7,6,8
    [0,1,2,4,3,5,7,6,8].forEach(click);
    out.drawMsg = document.querySelector('#msg').innerText;
    out.scoresAfterAll = [
      document.querySelector('#score-o').innerText,
      document.querySelector('#score-x').innerText,
      document.querySelector('#score-draw').innerText,
    ];

    // Reset button preserves scores
    document.querySelector('.reset-button').click();
    out.scoresAfterReset = [
      document.querySelector('#score-o').innerText,
      document.querySelector('#score-x').innerText,
      document.querySelector('#score-draw').innerText,
    ];
    return out;
  })()`);

  assert.equal(core.initialTurn, "Player O");
  assert.equal(core.initialActiveO, true);
  assert.deepEqual(core.initialScores, ["0", "0", "0"]);
  assert.equal(core.afterMove0Text, "O");
  assert.equal(core.turnAfterMove0, "Player X");
  assert.equal(core.activeXAfterMove0, true);
  assert.equal(core.afterDuplicateClick0, "O");
  assert.equal(core.turnAfterDup, "Player X");
  assert.equal(core.oHorizMsg, "Congratulations! Player O Wins!");
  assert.equal(core.oHorizPopupVisible, true);
  assert.equal(core.oWinLineVisible, true);
  assert.equal(core.oWinCellsHaveClass, true);
  assert.equal(core.cell5AfterGameOver, "");
  assert.deepEqual(core.scoresAfterNewGame, ["1", "0", "0"]);
  assert.equal(core.popupHiddenAfterNewGame, true);
  assert.equal(core.xVertMsg, "Congratulations! Player X Wins!");
  assert.equal(core.oDiagMsg, "Congratulations! Player O Wins!");
  assert.equal(core.drawMsg, "It's a Draw! 🤝");
  assert.deepEqual(core.scoresAfterAll, ["2", "1", "1"]);
  assert.deepEqual(core.scoresAfterReset, ["2", "1", "1"]);
  console.log("E2E_CORE_PASS");

  // 2. Page reload persistence check
  await cdp.send("Page.reload", {});
  await sleep(500);
  const reloadedScores = await cdp.eval(`[
    document.querySelector('#score-o').innerText,
    document.querySelector('#score-x').innerText,
    document.querySelector('#score-draw').innerText,
  ]`);
  assert.deepEqual(reloadedScores, ["2", "1", "1"]);

  // Two-step Clear Scores confirmation check
  const clearCheck = await cdp.eval(`(() => {
    const btn = document.querySelector('#reset-scores-button');
    btn.click();
    const midLabel = btn.textContent.trim();
    const midScores = [
      document.querySelector('#score-o').innerText,
      document.querySelector('#score-x').innerText,
      document.querySelector('#score-draw').innerText,
    ];
    btn.click();
    const afterScores = [
      document.querySelector('#score-o').innerText,
      document.querySelector('#score-x').innerText,
      document.querySelector('#score-draw').innerText,
    ];
    return { midLabel, midScores, afterScores };
  })()`);
  assert.equal(clearCheck.midLabel, "Confirm Clear?");
  assert.deepEqual(clearCheck.midScores, ["2", "1", "1"]);
  assert.deepEqual(clearCheck.afterScores, ["0", "0", "0"]);
  console.log("E2E_PERSISTENCE_AND_CLEAR_PASS");

  // 3. Single Player vs Computer AI E2E
  await cdp.eval(`(() => {
    document.querySelector('#mode-ai-btn').click();
    document.querySelector('[data-difficulty="unbeatable"]').click();
    document.querySelectorAll('.cell')[4].click();
  })()`);
  await sleep(450);
  const aiResp = await cdp.eval(`(() => {
    const cells = Array.from(document.querySelectorAll('.cell')).map(c => c.innerText);
    return {
      center: cells[4],
      xCount: cells.filter(c => c === 'X').length,
      oCount: cells.filter(c => c === 'O').length,
      labelX: document.querySelector('#label-x').innerText.trim(),
    };
  })()`);
  assert.equal(aiResp.center, "O");
  assert.equal(aiResp.oCount, 1);
  assert.equal(aiResp.xCount, 1);
  assert.equal(aiResp.labelX, "Computer");

  // AI plays first when human chooses X
  await cdp.eval(`document.querySelector('[data-human-mark="X"]').click()`);
  await sleep(450);
  const aiFirstCount = await cdp.eval(
    `Array.from(document.querySelectorAll('.cell')).filter(c => c.innerText === 'O').length`
  );
  assert.equal(aiFirstCount, 1);
  console.log("E2E_AI_MODE_PASS");

  // 4. Best of 3 Series, Settings, Stats, Sound, Keyboard E2E
  await cdp.eval(`(() => {
    document.querySelector('#mode-pvp-btn').click();
    const sel = document.querySelector('#series-select');
    sel.value = 'bo3';
    sel.dispatchEvent(new Event('change'));
    const click = (i) => document.querySelectorAll('.cell')[i].click();
    // Round 1 O wins
    click(0); click(3); click(1); click(4); click(2);
    document.querySelector('.new-button').click();
    // Round 2 O wins -> wins Best of 3 series
    click(0); click(3); click(1); click(4); click(2);
  })()`);
  const seriesMsg = await cdp.eval(`({
    msg: document.querySelector('#msg').innerText,
    btn: document.querySelector('.new-button').innerText,
  })`);
  assert.equal(seriesMsg.msg, "Player O Wins the Series!");
  assert.equal(seriesMsg.btn, "New Series");

  const extras = await cdp.eval(`(() => {
    document.querySelector('.new-button').click();
    const sel = document.querySelector('#series-select');
    sel.value = 'free';
    sel.dispatchEvent(new Event('change'));

    // Sound toggle
    const snd = document.querySelector('#sound-toggle');
    snd.click();
    const mutedAfterClick = snd.getAttribute('aria-pressed');
    snd.click();

    // Verify all newly created modules loaded on window
    const loadedModules = {
      engine: typeof window.TicTacToeEngine === 'object',
      ai: typeof window.TicTacToeAI === 'object',
      sound: typeof window.TicTacToeSound === 'object',
      storage: typeof window.TicTacToeStorage === 'object',
    };

    // Stats modal & focus management
    const statsBtn = document.querySelector('#stats-button');
    statsBtn.focus();
    statsBtn.click();
    const statsModalFocusedId = document.activeElement.id;
    const statTotal = document.querySelector('#stat-total').innerText;
    const historyCount = document.querySelectorAll('#history-list .history-item').length;
    document.querySelector('#close-stats-modal').click();
    const focusRestoredToStats = document.activeElement === statsBtn;

    // Settings modal (custom name + dark theme + back to light)
    const settingsBtn = document.querySelector('#settings-button');
    settingsBtn.focus();
    settingsBtn.click();
    const settingsModalFocusedId = document.activeElement.id;
    const nameInput = document.querySelector('#input-name-o');
    nameInput.value = 'Alice';
    nameInput.dispatchEvent(new Event('input'));
    const labelAfterRename = document.querySelector('#label-o').innerText;
    document.querySelector('[data-theme-choice="dark"]').click();
    const themeDark = document.documentElement.getAttribute('data-theme');
    document.querySelector('[data-theme-choice="light"]').click();
    nameInput.value = 'Player O';
    nameInput.dispatchEvent(new Event('input'));
    document.querySelector('#close-settings-modal').click();
    const focusRestoredToSettings = document.activeElement === settingsBtn;

    // Keyboard navigation & number key move
    const cells = Array.from(document.querySelectorAll('.cell'));
    cells[0].focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const focusedAfterArrow = document.activeElement.getAttribute('data-index');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true }));
    const centerTextAfterKey5 = cells[4].innerText;

    // Modifier-key shortcuts (Ctrl+1, Ctrl+R, Ctrl+M) must be ignored
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', ctrlKey: true, bubbles: true }));
    const cell0AfterCtrl1 = cells[0].innerText;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true }));
    const centerAfterCtrlR = cells[4].innerText;
    const muteBeforeCtrlM = snd.getAttribute('aria-pressed');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', ctrlKey: true, bubbles: true }));
    const muteAfterCtrlM = snd.getAttribute('aria-pressed');

    document.querySelector('.reset-button').click();

    return {
      loadedModules,
      mutedAfterClick,
      statsModalFocusedId,
      focusRestoredToStats,
      settingsModalFocusedId,
      focusRestoredToSettings,
      statTotal,
      historyCount,
      labelAfterRename,
      themeDark,
      focusedAfterArrow,
      centerTextAfterKey5,
      cell0AfterCtrl1,
      centerAfterCtrlR,
      muteUnchangedOnCtrlM: muteBeforeCtrlM === muteAfterCtrlM,
    };
  })()`);

    assert.equal(extras.loadedModules.engine, true);
  assert.equal(extras.loadedModules.ai, true);
  assert.equal(extras.loadedModules.sound, true);
  assert.equal(extras.loadedModules.storage, true);
  assert.equal(extras.mutedAfterClick, "true");
  assert.equal(extras.statsModalFocusedId, "close-stats-modal");
  assert.equal(extras.focusRestoredToStats, true);
  assert.equal(extras.settingsModalFocusedId, "input-name-o");
  assert.equal(extras.focusRestoredToSettings, true);
  assert.ok(Number(extras.statTotal) >= 2);
  assert.ok(extras.historyCount >= 2);
  assert.equal(extras.labelAfterRename, "Alice");
  assert.equal(extras.themeDark, "dark");
  assert.equal(extras.focusedAfterArrow, "1");
  assert.equal(extras.centerTextAfterKey5, "O");
  assert.equal(extras.cell0AfterCtrl1, "");
  assert.equal(extras.centerAfterCtrlR, "O");
  assert.equal(extras.muteUnchangedOnCtrlM, true);

  // 4b. Control styling, 44px touch targets, theme persistence, and 1366x768 AI vertical fit
  const styleAudit = await cdp.eval(`(() => {
    const bodyFont = getComputedStyle(document.body).fontFamily;
    document.querySelector('#mode-ai-btn').click();
    const selectors = [
      '#mode-pvp-btn', '#mode-ai-btn', '#sound-toggle', '#stats-button',
      '#settings-button', '#series-select', '.pill-btn', '.side-btn',
      '.reset-button', '#reset-scores-button'
    ];
    const controls = selectors.map(sel => {
      const el = document.querySelector(sel);
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        sel,
        h: Math.round(rect.height),
        w: Math.round(rect.width),
        appearance: cs.appearance,
        sameFont: cs.fontFamily === bodyFont,
      };
    });
    const aiVerticalOverflow1366 = document.documentElement.scrollHeight > window.innerHeight;
    document.querySelector('#mode-pvp-btn').click();

    // First-time default theme check + switch to dark for reload persistence test
    const lightBg = getComputedStyle(document.body).backgroundColor;
    document.querySelector('#settings-button').click();
    document.querySelector('[data-theme-choice="dark"]').click();
    document.querySelector('#close-settings-modal').click();
    const darkColorScheme = getComputedStyle(document.documentElement).colorScheme;
    return { controls, aiVerticalOverflow1366, lightBg, darkColorScheme };
  })()`);

  await sleep(250);
  const darkBg = await cdp.eval(`getComputedStyle(document.body).backgroundColor`);

  for (const c of styleAudit.controls) {
    assert.ok(c.h >= 44, `${c.sel} height ${c.h} < 44`);
    assert.equal(c.appearance, "none", `${c.sel} appearance=${c.appearance}`);
    assert.equal(c.sameFont, true, `${c.sel} font mismatch`);
  }
  assert.equal(styleAudit.aiVerticalOverflow1366, false, "1366x768 AI mode vertical overflow");
  assert.equal(styleAudit.lightBg, "rgb(248, 250, 252)");
  assert.equal(darkBg, "rgb(15, 23, 42)");
  assert.equal(styleAudit.darkColorScheme, "dark");

  await cdp.send("Page.reload", {});
  await sleep(400);
  const persistedThemeAfterReload = await cdp.eval(`(() => {
    const theme = document.documentElement.getAttribute('data-theme');
    const bg = getComputedStyle(document.body).backgroundColor;
    document.querySelector('#settings-button').click();
    document.querySelector('[data-theme-choice="light"]').click();
    document.querySelector('#close-settings-modal').click();
    return { theme, bg };
  })()`);
  assert.equal(persistedThemeAfterReload.theme, "dark");
  assert.equal(persistedThemeAfterReload.bg, "rgb(15, 23, 42)");
  console.log("E2E_FEATURES_PASS");

  // 5. All 8 Responsive Viewport Tests
  const responsiveReport = [];
  for (const vp of VIEWPORTS) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      mobile: vp.width <= 430,
    });
    await sleep(100);

    // Play quick win to also verify popup fits viewport
    const metrics = await cdp.eval(`(() => {
      document.querySelector('.reset-button').click();
      const cells = Array.from(document.querySelectorAll('.cell'));
      cells[0].click(); cells[3].click(); cells[1].click(); cells[4].click(); cells[2].click();

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scrollW = document.documentElement.scrollWidth;
      const gameRect = document.querySelector('.game').getBoundingClientRect();
      const scoreRect = document.querySelector('.score-board').getBoundingClientRect();
      const resetRect = document.querySelector('.reset-button').getBoundingClientRect();
      const popupRect = document.querySelector('.result-card').getBoundingClientRect();
      const cellRects = cells.map(c => c.getBoundingClientRect());

      const cellsValid = cellRects.every(r =>
        Math.abs(r.width - r.height) <= 2 &&
        r.width >= 44 && r.height >= 44 &&
        r.left >= gameRect.left && r.right <= gameRect.right
      );

      // Check no overlapping cells
      let overlap = false;
      for (let i = 0; i < cellRects.length; i++) {
        for (let j = i + 1; j < cellRects.length; j++) {
          const a = cellRects[i], b = cellRects[j];
          if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
            overlap = true;
          }
        }
      }

      const leftGap = gameRect.left;
      const rightGap = vw - gameRect.right;

      document.querySelector('.new-button').click();

      return {
        vw,
        vh,
        scrollW,
        horizontalOverflow: scrollW > vw,
        boardCenteredDiff: Math.round(Math.abs(leftGap - rightGap)),
        boardSquareDiff: Math.round(Math.abs(gameRect.width - gameRect.height)),
        boardFits: gameRect.left >= 0 && gameRect.right <= vw,
        scoreFits: scoreRect.left >= 0 && scoreRect.right <= vw,
        resetFits: resetRect.left >= 0 && resetRect.right <= vw,
        popupFits: popupRect.left >= 0 && popupRect.right <= vw && popupRect.top >= 0 && popupRect.bottom <= vh,
        cellsValid,
        overlap,
      };
    })()`);

    assert.equal(metrics.horizontalOverflow, false, `${vp.name} horizontal overflow`);
    assert.ok(metrics.boardCenteredDiff <= 3, `${vp.name} board not centered: diff=${metrics.boardCenteredDiff}`);
    assert.ok(metrics.boardSquareDiff <= 2, `${vp.name} board not square: diff=${metrics.boardSquareDiff}`);
    assert.equal(metrics.boardFits, true, `${vp.name} board clipped`);
    assert.equal(metrics.scoreFits, true, `${vp.name} scoreboard clipped`);
    assert.equal(metrics.resetFits, true, `${vp.name} reset button clipped`);
    assert.equal(metrics.popupFits, true, `${vp.name} popup clipped`);
    assert.equal(metrics.cellsValid, true, `${vp.name} cells invalid`);
    assert.equal(metrics.overlap, false, `${vp.name} cells overlap`);

    responsiveReport.push({ viewport: vp.name, ...metrics });
  }
  console.log("RESPONSIVE_REPORT:", JSON.stringify(responsiveReport, null, 2));

  // 6. Console / Runtime / Network Error Check
  const runtimeErrors = cdp.events.filter(
    (e) =>
      e.method === "Runtime.exceptionThrown" ||
      (e.method === "Log.entryAdded" && e.params.entry.level === "error") ||
      (e.method === "Network.responseReceived" && e.params.response.status >= 400)
  );
  console.log("CONSOLE_AND_NETWORK_ERRORS:", runtimeErrors.length);
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors));

  cdp.close();
} finally {
  const closed = new Promise((res) => chrome.once("exit", res));
  chrome.kill();
  server.close();
  await Promise.race([closed, sleep(1000)]);
  try {
    fs.rmSync(TMP_PROFILE, { recursive: true, force: true });
  } catch {}
}
