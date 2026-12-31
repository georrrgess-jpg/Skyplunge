# What 9.0 costs, all together

Compared: **before** (the shared branch), **joined** (all sixteen streams), **now** (this branch). Prices and tokens come from the stand-in server of `test/cost-bench.js`. No real model was asked, no key was used.

## In a day
| | requests | tokens in: cached / written / plain | out | pictures (tokens) | cost | PC's own part, median / slowest tenth |
|---|---|---|---|---|---|---|
| Ordinary day, before | 90 | 566,216 / 51,277 / 18,097 | 2,785 | 50,664 | 13.80¢ | not measured |
| joined | 90 | 569,290 / 51,553 / 18,097 | 2,785 | 50,664 | 13.85¢ | |
| **now** | 90 | 566,216 / 51,277 / 18,097 | 2,785 | 50,664 | **13.80¢** | |
| 60 sentences, before | 30 | 28,450 / 19,309 / 4,961 | 760 | 11,040 | 3.79¢ | 21 / 43 ms |
| joined | 30 | the same | 760 | 11,040 | 3.79¢ | 41 / 147 ms |
| **now** | 30 | the same | 760 | 11,040 | **3.79¢** | 25 / 48 ms |
| 20 for the screen, before | 39 | 141,523 / 43,859 / 0 | 458 | 30,318 | 6.42¢ | 33 / 187 ms |
| joined | 39 | 141,860 / 44,272 / 0 | 458 | 30,318 | 6.47¢ | 119 / 388 ms |
| **now** | 39 | 141,693 / 44,029 / 0 | 458 | 30,318 | **6.44¢** (+0.3%) | 41 / 252 ms |

Check with 1,158 other everyday sentences: 127.70 → 128.06¢ (+0.3%). Dearer because they do more: “write me an essay” +13%, “make my essay longer” +17%, business cards +8%, “cite this website” +6%, changes in PowerPoint 2 to 7%. “Make a powerpoint about our q3 results” is 3 requests, was 1.

## One job in each tool, joined → now
| | Cheapest ¢ | Balanced ¢ | Best ¢ | At Balanced: requests | tokens in | out | picture tokens | seconds of the model |
|---|---|---|---|---|---|---|---|---|
| picture | 0.67 → 0.59 | 1.33 → 1.24 (−7%) | 1.51 → 1.45 | 3 → 3 | 9,261 → 8,471 | 1,188 → 1,161 | 1,604 → 1,604 | 14 → 13 |
| photo | 0.52 → 0.39 | 1.10 → 0.95 (−13%) | 1.25 → 1.13 | 3 → 3 | 7,992 → 6,401 | 946 → 919 | 1,095 → 1,095 | 11 → 11 |
| blender | 1.42 → 1.32 | 2.28 → 2.17 (−5%) | 2.50 → 2.42 | 3 → 3 | 12,823 → 11,621 | 2,495 → 2,468 | 2,189 → 2,189 | 25 → 25 |
| shape | 0.67 → 0.57 | 1.31 → 1.19 (−9%) | 1.49 → 1.40 | 3 → 3 | 9,140 → 7,918 | 1,188 → 1,161 | 1,431 → 1,431 | 14 → 13 |
| circuit | 0.66 → 0.51 | 1.37 → 0.94 (−31%) | 1.63 → 1.50 | 3 → 2 | 10,837 → 7,357 | 1,034 → 799 | 2,324 → 1,306 | 12 → 9 |
| program | 2.14 → 1.99 | 3.14 → 3.01 (−4%) | 3.35 → 3.25 | 3 → 3 | 12,146 → 10,755 | 4,197 → 4,170 | 1,728 → 1,728 | 41 → 41 |
| slides | 1.18 → 1.11 | 1.96 → 1.87 (−4%) | 2.15 → 2.09 | 3 → 3 | 10,594 → 9,916 | 2,196 → 2,169 | 1,767 → 1,767 | 23 → 22 |
| music | 0.91 → 0.82 | 1.59 → 1.22 (−23%) | 1.76 → 1.68 | 3 → 2 | 10,038 → 7,450 | 1,601 → 1,354 | 1,306 → 404 | 17 → 14 |
| audio | 0.50 → 0.43 | 1.07 → 0.76 (−29%) | 1.23 → 1.17 | 3 → 2 | 7,774 → 5,779 | 946 → 711 | 1,095 → 346 | 11 → 8 |
| film | 0.92 → 0.86 | 1.63 → 1.57 (−4%) | 1.82 → 1.77 | 3 → 3 | 10,853 → 10,367 | 1,584 → 1,557 | 1,604 → 1,604 | 17 → 17 |
| cards | 0.99 → 0.96 | 1.81 → 1.70 (−6%) | 2.01 → 1.91 | 3 → 3 | 8,173 → 7,289 | 2,179 → 2,159 | 0 | 23 → 22 |
| latex | 1.54 → 1.48 | 2.47 → 2.38 (−4%) | 2.75 → 2.78 | 3 → 3 | 9,155 → 8,486 | 3,300 → 3,273 | 2,488 → 2,123 | 33 → 32 |
| notebook | 1.02 → 0.95 | 1.82 → 1.75 (−4%) | 2.04 → 1.99 | 3 → 3 | 9,936 → 9,385 | 1,989 → 1,962 | 1,728 → 1,728 | 21 → 21 |
| **all** | 13.15 → 11.98 (−9%) | 22.88 → 20.76 (−9%) | 25.50 → 24.53 (−4%) | 39 → 36 | 128,722 → 111,195 | 24,843 → 23,863 | 20,359 → 17,325 | 261 → 249 |

A second job of a kind within half an hour: Balanced 19.06 → 17.37¢ (−9%), but Cheapest 9.34 → 9.69¢ (+4%) and Best 21.74 → 22.18¢ (+2%): some briefs are now under the 1,024 tokens from which the cache works.

**The aim of a third less per tool was not reached**; only circuit and audio come near it. What a tool writes is most of the bill, and that is the work itself. The briefs are 17 to 47% shorter for a typical wish. More would cost names of layouts, sounds and parts, and a wrong name costs a whole round.

**Start-up** (medians, this Linux machine): Files loaded 1,034 → 1,324 → 1,226; reading them 381 → 479 → 427 ms; heap 64 → 77 → 73 MB; no new timer, idle load the same within the noise. So 9.0 still starts a little slower than before: about 45 ms.

## What was done
- Rules that only some wishes need are chapters, and go along by the words of the wish. Order: what never changes, chapters, wish; each part is kept in the cache.
- At Balanced nobody judges a sound, a beat or a circuit once more by its picture: what is measured decides. The score shown is then that of the version before the last change, and is marked so. Other tools keep the small last look.
- “Make 15 basic and 10 cloze cards” is one job, not two. A headline in two lines no longer counts as “nothing leads”, which cost a round.
- Rare lines of guides and packs go along only when asked for or after trouble. A sentence is taken apart once, not several times. Tools, measures and parts are read when needed (`src/main/late.js`).
- Mended on the way: “each of these recordings” always failed; `cite` was defined twice and cost a request.

## Not proven
- No model has worked with the shorter briefs. They were compared by reading only; try one job per tool with a real key before publishing.
- How long the answers are is counted from examples for pictures and circuits, and guessed for the other tools. Seconds are worked out from an assumed speed, without the programs' own time.

## Found, not mended
- **Listening:** right after he has answered, “What do you think of mountains then” gets “was that for me?” (`test/call.test.js`, “without access it says so once”; passes before the join). From the new weighing in `addressed.js`.
- `test/master.test.js`, “a stage is left out from now on, or just this once”: “I can't get this done.” Fails in the joined branch too.
- `fz1.json` to `fz5.json` in the main folder look like leftovers of a test of the music stream. Two expectations were changed because 9.0 is right: eight kinds of jobs in `times-precision`, and “close that tab, no the other one” now means the other tab, on the PC.
- Tests: neighbours of all this pass; the full suite was not run through to the end in one go.
