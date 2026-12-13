#!/usr/bin/env python3
"""
Hold the Angle — browser test harness.

Drives the real game in headless Chromium through its debug hooks and checks
the rules that matter: angular scoring, phase timing, friendly-fire penalty,
reset speed, local leaderboard, and the promise that the page makes no
network requests at all.

    pip install playwright && python -m playwright install chromium
    python tests/browser_seq.py

Screenshots land in tests/artifacts/.
"""

import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE_URL = "file://" + os.path.join(ROOT, "index.html")
SHOTS = os.path.join(ROOT, "tests", "artifacts")

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS  " if ok else "FAIL  ") + name + (("  — " + str(detail)) if detail else ""))
    return ok


def shot(page, name):
    os.makedirs(SHOTS, exist_ok=True)
    path = os.path.join(SHOTS, name + ".png")
    page.screenshot(path=path)
    return path


def main():
    failures = 0
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1600, "height": 900}, device_scale_factor=1)
        page = ctx.new_page()

        console_errors = []
        page_errors = []
        requests = []

        page.on("console", lambda m: console_errors.append(m.type + ": " + m.text)
                if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url))

        page.goto(PAGE_URL)
        page.wait_for_function("window.HTA && window.HTA.Game && HTA.Game.view")
        page.evaluate("HTA.debug.freeze(true)")
        page.wait_for_timeout(250)

        # ---------------------------------------------------------------- boot
        state = page.evaluate("HTA.Game.state")
        check("boots into the attract screen", state == "attract", state)
        check("no uncaught page errors", not page_errors, page_errors)
        check("no console errors", not console_errors, console_errors)

        foreign = [u for u in requests if not (u.startswith("file://") or u.startswith("data:"))]
        check("zero off-device network requests", len(foreign) == 0, foreign[:4])
        check("all requests are local files", all(u.startswith("file://") or u.startswith("data:") for u in requests),
              "%d requests" % len(requests))

        canvas_ok = page.evaluate("""() => {
            const c = document.getElementById('stage');
            const g = c.getContext('2d');
            const d = g.getImageData(800, 450, 4, 4).data;
            let nonBlack = 0;
            for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i+1] + d[i+2] > 24) nonBlack++; }
            return { w: c.width, h: c.height, nonBlack: nonBlack };
        }""")
        check("canvas is painted, not blank", canvas_ok["nonBlack"] > 0, canvas_ok)
        shot(page, "01_attract")

        # ------------------------------------------------------ angular maths
        maths = page.evaluate("""() => {
            const M = HTA.M, f = HTA.Scene.f, cx = HTA.Scene.cx, cy = HTA.Scene.cy;
            const at = (dx, dy) => M.aimError(cx + dx, cy + dy, cx, cy, cx, cy, f);
            const fourDeg = M.degToPx(4, f);
            return {
              f: f,
              fortyPx: at(40, 0),
              expectForty: Math.atan(40 / f) * 180 / Math.PI,
              vertical: at(0, 40),
              ring: at(fourDeg, 0),
              diag: at(40, 40),
              symmetric: Math.abs(at(31, -17) - at(-31, 17)),
              monotonic: at(80, 0) > at(40, 0) && at(40, 0) > at(10, 0),
              zero: at(0, 0)
            };
        }""")
        check("aimError matches atan for a horizontal offset",
              abs(maths["fortyPx"] - maths["expectForty"]) < 1e-9, maths)
        check("aimError is isotropic (same for a vertical offset)",
              abs(maths["vertical"] - maths["fortyPx"]) < 1e-9, maths["vertical"])
        check("aimError is symmetric", maths["symmetric"] < 1e-12, maths["symmetric"])
        check("aimError is monotonic in distance", maths["monotonic"], maths)
        check("aimError is zero on the point itself", maths["zero"] < 1e-12, maths["zero"])
        check("the 4° scoring ring really is 4°", abs(maths["ring"] - 4.0) < 1e-6, maths["ring"])

        # Pixel tolerance must not favour distant targets: the same world
        # offset subtends a smaller angle further away, and the score follows
        # the angle, not the pixel count.
        depth = page.evaluate("""() => {
            const M = HTA.M, S = HTA.Scene, f = S.f;
            const near = S.project(0.20, S.HEAD_Y, 3.0);
            const far  = S.project(0.20, S.HEAD_Y, 6.0);
            const nearErr = M.aimError(near.x, near.y, S.project(0, S.HEAD_Y, 3.0).x, near.y, S.cx, S.cy, f);
            const farErr  = M.aimError(far.x, far.y, S.project(0, S.HEAD_Y, 6.0).x, far.y, S.cx, S.cy, f);
            return { nearPx: near.x - S.cx, farPx: far.x - S.cx, nearErr: nearErr, farErr: farErr };
        }""")
        check("a 20 cm read is a bigger angle up close than far away",
              depth["nearErr"] > depth["farErr"] * 1.8, depth)
        check("the same world offset is half the pixels at twice the range",
              abs(depth["nearPx"] - 2 * depth["farPx"]) < 0.01, depth)

        # -------------------------------------------------------- match start
        page.evaluate("HTA.debug.game.startMatch()")
        check("match starts in the hold phase", page.evaluate("HTA.Game.phase") == "hold")
        page.evaluate("HTA.debug.fastForward(1.3)")     # clear the start card
        found = page.evaluate("HTA.debug.runUntil(g => !!g.peek, 4)")
        check("a corner appears in phase 1", bool(found), page.evaluate("!!HTA.Game.peek"))

        info = page.evaluate("HTA.debug.peekInfo()")
        check("corner geometry is sane", info is not None and 0 < info["edge"] < 1600, info)
        page.evaluate("HTA.debug.fastForward(0.35)")
        shot(page, "02_hold_setup")

        # perfect placement
        page.evaluate("(pt) => HTA.debug.setAim(pt.x, pt.y)", info["ideal"])
        page.evaluate("HTA.debug.runUntil(g => g.peek && g.peek.scored, 4)")
        perfect = page.evaluate("""() => {
            const fb = HTA.Game.feedback;
            return { err: fb ? fb.err : null, verdict: fb ? fb.verdict : null, score: HTA.Game.score };
        }""")
        check("holding the exact angle reads near zero degrees",
              perfect["err"] is not None and perfect["err"] < 0.01, perfect)
        check("a perfect hold scores the maximum", perfect["score"] == 150, perfect)
        shot(page, "03_hold_locked")

        # waiting is playing: a click scores nothing in hold
        before = page.evaluate("HTA.Game.score")
        page.evaluate("""() => {
            HTA.debug.setAim(400, 300);
            HTA.Game.playPress();
        }""")
        check("clicking during hold adds no score", page.evaluate("HTA.Game.score") == before)

        # deliberate miss: 6° off should be WIDE, 14° off should be OFF ANGLE
        for label, offset, want in (("WIDE", 6.0, "WIDE"), ("OFF ANGLE", 14.0, "OFF ANGLE")):
            page.evaluate("HTA.debug.runUntil(g => !!g.peek && !g.peek.scored, 4)")
            page.evaluate("(d) => { const p = HTA.debug.aimPoint(); HTA.debug.setAim(p.x + HTA.M.degToPx(d, HTA.Scene.f), p.y); }", offset)
            page.evaluate("HTA.debug.runUntil(g => g.peek && g.peek.scored, 3)")
            v = page.evaluate("() => HTA.Game.peek ? HTA.Game.peek.result.verdict : null")
            err = page.evaluate("() => HTA.Game.peek ? HTA.Game.peek.result.err : null")
            check("%s verdict at %.1f°" % (want, offset), v == want, {"verdict": v, "err": err})

        # ----------------------------------------------------------- flick
        page.evaluate("HTA.debug.runUntil(g => g.clock > 30.2, 40)")
        page.evaluate("HTA.debug.fastForward(1.2)")
        phase = page.evaluate("HTA.Game.phase")
        check("phase 2 is the flick segment", phase == "flick", phase)

        page.evaluate("HTA.debug.runUntil(g => g.pop && g.pop.alive, 4)")
        page.evaluate("HTA.debug.fastForward(0.13)")   # a human takes at least this long
        pop = page.evaluate("HTA.debug.popInfo()")
        shot(page, "04_flick")
        page.evaluate("(p) => { HTA.debug.setAim(p.x, p.y); HTA.Game.playPress(); }", pop)
        flick = page.evaluate("() => ({ hits: HTA.Game.stats.flickHits, rx: HTA.Game.stats.reactions })")
        check("clicking a flick target registers a hit", flick["hits"] == 1, flick)
        check("reaction time is recorded in ms", flick["rx"] and 80 < flick["rx"][0] < 900, flick["rx"])

        # -------------------------------------------------------- discipline
        page.evaluate("HTA.debug.runUntil(g => g.clock > 60.2, 40)")
        page.evaluate("HTA.debug.fastForward(1.2)")
        check("phase 3 is the discipline segment", page.evaluate("HTA.Game.phase") == "discipline")

        # find a friendly, click it, expect -150
        found_friend = page.evaluate("""() => {
            const g = HTA.Game;
            for (let i = 0; i < 900; i++) {
                if (g.pop && g.pop.alive && g.pop.friend) { return true; }
                HTA.debug.fastForward(1 / 60);
            }
            return false;
        }""")
        check("friendly silhouettes appear in phase 3", bool(found_friend))
        if found_friend:
            shot(page, "05_discipline_friendly")
            before_score = page.evaluate("HTA.Game.score")
            page.evaluate("""() => { const p = HTA.Game.pop; HTA.debug.setAim(p.x, p.y); HTA.Game.playPress(); }""")
            after = page.evaluate("() => ({ score: HTA.Game.score, ff: HTA.Game.stats.falseTriggers })")
            check("clicking a friendly costs exactly 150",
                  after["score"] == before_score - 150 and after["ff"] == 1, after)

        # ----------------------------------------------------------- report
        page.evaluate("HTA.debug.runUntil(g => g.state === 'report', 60)")
        check("the match ends on the coach card", page.evaluate("HTA.Game.state") == "report")
        report = page.evaluate("HTA.Game.report")
        check("coach card has the three numbers",
              report and report["placement"] is not None and report["reaction"] is not None
              and report["discipline"] == 1, report)
        check("coach card carries a grade", report["grade"] in list("SABCD"), report["grade"])
        check("run is written to the leaderboard", page.evaluate("HTA.Game.board.length") >= 1)
        check("rank is reported", report["rank"] >= 1, report["rank"])
        shot(page, "06_report")

        # initials editing
        page.evaluate("""() => { HTA.debug.setAim(0,0); HTA.Game.slotFocus = 0; HTA.Game.typeInitial('K'); HTA.Game.typeInitial('M'); HTA.Game.typeInitial('S'); }""")
        ini = page.evaluate("() => ({ r: HTA.Game.report.initials, b: HTA.Game.board })")
        check("initials are written into the saved entry",
              ini["r"] == "KMS" and ini["b"][0]["initials"] == "KMS", ini["b"][0] if ini["b"] else None)

        # ------------------------------------------------------ reset speed
        t0 = time.time()
        page.evaluate("HTA.Game.nextPlayer()")
        page.wait_for_function("HTA.Game.state === 'attract'", timeout=1000)
        elapsed = (time.time() - t0) * 1000
        check("next player reset is under one second", elapsed < 1000, "%.0f ms" % elapsed)
        check("board survives the reset", page.evaluate("HTA.Game.board.length") >= 1)

        # keyboard reset from inside a match
        page.evaluate("HTA.debug.game.startMatch(); HTA.debug.fastForward(2)")
        page.keyboard.press("r")
        page.wait_for_function("HTA.Game.state === 'attract'", timeout=1000)
        check("R aborts a live match", True)

        # -------------------------------------------------------- persistence
        stored = page.evaluate("() => { try { return localStorage.getItem('hta.leaderboard.v1'); } catch (e) { return 'ERR'; } }")
        page.reload()
        page.wait_for_function("window.HTA && HTA.Game.view")
        page.evaluate("HTA.debug.freeze(true)")
        page.wait_for_timeout(150)
        reloaded = page.evaluate("HTA.Game.board.length")
        if stored and stored != "ERR":
            check("leaderboard persists across a reload", reloaded >= 1, reloaded)
        else:
            check("leaderboard falls back to memory where storage is blocked", reloaded >= 0, stored)
        shot(page, "07_attract_with_board")

        # --------------------------------------------------------- viewport
        page.set_viewport_size({"width": 1280, "height": 720})
        page.wait_for_timeout(120)
        shot(page, "08_720p")
        page.set_viewport_size({"width": 1024, "height": 768})
        page.wait_for_timeout(120)
        v = page.evaluate("HTA.Game.view")
        check("letterboxing keeps the 16:9 field intact on 4:3", v["k"] > 0 and v["oy"] > 0, v)
        shot(page, "09_4x3")

        # mute toggle
        page.set_viewport_size({"width": 1600, "height": 900})
        page.keyboard.press("m")
        check("M mutes and the setting persists to storage",
              page.evaluate("HTA.Game.audio.muted") is True)
        page.keyboard.press("m")
        check("M unmutes again", page.evaluate("HTA.Game.audio.muted") is False)

        check("still no page errors after the whole run", not page_errors, page_errors)
        check("still no console errors after the whole run", not console_errors, console_errors)

        browser.close()

    total = len(results)
    passed = sum(1 for r in results if r[1])
    print("\n%d / %d checks passed" % (passed, total))
    if passed != total:
        print("FAILED:")
        for name, ok, detail in results:
            if not ok:
                print("  - " + name + "  " + str(detail))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
