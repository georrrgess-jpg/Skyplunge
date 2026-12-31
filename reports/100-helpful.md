# Bob 10, stream `helpful`: recommends, remembers, notices, and offers one good next step

Branch `b100/helpful`. Everything below ran with a pretend model whose answers were written beforehand, on Linux, without a key. **What the real models answer is not tested.**

## What a user notices
- **Advice in words at once.** "My son hates vegetables, what can I do?" is answered straight away, with the recommendation first and its reason. Such questions used to move the mouse. Facts stay short.
- **A yes is done.** "Why not", "sounds good", "ooh yes please" to an offer does it. "Maybe later" is no refusal and is not counted as one.
- **He notices clashes and what is due.** A reminder or a meeting set into an appointment, or a wish that has to do with something on the list, gets one short remark. No new alerts; "stop suggesting things" stops it.
- **He remembers what matters.** What was told to him (diet, family, budget, dislikes) reaches the front Bob and the helpers when it bears on the wish, and never a plain action such as "open Netflix".
- **He knows the day** when a question hangs on it: "I'm swamped, where do I start?"
- **Remarks on his answer mean his answer.** "Shorter", "say that simpler", "read that back", "copy that", "put that in my notes". Nothing is pressed in your program any more. The same for "how did you do that?" and "is there a cheaper one?" after a job.
- **The useful extra** for budgets, trips, letters, CVs, lists and ten more kinds, only for that kind.
- **The next step fits the result.** A deadline: a reminder a week before. A packing list: on the screen to tick off. A clear pick: its page. A trip: the days in the calendar.
- **"Tell me if Dana hasn't answered by Friday"** looks into the mail by itself, stays silent when she has, and otherwise offers a nudge as a draft. Also "let me know when Dana answers". It stands on the task list and is deleted there.
- **"Say it plainly".** Short wishes his rules do not know ("not that loud", "take the apples off again") are put into plain words by the small model and done here. No name, number, day, condition or "not" may be lost. Closing, sending, buying and deleting files are never done this way.

## Sentences to try
- "Should I lease or buy a car if I only stay two years?" Then "go on then", or "maybe later".
- "Tell me if Dana hasn't answered by Friday."
- "Remember that my sister can't eat nuts." Later: "Plan a birthday dinner for my sister."
- "Why is the sky blue?" Then "shorter please", then "put that in my notes".

## Numbers (scripts of the study, before and now)
| what | before | now |
|---|---|---|
| advice that went to the hands with a picture | 24 of 30 | 0 of 30 |
| a yes to 16 offers: refused / done here / to the model | 3 / 3 / 10 | 0 / 4 / 12 |
| appointments compared at the right hour | 6 of 16 (5 wrong) | 16 of 16 |
| clashes and due things noticed | 0 of 9 | 9 of 9 (the script counts 8, it does not know one wording) |
| due things mentioned | 0 of 4 | 4 of 4 |
| the right remembered fact goes along | 9 of 32 | 32 of 32, with far more other facts beside it (13, now 595) |
| places that know what was told to him | 4 of 6 | 6 of 6 |
| everyday questions that reach a model with nothing of the day | 14 of 22 | 4 of 22 |
| questions about a finished job asked of a model that cannot see it | 6 of 18 | 0 of 18 |
| remarks on an answer: large model / quick lane with the answer / on the PC | 8 / 6 / 2, ctrl+c 6 times | 0 / 12 / 4, no ctrl+c |
| jobs with a line on the useful extra | 1 of 14 | 14 of 14 (0 of 20 wrongly) |
| a fitting next step after a job | 5 of 8 | 8 of 8 |
| short wishes done without the large model | 0 of 56 | 43 of 56, **only if the small model words them perfectly** |
| wrong wordings that the checks let through | - | 0 of 34 (written by me, eight got through at first and led to better checks) |

The lists for memory and the useful extra were seen while building. The script `memory.js` itself still says 13 of 32, since it asks a function that is used for something else now; the 32 come from a copy that asks the new one. In the same way `beyond.js` of the study counts only the packs' own conditions and still says 1 of 14.

**Fresh cases, written after building.** First ten: 4 right, 6 with a fault. Ten more: 5 right, 5 with a fault. All faults that could be mended were (among them "near I" for "near me", a cover letter treated like a complaint, "ooh yes" not taken for a yes), and most stand as tests now. Fresh first tries of the memory rule were between 3 and 7 of 10 before the last rule. So expect the real rate on new sentences to be clearly below the table.

## What it costs on an ordinary day (estimate, in letters divided by four)
- More: about 200 tokens of remembered facts once per conversation, 140 for each answer with advice, 80 for each job with an extra, 75 for a question about the day. Together about 2,500 tokens of the large and quick model.
- More: about 700 tokens of the small model for each short wish that no rule knows, and up to 1.2 seconds of waiting when it does not help. If fewer than 3 of 12 help, it is left alone for a day. Not used with the dearest pace.
- Fewer: each question for advice, each remark on an answer and each plain wish that works saves a trip of about 3,500 tokens and a picture. Three of them pay for all of the above.

## For joining
- Lines in files of others: `session.js` (offers, `asked` now carries `by`, new event `answered`, `past`/`on` in `answer()`, plain words before `work()`), `jobs.js` (three lines: `knows`), `parts/calendar.js` (import and one line), `parts/tasks.js` and `tasks/runner.js` (a line of its own for a reminder that hangs on a mail), `tasks/list.js` (field `awaits`), `video/phrases.js`, `saved.js` and `parts/saved.js` (kind `plainly`), `test/all-parts.js`.
- New parts: `just-now` (order 8.34, before `visual` at 8.35), `awaiting` (order 9.9, before the task list at 10), `plainly` (no skill, sets `talk.inPlainWords`).
- `words` changes `direct` as well: a yes to an offer is direct here (`agreed`), a sentence worded by the small model is **not**.
- `ctx.parts.hand` is only read, in `parts/plainly.js`, and only if it is there.
- If `words` or `thread` change what a plain sentence does, `test/plainly.test.js` says which of the examples given to the small model is not understood any more.
- Test changed on purpose: `test/pace.test.js` expects "Yes, add the flight to **my** calendar", as they would say it themselves.
- No code that only runs on Windows was added. New saved file: `plainly.json` in his own folder, deletable ("delete the phrasing you just saved") and covered by "learning" in the settings.

## Not reached, not checked
- How well the small model words a wish, and how well the large one follows the new lines, needs a real key.
- Closing windows, "back to what it was before" and "is Spotify still open?" still take the large model.
- "Tell me if the plumber hasn't answered" (a trade instead of a name) and chats such as WhatsApp go to the model as before.
- Waiting for an answer looks every 15 minutes, only while Bob runs. An answer from another address than the one written to is not recognised.
- The whole suite was not run here, only the files that touch this; one of them (`crew-many`, a time limit) failed once under load and passed alone.
