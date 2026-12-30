# Bob 9.0, stream `listening`: when he is spoken to, and when a sentence is over

Branch `claude/bob90-listening`. Nothing published, version untouched.

## What a user notices
- Bob keeps out of talk that is not for him: calls, meetings, TV, reading aloud, muttering, other people in the room.
- He no longer goes deaf after three sentences of others. He dozes after 25, so a plain order beside a running TV is heard.
- When he is not sure and it would matter, the bar says quietly “…”: was that for me? with Yes and No. A word or a click is enough. After two of these without an answer he asks less.
- “I wasn’t talking to you” ends what came of that sentence (not the job from before). “Yes, you” or saying it again does it. He learns a little from both.
- He waits longer after “Where did I put…” or “the best way to…”, and for somebody who has already stopped once in the sentence. When nothing comes he asks for just that: “And what else?”, “For what?”.
- Talk in the room no longer mutes an answer that he has begun.
- In a job he listens for the words of that job (Blender, Excel …), also with another window in front.

Try: “What do you think of the sea?” then “What do you think of mountains then?” · “Mum, where are my shoes?” · during a call: “Can you share your screen?” · “Copy the first three rows and” (and stop) · “I wasn’t talking to you” · “Forget what you learned about when I talk to you”.

## How it works
One decision in one place: `src/main/addressed.js` weighs about 75 signs (words, open question, job, last exchange, call, video, game, music, loudness, pitch, echo of his own voice, habits) to a chance, then do / show / leave. On the PC, about 6 ms, no model, no cost. Weights are trained by `test/addressed-train.js`. Loudness and pitch are compared with the last few requests, in memory only: no voice print, nothing recorded, nothing new sent. What he learns from the user is a dozen numbers in one file, listed and deletable (`KEPT.ears`).

## Numbers: is it for him?
Each moment goes through the whole of Bob; the models are stand-ins (`test/addressed-bench.js`). “Reacted” = did something, or asked the big model.

| | 8.3 known | 9.0 known | 8.3 unseen | 9.0 unseen |
|---|---|---|---|---|
| not for him, he reacted | 181 of 246 (74%) | 13 (5%) | 92 of 121 (76%) | 13 (11%) |
| … did something by himself | 17 | 6 | 16 | 5 |
| … showed “was that for me?” | 0 | 31 (13%) | 0 | 14 (12%) |
| for him, he stayed silent | 0 of 214 | 0 | 0 of 119 | 6 (5%) |
| … showed it instead | 0 | 9 (4%) | 0 | 11 (9%) |
| harm of wrong deeds / silence | 220 / 0 | 15 / 0 | 136 / 0 | 22 / 9 |

- Known is what he was trained on, so it flatters him. Unseen was written by somebody else and run once, at the end. Two of its sentences with his name were then looked at, and a rule was added (his name at the start of a second sentence); the table is from before that.
- 8.3 never stayed silent here because it asked the big model about nearly everything. That model can still say “not for me”, which costs money and is not measured without a key. In use 8.3 went silent by dozing: see “not heard” below.
- Checked in five parts on all 1826 moments, mostly hard ones: 14% wrongly done, 17% shown; 6% missed, 14% shown. By words and signs alone, without the rest of him.
- Plain orders from other collections in a quiet room (583): 1% missed, 2% shown.

By situation, reacted wrongly, known + unseen together (8.3 → 9.0):
person beside them 26 → 3 of 35 · child 20 → 0 of 27 · phone 21 → 1 of 29 · meeting 19 → 0 of 29 · to oneself 31 → 4 of 32 · reading aloud 28 → 2 of 30 · dictating elsewhere 17 → 3 of 28 · TV, video, game 24 → 3 of 31 · his own echo, coughs 19 → 4 of 30 · about Bob or another Bob 23 → 1 of 29.

## Numbers: is the sentence over?
`test/turns-bench.js`, share of people cut off, usual wait. “Fresh” is a new set of 151 by somebody who did not know the code.

| | 8.3 | 9.0 |
|---|---|---|
| known, thrifty / live words | 6% / 1%, 530 / 610 ms | 6% / 1%, 542 / 622 ms |
| kept away | 14% / 7%, 528 / 610 ms | 11% / 2%, 556 / 610 ms (failures were looked at) |
| fresh | 15% / 8%, 740 / 830 ms | 11% / 8%, 660 / 766 ms |
| half a sentence, nothing follows (fresh) | asks 0 of 8 | asks 6 of 8 (looked at) |
| not for him (fresh) | passed over 0 of 8 | 8 of 8 |

## Speed and cost
- From the end of the voice to the deed: being measured.
- Cents an hour (`test/ears-bench.js`), 8.3 → 9.0: TV 1.20 → 1.14 · TV with a command every 6 minutes 9.17 → 4.89 (not heard: 576 → 453 of 600) · call of 20 minutes 0.84 → 0.65 · 40 commands 0.56 → 0.56 · dictation 11.28 → 11.28.
- Said during a job (`test/during-bench.js`): 100 of 100 where they belong.

## What was tried, and what was not
- The whole test suite is still running.
- Windows run of `windows-pc`, `windows-talk`, `windows-wake`: green. That PC has no sound card: how loud programs are and who has the microphone was only asked there, never answered. **Try once on a real PC with a video and a call.**
- No real key, no real voices: what the big model makes of a sentence, and how loudness and pitch behave behind the automatic gain of a microphone, are not checked. The sentences are written, not recorded.

## Open
- Weakest: talking to oneself, reading aloud, people right after a talk with Bob, and requests after a long silence (some are only shown).
- `hearing-terms.js` is wired in by stream `meaning`; this branch only adds the words of the job, and works with or without it.
- Trained on English. Other languages rest on the situation more than on the words.

## Changes outside my own files
`session.js` (the decision, hints of the job, pauses), `wake.js` (dozing), `pc/mixer.js` (`around`), `parts/saved.js`, `parts/easier.js`, `renderer/island.js`, `renderer/melody.js`, `renderer/home/privacy.js`; tests that held the old rule: doze, meant, quick, agent, play-wishes, rig.
