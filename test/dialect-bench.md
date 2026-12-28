# Everyday English of many places: the numbers

`node test/dialect-bench.js [tuned] [held] [fresh] [wrong]`. A sentence counts as right when it goes to the same place, to the same end, as the plain English beside it. What has to stay as it is counts as wrongly caught when a single word of it changes or something on the PC takes it for a command.

| Corpus | Sentences (of these to be left alone) | Before | First time measured | Now | Wrongly caught before / now |
|---|---|---|---|---|---|
| tuned: the rules were made with it | 337 (61) | 22.5% | 84.8% | 95.7% | 0 / 0 |
| held: 22 invented people, written before any rule | 295 (61) | 16.7% | 78.6%, and 82.5% before its misses were looked at | 88.9% | 0 / 0 |
| fresh: written after the rules | 57 (15) | not measured | 61.9% | 85.7% | 1 / 1 |

- The honest number for words he has never met is the 62% of `fresh`; after that its misses were used too.
- All three were written by the same hand. Nobody's recorded speech is in them, so what a real accent does to the transcriber is only represented by typical slips.
- What is not understood on the PC goes to the model exactly as it was said; it is not counted as right here.
- The one wrongly caught ("rephrase bung it on the list politely") goes to the lists without these rules as well.
- `node test/dialect-harm.js`: of 4060 plain sentences of the other corpora 10 are read another way than before, each of them looked at.
- Time: 5.3 ms a sentence instead of 4.2 ms (95% within 15 ms) on the test machine.
