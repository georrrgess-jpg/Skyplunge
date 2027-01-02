# Bob 10 measured again with the scripts of the first audit

**Measured: commit `06a25def`** (`b100/ten`, 2 January 2027), beside 9.2.0. While this ran, others brought in work up to `740787ff`; points 1 to 8 under "What got worse" were tried again there and are still there. The model was always a pretend one, the desktop a pretend one, no key, no Windows. 9.2 was run again for everything marked * and gave the audit's numbers (one differs by a hundredth), so the two columns can be compared.

Fifteen lists with a right and a wrong, 1,054 cases in all: **9.2 had 599 right, 10 has 949.** That counts as the scripts count; where a script judges by old words or an old file, the count by hand stands beside it.

| What | 9.2 | 10 |
|---|---|---|
| **Understanding** | | |
| Everyday sentences (150) * | 108 right, 28 needlessly to the large model, 5 chat, 4 wrong, 5 not judged | 123 right, 18, 3, 1, 5 |
| Second list (109) * | 66 right, 35, 2, 1 wrong, 5 not judged | 81 right, 18, 3, **2 wrong**, 5 |
| What hangs on the sentence before (69) * | 25 right, 37 to the model, 2 chat, 4 wrong | 66 right, 2, 0, 0 wrong |
| Two wishes in one (220) | 161 both, 48 to the model, 11 lost one | 220 both |
| Two wishes, the first takes words along (26) | 13 right, 3 to the model, 10 wrong | 25 right, 1 "wrong" |
| Changes to a named thing (20) | 8 right, 5 to the model, 7 wrong | 20 right |
| Plain sentences changed by the mishearing step (880) | 4 | 0 |
| `test/meaning-bench.js`, known wishes (360), wholly right * | 98.3 % | **96.1 %** |
| the same, unseen wishes (200), wholly right | 97.0 % (from `100-words.md`) | 96.5 % |
| **The small things of a day** (76) * | 20 | 70 (71 by hand: one looks at the folder before the files have moved) |
| **At the screen** | | |
| Awkward presses (69) * | 24 right, 12 wrong, 22 told, 11 missed | 68 right, 0 wrong, 1 missed |
| Orders written in another way (16) | 3 | 16 |
| `test/precise-bench.js` (215) | 215 | 215 |
| Jobs to the end (100) * | 72 right, 22 wrong, 4 owned up, 2 right but unsure | 92 right, 2 wrong, 6 owned up |
| Jobs to the end, other days (75) | 53 right, 16 wrong, 6 owned up | 66 right, 1 wrong, 8 owned up |
| Replies, seconds, cents a job (the 100) * | 5.86, 22.2, 1.24 | 5.35, **23.2**, 1.16 |
| Questions in the 100 jobs * | 76 | **85** |
| Sent back although it was done * | 24 of 45 | 7 of 36 |
| **Several things at once** | | |
| 25 timed wishes, right in split and order * | 12 | 19 (21 by hand) |
| the same: at once on average, requests, of them at the screen, cost * | 1.24, 338, 201, $1.28 | 1.39, 250, 37, $0.77 |
| the same, all 25 one after another * | 711 s | **751 s** |
| 40 wishes to split | 15 | 31 (36 by hand) |
| Sentences while he works (30) | 15 | 29 |
| "Wait, no, not that" (16) | 1 | 14 |
| Parts lost through a slip in the plan (9) | 5 | 0 |
| **Being of help** | | |
| Advice that goes to the hands at the screen (30) | 24 | 0 |
| He notices a clash or something due (9) * | 0 | 5 (6 by hand) |
| He mentions what is due (4) * | 0 | 4 |
| Opening hours (16) | 6 | 16 |
| Everyday questions that reach a model with nothing of the day (22) * | 14 | 4 |
| A next step after something made (8) | 5 | 8 |
| "What did you do, and why", asked of a model that does not see it (18) | 6 | 0 |
| The thin result is noticed before "done" (6) | 0 | 5 (not the budget table) |
| The right remembered fact (32), a line on the useful extra (14) | 9, 1 | 13, 1: both scripts ask functions that now do something else. `100-helpful.md` counted 32 and 14 in its own way; not repeated here |
| **Made things** | | |
| Wishes that reach the right maker (40) | 13 | 32 by hand (script 31, it still wants LaTeX for a CV) |
| Wishes for motion (8), for papers (12) | 0, 0 | 8, 12 |
| Slides filled in height, middle; under half | 63 %; 3 of 15 | 84 %; 0 of 15 |
| Hand-written sources, score of his own check (15) | | 10 the same, 5 lower: two by new findings that are right, two by stricter measures, one by a false alarm |
| **Pace**, both on the same busy computer | | |
| `test/pace-bench.js`: a question, work, work for who often stops | 633, 797, 772 ms | 416, 658, 753 ms |
| the same: first sentence 2.5 s after the start | 2285 ms | 1667 ms |
| The audit's own script, two rounds: a question | 560, 554 ms | 431, 416 ms |
| the same: **work** | 764, 813 ms | **891, 832 ms** |
| Wishes that lead elsewhere and take a picture along | 17 of 17 | 2 of 18 |
| Nothing selected, a program he does not know yet | 629 to 658 ms | 654 to 680 ms |
| Time to understand a sentence, middle and slowest tenth, two rounds | 28, 28 and 92, 91 ms | **32, 40 and 108, 120 ms** |
| Ready to work, processor time; memory | 3.3 s; 154 MB | **4.3 s; 174 MB** |
| **How it moves** (pictures counted by the audit's rig) | | |
| Bar *: pops up, vanishes, jumps, cuts, stands outside the glass | 21, 69, 65, 13, 42 | 5, 26, 2, 12, 9 |
| Window: the same, with two ways of stopping the clock | 73 to 176, 259, 163 to 189, 24, 0 | 19, 249, 2 to 7, 12, 0 |
| Cards and the rest *: the same | 8, 30, 40, 32, 0 | 2, 23, 1, 11, 0 |

By hand also: "front.js" ends with a fault in 10, because it waits for things sent to the hand in front that are not sent any more. That is the improvement it was written for. "Vanishes" in the window is the rig's: it follows the element, and a fading copy stands in its place.

## What got worse, and why

1. **The beginning of a wish is lost.** "There is a contract in my downloads, read it, and write me a summary": the job that is sent says "Write me a summary" and no word of a contract. Seven of ten fresh wishes of this kind had a part that knew nothing of the subject (eight at `740787ff`), one of ten in 9.2. `crew/opening.js` takes the opening off and says that each job is told the whole wish; `parts/crew.js:350` gives it only to some. Came with `fc22c7b2`.
2. **Sentences with a day and an hour become appointments.** "Tell Sam I can come on Saturday at seven" is put into the calendar and nobody is told; the same for booking a table, ordering a taxi, paying the rent. `calendar/voice.js:202`. Six of ten fresh sentences, none in 9.2.
3. **What is to be printed or sent does not wait until it is made.** "Make a birthday card for Leo and print it" opens the print window at once, for whatever is in front. `crew/wishes.js`, about line 350.
4. **"Cancel the timer, the pasta one, not the glue"** gives the glue timer that sentence as its name. `hand/follow.js:291`.
5. **Words of a correction land on the list**: "add eggs, no forget the eggs, add butter" puts down "no forget the eggs", and the butter is lost.
6. **No word of a clash** when he puts the appointment down himself. Two of the three that are missed come from 2.
7. **Lost in the joining:** two of the sixteen "wait, no" (`100-together.md` says 16), and the clashes (`100-helpful.md` says 9 of 9). Their own branches still do it.
8. **A false alarm of the new spelling check**: a wish that begins with "Slides" and a text with "slices" counts as a name spelt wrongly, and grave. `critic/facts.js:124`.
9. **More thinking on the PC per sentence**, and more to load: see the table. The gain in pace for work comes only from asking while he still waits.
10. More questions and a second more per job at the screen; the 25 wishes take longer in all, as `100-together.md` says itself.

## What the numbers do not say

They do not say how well a real model answers, since every answer was written beforehand by those who wrote the cases. They do not say how it goes on Windows, with real programs, a real microphone and a PC that is not shared by eight. Most of these lists were known to those who built 10, so they show that the faults that were found are mended, while the fresh sentences in points 1 and 2 show that wishes nobody has listed still go wrong more often than the table suggests.
