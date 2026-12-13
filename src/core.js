/*!
 * Hold the Angle — core.js
 * Math, colour palette and text helpers.
 * No dependencies, no globals beyond window.HTA.
 */
(function (global) {
  "use strict";

  var HTA = global.HTA || (global.HTA = {});
  var DEG = 180 / Math.PI;
  var RAD = Math.PI / 180;

  var M = {
    VERSION: "1.0.0",
    DEG: DEG,
    RAD: RAD,

    clamp: function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); },
    sat: function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    inv: function (a, b, v) { return a === b ? 0 : (v - a) / (b - a); },

    smooth: function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return 1 - Math.pow(1 - t, 3); },
    easeIn: function (t) { t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * t; },
    easeInOut: function (t) {
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    },
    easeOutBack: function (t) {
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },

    rand: function (lo, hi) { return lo + Math.random() * (hi - lo); },
    randInt: function (lo, hi) { return Math.floor(lo + Math.random() * (hi - lo + 1)); },
    pick: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    chance: function (p) { return Math.random() < p; },
    sign: function (v) { return v < 0 ? -1 : 1; },

    /* Focal length in pixels for a horizontal field of view. */
    focal: function (viewW, hfovDeg) { return (viewW / 2) / Math.tan(hfovDeg * RAD / 2); },

    /* Pixel radius that subtends `deg` degrees at focal length f. */
    degToPx: function (deg, f) { return f * Math.tan(deg * RAD); },

    /* ------------------------------------------------------------------
     * The scoring primitive.
     *
     * Angular separation, in degrees, between the two camera rays that
     * pass through screen points A and B. A pinhole camera of focal
     * length f and principal point (cx, cy) turns every screen point
     * into a unit direction; the error is the angle between two of them.
     *
     * Because the result is an angle, holding a target four degrees wide
     * is equally hard whether that target stands three metres or eight
     * metres away. Comparing raw pixel distance would make far targets
     * quietly easier, which is exactly the bug this function exists to
     * prevent.
     * ------------------------------------------------------------------ */
    aimError: function (ax, ay, bx, by, cx, cy, f) {
      var aX = (ax - cx) / f, aY = -(ay - cy) / f;
      var bX = (bx - cx) / f, bY = -(by - cy) / f;
      var la = Math.sqrt(aX * aX + aY * aY + 1);
      var lb = Math.sqrt(bX * bX + bY * bY + 1);
      var dot = (aX * bX + aY * bY + 1) / (la * lb);
      return Math.acos(M.clamp(dot, -1, 1)) * DEG;
    },

    /* Yaw / pitch, in degrees, of a screen point off the camera axis. */
    yawOf: function (px, cx, f) { return Math.atan((px - cx) / f) * DEG; },
    pitchOf: function (py, cy, f) { return Math.atan(-(py - cy) / f) * DEG; },

    /* How far, in pixels, you can move away from `ideal` along the line
       toward `from` before the angular error reaches `deg`. Used to draw a
       hit ring that is true on screen even when the corner is off-axis
       (a plain circle around an off-centre point is not 4° in every
       direction). */
    errorRadius: function (fromX, fromY, idealX, idealY, cx, cy, f, deg) {
      var dx = fromX - idealX, dy = fromY - idealY;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len < 1e-6) { dx = 1; dy = 0; len = 1; }
      dx /= len; dy /= len;
      var cost = function (r) {
        return M.aimError(idealX + dx * r, idealY + dy * r, idealX, idealY, cx, cy, f);
      };
      var lo = 0, hi = 40, guard = 0;
      while (cost(hi) < deg && guard++ < 20 && hi < 4000) { hi *= 1.8; }
      for (var i = 0; i < 26; i++) {
        var mid = (lo + hi) / 2;
        if (cost(mid) < deg) { lo = mid; } else { hi = mid; }
      }
      return (lo + hi) / 2;
    },

    /* Euclidean pixel distance, used only for on-screen hit tests. */
    dist: function (ax, ay, bx, by) {
      var dx = ax - bx, dy = ay - by;
      return Math.sqrt(dx * dx + dy * dy);
    },

    /* 1234 -> "1,234" */
    fmt: function (n) {
      var s = String(Math.round(n));
      var out = "", count = 0, i;
      for (i = s.length - 1; i >= 0; i--) {
        out = s.charAt(i) + out;
        count++;
        if (count % 3 === 0 && i > 0 && s.charAt(i - 1) !== "-") { out = "," + out; }
      }
      return out;
    },

    fmt1: function (n) { return (Math.round(n * 10) / 10).toFixed(1); },

    /* seconds -> "1:30" */
    clock: function (sec) {
      var s = Math.max(0, Math.ceil(sec));
      var m = Math.floor(s / 60);
      var r = s % 60;
      return m + ":" + (r < 10 ? "0" + r : String(r));
    },

    /* Letter-spaced text, drawn glyph by glyph so it looks identical in
       every browser (ctx.letterSpacing is not universal). Short labels only. */
    tracked: function (ctx, text, x, y, spacing, align) {
      var i, w = 0, glyphW = [], ch;
      for (i = 0; i < text.length; i++) {
        glyphW[i] = ctx.measureText(text.charAt(i)).width;
        w += glyphW[i] + (i < text.length - 1 ? spacing : 0);
      }
      var start = x;
      if (align === "center") { start = x - w / 2; }
      else if (align === "right") { start = x - w; }
      var prev = ctx.textAlign;
      ctx.textAlign = "left";
      for (i = 0; i < text.length; i++) {
        ch = text.charAt(i);
        if (ch !== " ") { ctx.fillText(ch, start, y); }
        start += glyphW[i] + spacing;
      }
      ctx.textAlign = prev;
      return w;
    },

    trackedWidth: function (ctx, text, spacing) {
      var i, w = 0;
      for (i = 0; i < text.length; i++) {
        w += ctx.measureText(text.charAt(i)).width + (i < text.length - 1 ? spacing : 0);
      }
      return w;
    },

    /* Rounded rectangle path (no roundRect dependency). */
    roundRect: function (ctx, x, y, w, h, r) {
      var rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.arcTo(x + w, y, x + w, y + rr, rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
      ctx.lineTo(x + rr, y + h);
      ctx.arcTo(x, y + h, x, y + h - rr, rr);
      ctx.lineTo(x, y + rr);
      ctx.arcTo(x, y, x + rr, y, rr);
      ctx.closePath();
    },

    hexA: function (hex, a) {
      var h = hex.replace("#", "");
      if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
      var n = parseInt(h, 16);
      return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
    }
  };

  /* Single flat palette. Nothing is loaded from disk or the network: every
     pixel of this game is drawn with these values. */
  var C = {
    void:      "#04060a",
    bgTop:     "#05090f",
    bgMid:     "#0a1119",
    bgLow:     "#0d1520",
    wall:      "#1a2534",
    wallDark:  "#0f1822",
    wallLight: "#24344a",
    floor:     "#0b121a",
    floorLine: "#2a4058",
    rim:       "#5c86a8",
    text:      "#e8eef7",
    textDim:   "#8b9bb1",
    textFaint: "#4c5b6e",
    cyan:      "#2dd4dd",
    cyanDim:   "#1a8d95",
    green:     "#4ade80",
    amber:     "#fbbf24",
    orange:    "#fb923c",
    red:       "#f87171",
    foe:       "#ef4444",
    foeDim:    "#7f1d1d",
    friend:    "#60a5fa",
    friendDim: "#1e3a8a",
    white:     "#ffffff",
    panel:     "#0a0f17"
  };

  HTA.M = M;
  HTA.C = C;
})(typeof window !== "undefined" ? window : this);
