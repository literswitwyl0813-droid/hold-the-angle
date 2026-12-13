/*!
 * Hold the Angle — audio.js
 * Every sound is synthesised at runtime with the Web Audio API.
 * There are no audio files, no base64 blobs and no network requests.
 */
(function (global) {
  "use strict";

  var HTA = global.HTA || (global.HTA = {});

  var AudioKit = {
    ctx: null,
    master: null,
    comp: null,
    noiseBuf: null,
    muted: false,
    silent: false,
    enabled: true,

    /* Must run inside a user gesture on most browsers. Safe to call often. */
    ensure: function () {
      if (this.silent) { return null; }
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          try { this.ctx.resume(); } catch (e) { /* ignore */ }
        }
        return this.ctx;
      }
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) { this.enabled = false; return null; }
      try {
        var ctx = new AC();
        var solo = ctx.createGain();
        solo.gain.value = this.muted ? 0 : 0.5;

        /* A gentle limiter so a friendly-fire buzz over a hit sound never clips. */
        if (ctx.createDynamicsCompressor) {
          var comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -16;
          comp.knee.value = 12;
          comp.ratio.value = 8;
          comp.attack.value = 0.002;
          comp.release.value = 0.22;
          solo.connect(comp);
          comp.connect(ctx.destination);
          this.comp = comp;
        } else {
          solo.connect(ctx.destination);
        }

        this.ctx = ctx;
        this.master = solo;
        this.noiseBuf = this._makeNoise(ctx, 0.8);
        return ctx;
      } catch (e) {
        this.enabled = false;
        return null;
      }
    },

    setMuted: function (m) {
      this.muted = !!m;
      if (this.ctx) {
        var t = this.ctx.currentTime;
        try {
          this.master.gain.cancelScheduledValues(t);
          this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, 0.02);
        } catch (e) { /* ignore */ }
      }
    },

    toggle: function () { this.setMuted(!this.muted); return this.muted; },

    _makeNoise: function (ctx, seconds) {
      var len = Math.floor(ctx.sampleRate * seconds);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      return buf;
    },

    _t: function () { return this.ctx ? this.ctx.currentTime : 0; },

    /* One oscillator voice with an exponential-ish envelope. */
    _tone: function (o) {
      var ctx = this.ctx;
      if (!ctx) { return; }
      var t0 = this._t() + (o.delay || 0);
      var dur = o.dur || 0.1;
      var osc = null;
      try { osc = ctx.createOscillator(); } catch (e) { return; }
      var g = ctx.createGain();
      osc.type = o.type || "sine";
      osc.frequency.setValueAtTime(o.f, t0);
      if (o.f2 && o.f2 !== o.f) {
        try { osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + dur); }
        catch (e) { /* ignore */ }
      }
      var peak = o.gain === undefined ? 0.25 : o.gain;
      var atk = o.attack === undefined ? 0.004 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + atk + dur + 0.03);
    },

    /* Filtered noise burst. */
    _noise: function (o) {
      var ctx = this.ctx;
      if (!ctx || !this.noiseBuf) { return; }
      var t0 = this._t() + (o.delay || 0);
      var dur = o.dur || 0.1;
      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      var filt = ctx.createBiquadFilter();
      filt.type = o.filter || "bandpass";
      filt.frequency.setValueAtTime(o.f || 1400, t0);
      if (o.f2) {
        try { filt.frequency.exponentialRampToValueAtTime(Math.max(40, o.f2), t0 + dur); }
        catch (e) { /* ignore */ }
      }
      filt.Q.value = o.q === undefined ? 1.2 : o.q;
      var g = ctx.createGain();
      var peak = o.gain === undefined ? 0.2 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (o.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.master);
      src.start(t0, Math.random() * 0.4);
      src.stop(t0 + dur + 0.03);
    },

    /* ------------------------------ cues ------------------------------ */

    ui: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 1180, dur: 0.045, type: "sine", gain: 0.09 });
    },

    start: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 150, f2: 640, dur: 0.42, type: "sawtooth", gain: 0.13, attack: 0.03 });
      this._tone({ f: 300, f2: 1280, dur: 0.42, type: "sine", gain: 0.07, attack: 0.05 });
      this._noise({ f: 500, f2: 3200, dur: 0.35, gain: 0.10, q: 0.8 });
    },

    /* "Corner is set" — a soft mechanical settle. */
    corner: function () {
      if (!this.ensure()) { return; }
      this._noise({ f: 2600, dur: 0.045, gain: 0.07, q: 2.4 });
      this._tone({ f: 96, f2: 62, dur: 0.11, type: "sine", gain: 0.12 });
    },

    peek: function () {
      if (!this.ensure()) { return; }
      this._noise({ f: 700, f2: 2600, dur: 0.20, gain: 0.10, q: 0.9, attack: 0.012 });
      this._tone({ f: 1500, f2: 900, dur: 0.06, type: "triangle", gain: 0.05 });
    },

    /* Verdicts on a hold sample. precision 0..1 */
    placed: function (precision) {
      if (!this.ensure()) { return; }
      var p = Math.max(0, Math.min(1, precision === undefined ? 0.5 : precision));
      var base = 660 + p * 260;
      this._tone({ f: base, dur: 0.11, type: "triangle", gain: 0.16 });
      this._tone({ f: base * 1.5, dur: 0.16, type: "triangle", gain: 0.12, delay: 0.045 });
      if (p > 0.72) {
        this._tone({ f: base * 2, dur: 0.20, type: "sine", gain: 0.09, delay: 0.09 });
      }
    },

    wide: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 420, f2: 260, dur: 0.16, type: "square", gain: 0.10 });
      this._noise({ f: 900, f2: 400, dur: 0.12, gain: 0.06, q: 1.6 });
    },

    offAngle: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 190, f2: 110, dur: 0.22, type: "sine", gain: 0.16 });
      this._noise({ f: 300, f2: 180, dur: 0.16, gain: 0.07, filter: "lowpass" });
    },

    hit: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 1000, dur: 0.05, type: "square", gain: 0.10 });
      this._noise({ f: 3400, dur: 0.05, gain: 0.09, q: 1.0 });
    },

    /* Dry fire: a click that scores nothing, teaching "hold is not shoot". */
    dry: function () {
      if (!this.ensure()) { return; }
      this._noise({ f: 1800, dur: 0.025, gain: 0.05, q: 3 });
      this._tone({ f: 320, dur: 0.03, type: "square", gain: 0.03 });
    },

    miss: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 260, f2: 180, dur: 0.13, type: "sine", gain: 0.11 });
    },

    foeDown: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 720, f2: 520, dur: 0.07, type: "square", gain: 0.11 });
      this._tone({ f: 120, f2: 70, dur: 0.16, type: "sine", gain: 0.16 });
    },

    friendlyFire: function () {
      if (!this.ensure()) { return; }
      /* Deliberately unpleasant: a low, detuned buzz plus a crash. */
      this._tone({ f: 180, f2: 62, dur: 0.46, type: "sawtooth", gain: 0.20, attack: 0.006 });
      this._tone({ f: 187, f2: 58, dur: 0.46, type: "sawtooth", gain: 0.15, attack: 0.006 });
      this._noise({ f: 1200, f2: 180, dur: 0.34, gain: 0.16, filter: "lowpass" });
    },

    heldFire: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 880, dur: 0.07, type: "sine", gain: 0.07 });
      this._tone({ f: 1320, dur: 0.09, type: "sine", gain: 0.045, delay: 0.05 });
    },

    phaseUp: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 520, dur: 0.09, type: "triangle", gain: 0.10 });
      this._tone({ f: 780, dur: 0.12, type: "triangle", gain: 0.10, delay: 0.09 });
    },

    tick: function (last) {
      if (!this.ensure()) { return; }
      this._tone({ f: last ? 1400 : 1050, dur: 0.05, type: "square", gain: last ? 0.10 : 0.06 });
    },

    timeUp: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 880, dur: 0.16, type: "triangle", gain: 0.12 });
      this._tone({ f: 660, dur: 0.18, type: "triangle", gain: 0.11, delay: 0.16 });
      this._tone({ f: 440, dur: 0.40, type: "triangle", gain: 0.11, delay: 0.34 });
    },

    save: function () {
      if (!this.ensure()) { return; }
      this._tone({ f: 700, dur: 0.08, type: "sine", gain: 0.09 });
      this._tone({ f: 1050, dur: 0.10, type: "sine", gain: 0.08, delay: 0.07 });
      this._tone({ f: 1400, dur: 0.18, type: "sine", gain: 0.07, delay: 0.14 });
    }
  };

  HTA.AudioKit = AudioKit;
})(typeof window !== "undefined" ? window : this);
