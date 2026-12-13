/*!
 * Hold the Angle — hud.js
 * All interface drawing: reticle, timer, verdicts, attract screen and the
 * coach card. Laid out in the same 1600 x 900 logical space as the scene.
 */
(function (global) {
  "use strict";

  var HTA = global.HTA || (global.HTA = {});
  var M = HTA.M;
  var C = HTA.C;

  /* Fonts are a stack of what every booth machine already has. Nothing is
     downloaded, and no web font is requested, so the game looks the same
     offline as it does in the demo video. */
  var SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Liberation Sans", sans-serif';
  var MONO = '"SFMono-Regular", Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", Courier, monospace';

  var W = 1600, H = 900;

  var Hud = {
    SANS: SANS,
    MONO: MONO,

    /* ------------------------------ bits ------------------------------ */

    text: function (ctx, str, x, y, o) {
      o = o || {};
      ctx.font = (o.weight || 600) + " " + (o.size || 16) + "px " + (o.font || SANS);
      ctx.fillStyle = o.color || C.text;
      ctx.textBaseline = o.baseline || "alphabetic";
      if (o.track) {
        M.tracked(ctx, str, x, y, o.track, o.align || "left");
      } else {
        ctx.textAlign = o.align || "left";
        ctx.fillText(str, x, y);
      }
      ctx.textAlign = "left";
    },

    label: function (ctx, str, x, y, color, size, track, align) {
      this.text(ctx, str, x, y, {
        size: size || 11, color: color || C.textDim, track: track === undefined ? 2.4 : track,
        align: align || "left", weight: 600
      });
    },

    chip: function (ctx, x, y, text, color, align) {
      ctx.font = "600 11px " + SANS;
      var w = M.trackedWidth(ctx, text, 2.2) + 20;
      var left = align === "center" ? x - w / 2 : (align === "right" ? x - w : x);
      ctx.fillStyle = M.hexA(color, 0.10);
      ctx.fillRect(left, y - 15, w, 22);
      ctx.fillStyle = color;
      ctx.fillRect(left, y - 15, 2, 22);
      this.label(ctx, text, left + 10, y + 1, color, 11, 2.2, "left");
      return { x: left, y: y - 15, w: w, h: 22 };
    },

    hairline: function (ctx, x0, x1, y, alpha, color) {
      var g = ctx.createLinearGradient(x0, 0, x1, 0);
      var c0 = color || "150,190,225";
      g.addColorStop(0, "rgba(" + c0 + ",0)");
      g.addColorStop(0.5, "rgba(" + c0 + "," + (alpha === undefined ? 0.18 : alpha) + ")");
      g.addColorStop(1, "rgba(" + c0 + ",0)");
      ctx.fillStyle = g;
      ctx.fillRect(x0, y, x1 - x0, 1);
    },

    corners: function (ctx, alpha) {
      var a = alpha === undefined ? 0.16 : alpha;
      var m = 26, len = 26;
      ctx.strokeStyle = "rgba(120,190,235," + a + ")";
      ctx.lineWidth = 1.5;
      var pts = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]];
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        ctx.beginPath();
        ctx.moveTo(p[0] + p[2] * len, p[1]);
        ctx.lineTo(p[0], p[1]);
        ctx.lineTo(p[0], p[1] + p[3] * len);
        ctx.stroke();
      }
    },

    /* ---------------------------- reticle ---------------------------- */

    crosshair: function (ctx, x, y, o) {
      o = o || {};
      var color = o.color || C.cyan;
      var alpha = o.alpha === undefined ? 0.9 : o.alpha;
      var grow = o.grow || 0;         // 0..1 proximity glow
      var gap = 7 + (o.spread || 0);
      var len = 9;
      var scale = 1 + grow * 0.15;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);

      if (grow > 0.01) {
        var r = 22 + grow * 12;
        var g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
        g.addColorStop(0, M.hexA(color, 0.22 * grow));
        g.addColorStop(1, M.hexA(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.moveTo(-gap - len, 0); ctx.lineTo(-gap, 0);
      ctx.moveTo(gap, 0); ctx.lineTo(gap + len, 0);
      ctx.moveTo(0, -gap - len); ctx.lineTo(0, -gap);
      ctx.moveTo(0, gap); ctx.lineTo(0, gap + len);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 1.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha * (0.16 + grow * 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    /* -------------------------- play screen -------------------------- */

    draw: function (ctx, game) {
      var st = game.state;
      if (st === "attract") { this.attract(ctx, game); return; }
      if (st === "report") { this.report(ctx, game); return; }
      this.play(ctx, game);
    },

    play: function (ctx, game) {
      var i;
      this.corners(ctx, 0.13);

      /* ---- top bar ---- */
      this.hairline(ctx, 0, W, 96, 0.16);

      this.label(ctx, "SCORE", 64, 44, C.textDim, 11, 2.6);
      this.text(ctx, M.fmt(game.score), 64, 84, { size: 38, weight: 700, color: C.text, font: SANS });

      /* timer */
      var left = Math.max(0, game.matchLength - game.clock);
      var urgent = left <= 10;
      var tcolor = urgent ? (Math.floor(game.time * 4) % 2 === 0 ? C.red : C.text) : C.text;
      this.text(ctx, M.clock(left), W / 2, 84, {
        size: 52, weight: 700, color: tcolor, font: MONO, align: "center"
      });

      var phaseName = game.phase === "hold" ? "01 · HOLD" : (game.phase === "flick" ? "02 · FLICK" : "03 · DISCIPLINE");
      this.label(ctx, phaseName, W / 2, 30, game.phaseColor(), 11, 3.2, "center");

      /* phase runway */
      var bx = W / 2 - 210, bw = 420, by = 100;
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(bx, by, bw, 2);
      var prog = M.sat(game.clock / game.matchLength);
      ctx.fillStyle = M.hexA(game.phaseColor(), 0.85);
      ctx.fillRect(bx, by, bw * prog, 2);
      var marks = [30 / game.matchLength, 60 / game.matchLength];
      for (i = 0; i < marks.length; i++) {
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(bx + bw * marks[i], by - 3, 1, 8);
      }

      /* right cluster */
      this.label(ctx, game.audio.muted ? "SOUND OFF" : "SOUND ON", W - 64, 44, game.audio.muted ? C.textFaint : C.textDim, 11, 2.2, "right");
      this.label(ctx, "M", W - 64, 66, C.textFaint, 10, 1.4, "right");
      this.label(ctx, "R · RESET", W - 64, 84, C.textFaint, 11, 2.0, "right");

      /* streak */
      if (game.streak >= 2) {
        this.label(ctx, "STREAK ×" + game.streak, 64, 118, C.cyan, 12, 2.6);
        var n = Math.min(game.streak, 8);
        for (i = 0; i < n; i++) {
          ctx.fillStyle = M.hexA(C.cyan, 0.75 - i * 0.06);
          ctx.fillRect(64 + i * 12, 126, 7, 3);
        }
      }

      /* ---- bottom bar ---- */
      this.hairline(ctx, 0, W, 806, 0.14);
      var hint = game.hintText();
      this.text(ctx, hint, W / 2, 852, {
        size: 17, weight: 600, color: M.hexA(game.phaseColor(), 0.9), track: 0.6, align: "center"
      });

      /* ---- gameplay layers ---- */
      if (game.state === "play") {
        this.drawHoldFeedback(ctx, game);
        this.drawReticle(ctx, game);
      }
      this.drawToasts(ctx, game);
      this.drawBanner(ctx, game);
      if (game.state === "timeup") { this.drawTimeUp(ctx, game); }
    },

    drawReticle: function (ctx, game) {
      var x = game.aim.x, y = game.aim.y;
      var color = C.cyan;
      var grow = 0;

      if (game.phase === "hold" && game.peekErr !== null) {
        grow = M.sat(1 - game.peekErr / 8);
        grow = grow * grow;
        color = game.peekErr <= 4 ? C.green : (game.peekErr <= 10 ? C.amber : C.cyan);
      } else if (game.pop && game.pop.alive && game.pop.hitTest) {
        var d = game.pop.hitTest(x, y);
        if (d === "foe") { color = C.orange; grow = 0.8; }
        else if (d === "friend") { color = C.friend; grow = 0.5; }
      }

      this.crosshair(ctx, x, y, { color: color, grow: grow, alpha: 0.95 });
    },

    /* The line, the ring and the number that teach what 4 degrees is. */
    drawHoldFeedback: function (ctx, game) {
      var fb = game.feedback;
      if (!fb) { return; }
      var k = M.sat(1 - fb.t / fb.life);
      if (k <= 0) { return; }
      var a = M.smooth(k);
      var ideal = fb.ideal;
      var col = fb.color;

      /* 4-degree ring around the correct point, sized along the actual
         direction of the miss so the ring is honest on screen. */
      var ringR = M.errorRadius(fb.aim.x, fb.aim.y, ideal.x, ideal.y,
        HTA.Scene.cx, HTA.Scene.cy, HTA.Scene.f, 4);
      ctx.save();
      ctx.globalAlpha = 0.55 * a;
      ctx.strokeStyle = C.green;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(ideal.x, ideal.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      /* Ray from where the crosshair was to where it should have been. */
      ctx.globalAlpha = 0.9 * a;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fb.aim.x, fb.aim.y);
      ctx.lineTo(ideal.x, ideal.y);
      ctx.stroke();

      /* Cross at the true point. */
      ctx.strokeStyle = C.white;
      ctx.globalAlpha = 0.75 * a;
      ctx.beginPath();
      ctx.moveTo(ideal.x - 6, ideal.y); ctx.lineTo(ideal.x + 6, ideal.y);
      ctx.moveTo(ideal.x, ideal.y - 6); ctx.lineTo(ideal.x, ideal.y + 6);
      ctx.stroke();
      ctx.restore();

      /* Verdict block above the ring: clear of the silhouette below it. */
      var line1 = fb.verdict + (fb.points ? "  +" + fb.points : "");
      ctx.save();
      ctx.globalAlpha = a;
      this.text(ctx, line1, ideal.x, ideal.y - ringR - 54, {
        size: 21, weight: 700, color: col, track: 2.0, align: "center"
      });
      this.text(ctx, M.fmt1(fb.err) + "°", ideal.x, ideal.y - ringR - 20, {
        size: 32, weight: 700, color: C.text, font: MONO, align: "center"
      });
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    drawToasts: function (ctx, game) {
      for (var i = 0; i < game.toasts.length; i++) {
        var t = game.toasts[i];
        var k = M.sat(t.t / t.life);
        var rise = M.easeOut(k) * 34;
        var a = k < 0.15 ? k / 0.15 : (k > 0.75 ? (1 - k) / 0.25 : 1);
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        this.text(ctx, t.text, t.x, t.y - rise, {
          size: t.size || 26, weight: 700, color: t.color, font: t.font || SANS,
          track: 1.2, align: "center"
        });
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },

    drawBanner: function (ctx, game) {
      var b = game.banner;
      if (!b) { return; }
      var p = b.t / b.dur;
      var inK = M.sat(p / 0.18);
      var outK = M.sat((p - 0.72) / 0.28);
      var a = inK * (1 - outK);
      if (a <= 0) { return; }
      var slide = (1 - M.easeOut(inK)) * -40;

      ctx.save();
      ctx.globalAlpha = a;
      var g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, "rgba(6,10,16,0)");
      g.addColorStop(0.2, "rgba(6,10,16,0.92)");
      g.addColorStop(0.8, "rgba(6,10,16,0.92)");
      g.addColorStop(1, "rgba(6,10,16,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 300, W, 210);

      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = b.color;
      ctx.fillRect(W / 2 - 260, 306, 520, 1);
      ctx.fillRect(W / 2 - 260, 503, 520, 1);

      ctx.globalAlpha = a;
      this.text(ctx, b.title, W / 2 + slide, 400, {
        size: 66, weight: 800, color: C.text, track: 8, align: "center"
      });
      this.text(ctx, b.sub, W / 2 + slide, 448, {
        size: 15, weight: 600, color: b.color, track: 3.4, align: "center"
      });
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    drawTimeUp: function (ctx, game) {
      var a = M.sat(game.stateT / 0.25);
      ctx.save();
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = "#04070c";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    },

    /* --------------------------- attract ---------------------------- */

    attract: function (ctx, game) {
      this.corners(ctx, 0.10);

      /* left column */
      var x = 96;

      this.chip(ctx, x, 150, "TACTICAL AIM TRIAL", C.cyan);

      ctx.save();
      var titleSize = 104;
      var titleW = 0;
      do {
        ctx.font = "800 " + titleSize + "px " + SANS;
        titleW = M.trackedWidth(ctx, "THE ANGLE", 9);
        if (titleW <= 620) { break; }
        titleSize -= 4;
      } while (titleSize > 44);
      this.text(ctx, "HOLD", x - 4, 268, { size: titleSize, weight: 800, color: C.text, track: 9 });
      this.text(ctx, "THE ANGLE", x - 4, 268 + titleSize * 0.96, { size: titleSize, weight: 800, color: C.cyan, track: 9 });
      ctx.restore();

      this.hairline(ctx, x, x + 520, 404, 0.35);
      this.text(ctx, "Placement is scored in degrees. Speed is not the point.", x, 444, {
        size: 20, weight: 500, color: C.textDim
      });

      var rules = [
        ["01", "HOLD", "Rest the crosshair just past the corner, at head height. Do not click."],
        ["02", "FLICK", "Targets show for half a second. Click them before they drop."],
        ["03", "DISCIPLINE", "Blue is friendly. Clicking a friendly costs 150."]
      ];
      for (var i = 0; i < rules.length; i++) {
        var ry = 516 + i * 62;
        this.text(ctx, rules[i][0], x, ry, { size: 13, weight: 700, color: C.textFaint, font: MONO, track: 1 });
        this.text(ctx, rules[i][1], x + 44, ry, { size: 15, weight: 700, color: C.text, track: 2 });
        this.text(ctx, rules[i][2], x + 190, ry, { size: 16, weight: 400, color: C.textDim });
      }

      /* start prompt */
      var pulse = 0.72 + 0.28 * Math.sin(game.time * 3.4);
      ctx.save();
      ctx.globalAlpha = pulse;
      this.text(ctx, "CLICK ANYWHERE TO START", x, 742, {
        size: 24, weight: 700, color: C.white, track: 3.2
      });
      ctx.restore();
      this.label(ctx, "MOUSE ONLY · 90 SECONDS · ONE RUN", x, 786, C.textFaint, 11, 2.6);

      /* right column: leaderboard */
      this.leaderboard(ctx, game, 900, 132, 604, 640);

      /* bottom line */
      this.hairline(ctx, 0, W, 806, 0.10);
      this.label(ctx, "NO NETWORK · RUNS FROM A FOLDER · MIT LICENCE", W / 2, 852, C.textFaint, 11, 3.0, "center");
      this.label(ctx, game.audio.muted ? "SOUND OFF (M)" : "SOUND ON (M)", W - 64, 852, C.textFaint, 11, 2.0, "right");

      /* demo reticle */
      if (game.demoAim) {
        this.crosshair(ctx, game.demoAim.x, game.demoAim.y, { color: C.cyan, grow: game.demoGlow || 0, alpha: 0.55 });
      }
    },

    leaderboard: function (ctx, game, x, y, w, h) {
      /* panel */
      ctx.fillStyle = "rgba(7,11,17,0.88)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(120,190,235,0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      this.label(ctx, "LOCAL LEADERBOARD", x + 28, y + 42, C.text, 13, 3.2);
      this.label(ctx, "TOP 10 · STORED ON THIS MACHINE", x + 28, y + 64, C.textFaint, 10, 2.0);

      var board = game.board || [];
      var rowY = y + 108;
      var rowH = 46;

      if (!board.length) {
        this.text(ctx, "NO RUNS YET", x + w / 2, y + h / 2 - 10, {
          size: 26, weight: 700, color: C.textFaint, track: 4, align: "center"
        });
        this.text(ctx, "the first name on this board is yours", x + w / 2, y + h / 2 + 24, {
          size: 14, weight: 400, color: C.textFaint, align: "center"
        });
        return;
      }

      for (var i = 0; i < board.length && i < 10; i++) {
        var e = board[i];
        var isHot = game.highlightRow === i;
        var ry = rowY + i * rowH;
        if (isHot) {
          ctx.fillStyle = "rgba(45,212,221,0.09)";
          ctx.fillRect(x + 14, ry - 27, w - 28, 38);
          ctx.fillStyle = C.cyan;
          ctx.fillRect(x + 14, ry - 27, 2, 38);
        }
        if (i > 0) {
          ctx.fillStyle = "rgba(255,255,255,0.05)";
          ctx.fillRect(x + 28, ry - 30, w - 56, 1);
        }
        var rankCol = i === 0 ? C.amber : (isHot ? C.cyan : C.textFaint);
        this.text(ctx, (i + 1) < 10 ? "0" + (i + 1) : String(i + 1), x + 30, ry, {
          size: 15, weight: 700, color: rankCol, font: MONO
        });
        this.text(ctx, e.initials, x + 92, ry, {
          size: 19, weight: 700, color: isHot ? C.text : C.textDim, font: MONO, track: 3
        });
        this.text(ctx, M.fmt(e.score), x + w - 30, ry, {
          size: 21, weight: 700, color: isHot ? C.text : C.textDim, font: MONO, align: "right"
        });
      }
    },

    /* ---------------------------- report ---------------------------- */

    reportLayout: function () {
      var panel = { x: 236, y: 104, w: 1128, h: 700 };
      var slotY = panel.y + 486;
      var slots = [];
      for (var i = 0; i < 3; i++) {
        slots.push({ x: panel.x + 150 + i * 62, y: slotY, w: 54, h: 64 });
      }
      var next = { x: panel.x + panel.w - 56 - 380, y: panel.y + panel.h - 150, w: 380, h: 82 };
      return { panel: panel, slots: slots, next: next };
    },

    report: function (ctx, game) {
      var r = game.report;
      var lay = this.reportLayout();
      var p = lay.panel;
      var a = M.sat(game.stateT / 0.3);

      ctx.save();
      ctx.globalAlpha = a * 0.82;
      ctx.fillStyle = "#04070c";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = a;

      /* panel */
      ctx.fillStyle = "rgba(9,14,21,0.96)";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeStyle = "rgba(120,190,235,0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);

      /* accent corner */
      ctx.fillStyle = C.cyan;
      ctx.fillRect(p.x, p.y, 120, 2);

      this.label(ctx, "ROUND REPORT", p.x + 56, p.y + 58, C.textDim, 13, 3.6);
      this.label(ctx, "90 SECONDS · ONE OPERATOR", p.x + p.w - 56, p.y + 58, C.textFaint, 11, 2.4, "right");

      /* score + grade */
      this.label(ctx, "SCORE", p.x + 56, p.y + 116, C.textFaint, 11, 3.0);
      this.text(ctx, M.fmt(r.score), p.x + 52, p.y + 214, {
        size: 108, weight: 800, color: C.text
      });
      if (r.isBest) {
        this.chip(ctx, p.x + 60, p.y + 258, "NEW BEST", C.amber);
      }

      var gx = p.x + p.w - 148, gy = p.y + 168;
      ctx.save();
      ctx.strokeStyle = M.hexA(r.gradeColor, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 3;
        var px = gx + Math.cos(ang) * 66, py = gy + Math.sin(ang) * 66;
        if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
      }
      ctx.closePath();
      ctx.fillStyle = M.hexA(r.gradeColor, 0.10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      this.text(ctx, r.grade, gx, gy + 26, {
        size: 64, weight: 800, color: r.gradeColor, align: "center"
      });
      this.label(ctx, "COACH GRADE", gx, gy + 92, C.textFaint, 10, 2.4, "center");

      /* three metrics */
      var cols = [
        { k: "PLACEMENT", v: r.placement === null ? "—" : M.fmt1(r.placement) + "°", c: r.placementColor, s: "average error · 4° is a hit" },
        { k: "REACTION", v: r.reaction === null ? "—" : Math.round(r.reaction) + " ms", c: C.text, s: "median reaction · flick and discipline" },
        { k: "DISCIPLINE", v: String(r.discipline), c: r.discipline > 0 ? C.red : C.green, s: "friendly fires" }
      ];
      for (var ci = 0; ci < cols.length; ci++) {
        var cx0 = p.x + 56 + ci * 300;
        this.label(ctx, cols[ci].k, cx0, p.y + 330, C.textFaint, 11, 3.0);
        this.text(ctx, cols[ci].v, cx0 - 3, p.y + 396, {
          size: 54, weight: 700, color: cols[ci].c, font: MONO
        });
        this.text(ctx, cols[ci].s, cx0, p.y + 424, {
          size: 13, weight: 400, color: C.textFaint
        });
      }

      /* detail line */
      var detail = "LOCKS " + r.locks + " · WIDE " + r.wide + " · OFF ANGLE " + r.offAngles +
        "   |   FLICK " + r.flickHits + " HIT / " + r.flickMisses + " MISS" +
        "   |   FOES " + r.foesDown + " · HELD FIRE " + r.friendliesHeld;
      this.label(ctx, detail, p.x + 56, p.y + 462, C.textFaint, 10, 1.6);

      this.hairline(ctx, p.x + 56, p.x + p.w - 56, p.y + 480, 0.18);

      /* initials */
      this.label(ctx, "INITIALS", p.x + 56, p.y + 522, C.textDim, 11, 2.6);
      for (var si = 0; si < lay.slots.length; si++) {
        var sl = lay.slots[si];
        var ch = r.initials.charAt(si) || "-";
        var active = game.slotFocus === si;
        ctx.fillStyle = active ? "rgba(45,212,221,0.10)" : "rgba(255,255,255,0.04)";
        ctx.fillRect(sl.x, sl.y, sl.w, sl.h);
        ctx.strokeStyle = active ? M.hexA(C.cyan, 0.7) : "rgba(255,255,255,0.12)";
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(sl.x + 0.5, sl.y + 0.5, sl.w - 1, sl.h - 1);
        this.text(ctx, ch, sl.x + sl.w / 2, sl.y + 46, {
          size: 30, weight: 700, color: active ? C.cyan : C.text, font: MONO, align: "center"
        });
      }
      this.text(ctx, "type or click to set · saved with the score", p.x + 360, p.y + 522, {
        size: 13, weight: 400, color: C.textFaint
      });

      /* rank */
      var rankTxt = r.rank > 0 ? ("BOARD #" + r.rank + " OF " + r.boardCount) : "NOT ON THE BOARD";
      this.label(ctx, rankTxt, p.x + p.w - 56, p.y + 502, r.rank === 1 ? C.amber : C.textDim, 12, 2.4, "right");

      /* next button */
      var nb = lay.next;
      var hover = game.hoverNext;
      ctx.fillStyle = hover ? M.hexA(C.cyan, 0.9) : M.hexA(C.cyan, 0.14);
      ctx.fillRect(nb.x, nb.y, nb.w, nb.h);
      ctx.strokeStyle = M.hexA(C.cyan, hover ? 1 : 0.55);
      ctx.lineWidth = 2;
      ctx.strokeRect(nb.x + 1, nb.y + 1, nb.w - 2, nb.h - 2);
      this.text(ctx, "NEXT PLAYER", nb.x + 34, nb.y + 52, {
        size: 26, weight: 800, color: hover ? "#04121a" : C.cyan, track: 3.2
      });
      this.text(ctx, "▸", nb.x + nb.w - 44, nb.y + 54, {
        size: 28, weight: 700, color: hover ? "#04121a" : C.cyan, align: "right"
      });
      this.label(ctx, "CLICK OR PRESS R · RESETS IN UNDER A SECOND", p.x + p.w - 56, nb.y + nb.h + 26, C.textFaint, 10, 2.0, "right");

      /* auto return bar */
      var remaining = M.sat(game.reportTimer / game.reportAuto);
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(p.x, p.y + p.h - 3, p.w, 3);
      ctx.fillStyle = M.hexA(C.cyan, 0.5);
      ctx.fillRect(p.x, p.y + p.h - 3, p.w * remaining, 3);

      ctx.restore();
      ctx.globalAlpha = 1;
    }
  };

  HTA.Hud = Hud;
})(typeof window !== "undefined" ? window : this);
