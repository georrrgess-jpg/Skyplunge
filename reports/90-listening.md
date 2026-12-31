# Bob 9.0, stream `listening`: when he is spoken to, and when a sentence is over

Branch `claude/bob90-listening`, with `claude/bob90-join` merged in. Nothing published, version untouched.

## What a user notices
- What is meant for Bob is hardly ever met with silence. When he is not sure, the bar says quietly “…”: was that for me? with Yes and No; a word or a click is enough. Never plain silence when his name was said, he has asked, is at work, speaks, or you have just talked.
- He keeps out of talk that is not for him: calls, meetings, TV, reading aloud, muttering, other people in the room. He ignores his own voice out of the speakers.
- He no longer goes deaf after three sentences of others. He dozes after 25, says so on the bar, and wakes at his name.
- “I wasn’t talking to you” ends what came of that sentence, not the job from before. “Yes, you” or saying it again does it. He learns a little from both.
- He waits longer after “Where did I put…”, and for somebody who has already stopped once in the sentence. When nothing comes he asks for just that: “And what else?”, “For what?”.
- In a job he listens for the words of that job (Blender, Excel …), also with another window in front.

Try: “What do you think of the sea?” then “What do you think of mountains then?” · in a call: “Hang on, Mum. Open my calendar.” · “Mum, where are my shoes?” · “Copy the first three rows and” (and stop) · “I wasn’t talking to you” · “Forget what you learned about when I talk to you”.

## How it works
One decision in one place: `src/main/addressed.js` weighs about 75 signs (words, open question, job, last exchange, call, video, game, music, loudness, pitch, echo, habits) to a chance, then do / show / leave. On the PC, 7 to 10 ms, no model, no cost. Weights come from `test/addressed-train.js`. Loudness and pitch are compared with the last few requests, in memory only: no voice print, nothing recorded, nothing new sent. What he learns from the user is a dozen numbers in one file, listed and deletable (`KEPT.ears`).

## Numbers: is it for him?
Each moment goes through the whole of Bob; the models are stand-ins (`test/addressed-bench.js`, `--final`, `--unseen`). “Last set”: 340 moments by a helper who had not seen the code, run once, before the last small changes; run again on the final code it gives the same (0 silent, 40 shown; 7 reacted, 49 shown).

| | known, 8.3 | known, 9.0 | last set, 8.3 | last set, 9.0 |
|---|---|---|---|---|
| for him: **silent** | 0 of 214 | **0** | 1 of 219 | **0 of 220** |
| for him: shown, one word goes on | 0 | 14 (7%) | 0 | 41 (19%) |
| not for him: did something | 17 of 246 (7%) | 4 (2%) | 11 of 120 (9%) | 3 (2.5%) |
| not for him: asked the big model | 164 (67%) | 8 (3%) | 71 (59%) | 4 (3.3%) |
| not for him: shown | 0 | 118 (48%) | 0 | 49 (41%) |
| not for him: nothing at all | 65 (26%) | 116 (47%) | 38 (32%) | 64 (53%) |

- Did something + asked the model is 5.8% on the last set; the aim was 5%. By deeds alone it is 2.5%.
- The older unseen set (240, three sentences of it looked at): silent 1 of 119, shown 14; for others 5 did, 8 asked the model, 54 shown of 121 (8.3: 16 and 76).
- 8.3 stalled on one of the 340, which is left out for it. 15 of them stood word for word in the training as well; without them the shares are the same.
- “Shown” is the price of the new balance: of hard sentences that were for others nearly half get the quiet line. In ordinary hours it is rare, since he asks less after two without an answer and dozes: 5 times in an hour of TV, 4 in a call of 20 minutes.
- 8.3 was never silent here because it asked the big model about nearly everything. That model may still answer “not for me”: that costs money, and could not be measured without a key.
- Checked in five parts on all 2118 moments, mostly hard ones, by the decision alone: silent 1.2%, shown 18%; for others 13% done, 49% shown.
- Plain orders from other collections in a quiet room (583): at most 0.5% silent, 1 to 4% shown.

Last set by situation, 9.0 (reacted + shown of all that was for others | shown of all that was for him):
in a call 0+12 of 23 | 7 of 11 · video 0+3 of 6 | 2 of 7 · music 0+0 of 3 | 2 of 8 · game 0+0 of 3 | 0 of 3 · his question open 0+3 of 4 | 3 of 22 · yes or no open 0+5 of 5 | 2 of 12 · at work 1+9 of 11 | 2 of 27 · he speaks 2+0 of 4 | 0 of 6 · otherwise 4+17 of 61 | 23 of 124

## Numbers: is the sentence over?
`test/turns-bench.js`, share of people cut off, and usual wait; thrifty / live words. “Fresh” is a set of 151 by somebody who did not know the code. First two rows before the merge, the last after it.

| | 8.3 | 9.0 |
|---|---|---|
| known | 6% / 1%, 530 / 610 ms | 6% / 1%, 542 / 622 ms |
| kept away (its failures were looked at) | 14% / 7%, 528 / 610 ms | 11% / 2%, 556 / 610 ms |
| fresh | 15% / 8%, 740 / 830 ms | 13% / not measured again, 702 ms (before the merge 11% / 8%, 660 / 766 ms) |

Half a sentence and nothing follows (fresh): he asked for the rest 0 of 8 → 6 of 8 (looked at).

## Speed and cost
- **End of the sentence to the deed**, plain requests of `addressed-bench`, middle. One Bob at a time in a process that has warmed up, as after the start: 8.3 **35–39 ms**, joined 9.0 before **82**, now **82** (slowest twentieth 225 → 104–108). Six new Bobs at a time in a cold process, the way of the old 122 / 193: 8.3 98, before 205, now **179**. So the aim of 130 is met once he is warm, not in the cold bench, and he still takes about 45 ms longer than 8.3. `reaction-bench` (before this round): 260 ms on the usual line, 243 live.
- **First sentence after the start** (only what the PC computes): 1.9 s, and 0.6 s after today's rehearsal → **about 0.27 s**. That is `talk/warm.js`: 3 s after the start, about 3.5 s in small steps while nobody speaks; it asks `match` only and does nothing. Its longest single step is 0.2–0.3 s.
- The ten most costly parts for each sentence, in ms (first time ever in brackets): crew at 17 1.2 (436), crew at 5.96 0.9 (89), self 0.7 (159), visual 0.7 (46), craft 0.6 (38), desk 0.3 (14), tasks 0.3, text 0.3 (24), placing 0.2 (10), live 0.2 (16); all 156 parts together 10.5. No part stands out any more: the rest is many small ones, asked 3 to 4 times over. Kept for a sentence now: what the parts answered (`onOne` in `session.js`), names of settings, expressions of music and trade words. That made no measurable difference to the middle; the gain is the warming up.
- Same outcome before and after for 1033 of 1040 sentences; the other 7 differed only with three benches running at once, and were the same 3 of 3 times by themselves. `test/quick-heed.test.js` counts the questions to the parts.
- Cents an hour of listening (`test/ears-bench.js`), 8.3 → 9.0: TV 1.20 → 1.58 (more, since he goes on listening longer) · TV with a command every 6 minutes 9.17 → 6.42 (not heard while dozing: 576 → 451 of 600) · call of 20 minutes 0.84 → 0.61 · 40 commands 0.56 → 0.56 · dictation 11.28 → 11.28.
- Said during a job (`test/during-bench.js`): 100 of 100 where they belong.

## Not tested
- **Real microphones, above all.** How loudness and pitch behave behind the automatic gain, real voices, real rooms, echo: nothing of it. The sentences are written, not recorded.
- How loud programs are and who has the microphone was only asked on a Windows PC without a sound card, never answered there. Try once with a video and a call.
- No real key: what the big model makes of a sentence.
- Windows run of `windows-pc`, `windows-talk`, `windows-wake` is green on the final code (run 52866786972).
- Whole suite (8537 tests, without `detective` and `proof-live`, which cannot run here): what this branch broke is mended and those files were run again. What still fails also fails on `claude/bob90-join`: `briefs-a` (2), `during` (“what they ask for right after a stop”), `quiet` (Google Docs), `together-parts` (Blender), `proof-worker-lifetime` (3). `over`, `conversation`, `video-part` and one more in `during` failed once under load and passed alone.

## Open
- Weakest: talking to oneself and to somebody beside him right after a talk with Bob; children’s requests are mostly shown, not done.
- While he dozes a request without his name is not heard. The bar says so.
- Trained on English. Other languages rest on the situation more than on the words.

## Changes outside my own files
`session.js`, `wake.js`, `over.js`, `breath.js`, `pc/mixer.js` (`around`), `parts/saved.js`, `parts/easier.js`, `renderer/island.js`, `renderer/melody.js`, `renderer/home/privacy.js`; tests that held the old rule: doze, quick, agent, play-wishes, rig. `hearing-terms.js` is wired in by stream `meaning`; mine only adds the words of the job.
