/*!
 * Hold the Angle — scene.js
 * The room. Every surface is a flat vector shape drawn in a 1600 x 900
 * logical space through one pinhole camera, so the corner geometry the
 * player aims at is the same geometry the score is computed from.
 */
(function (global) {
  "use strict";

  var HTA = global.HTA || (global.HTA = {});
  var M = HTA.M;
  var C = HTA.C;
  var MONO = '"SFMono-Regular", Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", Courier, monospace';

  var Scene = {
    W: 1600,
    H: 900,
    EYE: 1.70,        // camera height, metres
    HFOV: 90,         // horizontal field of view, degrees
    CEIL: 3.00,       // ceiling height, metres
    BACK_Z: 9.0,      // far wall depth, metres
    HEAD_Y: 1.60,     // a peeking head's centre height, metres
    HEAD_R: 0.075,    // head radius, metres — the aim point is the centre
    f: 800,
    cx: 800,
    cy: 450,
    motes: [],

    init: function () {
      this.f = M.focal(this.W, this.HFOV);
      this.cx = this.W / 2;
      this.cy = this.H / 2;
      this.seedMotes();
    },

    seedMotes: function () {
      this.motes = [];
      for (var i = 0; i < 34; i++) {
        this.motes.push({
          x: Math.random() * this.W,
          y: Math.random() * this.H,
          r: M.rand(0.6, 1.9),
          sp: M.rand(4, 16),
          ph: Math.random() * Math.PI * 2,
          a: M.rand(0.03, 0.11)
        });
      }
    },

    /* World metres -> logical pixels. */
    project: function (x, y, z) {
      var zz = Math.max(0.05, z);
      return {
        x: this.cx + this.f * x / zz,
        y: this.cy - this.f * (y - this.EYE) / zz
      };
    },

    /* Pixels per metre at a given depth. */
    scaleAt: function (z) { return this.f / Math.max(0.05, z); },

    /* Corner rig: which side the wall is on, how far out, how deep. */
    edgeX: function (rig) { return this.project(-rig.side * rig.wallX, this.HEAD_Y, rig.zc).x; },

    /* ------------------------------------------------------------------ */
    /* room                                                                */
    /* ------------------------------------------------------------------ */

    draw: function (ctx, rig, t) {
      this.drawBackdrop(ctx);
      this.drawCeiling(ctx);
      this.drawBackWall(ctx);
      this.drawFloor(ctx);
      this.drawSideWall(ctx, -rig.side * rig.wallX, 0.26, rig.zc, true);
      this.drawSideWall(ctx, rig.side * 2.75, 0.26, this.BACK_Z, false);
      this.drawCorner(ctx, rig);
      this.drawMotes(ctx, t);
      this.drawVignette(ctx);
    },

    drawBackdrop: function (ctx) {
      var g = ctx.createLinearGradient(0, 0, 0, this.H);
      g.addColorStop(0, C.bgTop);
      g.addColorStop(0.52, C.bgMid);
      g.addColorStop(1, C.bgLow);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);

      /* Warm light spilling from the far end of the corridor. */
      var r = ctx.createRadialGradient(this.cx, this.cy + 120, 30, this.cx, this.cy + 120, 660);
      r.addColorStop(0, "rgba(255,176,102,0.10)");
      r.addColorStop(0.45, "rgba(255,150,80,0.035)");
      r.addColorStop(1, "rgba(255,140,70,0)");
      ctx.fillStyle = r;
      ctx.fillRect(0, 0, this.W, this.H);
    },

    drawCeiling: function (ctx) {
      var top = this.project(0, this.CEIL, this.BACK_Z).y;
      var g = ctx.createLinearGradient(0, 0, 0, top + 60);
      g.addColorStop(0, "#020407");
      g.addColorStop(1, "#0a1018");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, top + 2);

      /* Ceiling light strips: three recessed panels receding down the hall. */
      var strips = [[2.1, 2.7], [4.4, 5.0], [6.9, 7.5]];
      for (var i = 0; i < strips.length; i++) {
        var z0 = strips[i][0], z1 = strips[i][1];
        var a = this.project(-0.85, this.CEIL - 0.01, z0);
        var b = this.project(0.85, this.CEIL - 0.01, z0);
        var cpt = this.project(0.85, this.CEIL - 0.01, z1);
        var d = this.project(-0.85, this.CEIL - 0.01, z1);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(cpt.x, cpt.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(150,196,235,0.055)";
        ctx.fill();

        var mx = (a.x + cpt.x) / 2, my = (a.y + cpt.y) / 2;
        var glow = ctx.createRadialGradient(mx, my, 4, mx, my, 150);
        glow.addColorStop(0, "rgba(150,200,240,0.045)");
        glow.addColorStop(1, "rgba(150,200,240,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(mx - 150, Math.min(a.y, cpt.y) - 150, 300, 300);
      }
    },

    drawBackWall: function (ctx) {
      var z = this.BACK_Z;
      var tl = this.project(-12, this.CEIL, z);
      var br = this.project(12, 0, z);
      var g = ctx.createLinearGradient(0, tl.y, 0, br.y);
      g.addColorStop(0, "#141e2a");
      g.addColorStop(0.55, "#111a25");
      g.addColorStop(1, "#0a1119");
      ctx.fillStyle = g;
      ctx.fillRect(0, tl.y, this.W, br.y - tl.y);

      /* Panel seams. */
      ctx.strokeStyle = "rgba(140,185,225,0.09)";
      ctx.lineWidth = 1;
      for (var x = -9; x <= 9; x += 1.5) {
        var p = this.project(x, 0, z);
        if (p.x < -40 || p.x > this.W + 40) { continue; }
        var pt = this.project(x, this.CEIL, z);
        ctx.beginPath();
        ctx.moveTo(p.x, pt.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }

      /* Light under a far door. */
      var l0 = this.project(-0.9, 0.01, z);
      var l1 = this.project(0.9, 0.01, z);
      ctx.fillStyle = "rgba(255,186,120,0.22)";
      ctx.fillRect(l0.x, l0.y - 4, l1.x - l0.x, 4);
      var gl = ctx.createLinearGradient(0, l0.y - 54, 0, l0.y + 4);
      gl.addColorStop(0, "rgba(255,186,120,0)");
      gl.addColorStop(1, "rgba(255,186,120,0.10)");
      ctx.fillStyle = gl;
      ctx.fillRect(l0.x - 40, l0.y - 54, (l1.x - l0.x) + 80, 58);
    },

    drawFloor: function (ctx) {
      var horizon = this.project(0, 0, this.BACK_Z).y;
      var g = ctx.createLinearGradient(0, horizon, 0, this.H);
      g.addColorStop(0, "#0c131c");
      g.addColorStop(0.35, C.floor);
      g.addColorStop(1, "#070c12");
      ctx.fillStyle = g;
      ctx.fillRect(0, horizon, this.W, this.H - horizon);

      /* Pool of light where the corridor meets the corner. */
      var pool = ctx.createRadialGradient(this.cx - 90, horizon + 120, 20, this.cx - 90, horizon + 120, 420);
      pool.addColorStop(0, "rgba(122,178,224,0.07)");
      pool.addColorStop(1, "rgba(122,178,224,0)");
      ctx.fillStyle = pool;
      ctx.fillRect(0, horizon, this.W, this.H - horizon);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizon, this.W, this.H - horizon);
      ctx.clip();

      ctx.lineWidth = 1;
      var i, p, q;
      /* Lines running away from the camera. */
      for (i = -4; i <= 4; i++) {
        var X = i * 0.7;
        p = this.project(X, 0, 0.75);
        q = this.project(X, 0, this.BACK_Z);
        ctx.strokeStyle = "rgba(90,130,170,0.20)";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      /* Cross lines. */
      var zs = [0.9, 1.2, 1.55, 1.95, 2.45, 3.05, 3.8, 4.7, 5.8, 7.1, 9];
      for (i = 0; i < zs.length; i++) {
        p = this.project(-4.5, 0, zs[i]);
        q = this.project(4.5, 0, zs[i]);
        var fade = 0.24 - i * 0.014;
        ctx.strokeStyle = "rgba(90,130,170," + Math.max(0.05, fade).toFixed(3) + ")";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      ctx.restore();
    },

    /* A wall running along Z at X = x. isPeekSide is the wall that ends at
       the corner; the opposite wall runs the full depth of the hall. */
    drawSideWall: function (ctx, x, zNear, zFar, isPeekSide) {
      var a = this.project(x, 0, zNear);
      var b = this.project(x, this.CEIL, zNear);
      var c = this.project(x, this.CEIL, zFar);
      var d = this.project(x, 0, zFar);
      if (Math.abs(a.x) > 60000) { a.x = M.sign(a.x) * 60000; }
      if (Math.abs(b.x) > 60000) { b.x = M.sign(b.x) * 60000; }

      var edge = c.x;
      /* Light falls off away from the corner, toward the near end of the
         wall — so the gradient runs from the edge outward to the frame. */
      var far = x < 0 ? 0 : this.W;
      var g = ctx.createLinearGradient(edge, 0, far, 0);
      if (isPeekSide) {
        g.addColorStop(0, "#1d2b3c");
        g.addColorStop(0.35, C.wall);
        g.addColorStop(0.72, "#0d151f");
        g.addColorStop(1, "#06090e");
      } else {
        g.addColorStop(0, "#16202c");
        g.addColorStop(0.6, "#0d151e");
        g.addColorStop(1, "#06090e");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();

      /* Darken toward the floor so the wall has weight. */
      ctx.save();
      ctx.clip();
      var vg = ctx.createLinearGradient(0, c.y, 0, d.y);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(0.55, "rgba(0,0,0,0.18)");
      vg.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, c.y - 10, this.W, d.y - c.y + 20);
      ctx.restore();

      /* Panel seams every 0.9 m. */
      for (var z = zNear + 0.2; z < zFar; z += 0.9) {
        var px = this.project(x, 0, z).x;
        if (px < -60 || px > this.W + 60) { continue; }
        var t0 = this.project(x, 0, z);
        var t1 = this.project(x, this.CEIL, z);
        ctx.strokeStyle = "rgba(140,190,235,0.07)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(t0.x, t0.y);
        ctx.lineTo(t1.x, t1.y);
        ctx.stroke();
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.moveTo(t0.x + 2, t0.y);
        ctx.lineTo(t1.x + 2, t1.y);
        ctx.stroke();
      }

      /* Top edge highlight and floor contact line. */
      ctx.strokeStyle = "rgba(150,200,240,0.16)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();

      /* Baseboard: cheap, and it gives the room a human scale. */
      var s0 = this.project(x, 0.13, zNear);
      var s1 = this.project(x, 0.13, zFar);
      ctx.strokeStyle = "rgba(140,180,220,0.13)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(M.clamp(s0.x, -40000, 40000), s0.y);
      ctx.lineTo(s1.x, s1.y);
      ctx.stroke();

      ctx.strokeStyle = "rgba(0,0,0,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    },

    drawCorner: function (ctx, rig) {
      var x = -rig.side * rig.wallX;
      var top = this.project(x, this.CEIL, rig.zc);
      var bot = this.project(x, 0, rig.zc);
      var edge = top.x;

      /* Occlusion shadow just past the corner: the dark side the enemy
         steps out of, and the thing that makes the edge readable at 3 m. */
      var sh = ctx.createLinearGradient(edge, 0, edge + rig.side * 150, 0);
      sh.addColorStop(0, "rgba(0,0,0,0.62)");
      sh.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sh;
      ctx.fillRect(Math.min(edge, edge + rig.side * 150), top.y, 150, bot.y - top.y);

      /* Rim light on the edge itself. */
      var g = ctx.createLinearGradient(0, top.y, 0, bot.y);
      g.addColorStop(0, "rgba(170,220,255,0.10)");
      g.addColorStop(0.42, "rgba(180,225,255,0.55)");
      g.addColorStop(0.8, "rgba(150,205,245,0.22)");
      g.addColorStop(1, "rgba(150,205,245,0.05)");
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(edge, top.y);
      ctx.lineTo(edge, bot.y);
      ctx.stroke();

      /* A soft bloom either side of it. */
      var bloom = ctx.createLinearGradient(edge - 22, 0, edge + 22, 0);
      bloom.addColorStop(0, "rgba(120,190,240,0)");
      bloom.addColorStop(0.5, "rgba(130,195,245,0.10)");
      bloom.addColorStop(1, "rgba(120,190,240,0)");
      ctx.fillStyle = bloom;
      ctx.fillRect(edge - 22, top.y, 44, bot.y - top.y);

      /* Floor meet: a bright contact point at the base of the edge. */
      var foot = ctx.createRadialGradient(edge, bot.y, 1, edge, bot.y, 90);
      foot.addColorStop(0, "rgba(150,205,245,0.16)");
      foot.addColorStop(1, "rgba(150,205,245,0)");
      ctx.fillStyle = foot;
      ctx.fillRect(edge - 90, bot.y - 60, 180, 90);
    },

    drawMotes: function (ctx, t) {
      ctx.save();
      for (var i = 0; i < this.motes.length; i++) {
        var m = this.motes[i];
        var y = (m.y - t * m.sp) % this.H;
        if (y < 0) { y += this.H; }
        var x = m.x + Math.sin(t * 0.6 + m.ph) * 12;
        ctx.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(t * 1.7 + m.ph));
        ctx.fillStyle = "#9fc9e8";
        ctx.beginPath();
        ctx.arc(x, y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    drawVignette: function (ctx) {
      var g = ctx.createRadialGradient(this.cx, this.cy, this.H * 0.34, this.cx, this.cy, this.W * 0.72);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.65, "rgba(0,0,0,0.28)");
      g.addColorStop(1, "rgba(0,0,0,0.72)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);
    },

    /* ------------------------------------------------------------------ */
    /* figures                                                             */
    /* ------------------------------------------------------------------ */

    /* Draws a head-and-shoulders silhouette. (sx, sy) is the head centre in
       logical pixels, scale is pixels per metre at that depth.
       kind: "foe" (hard angles, warm) or "friend" (rounded, cool).
       The two are encoded twice — outline and colour — so the discipline
       rule survives colour-blindness and a bad projector. */
    drawFigure: function (ctx, sx, sy, scale, kind, opts) {
      var o = opts || {};
      var alpha = o.alpha === undefined ? 1 : o.alpha;
      var foe = kind !== "friend";
      var fill = o.fill || (foe ? C.foe : C.friend);
      var edge = o.edge || (foe ? "#ffb9a6" : "#cfe4ff");

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);

      /* Target bodies are cut just under the shoulders so the whole
         silhouette sits inside its circular hit zone — everything you can
         see, you can hit. */
      if (o.compact) {
        ctx.beginPath();
        ctx.rect(-1.2, -0.5, 2.4, 0.755);
        ctx.clip();
      }

      ctx.beginPath();
      if (foe) {
        var pts = [
          [-0.038, 0.098], [-0.055, 0.055], [-0.072, 0.000], [-0.055, -0.055],
          [0.000, -0.078], [0.055, -0.055], [0.072, 0.000], [0.052, 0.060],
          [0.038, 0.098], [0.165, 0.152], [0.200, 0.270], [0.175, 0.480],
          [0.150, 0.610], [-0.150, 0.610], [-0.175, 0.480], [-0.200, 0.270],
          [-0.165, 0.152]
        ];
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length; i++) { ctx.lineTo(pts[i][0], pts[i][1]); }
        ctx.closePath();
      } else {
        ctx.arc(0, 0, 0.075, Math.PI, 0);
        ctx.quadraticCurveTo(0.076, 0.054, 0.050, 0.078);
        ctx.quadraticCurveTo(0.066, 0.100, 0.130, 0.145);
        ctx.quadraticCurveTo(0.196, 0.196, 0.200, 0.300);
        ctx.quadraticCurveTo(0.204, 0.430, 0.170, 0.510);
        ctx.quadraticCurveTo(0.152, 0.560, 0.148, 0.610);
        ctx.lineTo(-0.148, 0.610);
        ctx.quadraticCurveTo(-0.152, 0.560, -0.170, 0.510);
        ctx.quadraticCurveTo(-0.204, 0.430, -0.200, 0.300);
        ctx.quadraticCurveTo(-0.196, 0.196, -0.130, 0.145);
        ctx.quadraticCurveTo(-0.066, 0.100, -0.050, 0.078);
        ctx.quadraticCurveTo(-0.076, 0.054, -0.075, 0);
        ctx.closePath();
      }

      var g = ctx.createLinearGradient(0, -0.08, 0, 0.61);
      g.addColorStop(0, edge);
      g.addColorStop(0.22, fill);
      g.addColorStop(1, foe ? "#8f1616" : "#1e40af");
      ctx.fillStyle = g;
      ctx.fill();

      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 0.010;
      ctx.stroke();

      /* Rim light down the lit side of the body. */
      ctx.save();
      ctx.clip();
      var rim = ctx.createLinearGradient(-0.22, 0, 0.22, 0);
      rim.addColorStop(0, "rgba(255,255,255,0.10)");
      rim.addColorStop(0.35, "rgba(255,255,255,0)");
      ctx.fillStyle = rim;
      ctx.fillRect(-0.22, -0.1, 0.44, 0.75);
      ctx.restore();

      /* Visor line on the helmet: reads as a head, not a blob. Hostiles only —
         a friendly silhouette stays faceless and soft. */
      if (foe) {
        ctx.globalAlpha = alpha * 0.5;
        ctx.fillStyle = "#2b0b0b";
        ctx.fillRect(-0.046, -0.016, 0.092, 0.020);
        ctx.globalAlpha = alpha;
      }

      /* Chest mark: a second, shape-based cue. */
      ctx.beginPath();
      if (foe) {
        ctx.moveTo(0, 0.170);
        ctx.lineTo(0.042, 0.245);
        ctx.lineTo(-0.042, 0.245);
        ctx.closePath();
        ctx.fillStyle = "#2a0808";
        ctx.globalAlpha = alpha * 0.85;
        ctx.fill();
      } else {
        ctx.arc(0, 0.205, 0.040, 0, Math.PI * 2);
        ctx.fillStyle = "#eaf4ff";
        ctx.globalAlpha = alpha * 0.92;
        ctx.fill();
        /* Friendly halo, unmistakable at a glance and at three metres. */
        ctx.beginPath();
        ctx.arc(0, 0.002, 0.117, 0, Math.PI * 2);
        ctx.strokeStyle = "#dbeafe";
        ctx.lineWidth = 0.017;
        ctx.globalAlpha = alpha * 0.8;
        ctx.stroke();
      }

      ctx.restore();
      ctx.globalAlpha = 1;
    },

    /* A head leaning out past the corner. Everything to the wrong side of
       the corner edge is hidden by the wall, exactly as in the room. */
    drawPeeker: function (ctx, rig, headX, headZ, opts) {
      var p = this.project(headX, this.HEAD_Y, headZ);
      var k = this.scaleAt(headZ);
      var edge = this.edgeX(rig);

      ctx.save();
      ctx.beginPath();
      if (rig.side > 0) {
        ctx.rect(edge, -20, this.W - edge + 20, this.H + 40);
      } else {
        ctx.rect(-20, -20, edge + 20, this.H + 40);
      }
      ctx.clip();
      this.drawFigure(ctx, p.x, p.y, k, "foe", opts);
      ctx.restore();
    },

    /* Faint head-height rule for the corner in play. */
    drawHeadGuide: function (ctx, rig, peekZ, strength) {
      var s = strength === undefined ? 1 : strength;
      if (s <= 0) { return; }
      var edge = this.edgeX(rig);
      var y = this.project(0, this.HEAD_Y, peekZ).y;
      var dir = rig.side;
      var len = 210;

      ctx.save();
      ctx.globalAlpha = 0.30 * s;
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(edge, y);
      ctx.lineTo(edge + dir * len, y);
      ctx.stroke();
      ctx.setLineDash([]);

      /* Ticks at both ends of the rule. */
      ctx.globalAlpha = 0.5 * s;
      ctx.beginPath();
      ctx.moveTo(edge, y - 5);
      ctx.lineTo(edge, y + 5);
      ctx.stroke();

      ctx.globalAlpha = 0.55 * s;
      ctx.fillStyle = C.cyan;
      ctx.font = "600 11px " + MONO;
      M.tracked(ctx, "HEAD", edge + dir * (len + 14), y + 4, 1.6, dir > 0 ? "left" : "right");
      ctx.restore();
    },

    /* Contact shadow under a figure, so it sits on the floor. */
    drawContact: function (ctx, sx, sy, scale, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 0.35 : alpha;
      var g = ctx.createRadialGradient(sx, sy, 1, sx, sy, scale * 0.42);
      g.addColorStop(0, "rgba(0,0,0,0.6)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, sy, scale * 0.42, scale * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  Scene.init();
  HTA.Scene = Scene;
})(typeof window !== "undefined" ? window : this);
