#!/usr/bin/env python3
"""Hold the Angle — balance simulation.

Plays complete 90-second runs with a scripted "human" so the scoring can be
sanity-checked across many seeds: reaction delay, a placement error drawn from
a normal distribution, and occasional trigger-discipline mistakes.

A strong bot should approach the grade ceiling, an average one should land in
the middle, and a sloppy one should not.

    python tests/balance_sim.py [runs]
"""

import json
import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")

# skill profiles: (name, placement sigma in degrees, reaction mean ms, reaction sd ms,
#                  friendly-fire chance per friendly, flick miss chance)
PROFILES = [
    ("strong", 1.3, 300, 45, 0.02, 0.10),
    ("average", 2.4, 430, 70, 0.10, 0.22),
    ("casual", 3.6, 560, 95, 0.22, 0.40),
]

BOT_JS = """
(args) => {
  const g = HTA.debug.game;
  const M = HTA.M, S = HTA.Scene;
  const [sigma, rxMu, rxSd, ffChance, missChance, seed] = args;
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const nrm = () => {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const jitter = (pt, sdDeg) => {
    const a = rnd() * Math.PI * 2;
    const r = M.degToPx(Math.abs(nrm()) * sdDeg, S.f);
    return { x: pt.x + Math.cos(a) * r, y: pt.y + Math.sin(a) * r };
  };

  HTA.debug.silent(true);
  g.startMatch();

  let holdPlan = null;      // {round, at}
  let plannedFor = null;
  let plan = null;
  let guard = 0;

  while (g.state === 'play' && guard++ < 20000) {
    const dt = 1 / 60;

    // ---- hold: place after a human delay, on the angle, with error
    if (g.peek && !g.peek.demo) {
      if (!holdPlan || holdPlan.round !== g.peek) {
        holdPlan = { round: g.peek, at: g.peek.t + 0.25 + rnd() * 0.30 };
      }
      if (g.peek.t >= holdPlan.at && g.peek.t < g.peek.sampleAt) {
        const p = jitter(g.peek.ideal, sigma);
        HTA.debug.setAim(p.x, p.y);
      } else if (g.peek.t < holdPlan.at) {
        HTA.debug.setAim(800, 450);
      }
    }

    // ---- flick / discipline: wait, then click (or hold fire)
    if (g.pop && g.pop.alive) {
      if (plannedFor !== g.pop) {
        const rx = rxMu + nrm() * rxSd;
        plannedFor = g.pop;
        plan = {
          at: g.pop.life + Math.max(0.16, rx / 1000),
          skip: g.pop.friend ? (rnd() > ffChance) : (rnd() < missChance),
          done: false
        };
      }
      if (!plan.done && g.pop.life >= plan.at) {
        plan.done = true;
        if (!plan.skip) {
          const p = jitter({ x: g.pop.x, y: g.pop.y }, g.pop.ang * 0.35);
          HTA.debug.setAim(p.x, p.y);
          g.playPress();
        }
      }
    }

    g.update(dt);
  }

  // let the match finish into the coach card
  let guard2 = 0;
  while (g.state !== 'report' && guard2++ < 600) { g.update(1 / 60); }

  const r = g.report;
  return {
    state: g.state,
    score: r ? r.score : null,
    placement: r ? r.placement : null,
    reaction: r ? r.reaction : null,
    discipline: r ? r.discipline : null,
    grade: r ? r.grade : null,
    locks: r ? r.locks : null,
    wide: r ? r.wide : null,
    offAngles: r ? r.offAngles : null,
    flickHits: r ? r.flickHits : null,
    flickMisses: r ? r.flickMisses : null,
    foesDown: r ? r.foesDown : null,
    friendliesHeld: r ? r.friendliesHeld : null,
    falseTriggers: r ? r.discipline : null
  };
}
"""


def main():
    runs = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    ok = True
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1600, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL)
        pg.wait_for_function("window.HTA && window.HTA.Game && HTA.Game.view")
        pg.evaluate("HTA.debug.freeze(true)")

        for name, sigma, rxmu, rxsd, ff, miss in PROFILES:
            scores = []
            for i in range(runs):
                pg.evaluate("HTA.Game.resetToAttract()")
                out = pg.evaluate(BOT_JS, [sigma, rxmu, rxsd, ff, miss, 1234 + i * 7919])
                scores.append(out)
                print("%-8s run %d  score %-6s grade %s  place %-5s react %-5s disc %s  "
                      "locks %s wide %s off %s  flick %s/%s  foes %s held %s"
                      % (name, i + 1, out["score"], out["grade"], out["placement"],
                         out["reaction"], out["discipline"], out["locks"], out["wide"],
                         out["offAngles"], out["flickHits"], out["flickMisses"],
                         out["foesDown"], out["friendliesHeld"]))
            for s in scores:
                if s["state"] != "report" or s["score"] is None:
                    ok = False
                    print("  FAIL: run did not reach the coach card", s)

        if errs:
            ok = False
            print("PAGE ERRORS:", errs)
        b.close()
    print("\nbalance simulation:", "OK" if ok else "FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
