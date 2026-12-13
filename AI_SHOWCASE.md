# AI Showcase — Hold the Angle

This is the methodology document required by the Cloud9 × JetBrains *Sky's The Limit*
Hackathon: what the game is trying to teach, why the rules take the shape they do,
and how the build was made.

It has two halves.

- **Part A** (sections 1–4) describes the design and the code as they exist in this
  repository. Everything here can be checked against the source and the test suite.
- **Part B** (section 5) is the JetBrains tool log. It is deliberately left as a
  template: the submission claims a real workflow, so it has to record a real one.
  Fill it in as the build week happens — do not describe a session that did not.

---

## Part A — How the game thinks

### 1. The question was a coaching question, not a game-design question

The starting point was not "how do we make aiming fun". It was: **what do coaches
actually correct in a player's aim?**

The answer, in almost every review, is *placement*:

- an angle held too wide, so the duel is lost before it starts;
- a crosshair floating at chest height, so the first shot lands low;
- a player who peeks before they are ready.

Speed is the last thing a coach mentions, because speed without placement loses the
duel anyway. Yet almost every aim trainer scores speed and accuracy to a target that
is already visible.

So the game measures placement, and it makes **waiting the active verb**.

### 2. One rule produces the behaviour

A player who clicks during the HOLD segment scores nothing. There is no penalty and
no reward — the shot simply does not exist. The only way to score is to stand in the
right place and be patient.

That rule is the whole design. It costs one branch in `playPress`:

```js
if (this.phase === "hold") {
  Audio.dry();
  this.addToast(this.aim.x, this.aim.y - 46, "NO SHOTS IN HOLD", C.textFaint, 14);
  return;
}
```

It is also why the phase reads as a *hold* rather than a *test*: the player is not
being measured while doing something, they are being measured while doing nothing,
which is the skill.

### 3. Decisions that carry the idea

**The error is an angle, not a distance.** Every score is the angle between two
camera rays (`aimError`, section 4). A pixel score would make far targets easier
because they are drawn smaller — exactly the bug that a first pass of AI-written
code produced during the prototype. The fix was not a tuning constant, it was
changing the unit, and the test suite now pins the unit down.

**The scene is the geometry.** The room is rendered through the same pinhole camera
that computes the score. The corner on screen at 355.6 px is the corner at
(−1.75 m, 3.15 m); the head that leans out is the head whose centre the score is
measured against. There is no "target sprite" that approximates a corner — there is
a wall, a lean, and an occlusion clip.

**The wall hides the head, and the clip proves it.** The peeker is drawn with a clip
on the far side of the corner edge, so the head genuinely emerges from behind the
wall instead of being faded in. The moment that reads as a peek is a geometric fact,
not an animation curve.

**The sample is blind.** The score is taken 0.16 s after the head begins to move, on
a player who has not been told when the peek will come. A player who reacts to the
head is already late, which is the point: pre-aim is a decision made before the
information arrives.

**Discipline has the opposite polarity.** The last thirty seconds punish the reflex
the first thirty seconds taught. A friendly costs 150 points, which is more than a
hostile is worth (100), so the correct play is to let it pass. The penalty is large
enough to change behaviour in a thirty-second window; a small one would just be
noise.

**Two encodings, not one.** Friendlies differ from hostiles in shape (rounded versus
angular), mark (ring and halo versus triangle), and colour. A colour-blind player
loses nothing.

**The booth is the product.** A queue of thirty people should be able to play thirty
times without a restart, a scroll, or a member of staff:

- 90-second fixed sessions and a coach card that returns to the attract screen by
  itself after 30 seconds;
- a reset that takes about 200 ms, bound to one button and to `R`;
- a leaderboard in `localStorage` that survives a reload and cycles on the attract
  screen, so the screen is never blank;
- **zero network requests** — verified by the test suite, not asserted in prose;
- no web fonts, no images, no analytics, no CDN. Every visual is a canvas primitive
  and every sound is an oscillator.

### 4. The piece of code that matters most

```js
/* Angular separation, in degrees, between the two camera rays that pass
   through screen points A and B. */
aimError: function (ax, ay, bx, by, cx, cy, f) {
  var aX = (ax - cx) / f, aY = -(ay - cy) / f;
  var bX = (bx - cx) / f, bY = -(by - cy) / f;
  var la = Math.sqrt(aX * aX + aY * aY + 1);
  var lb = Math.sqrt(bX * bX + bY * bY + 1);
  var dot = (aX * bX + aY * bY + 1) / (la * lb);
  return Math.acos(M.clamp(dot, -1, 1)) * DEG;
}
```

Everything else in the game is presentation. This function is the game: it turns
"where was your crosshair" into "how wrong was your angle", which is the number a
coach would say out loud.

It is also the function the test suite attacks hardest — against `atan` for a
horizontal offset, for isotropy, symmetry, monotonicity, and for the claim that the
drawn 4° ring really is 4°.

---

## Part B — The tool log

The submission requires a description of the JetBrains tools used and where. Record
it here as it happens; a paragraph written from memory after the fact is worth less
than three lines written the day of.

### 5.1 What exists in this repository today

| Work | How it was produced |
| --- | --- |
| Design brief (concept, rules, booth constraints, submission fields) | Written by the author before any code |
| Application code in `src/` | Written by an AI coding agent from that brief, then reviewed line by line by the author |
| Scoring model and phase timings | Chosen by the author; tuned against `tests/balance_sim.py` |
| Test harness, visual QA, balance simulation | Written alongside the code and run on every change |
| This document | Author, with the design rationale carried over from the brief |

The honest version of the AI story is therefore: **an agent wrote the first draft of
almost every file, and the author's work was the specification, the rejections, and
the numbers.** The rejections are the interesting part, and there were three:

1. **The angle measure.** A first pass scored placement by pixel distance to the
   ideal point, which makes a distant corner quietly easier. Rejected and rewritten
   as an angular measure. The test that catches it is in `tests/browser_seq.py`.
2. **The reset path.** A first pass returned to a blank frame between players,
   which on a booth screen reads as "broken". Rejected: the attract screen now runs
   a silent demonstration loop and the leaderboard cycles underneath it.
3. **The empty leaderboard.** A first pass printed an empty table. Rejected in
   favour of an explicit empty state ("the first name on this board is yours"),
   because a queue reads an empty table as a failure.

### 5.2 JetBrains tools — <fill in during the build week>

> Everything below is a template. Replace each `<...>` with what actually happened,
> and delete any row you did not use. The submission is scored on technological
> implementation, and a truthful three-line log beats a paragraph of fiction.

**WebStorm** — `<dates>`  
What it did: `<all application code, the run configuration used for the demo, the
JavaScript debugger attached to the Chrome instance running index.html>`.  
Evidence to keep in the repository: `.idea/` committed, the run configuration named
`hold-the-angle`, `<screenshot of the debugger paused on sampleHold()>`.

**Junie (JetBrains AI coding agent)** — `<dates>`  
What it did: `<e.g. "first pass on the canvas renderer and the input loop; I rewrote
the scoring by hand">`.  
Keep: `<the prompt that produced the first pass>`, `<one diff you rejected and why>`.

**JetBrains Air** — `<dates>`  
What it did: `<reviewing Junie's diffs beside the running game before each merge>`.

**DataGrip** — not used. There is no database, by design: the leaderboard is
`localStorage`, so a booth machine needs no service.

### 5.3 The story worth telling

If the bonus write-up is submitted, the paragraph to write is not "the AI wrote my
game". It is the one above, in the author's own words: *what the agent got wrong,
how I noticed, and what replaced it.* The three rejections in 5.1 are the material.

---

## Appendix — reproducing the checks

```bash
python tests/browser_seq.py      # 43 checks, including the no-network assertion
python tests/balance_sim.py 3    # three full runs per skill profile
python tests/visual_qa.py        # fixed-state screenshots for layout review
```

`tests/balance_sim.py` prints the coach card for a strong, an average and a casual
scripted player. That is how the scoring curve was set: a near-perfect run should
approach the grade ceiling, an average one should land in the middle, and a careless
one should not be able to buy a grade by farming a single phase.
