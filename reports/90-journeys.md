# Eight journeys through 9.0

`test/journeys-90.test.js` (rig: `test/journeys-rig.js`) goes eight ways from the first word to the finished thing. Session, jobs,
tools, critic, shelf and the project part are the real ones. The model is a stand-in: its first source has a slip, its first picture
could be better, an outside look follows. Costs are what the bench counts for these answers, not a bill. **No real model was asked.**

## What happens

| Journey | What Bob says | Cost | What is left |
|---|---|---|---|
| 1 Student | "Sure, I'll do that alongside." Slides told once, essay told once | slides 0.8 ¢ | the deck; the essay is in the browser |
| 2 Essay, fox, beat | one sentence at the start, one for the change, one for the render, **one** summary | 2.4–2.6 ¢ | essay with the render, fox, beat |
| 3 Maker | begin and end of each thing; "5 mm taller" is one question instead of five | about 2.4 ¢ | box and circuit, one folder each |
| 4 Researcher | asks once to run Python; the result as a sentence; "I haven't seen the pages" | 1.7 ¢ | notebook, charts, paper, zip for Overleaf |
| 5 Engineer | four questions, one each: run, change, commit, undo | 4.2 ¢ | the mended file, the page in a folder of its own |
| 6 Musician | "I'll change …", version 2, FL Studio's folder or an honest sentence | 3.4–3.6 ¢ | beat, stems, cover |
| 7 Somebody new | what is missing and where it is; costs nothing | 0 ¢ for that | only what could be made |
| 8 Impatient | stop, back again, round instead, closed and woken: each answered in one line | 1.9 ¢ | one box for each that was finished |

Bar and Studio page were looked at in Chromium while journeys 2, 3, 5, 7 and 8 ran: the lists, questions, scores and pictures were right.

## The score (point 4)

The last version is looked at by the outside examiner at Balanced and Best, and that is the score. At Cheapest, with the critic
off, or when the examiner gives no verdict, there is no number anywhere. If the last one is judged worse, the one before is handed
over with its own score. New: LaTeX that nobody has seen (no TeX) and a notebook
that never ran (no Python) no longer get the 8.6 their writer gave them.

## Mended

- "Meanwhile make slides about it", "a landing page for it", "a paper about it": the tool never learned what "it" was. Now it gets
  the running job, the last sentences, the project, or what the finished job has brought.
- A paper about an analysis got neither numbers nor chart. The notebook now puts its charts into `Charts`, and its results go along.
  LaTeX and the list of files spelled one picture in two ways; now it has one name.
- "Make the fox's tail bigger" meant nobody; "put the box into Tinkercad" made the box anew.
- "How far are you?" after closing and waking went to the model, which knew nothing. Now he says what was stopped, and "go on" starts it.
- At the screen the model always read "TOOL: none here", so it could not use Bob's own tools. (`ops.js` froze a getter.)
- Two packs had a command `cite`, and one silently took the other's place.
- "There's no LaTeX here, so I haven't seen the pages" was only written, now it is said. "What can you make?" costs nothing.
- "Go on" went through two rules of which one was needless; it has one.
- An endless "That one needs the mouse" and a crash with things of an earlier wish. "5 mm taller" was taken for a size to be checked.
- Settings: the critic stands with what he makes, as its group had become too long. `times-precision` counts the kinds itself.

## For the streams, not changed

- **Music, disk space**: one beat takes about 217 MB (stems 140, project 49, WAV 26), and each earlier version is kept whole: 430 MB
  after "darker, and slower". The source could make old stems again without the model. A cover's PSD is 63 MB.
- **Crew**: "Both at once, with Blender" is said though it is known by then that Blender is missing; the truth follows at the end.
- **Crew, bar**: the title counts jobs ("4 jobs done") while the card has three things. When one of two fails, list and card show
  the same two lines under each other. (Both are mended since: the first by stream picture, the second here.)
- **Together**: "how long will it take?" is answered with what he is doing, not with "I can't tell yet".
- "The same again" after a finished job goes to the model at the screen, as does "make flash cards from both" when one of the two is in
  the browser.

## Not checked

- A real model, a real Windows, real Blender, FL Studio, Tinkercad, Photoshop, Google Docs. In the tests Blender, the beat and the
  notebook are replaced where the real making takes long; beat and notebook also ran for real by hand.
- "No Python on the PC" was only pretended: this container has one.
- The whole suite did not run to its end: it was stopped after about 3,400 passing tests, as the files changed under it. Apart from
  `detective` (fails here on the shared branch as well) seven tests had failed. One was a real fault (Critic mode twice in Settings).
  All seven pass when run again; four of them were only run again, not looked into. After the last merge these are green: journeys,
  crew, together, craft, LaTeX, scholar, ops, times, office, saved, during, blind, code-precise, home-pages, addressed.
- Mended last: while the answer of the bar shows finished jobs as a card, the list above it leaves them out; it has them again once the answer is closed.
