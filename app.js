let cell = document.querySelectorAll(".cell");

let resetButton = document.querySelector(".reset-button");

let newGameButton = document.querySelector(".new-button");

let msgContainer = document.querySelector(".msg-container");

let msg = document.querySelector("#msg");

let turnO = true;

let gameOver = false;

let moveCount = 0;

let scoreO = 0;

let scoreX = 0;

let scoreDraw = 0;

let scoreOElement = document.querySelector("#score-o");

let scoreXElement = document.querySelector("#score-x");

let scoreDrawElement = document.querySelector("#score-draw");

let turnText = document.querySelector("#turn-text");

const winPatterns = [
  [0, 1, 2],

  [0, 3, 6],

  [0, 4, 8],

  [1, 4, 7],

  [2, 5, 8],

  [2, 4, 6],

  [3, 4, 5],

  [6, 7, 8],
];

const resetGame = () => {
  turnO = true;

  gameOver = false;

  moveCount = 0;

  enableCelles();

  msgContainer.classList.add("hide");

  updateTurn();
};

const enableCelles = () => {
  for (let cells of cell) {
    cells.disabled = false;

    cells.innerText = "";

    cells.classList.remove("o", "x", "winner");
  }
};

const disableCelles = () => {
  for (let cells of cell) {
    cells.disabled = true;
  }
};

const updateTurn = () => {
  if (!turnText) return;

  if (turnO) {
    turnText.innerText = "Player O";

    turnText.style.color = "#60a5fa";
  } else {
    turnText.innerText = "Player X";

    turnText.style.color = "#c084fc";
  }
};

const updateScore = () => {
  if (scoreOElement) {
    scoreOElement.innerText = scoreO;
  }

  if (scoreXElement) {
    scoreXElement.innerText = scoreX;
  }

  if (scoreDrawElement) {
    scoreDrawElement.innerText = scoreDraw;
  }
};

const showWinner = (winner, winningPattern) => {
  gameOver = true;

  if (winner === "O") {
    scoreO++;
  } else {
    scoreX++;
  }

  updateScore();

  msg.innerText = `Congratulations! Player ${winner} Wins!`;

  msgContainer.classList.remove("hide");

  disableCelles();

  winningPattern.forEach((index) => {
    cell[index].classList.add("winner");
  });
};

const showDraw = () => {
  gameOver = true;

  scoreDraw++;

  updateScore();

  msg.innerText = "It's a Draw! 🤝";

  msgContainer.classList.remove("hide");

  disableCelles();
};

const checkwinner = () => {
  for (let pattern of winPatterns) {
    let pos1Val = cell[pattern[0]].innerText;

    let pos2Val = cell[pattern[1]].innerText;

    let pos3Val = cell[pattern[2]].innerText;

    if (pos1Val !== "" && pos2Val !== "" && pos3Val !== "") {
      if (pos1Val === pos2Val && pos2Val === pos3Val) {
        showWinner(pos1Val, pattern);

        return true;
      }
    }
  }

  if (moveCount === 9) {
    showDraw();

    return true;
  }

  return false;
};

cell.forEach((cells) => {
  cells.addEventListener("click", () => {
    if (gameOver) return;

    if (turnO === true) {
      cells.innerText = "O";

      cells.classList.add("o");

      turnO = false;
    } else {
      cells.innerText = "X";

      cells.classList.add("x");

      turnO = true;
    }

    cells.disabled = true;

    moveCount++;

    const finished = checkwinner();

    if (!finished) {
      updateTurn();
    }
  });
});

newGameButton.addEventListener("click", resetGame);

resetButton.addEventListener("click", resetGame);

updateScore();

updateTurn();

enableCelles();
