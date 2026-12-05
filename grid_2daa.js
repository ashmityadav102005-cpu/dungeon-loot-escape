/*
 * grid.js — Dungeon Loot & Treasure Escape
 * Core 10x10 grid engine: player movement, chest prompts & loot state.
 *
 * Member 3 (Frontend: Grid, Movement & Loot State)
 *
 * - Plain vanilla JS, no import/export. Load with <script src="grid.js"></script>
 *   (after levels.js, if levels.js is present).
 * - Exposes a single global: window.DungeonEngine (locked team contract).
 * - No DOM rendering here. ui.js reads getState() and subscribes via onStateChange().
 *
 * Cell codes:  0 = floor, 1 = wall, 2 = chest, 9 = exit
 * Level:  { id, name, maxCapacity, movesLimit, start:{row,col}, grid, chests:[{row,col,item}] }
 * Item:   { id, name, weight, value, type: "WHOLE" | "DIVISIBLE" }
 */
(function (root) {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Constants                                                          */
  /* ------------------------------------------------------------------ */

  var GRID_SIZE = 10;
  var EPS = 1e-6;

  var CELL = Object.freeze({ FLOOR: 0, WALL: 1, CHEST: 2, EXIT: 9 });
  var STATUS = Object.freeze({ PLAYING: "PLAYING", ESCAPED: "ESCAPED", OUT_OF_MOVES: "OUT_OF_MOVES" });
  var ITEM_TYPE = Object.freeze({ WHOLE: "WHOLE", DIVISIBLE: "DIVISIBLE" });
  var ACTIONS = Object.freeze({ SKIP: "SKIP", TAKE_FULL: "TAKE_FULL", SCOOP: "SCOOP" });

  var DIRECTIONS = Object.freeze({
    UP: { dRow: -1, dCol: 0 },
    DOWN: { dRow: 1, dCol: 0 },
    LEFT: { dRow: 0, dCol: -1 },
    RIGHT: { dRow: 0, dCol: 1 }
  });

  var KEY_MAP = {
    ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT",
    w: "UP", s: "DOWN", a: "LEFT", d: "RIGHT",
    W: "UP", S: "DOWN", A: "LEFT", D: "RIGHT"
  };

  /* ------------------------------------------------------------------ */
  /* Built-in fallback level (same schema as levels.js)                 */
  /* ------------------------------------------------------------------ */

  var FALLBACK_LEVEL = {
    id: "fallback-1",
    name: "Training Crypt",
    maxCapacity: 50,
    movesLimit: 40,
    start: { row: 0, col: 0 },
    grid: [
      [0, 0, 0, 1, 0, 0, 0, 0, 2, 0],
      [1, 1, 0, 1, 0, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
      [0, 1, 1, 1, 2, 1, 0, 1, 0, 0],
      [0, 0, 0, 1, 0, 1, 0, 0, 0, 1],
      [1, 1, 0, 1, 0, 1, 1, 1, 0, 0],
      [2, 0, 0, 0, 0, 0, 0, 1, 0, 1],
      [0, 1, 1, 1, 1, 1, 0, 1, 0, 0],
      [0, 0, 0, 0, 2, 1, 0, 0, 0, 1],
      [1, 1, 1, 0, 0, 1, 1, 1, 0, 9]
    ],
    chests: [
      { row: 0, col: 8, item: { id: "gold", name: "Gold Bars", weight: 10, value: 60, type: "WHOLE" } },
      { row: 3, col: 4, item: { id: "silver", name: "Silver Dust", weight: 20, value: 100, type: "DIVISIBLE" } },
      { row: 6, col: 0, item: { id: "ruby", name: "Ruby Crown", weight: 30, value: 120, type: "WHOLE" } },
      { row: 8, col: 4, item: { id: "spice", name: "Saffron Spice", weight: 15, value: 45, type: "DIVISIBLE" } }
    ]
  };

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  function deepClone(obj) {
    return obj == null ? obj : JSON.parse(JSON.stringify(obj));
  }

  // Trim floating-point noise (e.g. 0.30000000000000004 -> 0.3).
  function round(n) {
    return Math.round(n * 1e6) / 1e6;
  }

  function inBounds(row, col) {
    return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
  }

  function warn(msg) {
    if (root.console && typeof root.console.warn === "function") root.console.warn("DungeonEngine: " + msg);
  }

  // Safe even when levels.js was never loaded.
  function getLevelList() {
    var list = root.DUNGEON_LEVELS;
    return Array.isArray(list) && list.length ? list : [];
  }

  // Returns null if valid, otherwise a reason string.
  function levelProblem(level) {
    if (!level || typeof level !== "object") return "level is not an object";
    if (!Array.isArray(level.grid) || level.grid.length !== GRID_SIZE) return "grid must have " + GRID_SIZE + " rows";
    for (var r = 0; r < GRID_SIZE; r++) {
      if (!Array.isArray(level.grid[r]) || level.grid[r].length !== GRID_SIZE) {
        return "grid row " + r + " must have " + GRID_SIZE + " columns";
      }
    }
    if (!level.start || !inBounds(level.start.row, level.start.col)) return "start is missing or out of bounds";
    if (level.grid[level.start.row][level.start.col] === CELL.WALL) return "start is on a wall";
    if (!(level.maxCapacity > 0)) return "maxCapacity must be > 0";
    if (!(level.movesLimit > 0)) return "movesLimit must be > 0";
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Engine state                                                       */
  /* ------------------------------------------------------------------ */

  var listeners = [];
  var pristineLevel = null; // untouched deep copy, used by restart()

  var state = {
    levelId: null,
    levelName: "",
    maxCapacity: 0,
    movesLimit: 0,
    movesLeft: 0,
    currentWeight: 0,
    playerScore: 0,
    collectedItems: [],
    player: { row: 0, col: 0 },
    grid: [],
    chests: [],
    pendingChest: null, // { row, col, item }
    status: STATUS.PLAYING,
    lastEvent: null // extra: { type, message } for HUD toasts
  };

  function remainingCapacity() {
    return round(Math.max(0, state.maxCapacity - state.currentWeight));
  }

  function findChest(row, col) {
    for (var i = 0; i < state.chests.length; i++) {
      if (state.chests[i].row === row && state.chests[i].col === col) return i;
    }
    return -1;
  }

  function setEvent(type, message) {
    state.lastEvent = { type: type, message: message };
  }

  /** Clean snapshot (deep copy — mutating it never affects the engine). */
  function getState() {
    return {
      levelId: state.levelId,
      levelName: state.levelName,
      maxCapacity: state.maxCapacity,
      movesLimit: state.movesLimit,
      movesLeft: state.movesLeft,
      currentWeight: state.currentWeight,
      playerScore: state.playerScore,
      collectedItems: deepClone(state.collectedItems),
      player: { row: state.player.row, col: state.player.col },
      grid: deepClone(state.grid),
      chests: deepClone(state.chests),
      pendingChest: deepClone(state.pendingChest),
      status: state.status,
      // extras (additive, safe to ignore)
      remainingCapacity: remainingCapacity(),
      lastEvent: deepClone(state.lastEvent)
    };
  }

  function notify() {
    var snap = getState();
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](getState()); // each listener gets its own copy
      } catch (err) {
        if (root.console) root.console.error("DungeonEngine listener error:", err);
      }
    }
    return snap;
  }

  // Record an event, notify, and return the fresh state (contract: methods return getState()).
  function finish(type, message) {
    setEvent(type, message);
    return notify();
  }

  // After a chest is resolved, the player may have arrived on their last move.
  function checkOutOfMoves() {
    if (state.status === STATUS.PLAYING && !state.pendingChest && state.movesLeft <= 0) {
      state.status = STATUS.OUT_OF_MOVES;
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * loadLevel(levelIndexOrObj)
   *  - number  -> index into window.DUNGEON_LEVELS
   *  - object  -> a level object
   *  - nothing valid / levels.js missing -> built-in fallback level
   */
  function loadLevel(levelIndexOrObj) {
    var source = null;

    if (levelIndexOrObj && typeof levelIndexOrObj === "object") {
      source = levelIndexOrObj;
    } else {
      var list = getLevelList();
      var index = typeof levelIndexOrObj === "number" ? levelIndexOrObj : 0;
      if (list.length && index >= 0 && index < list.length) {
        source = list[index];
      } else if (list.length) {
        warn("level index " + index + " not found, using built-in fallback level.");
      }
    }

    var problem = source ? levelProblem(source) : "none";
    if (problem) {
      if (source) warn("invalid level (" + problem + "), using built-in fallback level.");
      source = FALLBACK_LEVEL;
    }

    pristineLevel = deepClone(source); // never mutate caller's data
    var lvl = deepClone(pristineLevel);

    state.levelId = lvl.id;
    state.levelName = lvl.name || "";
    state.maxCapacity = lvl.maxCapacity;
    state.movesLimit = lvl.movesLimit;
    state.grid = lvl.grid;
    state.chests = (Array.isArray(lvl.chests) ? lvl.chests : []).filter(function (c) {
      return c && c.item && inBounds(c.row, c.col) && state.grid[c.row][c.col] !== CELL.WALL;
    });

    // Keep grid and chest list in sync: every chest is a 2, stray 2s become floor.
    for (var r = 0; r < GRID_SIZE; r++) {
      for (var c = 0; c < GRID_SIZE; c++) {
        if (state.grid[r][c] === CELL.CHEST && findChest(r, c) === -1) state.grid[r][c] = CELL.FLOOR;
      }
    }
    state.chests.forEach(function (ch) { state.grid[ch.row][ch.col] = CELL.CHEST; });

    state.player = { row: lvl.start.row, col: lvl.start.col };
    state.movesLeft = lvl.movesLimit;
    state.currentWeight = 0;
    state.playerScore = 0;
    state.collectedItems = [];
    state.pendingChest = null;
    state.status = STATUS.PLAYING;

    return finish("LEVEL_LOADED", "Entered " + (state.levelName || "the dungeon") + ".");
  }

  /** Replay the current level from scratch (original data is untouched). */
  function restart() {
    return loadLevel(pristineLevel || undefined);
  }

  // Accepts "UP"/"down"/... or numbers (dRow, dCol) like (-1, 0).
  function resolveDirection(a, b) {
    if (typeof a === "number" && typeof b === "number") {
      for (var name in DIRECTIONS) {
        if (DIRECTIONS[name].dRow === a && DIRECTIONS[name].dCol === b) return name;
      }
      return null;
    }
    var key = String(a || "").toUpperCase();
    return DIRECTIONS[key] ? key : null;
  }

  /**
   * move("UP" | "DOWN" | "LEFT" | "RIGHT")  or  move(dRow, dCol)
   * Returns getState().
   */
  function move(direction, dColArg) {
    if (state.status !== STATUS.PLAYING) return finish("GAME_OVER", "The run is over.");
    if (state.pendingChest) return finish("CHEST_PENDING", "Decide what to do with the chest first.");

    var dirName = resolveDirection(direction, dColArg);
    if (!dirName) return finish("INVALID_DIRECTION", "Unknown direction.");
    var dir = DIRECTIONS[dirName];

    var nextRow = state.player.row + dir.dRow;
    var nextCol = state.player.col + dir.dCol;

    if (!inBounds(nextRow, nextCol)) return finish("OUT_OF_BOUNDS", "You can't leave the dungeon that way.");
    if (state.grid[nextRow][nextCol] === CELL.WALL) return finish("BLOCKED_WALL", "A wall blocks your path.");

    state.player = { row: nextRow, col: nextCol };
    state.movesLeft -= 1;

    var cell = state.grid[nextRow][nextCol];

    if (cell === CELL.CHEST) {
      var ci = findChest(nextRow, nextCol);
      if (ci !== -1) {
        var chest = state.chests[ci];
        state.pendingChest = { row: chest.row, col: chest.col, item: deepClone(chest.item) };
        return finish("CHEST_FOUND", "You found " + chest.item.name + "!");
      }
    } else if (cell === CELL.EXIT) {
      state.status = STATUS.ESCAPED;
      return finish("ESCAPED", "You escaped with " + state.playerScore + " worth of loot!");
    }

    if (state.movesLeft <= 0) {
      state.status = STATUS.OUT_OF_MOVES;
      return finish("OUT_OF_MOVES", "Out of moves! The dungeon claims you.");
    }

    return finish("MOVED", "Moved " + dirName + ".");
  }

  /**
   * resolveChest("SKIP" | "TAKE_FULL" | "SCOOP", scoopWeight = 0)
   * Returns getState(). On an invalid choice the chest prompt stays open.
   */
  function resolveChest(action, scoopWeight) {
    if (scoopWeight === undefined) scoopWeight = 0;
    if (state.status !== STATUS.PLAYING) return finish("GAME_OVER", "The run is over.");
    if (!state.pendingChest) return finish("NO_PENDING_CHEST", "There is no chest to open.");

    var pc = state.pendingChest;
    var ci = findChest(pc.row, pc.col);
    if (ci === -1) {
      state.pendingChest = null;
      return finish("CHEST_MISSING", "That chest is already empty.");
    }

    var chest = state.chests[ci];
    var item = chest.item;
    var cap = remainingCapacity();
    var act = String(action || "").toUpperCase();
    var type, message;

    if (act === ACTIONS.SKIP) {
      state.pendingChest = null; // chest stays on grid (2) and can be revisited
      type = "CHEST_SKIPPED";
      message = "You left " + item.name + " behind.";

    } else if (act === ACTIONS.TAKE_FULL) {
      if (item.weight > cap + EPS) {
        return finish("OVER_CAPACITY", "Too heavy! " + item.name + " weighs " + item.weight +
          " but only " + cap + " capacity is left.");
      }
      var takenWeight = item.weight;
      var takenValue = item.value;
      state.currentWeight = round(state.currentWeight + takenWeight);
      state.playerScore = round(state.playerScore + takenValue);
      state.collectedItems.push(Object.assign(deepClone(item), {
        fraction: 1, takenWeight: takenWeight, takenValue: takenValue
      }));
      state.grid[chest.row][chest.col] = CELL.FLOOR;
      state.chests.splice(ci, 1);
      state.pendingChest = null;
      type = "ITEM_TAKEN";
      message = "Took " + item.name + " (+" + takenValue + ").";

    } else if (act === ACTIONS.SCOOP) {
      if (item.type !== ITEM_TYPE.DIVISIBLE) {
        return finish("NOT_DIVISIBLE", item.name + " can't be split — take it whole or skip it.");
      }
      var maxScoop = Math.min(item.weight, cap);
      var w = Number(scoopWeight);
      if (!isFinite(w) || w <= 0 || maxScoop <= 0) {
        return finish("INVALID_SCOOP", "Scoop must be more than 0 and at most " + round(maxScoop) + ".");
      }
      w = Math.min(w, maxScoop); // clamp to what fits

      var fraction = w / item.weight;
      var scoopValue = item.value * fraction;
      var remaining = item.weight - w;

      state.currentWeight = round(state.currentWeight + w);
      state.playerScore = round(state.playerScore + scoopValue);
      state.collectedItems.push(Object.assign(deepClone(item), {
        fraction: round(fraction), takenWeight: round(w), takenValue: round(scoopValue)
      }));

      if (remaining <= EPS) {
        state.grid[chest.row][chest.col] = CELL.FLOOR;
        state.chests.splice(ci, 1);
      } else {
        item.weight = round(remaining);
        item.value = round(item.value - scoopValue); // value/weight ratio unchanged
      }
      state.pendingChest = null;
      type = "ITEM_SCOOPED";
      message = "Scooped " + round(w) + " of " + item.name + " (+" + round(scoopValue) + ")" +
        (remaining <= EPS ? "." : ", " + item.weight + " left in the chest.");

    } else {
      return finish("INVALID_ACTION", "Unknown chest action: " + action);
    }

    if (checkOutOfMoves()) {
      return finish("OUT_OF_MOVES", message + " But you're out of moves!");
    }
    return finish(type, message);
  }

  /** Subscribe to state changes. Returns an unsubscribe function. */
  function onStateChange(callback) {
    if (typeof callback !== "function") return function () {};
    listeners.push(callback);
    return function unsubscribe() {
      var i = listeners.indexOf(callback);
      if (i !== -1) listeners.splice(i, 1);
    };
  }

  /* ------------------------------------------------------------------ */
  /* Keyboard (Arrow keys + WASD)                                       */
  /* ------------------------------------------------------------------ */

  function handleKeydown(e) {
    var dirName = KEY_MAP[e.key];
    if (!dirName) return;
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (state.status !== STATUS.PLAYING || state.pendingChest) return;
    if (e.key.indexOf("Arrow") === 0) e.preventDefault(); // stop page scroll
    move(dirName);
  }

  if (typeof root.addEventListener === "function") {
    root.addEventListener("keydown", handleKeydown);
  }

  /* ------------------------------------------------------------------ */
  /* Export                                                             */
  /* ------------------------------------------------------------------ */

  root.DungeonEngine = {
    // locked contract
    loadLevel: loadLevel,
    move: move,
    resolveChest: resolveChest,
    getState: getState,
    onStateChange: onStateChange,

    // optional extras
    restart: restart,
    getRemainingCapacity: remainingCapacity,
    getLevelCount: function () { return getLevelList().length || 1; },
    getOriginalLevel: function () { return deepClone(pristineLevel); }, // for greedy vs player comparison
    GRID_SIZE: GRID_SIZE,
    CELL: CELL,
    STATUS: STATUS,
    ACTIONS: ACTIONS,
    FALLBACK_LEVEL: deepClone(FALLBACK_LEVEL)
  };

  // Load something immediately so getState() is never empty.
  loadLevel(0);
})(typeof window !== "undefined" ? window : globalThis);
