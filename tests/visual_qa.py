#!/usr/bin/env python3
"""Hold the Angle — visual QA.

Renders a fixed set of game states with a forced corner rig, so the layout can
be reviewed without playing a match and screenshots are comparable between
runs.

    python tests/visual_qa.py
"""

import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
OUT = os.path.join(ROOT, "tests", "artifacts")


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1)
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL)
        pg.wait_for_function("window.HTA && window.HTA.Game && HTA.Game.view")
        pg.evaluate("HTA.debug.freeze(true)")
        pg.wait_for_timeout(200)

        def shot(name):
            pg.screenshot(path=os.path.join(OUT, name + ".png"))
            print("saved", name)

        # attract, empty board
        pg.evaluate("HTA.debug.game.attractTimer = 999; HTA.debug.game.peek = null; HTA.debug.game.demoAim = null; HTA.Game.draw()")
        shot("qa_attract")

        # corner on the left, head at its apex
        pg.evaluate("HTA.debug.game.startMatch()")
        pg.evaluate("HTA.debug.fastForward(1.3)")
        info = pg.evaluate("HTA.debug.posePeek(0.2, {side: 1, wallX: 1.75, zc: 3.15, peekOut: 0.055})")
        pg.evaluate("HTA.debug.setAim(%f, %f)" % (info["ideal"]["x"], info["ideal"]["y"]))
        pg.evaluate("HTA.Game.draw()")
        print("left rig:", info["rig"], "edge", round(info["edge"], 1))
        shot("qa_hold_apex")

        # corner on the right
        info = pg.evaluate("HTA.debug.posePeek(0.2, {side: -1, wallX: 1.95, zc: 3.30, peekOut: 0.05})")
        pg.evaluate("HTA.debug.setAim(%f, %f)" % (info["ideal"]["x"], info["ideal"]["y"]))
        pg.evaluate("HTA.Game.draw()")
        print("right rig:", info["rig"], "edge", round(info["edge"], 1))
        shot("qa_hold_apex_right")

        # the head just clearing the wall (mid-peek)
        info = pg.evaluate("HTA.debug.posePeek(0.06, {side: 1, wallX: 1.75, zc: 3.15, peekOut: 0.055})")
        pg.evaluate("""() => {
            const g = HTA.Game, p = HTA.debug.aimPoint();
            g.peek.figX = g.peek.wallPlane + g.peek.side * 0.02;
            g.peek.figZ = g.peek.peekZ + 0.10;
            HTA.debug.setAim(p.x, p.y);
            g.draw();
        }""")
        shot("qa_hold_emerging")

        # verdict ghost, 4.9 degrees wide
        info = pg.evaluate("HTA.debug.posePeek(0.2, {side: 1, wallX: 1.75, zc: 3.15, peekOut: 0.055})")
        pg.evaluate("""(pt) => {
            HTA.debug.setAim(pt.x + 74, pt.y + 14);
            HTA.Game.feedback = { ideal: {x: pt.x, y: pt.y}, aim: {x: pt.x + 74, y: pt.y + 14},
              err: 4.9, verdict: "WIDE", color: HTA.C.amber, dir: 1, points: 68, t: 0, life: 99 };
            HTA.Game.draw();
        }""", info["ideal"])
        shot("qa_verdict_wide")

        # phase transition card
        pg.evaluate("HTA.Game.peek = null; HTA.Game.pop = null")
        pg.evaluate("""() => {
            const g = HTA.Game;
            g.phase = 'flick';
            g.banner = { title: 'FLICK', sub: 'HALF-SECOND WINDOWS · CLICK THE TARGET', color: HTA.C.amber, t: 0.28, dur: 1.25 };
            g.freeze = 0.7;
            g.draw();
        }""")
        shot("qa_banner")
        pg.evaluate("HTA.debug.game.peek = null; HTA.debug.game.feedback = null; HTA.debug.game.banner = null")
        pg.evaluate("HTA.Game.phase = 'flick'")
        pg.evaluate("HTA.debug.forcePop('flick', false, 980, 420)")
        pg.evaluate("HTA.debug.setAim(980, 420)")
        pg.evaluate("HTA.Game.draw()")
        shot("qa_flick_foe")

        # discipline: a friendly, crosshair deliberately off it
        pg.evaluate("HTA.Game.phase = 'discipline'; HTA.Game.pop = null")
        pg.evaluate("HTA.debug.forcePop('discipline', true, 700, 460)")
        pg.evaluate("HTA.debug.setAim(1080, 560)")
        pg.evaluate("HTA.Game.draw()")
        shot("qa_discipline_friend")

        # discipline: a foe
        pg.evaluate("HTA.Game.pop = null")
        pg.evaluate("HTA.debug.forcePop('discipline', false, 700, 460)")
        pg.evaluate("HTA.debug.setAim(1080, 560)")
        pg.evaluate("HTA.Game.draw()")
        shot("qa_discipline_foe")

        # report card with a plausible run
        pg.evaluate("""() => {
            const g = HTA.Game;
            g.stats = { placementSum: 2.9 * 14, placementN: 14, locks: 7, wide: 5, offAngles: 2,
                        hits: 12, reactions: [214,238,262,301,226,251,289], flickHits: 12, flickMisses: 4,
                        foesDown: 8, foesMissed: 2, friendliesHeld: 6, falseTriggers: 1 };
            g.score = 3184;
            g.clock = 90;
            g.toReport();
            g.stateT = 1;
            g.reportTimer = 21.4;
            g.draw();
        }""")
        shot("qa_report")

        # attract with a full board
        pg.evaluate("HTA.Game.resetToAttract(); HTA.Game.attractTimer = 999; HTA.Game.peek = null")
        pg.evaluate("""() => {
            const g = HTA.Game;
            g.board = [
              {id:'a',score:4210,initials:'KMS',placement:1.9,reaction:228,discipline:0},
              {id:'b',score:3980,initials:'ACE',placement:2.2,reaction:241,discipline:1},
              {id:'c',score:3502,initials:'LRY',placement:2.6,reaction:250,discipline:0},
              {id:'d',score:3184,initials:'AAA',placement:2.9,reaction:251,discipline:1},
              {id:'e',score:2870,initials:'JET',placement:3.4,reaction:268,discipline:2},
              {id:'f',score:2540,initials:'BIN',placement:3.9,reaction:289,discipline:1},
              {id:'g',score:2110,initials:'YOU',placement:4.4,reaction:301,discipline:3}
            ];
            g.highlightRow = 2;
            g.draw();
        }""")
        shot("qa_attract_board")

        if errs:
            print("PAGE ERRORS:", errs)
            return 1
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
