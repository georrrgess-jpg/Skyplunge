# Bob 9.0, stream `master`: watch and master

Branch `claude/bob90-master`. Show Bob something once in any program, and he can do it again with other files, names and numbers.

## What a user notices
- After the showing he says in two sentences what he understood ("put “contract.pdf” into Documents/“Miller” … File and Folder are different each time"), with at most one question. Detours, slips and corrections are left out.
- Many jobs no longer move the mouse: files are filed, renamed, copied, packed and pictures exported straight on the disk, while the user does something else. Where that is not possible he does it as shown, finds buttons that have moved or have another name, and closes a notice that is in the way. Only a stage that still fails goes to the model.
- "Done" is said only when it looks done: the file is there, the word appeared, the content changed. Otherwise he says what is missing. This also holds when the model claims to be done.
- The first run is a rehearsal: he stops before anything that sends, buys, deletes or overwrites. "No" ends the job at once.
- The page "Taught jobs": a recipe with pictures, values as fields, how sure he is, try-out, history, sharing.

## Sentences to try
"Watch me" … "that's it, call it invoice filing" · "do the thing with the invoices for all files in Downloads" · "the same for March" · "do my photo export but as PNG and 1200 wide" · "for every row in customers.csv" · "use PNG from now on for the web export" · "skip the last step" · "always ask me for the title" · "do the invoice thing and then the folder backup"

## Numbers: 8.3 before, this branch after
On pretend windows (`node test/master-bench.js`, `--set unseen`, `--root FOLDER` for another version). Each demonstration is run five times: the same, other values, renamed and moved buttons, another window size, a surprise in between. A call counts as 1.8 s.

| | right | wrongly "done" | mean s | calls | cent |
|---|---|---|---|---|---|
| 16 demonstrations I built with, 8.3 | 69/80 | 11 | 3.9 | 1.1 | 0.83 |
| the same, now | 80/80 | 0 | 0.7 | 0.0 | 0.03 |
| 8 written later by somebody who did not fix the code, 8.3 | 33/40 | 7 | 3.5 | 1.0 | 0.73 |
| the same, now, after mending what they showed | 40/40 | 0 | 1.9 | 0.2 | 0.17 |

**New demonstrations, written by somebody else who had not seen the code.** Three sets of ten, five runs each (`--set blind`, `blind2`, `blind3`):

| | first try | wrongly "done" | after mending |
|---|---|---|---|
| first ten | **23/50** | 27 | 49/50 |
| second ten, after mending the first | **37/50** | 8 | 49/50 |
| third ten, after mending both and with the checks below | **32/50** | 13 | 49/50 |

**For a job nobody has tried, expect about two in three, and still a "done" that is not so: 13 of 50 at the first try, where 1 was the aim.** (One of the 13 was counted wrongly by the bench: he had said "isn't finished".) After mending there is no wrong "done" in the 270 runs of all five sets, but those are jobs the code has been mended against; no fourth, fresh set has been tried. The one run still missing in each set of ten has a notice that swallows the typing, and he now says that it did not work, or stops.
What the third ten showed: a town in the form and in the greeting, a new name taken back with Esc, a fetched file asked for as if it had been there, "the coffee machine" put where a sentence stood, and a second file in Notepad whose opening was lost, so that its text went into the first.

On a slow disk Bob noticed a new file only after the next step had been shown, put it down to that step, and then waited 15 seconds for a second one and gave up. That happened on Windows under load. What was not there when the job began now counts as new; `master-offer.test.js` shows a job with a slow disk (`test/slow-disk.js`).

## Nothing under the table
- Each name, number, date, file and quoted word of a wish has its place in the job, or he asks: "I don't know where “Quiet Rivers” goes. In “Topic” or “Text”, or without it?" The places are said, not shown as buttons.
- The first time with other values he says what changes: "March instead of February".
- Before something is sent he looks into the boxes; the question shows what goes out. With a text in the wrong box he does not send. A saved txt, csv, xlsx or docx is read again for each value.
- "Done" only for what he saw; otherwise "I did it, but couldn't check whether it worked".

## The model's part, with a small and cheap model
Fresh helpers got the requests just as Bob sends them, and nothing else; their answers went through the real code. Three sentences for each job, as people talk ("next reading club is on April 15th 2027 and we're reading A Long Road").

| | right at the first or second answer |
|---|---|
| first ten, after three rounds of bettering the request | 29/30 |
| second ten, **never seen before** | **18/30**, 8 wrongly "done" |
| those same answers, replayed after the last mend | **28/30**, 2 wrongly "done" |

**So nine in ten is reached on both sets, but only after mending; a sentence that nobody has tried came right in 18 of 30.** The last step was not asked afresh. On the first set the model also did 9 of 10 jobs by itself with Bob's own ways shut. Both sets of answers are kept and replayed by `master-offer.test.js`. The sentences of the third ten were not tried.

What it misreads: it asks "shall I" for no reason, asks for values nobody mentioned, does not know which line of a list is meant, writes a line about the text in place of the text. Which job is meant and dates are nearly always right. Bob's own part of the 12 misses: a copy made twice when the PC was busy, "opening at 9:00" typed as the time, "low priority" taken as the subject, a list that lost its lines, a book's name in the middle of a sentence that he did not offer, and **a mail that went out two or three times**, because his own check doubted it afterwards. These are mended: nothing is sent, bought or deleted twice for one request. Still wrong: "half past nine the next morning" typed as the time, and one sentence that another part of Bob answers with "Sure."

## Tried with real programs, on GitHub's Windows machine, with no model call
- `test/windows-master.js`, 22 checks, on the last source once all passed and once 20 (capitals, see Open points): Notepad, File Explorer, Paint, a small form of our own, a password that is stored nowhere. `windows-skills` passed. With the checks of the third job all three scripts passed, in the one run there was.
- `test/windows-master-more.js`, 22 checks, all passed in four runs in a row, two of them on the last source: an order form in Edge with other values in a smaller window, with a dialog and with a banner in between; a sheet in LibreOffice Calc saved under another name; every picture of another folder renamed. Sending, deleting and overwriting stop first: a "no" left everything, a "yes" did it.
- **Overwriting failed at first, and Bob was at fault, not the script:** his bar and what hangs below it took the click that was meant for the file. While somebody shows him a job, only the bar itself takes the mouse now.
- Pictures of the page: `docs/90/master/`.
## Not tried
- Real Excel, Word or Outlook, and so filling rows over COM. Pages of the real web. Photoshop and the like.
- What Bob's real model answers (only a small stand-in). A Windows in another language. The page in the app on Windows (only in Chromium).

## Open points
- **Capitals on a busy PC:** now and then he notes "the roof" or "ROof" where "The roof" and "Roof" were typed, as he seems to look at Shift too late. The file itself was right. Seen in 2 of the last 9 Windows runs of the two scripts; the next thing to mend, in the watching of keys.
- Who has switched the questions off does not see the text before it is sent. A program that never says what is in its boxes makes him try three times before he sends, and he says so.
- `windows-master.js` and the first run of `windows-master-more.js` let Bob's voice knock at api.openai.com with a made-up key, which was refused. Both now end on the PC itself; other Windows scripts may still do it.
- Jobs with checkpoints or made by "how" get no stages or grade. A second file in a job stays the shown one.

## Changes outside my own files
- `src/main/main.js`: 3 lines, so that clicks reach what lies below his card during a lesson; a test in `test/main-voice.test.js`.
- `src/main/session.js`: 2 lines, the note about taught jobs before a sentence goes to the model.
- `src/main/agent.js`: a followed route can bring its own ending, a "no" ends it, and "done" is checked with the job first (15 lines).
- `src/main/parts/undo.js`: one line, so that jobs beside the mouse can be undone too. `src/main/packs/skills.js`: the lines for the model about stages.
- `.github/workflows/windows.yml`: the two scripts in the list, LibreOffice and an address on the PC in place of OpenAI's for the second.
- `test/teaching-checkpoints.test.js` and `test/skills.test.js`: one expectation each (a typed heading is a named value; "couldn't check" where nothing shows it). `src/main/teach/store.js`: a value may follow from two others.

## Logic tests
After the last change, all passed: `master-account` 7, `master` 20, `master-offer` 9, `master-safe` 6, `master-page` 8, `master-desk` 3, `skills` 17, `skills-parts` 23, `teaching-checkpoints` 12, `teaching-ui` 1, `main-voice` 9, `own` 5, `undo` 24, `safety-90-master` 5, `safety-90-late` 3, `journeys-90` 9, `routes` 3, `saved` 28, `agent` 28, `together` 9. The whole suite was last run before this second job: 7331 tests, 7283 passed; what failed fails the same way on 8.3.
