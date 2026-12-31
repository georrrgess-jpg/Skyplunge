# Bob 10, stream "thread": what is on hand, a choice, one order of undo

Branch `b100/thread`. Measured against 9.2 (`0a269be1`) with the scripts of the audit, on Linux with the pretended desktop. No real key and no real Windows were used, so nothing here says what the model answers, or how a real program behaves.

## What is different for the user

- **He goes on about what is there.** "Give the pasta five more minutes", "push that to half past", "we already have rice", "it's 4417 actually", "and on Monday too", "how long is that" (an event), "is anything attached" (a mail). It is done on the PC, and no second timer, reminder or list is made by it.
- **Half a sentence is filled in from the one before.** "And hotels there", "the same for Madrid", "now for rye bread", "a bit more", "and Word next to it", "back to where I was".
- **His questions take an everyday answer.** The name, a part of it, "the second", "both", "all but the last", "the newest". "Only the pictures" and "what would go where" work at the question before tidying a folder. An unclear answer to a risky question is never a yes, and is asked again or left.
- **Undo has one order.** "Undo that" takes back the last thing he did, whichever part of him did it, and says what it was. "And the one before", "undo both", "the last three things" and "put it back" work. If they have been writing since, he asks which of the two is meant. Ctrl+Z is pressed only for what was typed or done in the program in front.
- **Wrong deeds that are gone:**
  - Pills "at 8 in the morning and 8 at night" were set to 9 PM. They are one reminder at both times now. A reminder with a time that he did not understand is not set at all.
  - "Add orange juice to my shopping list" made an orange list with "juice" on it.
  - An alarm at 5 AM moved to "5:30" went to the evening.
  - "Delete it", straight after "add eggs", deleted the whole list.
  - "Put it all back", while files were still being moved, brought only some of them back.

## Numbers

| What | 9.2 | now |
|---|---|---|
| Follow-ups of the audit (`thread.js`, 69) | 25 right, 4 wrong, 37 needlessly to the model | 64 right, 2 wrong, 2 to the model |
| Changes by name (`edits.js`, 20) | 8 right, 7 wrong | 20 right, 0 wrong |
| Second list of the audit (`more.js`, 109) | 66 right, 1 wrong, 35 to the model | 78 right, 1 wrong, 23 to the model |
| Daily bench, all of it (76) | 20 | 40 |
| Of these: reminders, timers, lists, counts, undo, pc | 6 of 27 | 24 of 27 |
| Fresh follow-ups, seven lists, 106, **as first tried** | 21 right, 9 wrong | 60 right, 7 wrong |

The two of `thread.js` that are still wrong: "where's my car" (memory, stream helpful) and "no, Milan" after a search (stream words).

**The aim of three quarters of fresh follow-ups was not reached.** Of sentences that nobody had thought of before, between 4 and 10 of 14 were understood at the first try, the 4 on a list that was meant to be odd. The causes were mended after each list, not only the sentences, and the next list still found others. "None wrong" was not reached either: of the seven wrong ones four were wrong in 9.2 as well, and three were new (a search for two cities at once, and twice a word too many on the shopping list). Six are mended; "add it to tomorrow's list instead" still goes to the calendar, which saves nothing and says so.

Each sentence that is still sent on costs what it did before. When it has "it", "that" or "the second one" in it, one line about the newest two things goes along, at most about 80 tokens, marked as content that others may have written. A follow-up that is understood here saves a whole trip (about 13,000 characters of instructions and often a picture). The match of the new skill takes about half a millisecond for each piece of a sentence that is heard.

## Not reached

- "Turn off the wifi", and then "on again": the pretended PC asks and never switches, so it could not be judged.
- "Keep a tally of coffees", "put it on my office list", notes in a meeting, one list for "grocery" and "shopping".
- "What about camping" after a search, and other single words that could be anything.

## Changed tests

- `day-as-before.test.js`, `phrases.test.js` and `corpus/parts.js` (which `routes*.test.js` read): "undo that" and "put it back" straight after a deed of his now belong to the one order of undo. Four sentences about a thing that is there ("move the alarm to 8", "how long have I got left", "turn off the timer", "I bought the milk") may be taken by the new skill as well as by the parts that had them. What is done is the same.
- New: `hand`, `last`, `one-of-several`, `tidy-part`.

## For whoever joins

- New: `src/main/hand/`, `src/main/parts/hand.js`, `src/main/parts/last.js`, `src/main/undo/last.js`, `src/main/undo/deeds.js`. Orders of the skills: open question .5, undo 4.42 and 15.025, on hand 8.41. No two skills may share a number (`routes.test.js` looks).
- Lines in files of others: `session.js` (`readAs` asks `onHand`), `agent.js` (`askApproval` keeps `each` without `items`), `connect/skill.js` (`toldOf`), `library/ask.js` and `parts/library.js` (`noted`), `parts/quick.js` (the shopping list is read out), `parts/self.js` (names the choices), `parts/pc.js` and `pc/skill.js` (which USB drive), `parts/dictation.js` and `parts/handy.js` (`typed()`), `widgets/skill.js` (`weak`), `widgets/phrases.js` (colours of things on a list), `tasks/when.js` (early hours).
- Others can offer a thing with `ctx.parts.hand?.note({ kind, name, items, id, can })` and ask with `ctx.parts.hand.ask({ question, options, many, then })`. Notes stay in memory for ten minutes and are never saved.
- **To be tried on real Windows**: "put Word on the left, undo that" (the places of the windows are read before and 450 ms after the keys); "set the volume to 60, back to what it was"; "eject the drive" with two drives; "undo that" while typing in Word, after he has done something else.

## What was tested

- Every test file that could meet these changes, one at a time: tasks, cards, undo, routes, sessions, memory, jobs and about 170 more. The whole suite in one go is for after joining.
- Late runs of `routes`, `understood` and `saved` found what had been broken on the way, and it is mended: "undo that" after a drawing, "remind me about this tomorrow", "rename this column to Price", "delete that" two sentences later (it forgot a fact), "and the other thing, bread".
- Three files failed once with eight streams on the computer and passed alone: `connect-oauth` (test 16), `addressed` (17), `altogether` (1).
- `proof-live` and `access` do not finish on this computer, in 9.2 neither.
- `test/choice.test.js` was overwritten by mistake in the first commit and is back as it was; the new test of that name is `one-of-several`.
