# Critic mode (stream `critic`, branch `claude/bob90-critic`)

**What a user notices**
- Bob looks at what he makes (model, slides, mix, poster, photo, film, program …) as a strict expert, gives four to six points a number, mends the worst first and hands over the best version. A change that made it worse is taken back.
- A card shows the number, a bar for each point, the first and the final picture, “Better it once more” and “Good as it is”. It says “My opinion”.
- Essays, letters and reports of 250 to 6,000 words that Bob writes beside are read once more before he hands them over. New figures, links, quotations and sources are not let in. Shorter things are left alone.
- On request he judges what the user made: the file named, the words selected, what Bob made last, what was dropped, or the window in front. He gives a number for each point, the three things to better first with place and fix, and offers to do the first two.
- He notes “too dark” or “less text” and applies it the next time. Everything he notes can be told and deleted.

**Sentences to try**: “Be a strict critic of this essay” · “What would you improve about these slides?” · “Rate my beat” · “Tear it apart, be honest” · “Is this good enough for a client?” · “Grade essay.docx” · then “Fix the first two”, “Why only a 5 for structure?”, “Better it once more”, “Good as it is” · “Make a poster, just quick, no polishing” · “Be stricter with your work” · “Turn off critic mode” · “What do you know about my taste?”, “Forget the first one”, “Forget my taste”, “Delete all your verdicts”

**How it goes** (setting `critic`: auto, strict, off)

| Level | Judge | Good enough | Limits |
|---|---|---|---|
| Cheapest or off, “no polishing” | none, only what the PC measures | – | – |
| Balanced | the maker in the same request, then a small outside look at the last change | 8 | 1 round, $0.03, 4 min |
| Best, “make it perfect” | one of his own, sees only wish, picture and figures | 8.5 | 3 rounds, $0.10, 10 min |
| Strict | the same | 9 | 4 rounds, $0.16, 15 min |

He also stops after two rounds without gain. The total is worked out on the PC: a point that fails holds it down, and nobody gets past 7 with a fault that was measured. A measured fault may cost one round more than the plan.

**Numbers** (`node test/critic-bench.js`: requests counted, replies written by hand)

| One poster | Before | Now |
|---|---:|---:|
| Cheapest | $0.0144 | $0.0144 |
| Balanced, 2 versions | $0.0202 | $0.0232 |
| Best, 4 versions | $0.0326 | $0.0424 |
| Strict, 5 versions | – | $0.0512 |

A round costs about $0.009 at Balanced and $0.008 to $0.009 at Best. An essay of 300 words costs $0.004 more at Balanced and $0.012 at Best, a verdict on request $0.002. In the six Balanced cases that also run on the old core, it handed over the worse version twice (a measured fault called done, a change that spoiled it); now never.

**Tested**: 24 made-up cases (8 kinds; a flatterer, one never satisfied, one that makes no sense, one that does not answer, changes that make it worse) all end with the best version and within their limits. 61 tests in `critic*.test.js`, 10 in `critic-ui.js` (the card in the real bar page in Chrome: dark, light, narrow, 200%). Also green: craft, self, saved, routes 1 to 4, crew and jobs, and a choice of the other tests that load all parts. A trial join with `together` passed critic, craft, self, saved and together-90, and all measures of the other streams load and run.

**Not tested**: no real model has judged anything, so how strict and how right it is remains open, as does the quality gained. Nothing ran on Windows or with a real program: reading the selection and the window in front, and fixing things in the user's document. The whole `npm test` was not run.

**Open points**
- He cannot hear. For a beat in a window he judges what can be seen and says so.
- What the main Bob types into a document is only measured (from 250 words), not scored; what a background hand types is neither.
- At Balanced the last change to a text is not judged again: `of(id).before` is then true and the number belongs to the version before.
- “Fix the first two” in a user's document is an ordinary job with the usual questions; the result is not scored again.
- No pack for the model: the voice skill covers the wishes.

**Changes outside my files**: `parts/craft.js` (guide, keep, course, drop), `jobs.js` (one line, `polish`), `parts/saved.js` and `saved.js` (`critic`, `taste`), `self/words.js`, `settings.html`, `settings.js`, `settings-parts.js`, `live-cards.js`/`.css`, `bar.js`, `island.html` (pictures as `data:` allowed), `test/all-parts.js`, `test/corpus/parts.js`, `test/self.test.js`, `test/saved.test.js`.

**For the join**
- `craft/maker.js`: take mine whole; it passes `ready` and `given` on. `blender`, `picture`, `study`, `engineer`, `film` and `music` conflict there, `together` does not.
- `parts/craft.js`: keep the version of `together`, it already has `guide`, `keep` and `drop`. The judge has to go through `ask`, not through what leaves out pictures seen before.
- `window` has a row and words for `critic` too: keep one of each. Its texts say “once or twice” for auto; it is none, one or three by level.
- Add `test/critic-ui.js` to `test:home` in `package.json`.
- For `window`: `ctx.parts.critic.of(id)` gives `score`, `points: [{ name, key, score, why }]`, `findings`, `rounds: [{ n, score, picture, url }]`, `pick`, `before`, `good`. `measures/*.js` may also export `points`; the contract is unchanged.
