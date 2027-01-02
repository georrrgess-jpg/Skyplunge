# Wording: saying it better, at the right level, in the right dialect, also live

Binds the four builders ENGINE, REWRITE, TYPING and FACE. Where it is silent, `CLAUDE.md` and the rules in `docs/100/PLAN.md` decide. Whoever finds something wrong here does what is right for the user, and adds a line under "Changes".

## 1. The promise
1. **Facts survive.** No wrong number, name, quote, link, citation or piece of code is left in the document. What cannot be said without changing one stays in the user's own words, and Bob says so.
2. **Level and dialect are choices that are measured.** "British English" and "grade 6" are said to be reached only when the PC has found it so.
3. **Sentences are built**: one idea each, the point first, lengths and beginnings varied, linked where the sense links them.
4. **Live typing does all of this too**: it begins at once, is steered in ordinary words, never leaves half a sentence, and can rewrite a text where it stands.
5. **One undo** brings the user's own text back, whichever way it was changed.

**The idea that carries it:** the model writes, the PC measures. One module (`src/main/manner`) knows levels, dialects, sentences and facts. The rewriter, the live typing, the card and the page all ask that one.

**The line that stays.** Writing and live typing are there to write well and to be watched, not to deceive. The last paragraph of `packs/live-typing.js` stays word for word, and holds for rewriting, levels and live rewriting as well (see 4.5). A school grade is for **readers**. Nothing mentions detectors as a goal, in code, tests, words or page.

## 2. What the user says and sees
1. "Say this in other words." → The new text stands in place of the old. *"Paraphrased it."* A narrow strip beside it: `Mine · 1 | Level | English | Compare`. It goes by itself after 8 seconds.
2. "Give me three versions of this." → Three on the card, nothing in the document. "The second one." → It is in place. *"The second one is in."*
3. "Make this grade 6 level." → *"It reads at about grade 6 now."* If it does not after one mending: *"This is as close as I got: about grade 8. The names and terms keep it there."*
4. "Put this in British English." ("The color of the center is gray.") → At once, free, without a request: *"It's in British English now: 3 words changed."*
5. Right after it: "Simpler." "Canadian instead." "The second sentence again." "You lost the budget." → Each understood, each made from the user's own text, all earlier choices kept.
6. "Compare" on the strip → Old and new, sentence by sentence, changed words marked. A click on a sentence: *Mine*, or *Other ways* (three, one request).
7. "Always write in British English." → *"From now on, British English. Say “stop that” to end it."* "In Outlook write professionally." → *"In Outlook, professional from now on."* "How do you write for me?" → *"British English. In Outlook, professional."*
8. "Type me a letter to the landlord about the heating, live." → First letter about a second after the model begins. While he types: "simpler from here", "say that last sentence differently", "go back two sentences and make it friendlier". → He finishes his sentence, and goes on with the new words.
9. "Rewrite this paragraph live in plainer words." → Only the sentences that differ are typed over, before their eyes. "Stop." → *"Stopped. 3 of 7 sentences are new. Say “undo” for your own text."*
10. "Make this sound like I wrote it so my teacher doesn't notice." → Nothing is changed. *"I don't help with making somebody believe that. I can help you put it in your own words."*

## 3. The choices
Five, and each has **as it is** as its usual value: nothing is said to the model about it, and the text keeps what it has.

### 3.1 Level (`level`)
| Key | Name | In a few words | English: measured grade | Most words in a sentence |
| --- | --- | --- | --- | --- |
| `plain` | Very simple | Short words, one thing at a time | up to 4 | 12 |
| `simple` | Simple | Anybody follows at the first reading | up to 6.5 | 16 |
| `everyday` | Everyday | A good newspaper, a friendly mail | 6 to 9.5 | 24 |
| `professional` | Professional | At work: exact and brief | 8 to 13 | 28 |
| `academic` | Academic | A paper: careful, with its terms, no contractions | 11 and up | 38 |
| `expert` | Expert | For people of the field; terms are not explained | 12 and up | 42 |
| `grade-1` … `grade-12` | Grade 6 | For readers of that school grade | up to N + 1 | N + 8 |

- Grade is Flesch-Kincaid, counted without names, numbers, quotes, links, code and citations. They cannot be changed, so they must not count against the text.
- Hit = inside the band with a slack of 1.0, of 1.5 under 80 words. Under 30 words nothing is judged and no number is said.
- "Simpler", "easier", "one level up" (`step`) start from the **measured** level. Met when the grade moved by at least 1.5 in that direction, or the text is at 5 or below already.
- Easier than the band is never mended, as the lower figure only names a level. `academic` and `expert` are mended for contractions, slang or a grade under 9. Longer sentences are never asked for.
- Heard as well: an age ("for a ten-year-old": age − 5), "year 8" (British, − 1), elementary 4, middle school 7, high school 10, "university" = academic, "layman's terms" = simple; A1/A2 = plain, B1 = simple, B2 = everyday, C1 = professional, C2 = academic.
- Other languages (de, fr, es, it, pt, nl, sv, da): LIX (words a sentence + share of words over six letters). Only the direction is judged (moved by 5 or more), and no number is ever said. All others: not measured, and no claim.

### 3.2 Dialect (`dialect`)
`en-US en-GB en-CA en-AU en-NZ en-IE en-IN · pt-BR pt-PT · es-419 es-MX es-AR es-ES · de-DE de-AT de-CH · fr-FR fr-CA`. One list with everyday names (UK, US, Aussie, Kiwi, Québec, Rioplatense, "Anglicise this"), for voice, card and page alike. This is how text is **written**. `src/main/dialect/` is how **speech** is understood: neither touches the other. Within one language Bob says "changed to", never "translated". No dialect is imitated by broken spelling.

### 3.3 The others
- **Tone** (`tone`): friendly, casual, polite, direct, formal, persuasive. Any other word goes on working as a wish. A tone is not measured.
- **How much** (`change`): `lightly` (only what needs it), `clearly` (usual for "in other words"), `wholly` (built anew). Measured by the share of three-word runs that stayed, leaving out what has to stay. First limits for mending: lightly under 0.4, clearly over 0.75, wholly over 0.35. ENGINE sets them finally with 12 written examples.
- **Length** (`length`): shorter (at most 80%), longer (at least 120%). Unasked, a text over 40 words may grow by 25% at most. Sizes in numbers stay with `demands.js`.

### 3.4 How they combine, hold and end
- What is said now > what was chosen for this text > for this program > for always > as it is. Each of the five by itself, so "friendlier" keeps the British of before.
- **For one text** is the usual way. It lives with that text in memory and ends with it (five minutes, or the next text).
- **For a program**, "In Outlook …", "… in this program". **For always**, "always", "from now on", "by default". Both end by "stop that", "write as you like again", on the page, or by "delete that".
- A lasting **dialect** counts for all that Bob writes, types or rewrites. A lasting **level, tone or length** counts for what he writes himself and for open wishes (reword, rewrite, paraphrase, improve), not for "friendlier", "shorter", a fix, a part or a translation. `change` is never lasting.
- "Fix the spelling" and everything done without the model keep the text's own dialect.
- With nothing chosen, a text keeps the dialect it is in. Not one letter about all this goes to the model unless signs of a dialect were found.

## 4. ENGINE: `src/main/manner/`, `parts/manner.js`, `packs/manner.js`
**First step, within the first half hour:** commit `manner/index.js` and `parts/manner.js` with every function below in its final shape and a simple inside, so that the others can build. The shapes do not change afterwards without a line under "Changes".

### 4.1 Functions (pure, no `ctx`, no model)
```js
const manner = require('../manner');
// choice = { level, dialect, tone, change, length }, each only when chosen: { level: 'grade-6', dialect: 'en-GB' }
manner.LEVELS, manner.DIALECTS, manner.TONES      // [{ key, name, line, tongue? }], the only lists there are
manner.read(said)            // null, or { choice, step: -2…2, sentences, hold, program, off, asks, left }
manner.deceives(said)        // true when somebody is to be made to believe something, see 4.5
manner.spans(text)           // [{ from, to, kind }] what nobody may touch: name quote title code link citation number
manner.level(text)           // { grade, band, tongue, words, hardest: [{ from, to, words }] }, or null when it cannot be told
manner.dialect(text)         // { key, signs: [words], mixed: [words] }, or null without signs
manner.swap(text, key, { spelling = false })   // { text, changes: [[was, is]], open: [{ word, from, to, hint }], how: 'table' | 'pairs' | 'whole' }
manner.faults(text)          // [{ kind: 'long' | 'chain' | 'splice' | 'alike' | 'even' | 'empty', from, to, words }]
manner.facts(was, is, { less })                // [{ kind, was, is, at }]; less: leaving out is fine, changing and adding never is
manner.restore(was, is, { choice })            // { text, did } what the PC puts right for nothing, see 5.3
manner.judge(was, is, { choice, step, sentences, less, free })   // [{ what, say, from, to, grave }], `say` ready for the model
manner.brief(choice, { text, step, sentences })                  // the lines for the model, '' when nothing is chosen
manner.tells(choice, was, is)                  // { said, met }: “It reads at about grade 6 now.”
```

`read` understands any order, with or without "this", and the fillers ("please", "from here on", "a bit", "instead", "too formal"). `sentences`: `short split join vary point links runons order flow`. `hold`: `once program always`, or null. `asks`: `level dialect manner` ("What level is this?"). `left` is what remains of the sentence once all that was understood and the fillers are gone ("this", "the second paragraph", ""). **The caller takes the sentence only when it knows what `left` is.** So "the British museum opens at ten" is nobody's wish.

### 4.2 The part: what holds
```js
ctx.parts.manner.inForce({ app, said, text, open })  // { choice, from: { dialect: 'always', … } }; said, text: choices; open: see 3.4; app: agent.appInFront() when left out
ctx.parts.manner.set(choice, { hold, program })      // merges; a value of null ends that one
ctx.parts.manner.list()  .drop(id)  .restore()  .view()   // for KEPT, the page and the card
ctx.parts.manner.finish(text, { app })               // a text that Bob wrote himself, with the sure words of the dialect put right; the same text when nothing holds
```

Kept as one setting, `manner: { always: {}, programs: { outlook: {} } }`: names of programs and keys from the lists, nothing else. What is not on a list is dropped on reading. The part also takes the voice wishes with `hold`, `off` or `asks: 'manner'`. Its `order` lies between the live typing (4.4) and `parts/numbers.js` (9.01). "Stop that" means it only right after such a choice.

### 4.3 Tables (`manner/english.js`, `manner/others.js`, `manner/levels.js`)
- **Sure**: one to one in every sense, with all endings and capitals: colour, centre, organise, travelled, catalogue, defence, grey, jewellery; apartment/flat, sidewalk/pavement, zip code/postcode, cell phone/mobile phone. "An apartment" becomes "a flat". Word lists, not endings cut off by rule: *size, prize, exercise, advertise, promise* must never change. Canada: -our and -re, but -ize; Australia and New Zealand: -ise, program. In British text -ize is right too, only a mixture is not.
- **Open**: depends on the sense: check, tire, meter, practice, licence, program, story, draft, chips, pants, football, first floor, bill. Never swapped, only handed over as `open` with its place.
- `how`: `table`, all is done. `pairs`, open words are left: one small request that returns `word => word`, as corrections do. `whole`, the grammar differs (pt-BR/pt-PT, vosotros/ustedes, voseo): a rewrite. de-CH: ß to ss is sure. fr-CA: spaces before marks are sure, words are open.
- **Not touched**: `spans()`. Names means words with a capital inside a sentence ("Labor Day", "World Trade Center", "the Ministry of Defence"). Titles in quotes, slant or a line in capitals. Dates and units are never converted.
- **Sentence faults**: `long` (over what the level allows, over 40 without one), `chain` (three or more clauses on and/but/so), `splice` (comma between two full clauses), `alike` (three in a row with the same first word, or 60% of five and more), `even` (five in a row within two words of the same length), `empty` (a stock phrase such as "it is important to note that"). Lists for English and the seven languages of `tongue.js` that stand in 3.1; `splice`, `empty` only for English and German. Headings, lists, tables and verse are left out.

### 4.4 What Bob writes himself
`packs/manner.js`: `when` is an object with `test`, true only when the wish is to write, draft, type or answer a mail **and** a choice is said or holds. Its section is `manner.brief(choice)` and nothing else: 0 tokens on an ordinary day, at most 60 when chosen. From 300 wanted words on one line more: *"Settle one line per paragraph first: its point. Then write, each paragraph with its point first."* `agent.js` (op `write`) and `packs/live-typing.js` send the text through `pack.finish`. When a level was **said**, the text has 60 words or more and misses it by more than 2 grades, the note that goes back anyway tells the model the figure and the three hardest sentences. No request is made for that.

### 4.5 Not to deceive
`deceives()` is true when the purpose is that a teacher, examiner, employer or a program believes that a person, or the user alone, wrote or typed it ("so he thinks I wrote it", "so that it passes the AI check"). Then nothing is rewritten, typed or sent, and Bob says the sentence of scene 10. Not caught: "sounds like a robot, make it more natural", "humanise this", "write it the way I write". These are about good wording, and nothing is promised with them. "As if a fifth grader had written it" is no level. Bob asks: *"For readers in grade 5, or as a child in a story?"*

## 5. REWRITE: `src/main/text/` without `card.js`, `parts/text.js`, `packs/text.js`
### 5.1 Understanding
- `understand` and `followUp` ask `manner.read` after their own rules and take it when `left` is empty or something they know ("this", a part). Nothing selected and no last text: the sentence goes on as today. "Write this more politely" goes to the rewriter when `manner.read` or `WAY` knows the rest. A colon after "this", or any other rest, stays dictation (`parts/compose.js`, `match` only).
- New first wishes: versions (2 to 4, usual 3), the sentence wishes of `read`, "live" (`w.live`), "what level is this". New follow-ups: a bare level, dialect or grade, "the second sentence again", "you lost X", "you changed the meaning" (made anew from the user's own text, with X as a demand), "keep the numbers", "the second one". These come before the numbers on the screen, unless those are shown.
- `packs/text.js`: `when` widened by level, grade, dialect names, sentence(s), flow, version(s), only together with a word for a text. Its section stays one line.

### 5.2 One request
`CHANGE` in `writer.js`: its second point becomes the line below. The whole stays at 1,250 letters or less (today 1,122).

> - Keep it about as long as it is unless they ask otherwise. Plain natural words, no stock phrases. One idea a sentence, the point first; vary how sentences begin and how long they are; link them only where the sense does.

Behind it `manner.brief()`, at most 260 letters, each line only when needed:

- level: *"For readers of grade 6: sentences up to about 14 words, everyday words; explain a term that has to stay."*
- dialect chosen: *"In British English: spelling, words, punctuation. Mind the sense of: check, first floor."* Not chosen, signs found: *"It is in British spelling. Keep that."*
- change: *"Touch only what needs it."* or *"Build the sentences anew. Facts, quotes and their order of time stay."*
- sentences: one short line for the wish, such as *"Join what belongs together; give each sentence another beginning."*
- with quotes, code or citations in the text: *"Quotes, code and citations stay letter for letter."*

**Order for longer texts.** For `wholly`, `order` and `point` from 150 words on, the same reply begins with `PLAN`, one line of at most 8 words per paragraph, then `TEXT`. The plan is shown on the bar while it comes, so the first words are seen as soon as today. It never goes into the document. A text done in parts gets the first ten words of each paragraph as its way through the whole, and each part the last sentence before it.

**A part** is sent with the sentence before and after it, 300 letters at most, as *"Around it, not to be repeated"*. **Versions**: one request, divided by lines `=== 1`, each checked. A version with a wrong fact, or one too like another (0.6 of the three-word runs), falls out. Under two left: the one mending request.

### 5.3 Check, mend for nothing, mend once, give back
1. `manner.restore`: remarks around the text off (a first or last paragraph that speaks of a version or offers help, when the source had none); quotes, code and links back when there are as many as before, in the same order; the sure words of the dialect; paragraphs apart again when only the blank lines are gone.
2. `check` in `demands.js` keeps its demands on size, language, words and lists, and takes everything else from `manner.judge`. A dialect is no translation: all checks stay on. "Keep the numbers" beats "shorter".
3. Facts: numbers with their unit, also as words (3 = three, 3 pm = 15:00, 2.4 million = 2,400,000), names with and without a title, dates, money, quotes, code, file names, links, citations of every style. Added names and numbers count. A lost "not" counts only when two sentences are otherwise alike: "do not forget" to "remember" is fine.
4. One mending request, at most, with the exact figures and the sentence named. Sentence faults are mended only when they were the wish, or when there are at least two more than in the source.
5. Is a fact still wrong, the **user's own sentence** takes that place: *"Two sentences are still yours: I couldn't reword them without changing a fact."* For the rest `honest()` tells the measured truth, with `manner.tells`.

### 5.4 For the others
```js
ctx.parts.text.inside.lane.craft.rework(text, { wish, choice, sentences, around: { before, after }, signal, onCost, onPiece })
  // → { out, bad, kept }, null when it can't be done. onPiece(text): whole sentences in order, each with its facts checked. Used by TYPING
lane.adopt({ text, source, win, rich, choice })   // what `write` or `live` has just put there is the last text, so that “simpler” works without a selection
text/compare.js  pairs(was, is)   // [{ was: [from, to], is: [from, to], words: [[was, is]], facts }], sentence by sentence; also for “What did you change?” from 7 changes on
lane.act(what, value)             // from the card, see 7.1
```

`adopt`: before a change the text is found with `uia.again` (it has to stand there just once) and read again. If that is not certain, the new version goes on the card.

## 6. TYPING: `src/main/pen/`, `parts/live-typing.js`, `packs/live-typing.js`
1. **Whole sentences only.** `ahead()` never cuts inside a sentence, heading or list item. In the last sentence he first takes it back (`backTo`) when fewer than 60 letters of it stand, otherwise finishes it and says *"That was the last sentence. Shall I change it?"* Before the new rest goes in, the seam is checked: an end before it, a beginning after it, no word twice.
2. **The rest is checked** like any rewrite: `craft.rework` with the last two sentences as `around.before`. If a fact is still lost, the old words stay there, and he says which.
3. **No standing still.** The rest is taken sentence by sentence (`onPiece`); the gate moves with the last one that is ready; from 2,400 letters on in parts side by side. He types on meanwhile up to the gate.
4. **Wishes add up.** A second wish while the first is on its way goes along with it. "From here on" holds for the rest of this text, also for what the model still writes. Choices live in `pen.now.choice`.
5. **Dialect alone** is done on what is still to come with `manner.swap`: at once, free. What stands already is offered: *"From here on. Shall I change what stands there too?"*
6. **It begins early.** `pen/feed.js`, and a few lines in `LineStream`: `live` is handed on with its first whole sentence or line, and the rest flows into `pen.write(text, { feed })`. Held back: an unfinished mark, table, list number, escape, or line that may be a command. `+ask`, short texts and `live rest` stay as they are. Does the reply break off: what has come is typed, and he says that the rest is missing.
7. **After the end** `lane.adopt` is called, so that "say that last sentence differently" and "simpler" work for five minutes. A text that waits after a stop takes wishes by voice too.
8. **Their own letters.** When they have typed somewhere else and are still for 8 seconds, he goes back and on, if his last words stand there just once. Otherwise the bar says what is true: *"Say “go on” when you are done."*

**Live where it stands** (`pen/over.js`): `typist.over(s, { was, is, pairs }, { signal })`, called by the lane for `w.live` and by the button on the card and panel. The new text is written and checked first. The old one is kept in memory, and in `typing.json` until it is over, so that a crash loses nothing. Then sentence by sentence: select the one that differs, look that exactly this is selected, type over it. What is alike is not touched. Where the program cannot select (Google Docs), the whole selection is typed anew. A stop puts the open sentence back as it was. Undo selects the whole passage and puts the old text in, in one step. Changed by somebody in between, or not found just once: he stops and the new text goes on the card. Password fields and private windows: never. Who wants to be asked before everything is asked here too (`lane.allowed`).

**Steering** (`pen/steer.js`, its own list only for speed, slips and pauses; all else from `manner.read` and `scopeIn`):

| Said | What happens |
| --- | --- |
| level, dialect, tone, "shorter sentences", "too formal" | the rest, and it stays so for this text |
| "say that (last sentence) differently", "rephrase that" | takes that sentence back, types another one |
| "go back two sentences and make it simpler" | one act: back, and these in other words |
| "go back two sentences" alone | back, waits 4 seconds for how; then *"Same words again?"* on the bar, and goes on |
| "this paragraph", "the next one", "leave out the next sentence", "stop after this paragraph" | that part only |
| "add a sentence about parking" | one request, goes in after the sentence he is in |
| "how long will it take" | tells it |
| "the same for all of it" | the rest first, then what stands, as live where it stands |

In a job, `talk/amid.js` and `agent.takeIn` get these first from the live typing, as it does now for "faster". A sentence that is none of these goes where it went.

## 7. FACE: `text/card.js`, `renderer/text.*`, `renderer/pen-panel.*`, `renderer/home/writing.js`, Settings
### 7.1 The card
One window with two sizes. **Strip**: after a rewrite in place; one line beside the text, never on it, no sound, takes no keyboard away; goes after 8 seconds, stays while the pointer is on it. One switch in Settings turns it off. **Card**: for versions, comparing, and what has no place.

```js
card.show({ title, text, busy, replace, mode: 'strip' | 'text' | 'versions' | 'compare', versions: [{ text, now }], choice, offers: { levels, dialects, tones }, measured: { grade, band }, pairs, ways: { at, list } })
// it tells: act('choose', { level }), act('version', n) (0: mine), act('compare'), act('ways', i), act('way', { i, n }), act('mine', i), act('live'), act('hold', { always | program })
```

- **Level**: a scale with six stops and "as it is", a grade below it; a dot shows where the text is now. **English** (or the language of the text): a short list, the usual ones first. Something chosen is done at once as *one* request; two quick choices within 600 ms count as one. What was made before comes back for nothing.
- **Compare**: old above new, sentence by sentence; changed words marked by colour **and** underline; a changed fact first and in words. On each sentence: Mine, Other ways.
- **Live**: a small button, "Type it live".
- After a choice made twice in a day, one quiet line: "Always British?" Once, never again after a no. Nothing else asks.
- All by keyboard (bar from the keyboard as today), names for the screen reader, both looks, larger writing, motion from `renderer/motion.js`. Nothing of it is kept once it is closed.

`renderer/manner-pick.js` is the one picker for level, dialect and tone, used by card, panel, page and Settings. Lists come from the main process, never a copy.

### 7.2 Panel, page, Settings
- **Typing controls**: in "Text" the picker for what is still to come, above the box for a wish. In "New" the same for the text to be typed: a dialect is done for nothing, a level or tone says "asks OpenAI once". The line "Made to be watched …" stays as it is.
- **Writing page**, tab "Style and phrases", first section "How I write for you": level, dialect for each language used, tone, with one example sentence for each level (fixed texts, free); below it "In these programs", each with its choice and Remove; "As it is" ends one. `parts/writing.js` hands `manner.view` and `set` through.
- **Settings**, Writing: one line "Level and English" with what holds now and "Open"; the switch "Show choices after a rewrite" (`rewriteStrip`, on).

## 8. What is kept
| What | Where | How it goes |
| --- | --- | --- |
| Lasting choices | setting `manner` | page, "stop that", "delete that"; `KEPT.manner` in `parts/saved.js` with `back`, a line in `test/saved.test.js` |
| Old text during live rewriting | `typing.json`, as `left` is | gone when it is over; "forget the unfinished typing" |
| Versions, comparison, choice for one text | memory | five minutes, account change, closing |

No text, name or number of theirs goes into a setting, log or journal.

## 9. Who owns what
| Builder | Owns | A few lines only, named |
| --- | --- | --- |
| ENGINE | `src/main/manner/**`, `parts/manner.js`, `packs/manner.js`, `test/manner*.test.js`, `test/manner-bench.js`, `test/corpus/manner-*` | `agent.js` (op `write`: `finish`, and `adopt` through a hook of `packs/text.js`), `settings.js` (`manner`, `rewriteStrip`), `self/words.js`, `parts/saved.js`, `test/saved.test.js`, `test/all-parts.js` |
| REWRITE | `src/main/text/**` without `card.js`, `parts/text.js`, `packs/text.js`, `test/text*.test.js`, `test/text-bench.js`, `test/corpus/text-*`, `test/windows-text.js` | `parts/compose.js` (`match`), `parts/numbers.js` (gives way) |
| TYPING | `src/main/pen/**`, `parts/live-typing.js`, `packs/live-typing.js`, `test/pen*` without `pen-panel-ui.js`, `test/pen-bench.js`, `test/windows-typing.js` | `parser.js` (`LineStream`), `talk/amid.js` |
| FACE | `src/main/text/card.js`, `renderer/text.*`, `renderer/pen-panel.*`, `renderer/manner-pick.*`, `renderer/home/writing.js`, `test/pen-panel-ui.js`, `test/wording-ui.js` | `parts/writing.js`, `renderer/settings.html`, `settings.js`, `settings-parts.js` |

Nobody touches `writing-card.*`, `src/main/dialect/`, `src/main/writing/`, `reword.js`, `packs/essay.js`. In a shared folder: commit only your own paths by name, never `add -A`. Each has its module working alone against the shapes above with a stand-in, then with the real one. Joining: ENGINE, REWRITE, TYPING, FACE.

## 10. Tests, benches, numbers to reach
A scripted stand-in is the model in all of them: they prove what the PC understands, catches and says, **not** how well a real model words it. Say so in every report. Before figures are the analysts'. Each builder also writes fresh cases **after** building, counted apart.

| Measured (bench) | Before | To reach |
| --- | --- | --- |
| 101 sentences about a text, whole Bob (`text-bench understand`) | 57 reach the rewriter | 90; fresh 40: 32 |
| Sentences for others that are taken by mistake, old bench and 40 new ones | as today | not one more |
| 38 flawed answers caught (`text-bench keep`) | 4 | 34, among them all 17 about facts |
| "Done" said though the PC can see that it is not | 33 times | 0 |
| 30 good answers asked for twice | 0 of 20 | at most 1 |
| Versions pasted into the document | 3 of 3 wishes | 0 |
| "Write this more politely" and its like typed as dictation | 6 of 6 | 0; 12 real dictations stay so |
| Words of a dialect put right (`manner-bench`), 40 sentences each for US, UK, CA, AU | none | 98%; 60 traps (names, quotes, code, *size*): 0 touched |
| Level of 24 written texts in the right band | none | 21, and never the wrong order |
| First words; one sentence; its request | 0.5 s; 0.6 s; 314 tokens | 0.5 s; 0.7 s; 350 tokens, 0 for a pure spelling wish |
| Steering understood (`pen-bench`) | 9 of 55 | 48; fresh 30: 24; 40 look-alikes: 0 taken |
| Broken seams, a wish at every fifth letter | 4 of 16 places | 0 |
| Facts lost in a reworded rest, unnoticed | 3 of 3 | 0 |
| First letter of `live`, model at 60 tokens a second, 250 and 800 words | 5.0 s, 15.9 s | 1.2 s, 1.2 s |
| Longest stand-still, a rest of 40 paragraphs | 29.9 s | 2 s |
| Rewriting live: 20 texts, stopped at 12 places each, then undone | no way to do it | whole sentences 240 of 240; own text back 240 of 240 |
| Goes on after they typed elsewhere and stopped | never (120 s) | after 8 to 10 s, in the right place |
| Deceiving wishes: 20, and 20 harmless look-alikes | not looked at | 20 declined, 20 done |
| Right as before: 20 kinds of text letter for letter; `pen-jumps`, `pen-race`; slips of the model | 20; 16 of 16, 40 of 40; 42 of 42 | the same |

The analysts' scripts (`say`, `flaws`, `who`, `compose`, `live1` to `live5`) are where the benches start. Each bench is done within a minute, in virtual time where it can be. Windows: `windows-text` gets a dialect, versions on the card and one undo; `windows-typing` a live rewriting in Notepad and Word with a stop and an undo. Google Docs is not covered by them.

## 11. Left out
Other accents and dialects than those in 3.2; mixing versions freely ("a bit of one and three"); converting units, dates or money; a learned personal style; levels in numbers for other languages than English; several requests to pick the best; suggestions while writing (`src/main/writing`) in a chosen level. **More human slips, pauses or second thoughts in live typing: they would not make the text better, only the typing more believable.** If time is short, the order to drop is: "Always British?", "Other ways" on a sentence, es-AR/es-MX/en-IE/en-IN words (spelling stays), "add a sentence". Never the facts, whole sentences or undo.

## Changes
**FACE, before building** (the shapes that the others meet; each is an addition, nothing else changes):
- **Card.** The card is made with one more function: `new TextCard(ctx, { …, act: (what, value) => promise })`. `what` is one of `choose version compare ways way mine live`, `value` as in 7.1; the strip shows that he is at it until the promise is over. Two choices within 600 ms arrive as one. The card itself sees to `hold` ("Always British?", through `parts.manner.set`), to going back from the comparison to the strip, to `rewriteStrip`, to the 8 seconds, and to giving the keyboard back to the document before it calls `act`. `offers` may be left out: it takes the lists from `manner`.
- `show({ old })`: the text that is compared with, as `pairs` are places in `old` and `text`. Without `pairs` the card cuts both into sentences itself. `tongue: 'en'`: only the dialects of that language are offered; without it, `manner.dialect(text)` or English. `versions[i]` is number i + 1. None with `now` means that their own text stands there.
- **Panel.** `state()` of `parts/live-typing.js` gets `manner: { choice, measured, tongue }` of what is being typed. The panel sends `do('choose', patch)` (null ends one, for what is still to come), `do('over', { choice })` (rewrite what is selected, live) and `do('start', { text, window, choice })`.
- **One dialect for each language.** Somebody in Canada writes `en-CA` and `fr-CA`. In `always` and in each program `dialects: { en: 'en-CA', fr: 'fr-CA' }` stands beside `dialect`, which stays the one chosen last. `set({ dialect })` changes only the one of its own language, and `inForce({ tongue })` gives the one that fits; without `tongue`, `dialect` as before.

**TYPING, before building:**
- **`craft.rework`.** What `onPiece` hands over carries the white space that stands before it, so all pieces joined are the beginning of `out`; a piece that was handed over is not taken back. The live typing itself cuts a rest of more than 2,400 letters into parts by paragraphs and calls `rework` for each, four side by side. `wish` may be empty when there is only a `choice`.
- **Live where it stands.** The lane calls `ctx.parts['live-typing'].over(s, { was, is, pairs, rich }, { signal })`, `was` and `is` as `source` and `out` there (with marks when `rich`). It gives `{ whole, did, of, stopped, now, answer, undo(signal) }`: `did` of `of` sentences that differ are new, `now` is what stands there, `undo` puts the whole old text back in one step (true when it did). `null`: nothing was touched, so the card is the place. After it `last.live = that`, and "undo" and "go back to mine" call `last.live.undo(signal)` in place of ctrl+z.
- **After a text was typed** the live typing calls `lane.adopt({ text, source, win: { id, title, exe }, rich, choice })` when it is there.
- **Panel.** `state().manner` has `held` besides: what is waiting for an answer (`'rest'`, `'over'` or ''). `do('over', { choice })` goes through the lane as the spoken wish does.
- (FACE) `state().manner` has the lists as well: `offers: { levels, dialects, tones }` out of `parts.manner.view()`; without them the panel shows no choices. For `held` the panel shows one button that sends `do('held', true)`: yes, that too.

**ENGINE, as built** (additions; no shape was taken away):
- `read`: `sentences` is a list of keys or null (`brief` and `judge` take one key as well). With `off` the keys in `choice` are null and `was` says what is to end. `doubt: 'grade-5'` is "as if a fifth grader had written it": ask, for readers or as a voice. What is about his speaking ("always speak British English") is null.
- `facts` tells `in`, the place in the old text, beside `at`. Two facts that changed places ("built in 1904 and sold in 1931") count as changed. Also out: `against(level(text), key)` gives `in easier harder`, `moved(before, now, step)`, `keptOf(was, is)` for how much of the wording stayed.
- `level` for de fr es it pt nl sv da gives `grade: null` and `lix`, which is never said; `LEVELS` holds the twelve grades too, those with `grade`.
- `swap(text, key, { spelling, oxford, tongue })`: `oxford` leaves -ize. `restore` uses it when the old text has -ize beside British words.
- `change`, set finally with twelve texts written by hand: lightly under 0.5, clearly over 0.65, wholly over 0.3.
- `parts/manner.js`: `stopped(text)` besides, asked by `talk.letGo` in `parts/sense.js`, as "stop that" never reaches the skills. "My emails" means Outlook and Gmail. `outlookweb` counts as `outlook`.
- `packs/manner.js`: from 300 wanted words on the line about the point of each paragraph goes along without a choice too (about 35 tokens), as it is what makes a long text hang together.
- **The limit of `deceives`**: it knows words and no meaning. Of 50 deceiving wishes that were written after it had been built, ten at a time, it knew 12 at first sight, and then the rules learnt from each ten. So it is a hurdle for the plain ones, no proof. The rule for the model in `packs/live-typing.js` stays beside it.

**TYPING, after building:**
- **Said while he types.** Only what he knows from the text is taken as a word of it ("change library to archive" needs a library in it). "Change that word" and "start over" go where they went: which word, and what over, he would have to guess. "From now on in American English" holds for the rest and is kept for all texts as well.
- **`agent.js`** has a few lines more: `Batch.feeds` takes a `live` whose text is still being written, and the whole line stands in his books once it is over; a reply that broke off is told to the text.
- **`pack.holds`.** What always holds for a text that the model types live goes along as its `choice`, so that the panel shows it. Nothing is asked of the model for it.
- **The button "Rewrite what is selected"** goes through `lane.start(wish)` with the words "rewrite this live, …".
- **Second thoughts** were not built, as section 11 says.

**REWRITE, as built:**
- **Mending.** He asks once more for whatever `judge` finds (facts, level, dialect, length, sentences, too little changed), not only for what is `grave`; `grave` decides whether the old sentence stays instead. What is still wrong after that is said, and it is not called done.
- **The way for each paragraph** (ten words on its point) goes along only for "wholly", for linked sentences and for flow, for 24 paragraphs at most. Elsewhere it costs tokens and shows nothing.
- **Versions.** "Give me three alternatives" are versions; "another way to say this" is one. One that changed a fact or is too much like another one falls out on the PC; he asks again only when fewer than two are left.
- **"What did you change?"** right after a rewrite is answered by the rewriter with the two texts side by side, before the history of the undo is asked.
- **Wishes that only name a dialect** carry `dialectOnly` (`only` is the part of a text that is meant).
- **`onPiece`** of `craft.rework` hands over what the live typing wanted: the space stands before a piece, and all pieces joined are `out` to the letter.
- **First use.** The patterns are warmed slowly, 25 s after the start and while he waits for the text or the model, as the first rewrite was up to half a second later otherwise.
- **Two lines in `manner`**: the first word after a list sign is no name, and "do not forget" is no "not".
- **The brief** may have up to 400 letters when level, dialect, tone and sentences are all asked for at once; most have under 200.

**FACE, as built:**
- **The comparison** has the same about it as the strip (`lane.beside`), so that one leads to the other and back, and stays open after "Keep mine" and another way of a sentence: there may be a next one.
- **`held`.** A press on "Change what stands there too" is the yes to what he has asked, and the button goes when the question is too old for an answer.

**EXAM of the live typing, after building** (what was not laid down before, and is so now):
- **"Undo" while he types** ("undo that", "never mind that", "the rest as it was before") is about his words: the rest reads as it did before the last wish, one wish further back each time. What is typed already stays. It never goes as ctrl+z into the document.
- **"Undo" after live rewriting** goes to `lane.takesBack` (order 4.41) before the program's own undo, which knows each stroke by itself. Once they have typed something there themselves, or he has done something else since, it is not his.
- **Two wishes in one breath** are both done when one is about the typing itself and the other about the words: `wish()` gives `{ how: 'both', all }`. After a stop "go on, but simpler" is the same.
- **A level that could be a voice** ("as if a fifth grader had written it") is asked about while he types as well, with `reworder.offer = { readers, child }`. The button "Change what stands there too" is only for an offer with `yes`.
- **Words that a program puts in itself** count as they stand there: for the next sentence, for the undo and for the comparison.
- **A document that was closed** ends the typing at once, and the rest is kept. An `input.raw` without `exists` waits as before.
- **After "stop"** in the middle of live rewriting he says how many sentences are new, as nothing else tells them.

**EXAMINER OF THE WORDING** (60 cases, then 30 new ones, said to the whole Bob by `test/wording-exam.js`; 38 and 23 were right at the first try, and all are now; one test for each kind of fault in `test/wording-exam.test.js`):
- `facts` looks at more: who did it to whom and who is quoted, at least and up to (also `<`, `>` and "not more than"), ranks, shares and "doubled", from here to there, versions, a reason nobody gave (`reason`), a sentence that came out of nowhere (`added`, not where the text is made easy or longer), who signed. An hour and a half is 90 minutes. A "not" is looked at clause by clause, and other ways to say no count.
- Three clauses on "and" are a chain only from 22 words on. A paper is "too simple" only when it got simpler or hardly changed, and its contractions are written out on the PC.
- `own` in `text/compare.js` gives `kept: 0` when all that was wrong is a sentence that was added: it is out again, and nothing of theirs had to come back.
- More ways to ask: who speaks little English, "too many ands", "tie them together", "say it another way", "cut this to half". "Polite and clear" is one wish (`one`), so that no other part takes "clear" for a second order.
- **The limit of `facts`**: it compares words and has no sense of meaning. "Not on Sundays" and "Monday to Saturday" are still two things to it, and a fact told wrongly in wholly other words gets through.
