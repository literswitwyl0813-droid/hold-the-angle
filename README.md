# Hold the Angle

**A 90-second booth game that scores where you aimed before the peek — in degrees, not in clicks per second.**

Built for the Cloud9 × JetBrains *Sky's The Limit* Hackathon, Category 3 (Event Mini Game).
Author: **Lee Yebeen**. Licence: MIT. Dependencies: none.

![Attract screen](screenshots/01-attract.png)

---

## 1. The idea

Every aim trainer in a booth measures the same thing: how fast you move the mouse
to a target. But when a coach reviews a player's aim, speed is the last thing they
mention. The first thing they mention is **placement** — an angle held too wide, a
crosshair floating at chest height, a player who peeks before they are ready.

Hold the Angle measures only that. You are given a corner. You put the crosshair
just past it, at head height, and you **wait**. A head leans out for half a
second. You never click. The score is the **angle you were off by**, in degrees,
at the exact moment the head cleared the wall.

> A player who clicks during the hold scores nothing. The only way to score is to
> stand in the right place and be patient. That single rule produces the behaviour
> the game is named after.

## 2. Play it

No build step, no server, no network.

```
git clone https://github.com/literswitwyl0813-droid/hold-the-angle.git
open index.html        # or: just double-click index.html
```

That is the whole installation. The game runs from `file://` on a machine with no
internet connection, which is the point: a booth should never depend on the venue's
Wi-Fi.

| Input | Action |
| --- | --- |
| Mouse | Aim. **Nothing else is needed.** |
| Click | Start a run · click a target · press NEXT PLAYER |
| `R` | Reset — starts a run from the attract screen, abandons a live one, moves the queue along |
| `M` | Mute / unmute (remembered) |
| `F` | Fullscreen |
| `Esc` | Abandon a live run |

## 3. One run

The clock is fixed at **90 seconds**. Three segments, then a coach card.

| Time | Segment | What you do | What is scored |
| --- | --- | --- | --- |
| 0–30 s | **HOLD** | Rest the crosshair just past a corner, at head height, and do not click. A head leans out for 0.48 s and drops back. | The angle between your crosshair and the head centre when it clears the wall. **4° is a hit, 10° is a lost duel.** |
| 30–60 s | **FLICK** | Targets appear for about half a second, tightening to 0.46 s as the phase runs. Click them. | Hit or miss inside the target's angular radius, plus reaction time in milliseconds. |
| 60–90 s | **DISCIPLINE** | Hostiles and friendlies walk out between targets. | A hostile is +100. **A friendly is −150.** A friendly you let pass is +25. |

Then the **coach card**: three numbers a coach would actually say out loud, plus a
grade.

| Metric | Meaning |
| --- | --- |
| `PLACEMENT` | Average angular error of every hold sample, in degrees |
| `REACTION` | Median reaction, in milliseconds |
| `DISCIPLINE` | Number of friendlies you shot |

The grade (S / A / B / C / D) is a weighted function of those three numbers — not of
the point total, so a run cannot buy a grade by farming one phase.

### Scoring in detail

| Event | Points |
| --- | --- |
| Hold, ≤ 1.5° | 140–150 (LOCKED) |
| Hold, 1.5°–4° | 80–140 (PLACED) |
| Hold, 4°–10° | 0–80 (WIDE) |
| Hold, > 10° | 0 (OFF ANGLE) |
| Flick hit | 100 + up to 50 for speed |
| Flick miss | 0 |
| Hostile clicked | +100 |
| Friendly clicked | **−150** |
| Friendly let pass | +25 |

A perfect run is worth roughly 7,000 points. A first-timer lands somewhere around
2,000–3,000.

## 4. Why the score is an angle

The camera is a pinhole: every screen point becomes a unit direction, and the
error is the angle between two directions:

```js
// src/core.js
aimError: function (ax, ay, bx, by, cx, cy, f) {
  var aX = (ax - cx) / f, aY = -(ay - cy) / f;
  var bX = (bx - cx) / f, bY = -(by - cy) / f;
  var la = Math.sqrt(aX * aX + aY * aY + 1);
  var lb = Math.sqrt(bX * bX + bY * bY + 1);
  var dot = (aX * bX + aY * bY + 1) / (la * lb);
  return Math.acos(M.clamp(dot, -1, 1)) * DEG;   // DEG = 180 / Math.PI
}
```

A pixel-distance score would make a target two metres further away quietly easier,
because it is drawn smaller. An angular score does not: a four-degree read is four
degrees at three metres or at eight. The test suite pins this down
(`tests/browser_seq.py`, "a 20 cm read is a bigger angle up close than far away",
"the same world offset is half the pixels at twice the range").

The room is drawn with the same projection, so the corner you aim at on screen **is**
the geometry the score is computed from — not a picture of it.

![Hold segment](screenshots/02-hold.png)

## 5. Booth design

The game is built for a queue, not for a leaderboard site.

| Booth problem | What the game does |
| --- | --- |
| Long instructions | Three lines on the attract screen. No tutorial, no login, no menu. |
| Between players | `NEXT PLAYER` or `R`. Back to the attract screen in about 200 ms. |
| Nobody at the machine | The coach card returns to the attract screen by itself after 30 s. |
| A blank screen in a queue | The attract screen runs a silent demonstration: a head peeks, a pale reticle is already resting on the angle, and the local leaderboard cycles underneath. |
| No Wi-Fi | Zero network requests. No fonts, no images, no analytics, no CDN. Everything is vector, synthesised or `localStorage`. |
| Colour-blind players | Hostiles and friendlies differ in **shape** (angular / rounded) and **mark** (triangle / ring and halo) as well as colour. |
| Sound on a noisy floor | Every cue is synthesised at runtime; `M` mutes instantly and remembers. |
| A stuck session | If the tab is hidden for more than three seconds, the run is abandoned. |
| Any screen | 16:9 logical space, letterboxed into any window shape (verified at 1600×900, 1280×720 and 1024×768) without distortion. 1080p recommended. |

![Discipline segment](screenshots/03-discipline.png)

## 6. Files

```
index.html          the whole page: one canvas, six scripts, no dependencies
style.css           full-bleed canvas, hidden system cursor
src/core.js         math (including the angle measure), palette, text helpers
src/audio.js        Web Audio synthesis — every sound is generated, none loaded
src/store.js        localStorage leaderboard, settings, initials (memory fallback)
src/scene.js        pinhole camera, the room, the corner, the silhouettes
src/hud.js          reticle, timer, verdicts, attract screen, coach card
src/game.js         match state machine, phases, scoring, input, debug hooks
tests/browser_seq.py  headless Chromium: rules, scoring, reset, persistence, no-network
tests/balance_sim.py  plays full runs with a scripted player to check the scoring curve
tests/visual_qa.py    renders fixed states to tests/artifacts/ for layout review
screenshots/        images used in this README and available for the submission
```

About 2,900 lines of hand-written JavaScript. No framework, no bundler, no
transpiler, no polyfill.

## 7. Testing

The tests drive the real game in headless Chromium and read its state, so they
check the shipped artifact rather than a copy of its logic.

```bash
pip install playwright
python -m playwright install chromium

python tests/browser_seq.py     # 43 checks
python tests/balance_sim.py 3   # three full 90-second runs per skill profile
python tests/visual_qa.py       # writes tests/artifacts/qa_*.png
```

What `browser_seq.py` establishes:

- the page boots with no console errors and **no off-device network request**;
- `aimError` matches `atan`, is isotropic, symmetric, monotonic and zero on the point;
- the 4° scoring ring is really 4°;
- a perfect hold is scored as ≤ 0.01° and awards the maximum;
- 6° is WIDE and 14° is OFF ANGLE;
- clicking during HOLD adds no score;
- a flick click registers a hit and a reaction time in milliseconds;
- clicking a friendly costs exactly 150;
- the coach card carries placement, reaction, discipline and a grade;
- the run reaches the local leaderboard, initials are written into the saved entry;
- reset takes under a second, and `R` abandons a live run;
- the leaderboard survives a page reload;
- 16:9, 16:10 and 4:3 all letterbox correctly.

`balance_sim.py` plays complete runs with three scripted skill profiles
(strong / average / casual) and prints the resulting card, which is how the
scoring curve was tuned.

![Coach card](screenshots/04-report.png)

## 8. Debug hooks

For the test harness and for anyone who wants to inspect a run, `HTA.debug` exposes
the state machine: `snapshot()`, `fastForward(seconds)`, `runUntil(predicate)`,
`aimPoint()`, `posePeek()`, `forcePop()`, `freeze(boolean)`. Normal play never
touches it.

## 9. Compatibility

Tested in Chromium 160 (headless, 1600×900, 1280×720 and 1024×768). Uses only
ES5 syntax, Canvas 2D and the Web Audio API; no modules, so it also runs from
`file://` where ES modules are blocked. `localStorage` is optional — the game
falls back to memory if a kiosk profile blocks it.

## 10. Credits

Design, code and art: **Lee Yebeen**. Every pixel is a canvas primitive and every
sound is an oscillator; no third-party assets are used. No Riot Games intellectual
property, imagery or naming is referenced.

Licensed under the MIT License — see [LICENSE](LICENSE).
