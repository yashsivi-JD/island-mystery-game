"use strict";

(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const modalLayer = document.getElementById("modal-layer");
  const modalTitle = document.getElementById("modal-title");
  const modalKicker = document.getElementById("modal-kicker");
  const modalCopy = document.getElementById("modal-copy");
  const modalButtons = document.getElementById("modal-buttons");
  const modalFootnote = document.getElementById("modal-footnote");
  const toast = document.getElementById("toast");
  const prompt = document.getElementById("interaction-prompt");
  const hud = {
    level: document.getElementById("level-value"),
    score: document.getElementById("score-value"),
    clues: document.getElementById("clue-value"),
    total: document.getElementById("clue-total"),
    objective: document.getElementById("objective-value"),
    progress: document.getElementById("progress-value"),
    campaignProgress: document.getElementById("campaign-progress"),
    timer: document.getElementById("timer-value"),
    timerCard: document.getElementById("timer-card")
  };

  const WORLD = { width: 960, height: 600 };
  const keys = new Set();
  const PROGRESS_KEY = "islandMysteryProgress";
  const SOUND_KEY = "islandMysterySound";
  const defaultProgress = () => ({ score: 0, highestScore: 0, levelScores: {}, cluesCollected: 0, completed: [], unlocked: 1 });
  const nonNegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  function readSoundPreference() {
    try {
      const saved = localStorage.getItem(SOUND_KEY);
      return saved === "true" ? true : saved === "false" ? false : null;
    } catch (error) {
      console.warn("Could not read the Island Mystery sound preference.", error);
      return null;
    }
  }

  function readProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
      if (!saved || typeof saved !== "object") return defaultProgress();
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
    } catch (error) {
      console.warn("Could not read saved Island Mystery progress.", error);
      return defaultProgress();
    }
  }
  const progress = readProgress();
  const soundPreference = readSoundPreference();
  const state = {
    screen: "start",
    level: 1,
    score: progress.score,
    clues: [],
    player: { x: 118, y: 306, radius: 13, speed: 205, facing: "down", walk: 0 },
    elapsed: 0,
    remaining: 0,
    time: 0,
    notificationUntil: 0,
    soundOn: soundPreference === true,
    soundPreference,
    audio: null,
    lastFrame: 0,
    effects: [],
    particles: [],
    platforms: [],
    puzzleSolved: false,
    puzzleInput: [],
    doorStage: 0,
    levelScore: 0,
    trapCooldown: 0,
    storageWarningShown: false,
    soundStorageWarningShown: false
  };

  const levels = {
    1: {
      name: "THE MYSTERIOUS ISLAND",
      shortName: "Mysterious Island",
      difficulty: "Easy",
      description: "Explore a tropical shore, find three clues, and reveal the cave.",
      environment: "island",
      objective: "Find 3 clues to reveal the cave",
      total: 3,
      timer: 0,
      music: [110, 164.81],
      start: { x: 118, y: 306 },
      clues: [
        { x: 287, y: 169, name: "Torn map fragment", detail: "A hand-drawn mark points inland." },
        { x: 548, y: 411, name: "Carved shell", detail: "A spiral symbol is etched into its side." },
        { x: 713, y: 202, name: "Old compass", detail: "Its needle points toward the dark cave." }
      ],
      exit: { x: 827, y: 306, radius: 48, name: "Mysterious cave" },
      obstacles: [
        { x: 213, y: 228, r: 28, type: "tree" }, { x: 365, y: 379, r: 21, type: "rock" },
        { x: 433, y: 179, r: 24, type: "tree" }, { x: 636, y: 330, r: 28, type: "tree" },
        { x: 752, y: 421, r: 20, type: "rock" }, { x: 337, y: 287, r: 15, type: "rock" }
      ],
      palette: ["#177f87", "#d4bd7d", "#63965a", "#345d49"]
    },
    2: {
      name: "THE HIDDEN TREASURE",
      shortName: "Hidden Treasure",
      difficulty: "Easy",
      description: "Navigate the Lost Cove, dodge moving obstacles, and claim the treasure.",
      environment: "cove",
      objective: "Find 5 clues and unlock the treasure",
      total: 5,
      timer: 90,
      music: [98, 146.83],
      start: { x: 117, y: 303 },
      clues: [
        { x: 273, y: 166, name: "Salt-stained journal", detail: "The last page mentions a crescent moon." },
        { x: 433, y: 420, name: "Brass token", detail: "A tiny palm is stamped on the token." },
        { x: 583, y: 172, name: "Glass bottle note", detail: "The message reads: east of the old bridge." },
        { x: 705, y: 385, name: "Pearl pendant", detail: "It glows faintly in the shade." },
        { x: 762, y: 264, name: "Golden compass", detail: "The compass points straight to the chest." }
      ],
      exit: { x: 840, y: 306, radius: 52, name: "Sealed treasure chest" },
      obstacles: [
        { x: 206, y: 211, r: 27, type: "tree" }, { x: 355, y: 328, r: 19, type: "rock" },
        { x: 480, y: 183, r: 25, type: "tree" }, { x: 546, y: 370, r: 18, type: "rock" },
        { x: 662, y: 244, r: 23, type: "tree" }, { x: 728, y: 442, r: 20, type: "rock" },
        { x: 299, y: 439, r: 19, type: "rock" }
      ],
      palette: ["#176f7a", "#d2b778", "#558653", "#284d48"]
    },
    3: {
      name: "THE ANCIENT TEMPLE",
      shortName: "Ancient Temple",
      difficulty: "Moderate",
      description: "Find six ancient symbols, match the temple sequence, and open two sealed doors.",
      environment: "temple",
      objective: "Collect 6 symbols and solve the temple puzzle",
      total: 6,
      timer: 100,
      music: [82.41, 123.47],
      start: { x: 112, y: 306 },
      clues: [
        { x: 218, y: 170, name: "Sun symbol", detail: "The sun is the first mark in the altar's pattern." },
        { x: 344, y: 412, name: "Moon symbol", detail: "The moon follows the serpent as the third mark." },
        { x: 465, y: 174, name: "Serpent symbol", detail: "The serpent is marked second on the temple wall." },
        { x: 584, y: 414, name: "Wave symbol", detail: "A wave curls beneath the sun mark." },
        { x: 698, y: 171, name: "Star symbol", detail: "The star is carved above the final arch." },
        { x: 782, y: 411, name: "Stone symbol", detail: "Four cuts repeat around the stone seal." }
      ],
      exit: { x: 850, y: 300, radius: 48, name: "Temple gate" },
      obstacles: [
        { x: 278, y: 272, r: 23, type: "statue" }, { x: 392, y: 230, r: 22, type: "stone" },
        { x: 520, y: 330, r: 24, type: "statue" }, { x: 637, y: 253, r: 25, type: "stone" },
        { x: 736, y: 324, r: 23, type: "statue" }, { x: 328, y: 473, r: 18, type: "trap" }
      ],
      platforms: [
        { x: 426, y: 286, range: 48, speed: .85, phase: 0, width: 72 },
        { x: 605, y: 355, range: 42, speed: .7, phase: 2, width: 66 }
      ],
      puzzle: { title: "MATCH THE TEMPLE SIGILS", type: "symbols", length: 3, choices: 4, solution: [1, 3, 2] },
      doors: 2,
      palette: ["#293d43", "#8d795b", "#9d8c69", "#485451"]
    },
    4: {
      name: "THE FORBIDDEN FOREST",
      shortName: "Forbidden Forest",
      difficulty: "Moderate to Hard",
      description: "Trace seven artifacts through a shadowed maze and enter the forest sequence.",
      environment: "forest",
      objective: "Find 7 artifacts and solve the navigation puzzle",
      total: 7,
      timer: 120,
      music: [73.42, 110],
      start: { x: 110, y: 300 },
      clues: [
        { x: 206, y: 158, name: "Mossy idol", detail: "The waterfall's mark is sequence 1." },
        { x: 300, y: 440, name: "Amber seed", detail: "The carved root is sequence 3." },
        { x: 420, y: 170, name: "Ruined medallion", detail: "The broken arch is sequence 2." },
        { x: 514, y: 430, name: "Cave crystal", detail: "The cave's crystal marks the fourth turn." },
        { x: 626, y: 165, name: "Waterfall shard", detail: "Follow the stream to the first marker." },
        { x: 716, y: 432, name: "Jade beetle", detail: "The beetle points toward the fifth marker." },
        { x: 805, y: 268, name: "Forest crown", detail: "The crown is the last mark before the passage." }
      ],
      exit: { x: 862, y: 300, radius: 48, name: "Forest passage" },
      obstacles: [
        { x: 250, y: 270, r: 25, type: "tree" }, { x: 354, y: 184, r: 24, type: "tree" },
        { x: 374, y: 366, r: 27, type: "tree" }, { x: 483, y: 268, r: 24, type: "ruin" },
        { x: 576, y: 350, r: 24, type: "tree" }, { x: 678, y: 259, r: 27, type: "tree" },
        { x: 765, y: 375, r: 23, type: "ruin" }, { x: 308, y: 500, r: 16, type: "trap" }
      ],
      platforms: [
        { x: 460, y: 380, range: 58, speed: .95, phase: 1, width: 65 },
        { x: 640, y: 208, range: 46, speed: .8, phase: 3, width: 58 }
      ],
      puzzle: { title: "TRACE THE FOREST PATH", type: "sequence", length: 4, choices: 4, solution: [1, 3, 2, 4] },
      visibility: true,
      palette: ["#183e3c", "#405b43", "#39704b", "#162e35"]
    },
    5: {
      name: "THE ULTIMATE MYSTERY",
      shortName: "Ultimate Mystery",
      difficulty: "Hard",
      description: "Find eight final clues, unlock the ancient mechanism, and open the ultimate chest.",
      environment: "chamber",
      objective: "Find 8 clues and unlock the ultimate treasure",
      total: 8,
      timer: 150,
      music: [65.41, 98],
      start: { x: 110, y: 305 },
      clues: [
        { x: 196, y: 170, name: "Chamber rune", detail: "The entrance rune is marked with the first digit: 4." },
        { x: 280, y: 424, name: "Golden fragment", detail: "The southern arch reveals the second digit: 2." },
        { x: 376, y: 170, name: "Obsidian key", detail: "The key bears the third digit: 5." },
        { x: 474, y: 425, name: "Ancient coin", detail: "The coin confirms the second digit is 2." },
        { x: 574, y: 170, name: "Crown jewel", detail: "The fifth jewel is set into a broken statue." },
        { x: 666, y: 425, name: "Stone tablet", detail: "The tablet confirms the third digit is 5." },
        { x: 754, y: 173, name: "Sun medallion", detail: "The final digit carved on the sun is 7." },
        { x: 820, y: 425, name: "Final inscription", detail: "The inscription seals the combination in order: 4, 2, 5, 7." }
      ],
      exit: { x: 860, y: 302, radius: 52, name: "Ultimate treasure chest" },
      obstacles: [
        { x: 244, y: 280, r: 25, type: "pillar" }, { x: 335, y: 340, r: 22, type: "statue" },
        { x: 436, y: 228, r: 25, type: "pillar" }, { x: 536, y: 359, r: 24, type: "stone" },
        { x: 630, y: 260, r: 27, type: "pillar" }, { x: 728, y: 340, r: 23, type: "statue" }
      ],
      platforms: [
        { x: 320, y: 234, range: 42, speed: 1.1, phase: 0, width: 60 },
        { x: 510, y: 282, range: 50, speed: .9, phase: 2, width: 68 },
        { x: 700, y: 230, range: 40, speed: 1.2, phase: 4, width: 58 }
      ],
      puzzle: { title: "ENTER THE FINAL COMBINATION", type: "combination", length: 4, choices: 9, solution: [4, 2, 5, 7] },
      doors: 2,
      palette: ["#282f3e", "#68543f", "#9e8054", "#302d39"]
    }
  };

  function showModal(screen, config) {
    state.screen = screen;
    modalLayer.classList.remove("hidden");
    const card = document.getElementById("modal-card");
    card.classList.remove("level-select-card", "puzzle-card");
    modalTitle.innerHTML = config.title;
    modalKicker.textContent = config.kicker || "";
    modalCopy.innerHTML = config.copy || "";
    modalFootnote.textContent = config.footnote || "";
    modalButtons.replaceChildren();
    (config.buttons || []).forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `action-button${item.secondary ? " secondary" : ""}`;
      button.textContent = item.label;
      button.addEventListener("click", item.action);
      modalButtons.append(button);
    });
    focusModal();
  }

  function focusModal() {
    const firstButton = modalButtons.querySelector("button:not(:disabled)");
    (firstButton || modalTitle).focus();
  }

  function hideModal() {
    modalLayer.classList.add("hidden");
    state.screen = "playing";
    canvas.focus({ preventScroll: true });
  }

  function saveProgress() {
    progress.score = state.score;
    progress.highestScore = Math.max(progress.highestScore, state.score);
    if (state.levelScore > 0) {
      progress.levelScores[state.level] = Math.max(progress.levelScores[state.level] || 0, state.levelScore);
    }
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch (error) {
      console.warn("Could not save Island Mystery progress.", error);
      if (!state.storageWarningShown) {
        notify("Progress could not be saved in this browser.");
        state.storageWarningShown = true;
      }
    }
  }

  function showStart() {
    const hasProgress = progress.score > 0 || progress.highestScore > 0 || progress.cluesCollected > 0 ||
      progress.completed.length > 0 || progress.unlocked > 1 || Object.keys(progress.levelScores).length > 0;
    showModal("start", {
      kicker: "A NEW EXPEDITION",
      title: "ISLAND<br><em>MYSTERY</em>",
      copy: "Five lost worlds. Clues, puzzles, and ancient secrets stand between you and the ultimate treasure.",
      footnote: `Expeditions complete: ${progress.completed.length} / 5 · Highest score: ${progress.highestScore}`,
      buttons: [
        { label: "CHOOSE A LEVEL", action: showLevelSelect },
        { label: "HOW TO PLAY", secondary: true, action: showInstructions },
        ...(hasProgress ? [{ label: "RESET PROGRESS", secondary: true, action: showResetConfirmation }] : [])
      ]
    });
  }

  function showResetConfirmation() {
    showModal("resetConfirmation", {
      kicker: "CLEAR YOUR FIELD JOURNAL?",
      title: "RESET<br><em>PROGRESS</em>",
      copy: "This clears your total and highest scores, clue count, completed expeditions, and unlocked levels from this browser.",
      footnote: "This cannot be undone.",
      buttons: [
        { label: "KEEP MY PROGRESS", action: showStart },
        { label: "RESET EVERYTHING", secondary: true, action: resetProgress }
      ]
    });
  }

  function resetProgress() {
    progress.score = 0;
    progress.highestScore = 0;
    progress.levelScores = {};
    progress.cluesCollected = 0;
    progress.completed = [];
    progress.unlocked = 1;
    state.score = 0;
    state.levelScore = 0;
    saveProgress();
    refreshHud();
    showStart();
    notify("Saved progress has been reset.");
  }

  function showLevelSelect() {
    showModal("levelSelect", {
      kicker: "CHOOSE YOUR EXPEDITION",
      title: "THE ISLAND<br><em>AWAITS</em>",
      copy: "",
      footnote: "",
      buttons: []
    });
    const card = document.getElementById("modal-card");
    card.classList.add("level-select-card");
    const summary = document.createElement("p");
    summary.className = "level-progress-summary";
    summary.textContent = `Progress ${Math.round(progress.completed.length / 5 * 100)}% · ${progress.completed.length} / 5 completed · Total score ${progress.score} · Highest ${progress.highestScore} · ${progress.cluesCollected} clues found`;
    const grid = document.createElement("div");
    grid.className = "level-grid";
    for (let number = 1; number <= 5; number++) {
      const level = levels[number];
      const unlocked = number <= progress.unlocked || progress.completed.includes(number);
      const completed = progress.completed.includes(number);
      const option = document.createElement(unlocked ? "button" : "div");
      if (unlocked) {
        option.type = "button";
        option.addEventListener("click", () => beginGame(number));
      }
      option.className = `level-option${unlocked ? " available" : " locked"}${completed ? " completed" : ""}`;
      const meta = document.createElement("span");
      meta.className = "level-option-meta";
      meta.textContent = `${completed ? "✓ COMPLETED" : unlocked ? `LEVEL 0${number}` : "🔒 LOCKED"} · ${level.difficulty}`;
      const name = document.createElement("strong");
      name.className = "level-option-title";
      name.textContent = level.shortName;
      const description = document.createElement("p");
      description.textContent = level.description;
      option.append(meta, name, description);
      if (completed) {
        const score = document.createElement("p");
        score.textContent = `Best: ${progress.levelScores[number] || 0} pts`;
        option.append(score);
      }
      grid.append(option);
    }
    const back = document.createElement("button");
    back.type = "button";
    back.className = "action-button secondary";
    back.textContent = "BACK";
    back.addEventListener("click", showStart);
    modalButtons.append(summary, grid, back);
    focusModal();
  }

  function showInstructions(returnTo = "start") {
    showModal("instructions", {
      kicker: "YOUR FIELD GUIDE",
      title: "HOW TO<br><em>EXPLORE</em>",
      copy: "<strong>Move</strong> with WASD or the arrow keys. Get close to glowing clues and press <strong>E</strong> to collect them. Press <strong>Space</strong> to investigate. Solve each level's puzzle to open its exit. Your score and expedition progress are saved automatically.",
      footnote: "The map button shows your current expedition. Escape or Pause opens the pause screen.",
      buttons: [
        { label: returnTo === "start" ? "GOT IT" : "RESUME", action: () => {
          if (returnTo === "playing") hideModal();
          else showLevelSelect();
        } }
      ]
    });
  }

  function beginGame(levelNumber = 1) {
    if (levelNumber > progress.unlocked && !progress.completed.includes(levelNumber)) {
      notify("Complete the previous expedition to unlock this level.");
      return;
    }
    state.effects.length = 0;
    state.particles.length = 0;
    loadLevel(levelNumber);
    hideModal();
    if (!state.audio && (state.soundOn || state.soundPreference === null)) setSound(true);
    playSound("start");
  }

  function loadLevel(level) {
    state.level = level;
    const config = levels[level];
    state.clues = config.clues.map((clue, index) => ({ ...clue, found: false, index }));
    state.player.x = config.start.x;
    state.player.y = config.start.y;
    state.elapsed = 0;
    state.remaining = config.timer;
    state.levelScore = 0;
    state.puzzleSolved = false;
    state.puzzleInput = [];
    state.doorStage = 0;
    state.trapCooldown = 0;
    state.effects.length = 0;
    state.particles.length = 0;
    const platforms = config.platforms || (level === 2 ? [
      { x: 490, y: 284, baseX: 490, baseY: 284, range: 74, speed: .75, phase: 0, width: 74 },
      { x: 626, y: 318, baseX: 626, baseY: 318, range: 52, speed: .95, phase: 2.4, width: 62 },
      { x: 708, y: 348, baseX: 708, baseY: 348, range: 48, speed: .7, phase: 4, width: 58 }
    ] : []);
    state.platforms = platforms.map((platform) => ({
      ...platform,
      baseX: platform.baseX === undefined ? platform.x : platform.baseX,
      baseY: platform.baseY === undefined ? platform.y : platform.baseY
    }));
    if (state.audio) setMusicTheme(level);
    refreshHud();
  }

  function refreshHud() {
    const level = levels[state.level];
    const found = state.clues.filter((clue) => clue.found).length;
    hud.level.textContent = `0${state.level} · ${level.name}`;
    hud.score.textContent = String(state.score).padStart(4, "0");
    hud.clues.textContent = String(found);
    hud.total.textContent = String(level.total);
    const completeCount = progress.completed.length;
    hud.progress.textContent = `${Math.round(completeCount / 5 * 100)}% · ${completeCount} / 5`;
    hud.campaignProgress.value = completeCount;
    if (found < level.total) hud.objective.textContent = level.objective;
    else if (level.puzzle && !state.puzzleSolved) hud.objective.textContent = "Solve the marked puzzle";
    else if (level.doors && state.doorStage < level.doors) hud.objective.textContent = `Unlock door ${state.doorStage + 1} of ${level.doors}`;
    else hud.objective.textContent = `Open the ${level.exit.name.toLowerCase()}`;
    hud.timerCard.hidden = !level.timer;
    const seconds = Math.max(0, Math.ceil(state.remaining));
    hud.timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    hud.timerCard.classList.toggle("urgent", Boolean(level.timer && state.remaining <= 20));
  }

  let toastTimer;
  function notify(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2500);
  }

  function getExit() {
    return levels[state.level].exit;
  }

  function nearestTarget() {
    let best = null;
    let bestDistance = Infinity;
    for (const clue of state.clues) {
      if (clue.found) continue;
      const position = cluePosition(clue);
      const distance = Math.hypot(position.x - state.player.x, position.y - state.player.y);
      if (distance < bestDistance) {
        best = { kind: "clue", item: clue, position, distance };
        bestDistance = distance;
      }
    }
    const exit = getExit();
    const exitDistance = Math.hypot(exit.x - state.player.x, exit.y - state.player.y);
    if (exitDistance < bestDistance) best = { kind: "exit", item: exit, position: exit, distance: exitDistance };
    return best;
  }

  function cluePosition(clue) {
    if (state.level === 2 && clue.index === 3 && state.platforms[2]) {
      return { x: state.platforms[2].x, y: state.platforms[2].y - 31 };
    }
    if (state.level >= 3 && clue.index === 3 && state.platforms[0]) {
      return { x: state.platforms[0].x, y: state.platforms[0].y - 23 };
    }
    return { x: clue.x, y: clue.y };
  }

  function allCluesFound() {
    return state.clues.length > 0 && state.clues.every((clue) => clue.found);
  }

  function canOpenExit() {
    const level = levels[state.level];
    return allCluesFound() && (!level.puzzle || state.puzzleSolved) && (!level.doors || state.doorStage >= level.doors);
  }

  function investigate() {
    const target = nearestTarget();
    if (!target || target.distance > 76) {
      notify("Nothing nearby... keep exploring.");
      return;
    }
    if (target.kind === "clue") {
      notify(target.item.detail);
      playSound("discover");
    } else if (canOpenExit()) {
      notify(`${target.item.name} is open. Press E to enter!`);
    } else {
      const remaining = state.clues.filter((clue) => !clue.found).length;
      if (remaining) notify(`${target.item.name} is sealed. ${remaining} clue${remaining === 1 ? "" : "s"} still missing.`);
      else if (levels[state.level].puzzle && !state.puzzleSolved) notify("The collected clues may reveal the puzzle pattern. Press E at the seal.");
      else notify(`The next seal is still closed. Press E to work the mechanism.`);
    }
  }

  function showPuzzle() {
    const puzzle = levels[state.level].puzzle;
    state.puzzleInput = [];
    showModal("puzzle", {
      kicker: `LEVEL 0${state.level} · TEMPLE MECHANISM`,
      title: puzzle.title,
      copy: "Use the markings from your collected clues. Enter the pattern, then test the seal.",
      footnote: `${puzzle.length} marks required · A wrong pattern resets the mechanism.`,
      buttons: []
    });
    document.getElementById("modal-card").classList.add("puzzle-card");
    const sequence = document.createElement("div");
    sequence.className = "puzzle-sequence";
    sequence.id = "puzzle-sequence";
    sequence.textContent = "· ".repeat(puzzle.length).trim();
    modalButtons.append(sequence);
    const choices = document.createElement("div");
    choices.className = "puzzle-controls";
    const symbols = puzzle.type === "symbols" ? ["☼", "☾", "△", "✦"] : null;
    for (let choice = 1; choice <= puzzle.choices; choice++) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "puzzle-choice";
      button.textContent = symbols ? symbols[choice - 1] : String(choice);
      button.setAttribute("aria-label", `Choose mark ${choice}`);
      button.addEventListener("click", () => {
        if (state.puzzleInput.length < puzzle.length) state.puzzleInput.push(choice);
        updatePuzzleSequence();
      });
      choices.append(button);
    }
    modalButtons.append(choices);
    const controls = document.createElement("div");
    controls.className = "modal-buttons puzzle-actions";
    const tryButton = document.createElement("button");
    tryButton.className = "action-button";
    tryButton.type = "button";
    tryButton.textContent = "TEST THE SEAL";
    tryButton.addEventListener("click", submitPuzzle);
    const clearButton = document.createElement("button");
    clearButton.className = "action-button secondary";
    clearButton.type = "button";
    clearButton.textContent = "CLEAR";
    clearButton.addEventListener("click", () => {
      state.puzzleInput = [];
      updatePuzzleSequence();
    });
    const cancelButton = document.createElement("button");
    cancelButton.className = "action-button secondary";
    cancelButton.type = "button";
    cancelButton.textContent = "CANCEL";
    cancelButton.addEventListener("click", hideModal);
    controls.append(tryButton, clearButton, cancelButton);
    modalButtons.append(controls);
    focusModal();
  }

  function updatePuzzleSequence() {
    const puzzle = levels[state.level].puzzle;
    const symbols = puzzle.type === "symbols" ? ["☼", "☾", "△", "✦"] : null;
    const current = state.puzzleInput.map((value) => symbols ? symbols[value - 1] : value).join(" · ");
    const remaining = Array(Math.max(0, puzzle.length - state.puzzleInput.length)).fill("·").join(" · ");
    document.getElementById("puzzle-sequence").textContent = [current, remaining].filter(Boolean).join(" · ") || "·";
  }

  function submitPuzzle() {
    const solution = levels[state.level].puzzle.solution;
    if (state.puzzleInput.length !== solution.length) {
      notify(`Enter all ${solution.length} marks before testing.`);
      return;
    }
    if (!solution.every((value, index) => state.puzzleInput[index] === value)) {
      state.puzzleInput = [];
      updatePuzzleSequence();
      playSound("locked");
      notify("The pattern is rejected. Study the clue markings and try again.");
      return;
    }
    state.puzzleSolved = true;
    burst(state.player.x, state.player.y, "#f7d17e", 36);
    playSound("unlock");
    saveProgress();
    refreshHud();
    showModal("puzzleSolved", {
      kicker: "MECHANISM ACTIVATED",
      title: "THE SEAL<br><em>YIELDS</em>",
      copy: "The ancient pattern locks into place. A hidden passage glows ahead.",
      footnote: "Return to the marked exit to continue.",
      buttons: [{ label: "CONTINUE", action: hideModal }]
    });
  }

  function completeLevel() {
    const config = levels[state.level];
    const timeBonus = config.timer ? Math.ceil(state.remaining) * 5 : 0;
    state.score += 200 + timeBonus;
    state.levelScore += 200 + timeBonus;
    progress.completed = [...new Set([...progress.completed, state.level])];
    progress.unlocked = Math.max(progress.unlocked, Math.min(5, state.level + 1));
    progress.levelScores[state.level] = Math.max(progress.levelScores[state.level] || 0, state.levelScore);
    saveProgress();
    refreshHud();

    if (state.level === 5) {
      burst(860, 302, "#ffe08a", 100);
      showModal("victory", {
        kicker: "THE FINAL CHAMBER IS YOURS",
        title: "MYSTERY<br><em>SOLVED!</em>",
        copy: `<strong>MYSTERY SOLVED – THE TREASURE IS YOURS!</strong><br><br>All five expeditions are complete.<br><br><strong>Final score: ${state.score}</strong>${timeBonus ? ` <span class="bonus-copy">(+${timeBonus} time bonus)</span>` : ""}`,
        footnote: "The greatest mystery was the adventure itself.",
        buttons: [{ label: "PLAY AGAIN", action: showLevelSelect }, { label: "MAIN MENU", secondary: true, action: showStart }]
      });
      return;
    }
    const nextLevel = state.level + 1;
    showModal("levelComplete", {
      kicker: "EXPEDITION COMPLETE",
      title: `${config.shortName.toUpperCase()}<br><em>UNLOCKED</em>`,
      copy: `You solved the mystery of ${config.shortName}.<br><br><strong>Level score: ${state.levelScore} · Total score: ${state.score}</strong>${timeBonus ? ` <span class="bonus-copy">(+${timeBonus} time bonus)</span>` : ""}`,
      footnote: `${levels[nextLevel].shortName} is now open. You can also replay any completed expedition.`,
      buttons: [
        { label: `ENTER LEVEL 0${nextLevel}`, action: () => beginGame(nextLevel) },
        { label: "LEVEL SELECT", secondary: true, action: showLevelSelect }
      ]
    });
  }

  function interact() {
    const target = nearestTarget();
    if (!target || target.distance > 57) {
      notify("Move closer to investigate.");
      return;
    }
    if (target.kind === "clue") {
      target.item.found = true;
      const position = cluePosition(target.item);
      state.score += 100;
      state.levelScore += 100;
      progress.cluesCollected += 1;
      burst(position.x, position.y, "#ffe09a", 19);
      state.effects.push({ x: position.x, y: position.y, life: .9, maxLife: .9, type: "collect" });
      notify(`Clue found: ${target.item.name}  ·  +100 points`);
      playSound("collect");
      saveProgress();
      refreshHud();
      if (allCluesFound()) {
        state.score += 100;
        state.levelScore += 100;
        burst(target.position.x, target.position.y, "#b9edc9", 28);
        notify("All clues found! The hidden location is revealed.");
        playSound("unlock");
        saveProgress();
      }
      return;
    }
    if (!allCluesFound()) {
      notify(`Still locked — find all ${levels[state.level].total} clues first.`);
      playSound("locked");
      return;
    }
    const config = levels[state.level];
    if (config.puzzle && !state.puzzleSolved) {
      showPuzzle();
      return;
    }
    if (config.doors && state.doorStage < config.doors) {
      state.doorStage += 1;
      state.score += 75;
      state.levelScore += 75;
      burst(target.position.x, target.position.y, "#f7d17e", 25);
      playSound("unlock");
      saveProgress();
      refreshHud();
      if (state.doorStage < config.doors) {
        notify(`Ancient door ${state.doorStage} opens. One more seal remains.`);
        return;
      }
      notify("The final door unlocks. Press E once more to enter!");
      return;
    }
    playSound("unlock");
    completeLevel();
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 95;
      state.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .45 + Math.random() * .55, maxLife: .9, color, size: 2 + Math.random() * 3 });
    }
  }

  function movePlayer(dt) {
    let dx = 0;
    let dy = 0;
    if (keys.has("arrowleft") || keys.has("a")) dx--;
    if (keys.has("arrowright") || keys.has("d")) dx++;
    if (keys.has("arrowup") || keys.has("w")) dy--;
    if (keys.has("arrowdown") || keys.has("s")) dy++;
    if (!dx && !dy) return;
    const length = Math.hypot(dx, dy);
    dx = (dx / length) * state.player.speed * dt;
    dy = (dy / length) * state.player.speed * dt;
    if (Math.abs(dx) > Math.abs(dy)) state.player.facing = dx < 0 ? "left" : "right";
    else state.player.facing = dy < 0 ? "up" : "down";
    tryMove(dx, 0);
    tryMove(0, dy);
    state.player.walk += dt * 12;
  }

  function tryMove(dx, dy) {
    const player = state.player;
    const x = player.x + dx;
    const y = player.y + dy;
    if (x < 74 || x > 895 || y < 88 || y > 516) return;
    const solids = levels[state.level].obstacles;
    for (const obstacle of solids) {
      const clearance = obstacle.r + player.radius - 3;
      if (Math.hypot(x - obstacle.x, y - obstacle.y) < clearance) return;
    }
    if (state.level === 2) {
      for (const platform of state.platforms) {
        const clearanceX = platform.width / 2 + player.radius - 5;
        if (Math.abs(x - platform.x) < clearanceX && Math.abs(y - platform.y) < 18) return;
      }
    }
    player.x = x;
    player.y = y;
  }

  function update(dt) {
    state.time += dt;
    if (state.screen === "playing") {
      movePlayer(dt);
      state.trapCooldown = Math.max(0, state.trapCooldown - dt);
      for (const obstacle of levels[state.level].obstacles) {
        if (obstacle.type === "trap" && state.trapCooldown === 0 &&
            Math.hypot(state.player.x - obstacle.x, state.player.y - obstacle.y) < obstacle.r + state.player.radius + 3) {
          state.trapCooldown = 1.5;
          if (levels[state.level].timer) state.remaining = Math.max(0, state.remaining - 5);
          burst(obstacle.x, obstacle.y, "#f18b67", 12);
          playSound("locked");
          notify("A hidden trap! You lose 5 seconds.");
        }
      }
      if (levels[state.level].timer) {
      state.remaining -= dt;
      if (state.remaining <= 0) {
        state.remaining = 0;
        refreshHud();
        showModal("gameOver", {
          kicker: "TIME IS UP",
          title: "TIME<br><em>RAN OUT</em>",
          copy: `The ${levels[state.level].shortName} remains unexplored.<br><br><strong>Score: ${state.score}</strong>`,
          footnote: "Try again or return to level selection.",
          buttons: [
            { label: "RETRY LEVEL", action: () => beginGame(state.level) },
            { label: "LEVEL SELECT", secondary: true, action: showLevelSelect }
          ]
        });
      }
      }
      for (const platform of state.platforms) {
        platform.x = platform.baseX + Math.sin(state.time * platform.speed + platform.phase) * platform.range;
        platform.y = platform.baseY + Math.cos(state.time * platform.speed * .7 + platform.phase) * 7;
      }
      refreshHud();
      updatePrompt();
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const particle = state.particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 48 * dt;
      particle.life -= dt;
      if (particle.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.effects.length - 1; i >= 0; i--) {
      state.effects[i].life -= dt;
      if (state.effects[i].life <= 0) state.effects.splice(i, 1);
    }
  }

  function updatePrompt() {
    if (state.screen !== "playing") {
      prompt.classList.remove("visible");
      return;
    }
    const target = nearestTarget();
    if (!target || target.distance > 57) {
      prompt.classList.remove("visible");
      return;
    }
    let text;
    if (target.kind === "clue") text = `E &nbsp; Collect ${target.item.name}`;
    else if (!allCluesFound()) text = `SPACE &nbsp; ${target.item.name} is locked`;
    else if (levels[state.level].puzzle && !state.puzzleSolved) text = `E &nbsp; Solve the ${levels[state.level].puzzle.type} puzzle`;
    else if (levels[state.level].doors && state.doorStage < levels[state.level].doors) text = `E &nbsp; Unlock door ${state.doorStage + 1}`;
    else text = `E &nbsp; Enter ${target.item.name}`;
    prompt.innerHTML = text;
    prompt.classList.add("visible");
  }

  function draw() {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    if (state.level <= 2) {
      drawWater();
      drawIsland();
    } else {
      drawEnvironment();
    }
    drawDecor();
    drawPlatforms();
    drawExit();
    drawClues();
    drawParticles();
    drawPlayer();
    if (levels[state.level].visibility) drawVisibility();
    drawCompass();
  }

  function drawEnvironment() {
    const palette = levels[state.level].palette;
    const gradient = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
    gradient.addColorStop(0, palette[0]);
    gradient.addColorStop(1, palette[3]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    if (state.level === 3) {
      ctx.fillStyle = "#665843";
      ctx.fillRect(54, 72, 852, 455);
      ctx.fillStyle = "#857353";
      ctx.fillRect(72, 88, 816, 420);
      ctx.strokeStyle = "rgba(224, 206, 160, .24)";
      ctx.lineWidth = 2;
      for (let x = 96; x < 890; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 90); ctx.lineTo(x, 507); ctx.stroke();
      }
      for (let y = 116; y < 510; y += 54) {
        ctx.beginPath(); ctx.moveTo(74, y); ctx.lineTo(886, y); ctx.stroke();
      }
      ctx.fillStyle = "rgba(197, 173, 120, .25)";
      ctx.fillRect(92, 267, 774, 78);
      drawTempleArch(850, 300, state.puzzleSolved);
      for (let i = 0; i < 7; i++) drawPillar(130 + i * 112, i % 2 ? 116 : 488, .8);
    } else if (state.level === 4) {
      ctx.fillStyle = "#263f38";
      ctx.fillRect(60, 74, 840, 450);
      ctx.fillStyle = "#37543d";
      ctx.beginPath(); ctx.ellipse(476, 300, 385, 205, -.04, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#568259";
      ctx.beginPath(); ctx.moveTo(90, 300); ctx.lineTo(875, 280); ctx.lineTo(875, 343); ctx.lineTo(90, 365); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(81, 173, 177, .72)";
      ctx.fillRect(610, 87, 47, 150);
      ctx.fillStyle = "rgba(182, 232, 209, .42)";
      for (let i = 0; i < 7; i++) {
        const x = 616 + i * 7 + Math.sin(state.time * 2 + i) * 3;
        ctx.fillRect(x, 90, 2, 145 + Math.sin(state.time + i) * 10);
      }
      ctx.fillStyle = "#263a34";
      ctx.beginPath(); ctx.ellipse(610, 236, 48, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#5f6250";
      ctx.fillRect(828, 246, 64, 110);
      ctx.fillStyle = "#353e3a";
      ctx.beginPath(); ctx.ellipse(862, 280, 24, 35, 0, Math.PI, Math.PI * 2); ctx.fill();
      drawTempleArch(862, 300, state.puzzleSolved);
    } else {
      ctx.fillStyle = "#4a443f";
      ctx.fillRect(48, 70, 864, 460);
      ctx.fillStyle = "#78654d";
      ctx.fillRect(76, 96, 808, 408);
      ctx.fillStyle = "rgba(45, 37, 43, .52)";
      ctx.fillRect(76, 96, 808, 48);
      ctx.fillStyle = "rgba(210, 170, 104, .16)";
      for (let i = 0; i < 12; i++) {
        const x = 114 + i * 65;
        ctx.beginPath(); ctx.arc(x, 119, 8 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(201, 170, 114, .22)";
      ctx.fillRect(96, 274, 768, 58);
      for (let i = 0; i < 7; i++) drawPillar(148 + i * 110, i % 2 ? 189 : 414, .82);
      drawTempleArch(860, 302, canOpenExit());
    }
    for (let i = 0; i < 22; i++) {
      const x = 88 + (i * 43) % 786;
      const y = 104 + (i * 71) % 388;
      if (state.level === 4) {
        ctx.fillStyle = `rgba(174, 211, 133, ${.1 + (i % 4) * .035})`;
        ctx.beginPath(); ctx.arc(x, y, 2 + i % 3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "rgba(228, 204, 151, .2)";
        ctx.fillRect(x, y, 2 + i % 3, 2);
      }
    }
  }

  function drawTempleArch(x, y, open) {
    ctx.save();
    ctx.fillStyle = "#403b34";
    ctx.fillRect(x - 37, y - 45, 74, 94);
    ctx.fillStyle = open ? "rgba(246, 196, 108, .22)" : "#252f31";
    ctx.beginPath(); ctx.moveTo(x - 24, y + 44); ctx.lineTo(x - 21, y - 11); ctx.quadraticCurveTo(x, y - 47, x + 22, y - 11); ctx.lineTo(x + 25, y + 44); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = open ? `rgba(255, 215, 126, ${.55 + Math.sin(state.time * 3) * .2})` : "#a28c65";
    ctx.lineWidth = 4;
    ctx.strokeRect(x - 36, y - 43, 72, 90);
    ctx.restore();
  }

  function drawPillar(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(12, 18, 19, .25)";
    ctx.beginPath(); ctx.ellipse(4, 9, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#9c8968";
    ctx.fillRect(-15, -28, 30, 34);
    ctx.fillStyle = "#b09c77";
    ctx.fillRect(-19, -34, 38, 9);
    ctx.fillRect(-17, 7, 34, 7);
    ctx.strokeStyle = "rgba(63, 55, 43, .45)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-7, -23); ctx.lineTo(-7, 1); ctx.moveTo(5, -24); ctx.lineTo(5, 2); ctx.stroke();
    ctx.restore();
  }

  function drawVisibility() {
    const gradient = ctx.createRadialGradient(state.player.x, state.player.y, 52, state.player.x, state.player.y, 205);
    gradient.addColorStop(0, "rgba(3, 13, 16, 0)");
    gradient.addColorStop(.55, "rgba(3, 13, 16, .22)");
    gradient.addColorStop(1, "rgba(3, 13, 16, .88)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }

  function drawWater() {
    const gradient = ctx.createLinearGradient(0, 0, 960, 600);
    gradient.addColorStop(0, "#17818a");
    gradient.addColorStop(.52, "#1a8990");
    gradient.addColorStop(1, "#116d7a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 960, 600);
    for (let i = 0; i < 38; i++) {
      const x = (i * 127 + Math.sin(state.time * .5 + i) * 24) % 960;
      const y = (i * 83 + Math.cos(state.time * .4 + i * 2) * 18) % 600;
      ctx.globalAlpha = .12 + (Math.sin(state.time * 1.1 + i) + 1) * .07;
      ctx.strokeStyle = "#b9ebd2";
      ctx.lineWidth = i % 4 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.ellipse(x, y, 13 + (i % 5) * 3, 3, -.12, .1, Math.PI - .1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawCloud(125 + Math.sin(state.time * .08) * 16, 72, .72);
    drawCloud(746 + Math.sin(state.time * .06 + 2) * 19, 83, .55);
  }

  function drawCloud(x, y, scale) {
    ctx.save();
    ctx.globalAlpha = .12;
    ctx.fillStyle = "#eff6d3";
    ctx.beginPath();
    ctx.ellipse(x, y, 45 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 15 * scale, y - 4 * scale, 18 * scale, 10 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 5 * scale, y - 7 * scale, 22 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawIsland() {
    ctx.save();
    ctx.shadowColor = "rgba(7, 45, 37, .35)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#d5b779";
    ctx.beginPath();
    ctx.moveTo(64, 230);
    ctx.bezierCurveTo(93, 127, 220, 91, 337, 105);
    ctx.bezierCurveTo(464, 64, 587, 102, 683, 91);
    ctx.bezierCurveTo(811, 76, 900, 167, 910, 262);
    ctx.bezierCurveTo(942, 374, 853, 473, 743, 490);
    ctx.bezierCurveTo(625, 529, 519, 484, 413, 504);
    ctx.bezierCurveTo(285, 538, 153, 492, 89, 419);
    ctx.bezierCurveTo(41, 363, 35, 286, 64, 230);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#69a65f";
    ctx.beginPath();
    ctx.moveTo(85, 230);
    ctx.bezierCurveTo(110, 150, 224, 120, 335, 128);
    ctx.bezierCurveTo(463, 83, 574, 123, 687, 108);
    ctx.bezierCurveTo(795, 94, 875, 170, 886, 268);
    ctx.bezierCurveTo(912, 363, 837, 445, 734, 465);
    ctx.bezierCurveTo(620, 498, 518, 463, 411, 482);
    ctx.bezierCurveTo(294, 510, 173, 468, 105, 407);
    ctx.bezierCurveTo(62, 360, 57, 286, 85, 230);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = .22;
    ctx.fillStyle = "#a7cb66";
    for (let i = 0; i < 24; i++) {
      const x = 137 + ((i * 103) % 690);
      const y = 146 + ((i * 71) % 302);
      ctx.beginPath();
      ctx.ellipse(x, y, 20 + i % 4 * 3, 5, Math.sin(i) * .4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawBeachDetail(75, 299, -.7);
    drawBeachDetail(860, 224, .3);
    drawBeachDetail(788, 455, .2);
    drawBridge(476, 465);
  }

  function drawBeachDetail(x, y, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = "rgba(255, 233, 176, .55)";
    ctx.fillRect(-18, -2, 36, 4);
    ctx.fillStyle = "rgba(131, 98, 56, .38)";
    ctx.beginPath(); ctx.arc(-7, 1, 2, 0, Math.PI * 2); ctx.arc(8, -1, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBridge(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.05);
    ctx.fillStyle = "rgba(22, 57, 48, .25)";
    ctx.fillRect(-51, 8, 102, 8);
    ctx.fillStyle = "#936744";
    ctx.fillRect(-50, -9, 100, 19);
    ctx.fillStyle = "#c4935b";
    for (let i = -4; i <= 4; i++) {
      ctx.fillRect(i * 11 - 1, -8, 8, 16);
    }
    ctx.fillStyle = "#704c38";
    ctx.fillRect(-52, -13, 104, 3);
    ctx.fillRect(-52, 10, 104, 3);
    ctx.restore();
  }

  function drawDecor() {
    for (const obstacle of levels[state.level].obstacles) {
      if (obstacle.type === "tree") drawPalm(obstacle.x, obstacle.y, obstacle.r / 28);
      else if (obstacle.type === "statue") {
        drawPillar(obstacle.x, obstacle.y, obstacle.r / 19);
        ctx.fillStyle = "#c0aa7b";
        ctx.beginPath(); ctx.arc(obstacle.x, obstacle.y - obstacle.r * 1.35, obstacle.r * .46, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#4e493d";
        ctx.fillRect(obstacle.x - 6, obstacle.y - obstacle.r * 1.4 - 2, 3, 3);
        ctx.fillRect(obstacle.x + 3, obstacle.y - obstacle.r * 1.4 - 2, 3, 3);
      } else if (obstacle.type === "pillar") drawPillar(obstacle.x, obstacle.y, obstacle.r / 21);
      else if (obstacle.type === "trap") {
        ctx.save();
        ctx.translate(obstacle.x, obstacle.y);
        const revealed = Math.hypot(state.player.x - obstacle.x, state.player.y - obstacle.y) < 90;
        if (revealed) {
          ctx.fillStyle = "rgba(33, 25, 28, .58)";
          ctx.beginPath(); ctx.arc(0, 0, obstacle.r + 4, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ad725a";
          ctx.lineWidth = 2;
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath(); ctx.moveTo(-12 + i * 8, 8); ctx.lineTo(i * 8, -9); ctx.stroke();
          }
        } else {
          ctx.fillStyle = "rgba(85, 78, 60, .22)";
          ctx.beginPath(); ctx.ellipse(0, 0, obstacle.r + 5, obstacle.r / 2, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      } else {
        drawRock(obstacle.x, obstacle.y, obstacle.r / 21);
        if (obstacle.type === "ruin") {
          ctx.strokeStyle = "#b0a078";
          ctx.lineWidth = 3;
          ctx.strokeRect(obstacle.x - obstacle.r, obstacle.y - obstacle.r, obstacle.r * 2, obstacle.r * 1.6);
        }
      }
    }
    if (state.level <= 2) drawShells();
  }

  function drawPalm(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(26, 61, 43, .23)";
    ctx.beginPath(); ctx.ellipse(6, 8, 35, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#815839";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 1); ctx.quadraticCurveTo(-3, -18, 3, -39); ctx.stroke();
    ctx.strokeStyle = "#aa7b50";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, -13); ctx.lineTo(3, -13); ctx.moveTo(-2, -24); ctx.lineTo(3, -24); ctx.stroke();
    const topX = 3, topY = -40;
    const greens = ["#2f7849", "#438b50", "#5a9a54", "#2d6948"];
    for (let i = 0; i < 7; i++) {
      const angle = -Math.PI + i * Math.PI / 3;
      const endX = topX + Math.cos(angle) * 34;
      const endY = topY + Math.sin(angle) * 24 + 6;
      ctx.strokeStyle = greens[i % greens.length];
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.quadraticCurveTo(topX + Math.cos(angle) * 14, topY - 5, endX, endY); ctx.stroke();
      ctx.strokeStyle = "rgba(171, 209, 99, .45)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(endX, endY); ctx.stroke();
    }
    ctx.fillStyle = "#8eb54e";
    ctx.beginPath(); ctx.arc(topX, topY, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawRock(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(28, 60, 45, .2)";
    ctx.beginPath(); ctx.ellipse(2, 5, 21, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#817f66";
    ctx.beginPath();
    ctx.moveTo(-17, 2); ctx.lineTo(-14, -9); ctx.lineTo(-4, -16); ctx.lineTo(8, -13);
    ctx.lineTo(17, -4); ctx.lineTo(15, 5); ctx.lineTo(-11, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#aaa387";
    ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-4, -15); ctx.lineTo(3, -12); ctx.lineTo(-2, -4); ctx.lineTo(-13, -2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawShells() {
    const shells = [[103, 368], [202, 454], [861, 352], [754, 474], [351, 150], [580, 467]];
    for (const [x, y] of shells) {
      ctx.fillStyle = "#f4d6aa";
      ctx.beginPath(); ctx.arc(x, y, 3, Math.PI, 0); ctx.lineTo(x + 3, y + 2); ctx.lineTo(x - 3, y + 2); ctx.fill();
      ctx.strokeStyle = "rgba(150, 110, 74, .6)";
      ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, y + 1); ctx.stroke();
    }
  }

  function drawPlatforms() {
    for (const p of state.platforms) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(state.time + p.phase) * .035);
      ctx.fillStyle = "rgba(21, 55, 48, .25)";
      ctx.beginPath(); ctx.ellipse(0, 9, p.width / 2 + 5, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = state.level >= 3 ? "#887b65" : "#956d4a";
      roundRect(-p.width / 2, -8, p.width, 16, 5); ctx.fill();
      ctx.fillStyle = state.level >= 3 ? "#b3a184" : "#c39059";
      for (let x = -p.width / 2 + 10; x < p.width / 2; x += 16) {
        ctx.fillRect(x, -6, 3, 12);
      }
      ctx.strokeStyle = state.level >= 3 ? "#d3c4a0" : "#e0b276"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-p.width / 2 + 5, -9); ctx.lineTo(p.width / 2 - 5, -9); ctx.stroke();
      ctx.restore();
    }
  }

  function drawExit() {
    const exit = getExit();
    const unlocked = canOpenExit();
    const pulse = (Math.sin(state.time * 3) + 1) * .5;
    if (state.level === 1) {
      ctx.save();
      ctx.fillStyle = "rgba(24, 55, 38, .25)";
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y + 24, 47, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#646451";
      ctx.beginPath();
      ctx.moveTo(exit.x - 39, exit.y + 17); ctx.lineTo(exit.x - 34, exit.y - 14);
      ctx.lineTo(exit.x - 17, exit.y - 38); ctx.lineTo(exit.x + 12, exit.y - 42);
      ctx.lineTo(exit.x + 34, exit.y - 21); ctx.lineTo(exit.x + 39, exit.y + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#293d3b";
      ctx.beginPath();
      ctx.moveTo(exit.x - 25, exit.y + 18); ctx.lineTo(exit.x - 21, exit.y - 11);
      ctx.quadraticCurveTo(exit.x, exit.y - 41, exit.x + 22, exit.y - 12);
      ctx.lineTo(exit.x + 27, exit.y + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#4d5545";
      ctx.beginPath(); ctx.ellipse(exit.x - 24, exit.y - 10, 9, 15, -.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(exit.x + 27, exit.y - 8, 9, 17, .5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = unlocked ? `rgba(255, 214, 126, ${.48 + pulse * .48})` : "rgba(34, 51, 44, .6)";
      ctx.lineWidth = unlocked ? 3 : 2;
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y - 3, 34 + pulse * 4, 39 + pulse * 3, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.restore();
      label(exit.x, exit.y + 38, unlocked ? "CAVE OPEN" : "SEALED CAVE", unlocked ? "#fff0bc" : "#c3c4a4");
    } else if (state.level === 3 || state.level === 4) {
      ctx.save();
      ctx.fillStyle = "rgba(10, 21, 21, .3)";
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y + 45, 50, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#665b4b";
      ctx.fillRect(exit.x - 42, exit.y - 51, 84, 105);
      ctx.fillStyle = unlocked ? "rgba(246, 196, 108, .22)" : "#252d30";
      ctx.beginPath();
      ctx.moveTo(exit.x - 27, exit.y + 51);
      ctx.lineTo(exit.x - 27, exit.y - 6);
      ctx.quadraticCurveTo(exit.x, exit.y - 50, exit.x + 27, exit.y - 6);
      ctx.lineTo(exit.x + 27, exit.y + 51);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = unlocked ? `rgba(255, 218, 132, ${.55 + pulse * .4})` : "#aa9870";
      ctx.lineWidth = 5;
      ctx.strokeRect(exit.x - 39, exit.y - 48, 78, 99);
      ctx.fillStyle = "#bba880";
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(exit.x - 30 + i * 30, exit.y - 42, 4, 10);
        ctx.fillRect(exit.x - 30 + i * 30, exit.y + 38, 4, 10);
      }
      if (!unlocked) {
        ctx.fillStyle = "#d1b873";
        ctx.fillRect(exit.x - 5, exit.y + 7, 10, 20);
      }
      ctx.restore();
      const doorText = state.level === 3 && state.puzzleSolved
        ? `DOOR ${Math.min(state.doorStage + 1, levels[state.level].doors)} / ${levels[state.level].doors}`
        : unlocked ? "PASSAGE OPEN" : levels[state.level].name.includes("FOREST") ? "HIDDEN PASSAGE" : "SEALED TEMPLE";
      label(exit.x, exit.y + 65, doorText, unlocked ? "#fff0bc" : "#d3c59e");
    } else {
      ctx.save();
      ctx.fillStyle = "rgba(20, 54, 41, .26)";
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y + 18, 41, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#755039";
      roundRect(exit.x - 34, exit.y - 18, 68, 47, 7); ctx.fill();
      ctx.fillStyle = "#bd8a4c";
      roundRect(exit.x - 34, exit.y - 22, 68, 17, 7); ctx.fill();
      ctx.fillStyle = "#d4a660";
      ctx.fillRect(exit.x - 29, exit.y - 10, 58, 3);
      ctx.fillStyle = unlocked ? "#f8d681" : "#97713e";
      roundRect(exit.x - 5, exit.y - 1, 10, 15, 3); ctx.fill();
      ctx.fillStyle = "#4d4934";
      ctx.beginPath(); ctx.arc(exit.x, exit.y + 5, 2, 0, Math.PI * 2); ctx.fill();
      if (unlocked) {
        ctx.strokeStyle = `rgba(255, 221, 136, ${.45 + pulse * .5})`;
        ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(exit.x, exit.y, 47 + pulse * 4, 39 + pulse * 4, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      label(exit.x, exit.y + 42, unlocked ? "TREASURE" : state.level === 2 ? "SEALED CHEST" : "ULTIMATE CHEST", "#fff0bc");
    }
  }

  function drawClues() {
    for (const clue of state.clues) {
      if (clue.found) continue;
      const p = cluePosition(clue);
      const distance = Math.hypot(p.x - state.player.x, p.y - state.player.y);
      const visible = distance < 145;
      const pulse = (Math.sin(state.time * 4 + clue.index) + 1) * .5;
      if (visible) {
        ctx.save();
        ctx.globalAlpha = .25 + pulse * .3;
        ctx.strokeStyle = "#fff1a8";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 12 + pulse * 9, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(p.x, p.y - 3 + Math.sin(state.time * 2.2 + clue.index) * 2);
      ctx.fillStyle = "rgba(28, 60, 40, .23)";
      ctx.beginPath(); ctx.ellipse(0, 8, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (clue.name.toLowerCase().includes("shell") || clue.name.toLowerCase().includes("pearl")) {
        ctx.fillStyle = "#f2ddb0";
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, -.35, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ca9c64"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 4, -.8, 1.5); ctx.stroke();
      } else if (clue.name.toLowerCase().includes("compass") || clue.name.toLowerCase().includes("token")) {
        ctx.fillStyle = clue.name.toLowerCase().includes("token") ? "#c9974e" : "#dcb969";
        ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff0b5"; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(2, 1); ctx.lineTo(-1, 0); ctx.lineTo(-3, 5); ctx.closePath(); ctx.fill();
      } else if (clue.name.toLowerCase().includes("bottle")) {
        ctx.fillStyle = "#acd3a2"; roundRect(-4, -8, 8, 15, 3); ctx.fill();
        ctx.fillStyle = "#e6d9a1"; ctx.fillRect(-3, 0, 6, 4);
      } else {
        ctx.fillStyle = "#e0c58e";
        ctx.beginPath(); ctx.moveTo(-7, -5); ctx.lineTo(4, -7); ctx.lineTo(7, 4); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#a98b5f"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(3, -3); ctx.moveTo(-3, 2); ctx.lineTo(4, 1); ctx.stroke();
      }
      if (visible) {
        ctx.fillStyle = "#fff0c3"; ctx.font = "700 9px 'DM Sans', sans-serif";
        ctx.textAlign = "center"; ctx.fillText("✦", 0, -12);
      }
      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = state.player;
    const moving = keys.has("w") || keys.has("a") || keys.has("s") || keys.has("d") ||
      keys.has("arrowup") || keys.has("arrowdown") || keys.has("arrowleft") || keys.has("arrowright");
    const bob = moving && state.screen === "playing" ? Math.sin(p.walk) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = "rgba(22, 55, 41, .28)";
    ctx.beginPath(); ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (moving) {
      ctx.fillStyle = "#75533e";
      ctx.fillRect(-7, 6, 5, 8 + Math.sin(p.walk) * 1.5);
      ctx.fillRect(2, 6, 5, 8 - Math.sin(p.walk) * 1.5);
    } else {
      ctx.fillStyle = "#75533e"; ctx.fillRect(-6, 6, 4, 7); ctx.fillRect(2, 6, 4, 7);
    }
    ctx.fillStyle = "#d9794f";
    ctx.beginPath(); ctx.ellipse(0, 1, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f0bf88";
    ctx.beginPath(); ctx.ellipse(0, -9, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ca8751";
    ctx.beginPath(); ctx.ellipse(0, -14, 11, 4, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-9, -15, 18, 3);
    ctx.fillStyle = "#4a4435";
    const eyeOffset = p.facing === "left" ? -3 : p.facing === "right" ? 3 : 0;
    ctx.beginPath();
    ctx.arc(eyeOffset - 2.6, -9, 1, 0, Math.PI * 2);
    ctx.arc(eyeOffset + 2.6, -9, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4ca79";
    ctx.fillRect(-2, -1, 4, 5);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const effect of state.effects) {
      if (effect.type !== "collect") continue;
      const progress = 1 - effect.life / effect.maxLife;
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = "#ffe4a0";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(effect.x, effect.y, 10 + progress * 35, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawCompass() {
    ctx.save();
    ctx.globalAlpha = .75;
    ctx.fillStyle = "rgba(9, 48, 51, .42)";
    ctx.beginPath(); ctx.arc(897, 58, 25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(231, 242, 205, .6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(897, 58, 19, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#e6d9ae"; ctx.font = "700 8px 'DM Sans', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("N", 897, 47);
    ctx.fillStyle = "#e8c773";
    ctx.beginPath(); ctx.moveTo(897, 51); ctx.lineTo(901, 62); ctx.lineTo(897, 59); ctx.lineTo(893, 62); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function label(x, y, text, color) {
    ctx.save();
    ctx.font = "700 9px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(27, 49, 41, .64)";
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function roundRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(canvas.width / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
    draw();
  }

  function setSound(on) {
    state.soundOn = on;
    updateSoundButton();
    if (on) {
      startMusic();
      if (state.audio) setMusicTheme(state.level);
    }
    else if (state.audio) {
      state.audio.musicGain.gain.setTargetAtTime(0, state.audio.context.currentTime, .15);
    }
    state.soundPreference = state.soundOn;
    try {
      localStorage.setItem(SOUND_KEY, String(state.soundPreference));
    } catch (error) {
      console.warn("Could not save the Island Mystery sound preference.", error);
      if (!state.soundStorageWarningShown) {
        notify("Sound preference could not be saved in this browser.");
        state.soundStorageWarningShown = true;
      }
    }
  }

  function updateSoundButton() {
    const soundButton = document.getElementById("sound-button");
    soundButton.textContent = state.soundOn ? "♫" : "♪";
    soundButton.setAttribute("aria-label", state.soundOn ? "Turn sound off" : "Turn sound on");
  }

  function setMusicTheme(levelNumber) {
    if (!state.audio) return;
    const [root, fifth] = levels[levelNumber].music;
    const now = state.audio.context.currentTime;
    state.audio.notes[0].frequency.setTargetAtTime(root, now, .8);
    state.audio.notes[1].frequency.setTargetAtTime(fifth, now, .8);
  }

  function startMusic() {
    if (!state.audio) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        notify("Audio is not supported in this browser.");
        state.soundOn = false;
        updateSoundButton();
        return;
      }
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = .025;
      gain.connect(context.destination);
      const first = context.createOscillator();
      const second = context.createOscillator();
      const [root, fifth] = levels[state.level].music;
      first.type = "sine"; first.frequency.value = root;
      second.type = "sine"; second.frequency.value = fifth;
      const secondGain = context.createGain(); secondGain.gain.value = .36;
      first.connect(gain); second.connect(secondGain); secondGain.connect(gain);
      first.start(); second.start();
      state.audio = { context, musicGain: gain, notes: [first, second] };
    }
    state.audio.context.resume().catch((error) => console.warn("Could not resume game audio.", error));
    state.audio.musicGain.gain.setTargetAtTime(.025, state.audio.context.currentTime, .3);
  }

  function showMap() {
    const found = state.clues.filter((clue) => clue.found).length;
    const clueList = state.clues.map((clue) => `${clue.found ? "✓" : "○"} ${clue.name}`).join("<br>");
    const puzzleStatus = levels[state.level].puzzle
      ? `<br><br>Puzzle: ${state.puzzleSolved ? "solved" : "not solved"}`
      : "";
    const timeStatus = levels[state.level].timer
      ? `<br>Time remaining: ${Math.ceil(state.remaining)} seconds`
      : "<br>No countdown";
    showModal("map", {
      kicker: `FIELD MAP · LEVEL 0${state.level}`,
      title: levels[state.level].shortName.toUpperCase(),
      copy: `<div class="map-summary"><strong>Objective:</strong> ${levels[state.level].objective}<br><strong>Clues:</strong> ${found} / ${levels[state.level].total}${puzzleStatus}${timeStatus}<br><strong>Level score:</strong> ${state.levelScore}<br><br>${clueList}</div>`,
      footnote: "Your expedition pauses while the field map is open.",
      buttons: [
        { label: "RETURN TO GAME", action: hideModal },
        { label: "LEVEL SELECT", secondary: true, action: showLevelSelect }
      ]
    });
    const svgNS = "http://www.w3.org/2000/svg";
    const map = document.createElementNS(svgNS, "svg");
    map.setAttribute("viewBox", `0 0 ${WORLD.width} ${WORLD.height}`);
    map.setAttribute("role", "img");
    map.setAttribute("aria-label", `Map of ${levels[state.level].shortName}`);
    const background = document.createElementNS(svgNS, "rect");
    background.setAttribute("width", "960");
    background.setAttribute("height", "600");
    background.setAttribute("fill", levels[state.level].palette[0]);
    map.append(background);
    const route = document.createElementNS(svgNS, "path");
    route.setAttribute("d", "M90 300 C240 220 310 390 470 300 S720 230 870 300");
    route.setAttribute("fill", "none");
    route.setAttribute("stroke", "rgba(224, 222, 177, .42)");
    route.setAttribute("stroke-width", "38");
    route.setAttribute("stroke-linecap", "round");
    map.append(route);
    for (const obstacle of levels[state.level].obstacles) {
      const marker = document.createElementNS(svgNS, "circle");
      marker.setAttribute("cx", String(obstacle.x));
      marker.setAttribute("cy", String(obstacle.y));
      marker.setAttribute("r", String(Math.max(6, obstacle.r * .65)));
      marker.setAttribute("fill", obstacle.type === "trap" ? "#a86751" : "rgba(27, 38, 35, .76)");
      marker.setAttribute("stroke", "rgba(225, 214, 174, .38)");
      marker.setAttribute("stroke-width", "2");
      map.append(marker);
    }
    for (const clue of state.clues) {
      const position = cluePosition(clue);
      const marker = document.createElementNS(svgNS, "circle");
      marker.setAttribute("cx", String(position.x));
      marker.setAttribute("cy", String(position.y));
      marker.setAttribute("r", "11");
      marker.setAttribute("fill", clue.found ? "#b7e5c4" : "#f6c46c");
      marker.setAttribute("stroke", "#173b3b");
      marker.setAttribute("stroke-width", "3");
      map.append(marker);
    }
    for (const platform of state.platforms) {
      const marker = document.createElementNS(svgNS, "rect");
      marker.setAttribute("x", String(platform.x - platform.width / 2));
      marker.setAttribute("y", String(platform.y - 8));
      marker.setAttribute("width", String(platform.width));
      marker.setAttribute("height", "16");
      marker.setAttribute("rx", "4");
      marker.setAttribute("fill", "#b8a27a");
      map.append(marker);
    }
    const exitMarker = document.createElementNS(svgNS, "circle");
    exitMarker.setAttribute("cx", String(levels[state.level].exit.x));
    exitMarker.setAttribute("cy", String(levels[state.level].exit.y));
    exitMarker.setAttribute("r", "17");
    exitMarker.setAttribute("fill", "none");
    exitMarker.setAttribute("stroke", "#f7e5a5");
    exitMarker.setAttribute("stroke-width", "5");
    map.append(exitMarker);
    const playerMarker = document.createElementNS(svgNS, "circle");
    playerMarker.setAttribute("cx", String(state.player.x));
    playerMarker.setAttribute("cy", String(state.player.y));
    playerMarker.setAttribute("r", "13");
    playerMarker.setAttribute("fill", "#e78b62");
    playerMarker.setAttribute("stroke", "#fff4d5");
    playerMarker.setAttribute("stroke-width", "4");
    map.append(playerMarker);
    map.classList.add("field-map");
    modalButtons.insertBefore(map, modalButtons.firstChild);
  }

  function playSound(kind) {
    if (!state.soundOn || !state.audio) return;
    const { context } = state.audio;
    const notes = kind === "collect" ? [660, 880] :
      kind === "unlock" ? [392, 523, 784] :
      kind === "discover" ? [440, 554] :
      kind === "locked" ? [180, 145] : [330, 440, 550];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * .085;
      oscillator.type = kind === "locked" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(.09, start + .018);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .22);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(start); oscillator.stop(start + .24);
    });
  }

  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "tab" && !modalLayer.classList.contains("hidden")) {
      const buttons = modalButtons.querySelectorAll("button:not(:disabled)");
      const firstButton = buttons[0];
      const lastButton = buttons[buttons.length - 1];
      const focusOutsideModal = !modalLayer.contains(document.activeElement);
      if (!firstButton) {
        event.preventDefault();
        modalTitle.focus();
      } else if (event.shiftKey && (document.activeElement === firstButton || focusOutsideModal)) {
        event.preventDefault();
        lastButton.focus();
      } else if (!event.shiftKey && (document.activeElement === lastButton || focusOutsideModal)) {
        event.preventDefault();
        firstButton.focus();
      }
      return;
    }
    if (key === "escape" && state.screen === "paused") {
      hideModal();
      return;
    }
    if (key === "escape" && state.screen === "playing") {
      showModal("paused", {
        kicker: "TAKE A BREATHER",
        title: "EXPEDITION<br><em>PAUSED</em>",
        copy: "The island can wait. Your progress is safe.",
        footnote: "Press Escape again or choose resume to continue.",
        buttons: [
          { label: "RESUME", action: hideModal },
          { label: "HOW TO PLAY", secondary: true, action: () => showInstructions("playing") }
        ]
      });
      return;
    }
    if (state.screen !== "playing") return;
    if ((key === "e" || key === " ") && !event.repeat) {
      if (key === "e") interact();
      else investigate();
    }
    keys.add(key);
  });
  document.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  document.querySelectorAll("#touch-controls [data-key]").forEach((button) => {
    const key = button.dataset.key;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      keys.add(key);
      button.classList.add("pressed");
      button.setPointerCapture(event.pointerId);
    });
    const release = () => {
      keys.delete(key);
      button.classList.remove("pressed");
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });
  document.querySelectorAll("#touch-controls [data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      if (state.screen !== "playing") return;
      if (button.dataset.action === "interact") interact();
      else investigate();
    });
  });
  document.getElementById("pause-button").addEventListener("click", () => {
    if (state.screen === "playing") {
      showModal("paused", {
        kicker: "TAKE A BREATHER",
        title: "EXPEDITION<br><em>PAUSED</em>",
        copy: "The island can wait. Your progress is safe.",
        footnote: "Your expedition timer is paused too.",
        buttons: [{ label: "RESUME", action: hideModal }, { label: "HOW TO PLAY", secondary: true, action: () => showInstructions("playing") }]
      });
    } else if (state.screen === "paused") hideModal();
  });
  document.getElementById("map-button").addEventListener("click", () => {
    if (state.screen === "playing") showMap();
  });
  document.getElementById("restart-button").addEventListener("click", () => {
    if (state.screen === "playing" || state.screen === "paused" || state.screen === "gameOver") {
      showModal("restartConfirm", {
        kicker: "START THIS LEVEL AGAIN?",
        title: "RESTART<br><em>LEVEL</em>",
        copy: "Clues and puzzle progress in this level will reset. Your cumulative score and saved completed levels remain.",
        footnote: "Are you sure you want to restart this expedition?",
        buttons: [
          { label: "YES, RESTART", action: () => beginGame(state.level) },
          { label: "KEEP PLAYING", secondary: true, action: hideModal }
        ]
      });
    } else {
      showLevelSelect();
    }
  });
  document.getElementById("sound-button").addEventListener("click", () => setSound(!state.soundOn));
  window.addEventListener("resize", resizeCanvas);

  function gameLoop(timestamp) {
    const dt = Math.min((timestamp - (state.lastFrame || timestamp)) / 1000, .04);
    state.lastFrame = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  refreshHud();
  resizeCanvas();
  updateSoundButton();
  showStart();
  requestAnimationFrame(gameLoop);
})();
