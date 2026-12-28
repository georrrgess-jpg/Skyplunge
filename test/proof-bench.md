# The quiet proofreader, measured

`node test/proof-bench.js` on 500 English texts, 28 December 2026. Only the first level is measured, the one on the PC. The second level asks the model, and no key was at hand: what it finds is **not** measured.

The texts are paragraphs of the English Web Treebank (mails, forums, reviews and blogs of real people; CC BY-SA 4.0, `UD_English-EWT`, parts "dev" and "test"). Linguists have marked the mistakes in them. 250 stand as they were written, 250 without a mistake got one put in by a program. A wrong mark counts double.

| | Mistakes | Found | Missed | Right word offered | Real, but not in the linguists' list | Wrongly marked |
| --- | --- | --- | --- | --- | --- | --- |
| As they were written | 87 | 39 | 48 | 37 | 8 | 4 |
| Misspelled word put in | 66 | 60 | 6 | 60 | 0 | 2 |
| Doubled word put in | 40 | 40 | 0 | 40 | 2 | 0 |
| "their" for "there" and other pairs put in | 58 | 32 | 26 | 32 | 0 | 1 |
| Wrong weekday put in | 41 | 41 | 0 | 41 | 1 | 0 |
| Wrong name in the greeting put in | 41 | 41 | 0 | 41 | 0 | 2 |
| Bracket taken out | 4 | 4 | 0 | 4 | 0 | 0 |
| **All 500** | **337** | **257** | **80** | **255** | **11** | **9** |

268 found less twice 9 wrong makes 250 points. A text takes about 4 ms, the slowest took about 100 ms, in a thread of its own.

What it misses are mostly things that need the sense of the sentence ("the power bottom is switched on"), letters left out on purpose ("u", "soooo"), and pairs where both words could stand. The nine wrong marks are rare words and names in small letters ("loach", "efax", "bagh").

How it was made: the rules were written with the part "train" of the same treebank and tuned once more on 500 other paragraphs (`--first`: 273 of 350 found, 5 wrongly marked). The dates, greetings and most brackets are invented, so their numbers say that the check works, not how often people make such a mistake. Which marks are "real, but not in the list" was judged by reading them, one by one (`proof-bench-judged.json`).
