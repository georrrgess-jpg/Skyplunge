# Stream `daily` of Bob 10: the small things of a day

Branch `b100/daily`, from 0a269be1. No real key was used and nothing ran on Windows; see "Not tried".

## What a user notices

- **One calendar.** What Bob keeps on this PC counts everywhere: "what's on tomorrow", "am I free at 4", "what do I have to do today", the day widget, the start page, "remind me an hour before the haircut", and the model. Until now only connected calendars counted, and he called people free who were not.
- He **names the event**: "Added Haircut to your calendar, tomorrow at 4 PM." It used to be "Added to your calendar on this PC for Mon, Jan 4, 2027". A clash is told with the name. "Move it to 6", "make it 45 minutes", "remind me an hour before", "cancel it" and "undo that" are about the event of just now. Deleting still asks.
- He takes events as people say them: "I have a haircut Saturday at ten", "I'm seeing the optician on Tuesday at 10", "how many days until my trip to Rome", "what's my Friday like".
- **Files by their name**: "move the trip plan to my desktop", "rename todo on my desktop to groceries", "delete the old logo in my downloads" (asks), "what's in my downloads", "open the last thing I downloaded", "make a folder called Taxes, then move the budget into it". If several fit, he asks which.
- "Open my notes from Monday" opens the file of that name. "What was I working on yesterday" is answered from the dates of the files when Rewind is off, instead of "I can't say".
- **One shopping list**, whether it is called shopping list, grocery list or groceries. He says what is on it and not only how many things. "Do we have eggs on the list?", "put coffee on there as well", "what do I need to buy" (dinners counted along), "put them together" for two lists that already exist.
- "Open my browser", "open maps", "open my videos", "open Google Drive" open those, and not a page of Bob's.
- "Quiz me on the French Revolution" writes cards and says that they are general knowledge.
- **Everything he can do is found by everyday words** in the command box and on the start page (alarm, birthday, dentist, zip, subtitles, earbuds …). Picking one begins the sentence and starts nothing.
- When a phrase about scores, quizzes, study guides or sound outputs goes to the model, it now knows that Bob has a tool of his own for it.
- **What he was told he finds again**: "remember the bins go out on Thursdays" works without "that", and "when do the bins go out", "who has my drill", "what's the plumber's name", "where's my car" are answered from it. "You haven't told me where you parked" no longer comes when he was told.

## Sentences to try

- "I have a haircut tomorrow at 4", then "move it to 6", then "am I free tomorrow at 6?"
- "Move the trip plan to my desktop", then "undo that".
- "What's on my shopping list?"
- "Remember I lent my drill to Omar", later "who has my drill?"

## Numbers

The scripts of the audit, 9.2 against this branch:

| | 9.2 | now |
| --- | --- | --- |
| 76 everyday chains right | 20 | 47 |
| … of which calendar (12) | 1 | 12 |
| … files (9) | 2 | 8 |
| … lists (6) | 1 | 5 |
| 862 everyday sentences settled without a model | 540 (63%) | 598 (69%) |
| 18 small file and list errands without a model | 9 | 18 |
| names of programs and sites that open a page of Bob's | 9 of 64 | 4 of 64 (each a real page of his: templates, studio) |
| 40 everyday words that find nothing in the command box | 17 | 0 |
| 12 things told and asked again in other words: right / to a model / wrong | 3 / 8 / 1 | 10 / 2 / 0 |

**Ten fresh cases**, thought of after building, each a Bob of its own: 9.2 had 1 right, this branch 8 at the first try. Missed were "I'm seeing the optician on Tuesday at 10" and "make yoga 90 minutes long"; both were mended by their cause (how people speak of seeing somebody; a named event with a new length), so they count no more. An earlier round of fifteen, before the last work, had shown three more gaps ("which documents did I change", "who's got my ladder" kind of questions, "what's my Friday like"), mended too.

Tokens: the lines about Bob's own tools are 90 to 150 tokens and go along in 4 of 279 model sentences of the corpus; those about his own calendar are 160 and go along in 3 of 279, where 9.2 sent none without a connected calendar. That is about 3 tokens more for an average job. Against it stand the errands that need no model any more: in the 862 sentences 59 fewer jobs for the model.

## Not reached

- Of the 76 chains, reminders (3 of 6), timers (1 of 6), sticky notes (0 of 4), counters (1 of 6), meetings, focus and undoing several things one after another did not move: they belong to `thread` and `words`.
- Mail: "emails with attachments" and "what did Dana write last week" are as before.
- "Tidy my downloads, but only the pictures" and "make a list of books to read, add one" still go to the model.
- "What does Tom drink" and "can Mia eat peanut butter" go to a model; the fact goes along, so the answer can be right.
- Rewind is mentioned only when nothing was found. "At most once a week" was not built.
- Dinner groceries are not written into the shopping list by themselves: he counts them and offers.
- An exam without cards goes into the calendar or to the model; he does not offer to write cards for it.

## Tests

New: `calendar-100`, `own-pages-100`, `named-files-100`, `shopping-100`, `abilities-100`, `memory-100`.

Changed on purpose:

- `calendar-62`, `calendar-63`: answers and reminders name the event. While Windows is locked they name nothing, as before. Follow-ups hold for five minutes and no longer need Bob's window in front.
- `map`: a bare "open maps" is the map of the streets, no longer his page of files.
- `dinner-routing`: "show my grocery list" with only a "Shopping list" shows that list, not an empty dinner planner.

- `corpus/review-routes.json`: "open maps" and "show me the browser" now go to the street maps and to the browser, no longer to his own pages.

Run at the end: every test that belongs to these files and all those that send sentences through the whole of Bob, about 1,900 tests in 200 files, two at a time. They pass. Nothing was skipped or weakened. Earlier runs, while eight streams shared the computer, had four failures that did not come back when the file was run again: typing after a click and switching windows (`aim`), the mail question (`connect-oauth`), a film taken for something else (`review-routes`) and one limit in milliseconds (`slides-wishes`). The whole suite was not run; that is for after joining.

## For joining

- `src/main/calendar/whole.js` is the one calendar: `ctx.parts.calendar.whole()` lists, adds, changes and removes in both. A connected calendar still asks before each change; this PC's own asks only before deleting.
- Follow-ups are reported with a guarded `ctx.parts.hand?.note(…)` (kind `event`, with `remove`, `rename`, `change`, `open`). Until `thread` is joined, the calendar's own five minutes do the work. Lists and files are not reported yet.
- Small lines in files of others: `connect/skill.js` (one), `connect/agenda.js`, `widgets/phrases.js` (shopping = grocery, when referring), `widgets/skill.js` (`join`), `parts/widgets.js`, `parts/tasks.js` (a wrapper around `do_list` that adds the day's events), `parts/forward.js`, `parts/handy.js`, `parts/connections.js`, `parts/quick.js`, `parts/dinner.js`, `parts/study.js`, `study/phrases.js`, `parts/rewind.js`, `packs/features.js`, `local.js`, `daily/wayfinder.js`, `parts/drive.js`, `parts/map.js`.
- `memory/skill.js` was changed in few places (what is kept without "that", `heardOf`, "my dentist is Dr Weiss"); `store.js` not at all.
- `test/understood.test.js` (six hundred sentences) is the one to run after joining: every new skill that matches by form can take a sentence that is not its own. It caught four of this stream's, and `dialect`, `together`, `together-70`, `routes` and `review-routes` more: they belong to the same round.
- New orders among the skills: lists 7.095; files 14.005 ("it"), 61.9 (by name), 62.1 ("open the …" when nothing else knew it).

## Not tried

- Windows itself: whether a reminder names nothing on a locked PC (`getSystemIdleState`), opening and showing files, real Desktop and OneDrive folders with many files. A sentence is only taken for a file or a folder when a look of at most 0.06 seconds, two levels deep, finds one of that name (or when they say where it lies). Looking through folders ends after 1.2 seconds (0.4 for "open"); if it was cut short, he asks before he moves or renames.
- What the model makes of the new lines. It was always a stand-in.
- "Undo that" said while a file is still being moved presses Ctrl+Z, as in 9.2. Seen here only because the computer was very busy.
