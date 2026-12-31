# Bob 9.0, stream `meaning`: he does what was meant, and all of it

**In short:** measured with a stand-in for the model, 60 unseen wishes, two rounds: 8.3 did 104 of 120 wholly right, 9.0 did 107. **That is 16 misses down to 13, not the half that was asked for, and with so few wishes it may be chance.** What did change: nothing forbidden was done any more (2 → 0) and he stopped less often without a word though something was missing (9 → 5), for about 6 % more tokens. Without a model: a skill that reads only half of a wish no longer gets it, as far as that can be told from its words.

## What a user notices
- "Set a timer for ten minutes and tell me which of these flats is cheapest": the timer no longer swallows the rest.
- "Not", "only", "except", "unless", "before you", "if so" stay with the thing they are about, up to the end.
- "A timer for twenty minutes, no, make that twenty five": the number changes, the rest stays.
- Before "done": a part without any trace is taken up again or named as not done; so is "don't send it" when something was sent.
- "The other one" is the other window of that program. With several he takes the likeliest and says which; he asks only where the wrong one can't be brought back.
- "Exclude the top face" with Blender in front is "extrude"; the same for FL Studio, Ableton, LaTeX, Zotero, Tinkercad, KiCad, Resolve, Figma, git and others.

## Sentences to try
1. "Save that, shut Word, and fire up Minecraft, I've earned it."
2. "Delete slides six to nine, no, six to eight, and update the table with the numbers from Excel, but don't save yet."
3. "Check if the bill has come, and if so save it under Household, otherwise remind me on Friday."
4. Two Word windows open: "Copy that into the other one."
5. In FL Studio: "Turn the high hats down and side change the bass."

## With a stand-in for the model (60 unseen wishes)
A small model, and a larger one for a third of the second round, got what Bob would send and nothing else; its answers went through the real agent on a pretend PC with nine programs. The same wishes with the code of 8.3 and of 9.0.

| | 8.3, round 1 / 2 | 9.0, round 1 / 2 | both rounds |
|---|---|---|---|
| wholly right, no question asked | 50 / 54 of 60 | 52 / 55 of 60 | **104 → 107 of 120** |
| wishes with a part missing | 9 / 6 | 8 / 4 | 15 → 12 |
| parts missing | 13 / 9 of 155 | 11 / 5 of 155 | 22 → 16 of 310 |
| something forbidden done | 2 / 0 | 0 / 0 | 2 → 0 |
| ended with a question | 5 / 1 | 4 / 4 | **6 → 8** |
| ended without a question though a part was missing | 4 / 5 | 4 / 1 | 9 → 5 |
| turns, tokens per wish | 4.5, 7,217 / 2.9, 6,140 | 4.5, 7,357 / 3.6, 6,791 | 3.7 → 4.0, 6,680 → 7,070 |

- The larger model did all 20 of its wishes right with both versions: the difference, if there is one, is with the small one (84 → 87 of 100).
- Not the same 9.0 in both rounds: round 1 ran before the check at "done" was narrowed to long wishes; in round 2 the first and last twenty ran before one more, smaller narrowing. Round 1 of 8.3 had one player that gave up before its first answer; another took its place.
- The wishes, the pretend programs and the marking are my own. Every wish whose miss was looked at went to the tuning set and was replaced before these runs, the last five after a false start; of the others only totals were read, some of them on earlier states too. The screen was given as text, not as a picture.

Causes that were found on the 51 wishes used for tuning, and what changed:
- After a "yes" the model was never told that it had got one, and asked again. Now it is.
- "Done" came in the same breath as clicks and keys whose effect it had not seen. A long wish with several parts is now held against its parts once more; short ones and those that get the second look anyway are not.
- "The speech" was changed in the report that stood in front. Now he is told which open window has that name, and "that" is named where the sentence says it ("move that (the call with Tom)").
- "Save it, but don't print it" and parts without a known verb got lost or garbled in the list.
- Six of these are kept as tests (`test/blind/meaning/lessons.js`, `test/blind-wishes.test.js`).

## Numbers without a model (`node test/meaning-bench.js known|later|held`)
| 8.3 → first round → now | known (360) | later (180) | **unseen (200)** |
|---|---|---|---|
| wholly right | 347 → 354 → 351 | 174 → 177 → 177 | **194 → 193 → 189** |
| partly right / wrong | 3/10 → 3/3 → 6/3 | 1/5 → 1/2 → 0/3 | **2/4 → 3/4 → 5/6** |
| a part left out is noticed before "done" | 5 → 53 → 53 % | 2 → 41 → 43 % | **4 → 49 → 49 %** |
| false alarm at "done" | 1.9 → 2.8 → 2.8 % | 1.1 → 1.1 → 1.1 % | **0.5 → 2.5 → 2.5 %** |
| tokens on top, several parts / one | 10/0 → 76/0 → 51/0 | 1/0 → 64/5 → 40/0 | **7/0 → 67/2 → 39/0** (most 84) |

- **On the unseen part 9.0 is now a little worse than 8.3 (189 against 194).** It fell when the other streams joined; which wishes these are I did not look at, so the cause is open.
- **The list did not get better on unseen wishes.** Of 110 with several parts 47 are taken apart wholly right (43 %; 41 % in the first round, counted slightly differently). New rules raised the known ones from 55 to 59 % and the unseen ones not at all, so I stopped: more of them would only fit my own examples.
- Another stream's rule leaves the list out for two plain parts, to save tokens. So only 24 of 106 unseen wishes with several parts go out with a wholly right list. The check before "done" does not depend on that.
- Found on the way: skills that joined later took half a wish (a container for a shop landed in the calendar), as they do not answer when they are only asked for practice. Fixed in `covers.js` for all of them.
- Steady jobs, 8.3 → 9.0: 20 of 20 both, 106 → 105 replies, 19.8 → 19.7 cents.

## How it works
`sense/wish.js` takes a sentence apart (parts, limits, conditions, order, taken back), `sense/covers.js` puts nonsense in the place of each part and sees whether the skill still wants the sentence: then it never read that part. `sense/outline.js` writes the line for the model, `sense/ticked.js` compares at the end, `sense/refs.js` finds "the other one", `hearing-terms.js` has the words of the programs. An unknown verb is recognised by its place ("frost it").

## Tested and not tested
- The whole suite (602 files) ran before the last fixes. What failed then through my changes is fixed. Nine files still fail: `briefs-a`, `call`, `during`, `quiet`, `together-parts`, `proof-live`, `proof-worker-lifetime`, `detective`, `detective-answers`. The first seven fail on the joined branch without my last work as well, the last two already did in 8.3.
- 124 of the 124 files that send sentences through the parts or check these rules ran again on the final code: only `together-parts` fails. The rest of the suite was not run again on it, but for some twenty files around the agent.
- New: `test/meaning.test.js`, `test/hearing-terms.test.js` (over 9,000 other sentences must stay as they are).
- **Not tested: the model that Bob really uses, any real Windows program, any microphone.** Everything ran on the pretend PC on Linux; no Windows run was started.

## Open
- "It" and "that one from before" are left to the model, except where the sentence itself or the name of an open window says what is meant.
- "Open the Visual Code Studio and put it on the left half, and the browser on the right": on the pretend PC no window opens, so the placing could not be seen. Please try it.
- Changes of mind inside a letter or a reminder's words ("or no, he's in class till five") are left to the model.

## Changes outside my own files
- `session.js`: the gate in `skillsFor`, parts done one by one in `readAs`, program words in `hearAs`. `agent.js`: `outlineFor`, at "done" a pushback for a broken limit and one look at each part (`eachPart`), and a note that they said yes. `asked.js`: exports `SIGNS`.
- One word, `heeds`, on skills that hand a wish on: art/studio, tasks, rules, memory, toolkit, parts crew, dictation, features, learned, live-typing, long, names, terms, text, visual. **A new skill needs it only if it passes the sentence on unread:** `'all'`, `'limits'` or `'words'`, see `covers.js`.
- `hearing.js`: 12 terms instead of 8. `parts/pointing.js`: asks `refs.js` for every sentence. `test/blind.test.js`: reads only `.json`.
- `test/text-bench.js`: the same word on its own copies of the skills.
- **For `listening`:** `hearing-terms.js` exports `expects(title)` and `mendTerms(text, { front, known })`. `parts/terms.js` already puts its words before those of `dialect/trades.js`; `hearing.js` now takes 12 of them instead of 8.
