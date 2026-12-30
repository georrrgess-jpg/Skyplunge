# Bob 9.0, stream `together`: several jobs in several programs at once

Branch `claude/bob90-together`, joined with `claude/bob90-join` as of 23:41 UTC. Everything below ran in Bob's real session, but with a pretend model, pretend programs and made-up time. No real key, no Windows, no Blender or FL Studio.

## What a user notices
- **One sentence, several programs.** The essay, the model in Blender and the beat run at the same time, each with its own tool. Only what needs another thing waits for it. One message at the end names all of it.
- **Plain wishes start at once.** No planning question to the model when the words are clear, also as they are spoken: "um", "while you're at it", "and meanwhile", "but first".
- **Results are handed on.** The render goes into the essay, the logo onto the website, the beat under the film, also in the next version and also a day later ("yesterday's logo").
- **He knows his jobs**: how far, how long, what it cost, what he made today, where it lies. "It", "both" and "the poster" mean what a person would mean; if two fit, he asks which.
- **Change of mind**: stop one, pause one, one first, an earlier version, "no wait, keep the poster". After "stop", "go on with them" brings all of it back; after "pause everything", "continue" does. If one part fails the rest is finished, and "try the fox again" also does what waited for it.
- **What is wrong can just be said**: "the essay is too long", "the last slide is wrong, it should say thank you", "the drums are too loud". Each goes to the right thing, the essay with one request instead of ten at the screen. What stands in your own window counts too: with your letter open, "the font is too small" is about the letter, except in the first minute after he told you that something is ready.
- **"Undo that"** right after he changed something brings back the version before. Until now it pressed Ctrl+Z in whatever window was in front.
- **What needs his own window** (a beat into FL Studio) is a job of its own afterwards, and waits until he takes a break.
- More about one thing ("a poster, put a fox on it, make it blue") stays one job.

## Sentences to try
- "Write an essay about foxes, build a low-poly fox in Blender and put a render of it into the essay."
- "Start on my essay about volcanoes and meanwhile make a calm beat." Then "How long will it take?", "Make the beat slower", "Do the essay first", "How much has it cost so far?"
- "Make a logo for my cafe, a poster with the logo and a short video with both." Then "Great, but make the poster darker", "Undo that", "Where is the video?", "What have you made today?"

## Numbers (`node test/together-bench.js`, 12 wishes of two to five parts)
| | time | requests | at the screen | input | price |
|---|---|---|---|---|---|
| Essay, model, render into it: before | 124 s | 35 | 34 | 390k | $0.181 |
| now | 65 s | 3 | 0 | 14k | $0.031 |
| Essay, model, beat: before | 146 s | 49 | 48 | 560k | $0.247 |
| now | 65 s | 5 | 0 | 24k | $0.047 |
| All twelve: before | 1225 s | 488 | 474 | 5273k (88 % cached) | $2.269 |
| now | 690 s | 65 | 7 | 348k (43 % cached) | $0.528 |

- First example by level: cheapest 44 s and $0.025, balanced 65 s and $0.031, best 106 s and $0.042.
- Slower than before: beat then video (71 to 84 s) and model, poster with it, caption (72 to 114 s), as he waits for the program and looks at the result once more. "Research, chart, poster" was 7 s and one request before, but that was only text.
- Assumed: 24 looks at the screen for a model made with the mouse (a low guess, and the result would be worse), and the seconds each program takes. So the "before" price is an estimate.
- Of 46 collected wishes 26 are taken apart without a request. The others are one thing, or get one small question.

## Tested
New: `together-90.test.js` (19), `together-parts.test.js` (10), `made-world.js`, `together-bench.js`. Green after the last join: these, crew, crew-routing, crew-large, crew-results, crew-many, crew-jobs, crew-more, crew-60 (three files), longjobs, together, craft, craft-wants, meaning, routes, saved, slides, undo, rewind, all, self-switches. beside-70 passes, but only in parts, as it takes longer than a minute now. Green before that join only: sense, understood, program, film, audio, picture, photo, review-craft. The full `npm test` was not run.

**Three tests fail in the joined state, and just as much in a copy of `claude/bob90-join` without my work:**
- `jobs.test.js`, two tests ("again" after something else; going on with a paused repetition). Cause: the new look before "done" (`eachPart` in `agent.js`) costs a request more when a wish says "both" or a question was answered in between. Whoever built it has to decide whether the check or the tests change.
- `blind-wishes.test.js`, "the parts are all that is to be done": the test expects "nothing that they did not ask for", Bob writes "nothing they did not ask for". Only the wording.
- The same check also made ways that have proven themselves cost a request. That I mended with one word in `agent.js`; two more failing tests went with it.

## Not tested, open
1. What the real model answers, and real programs side by side on one PC (memory, processor, Blender in the way of the user).
2. What waits for another thing waits for all of it. Writing the poster while the model still renders would save about 20 s, but the poster could not be judged then.
3. A video from a beat alone has nothing to show; he asks the model. "Make a chess game and draw the pieces" and other half-clear wishes cost one small question.
4. An essay that he wrote alone, by typing into your window, is changed there on the screen as before. "Undo that" after an essay was worked over does not bring the old text back; it still presses Ctrl+Z in the window in front.
5. `detective.test.js` fails on this machine only, because its Node has an old SQLite.

## Changes outside own files
`jobs.js`, `agent.js` (one word), `parts/{craft,times,web}.js`, `crew/{wishes,claims,resume,save,maker,outcome,telling,commands,hand,phrases}.js`, `office/{paper,figures}.js`, `craft/{index,inputs,maker,shelf,parts}.js`, `craft/tools/{blender,slides,picture,photo,film,audio,program}.js`, `craft/film/media.js`, `self-switches.test.js`, `corpus/sense.json`. In `wishes.js` only an export and one exception. Found on the way: cleaning several recordings in one go was broken by the join (`craft/tools/audio.js`), mended.
