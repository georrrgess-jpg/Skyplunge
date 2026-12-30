# Bob 9.0, stream `meaning`: he does what was meant, and all of it

**In short:** a skill that reads only half of a wish no longer gets it, as far as that can be told from its words; a wish with several parts now goes to the model with a list of its parts, and before "done" that list is held against what he did. **How often a sentence goes the right way was already about 97 % in this measurement and has hardly changed.** What the model makes of the list could not be tested: no key, no real model.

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

## Numbers (`node test/meaning-bench.js known|later|held`)
559 requests were written first, 200 of them kept unseen; 180 more (`later`) were written near the end by helpers who had not seen the others. For the unseen ones only totals were read, but several times while work went on.

| | known (360) 8.3 → now | later (180) 8.3 → first look → now | **unseen (200) 8.3 → now** |
|---|---|---|---|
| wholly right | 347 → 354 | 174 → 177 → 177 | **194 → 193** |
| partly right / wrong | 3 / 10 → 3 / 3 | 1 / 5 → 2 / 1 → 1 / 2 | **2 / 4 → 3 / 4** |
| list of parts wholly right, wishes with several parts | 6 % → 58 % | 1 % → 41 % → 51 % | **5 % → 41 %** |
| a part left out is noticed before "done" | 5 % → 53 % | 2 % → 38 % → 41 % | **4 % → 49 %** |
| false alarm at "done" | 1.9 % → 2.8 % | 1.1 % → 3.9 % → 1.1 % | **0.5 % → 2.5 %** |
| needless questions | 0 → 0 | 0 → 0 | **0 → 0** |
| tokens on top, several parts / one | 10 / 0 → 76 / 0 | 1 / 0 → 64 / 5 | **7 / 0 → 67 / 2** (most 112) |

- "Wholly right" for a wish that goes to the model means only that the whole wish got there. 172 of the 200 unseen ones go there. Of the 18 that Bob does by himself 5 are not wholly right, as many as in 8.3; which ones I did not look at.
- The one fewer on the unseen part is a wish that goes to the model. In the later set the same kind of miss is the judge not knowing "808" for "eight oh eights"; that it is so here as well is a guess.
- Wishes that go to the model: 172 of 200 before and after on the unseen part, 307 → 313 of 360 on the known one (what was half understood now goes there). A false alarm costs one more call.
- The known part flatters: rules were made with it. **41 % on the unseen part is the figure to go by.** The line says "where this differs from their words, those count", and "taken back" is only written where nothing of it still stands.
- Time: no more than before: per request 97 → 92 ms in the middle and 405 → 400 ms for the slowest twentieth on the unseen part, 94 → 105 and 390 → 411 on the known one, measured one after the other on an otherwise idle machine.
- Other benches, 8.3 → now: heard 177 of 201 (6 of 2,926 right sentences changed); dialect 262/276, 209/234, 34/42; ways, crew-routing and menial (3 of 4 quarters of the held list) as before; steady and large: same steps and results, about 1 % more tokens.

## How it works
`sense/wish.js` takes a sentence apart (parts, limits, conditions, order, taken back), `sense/covers.js` puts nonsense in the place of each part and sees whether the skill still wants the sentence: then it never read that part. `sense/outline.js` writes the line for the model, `sense/ticked.js` compares at the end, `sense/refs.js` finds "the other one", `hearing-terms.js` has the words of the programs. An unknown verb is recognised by its place ("frost it").

## Tested and not tested
- The whole test suite is running; its result follows here.
- New: `test/meaning.test.js`, `test/hearing-terms.test.js` (over 9,000 other sentences must stay as they are).
- **Not tested: any real model, any real Windows program, any microphone.** Everything ran on the pretend PC on Linux; no Windows run was started.

## Open
- "It", "that one from before" are still left to the model, with the screen and the last jobs as in 8.3; only "the other one" is worked out here.
- "Open the Visual Code Studio and put it on the left half, and the browser on the right": on the pretend PC no window opens, so the placing could not be seen. Please try it.
- Changes of mind inside a letter or a reminder's words ("or no, he's in class till five") are left to the model.

## Changes outside my own files
- `session.js`: the gate in `skillsFor`, parts done one by one in `readAs`, program words in `hearAs`. `agent.js`: `outlineFor`, a pushback at "done" for a broken limit. `asked.js`: exports `SIGNS`.
- One word, `heeds`, on skills that hand a wish on: art/studio, tasks, rules, memory, toolkit, parts crew, dictation, features, learned, live-typing, long, names, terms, text, visual. **A new skill needs it only if it passes the sentence on unread:** `'all'`, `'limits'` or `'words'`, see `covers.js`.
- `test/text-bench.js`: the same word on its own copies of the skills.
- **For `listening`:** `hearing-terms.js` exports `expects(title)` and `mendTerms(text, { front, known })`. `parts/terms.js` already puts its words before those of `dialect/trades.js`; `hearing.js` takes only 8 of them, 12 would be better.
