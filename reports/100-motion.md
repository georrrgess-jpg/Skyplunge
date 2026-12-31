# Bob 10: how he moves

## What is different for the user
- The bar opens, closes and changes as one piece. Nothing pops up, vanishes or jumps any more: words fade while the glass takes its new size, buttons slide to their new places, corners stay round on the way.
- Come near and go away again in the middle of it: it turns round softly, from where it is and with the speed it has.
- The plan: the mark of the step he is at glides on to the next one, the tick arrives, new steps open a gap. In the list of jobs each job keeps its row; it slides when others come or go.
- "Step 2 of 4", "3 under way": only the figure that changes rolls.
- A question, a stop and a page that closes leave as they were read, and then the glass closes over them.
- Less motion: nothing travels at all. Things fade over within a tenth of a second.
- At rest the bar looks as before, in the dark and light look, with solid glass, in high contrast and with large words (compared picture by picture with 9.2; only a line of one pixel in the light plan and the border of the present step in the high contrast of Windows differ). Bob's face and shape are not touched.

There is nothing new to say or press.

## Numbers
All counted at sixty pictures a second. Rough is a change in which anything pops up, vanishes, jumps, is cut to other words or stands outside of the glass.

**The bar, 25 changes, `test/motion-film.js` on both versions**

| | 9.2 | now |
|---|---|---|
| rough changes | 25 | 0 |
| pops up / vanishes | 49 / 197 | 0 / 0 |
| jumps | 149 | 0 |
| cut to other words | 12 | 0 |
| outside of the glass | 140 | 0 |
| most of its way that anything goes in one picture, on the way | all of it | 21 % |

I made this rig and its limits, so it is the kinder of the two. The first run of the new version still had 3 pops in 2 changes, the clock beside a step; that is mended and has a test.

**The same bar with the analyst's rig, 20 changes**

| | 9.2, as in the audit | 9.2, fair clock | now, fair clock |
|---|---|---|---|
| rough changes | 17 | 17 | 13 |
| pops up / vanishes | 21 / 69 | 41 / 43 | 4 / 24 |
| jumps | 65 | 10 | 2 |
| changes size at once | 13 | 10 | 7 |
| outside of the glass | 42 | 59 | 0 |

- **The audit counted too many jumps.** Its rig stops the clock only some time after the change, so on a busy computer things have gone on meanwhile. With the clock stopped at once, 9.2 has 10 jumps and not 65. Do not compare numbers of the two kinds.
- 13 changes still count as rough there. Most of the 24 that vanish are old words that fade as a copy, which that rig does not connect with them. I did not go through every one.

**Ten fresh cases**, written after building: 6 of 10 were clean at once. Three had real faults (a question over an open plan, three steps in 130 ms, resting while the drawer is open and waking again), and one had been written wrongly. Now 8 are clean. Left: one sign moves 22 px at once when the plan changes three times in 130 ms, which I did not get to the bottom of, and words heard live appear at once, on purpose.

**What did not get better, or got worse**
- **A change costs more work than in 9.2.** At a quarter of the speed, both on the same busy computer, in ms: an answer 49 and 48, work begins 39 and 81, four jobs 57 and 74, an answer written word by word 107 and 147. An earlier pair of runs gave 27 and 46, 16 and 37, 40 and 81, 68 and 89. Layouts are about the same, working out styles takes longer.
- The window: 176 pop up, 259 vanish, 189 jump, 24 change size, as before (the audit's rig, so see above). Only the quickest picture of a list went from 31 % to 14 %. Tasks, widgets, the board and the teaching list are as rough as before, too. They wait for the streams that use these helpers.
- Curves of their own: 43 places in 26 files before, 39 in 25 now, all outside of the bar. `test/motion-film.test.js` has a list that may only get shorter.

## For those who build on it
`src/renderer/motion.js` says at its top which helper is for what. In short:
- `flow(box, () => change)` for lists, `flows(root, { rows })` for a place that is drawn again and again, `morph(el, () => change)` for a box that takes another size, `shared(held(row), card)` for one thing in another place, `swapText(el, words)`, `scene(box, parts)`, `marker(box)`, `leave`, `recall`, `pop`.
- `glide`, `arrive`, `leave`, `swap`, `play` and `marker` work as before, with the same arguments.
- A box whose ground should grow with its rows gets the class `ground`; give its look through `--ground` and `--ground-shade` instead of `background` and `box-shadow`.
- What leaves is an inert copy in a layer `.parting`. It keeps its ids, so that it keeps its look: a test that asks "is it gone?" at once has to leave out `.parting *`.
- Keep the element of a row that stays, or give a `key`. A row drawn anew without one is a new row.
- `theme.css`: `--d-move` is 340 ms and `--d-scene` 420 ms, both springs with 90 % of the way behind them in 0.2 s. `--spring` goes past a little and is only for ticks, coins and switches.

`node test/motion-film.js <folder> [which]` films the bar at sixty pictures a second and puts a sheet for each change into the folder. `test/motion-film.test.js` fails when anything pops, vanishes, jumps, is cut to other words or stands outside of the glass. `test/ui-motion.test.js` tries the helpers on a real page: interrupted, removed, scrolled, typed into, with the keyboard in it, with less motion.

## Tests that expect something else now
- `bar.test.js`: a job keeps its row, so its words are compared and not its element; the glass goes on the shared spring; the keyframes `turn` are gone, as words change through `swapText`.
- `refs-page.test.js`: with less motion the words beside a picture may fade in within 100 ms. Moving is still forbidden.
- `access-desk.test.js`: keys that are gone may still be seen fading. That they can no longer be pressed or read out is checked instead.
- `menu-ui.js`: the same for a job that is over: its row may be seen fading, and must not be pressed or read out.
- `write-ui.js` waits until the notice "Saved" has gone before it reads the page, as the page stands 100 px higher there than in 9.2 (see below).
- `ui-motion.test.js` was written with pretended elements and is now done on a real page. What it held for `glide`, `leave` and `marker` is still in it.

## Known
- When something is put in above a list without these helpers while the list still slides, the browser cannot keep a scrolled page in its place. In Templates, after saving, the page ends up 100 px higher than before. Letting that card come through `flow` mends it; the page belongs to the stream for the window.
- `studio-ui.js`, "pages of slides are turned", fails often in 9.2 as well: 5 of 7 runs there, 7 of 8 here, and 4 of 4 in both when run side by side. It finds the words twice when they are also being read out at that moment. The test wants a more exact question; it is not mine and I left it.
- On a very busy computer `house.test.js` (a page in less than a fifth of a second) failed three times and passed since; 9.2 failed it once under the same load.

## Not tried
- Real Windows. To look at there: the transparent window at 125 and 150 % (is the edge of the glass sharp after opening?), a computer without a graphics card, a second monitor with 144 pictures a second, the bar being hidden and shown while it moves, the rolling figures.
- The real model.
- The whole `npm test`; only the files that belong to what I changed.
