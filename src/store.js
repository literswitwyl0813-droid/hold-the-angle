/*!
 * Hold the Angle — store.js
 * Local-only persistence. localStorage if it works, memory if it does not
 * (private windows, locked-down kiosk profiles). Nothing leaves the machine.
 */
(function (global) {
  "use strict";

  var HTA = global.HTA || (global.HTA = {});

  var K_BOARD = "hta.leaderboard.v1";
  var K_SETTINGS = "hta.settings.v1";
  var K_INITIALS = "hta.initials.v1";
  var BOARD_SIZE = 10;

  var memory = {};
  var usingMemory = false;

  function readRaw(key) {
    try {
      if (!usingMemory && global.localStorage) {
        return global.localStorage.getItem(key);
      }
    } catch (e) {
      usingMemory = true;
    }
    return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
  }

  function writeRaw(key, value) {
    try {
      if (!usingMemory && global.localStorage) {
        global.localStorage.setItem(key, value);
        return true;
      }
    } catch (e) {
      usingMemory = true;
    }
    memory[key] = value;
    return false;
  }

  function readJSON(key, fallback) {
    var raw = readRaw(key);
    if (!raw) { return fallback; }
    try {
      var val = JSON.parse(raw);
      return (val === null || val === undefined) ? fallback : val;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    try {
      return writeRaw(key, JSON.stringify(val));
    } catch (e) {
      return false;
    }
  }

  function cleanEntry(e) {
    if (!e || typeof e !== "object") { return null; }
    var score = Math.round(Number(e.score));
    if (!isFinite(score)) { return null; }
    return {
      id: typeof e.id === "string" ? e.id.slice(0, 24) : ("e" + Math.random().toString(36).slice(2, 9)),
      score: score,
      initials: String(e.initials || "AAA").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "AAA",
      placement: isFinite(Number(e.placement)) ? Math.round(Number(e.placement) * 10) / 10 : null,
      reaction: isFinite(Number(e.reaction)) ? Math.round(Number(e.reaction)) : null,
      discipline: isFinite(Number(e.discipline)) ? Math.round(Number(e.discipline)) : 0,
      at: isFinite(Number(e.at)) ? Number(e.at) : Date.now()
    };
  }

  var Store = {
    available: function () {
      readRaw(K_SETTINGS);
      return !usingMemory;
    },

    /* ------------------------------ settings ------------------------------ */

    loadSettings: function () {
      var s = readJSON(K_SETTINGS, {});
      return { muted: !!s.muted };
    },

    saveSettings: function (s) {
      writeJSON(K_SETTINGS, { muted: !!s.muted });
    },

    /* ------------------------------ initials ------------------------------ */

    loadInitials: function () {
      var v = readRaw(K_INITIALS);
      if (!v) { return ""; }
      var t = String(v).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
      return t;
    },

    saveInitials: function (t) {
      var clean = String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
      if (clean) { writeRaw(K_INITIALS, clean); }
    },

    /* ----------------------------- leaderboard ---------------------------- */

    loadBoard: function () {
      var raw = readJSON(K_BOARD, []);
      if (!raw || typeof raw.length !== "number") { return []; }
      var out = [];
      for (var i = 0; i < raw.length; i++) {
        var e = cleanEntry(raw[i]);
        if (e) { out.push(e); }
      }
      out.sort(function (a, b) { return b.score - a.score; });
      return out.slice(0, BOARD_SIZE);
    },

    saveBoard: function (board) {
      return writeJSON(K_BOARD, board.slice(0, BOARD_SIZE));
    },

    /* Insert a run, keep the top ten, report where it landed. */
    submit: function (run) {
      var board = this.loadBoard();
      var entry = cleanEntry(run);
      if (!entry) { return { rank: 0, board: board, isBest: false, entry: null }; }
      var prevBest = board.length ? board[0].score : 0;
      board.push(entry);
      board.sort(function (a, b) {
        if (b.score !== a.score) { return b.score - a.score; }
        return a.at - b.at;
      });
      var trimmed = board.slice(0, BOARD_SIZE);
      var rank = 0;
      for (var i = 0; i < trimmed.length; i++) {
        if (trimmed[i].id === entry.id) { rank = i + 1; break; }
      }
      this.saveBoard(trimmed);
      return {
        rank: rank,
        board: trimmed,
        isBest: entry.score > 0 && entry.score >= prevBest && rank === 1,
        entry: rank > 0 ? entry : null
      };
    },

    /* Rename an entry that already exists (initials edited on the card). */
    rename: function (id, initials) {
      var board = this.loadBoard();
      var changed = false;
      for (var i = 0; i < board.length; i++) {
        if (board[i].id === id) {
          board[i].initials = String(initials || "AAA").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "AAA";
          changed = true;
          break;
        }
      }
      if (changed) { this.saveBoard(board); }
      return board;
    },

    best: function () {
      var b = this.loadBoard();
      return b.length ? b[0].score : 0;
    },

    clear: function () {
      try {
        if (global.localStorage) {
          global.localStorage.removeItem(K_BOARD);
          global.localStorage.removeItem(K_SETTINGS);
          global.localStorage.removeItem(K_INITIALS);
        }
      } catch (e) { /* ignore */ }
      memory = {};
    }
  };

  HTA.Store = Store;
})(typeof window !== "undefined" ? window : this);
