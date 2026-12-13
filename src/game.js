/*!
 * Hold the Angle — game.js
 * Match state machine: 30 s HOLD, 30 s FLICK, 30 s DISCIPLINE, then the
 * coach card. Mouse, three keys, no network.
 */
(function (global) {
  "use strict";

  var HTA = global.HTA || (global.HTA = {});
  var M = HTA.M, C = HTA.C, Scene = HTA.Scene, Hud = HTA.Hud, Audio = HTA.AudioKit, Store = HTA.Store;

  var VW = 1600, VH = 900;
  var MATCH = 90;
  var T_HOLD = 30, T_FLICK = 60;
  var APEX = 4.0;     // degrees: a hit
  var WIDE = 10.0;    // degrees: a lost duel
  var REPORT_AUTO = 30;

  function median(list) {
    if (!list.length) { return null; }
    var a = list.slice().sort(function (x, y) { return x - y; });
    var mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  var Game = {
    /* ------------------------------ state ------------------------------ */
    state: "attract",
    stateT: 0,
    time: 0,
    clock: 0,
    matchLength: MATCH,
    phase: "hold",
    score: 0,
    streak: 0,
    aim: { x: VW / 2, y: VH / 2 },
    rig: { side: 1, wallX: 1.55, zc: 3.1 },
    peek: null,
    peekErr: null,
    peekTimer: 0,
    pop: null,
    popTimer: 0,
    feedback: null,
    toasts: [],
    banner: null,
    freeze: 0,
    shake: 0,
    flash: null,
    board: [],
    highlightRow: -1,
    report: null,
    reportTimer: 0,
    reportAuto: REPORT_AUTO,
    initials: "AAA",
    slotFocus: -1,
    hoverNext: false,
    demoAim: null,
    demoGlow: 0,
    attractTimer: 0.8,
    lastTick: -1,
    stats: null,

    /* ------------------------------ boot ------------------------------ */

    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      Scene.init();
      this.audio = Audio;

      var settings = Store.loadSettings();
      Audio.setMuted(settings.muted);
      this.initials = Store.loadInitials() || "AAA";
      this.board = Store.loadBoard();

      this.resetStats();
      this.bindEvents();
      this.resize();

      var self = this;
      this.last = 0;
      this.raf = function (ts) {
        self.frame(ts);
        global.requestAnimationFrame(self.raf);
      };
      global.requestAnimationFrame(this.raf);
      this.setState("attract");
    },

    resetStats: function () {
      this.stats = {
        placementSum: 0,
        placementN: 0,
        locks: 0,
        wide: 0,
        offAngles: 0,
        hits: 0,
        reactions: [],
        flickHits: 0,
        flickMisses: 0,
        foesDown: 0,
        foesMissed: 0,
        friendliesHeld: 0,
        falseTriggers: 0
      };
    },

    setState: function (s) {
      this.state = s;
      this.stateT = 0;
    },

    /* --------------------------- view / input --------------------------- */

    resize: function () {
      var c = this.canvas;
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      var w = Math.max(320, c.clientWidth || global.innerWidth);
      var h = Math.max(180, c.clientHeight || global.innerHeight);
      var bw = Math.round(w * dpr), bh = Math.round(h * dpr);
      if (c.width !== bw || c.height !== bh) {
        c.width = bw;
        c.height = bh;
      }
      var k = Math.min(bw / VW, bh / VH);
      this.view = { k: k, ox: (bw - VW * k) / 2, oy: (bh - VH * k) / 2, dpr: dpr };
    },

    toLogical: function (clientX, clientY) {
      var rect = this.canvas.getBoundingClientRect();
      var v = this.view;
      var px = (clientX - rect.left) * (this.canvas.width / Math.max(1, rect.width));
      var py = (clientY - rect.top) * (this.canvas.height / Math.max(1, rect.height));
      return { x: (px - v.ox) / v.k, y: (py - v.oy) / v.k };
    },

    bindEvents: function () {
      var self = this;

      function move(e) {
        var p = self.toLogical(e.clientX, e.clientY);
        self.aim.x = M.clamp(p.x, 0, VW);
        self.aim.y = M.clamp(p.y, 0, VH);
        if (self.state === "report") {
          var lay = Hud.reportLayout();
          self.hoverNext = self.inside(self.aim, lay.next);
        }
      }

      function down(e) {
        if (e.button !== undefined && e.button !== 0) { return; }
        e.preventDefault();
        var p = self.toLogical(e.clientX, e.clientY);
        self.aim.x = M.clamp(p.x, 0, VW);
        self.aim.y = M.clamp(p.y, 0, VH);
        self.press();
      }

      this.canvas.addEventListener("mousemove", move);
      this.canvas.addEventListener("mousedown", down);
      this.canvas.addEventListener("touchstart", function (e) {
        if (!e.touches || !e.touches.length) { return; }
        e.preventDefault();
        var t = e.touches[0];
        var p = self.toLogical(t.clientX, t.clientY);
        self.aim.x = M.clamp(p.x, 0, VW);
        self.aim.y = M.clamp(p.y, 0, VH);
        if (self.state === "report") {
          self.hoverNext = self.inside(self.aim, Hud.reportLayout().next);
        }
        self.press();
      }, { passive: false });
      this.canvas.addEventListener("touchmove", function (e) {
        if (!e.touches || !e.touches.length) { return; }
        e.preventDefault();
        var t = e.touches[0];
        var p = self.toLogical(t.clientX, t.clientY);
        self.aim.x = M.clamp(p.x, 0, VW);
        self.aim.y = M.clamp(p.y, 0, VH);
      }, { passive: false });

      global.addEventListener("resize", function () { self.resize(); });
      global.addEventListener("orientationchange", function () { self.resize(); });

      global.addEventListener("keydown", function (e) {
        var k = e.key;
        if (k === "r" || k === "R") {
          /* R always means "deal with the current run": start it, abandon it,
             or move the queue along. It never scores anything. */
          Audio.ensure();
          if (self.state === "attract") { self.startMatch(); }
          else if (self.state === "report") { self.nextPlayer(); }
          else { self.resetToAttract(); }
          e.preventDefault();
          return;
        }
        if (k === "m" || k === "M") {
          var muted = Audio.toggle();
          Store.saveSettings({ muted: muted });
          e.preventDefault();
          return;
        }
        if (k === "f" || k === "F") {
          self.toggleFullscreen();
          e.preventDefault();
          return;
        }
        if (k === "Escape" && self.state === "play") {
          self.resetToAttract();
          return;
        }
        if (self.state === "attract" && (k === " " || k === "Enter")) {
          self.startMatch();
          e.preventDefault();
          return;
        }
        if (self.state === "report") {
          if (k === "Enter" || k === " ") { self.nextPlayer(); e.preventDefault(); return; }
          if (k === "Backspace") {
            self.slotFocus = Math.max(-1, self.slotFocus - 1);
            if (self.slotFocus < 0) { self.slotFocus = 0; }
            e.preventDefault();
            return;
          }
          if (/^[a-zA-Z0-9]$/.test(k)) {
            self.typeInitial(k.toUpperCase());
            e.preventDefault();
            return;
          }
        }
      });

      var hiddenAt = 0;
      global.document.addEventListener("visibilitychange", function () {
        if (global.document.hidden) {
          hiddenAt = Date.now();
        } else if (hiddenAt && Date.now() - hiddenAt > 3000) {
          hiddenAt = 0;
          if (self.state === "play") { self.resetToAttract(); }
        }
      });
    },

    inside: function (p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    },

    toggleFullscreen: function () {
      var el = global.document.documentElement;
      try {
        if (!global.document.fullscreenElement) {
          if (el.requestFullscreen) { el.requestFullscreen(); }
        } else if (global.document.exitFullscreen) {
          global.document.exitFullscreen();
        }
      } catch (e) { /* ignore */ }
    },

    /* One entry point for mouse clicks, taps and the R key. */
    press: function () {
      Audio.ensure();
      if (this.state === "attract") { this.startMatch(); return; }
      if (this.state === "report") { this.reportPress(); return; }
      if (this.state === "play") { this.playPress(); }
    },

    /* ------------------------------ match ------------------------------ */

    startMatch: function () {
      this.setState("play");
      this.clock = 0;
      this.score = 0;
      this.streak = 0;
      this.resetStats();
      this.peek = null;
      this.pop = null;
      this.feedback = null;
      this.toasts = [];
      this.flash = null;
      this.shake = 0;
      this.phase = "hold";
      this.peekErr = null;
      this.peekTimer = 0.55;
      this.popTimer = 0;
      this.lastTick = -1;
      this.slotFocus = -1;
      this.rig = { side: M.chance(0.5) ? 1 : -1, wallX: 1.55, zc: 3.05 };
      this.banner = {
        title: "HOLD THE ANGLE",
        sub: "90 SECONDS · PLACEMENT IS SCORED",
        color: C.cyan, t: 0, dur: 1.15
      };
      this.freeze = 1.15;
      Audio.start();
    },

    setPhase: function (ph) {
      this.phase = ph;
      this.peek = null;
      this.pop = null;
      this.feedback = null;
      this.peekErr = null;
      this.freeze = 0.95;
      this.banner = {
        title: ph === "flick" ? "FLICK" : "DISCIPLINE",
        sub: ph === "flick" ? "HALF-SECOND WINDOWS · CLICK THE TARGET"
          : "BLUE IS FRIENDLY · CLICKING ONE COSTS 150",
        color: this.phaseColor(), t: 0, dur: 1.25
      };
      this.peekTimer = 0.45;
      this.popTimer = 0.45;
      Audio.phaseUp();
    },

    phaseColor: function () {
      if (this.phase === "flick") { return C.amber; }
      if (this.phase === "discipline") { return C.friend; }
      return C.cyan;
    },

    hintText: function () {
      if (this.phase === "flick") { return "CLICK THE TARGET ·  HALF-SECOND WINDOWS"; }
      if (this.phase === "discipline") { return "HOLD FIRE ON BLUE ·  RED IS A TARGET ·  BLUE COSTS 150"; }
      return "HOLD THE EDGE ·  AIM JUST PAST THE CORNER AT HEAD HEIGHT ·  DO NOT CLICK";
    },

    endMatch: function () {
      this.clock = MATCH;
      this.peek = null;
      this.pop = null;
      this.peekErr = null;
      this.freeze = 0;
      this.banner = null;
      this.setState("timeup");
      Audio.timeUp();
    },

    nextPlayer: function () {
      Audio.ui();
      this.resetToAttract();
    },

    resetToAttract: function () {
      this.setState("attract");
      this.clock = 0;
      this.score = 0;
      this.streak = 0;
      this.peek = null;
      this.pop = null;
      this.feedback = null;
      this.toasts = [];
      this.banner = null;
      this.freeze = 0;
      this.shake = 0;
      this.flash = null;
      this.peekErr = null;
      this.report = null;
      this.slotFocus = -1;
      this.hoverNext = false;
      this.demoAim = null;
      this.demoGlow = 0;
      this.attractTimer = 0.5;
      this.board = Store.loadBoard();
      this.rig = { side: M.chance(0.5) ? 1 : -1, wallX: 1.55, zc: 3.05 };
      this.audio.ensure();
    },

    /* ----------------------------- update ----------------------------- */

    frame: function (ts) {
      if (!this.last) { this.last = ts; }
      var dt = (ts - this.last) / 1000;
      this.last = ts;
      if (this.frozenByDebug) { this.draw(); return; }
      if (dt < 0) { dt = 0; }
      if (dt > 0.06) { dt = 0.06; }   // a background tab must not fast-forward the match
      this.update(dt);
      this.draw();
    },

    update: function (dt) {
      this.time += dt;
      this.stateT += dt;

      if (this.state === "play") { this.updatePlay(dt); }
      else if (this.state === "attract") { this.updateAttract(dt); }
      else if (this.state === "timeup") {
        if (this.stateT >= 1.0) { this.toReport(); }
      } else if (this.state === "report") {
        this.reportTimer -= dt;
        if (this.reportTimer <= 0) { this.resetToAttract(); }
      }

      this.updateFx(dt);
    },

    updateFx: function (dt) {
      var i;
      if (this.feedback) {
        this.feedback.t += dt;
        if (this.feedback.t > this.feedback.life) { this.feedback = null; }
      }
      for (i = this.toasts.length - 1; i >= 0; i--) {
        this.toasts[i].t += dt;
        if (this.toasts[i].t > this.toasts[i].life) { this.toasts.splice(i, 1); }
      }
      if (this.banner) {
        this.banner.t += dt;
        if (this.banner.t > this.banner.dur) { this.banner = null; }
      }
      if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 26); }
      if (this.flash) {
        this.flash.t += dt;
        if (this.flash.t > this.flash.life) { this.flash = null; }
      }
      if (this.state === "attract" && this.board.length) {
        this.highlightRow = Math.floor(this.time / 2.2) % Math.min(this.board.length, 10);
      } else {
        this.highlightRow = -1;
      }
    },

    updatePlay: function (dt) {
      /* Transition cards hold the clock for a beat so the next phase reads. */
      if (this.freeze > 0) {
        this.freeze -= dt;
        if (this.freeze <= 0) { this.freeze = 0; }
        return;
      }

      this.clock += dt;
      if (this.clock >= MATCH) { this.endMatch(); return; }

      var ph = this.clock < T_HOLD ? "hold" : (this.clock < T_FLICK ? "flick" : "discipline");
      if (ph !== this.phase) { this.setPhase(ph); return; }

      /* last-five-seconds ticks */
      var secLeft = Math.ceil(MATCH - this.clock);
      if (secLeft <= 5 && secLeft !== this.lastTick) {
        this.lastTick = secLeft;
        Audio.tick(secLeft === 1);
      }

      if (this.phase === "hold") {
        if (!this.peek) {
          this.peekTimer -= dt;
          if (this.peekTimer <= 0) { this.spawnPeek(false); }
        } else {
          this.updatePeek(dt);
        }
      } else {
        if (!this.pop) {
          this.popTimer -= dt;
          if (this.popTimer <= 0) { this.spawnPop(this.phase); }
        } else {
          this.updatePop(dt);
        }
      }
    },

    updateAttract: function (dt) {
      /* A silent demonstration loop: a head peeks, a pale reticle is already
         resting on the angle. Teaches the rule without a word of copy. */
      if (!this.peek) {
        this.attractTimer -= dt;
        if (this.attractTimer <= 0) { this.spawnPeek(true); }
        if (this.demoAim) {
          this.demoAim.x = M.lerp(this.demoAim.x, VW / 2, 1 - Math.pow(0.001, dt));
          this.demoAim.y = M.lerp(this.demoAim.y, VH / 2, 1 - Math.pow(0.001, dt));
          this.demoGlow = M.lerp(this.demoGlow, 0, dt * 3);
        }
      } else {
        this.updatePeek(dt);
        if (this.peek && !this.peek.demo) { this.peek.demo = true; }
        if (this.peek) {
          var target = this.peek.ideal;
          var k = 1 - Math.pow(0.0008, dt);
          if (!this.demoAim) { this.demoAim = { x: VW / 2, y: VH / 2 }; }
          this.demoAim.x = M.lerp(this.demoAim.x, target.x, k);
          this.demoAim.y = M.lerp(this.demoAim.y, target.y, k);
          var d = M.aimError(this.demoAim.x, this.demoAim.y, target.x, target.y, Scene.cx, Scene.cy, Scene.f);
          this.demoGlow = M.sat(1 - d / 9);
        }
      }
    },

    /* ------------------------------ hold ------------------------------ */

    spawnPeek: function (demo, forced) {
      var f = forced || {};
      var side = f.side !== undefined ? f.side : (M.chance(0.5) ? 1 : -1);
      var wallX = f.wallX !== undefined ? f.wallX : M.rand(0.95, 2.35);
      var zc = f.zc !== undefined ? f.zc : M.rand(2.80, 3.55);
      var peekOut = f.peekOut !== undefined ? f.peekOut : M.rand(0.035, 0.075);
      var peekZ = zc + (f.peekZ !== undefined ? f.peekZ : M.rand(0.05, 0.15));
      var wallPlane = -side * wallX;
      var apexX = wallPlane + side * peekOut;
      var ideal = Scene.project(apexX, Scene.HEAD_Y, peekZ);
      var edge = Scene.project(wallPlane, Scene.HEAD_Y, zc).x;

      var prog = demo ? 0.35 : M.sat(this.clock / T_HOLD);
      var lo = M.lerp(1.05, 0.72, prog);
      var hi = M.lerp(1.50, 1.10, prog);

      var r = {
        demo: !!demo,
        side: side,
        wallX: wallX,
        zc: zc,
        peekZ: peekZ,
        peekOut: peekOut,
        wallPlane: wallPlane,
        apexX: apexX,
        edgePx: edge,
        ideal: ideal,
        t: 0,
        pre: M.rand(lo, hi),
        outDur: 0.13,
        holdDur: 0.48,
        backDur: 0.20,
        scored: false,
        result: null,
        figX: wallPlane - side * 0.62,
        figZ: peekZ + 0.42
      };
      r.sampleAt = r.pre + 0.16;
      r.holdEnd = r.pre + r.holdDur;
      r.roundEnd = r.holdEnd + r.backDur + 0.14;

      this.peek = r;
      this.rig = { side: side, wallX: wallX, zc: zc };
      if (!demo) { Audio.corner(); }
    },

    updatePeek: function (dt) {
      var r = this.peek;
      if (!r) { return; }
      r.t += dt;

      var hiddenX = r.wallPlane - r.side * 0.62;
      var hiddenZ = r.peekZ + 0.42;
      var t = r.t;

      if (t <= r.pre) {
        r.figX = hiddenX;
        r.figZ = hiddenZ;
      } else if (t <= r.pre + r.outDur) {
        var k = M.easeOut((t - r.pre) / r.outDur);
        r.figX = M.lerp(hiddenX, r.apexX, k);
        r.figZ = M.lerp(hiddenZ, r.peekZ, k);
      } else if (t <= r.holdEnd) {
        r.figX = r.apexX;
        r.figZ = r.peekZ;
      } else if (t <= r.holdEnd + r.backDur) {
        var k2 = M.easeIn((t - r.holdEnd) / r.backDur);
        r.figX = M.lerp(r.apexX, hiddenX, k2);
        r.figZ = M.lerp(r.peekZ, hiddenZ, k2);
      } else {
        r.figX = hiddenX;
        r.figZ = hiddenZ;
      }

      /* Sound of the head clearing the wall. */
      if (!r.demo && !r.soundDone && t >= r.pre) {
        r.soundDone = true;
        Audio.peek();
      }

      if (!r.scored && t >= r.sampleAt) {
        r.scored = true;
        this.sampleHold(r);
      }

      if (t >= r.roundEnd) {
        this.peek = null;
        this.peekErr = null;
        this.peekTimer = r.demo ? M.rand(1.6, 2.8) : M.rand(0.06, 0.22);
        if (r.demo) { this.attractTimer = this.peekTimer; }
      }
    },

    /* The whole game in one function: how far, in degrees, is the reticle
       from where the head actually is when it clears the wall. */
    sampleHold: function (r) {
      var err = M.aimError(this.aim.x, this.aim.y, r.ideal.x, r.ideal.y, Scene.cx, Scene.cy, Scene.f);
      var pts = 0, verdict = "", color = C.textDim;

      if (err <= 1.5) {
        verdict = "LOCKED"; pts = Math.round(150 - err * 6.67); color = C.green;
      } else if (err <= APEX) {
        verdict = "PLACED"; pts = Math.round(140 - (err - 1.5) * 24); color = C.green;
      } else if (err <= WIDE) {
        verdict = "WIDE"; pts = Math.round(80 * (1 - (err - APEX) / (WIDE - APEX))); color = C.amber;
      } else {
        verdict = "OFF ANGLE"; pts = 0; color = C.red;
      }
      if (pts < 0) { pts = 0; }

      r.result = { err: err, verdict: verdict, points: pts };

      if (r.demo) {
        this.feedback = {
          ideal: r.ideal, aim: { x: r.ideal.x - 14, y: r.ideal.y + 10 },
          err: 1.1, verdict: "LOCKED", color: C.green, dir: r.side, points: 148, t: 0, life: 1.0
        };
        return;
      }

      this.score += pts;
      var st = this.stats;
      st.placementSum += err;
      st.placementN++;
      if (verdict === "LOCKED" || verdict === "PLACED") { st.hits++; this.streak++; }
      else { this.streak = 0; }
      if (verdict === "LOCKED" || verdict === "PLACED") { st.locks++; }
      else if (verdict === "WIDE") { st.wide++; }
      else { st.offAngles++; }

      this.feedback = {
        ideal: r.ideal,
        aim: { x: this.aim.x, y: this.aim.y },
        err: err,
        verdict: verdict,
        color: color,
        dir: r.side,
        points: pts,
        t: 0,
        life: 0.95
      };

      if (verdict === "LOCKED" || verdict === "PLACED") {
        Audio.placed(M.sat(1 - err / APEX));
      } else if (verdict === "WIDE") {
        Audio.wide();
      } else {
        Audio.offAngle();
      }
    },

    /* --------------------------- flick / discipline --------------------------- */

    spawnPop: function (kind) {
      var x, y, tries = 0;
      do {
        x = M.rand(300, 1300);
        y = M.rand(240, 610);
        tries++;
      } while (M.dist(x, y, this.aim.x, this.aim.y) < 190 && tries < 16);

      var friend = kind === "discipline" && M.chance(0.42);
      var ang = friend ? M.rand(3.9, 4.7) : M.rand(3.8, 4.8);
      var rpx = M.degToPx(ang, Scene.f);
      /* The window tightens as the phase runs: a queue of first-timers needs
         a fair first target, and the last thirty seconds should sting. */
      var prog = M.sat((this.clock - T_HOLD) / (T_FLICK - T_HOLD));
      var maxLife;
      if (kind === "discipline") {
        maxLife = M.rand(0.66, 0.90);
      } else {
        maxLife = M.lerp(0.70, 0.46, prog) + M.rand(-0.04, 0.04);
        maxLife = M.clamp(maxLife, 0.42, 0.74);
      }

      this.pop = {
        kind: kind,
        friend: friend,
        x: x,
        y: y,
        ang: ang,
        r: rpx,
        /* 3.6 px per metre per pixel of hit radius: the shoulders and the
           bottom of the bust stay inside the hit circle, so a click anywhere
           on the silhouette counts. */
        scale: rpx * 3.6,
        life: 0,
        maxLife: maxLife,
        alive: true,
        resolved: false,
        doneAt: 0,
        fade: 0
      };
      if (!friend) { Audio.peek(); }
    },

    updatePop: function (dt) {
      var p = this.pop;
      if (!p) { return; }
      p.life += dt;

      if (p.alive && p.life >= p.maxLife) {
        p.alive = false;
        p.doneAt = p.life;
        if (!p.resolved) {
          p.resolved = true;
          if (p.kind === "discipline") {
            if (p.friend) {
              this.stats.friendliesHeld++;
              this.score += 25;
              Audio.heldFire();
              this.addToast(p.x, p.y - 52, "+25 HELD FIRE", C.friend, 17);
            } else {
              this.stats.foesMissed++;
              Audio.miss();
            }
          } else {
            this.stats.flickMisses++;
            this.streak = 0;
            Audio.miss();
            this.addToast(p.x, p.y - 52, "MISS", C.red, 20);
          }
        }
      }

      if (!p.alive && p.life > p.doneAt + 0.24) {
        this.pop = null;
        this.popTimer = p.kind === "discipline" ? M.rand(0.34, 0.62) : M.rand(0.48, 0.86);
      }
    },

    popHitTest: function (x, y) {
      var p = this.pop;
      if (!p || !p.alive) { return "none"; }
      var err = M.aimError(x, y, p.x, p.y, Scene.cx, Scene.cy, Scene.f);
      if (err > p.ang) { return "none"; }
      return p.friend ? "friend" : "foe";
    },

    playPress: function () {
      if (this.freeze > 0) { return; }

      if (this.phase === "hold") {
        Audio.dry();
        this.addToast(this.aim.x, this.aim.y - 46, "NO SHOTS IN HOLD", C.textFaint, 14);
        return;
      }

      var p = this.pop;
      if (!p) { Audio.dry(); return; }

      if (!p.alive) {
        Audio.dry();
        return;
      }

      var err = M.aimError(this.aim.x, this.aim.y, p.x, p.y, Scene.cx, Scene.cy, Scene.f);
      if (err > p.ang) {
        /* A click that lands on nothing. Costs the shot, not the run. */
        Audio.dry();
        if (p.kind === "flick") {
          p.alive = false;
          p.resolved = true;
          p.doneAt = p.life;
          this.stats.flickMisses++;
          this.streak = 0;
          Audio.miss();
          this.addToast(p.x, p.y - 52, "MISS", C.red, 20);
        }
        return;
      }

      p.alive = false;
      p.resolved = true;
      p.doneAt = p.life;
      var reaction = Math.round(p.life * 1000);
      if (reaction < 1) { reaction = 1; }

      if (p.friend) {
        this.score -= 150;
        this.stats.falseTriggers++;
        this.streak = 0;
        this.shake = 14;
        this.flash = { t: 0, life: 0.5, color: "255,60,60" };
        Audio.friendlyFire();
        this.addToast(p.x, p.y - 52, "−150 FRIENDLY", C.red, 24);
      } else if (p.kind === "flick") {
        var bonus = Math.round(50 * (1 - err / p.ang));
        var pts = 100 + Math.max(0, bonus);
        this.score += pts;
        this.stats.flickHits++;
        this.stats.reactions.push(reaction);
        this.streak++;
        Audio.hit();
        this.addToast(p.x, p.y - 52, "+" + pts + "  " + reaction + "ms", C.green, 19);
      } else {
        this.score += 100;
        this.stats.foesDown++;
        this.streak++;
        this.stats.reactions.push(reaction);
        Audio.foeDown();
        this.addToast(p.x, p.y - 52, "+100", C.orange, 22);
      }
    },

    /* ------------------------------ report ------------------------------ */

    toReport: function () {
      var st = this.stats;
      var placement = st.placementN ? st.placementSum / st.placementN : null;
      var reaction = st.reactions.length ? median(st.reactions) : null;
      var disc = st.falseTriggers;

      var pScore = placement === null ? 0 : M.sat((8 - placement) / 7);
      var rScore = reaction === null ? 0 : M.sat((650 - reaction) / 380);
      var dScore = M.sat(1 - disc * 0.34);
      var comp = 0.45 * pScore + 0.30 * rScore + 0.25 * dScore;

      var grade = "D", gradeColor = C.red;
      if (comp >= 0.86) { grade = "S"; gradeColor = C.amber; }
      else if (comp >= 0.72) { grade = "A"; gradeColor = C.green; }
      else if (comp >= 0.56) { grade = "B"; gradeColor = C.cyan; }
      else if (comp >= 0.40) { grade = "C"; gradeColor = C.textDim; }

      var placementColor = C.text;
      if (placement !== null) {
        placementColor = placement <= 2 ? C.green : (placement <= 4 ? C.green : (placement <= 6.5 ? C.amber : C.red));
      }

      var submitted = Store.submit({
        score: this.score,
        initials: this.initials,
        placement: placement === null ? null : Math.round(placement * 10) / 10,
        reaction: reaction,
        discipline: disc,
        at: Date.now()
      });

      this.report = {
        score: this.score,
        placement: placement === null ? null : Math.round(placement * 10) / 10,
        placementColor: placementColor,
        reaction: reaction,
        discipline: disc,
        grade: grade,
        gradeColor: gradeColor,
        locks: st.locks,
        wide: st.wide,
        offAngles: st.offAngles,
        flickHits: st.flickHits,
        flickMisses: st.flickMisses,
        foesDown: st.foesDown,
        foesMissed: st.foesMissed,
        friendliesHeld: st.friendliesHeld,
        initials: this.initials,
        entryId: submitted.entry ? submitted.entry.id : null,
        rank: submitted.rank,
        boardCount: submitted.board.length,
        isBest: submitted.isBest
      };
      this.board = submitted.board;
      this.reportTimer = REPORT_AUTO;
      this.slotFocus = -1;
      this.setState("report");
      Audio.save();
    },

    reportPress: function () {
      var lay = Hud.reportLayout();
      var i;
      for (i = 0; i < lay.slots.length; i++) {
        if (this.inside(this.aim, lay.slots[i])) {
          this.cycleInitial(i);
          return;
        }
      }
      if (this.inside(this.aim, lay.next)) {
        this.nextPlayer();
        return;
      }
    },

    cycleInitial: function (i) {
      var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      var cur = this.report.initials.charAt(i) || "A";
      var idx = alphabet.indexOf(cur);
      idx = (idx + 1) % alphabet.length;
      var next = this.report.initials.split("");
      next[i] = alphabet.charAt(idx);
      this.applyInitials(next.join(""));
      this.slotFocus = i;
      Audio.ui();
    },

    typeInitial: function (ch) {
      if (this.slotFocus < 0) { this.slotFocus = 0; }
      var arr = (this.report.initials + "AAA").slice(0, 3).split("");
      arr[this.slotFocus] = ch;
      this.applyInitials(arr.join(""));
      this.slotFocus = this.slotFocus >= 2 ? 2 : this.slotFocus + 1;
      Audio.ui();
    },

    applyInitials: function (initials) {
      var clean = String(initials || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
      if (!clean) { clean = "AAA"; }
      this.report.initials = clean;
      this.initials = clean;
      Store.saveInitials(clean);
      if (this.report.entryId) {
        this.board = Store.rename(this.report.entryId, clean);
      }
    },

    /* ------------------------------- fx ------------------------------- */

    addToast: function (x, y, text, color, size) {
      if (this.toasts.length > 9) { this.toasts.shift(); }
      this.toasts.push({ x: x, y: y, text: text, color: color, size: size || 22, t: 0, life: 0.85 });
    },

    /* ------------------------------ draw ------------------------------ */

    draw: function () {
      var ctx = this.ctx;
      var v = this.view;
      if (!ctx || !v) { return; }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = C.void;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      ctx.save();
      ctx.setTransform(v.k, 0, 0, v.k, v.ox, v.oy);
      ctx.beginPath();
      ctx.rect(0, 0, VW, VH);
      ctx.clip();

      if (this.shake > 0.1) {
        var ang = Math.random() * Math.PI * 2;
        ctx.translate(Math.cos(ang) * this.shake, Math.sin(ang) * this.shake);
      }

      Scene.draw(ctx, this.rig, this.time);

      var guide = 1;
      if (this.state === "attract") { guide = 0.4; }
      if (this.peek) {
        Scene.drawHeadGuide(ctx, this.rig, this.peek.peekZ, guide);
        Scene.drawPeeker(ctx, this.rig, this.peek.figX, this.peek.figZ, { alpha: 1 });
        this.peekErr = this.state === "play"
          ? M.aimError(this.aim.x, this.aim.y, this.peek.ideal.x, this.peek.ideal.y, Scene.cx, Scene.cy, Scene.f)
          : null;
      } else {
        this.peekErr = null;
      }

      if (this.pop) {
        var p = this.pop;
        var fade = 1;
        if (!p.alive) { fade = Math.max(0, 1 - (p.life - p.doneAt) / 0.24) * 0.9; }
        Scene.drawContact(ctx, p.x, p.y + p.scale * 0.30, p.scale, 0.3 * fade);

        /* The hit zone is drawn, so "what counts" is never a guess. */
        ctx.save();
        ctx.globalAlpha = 0.34 * fade;
        ctx.strokeStyle = p.friend ? C.friend : C.orange;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        Scene.drawFigure(ctx, p.x, p.y, p.scale, p.friend ? "friend" : "foe", { alpha: fade, compact: true });
      }

      /* mute of the whole HUD during the transition card keeps it legible */
      Hud.draw(ctx, this);

      if (this.flash) {
        var fa = (1 - this.flash.t / this.flash.life) * 0.35;
        ctx.fillStyle = "rgba(" + this.flash.color + "," + Math.max(0, fa) + ")";
        ctx.fillRect(0, 0, VW, VH);
      }

      ctx.restore();
    }
  };

  /* ------------------------------ debug ------------------------------ */
  /* Exposed for the test harness and for anyone who wants to inspect a run.
     Never used by normal play. */
  HTA.debug = {
    game: Game,
    silent: function (on) { Audio.silent = !!on; },
    setRig: function (side, wallX, zc) {
      Game.rig = { side: side, wallX: wallX, zc: zc };
    },
    /* A peeker frozen at its apex, for screenshots and for judging the
       corner geometry without waiting for a round. */
    posePeek: function (progress, rig) {
      Game.peek = null;
      Game.spawnPeek(true, rig || null);
      Game.peek.demo = true;
      var r = Game.peek;
      r.scored = true;
      r.t = r.pre + (progress === undefined ? 0.2 : progress);
      r.figX = r.apexX;
      r.figZ = r.peekZ;
      Game.draw();
      return { ideal: r.ideal, edge: r.edgePx, rig: Game.rig };
    },
    freeze: function (on) { Game.frozenByDebug = !!on; this.silent(!!on); },
    setAim: function (x, y) { Game.aim.x = x; Game.aim.y = y; },
    aimPoint: function () { return Game.peek ? { x: Game.peek.ideal.x, y: Game.peek.ideal.y } : null; },
    peekInfo: function () {
      if (!Game.peek) { return null; }
      var r = Game.peek;
      return { side: r.side, wallX: r.wallX, zc: r.zc, edge: r.edgePx, pre: r.pre, ideal: r.ideal, t: r.t };
    },
    forcePop: function (kind, friend, x, y) {
      Game.spawnPop(kind || "flick");
      var p = Game.pop;
      if (!p) { return null; }
      p.friend = !!friend;
      p.x = x === undefined ? 900 : x;
      p.y = y === undefined ? 430 : y;
      p.life = 0.12;
      Game.draw();
      return { x: p.x, y: p.y, ang: p.ang, friend: p.friend };
    },
    popInfo: function () {
      if (!Game.pop) { return null; }
      var p = Game.pop;
      return { kind: p.kind, friend: p.friend, x: p.x, y: p.y, ang: p.ang, life: p.life, maxLife: p.maxLife, alive: p.alive };
    },
    fastForward: function (sec) {
      var steps = Math.max(1, Math.round(sec * 60));
      for (var i = 0; i < steps; i++) { Game.update(1 / 60); }
    },
    /* Advance until a predicate over the live state is true (or time runs out). */
    runUntil: function (predicate, maxSec, stepSec) {
      var step = stepSec || (1 / 60);
      var steps = Math.round((maxSec || 5) / step);
      for (var i = 0; i < steps; i++) {
        if (predicate(Game)) { return true; }
        Game.update(step);
      }
      return !!predicate(Game);
    },
    snapshot: function () {
      return {
        state: Game.state, clock: Game.clock, phase: Game.phase, score: Game.score,
        streak: Game.streak, peek: !!Game.peek, pop: !!Game.pop, report: Game.report,
        board: Game.board, freeze: Game.freeze
      };
    }
  };

  HTA.Game = Game;
})(typeof window !== "undefined" ? window : this);
