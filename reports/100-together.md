# Bob 10: several things at once

Branch `b100/together`, begun at 0a269be1. All numbers come from pretend programs and a scripted model in made-up time. No real key and no real Windows was used.

## What is different
- **Each part of a wish for itself.** One unclear part, or one step at the screen, no longer sends everything to the one hand with the mouse. What is plain begins at once; the model is asked only about the rest. New: `crew/deal.js`.
- **Lists the way people say them.** "Two posters: one for the sale and one for the car wash", "a poem about my cat, a short bio of me", "I need a packing list, the weather there and a message to Tom". New: `crew/unfold.js`.
- **The right order.** "The French version" waits for the translation, "tell me the total" for all that was looked up, "make a list of them" for the cafes and not for the letter. A story about a model no longer waits for the model.
- **Nothing gets lost.** A line of the plan that cannot be read is mended, a part that the plan forgot is added.
- **"Actually", "wait", "no".** "No, skip the poem" stops the poem, also while another question of his is open. "Actually the helmet should be red" reaches that search. New: `crew/whose.js`. When the words fit several jobs, one small question to the model decides, and he asks the user when that does not know either.
- **A failure takes only what needs it.** The flyer is made without the logo, and says so. What goes out, costs or deletes never goes on with something missing.
- **More at once.** Six things may be made in tools side by side (three before). The programs themselves still take turns, two heavy ones at most.
- **How do things stand?** Asked in any words, he answers from the jobs. The one at the mouse can hand a change on, but only words that the user has said.
- **A part that says too little hears the whole wish**: "write a quiz with ten questions" knows what about.

## Numbers

| What | 9.2 | now | aim |
|---|---|---|---|
| 25 timed wishes, right in split and order | 12 | 22 | 22 |
| the same, at once on average | 1.24 | 1.38 | 2.2, **not reached** |
| the same, with two or more at once at some time | 13 | 19 | |
| the same, requests at the screen | 201 | 44 | half |
| the same, all requests | 338 | 261 | |
| the same, cost | $1.28 | $0.79 | |
| the same, all 25 one after another | 711 s | 787 s, **longer** | |
| parts without a job of their own | 24 | 1 (tidied on the PC at once) | 0 |
| said meanwhile, right | 8 of 12 | 12 of 12 | |
| 40 split wishes, right by their words | 15 | 33 | |
| corrections with "actually", "wait", "no" | 1 of 16 | 16 of 16 | 14 |
| sentences during work | 15 of 30 | 29 of 30 | 25 |
| questions about the jobs, answered without the model | 2 of 4 | 4 of 4 | |
| parts lost through a slip in the plan | 5 | 0 | 0 |
| ten jobs at once (probe, measured after the third commit) | 89.5 s | 65 s | |
| reading a wish of several things, first time, middle value | 39 to 69 ms | 0.6 to 0.9 ms | |
| the same, slowest | 79 to 110 ms | 69 to 101 ms, **hardly moved** | |

The last two were measured side by side with the PC very busy; the slowest one is the first of the day, before anything is warm.

**Why not 2.2 at once:** in most of these wishes one long job in Blender or for a film takes nearly all of the time, and the short ones beside it are soon over. More jobs do not change that. The 25 wishes also take longer in all, since parts that were left out before are now made.

### Wishes of my own
Written before the rules that they led to, and counted at the first try. The scripted model answers every question about the split with "I don't know", so what he would ask counts as wrong.

| Set | 9.2 | first try | after mending |
|---|---|---|---|
| 1, 20 wishes | 3 | 3 | 11 (13 by hand, see below) |
| 2, 20 wishes | 9 | 12 | 14 |
| 3, 20 wishes | 7 | 9 | 17 |
| 4, 20 wishes | 9 | 13 | 17 |
| 5, 10 wishes | 1 | 2 | 8 |
| 6, 20 wishes, after all of these | 9 | **14** | 17 |
| 7, 10 wishes, at the very end | 3 | **7** | not mended |

**The honest number for something new is 21 of 30 (70 %, sets 6 and 7), not the 80 % that were the aim.** In set 7 the three misses are strictness of the count (a search done by the thinking hand, a tool under its other name, a comparison answered at once); read by hand all ten are right, and 5 of the old Bob's. The column on the right is no proof: the rules were mended with those wishes in view. In set 1 two are marked wrong by a slip in my own list: the model of the tower does need its height, and the bass and the drums were mixed. Of the sentences during work that I wrote myself, 16 of 20 were right at first, 19 after mending.

## What still goes wrong
- "Write a script, then make the video from it": a film needs something to show, so it goes whole to the screen.
- "Build a quiz game, design an icon for it and write a store description" is still one job when the plan has no answer.
- "Find a recipe and put the ingredients into a spreadsheet" stays one job at the screen: right, but not beside the user.
- "Remind me at eight to water the plants, find out …": the reminder takes the whole sentence.
- "Make it for large riders", with two searches going, needs the small question.
- Not mine, for whoever has them: the calendar takes "book a table for two on Friday" and any sentence with "opening hours" and a day, before anybody else is asked (`parts/calendar.js`, the private lane in `session.js`). "Count the PDFs in my documents" starts a counter for the user to press.

## Cost
- Fewer: a plan question is about 550 tokens. In the 25 wishes there is 1 instead of 5. A step at the screen costs far more, and there are 157 fewer.
- More: the question which job is meant is about 200 tokens, only while jobs run and only when the words do not tell. 60 to 100 tokens on how the jobs stand, only for a question about them, or for a fresh or interrupted job at the screen. Up to 100 tokens for a part that does not say what it is about.
- An ordinary day without wishes of several things costs the same.

## For the join
- `src/main/session.js`: one line, where the answer to an offer is read. "No, skip the poem" is no answer to it.
- `test/study-who.test.js` belongs to the study tools: one line, see below.
- `crew/deal.js`, `crew/unfold.js` and `crew/whose.js` are new and load through `parts/crew.js`. No new part listens, so `test/all-parts.js` stays.
- The new skill sits at 4.97, before the corrections of `parts/speech.js` (5.02). Streams that touch how "no" and "actually" are read should run `test/together-100.test.js` afterwards.
- To try with a real key and on real Windows: six makers at once against the rate limits; Blender, music and slides side by side; whether the plan keeps the numbers of what is under way; the small question which job is meant; "no pictures on the slides" with slides of the user in front.

## Tests changed
- `together-parts`: a story or a slogan about a model no longer waits for it (two lines). The show notes after a recording and a cover wait for both, and are no longer asked about.
- `corpus/parts.js`: "look into electric cars and write me a report" is begun as two jobs by its words, the report after the reading; before, the model was asked.
- `study-who`: "a letter in LaTeX and one in Word" is now two letters, each with its own tool. Before, the LaTeX tool got the whole sentence.

## Tests run
- `together-*` 51 of 51, `crew*` 179 of 179, `routes`, `understood` and `review-routes` 38 of 38, all after the last change to the code.
- Before that, all 94 files that use the whole of Bob: four failed. Two were mine and are mended (a sentence that begins with "when I say done" was taken apart; the report above). Two only ran out of time on a PC with a load of 30 to 40 and passed alone: `addressed` (88 s of its 90; the old Bob took 53 s in the next run) and `altogether` (failed once in two runs with the old Bob as well).
- `crew-many`, "five wishes mixed", has a limit in milliseconds and failed twice under that load; side by side it is as fast as before (470 to 541 ms, before 546 to 580).
- Not run: the whole suite, and anything on Windows.
