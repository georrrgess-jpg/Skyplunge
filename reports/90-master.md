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

**The first try is the fairest guess for a new job: about as often right as 8.3, but he hardly ever claims what is not so.** Both 100 % figures are for demonstrations the code has been mended against. First-try range: two measurements while the code was moving. The five failures were one demonstration (a file downloaded, then filed), where 8.3 got through.

The model in these runs is a script that gives a sensible answer, so calls and cost are counted, but its judgement is not tested. Questions to the user: 0.2–0.3 a run (8.3: 0.1 or fewer). Approvals before sending: 15 against 20, and 10 against 10.

The kinds: picture export, web picture, form from a sheet, order, renaming, filing, report from a template, notes, download, Windows setting, mails, expenses, statements, site visit, backup; unseen: repair ticket, paid invoice, quiet devices, project closing, contract papers, welcome mail, paper count, call log.

## Tried with real programs
On GitHub's Windows machine, `test/windows-master.js`, 22 checks, all passed on the last commit that changed the source, with no model call: Notepad with its Save dialog, File Explorer (rename one, rename all, filing), Paint (a copy as JPEG), and a small form of our own, renamed, resized, and with a notice on top. A password typed there is stored nowhere, and there is no picture of it. `windows-skills` (old taught jobs) passed too.

Two earlier runs failed (4 checks, then 1) and led to fixes. Logic tests: see the end.

## Not tried
- Real Excel, Word or Outlook, and so filling rows over COM. Real web pages in a real browser. Photoshop and the like.
- What the real model answers. A slow PC. A real Windows in another language (only renamed buttons).
- The page has been tested in Chromium with pretend and with the real handlers, not looked at in the app on Windows.

## Open points
- `risk.js` takes "Format" for risky and asks "Click “Format”?" for no reason. Left alone, as it belongs to everybody.
- When a program is slow to say what is in a box, a step can be learned as "type what belongs here", and that step costs a call each time.
- Jobs with checkpoints or made by "how" keep the old path and get no stages or grade.
- A second file in a job stays the shown one unless the user says that it changes.
- Turning a switch in Windows Settings has no proof of its own beyond the switch.

## Changes outside my own files
- `src/main/agent.js`: a followed route can bring its own ending, a "no" ends it, and "done" is checked with the job first (15 lines).
- `src/main/parts/undo.js`: one line, so that jobs beside the mouse can be undone too.
- `src/main/packs/skills.js`: the lines for the model about stages.
- `.github/workflows/windows.yml`: `windows-master` in the list.
- `test/teaching-checkpoints.test.js`: one expectation; a typed heading is a named value now.

## Logic tests
The whole suite on Node 22 in a Linux container, on the last source: 7331 tests, 7283 passed, 23 failed, 20 cancelled. The files concerned (`detective-answers`, `proof-live`, `proof-worker-lifetime`, `self`) end the same way there on 8.3 without this work, run one by one. New: `master` (20), `master-safe` (6), `master-page` (7), `master-desk` (3).
