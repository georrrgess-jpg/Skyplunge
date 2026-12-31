# Bob 9.0, stream `master`: watch and master

Branch `claude/bob90-master`. Show Bob something once in any program, and he can do it again with other files, names and numbers.

## What a user notices
- After the showing he says in two sentences what he understood ("put “contract.pdf” into Documents/“Miller” … File and Folder are different each time"), with at most one question. Detours, slips and corrections are left out.
- Many jobs no longer move the mouse: files are filed, renamed, copied, packed and pictures exported straight on the disk, while the user does something else. Where that is not possible he does it as shown, finds buttons that have moved or have another name, and closes a notice that is in the way. Only a stage that still fails goes to the model.
- "Done" is said only when it looks done: the file is there, the word appeared, the content changed. Otherwise he says what is missing. This also holds when the model claims to be done.
- The first run is a rehearsal: he stops before anything that sends, buys, deletes or overwrites. "No" ends the job at once.
- Learned, practised, mastered: a skill rises with good runs and falls after a bad one, and the page shows it.
- The page "Taught jobs": a recipe with small pictures, values as fields, how sure he is, try-out, history, share as a file, take one in (every step shown, never run without a yes).

## Sentences to try
"Watch me" … "that's it, call it invoice filing" · "do the thing with the invoices for all files in Downloads" · "the same for March" · "do my photo export but as PNG and 1200 wide" · "for every row in customers.csv" · "use PNG from now on for the web export" · "skip the last step" · "always ask me for the title" · "do the invoice thing and then the folder backup"

## Numbers: 8.3 before, this branch after
On pretend windows (`node test/master-bench.js`, `--set unseen`, `--root FOLDER` for another version). Each demonstration is run five times: the same, other values, renamed and moved buttons, another window size, a surprise in between. A call counts as 1.8 s.

| | right | wrongly "done" | mean s | calls | cent |
|---|---|---|---|---|---|
| 16 demonstrations I built with, 8.3 | 69/80 | 11 | 3.9 | 1.1 | 0.83 |
| the same, now | 80/80 | 0 | 0.7 | 0.0 | 0.03 |
| 8 written later by somebody who did not fix the code, 8.3 | 33/40 | 7 | 3.5 | 1.0 | 0.73 |
| the same, now, **first try** | 34–35/40 | 0–1 | 1.8–2.3 | 0.2 | 0.16–0.18 |
| the same, now, after mending what they showed | 40/40 | 0 | 1.9 | 0.2 | 0.17 |

**These 100 % figures hold only for demonstrations that the code has been mended against.** The honest measure is this:
**New demonstrations, written by somebody else who had not seen the code.** Two sets of ten, five runs each (`--set blind`, `--set blind2`):

| | first try | wrongly "done" | after mending |
|---|---|---|---|
| first ten | **23/50** | 27 | 49/50 |
| second ten, after mending the first | **37/50** | 8 | 49/50 |

**For a job nobody has tried, expect about three in four, and now and then a "done" that is not so.** What the first ten showed: a word shared by two values, sheets filled with the arrow keys, copied folders, templates, values taken back. The run still wrong in each set has a notice that opens while the scripted model types blindly.

## The model's part, with a small and cheap model
Fresh helpers got the requests just as Bob sends them, and nothing else; their answers went through the real code. Three sentences for each job, as people talk ("next reading club is on April 15th 2027 and we're reading A Long Road").

| | right at the first or second answer |
|---|---|
| first ten, after three rounds of bettering the request | 29/30 |
| second ten, **never seen before** | **18/30**, 8 wrongly "done" |
| the same second ten, after two rounds of mending | 26/30, 4 wrongly "done" |
| those same answers, replayed after the last mend | **28/30**, 2 wrongly "done" |

**So nine in ten is reached on both sets, but only after mending; a sentence that nobody has tried came right in 18 of 30.** The last step was not asked afresh. On the first set the model also did 9 of 10 jobs by itself with Bob's own ways shut. Both sets of answers are kept and replayed by `master-offer.test.js`.

What it misreads: it asks "shall I" for no reason, asks for values nobody mentioned, does not know which line of a list is meant, writes a line about the text in place of the text. Which job is meant and dates are nearly always right. Bob's own part of the 12 misses: a copy made twice when the PC was busy, "opening at 9:00" typed as the time, "low priority" taken as the subject, a list that lost its lines, a book's name in the middle of a sentence that he did not offer, and **a mail that went out two or three times**, because his own check doubted it afterwards. These are mended: nothing is sent, bought or deleted twice for one request. Still wrong: "half past nine the next morning" typed as the time, and one sentence that another part of Bob answers with "Sure."

## Tried with real programs, on GitHub's Windows machine, with no model call
- `test/windows-master.js`, 22 checks, on the last source once all passed and once 20 (capitals, see Open points): Notepad, File Explorer, Paint, a small form of our own, a password that is stored nowhere. `windows-skills` passed.
- `test/windows-master-more.js`, 22 checks, all passed in four runs in a row, two of them on the last source: an order form in Edge with other values in a smaller window, with a dialog and with a banner in between; a sheet in LibreOffice Calc saved under another name; every picture of another folder renamed. Sending, deleting and overwriting stop first: a "no" left everything, a "yes" did it.
- **Overwriting failed at first, and Bob was at fault, not the script:** his bar and what hangs below it took the click that was meant for the file. While somebody shows him a job, only the bar itself takes the mouse now.
- Found there and mended: a drop-down in Edge was not learned, and Bob still said "done"; an http page on this PC was learned as https. The drop-down passed in three runs since, after failing in one with the same source.
- The page: jobs are now cards with a picture and a pill ("3 of 5"), like the Studio page; colours tell taught, doubtful and mastered. Pictures: `docs/90/master/`.

## Not tried
- Real Excel, Word or Outlook, and so filling rows over COM. Pages of the real web. Photoshop and the like.
- What Bob's real model answers (only a small stand-in). A real Windows in another language (only renamed buttons).
- The page has been tested in Chromium with pretend and with the real handlers, not looked at in the app on Windows.

## Open points
- **Capitals on a busy PC:** now and then he notes "the roof" or "ROof" where "The roof" and "Roof" were typed, as he seems to look at Shift too late. The file itself was right. Seen in 2 of the last 9 Windows runs of the two scripts; the next thing to mend, in the watching of keys.
- A notice that opens while he types can swallow what he types; once in some runs he still says "done" (weekly figures, supply mail).
- His card can still hide a file from sight while he watches, though clicks go through.
- Where a job leaves nothing to check, he says "done" on trust.
- `windows-master.js` and the first run of `windows-master-more.js` let Bob's voice knock at api.openai.com with a made-up key, which was refused. Both now end on the PC itself; other Windows scripts may still do it.
- Jobs with checkpoints or made by "how" get no stages or grade. A second file in a job stays the shown one. Calc cells get poor names.

## Changes outside my own files
- `src/main/main.js`: 3 lines, so that clicks reach what lies below his card during a lesson; a test in `test/main-voice.test.js`.
- `src/main/session.js`: 2 lines, the note about taught jobs before a sentence goes to the model.
- `src/main/agent.js`: a followed route can bring its own ending, a "no" ends it, and "done" is checked with the job first (15 lines).
- `src/main/parts/undo.js`: one line, so that jobs beside the mouse can be undone too. `src/main/packs/skills.js`: the lines for the model about stages.
- `.github/workflows/windows.yml`: the two scripts in the list, LibreOffice and an address on the PC in place of OpenAI's for the second.
- `test/teaching-checkpoints.test.js`: one expectation; a typed heading is a named value now.

## Logic tests
After the last change, all passed: `master` 20, `master-offer` 9, `master-safe` 6, `master-page` 8, `master-desk` 3, `skills` 17, `skills-parts` 23, `teaching-checkpoints` 12, `teaching-ui` 1, `main-voice` 9, `own` 5, `undo` 24, `safety-90-master` 5, `safety-90-late` 3, `journeys-90` 9, `routes` 3, `saved` 28, `agent` 28, `together` 9. The whole suite was last run before this second job: 7331 tests, 7283 passed; what failed fails the same way on 8.3.
