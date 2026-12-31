# Bob 10, stream "finish": doing what was asked, and saying the truth about it

Branch `b100/finish`. Everything was measured on a pretend desktop with a scripted model that makes mistakes (forgets a step, takes the row beside, says "done" too early) and a checker that overlooks one thing in ten. What the real model answers is not tested, nor is anything on a real Windows.

## What is different for the user

- **"Done" is much more often true.** Bob notices when the Save was not pressed, one of three was left out, a part of the wish is in nothing he did, or the page refused the form.
- **When he cannot be sure he says so**, with the one thing to look at: "Your alarm is set. I could not confirm one thing: …".
- **He waits for the answer** after Save, Send and Print, and until a box has closed. He used to take the silence for a failure and press again.
- **One yes is enough for what the question named.** "Delete the notes May, June and July?" is one question instead of four. A thing that was not named is asked about. Never for paying, buying, sending or signing in.
- **"Reply" opens a draft without a question**, in Outlook and Gmail. The question comes at Send.
- **The neighbour of what they said is not pressed**: "Misty Lane" when they said "Misty Lake" and it is there too.
- **What he writes is looked through** for gaps such as "[Company Name]", broken cells, empty slide boxes, a budget without a total, a promised attachment, a question in the mail that was passed over.
- **A box that a program has reset** (both sides, back to one side) is filled in again before Print.
- **Search and Enter**: Enter goes to the box that was just filled in.

## Numbers

"Wrong" means that he said it was done and it was not. "Owned up" means that he said that it did not work or that he is not sure.

| | before | after |
|---|---|---|
| The analyst's 100 runs: right / wrong / owned up / right but unsure | 72 / 22 / 4 / 2 | 90 / 1 / 7 / 2 |
| 15 jobs of my own, 60 runs | 34 / 26 / 0 / 0 | 50 / 3 / 6 / 1 |
| 10 jobs written after building, 40 runs: **first try** | 23 / 14 / 3 / 0 | 27 / 8 / 5 / 0 |
| the same after mending what they showed | | 36 / 1 / 3 / 0 |
| 8 jobs written last, 32 runs: **first try** | 14 / 16 / 2 / 0 | 17 / 7 / 7 / 1 |
| the same after mending what they showed | | 20 / 4 / 7 / 1 |
| All 58 jobs with the mistakes at other places than while building, 232 runs | 145 / 76 / 9 / 2 | 179 / 16 / 33 / 4 |

The rows "first try" and the last row are the ones to believe. The known jobs were in view while this was built, and their 90 in 100 is not what a new job gets: that is about 77 in 100, up from 62, and wrong ones 7 in 100, down from 33. The aim of over 90 and under 5 is reached for the known jobs only.

| Per job | before | after |
|---|---|---|
| Replies, the analyst's 100 runs | 5.86 | 5.37 |
| Seconds | 22.2 | 23.3 |
| Cents | 1.24 | 1.18 |
| Replies, 15 own jobs | 3.60 | 3.97 |
| Seconds, 15 own jobs | 13.2 | 16.4 |
| Cents, 15 own jobs | 0.87 | 1.08 |
| Steps done twice, 100 runs | 30 | 2 |
| Sent back although it was done, 100 runs | 24 | 7 |
| With a model that makes no mistakes, 100 runs: right / wrong | 88 / 5 | 96 / 0 |
| the same: replies per job | 5.26 | 4.27 |

**Fewer replies did not come true everywhere.** On short jobs he needs more of them (3.6 to 4.0) and about three seconds longer, because he is sent back for what is missing instead of calling it done. Where the model makes no mistake he needs fewer. The older bench (80 jobs) did not move: 445 to 447 replies, 81.2 to 81.5 cents, 80 of 80 instead of 79.

The analyst's probes: presses that worked and were told of as nothing 6 of 15 to 0; prints for one wish 2 to 1; a refused Send that could not be sent again 4 of 8 to 1; questions for one agreed deletion of three 4 to 1; pictures from before the effect 7 of 12 to 0; right work sent back 2 of 16 to 0. Unfit work noticed: 0 of 6 to 6 (the script counts 5, as it does not know the sentence about the total).

Tokens: no new lines in the instructions. The second look gets up to 100 words more when there is something open, and happens more often: 88 to 118 in the 100 runs, about 0.2 cents and 1.5 seconds each. That is in the cents above.

## Not reached

- Over 90 right for jobs that nobody had in mind (77).
- A choice taken wrongly in a list ("Roads" for lighting) is only caught by the second look, not on the PC.
- What has gone out cannot be taken back. If they say yes although the question says "Please check first: …", it goes.
- A page still loading when he calls it done in the same reply is caught mostly, not always.
- One yes for several needs a question that names each thing. The instructions do not tell the model so; that would cost tokens in every job.
- Tick boxes refused in a box: 7 of 8 kinds of refusal get through at the second try, this one does not.

## New to say

- "Delete the notes May, June and July." One question, all three.
- "Reply to this mail that I can come, but do not send it." No question before the draft.
- "Set the wallpaper to Misty Lake."
- "Renew all three library books."

## For whoever joins

- Own files: `agent.js`, `asked.js`, `aftermath.js`, `check.js`, `goal.js`, `replay.js`, `risk.js`; new `agreed.js`, `fit.js`, `qualms.js`, `traces.js`, `unsaved.js`, `steps/beside.js`, `steps/between.js`, `steps/stay.js`.
- Files of others, a few lines each: `aim.js` (three calls of `goesOut`, so that the wait begins at the press and not before a question), `packs/apps.js` (tells `unsaved` and `replay` what was put in, asks `beside`, marks a box filled without the cursor), `packs/look-ahead.js` (`expect` waits for the box to close), `needless.js`, `carry.js`, `steps/waiting.js`.
- Keep: `goesOut` directly before each press, and the state of the batch put back after `readBack` in `agent.js`. Losing either brings "probably did nothing" back.
- No new thing is kept for the user, no new setting, nothing new in the window.

To try on a real Windows:

1. Save in a slow program, Send in a browser, OK in a box: he waits up to 1.2, 3.2 and 2.6 seconds, and only when nothing shows.
2. `set Search: x`, then `key enter`: the focus goes to the box first (`steps/stay.js`).
3. "Delete" for several marked rows after one yes: which rows count as marked depends on what the program tells Windows.
4. The names that `beside` compares cost one more look into the window, but only for a name that is odd already.
5. The look at a form before "done" costs one read of the window, up to half a second.

## Tests

`test/finish.test.js`, `test/fit.test.js`, `test/traces.test.js`, `test/finish-quiet.test.js` are new. `node test/finish-bench.js [--fresh | --ten | --last] [--none] [--day N] [--turns]` measures.

Changed, because the behaviour is meant to be different:

- `mistakes.test.js`: when he stands by his work, somebody looks once more with just that doubt (it was: nobody looks). A test that the doubt is told was added.
- `aim.test.js`: one more read of the window, which is the look at the form before "done".

Run on the last state: the 147 test files that load anything changed here. 2579 pass, 3 did not:

- `sooner.test.js`, two about speech ("what can't go wrong is done before the turn is over", "a sentence that goes on after a breath"). They measure a quarter of a second, and eight streams shared four processors. The first fails on the untouched 9.2 at the same load as well (2 of 2) and passes here in one of three; the second passed each time on its own.
- One about making a video ran into its limit of four minutes; it passed in the run before.

Run all three again when the computer is quiet. The whole suite and the Windows scripts were not run.
