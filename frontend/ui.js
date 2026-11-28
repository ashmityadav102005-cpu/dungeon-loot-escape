(function () {
  "use strict";

  /* ---------- Built-in sample levels (used only if window.DUNGEON_LEVELS is missing) ---------- */
  var SAMPLE_GRID = [
    [1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,1,0,0,0,2,1],
    [1,0,1,0,1,0,1,1,0,1],
    [1,0,1,0,0,0,0,1,0,1],
    [1,2,1,1,1,1,0,1,0,1],
    [1,0,0,0,0,1,0,0,0,1],
    [1,1,1,1,0,1,1,1,0,1],
    [1,2,0,0,0,0,0,1,0,1],
    [1,0,1,1,1,1,0,0,2,1],
    [1,1,1,1,1,1,1,1,9,1]
  ];
  var SAMPLE_LEVELS = [
    { id: 1, name: "Crypt of Whole Things", maxCapacity: 15, movesLimit: 40, start: { row: 1, col: 1 }, grid: SAMPLE_GRID,
      chests: [
        { row: 1, col: 8, item: { id: "a", name: "Ruby", weight: 5, value: 50, type: "WHOLE" } },
        { row: 4, col: 1, item: { id: "b", name: "Gold Idol", weight: 10, value: 60, type: "WHOLE" } },
        { row: 7, col: 1, item: { id: "c", name: "Silver Bar", weight: 6, value: 30, type: "WHOLE" } },
        { row: 8, col: 8, item: { id: "d", name: "Gold Dust", weight: 8, value: 40, type: "DIVISIBLE" } }
      ] },
    { id: 2, name: "Vault of Dust", maxCapacity: 12, movesLimit: 34, start: { row: 1, col: 1 }, grid: SAMPLE_GRID,
      chests: [
        { row: 1, col: 8, item: { id: "e", name: "Spice Sack", weight: 9, value: 45, type: "DIVISIBLE" } },
        { row: 4, col: 1, item: { id: "f", name: "Crown", weight: 7, value: 70, type: "WHOLE" } },
        { row: 7, col: 1, item: { id: "g", name: "Emerald", weight: 5, value: 55, type: "WHOLE" } },
        { row: 8, col: 8, item: { id: "h", name: "Mithril Dust", weight: 6, value: 48, type: "DIVISIBLE" } }
      ] }
  ];

  var levels = (Array.isArray(window.DUNGEON_LEVELS) && window.DUNGEON_LEVELS.length) ? window.DUNGEON_LEVELS : SAMPLE_LEVELS;

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function r2(n) { return Math.round(n * 100) / 100; }
  function fmt(n) { return String(r2(n)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(v, d) { return typeof v === "number" && isFinite(v) ? v : d; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var DIRS = { UP: [-1, 0], DOWN: [1, 0], LEFT: [0, -1], RIGHT: [0, 1] };
  function toDir(a, b) {
    if (typeof a === "string") { var s = a.toUpperCase(); return DIRS[s] ? s : null; }
    for (var k in DIRS) if (DIRS[k][0] === a && DIRS[k][1] === b) return k;
    return null;
  }

  /* S mirrors the engine state (or the fallback state). Everything is painted from S. */
  var S = { idx: 0, level: null, name: "", cap: 0, grid: [], pos: { row: 0, col: 0 }, movesLeft: 0,
            weight: 0, score: 0, items: [], pending: null, status: "PLAYING",
            over: false, useEngine: false, shownKey: null, listening: false };

  /* ---------- DungeonEngine adapter (locked contract) ---------- */
  function engine() {
    var E = window.DungeonEngine;
    return E && typeof E.loadLevel === "function" && typeof E.move === "function" &&
           typeof E.resolveChest === "function" && typeof E.getState === "function" ? E : null;
  }
  var EPS = 1e-6;
  function typeOf(t) { return String(t == null ? "" : t).trim().toUpperCase(); }
  function isDivisible(it) { return !!it && typeOf(it.type) === "DIVISIBLE"; }
  function normItem(x) {
    x = x || {};
    var base = x.item || {};
    return {
      name: x.name || base.name || "Item",
      type: x.type || base.type || "WHOLE",
      weight: num(x.takenWeight, num(x.weightTaken, num(x.weight, 0))),
      score: num(x.takenValue, num(x.scoreEarned, num(x.score, num(x.valueEarned, 0))))
    };
  }
  function readEngine() {
    var st = engine().getState();
    if (!st || !st.player || typeof st.player.row !== "number" || typeof st.player.col !== "number" || !Array.isArray(st.grid)) {
      throw new Error("Unsupported DungeonEngine state");
    }
    S.grid = st.grid;
    S.pos = { row: st.player.row, col: st.player.col };
    S.movesLeft = num(st.movesLeft, 0);
    S.weight = num(st.currentWeight, 0);
    S.score = num(st.playerScore, 0);
    S.items = Array.isArray(st.collectedItems) ? st.collectedItems.map(normItem) : [];
    S.pending = st.pendingChest || null;
    S.status = st.status || "PLAYING";
    S.cap = num(st.maxCapacity, S.level.maxCapacity);
    S.name = st.levelName || S.level.name;
  }

  /* ---------- standalone fallback (mirrors the engine's behaviour) ---------- */
  function fbReset() {
    var L = S.level;
    S.grid = clone(L.grid);
    S.pos = { row: L.start.row, col: L.start.col };
    S.movesLeft = L.movesLimit; S.weight = 0; S.score = 0; S.items = [];
    S.pending = null; S.status = "PLAYING"; S.cap = L.maxCapacity; S.name = L.name;
    S.chests = clone(L.chests || []);
  }
  function fbFinishCheck() {
    if (S.pending || S.status !== "PLAYING") return;
    if (S.grid[S.pos.row][S.pos.col] === 9) S.status = "ESCAPED";
    else if (S.movesLeft <= 0) S.status = "OUT_OF_MOVES";
  }
  function fbMove(dir) {
    if (S.status !== "PLAYING" || S.pending) return;
    var d = DIRS[dir], nr = S.pos.row + d[0], nc = S.pos.col + d[1];
    if (nr < 0 || nc < 0 || nr > 9 || nc > 9 || S.grid[nr][nc] === 1) return;
    S.pos = { row: nr, col: nc }; S.movesLeft -= 1;
    if (S.grid[nr][nc] === 2) {
      var ch = (S.chests || []).filter(function (c) { return c.row === nr && c.col === nc; })[0];
      if (ch) S.pending = { row: ch.row, col: ch.col, item: ch.item };
    }
    fbFinishCheck();
  }
  function fbTake(p, amt) {
    var it = p.item, fraction = amt / it.weight, val = it.value * fraction;
    S.weight = r2(S.weight + amt);
    S.score = r2(S.score + val);
    S.items.push(Object.assign({}, it, { fraction: fraction, takenWeight: r2(amt), takenValue: r2(val) }));
    if (it.weight - amt <= EPS) {                       /* chest emptied */
      S.grid[p.row][p.col] = 0;
      S.chests = S.chests.filter(function (c) { return !(c.row === p.row && c.col === p.col); });
    } else {                                            /* leave the remainder in the chest */
      it.weight = r2(it.weight - amt);
      it.value = r2(it.value - val);
    }
  }
  function fbResolve(action, w) {
    var p = S.pending;
    if (!p) return;
    var it = p.item, rem = Math.max(0, S.cap - S.weight);
    if (action === "TAKE_FULL") {
      if (it.weight > rem + EPS) return;
      fbTake(p, it.weight);
    } else if (action === "SCOOP") {
      if (!isDivisible(it) || !(w > 0) || w > Math.min(it.weight, rem) + EPS) return;
      fbTake(p, Math.min(w, it.weight, rem));
    }
    S.pending = null;
    fbFinishCheck();
  }

  /* ---------- game flow ---------- */
  function loadLevel(i) {
    S.idx = i; S.level = levels[i];
    S.over = false; S.shownKey = null; S.useEngine = false;
    $("endOverlay").hidden = true;
    $("chestPanel").hidden = true;
    $("levelSelect").value = String(i);
    var E = engine();
    if (E) {
      try {
        E.loadLevel(Array.isArray(window.DUNGEON_LEVELS) && window.DUNGEON_LEVELS.length ? i : clone(S.level));
        S.useEngine = true;
        hookEngine(E);
        readEngine();
      } catch (e) { S.useEngine = false; }
    }
    if (!S.useEngine) fbReset();
    paint();
  }
  function hookEngine(E) {
    if (S.listening || typeof E.onStateChange !== "function") return;
    S.listening = true;
    E.onStateChange(function () {
      if (!S.useEngine || !S.level) return;
      try { readEngine(); paint(); } catch (e) { /* ignore until next explicit refresh */ }
    });
  }
  function engineFailed() { S.useEngine = false; loadLevel(S.idx); }

  function act(action, w) {
    if (S.over || !S.pending) return;
    if (S.useEngine) {
      try { engine().resolveChest(action, w || 0); readEngine(); } catch (e) { return engineFailed(); }
    } else fbResolve(action, w || 0);
    paint();
  }
  function tryMove(a, b) {
    if (S.over || !S.level) return;
    var dir = toDir(a, b);
    if (!dir) return;
    if (S.pending) { act("SKIP"); if (S.over || S.status !== "PLAYING") return; }   /* walking away skips the chest */
    if (S.useEngine) {
      try { engine().move(dir); readEngine(); } catch (e) { return engineFailed(); }
    } else fbMove(dir);
    paint();
  }

  /* ---------- chest panel ---------- */
  function room() { return Math.max(0, r2(S.cap - S.weight)); }
  function pendingType(p) {
    if (p.item && p.item.type) return p.item.type;
    var ch = ((S.level && S.level.chests) || []).filter(function (c) { return c.row === p.row && c.col === p.col; })[0];
    return ch && ch.item ? ch.item.type : "WHOLE";
  }
  function maxScoop() {
    if (!S.pending) return 0;
    return Math.max(0, Math.min(S.pending.item.weight, S.cap - S.weight));
  }
  function syncChestPanel() {
    if (!S.pending || !S.pending.item) { S.shownKey = null; $("chestPanel").hidden = true; return; }
    var it = S.pending.item, rem = Math.max(0, r2(S.cap - S.weight));
    var key = [S.pending.row, S.pending.col, rem, it.weight].join(",");
    if (key === S.shownKey && !$("chestPanel").hidden) return;
    S.shownKey = key;
    var divisible = typeOf(pendingType(S.pending)) === "DIVISIBLE";
    $("cName").textContent = it.name;
    $("cType").textContent = divisible ? "DIVISIBLE (can scoop)" : "WHOLE (all or nothing)";
    $("cWeight").textContent = fmt(it.weight) + " kg";
    $("cValue").textContent = fmt(it.value) + " pts";
    $("cRoom").textContent = fmt(rem) + " kg";
    $("takeBtn").disabled = it.weight > rem + EPS;
    var mx = maxScoop(), canScoop = divisible && rem > EPS && mx > EPS;
    $("scoopBox").hidden = !canScoop;
    if (canScoop) {
      var inp = $("scoopInput");
      inp.min = String(Math.min(0.1, r2(mx) || mx));
      inp.max = String(r2(mx) || mx);
      inp.step = "0.5";
      inp.value = String(r2(mx) || mx);
      $("scoopMax").textContent = fmt(mx) + " kg";
      updateScoop();
    }
    $("cNote").textContent = it.weight > rem + EPS
      ? (divisible ? "Too heavy to take whole. Scoop part of it instead." : "Too heavy for your backpack. Skip it or free up room.")
      : (!divisible ? "This item is WHOLE (type: " + typeOf(pendingType(S.pending)) + "), so it can only be taken in full." : "");
    $("chestPanel").hidden = false;
  }
  function updateScoop() {
    if (!S.pending) return;
    var amt = parseFloat($("scoopInput").value), it = S.pending.item;
    $("scoopVal").textContent = amt > 0 ? "Worth about " + fmt(it.value * (Math.min(amt, it.weight) / it.weight)) + " pts" : "";
  }
  function takeFull() { act("TAKE_FULL"); }
  function scoop(useMax) {
    if (!S.pending || $("scoopBox").hidden) return;
    var mx = maxScoop(), w = useMax ? mx : parseFloat($("scoopInput").value);
    if (!(w > 0)) { $("cNote").textContent = "Enter a scoop amount greater than 0."; return; }
    if (w > mx) w = mx;                                  /* clamp to what fits */
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    act("SCOOP", w);
  }
  function skip() { act("SKIP"); }

  /* ---------- rendering ---------- */
  function paint() {
    render();
    syncChestPanel();
    if (S.status !== "PLAYING" && !S.pending) endRun();
  }
  function render() {
    var g = $("grid");
    g.textContent = "";
    for (var r = 0; r < 10; r++) {
      for (var c = 0; c < 10; c++) {
        var v = S.grid[r] ? S.grid[r][c] : 0, cell = el("div", "cell");
        cell.setAttribute("role", "gridcell");
        if (v === 1) cell.classList.add("t-wall");
        else if (v === 2) { cell.classList.add("t-chest"); cell.textContent = "C"; }
        else if (v === 9) { cell.classList.add("t-exit"); cell.textContent = "E"; }
        else cell.classList.add("t-floor");
        if (r === S.pos.row && c === S.pos.col) cell.classList.add("t-player-on");
        g.appendChild(cell);
      }
    }
    var pct = S.cap > 0 ? Math.min(100, (S.weight / S.cap) * 100) : 0;
    $("hudLevel").textContent = S.name;
    $("hudMoves").textContent = Math.max(0, S.movesLeft);
    $("hudScore").textContent = fmt(S.score);
    $("hudWeight").textContent = fmt(S.weight) + " / " + fmt(S.cap) + " kg";
    $("meterFill").style.width = pct + "%";
    $("meterFill").className = pct >= 100 ? "full" : "";
    $("meter").setAttribute("aria-valuenow", String(Math.round(pct)));
    var ul = $("hudItems");
    ul.textContent = "";
    if (!S.items.length) ul.appendChild(el("li", "empty", "Nothing collected yet. Find a chest (C)."));
    S.items.forEach(function (raw) {
      var x = normItem(raw), li = el("li");
      li.appendChild(el("b", null, x.name));
      li.appendChild(el("span", "tag", x.type));
      li.appendChild(el("div", null, fmt(x.weight) + " kg taken, +" + fmt(x.score) + " pts"));
      ul.appendChild(li);
    });
  }

  /* ---------- end-of-run comparison ---------- */
  function endRun() {
    if (S.over) return;
    S.over = true;
    var reason = S.status === "ESCAPED" ? "You reached the exit." : "You ran out of moves.";
    var allItems = (S.level.chests || []).map(function (c) { return c.item; });
    var cap = S.cap || S.level.maxCapacity, greedy = null, dp = null;
    try { if (typeof window.solveGreedy === "function") greedy = window.solveGreedy(allItems, cap); } catch (e) { greedy = null; }
    try { if (typeof window.solveDP === "function") dp = window.solveDP(allItems, cap); } catch (e) { dp = null; }

    $("endReason").textContent = reason;
    $("rPlayer").textContent = fmt(S.score);
    $("rPlayerItems").textContent = S.items.length
      ? S.items.map(function (x) { return x.name + " (" + fmt(x.weight) + " kg)"; }).join(", ")
      : "No items collected";

    var gScore = greedy && typeof greedy.score === "number" ? greedy.score : null;
    var dScore = dp && typeof dp.maxScore === "number" ? dp.maxScore : null;
    $("rGreedy").textContent = gScore != null ? fmt(gScore) : "N/A";
    $("rGreedyNote").textContent = gScore != null
      ? (greedy.pickedItems ? greedy.pickedItems.length + " items picked. " : "") + (greedy.spaceComplexity ? "Space " + greedy.spaceComplexity : "")
      : "Greedy solver (greedy.js) is not loaded yet.";
    $("rDP").textContent = dScore != null ? fmt(dScore) : "N/A";
    $("rDPNote").textContent = dScore != null
      ? (dp.selectedItems ? dp.selectedItems.length + " items selected. " : "") + (dp.spaceComplexity ? "Space " + dp.spaceComplexity : "")
      : "DP solver (dp.js) is not loaded yet.";

    var v = $("rVerdict");
    if (dScore != null) {
      var diff = r2(dScore - S.score);
      v.textContent = diff <= 0 ? "You matched the optimal score. Well played."
        : "You were " + fmt(diff) + " pts short of the optimum (" + Math.round((S.score / (dScore || 1)) * 100) + "% of optimal).";
    } else v.textContent = "Load dp.js to see how close you were to the optimum.";

    $("endNext").disabled = levels.length < 2;
    $("endOverlay").hidden = false;
    $("endNext").focus();
  }

  /* ---------- wiring ---------- */
  function init() {
    var sel = $("levelSelect");
    levels.forEach(function (lv, i) {
      var o = document.createElement("option");
      o.value = String(i); o.textContent = lv.id + ". " + lv.name;
      sel.appendChild(o);
    });
    sel.addEventListener("change", function () { loadLevel(parseInt(sel.value, 10) || 0); sel.blur(); });
    $("restartBtn").addEventListener("click", function () { loadLevel(S.idx); this.blur(); });
    $("endRestart").addEventListener("click", function () { loadLevel(S.idx); });
    $("endNext").addEventListener("click", function () { loadLevel((S.idx + 1) % levels.length); });
    $("takeBtn").addEventListener("click", takeFull);
    $("scoopBtn").addEventListener("click", function () { scoop(false); });
    $("scoopMaxBtn").addEventListener("click", function () { scoop(true); });
    $("skipBtn").addEventListener("click", skip);
    $("scoopInput").addEventListener("input", updateScoop);
    $("scoopInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); scoop(false); }
      else if (e.key === "Escape") this.blur();
    });

    var keys = { ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT",
                 w: "UP", s: "DOWN", a: "LEFT", d: "RIGHT" };
    document.addEventListener("keydown", function (e) {
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key, d = keys[k];
      if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = e.target && e.target.tagName;
      if (tag === "SELECT" || tag === "INPUT") return;
      e.preventDefault();
      tryMove(d);
    });
    loadLevel(0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
