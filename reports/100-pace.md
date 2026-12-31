# Bob 10, stream `pace`: sooner at work, and less work for it

Branch `b100/pace`. Everything ran in Bob's real session with all parts loaded, but with a pretend model, a pretend microphone and a pretend desktop. No real key, no Windows. The computer was shared by eight streams (load 10 to 30 on 4 processors), so 9.2 and this version were measured in turns; what matters is the difference, not the single number.

## What a user notices
- **He begins while he still waits to be sure that you are done.** The model is asked during that wait, and the reply is kept back. If you go on or say "stop", it is thrown away: nothing is shown, said or done. What wants to be sent, bought or deleted still asks first.
- **The first sentence after the start** is understood sooner on a PC that is not busy with other things, also when you are typing or moving the mouse while he gets ready. It is still the slowest one of the day.
- **"Find me a cheap flight to Lisbon"** goes off without a picture of the letter you have open: quicker, cheaper, and the letter stays where it is.
- **Google Docs with nothing selected:** 0.25 instead of 0.6 seconds of waiting, once he has seen that program copy three times.
- **Typed wishes** begin up to 0.07 seconds sooner.

## Numbers
From the last sound until the model is asked (`node test/pace-bench.js`, the middle of 4 questions and 6 wishes, three rounds in turns):

| ms | 9.2 | now |
|---|---|---|
| a question | 604, 666, 676 | 421, 423, 484 |
| work on the PC, somebody who talks straight on | 804, 810, 812 | 643, 696, 705 |
| work on the PC, somebody who often stops | 757, 838, 761 | 755, 758, 779 (**not better, on purpose**) |
| his own work after he was sure | 65, 92, 71 | 13, 11, 11 |
| his own work on a sentence in all | 47, 96, 52 | 37, 65, 51 (hardly better) |
| first sentence, 2.5 s after the start | 1973, 3808, 2293 | 1284, 2831, 2775 (better in two of three pairs: on a PC this busy **hardly a gain**. With the PC less busy and never a gap between keys five seconds after the start it was 590 to 637 in the audit and 303 to 403 now, though measured at different times) |

Counted, so the same on every PC:

| | 9.2 | now |
|---|---|---|
| times that a part is asked about a sentence (41 sentences) | 37,191 | 18,300 |
| wishes that lead elsewhere and still took a picture along (17) | 17 | 2 |
| wishes about the screen that have their picture (8) | 8 | 8 |
| early requests that were the very one asked a moment later | - | 22 of 22 |
| 6,000 sentences from the tests, understood the same with and without the notes | - | all |

**Ten fresh cases**, written after building: ten as they should be, but two only after the check itself was mended. One used a sentence spoken 0 ms after the last one, where 9.2 also asks "was that for me?". The other said "stop" after the wait was already over; 60 stops at random moments were then tried, and no click came after any of them.

## What it costs
- A wish that leads elsewhere: 1,104 tokens less in its first request, about 0.14 of 0.23 cents.
- A reply asked for in vain: about 0.03 cents for a question, 0.23 for work with a picture (at Balanced, reckoned, not billed). He counts how often that happens and stops asking early above 34 % for questions and 14 % for work. For work he does it only for those who seldom stop inside a sentence.
- Nothing is asked early at Cheapest, when saving, over the limit, in private windows, or when a web search would be needed.
- An ordinary day, **estimated**: with five wishes that lead elsewhere 5,500 tokens less; with 40 early requests of which one in ten is in vain, 0.1 to 0.9 cents more. That is about even. Nothing new goes into the prompt.

## Not reached
- The first sentence in the first two seconds after the start: 1.3 to 2.4 seconds as before.
- Whoever often stops inside a sentence waits as long as before.
- pace-4 was not part of this stream.
- An idea to leave alone: switching V8's regexp compiler off while he gets ready halves the time, but switching it back crashed the program four times out of four.

## When joining
- **Skills**: a "no" of a skill is kept for one sentence, at most 2.5 seconds, while the window, the job in hand and the like stay the same (`src/main/talk/notes.js`). A new skill whose answer hangs on something of its own that can change within that time needs `fickle: true`.
- **`session.js accept()`**: whoever adds a new way for a sentence there adds it to `foresee()` as well. If it is forgotten nothing wrong is done, but a request may be paid for in vain.
- **`agent.js`**: one line in `modelShot`, three in `sees`, two at the end of a turn, the wait in `yieldToUser`, the pauses in `read`. `asked.js`: some words in one expression.
- **`settings.habits.goesOn`** has new keys, `see …` and `copy …`, with a number each: kinds of wish and names of programs, no words of the user.
- **Tests and benches**: `utter()` in `test/speech.js` takes `how`; `reaction-bench.js` has `--all`. Its figures are not to be compared with older ones unless `--no-ending` is given.
- `test/marks-texts.js` is not a test: started without a folder it downloads thirty texts into the current one. That happened here once; the files were in a local commit for a while and have been taken out of the branch.

**To be tried on real Windows, which could not be done here:**
1. Getting ready from 1.5 seconds after the start while somebody types: do marks of templates still come, does anything stutter? (`betweenKeys`, `main.js`)
2. A wish typed to Bob: do the first keys land in the right window? (`yieldToUser`)
3. Nothing selected, then something selected, in Google Docs, on a slow PC as well.
4. The picture of the early request when the screen changes during the wait.
5. The benches there, at rest: the limits were set on a busy computer.

## Tests whose expectation has changed
- `test/quick-heed.test.js`: he gets ready "mostly" instead of "only" while nobody types. Waiting for that was why the first sentence took so long.
- `test/cost.test.js`, `test/capture-60.test.js`: these are about pictures, and "book a table for two" no longer takes one along. The sentence is now "add a table for two"; what is checked is the same.

## What was run
- 76 test files around this stream, two at a time: 1194 of 1198 tests pass, 2 are skipped as they were before, 2 failed: the head start test of this stream (mended since, see below) and "40 questions with known answers" in `test/detective-answers.test.js`. That one fails in 9.2 on this computer in the same way (its Node has an SQLite that cannot lock). Two timing tests of this stream failed once under load; they now measure something that does not depend on it.
- The whole suite and the Windows scripts were not run. What the real model answers was not tested.
