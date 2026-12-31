# Review of the whole of Bob 9.0 (branch `claude/bob90-engineer`)

Four reviewers looked at one area each, without being told what the authors think: files that 8.3 already had, the making of things with all 13 tools, where sentences go, and settings and privacy. Compared with 8.3 (`5e44ba2f`). Each fault under "wrong and mended" was shown by a test or a run before the mend. No real key was used, and Bob's own model was never asked.

## What would make somebody with 8.3 wish they had not updated?
In my judgement, likeliest first. Ordinary days cost the same as before (13.80¢, see `90-costs.md`), and settings survive.
1. **The first thing they have made is poor.** No tool was ever tried with the real model. Everything rests on answers written for the tests. That is the largest unknown, and a small paid trial by the owner would settle it.
2. **A sentence that always worked does something else.** This was the commonest fault of the review, and nearly every join of the streams brought new ones. 415 sentences are guarded now, not everything people say.
3. **Writing costs more and takes longer without being asked for**: critic mode is on by default, an essay costs about 13% more.
4. **"Make me a 3D fox" ends with "get Blender".** The best-known example is a dead end for most people (`90-first-quarter.md`).

## Wrong and mended, worst first
**What was sent or kept though it should not be**
- Keys and passwords in a text or in a program Bob made went to the model with critic mode, flash cards, LaTeX and changes to that program. They are hidden now, and put back in the file. `24f9d5ec`, `3ef77358`, `9e6a598e`
- "Keep no history" still wrote the critic's verdicts to the disk, and taste was learned from speech not meant for Bob. `24f9d5ec`, `3ef77358`, `7ee65017`
- A commit, push or Drive upload that was cut off counted as "can simply go on", so it could have been done twice. `a2349bc4`
- Copies of the user's files stayed in the temp folder after a crash. `24f9d5ec`

**What did something else than was said**
- "Yes" to an approval ran a half-heard sentence instead, when "was that for me?" was showing. `264f3b94`
- **The rest of a wish was lost without a word**: "do the table again every Monday and email it to Dana" left out the mail. The joined code asks skills "only for practice", and skills that say nothing to that counted as having heard everything. About 45 places in the code leave early like this. Another stream found the same at the same time (`309a1f43`), and its mend is the one that stayed. Kept in `test/review-covers.test.js`
- "To Jonas and Mira, no, just Mira" reached the model as "not to be done: Mira". `3dc8d34b`
- After something was made, everyday sentences ("turn the music up", "make this a heading") began a paid change of that thing: 105 of about 1,300 tried. `41e7ef1d`, `48ec8554`, `1656e57e`
- "Now add a hat" changed the older thing instead of the one in the making. `77c5fed7`
- "Close that tab, no, the other one" closed all the others. With several open Bob asks which one. `cbc9e0cb`, `01ae9e05`

**What was lost or stopped working**
- One damaged entry in the list of made things left Bob deaf to every sentence. `ad92be20`
- A good first version was lost when the net, the limit or the disk failed in round two; a full disk left half things behind. `8a1abac8`
- A link to another site ended the browser part of a job as if the user had said no. `0b23983f`
- A taught job with a step left out went to the model. `b57e1b22`
- Two commands were called `cite`, so an essay's list of sources failed. Now one command does both. `9e9b1b96`, joined with `947d0d8b`
- Several recordings as separate files always failed (`e0ca5b65`). Nonsense from the model froze Bob for up to 15 seconds (`704bb8d0`).
- Results were told up to 6 minutes late, or too early. `f6a6d181`

**What cost more than it should**
- A way that had proven itself went to the model again when the wish had "both" or "all" in it. `75489502`, also found as `879e6ee7`
- "Disk full" went back to the model five times, paid each time. `2392ff6b`
- One wish became two jobs: "a presentation, 8 slides, with notes", "a beat and make it an MP3", "analyze sales.xlsx and tell me what stands out". `a4dbdf06`, `c5ffc11b`
- Seven kinds of sentences that 8.3 did by itself went to the model. `92a52933`

**Smaller**: a false warning about an attachment (`e6bb690b`), "put the essay into Word" when the essay was worked over or made into slides (`75489502`), "model of bicycle gears" (`204a6557`), about nine more in the making of things.

## Mended afterwards, until `6dee35e0`
- **Keys, passwords and card numbers had nine more ways out**: files read for making things, hand-offs between jobs, tables, prompts for other AIs, taught jobs, copied references, `bob.log`. `test/review-secrets.test.js`. Still open: a program that is let into a folder reads its `.env` itself; pictures are not searched; a secret without a known form or a telling word is not found.
- **"Keep no history" holds for the Studio, verdicts and taste** (`src/main/off-record.js`, one test each). On the disk stays the source of a thing, or it could not be changed after a restart. Plans and taught jobs from before the switch stay until they are deleted.
- **"Yes?" and "Send it?" sent**, in 8.3 as well; now he asks again. Questions about what he waits for are answered, on a call too.
- One sign written 60,000 times held Bob for seconds, thousands of blanks for minutes. `test/review-time.test.js`
- The catalogues are named before the first search.

## Shown, for the owner to decide
- **Critic mode is on by default.** People who come from 8.3 pay for at least one more request on longer texts, and more rounds on things that are made. `src/main/settings.js:23`

## Suspected, not shown
- "1.234" in a number box is typed as it stands; a German user may mean 1234.
- On Windows: a program's children that outlive the stop, a thing titled "CON", time asleep counted against a tool's limit.

## Matters of taste
- After something was made, "make the song louder", "remove the background" or "add the date" go to the PC, not to that thing.
- "A game about circuits" goes to the circuit tool. "Check my deck" and "what is due in Canvas?" need the right window in front.

## Looked at and fine
- A profile from 8.3 opens in 9.0 and again in 8.3 with nothing lost. "Ask before every step" holds.
- About 3,900 sentences compared side by side with 8.3. No two skills share a place in the order.
- A kept test sends 415 sentences through all of Bob (`test/review-routes.test.js`, under a minute).

## Not checked
- Real Office and browsers on Windows, and what the real model answers. Only the programs Bob writes ran on Windows.
- Hidden instructions in files were only looked for by reading. Connections that hang, and quitting Bob while a program runs, were not tried.
- "Ask before every step" was not tried tool by tool, nor a change of key in the middle of a job.
- Most of the guides in `know/`, parts of `crew/` and the CSS were only skimmed.

## Tests
**The whole suite has not run to its end on the last commit. Do that before publishing.**
- Whole suite on `1656e57e`, before most mends: 8,228 passed, 31 failed, 20 cancelled. 22 failures and the 20 cancelled need a newer Node than this computer has. The other nine are mended, or came from the load here.
- Whole suite on `874451b3`, stopped about half way for time: 4,109 passed, 37 failed. 22 of those need the newer Node. The files of the other 15 pass on the last commit, run by themselves.
- `49a87902`: the first 136 of the 302 files that this run had not reached, 1,693 tests passed. `proof-worker-lifetime` fails here, as it did in the run before (Node).
- `409f2143`, joined with all streams as of 00:18 UTC, where nothing differs from the join but this report: the review tests and five more files pass, and `pdf-page` (12), which was only slow.
- Windows, workflow "Real programs", part `program`: green on `49a87902`. The run before it found Critic mode standing twice in Settings (`cd96df77`). Nothing else was tried on Windows.
- One test changed its meaning on purpose: how many kinds of jobs are timed (`c5ffc11b`).
