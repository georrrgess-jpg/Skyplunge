# Bob 10, stream `words`: what he hears is what gets done

Branch `b100/words`, from 0a269be1. Everything below ran in Bob's real session with all its parts, but on a pretend PC, with a stand-in for the model and without a real key. No Windows, and what a real model answers is not tested.

## What a user notices
- **Two wishes in one breath are both done.** "Remind me tomorrow to call the bank and set a timer for 10 minutes" was one reminder with all of it as its text. The same went for notes, facts, lists, searches, typed text and named timers. "Remind me to call Mum and close the garage" is still one reminder. Where both can be meant, he does the sure one and asks once about the other.
- **A question may stand beside a wish.** "Start a 20 minute timer for the laundry and what's the capital of Norway": the timer runs, and the question gets its answer.
- **Small wishes are done beside a running job.** The job goes on and hears nothing of them. Before, "add milk to my shopping list and set a timer for 5 minutes" lost the milk while he was busy.
- **A note keeps every word**, and "change the note to plumber at 4" changes it.
- **One shopping list, whatever it is called**: groceries, food list, shopping list. "What do I need to buy?" reads it out. Whoever has two of them is asked once whether to put them together. The dinner plan's groceries go onto it when asked.
- **A correction changes only what was meant.** "Google cheap flights to Rome", then "no, Milan", searches cheap flights to Milan, and not "Milan". The same for a reminder ("no, Laura"), a line on a list ("make that oat milk instead") and a timer ("I meant minutes, not hours").
- **A meeting keeps its own notes**: "we agreed ...", "action item for Dana: send the budget" go to the meeting's notes and its list, and not to his memory.
- **Shorter ways to say things**: "dark mode on", "lock this thing", "reminder for Wednesday to ...", "is Spotify still open?", "block an hour tomorrow at 3 for deep work", "we need eggs on the grocery list".
- **Right words are no longer "put right".** Of 880 plain sentences he used to change 4; now none.

## Numbers
Before is 9.2, measured with the same scripts on the same machine. "Model" is a trip that a model has to make; it is slower and costs money, but it is not wrong.

| | before | now |
|---|---|---|
| Two wishes of which the first takes words along (26) | 13 right, 3 model, 10 wrong | 25 right, 0 model, 1 "wrong" (see below) |
| Pairs of wishes, joined in seven ways (220) | 161 both, 48 model, 11 lost one | 219 both, 1 model, 0 lost |
| Orders said to him directly (40) | 26 right, 12 model, 2 wrong | 28 right, 12 model, 0 wrong |
| Everyday sentences (150) | 108 right, 28 model, 5 chat, 4 wrong, 5 not judged | 120 right, 19 model, 5 chat, 1 wrong, 5 not judged |
| A second set of them (109) | 66 right, 35 model, 2 chat, 1 wrong, 5 not judged | 72 right, 28 model, 3 chat, 1 wrong, 5 not judged |
| Sentences that hang on the one before (69) | 25 right, 37 model, 2 chat, 4 wrong | 28 right, 35 model, 2 chat, 3 wrong, 1 not judged |
| Corrections of a named timer and the like (20) | 8 right, 5 model, 7 wrong | the same: that belongs to "thread" |
| Plain sentences changed by mistake (880) | 4 | 0 |
| The daily bench (76) | 20 | 33 |
| of these: notes, lists, meeting | 0 of 4, 1 of 6, 1 of 3 | 4 of 4, 6 of 6, 3 of 3 |
| `test/meaning-bench.js`, known (360) and unseen (200) | 98.3 % and 97.0 % wholly right | 98.1 % and 97.5 % wholly right (no real difference) |
| Time to understand a sentence, middle / slowest tenth | 42 / 142 ms | 42 / 143 ms |

The one of the 26 counted as wrong is music with the volume: the pretend music never reports that it has begun, so the volume comes late there.

### Sentences that were not thought of while building
Said once, counted at the first try, and mended only afterwards:

| | right | model or chat without need | wrong | not judged | 9.2, right |
|---|---|---|---|---|---|
| Set 1 (12) | 4 | 7 | 1 | | about 3 |
| Set 2 (12) | 9 | 3 | 0 | | 8 |
| Set 3 (12) | 8 | 3 | 0 | 1 | about 5 |
| Set 4 (10) | 8 | 1 | 0 | 1 | 4 |
| Set 5 (10), at the very end | 8 | 0 | 2 | | 4 |

Set 5 found two real faults, one of them new in this branch: "not tonight, tomorrow" gave the reminder another name instead of another day, and a named timer swallowed a question. Both are mended and have tests. That a last look still found a fault says that there are more of them.

## Tokens
No new line for the model, so no request got longer. Needless trips to it: pairs 48 → 1, everyday sentences 28 → 19, the second set 35 → 28, sentences that hang on the one before 37 → 35. How many that is on an ordinary day was not measured; it is some requests less and none more.

## Not reached
- Corrections of a named timer ("make the rice 12 minutes") are with "thread", and "how long is left on the rice" goes to the quick model ("helpful").
- "Search for X" without a word on where goes to the model, and so does "take a screenshot, oh and what time is it in Paris".
- Two corrections in a row in sums ("what's 15 percent of 80", "and 20 percent") go to the model.
- A reminder with a second wish that can be meant either way, beside a running job: he still asks what the sentence is for.
- Things that only read are done one after the other, not side by side.
- A timer "called read and write" loses its name, as in 9.2.
- "Go to the mail tab, no the calendar" and "put it all in my calendar once I've said it's okay" go to the model on purpose.
- Real Windows, a real microphone and a real model were not tried.

## For whoever joins the branches
- **`src/main/session.js`** (with "pace"): `readAs` asks `talk/wishes.js` before its own cuts; `inBrief`, `amid`, `sideBySide`, `offerNext`, `tellAll` are new; `skillsFor` lets `briefly` skills stand beside others and passes on `sees`; `together` and `answers.several` carry `direct` only for the user's very words (`theirWords`). The rest are lines in place.
- **`sense/kind.js`** and **`talk/wrong.js`** (with "thread"): several timers in one sentence, `ANOTHER_TIME`, `renamed`, `slips`.
- **`calendar/voice.js`, `parts/calendar.js`, `parts/dinner.js`, `parts/quick.js`, `parts/widgets.js`, `widgets/*`** (with "daily"): `widgets/shopping.js` decides which list is the shopping list. "Block an hour ..." becomes an entry only when no calendar is connected.
- Lines in `heard.js`, `plainer.js`, `connect/skill.js`, `handy/phrases.js`, `parts/handy.js`, `parts/dictation.js`, `parts/visual.js`, `talk/answers.js`, `talk/halves.js`.
- **A new skill that is over at once** should say so: `brief: true`, or `briefly: true` with `brief` on what `match` returns. Otherwise its sentence cannot stand beside another wish. A skill that takes several things at once says `heeds: 'all'`, and is not cut.
- `test/a-turn.js` says sentences to the whole Bob and tells what came of each.
- Nothing new is kept but a mark on a shopping list that he has asked about joining (`data.apart`); it goes with the list, so there is no new line in `KEPT`.
- No code that only runs on Windows was added. Typing "and press Enter" after a dictated line and "is Spotify open" read the real window list and deserve one look there.

## Tests whose expectation changed, and why
- `test/dinner-routing.test.js`: "Show my grocery list" with a shopping list there shows that one and not the dinner planner, since there is one list whatever it is called.
- `test/corpus/natural.json`: "close chrome and open spotify and play something calm" is now done on this PC, no longer by the model.
- `test/dialect.test.js`: "write down she'll be right" is a note, with or without the dialect; it is named beside the one exception that was there.
- `test/understood.test.js`: one case added.

## Tests run
In groups on copies of this folder, two processes at a time, on a machine that was very busy with other work (load 15 to 50). Not the whole suite.

- The files of this branch and their neighbours (understood, plainer, mended, meaning, widgets, sense, calendar, session, tasks, dinner, queue, together, dialect, answers, crew, jobs, connect, visual, handy, dictation, everyday, saved, review and the new ones): 1719 tests, 1716 passed. Two of the three failures were real and are mended.
- After the last change, those that it could touch: 1073 tests, 1072 passed.
- The one that stayed is `connect-oauth.test.js`, "background checks stay quiet ...". It is not from this branch: next to other tests on a loaded machine it failed 5 times of 6 on 9.2 and 2 of 6 here, and alone it passed 3 of 3 on both.
- An earlier, larger run found what the splitter had taken from others: "next track and then turn the volume up" was no longer stopped as one thing, and "add a hat to the fox and make the beat slower" was cut before the coordinator heard it. Both are mended.
- `review-time.test.js` measures seconds. It failed once under load and passed in the later runs.
