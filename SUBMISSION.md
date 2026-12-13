# Submission pack — Hold the Angle

Everything on this page is written to be pasted into Devpost. The first section is
the truth about what is finished and what is not; read it before submitting.

Deadline: **2027-01-13 04:00 KST** (2027-01-12 11:00 PST).
Category: **Category 3 — Event Mini Game**.

---

## 0. What is finished, and what is not

| Item | State |
| --- | --- |
| Playable game, `index.html` + `src/` | **Done.** Runs from `file://`, no network, no dependencies. |
| Rules, scoring, three phases, coach card | **Done.** Verified by 43 automated checks. |
| Local leaderboard, initials, reset under a second | **Done.** Survives a reload. |
| Web Audio sound design with mute | **Done.** All cues synthesised at runtime. |
| `LICENSE` (MIT) | **Done.** |
| `README.md`, `AI_SHOWCASE.md` | **Done.** Methodology written; tool log left as a template on purpose. |
| Screenshots | **Done.** `screenshots/01–05`. |
| **JetBrains tool usage** | **Not started.** Needed: register (free All Products Pack + AI Ultimate code), then actually build or refine in WebStorm / Junie / JetBrains Air and fill section 5 of `AI_SHOWCASE.md`. This is a hard requirement of the hackathon. |
| **Public GitHub repository** | **Not started.** Push this folder, set the About description, add the MIT licence so it shows in About, add topics. |
| **Devpost account + project** | **Not started.** |
| **3-minute video** | **Not started.** Script in section 5. |
| Bonus: AI workflow post (LinkedIn / X) | Optional, and it is a public post — needs the author's own go-ahead. |

Order that causes the least pain: register for the hackathon **today** (the JetBrains
licence code takes up to five working days), push the repository, then use the
remaining days to do the real IDE work and record it.

---

## 1. Project name

```
Hold the Angle
```

## 2. Tagline (one line)

```
A 90-second booth game that scores where you aimed before the peek, not how fast you clicked.
```

## 3. Category

```
Category 3 — Event Mini Game
```

## 4. Description (paste as the project story)

```
Hold the Angle is a browser mini game for a Cloud9 booth. One session lasts 90 seconds and needs a mouse and nothing else.

**The idea.** Every aim trainer in a booth scores speed. Coaches almost never do — what they correct is placement: an angle held too wide, a crosshair at chest height, a player who peeks before they are ready. So this game measures placement, in degrees, and makes waiting the active verb.

**Three segments.**
- HOLD (0–30 s): a corner appears. You rest the crosshair just past it, at head height, and do not click. A head leans out for half a second. Your score is the angle between your crosshair and the head centre at the moment it clears the wall — 4° is a hit, 10° is a lost duel. Clicking here scores nothing.
- FLICK (30–60 s): targets appear for about half a second, tightening as the phase runs. Click them; reaction time is recorded separately, so speed can never hide a bad angle.
- DISCIPLINE (60–90 s): hostiles and friendlies walk out between targets. A hostile is +100, a friendly you let pass is +25, and shooting a friendly costs 150 — more than a hostile is worth. The last thirty seconds punish the reflex the first thirty taught.

**The result.** A coach card with three numbers a coach would actually say out loud — average placement error in degrees, median reaction in milliseconds, friendly fires — plus a grade weighted across all three so a run cannot buy a grade by farming one phase. A local leaderboard keeps the top ten and cycles on the attract screen, so a booth screen is never blank and never needs Wi-Fi.

**Why the score is an angle.** The error is the angle between two camera rays, not a pixel distance. A pixel score would make a target two metres further away quietly easier, because it is drawn smaller. An angular score does not: four degrees is four degrees at three metres or at eight. The room is rendered through the same pinhole camera that computes the score, so the corner you aim at is the geometry you are measured against.

**Built for a queue.** Fixed 90-second sessions, one button back to the attract screen in about 200 ms, an automatic return after 30 seconds if nobody is there, and a silent demonstration loop so the screen always shows what the game is. No fonts, images, analytics or CDN: every visual is a canvas primitive and every sound is an oscillator, so the game runs from a folder with no network at all. That claim is a test, not a promise — the test suite asserts zero off-device requests.

**Technologies.** Plain ES5 JavaScript, Canvas 2D and the Web Audio API. No framework, no bundler, no dependency. Roughly 2,900 lines.

Built with JetBrains WebStorm, with Junie and JetBrains Air used in review; the tool log is in AI_SHOWCASE.md.
```

> The last line is only true once section 5 of `AI_SHOWCASE.md` is filled in. Until
> then, replace it with: *"This build is plain ES5 JavaScript, Canvas 2D and the Web
> Audio API — no framework, no bundler, no dependency."*

## 5. Demo video — 2:40 script

Record at 1600×900 or 1920×1080, full screen, no cursor smoothing. Speak over the
gameplay; do not cut away to a talking head.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:18 | Attract screen, leaderboard cycling, a demo peek | "This is what a queue at a booth sees. No instructions beyond three lines, no login, no Wi-Fi." |
| 0:18–0:40 | Click to start → HOLD, corner appears, crosshair rests past it | "You don't click here. You put the crosshair just past the corner, at head height, and you wait." |
| 0:40–1:05 | A head peeks; the verdict lands — 0.9°, LOCKED | "The score is the angle you were off by, in degrees, when the head cleared the wall. One degree is a lock. Four is a hit. Ten is a duel you already lost." |
| 1:05–1:15 | A wide sample, 7.4°, the ring and the line | "And you can see exactly which one you did — here is the hit circle, here is where you actually were." |
| 1:15–1:38 | FLICK phase, two or three targets clicked | "Then speed, measured separately, so it can't hide a bad angle. Reaction time is reported on its own." |
| 1:38–2:02 | DISCIPLINE, a friendly walks out, the player holds fire | "And the last thirty seconds punish the reflex the first thirty taught. Blue is friendly. Shooting one costs a hundred and fifty." |
| 2:02–2:15 | A friendly gets shot — red flash, −150 | "Which people do, at least once. That is the joke, and it is also the lesson." |
| 2:15–2:28 | Coach card — the three numbers and the grade | "Three numbers a coach would actually say out loud, and one grade that weights all three." |
| 2:28–2:38 | NEXT PLAYER pressed, back to the attract screen | "One button and the next person in the queue is playing. Under a second." |
| 2:38–2:40 | Repository URL and tool names as text | "Open source, MIT. WebStorm, Junie, JetBrains Air." |

Notes:

- Keep all on-screen text readable: record at 1080p and do not scale down.
- Show the **network tab empty** for two seconds if there is room — it is the
  strongest single proof of the booth claim.
- Do **not** put Cloud9 or JetBrains logos in the video or the repository. Naming the
  tools in text is fine; using their marks is not.

## 6. Devpost field checklist

- [ ] Project name — `Hold the Angle`
- [ ] Tagline — section 2
- [ ] Category — Category 3 (Event Mini Game)
- [ ] Built with — `JavaScript`, `HTML5 Canvas`, `Web Audio API`, `WebStorm`, `Junie`, `GitHub Pages`
- [ ] "Try it out" links — GitHub Pages URL **and** the repository URL
- [ ] Video link — YouTube, public or unlisted, under 3:00
- [ ] Repository — public, MIT licence visible in About
- [ ] Methodology document — `AI_SHOWCASE.md` (link it, and paste Part A into the field)
- [ ] Tool explanation — section 5 of `AI_SHOWCASE.md`
- [ ] Screenshots — `screenshots/01`–`05`, in order
- [ ] Optional bonus — the AI workflow write-up, only with the author's approval to post publicly

## 7. Repository checklist (GitHub)

- [ ] Push the folder as-is; `index.html` must sit at the repository root so Pages
      serves it directly.
- [ ] Settings → Pages → Deploy from branch → `main` / root.
- [ ] About: description = the tagline; website = the Pages URL; topics =
      `game`, `canvas`, `hackathon`, `aim-trainer`, `booth`, `javascript`.
- [ ] About → Licence: MIT (GitHub detects `LICENSE` automatically once it is on the
      default branch).
- [ ] Confirm the Pages URL opens the game and the leaderboard persists there
      (`localStorage` is per-origin, so the Pages URL keeps its own board — that is
      expected).
- [ ] `.gitignore` keeps `tests/artifacts/` out of the repository.

## 8. Copy for the booth (optional)

A single printed card beside the screen:

```
HOLD THE ANGLE
90 seconds. Mouse only.

1. Hold the corner at head height. Don't click.
2. Click the red targets.
3. Blue is friendly. Shooting one costs 150.

Click anywhere to start.
```
