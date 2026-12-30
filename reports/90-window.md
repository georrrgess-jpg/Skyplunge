# Bob 9.0, stream `window`: what the user sees of it

Branch `claude/bob90-window`, joined with `claude/bob90-together` as of 22:50 UTC. Pictures in `docs/90/window/`. Nothing here was tried with a real model, on Windows, or by a person.

## What a user notices
- **Studio**, the second tab of the Workshop. "What shall I make?" with examples that go by the programs on this PC. Below it what is being made: stage in words, newest picture, versions as they come, score, what is still wrong, cost, Pause, Stop, "What should be different?", and Bob's question with Yes and No.
- **Everything made** as cards with picture, title, tool, score and date. One thing: large picture or pages to turn, points of the critic, versions side by side ("Current", go back to an earlier one), files with Open and Show in folder, facts, "Change something", "Improve it" below a 9, "Make another like it", "Use it in…", "Forget it" with Undo.
- **Songs** have a player with the wave, and a cover drawn from their own sound. The critic's sheet of curves stands further down.
- **Programs**: what is ready, what is missing with a line on how to get it (never an installation), three sentences each that start at a click, "I may start …", and where the program is.
- **Workshop and bar**: a thing being made shows its newest picture instead of a window; a result shows the picture with Open and "Change something". Posters are seen whole.
- **Settings**, "What I make for you": Critic mode (Automatic, Strict, Off), open finished things or not, programs. One line on Start and in the first steps leads to the Studio.

## Sentences to try
In the Studio: "Make a low-poly fox sitting on a tree stump" · "Make a calm lo-fi beat with soft piano" · "Make a traffic light with three LEDs". Then "Make the tail longer and the light warmer" in "Change something".

## Numbers
- Own tests: 0 before, 30 now (17 in `studio.test.js`, 13 in a real browser in `studio-ui.js`). All green on the joined state, and so are the tests nearby: look, home pages, settings, Workshop, bar, Start, critic, craft, together, self, access (only the pages Studio, Workshop, Start and Settings).
- 60 things on the shelf, scrolled: 16.7 ms a frame in the middle, 19.3 at the 95th percentile, 21.7 at worst (measured before the last join).
- A cover costs about 26 ms (over 40 the first time) and no model call.
- Checked at 1180, 760 and 520 px, dark, light, high contrast, 1.5 times larger text, less motion, keyboard alone, screen reader names, a title of 10,000 letters.

## Tried with the real tools of the other streams (Linux, sources written by hand, no model)
- Made and shown in the Studio: a song (20 s of work, 1:41 long), a circuit, a part to print, flash cards, a LaTeX project, slides. That is how I found that a song showed curves as its cover, that 22 files stood in one list, and that "Bob's studio" said nothing to a user; all three are mended.
- The notebook's real question appeared and Yes was heard; the run then failed on this machine and I did not look into why.
- The other pictures and most tests use drawings and pretended programs.

## Not tested
- What the model really answers; Windows: starting programs, the file dialog, Open, Show in folder.
- Pictures of slides and of the design desk need Electron. In the test browser real slides had only their sign.
- The full `npm test` was not run, only the files named above.

## Open points
1. **Blender before 4.1 fails for every object.** `src/main/craft/blender/bob/base.py`, `smooth()`, calls `set_sharp_from_angle`, which Blender 4.0.2 does not have; all six example scenes I tried stopped there. It needs another way for older ones, or an honest line about the version. Belongs to stream `blender`, not changed by me.
2. A GLB is not opened in the hologram window: that window has no way to take a file. Picture and Open instead.
3. A sound that is only MP3 has no cover, only a note.
4. Tools may bring `says: [three sentences]`; the others get sentences by what they make.

## Joining
- `git merge` from `together` is settled here. One decision: Critic mode stood twice with the same id, so one of the two did nothing. It now stands once, under "What I make for you"; in "How I work" it was an eighth line, and `home-pages.test.js` allows seven. A test guards against doubled ids.
- Against `together` only these differ: `craft/studio.js`, `craft/cover.js` (new), `home/studio.js` and `.css`, `settings.html`, the two tests, the pictures and this report.

## Changes outside own files
`parts/craft.js`, `parts/start.js`, `settings.js`, `self/words.js`, `self/pages.js`; `theme.css`, `island.html/js/css` (pictures as data allowed), `live-cards`, `deck-things.js`, `settings.html`, `settings-parts.js`; in `home/`: `crew`, `results.js`, `welcome.js`, `start.js`, `kit.css`; `icons.js`, `home.js/html`; `access.test.js`, `package.json` (`test:home`).
