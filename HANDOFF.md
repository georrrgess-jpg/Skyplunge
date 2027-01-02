# Preferences and handoffs

What the next session needs to know that the code does not say. The rules are in [CLAUDE.md](CLAUDE.md); read them first. This file is public: no keys, names, addresses or chat text.

It is only as true as its last push. Check it against `git log` and the open branches, and correct what is out of date.

## Preferences

How the owner wants this project worked on:

- Look at what is there before changing it, and keep what exists: content, conventions, behaviour.
- Ask when something is truly unclear or risky. Otherwise decide, and say what was decided.
- Keep progress updates short and in plain words. No code in them.
- Report honestly: what was tested, what was not, what is still weak.
- Do not overextend. Save finished pieces as you go, so that nothing is lost when usage runs out in the middle.
- Speed is welcome, but not by skipping tests.
- Backups stay local. Do not push snapshots or unfinished branches. A pushed branch is for work that others need to see, a claim or a handoff.
- Publish only after a yes for that version, then give the direct download link.
- Bob as the dot keeps his look.

If "backups stay local" and "push so that others can see it" pull in different directions, push only the claim or the handoff text, and ask before pushing unfinished code.

## State

| | |
| --- | --- |
| Published version | 9.2.0, from commit `ea262107` (Windows run 52995194310, 66 of 66, one job repeated) |
| Version in this checkout | 10.0.0, not published: that needs the owner's yes |
| Shared branch | `claude/dazzling-ritchie-sf1bvx` (also the default branch) |
| Download | <https://github.com/georrrgess-jpg/skyplunge/releases/latest/download/Bob-Setup.exe> |

### Changes in 10.0.0

The plan is [docs/100/PLAN.md](docs/100/PLAN.md), the designs lie beside it, the streams' reports are `reports/100-*.md`, and [reports/100-measured.md](reports/100-measured.md) compares it with 9.2.

- **Goals** (`src/main/goals`, `parts/goals.js`): a large aim becomes a plan with days, a price and a limit. Bob does his part of it and mends the plan when something changes.
- **Carry over** (`src/main/carry-over`, `parts/carry-over.js`): values go from one place (a mail, a PDF, a page) to another (a sheet, a form) after one card that shows what goes where. They are read back, and can be taken out again.
- **Wording** (`src/main/manner`, `parts/manner.js`, `packs/manner.js`, `src/main/text/ways.js` and `compare.js`): level, dialect and strength for rewriting and for live typing. Facts are compared word by word before a text is offered. The line that it is there to be watched, and not to deceive, stays; nothing promises anything about detectors.
- **Several things at once.** `src/main/crew/whose.js`, `remarks.js`, `unfold.js`, `to-whom.js` and `talk/wishes.js`, `halves.js`, `reason.js` decide which job a remark is for, what waits for what, and whether he was meant at all. A change there goes through `test/midway-rig.js` and `test/routes*.test.js`; two patterns that each look right have often taken a sentence from one another.
- **Done only when it is so.** `src/main/unsaved.js` and the second look catch a form that was filled in and never saved. Money is asked about once more when the yes was shouted or came too early.
- **Motion.** `test/motion-film*.js` film every change of the bar, cards and window picture by picture and fail on a jump or a pop. `node test/motion-film.js <folder>` writes the pictures.
- **Clock of the tests.** `test/daytime.js`: each test believes it is a Tuesday in September, ten in the morning.
- The browser extension stays at 9.0.0.

### Changes in 9.2.0

- **Endings.** `src/main/crew/endings.js` decides whether the end of a background job is worth a word. By default (`ends: 'answers'`) only answers in words, jobs they asked to be told about and troubles that only they can put right are spoken; the rest, failures too, ends quietly and stands in the Workshop. A job with `mark: { answers: true }` (commits, test runs) always tells how it went, and so does one that may have left a step half done. `'all'` is the old way, `'none'` leaves only what needs them. Tests of the wording take `ends: 'all'` (`test/crew-rig.js`, `journeys-rig.js`, `made-world.js`).
- **The list under the bar** never holds what is over (`OVER` in `src/renderer/island.js`, `joined` in `deck-logic.js`). In the Workshop it lies in a closed fold (`.cw-over`), except for a draft that waits for their last press.
- **A step beyond the wish.** One line in `COMMON` of `craft/maker.js` for all makers, `packs/beyond.js` for work by hand, and `src/main/finish.js`, which sends Bob back once when a thing made by hand in Blender has no colour. `critic/measures/model.js` calls bare or all-grey models a grave fault, unless they are pale by nature or by wish (`PALE`).
- **Fruit** is in `craft/blender/bob/fruit.py`; a plain wish for one is made without the model (`workshop.js`). `test/blender-workshop.py` checks it in a real Blender.
- With Blender in front, “make a …” goes to the maker with the live window (`inBlender` in `parts/craft.js`). Plain bodies such as a cube and changes to what is open stay with the hands.
- The browser extension stays at 9.0.0.

### Changes in 9.1.0

See [taught jobs, Blender and music editors](reports/90-goals-and-editors.md) for the new checks, examples and limitations. The browser extension stays at 9.0.0.

### Changes in 9.0.0

[BOB-9.0-REVIEW.md](BOB-9.0-REVIEW.md) says what is new, what was measured, what was not tried and what is left to the owner. The reports of the streams are in `reports/90-*.md`; the plan they shared is [BOB-9.0-PLAN.md](BOB-9.0-PLAN.md). What the next session should know:

**State**
- Published on 2026-12-31 UTC. The shared branch holds all of it; the streams' branches (`claude/bob90-<name>`) and `claude/bob90-join` are merged into it. Whether a branch still has something of its own: `git log origin/claude/dazzling-ritchie-sf1bvx..origin/claude/bob90-<name>`.
- Nothing was tried with a real key, account or model of Bob's, nor by a person. The ten things to try first are in the review.

**How the new parts hang together**
- **Tools.** Each file in `src/main/craft/tools/` makes one kind of thing and loads by itself. The head of `src/main/craft/index.js` is the contract, `craft/maker.js` the conversation (write, check, run, measure, look, better), `craft/shelf.js` what was made. `wants(text)` starts work without asking the model, so it has to be sure.
- **Whose wish is it?** `src/main/parts/crew.js` (`madeOf`, `allOne`) decides whether a sentence is one thing or several, before the tools hear it. “A presentation, 8 slides” was once taken for two; `test/how-many.test.js` and `test/study-who.test.js` watch over such cases. Try a new wish with all parts listening, not only with the tool's own `wants`.
- **Whole wishes.** `src/main/sense/covers.js` finds out whether a skill has read all of a sentence. A skill that hands a wish on unread says so with `heeds: 'all'`, `'limits'` or `'words'`, or it no longer gets sentences with several parts.
- **Is he meant?** `src/main/talk/for-him.js` with `parts/ears.js`. `src/main/addressed-weights.json` is made by `test/addressed-train.js`; do not edit it by hand.
- **Critic.** One file for each kind in `src/main/critic/measures/`. Faults that the PC measures hold the score down whatever the model says.
- **Other AIs.** `src/main/aides`. `TERMS` in `tools.js` says which program Bob may start on whose account; it follows the makers' terms as of 30 December 2026. Read them again before you change it, and do not bring back reading answers off the page.
- **What runs code.** `craft/run.js` starts programs without a shell and without Bob's secrets. The guards for Python (`craft/program/python.js`, the notebooks, `craft/blender/guard.py`) are lists of what is allowed, not a sandbox. A new way in belongs into `test/safety-90*.test.js` first.

**What to look at**
- Bob starts Claude Code only when the switch `claudeCode` is on. It is off at first (`CLAUDE_CODE_AT_FIRST` in `src/main/aides/terms.js`, beside the makers' terms). Whether the terms allow it in a published version is the owner's to settle.
- The browser extension is 9.0.0 and has to be reloaded.
- How the last Windows runs went stands at the end of the review. The whole logic suite was green in that run.
- “What's new” used to leave out whatever stands on a page inside another one, such as the Studio. `home.js` hands every page the names of all pages now (`pages`); don't read them off the list at the side.
- `reports/90-first-quarter.md` and `90-review.md` list what is known and not mended, worst first.
- The briefs were shortened late (`90-costs.md`) and nobody has tried them with Bob's own model: one job for each tool with a real key before publishing.
- `risk.js` asks about a click on “Format” for no reason, and refuses boxes with “card” in their name. Left alone on purpose, as the file belongs to all.

**Running things**
- One real program on Windows: `programs.yml` with `inputs[only]=<name>`; `test/programs/<name>.ps1` installs, `<name>.js` tests. One of Bob's own scripts: `windows.yml` with `inputs[only]=["windows-…"]`.
- All 13 tools in the real Bob: `test/windows-craft.js`, from the source and out of the packed archive.
- What small models really answer to Bob's requests is kept in `test/blind/<tool>/`; `test/blind/run.js` runs a new round.
- Before and after: `node test/<name>-bench.js [folder of an older Bob]` for `link`, `meaning`, `master`, `addressed`, `turns`, `ears`; `together-bench` and `critic-bench` need no older folder.
- Under Node 22, `detective*` and `proof-*` fail because of the machine, not the code. Use the Node that Bob brings, or look at the run on GitHub.

### Changes in 8.3.0

[BOB-8.3-REVIEW.md](BOB-8.3-REVIEW.md) lists all of it: what was mended, which claims of the audit did not hold, what is left and what has to be tried on a real PC. What the next session should know:

- Patterns for speech, files and websites: one with a repeat inside a repeat can stand still for minutes. `src/main/linear.js` runs the simple ones without that, and `test/freeze.test.js` holds the known cases.
- Threads that call Windows are never ended from outside. They register with `known()` in `src/main/leave.js` and end by themselves; Bob waits up to 1.5 s for them when he closes.
- What is said during a job belongs to that job (`During.job`), or to none if it has been stopped. A late answer of the model must not reach the next job.
- A switch that sends, keeps or hears more asks first, also by voice. A Windows script answers with `talk.submit('yes', { during: agent.approval })`, as the app does.
- Every skill has a place of its own in the line (`order`); `test/routes.test.js` fails when two are equal.
- `arrange` in the model's commands is for windows only. What Bob made himself is moved with `place`.
- The ring's window is only made at the start for people who have used or set up the ring.
- “Explain this right here” reads the page every 0.5 to 1 s and looks cheaply every 32 ms. A test has to call `tick` again and again.
- An approval for flight checks from 8.2 covers the departure day only, until they agree to more (`trips`, the wording is saved with each trip).

### Changes in 8.2.0

See [the local review](BOB-8.2-REVIEW.md) and [Windows measurement notes](test/rest/README.md) before comparing memory figures. Use private working set for the Task Manager comparison. Ordinary working sets can count shared pages several times.

- Everyday contains PC Doctor and Trip Keeper. Documents contains Number Detective. Their page handlers load the readers when needed. Each tool can forget its saved items.
- PC Doctor uses controlled crash examples for evaluation. Do not infer real-world root-cause accuracy. Keep actual dumps closed and use the read-only collectors only after an appropriate request or approved watch.
- Travel mail is opt-in. Check a real airline result page and mailbox with permission before treating the travel watch as validated. The optional Google and Microsoft registrations are still required.
- New window fitting uses a verified foreground window and the current monitor. Keep the skip checks for ambiguous or snapped windows. The existing Browser link remains at 8.1.
- For CI, build the prior and current Windows installers, then use the five-run comparison in [the gate](test/rest/gate.js). The installer is unsigned.

### Changes in 8.1.0 (published with 8.2.0)

Read the [8.1 preview report](BOB-8.1-REVIEW.md) for the paired benchmarks, Windows checks and limitations. The [registration guide](GOOGLE-MICROSOFT-SETUP.md) covers two Google desktop clients and one Microsoft registration. IDs stay blank in source. No live accounts were used.

- Reload Browser link 8.1 for the two new operations in `browser-extension/session.js`. Tab comparison reads only selected sources and never buys. Approval for closing tabs is tied to their window and document identities.
- `src/main/parts/here.js` owns the temporary lesson, keys and overlay. A re-read can be slow. Hide stale geometry and retain the local identity checks. The optional Windows tests are in `test/here-live.js` and the Electron smoke test is in `test/windows-here.js`.
- Map layout and staging are local. The exact command “do it for real” sends a frozen plan through Review and History. Group names from a model must never supply a destination path.
- The Drive editor is a separate interactive account. Keep local file search offline until a deliberate Drive request. Subscribed calendars and app passwords remain available.

### Changes in 8.0.0

Use the [quick tour](README.md#bob-80). What a newcomer to the code should know:

- **PDFs.** `src/main/library/pdf.js` is the one opener for reading, `pdf-lines.js` says where letters stand, `src/main/pdf/open.js` opens and saves for changing and keeps passwords and what the owner has forbidden. Blacking out reads its own copy again; keep that check when you change `src/main/pdf/erase.js`.
- **Files and orders.** `ctx.parts.pdf.sign(file)` and `right-click/deeds.js` do what the right-click menu offers. `windows-menu/uninstall.nsh` is made by `windows-menu/build.js`.
- **Orders by voice.** The new parts share numbers with old ones (7.08, 7.11, 7.12, 7.13, 7.2). `test/corpus/parts.js` holds what must not be taken by a neighbor.
- **One hook.** Templates and the proofreader use the keyboard hook of `src/main/writing`. The ring has a hook of its own only for a side button of the mouse, and only when that is chosen.
- **Times.** `src/main/crew/pace.js` is the only store. He says a time only when asked.
- **Command windows.** `src/main/shells.js` is the one list of what counts as one. Nothing out of a video is typed into them.
- **Templates.** What the model picks is shown on a card before it goes in; a mark or a spoken order goes in at once. Looking out for texts that come again is off until they say yes. The page asks once, with the first template.
- **Decimal commas.** `commaOf` and `commasOf` in `src/main/toolkit/sheets.js` decide for each column. What can be read in two ways stays text.
- **The extension** is 8.0.0 with one more permission, `contextMenus`. People have to reload it.
- At rest he needs about 90 MB more than 7.0, nearly all of it the ring's window, which has to be ready before the keys are pressed. His start takes about 0.15 seconds longer.

### Changes in 7.0.0

Use the [quick tour](README.md#bob-70). What a newcomer to the code should know:

- **Settings by voice.** One catalogue in `src/main/self/catalogue.js` holds every setting that Bob may change himself, `words.js` the words for it, `understand.js` the grammar. A new setting needs an entry there and a line in `test/self-switches.test.js`, or that test fails.
- **Asking while he works.** `src/main/parts/threads.js` answers next to a running job and never touches its mouse, keyboard or windows. The deck (`src/renderer/deck*.js`) shows all threads.
- **Noticing the screen.** `src/main/notice` hears window events from Windows and looks slowly by itself when they fail. Waits in the agent end as soon as what was waited for is there.
- **The right field and tab.** `src/main/meant-field.js` holds down which field is meant before the first letter; `src/main/typing.js` stops when the cursor goes elsewhere. Closing a tab checks which one it is, at the last moment (`src/main/desk/sure-tabs.js`).
- **Browser link.** `src/main/browser-link/flow.js` and `driver.js` install the extension after one question, `checkup.js` finds what is wrong later. All sites is a permission the browser asks for by itself. Banking, payment, health, password, government and sign-in pages stay out. Bob touches no policy and no profile file.
- **Bob on the desktop.** `src/main/play` and `parts/play.js`: only a screen that is really shared, or something in full screen, keeps him in.
- **Pictures and 3D.** Scenes hold holograms (`src/main/explain`), ready models are in `src/main/holo/ready`, build plans in `src/main/buildplan`, boards of free photos with their credits in `src/main/refs`. `src/main/parts/visual.js` decides which of them a wish like "help me picture this" gets.
- The page list changed names. `test/page-names.test.js` holds the old names, which still work by voice.

### Changes in 6.4.0

Use the [quick tour](README.md#bob-64-preview) and [verification notes](BOB-6.4-REVIEW.md). The unsigned desktop build is local to `dist/preview-6.4.0`. The published extension is unchanged at 6.3. Production Windows PNG launches now use a separate utility process and a monitored Paint handoff. The optional live test opens actual Paint windows, so run it on an idle test desktop with the owner's permission. It stays out of default tests.

The other changes cover direct menu paths, approval and replay protection, quoted commands, ordered research, spoken page counts and corrected times in clean dictation. The local illustrated film and editable project are separate deliverables in `out/Bob-Film`. Keep them out of the installer. No release, installation or push was requested.

### Changes in 6.3.0

Read the [quick tour](README.md#bob-63-preview) and [verification notes](BOB-6.3-REVIEW.md). Keep the application branch local. The authorized publication was limited to the nine files of [Bob for Browser](https://github.com/georrrgess-jpg/Skyplunge/tree/bob-browser-source), an independent history starting at `896a102`. Keep future updates to that branch free of app history, generated binaries and credentials.

The two document tools use a shared copy-only Word revision writer. Comparison reads selected files, optional matching library candidates or a chosen mail conversation. Long documents uses local maps and separate paid chapter work with checkpoints. Program guides can read unfamiliar controls during a direct job. Only a deliberate tour can explore. Keep local calendar availability distinct from connected calendar queries.

Build with `npm run dist` to include the two browser bundles and Windows native messaging relay. Setup stays opt-in per browser. Keep the publisher in `src/main/assist-access/publisher.js` empty. The separate [accessibility helper](accessibility/README.md) needs authorized signing, a further release review and isolated Windows testing. Never include its check builds in the desktop installer.

### Changes in 6.2.0

The Windows preview corresponds to `ea9c7d4`. Use the [quick tour](README.md#bob-62-preview) and [verification notes](BOB-6.2-REVIEW.md). The current local unsigned installer and SHA-256 are in `dist/preview-6.2.0`. The sibling folders with commit suffixes hold earlier test builds. Nothing installed, pushed, dispatched to CI or published.

Calendar writes local encrypted entries. Connected calendar events and scheduled tasks are optional read-only overlays. “Pick a movie” restores Home and opens the animated picker. Keep the provider and child checks at both discovery and opening. Only routine Bob completion notices are deferred. Household memory needs an explicit yes.

The ordinary scribe still owns word-for-word dictation. Clean dictation and its exact range checks live under `src/main/writing`. Suggestion sessions begin only after a direct “Help me while I write” request. Do not turn a saved app list into automatic startup. The editor context, keyboard hooks, privacy checks and late-response checks must move together. The review explains the speech evaluation limits and the live checks still needed.

### Changes in 6.1.0

The code and tests are in `261cf7c`. Start with the [6.1 examples](README.md#bob-61-preview) and [verification notes](BOB-6.1-REVIEW.md). The local unsigned installer and checksum are in `dist/preview-6.1.0`. No installation, push, CI dispatch or publication.

Reading light uses the foreground window guards and the trusted typing handoff from Translation. Keep the control and text routes distinct. Home guides resolve known labels in the renderer. Visual lessons are a Study tab, with direct voice commands and private, unscheduled deck review. The Aurora frame receives only activity names and step numbers. Desktop tricks use the existing visit checks. The new appearance choices live under Personalize.

### Changes in 6.0.0

Start with the [6.0 examples](README.md#bob-60-preview) and [verification notes](BOB-6.0-REVIEW.md). **Ctrl+K** offers local calculation, file and tool search, and editable drafts. Selected lists can be cleaned locally with a preview. Keep replacement limited to a verified editable Notepad selection. Dinner planner previews a swap or a faster dish before replacing a meal.

Keep the foreground, field and approval checks together for Run and Windows Search. Recheck the owner, row and point before pressing a repeated control. Stop must prevent later steps from running. Scheduled local shortcuts retain their spending restriction even across restarts. Session Saver lasts until rest and leaves saved preferences alone. See the review for the limits of local cost estimates.

### Changes in 5.0.0

Try [the 5.0 examples and cost workflow](README.md#bob-50-preview). The [review notes](BOB-5.0-REVIEW.md) connect defects to tests and remaining Windows checks. Keep the focused-field and Run checks together with the numbered, grid and pointer paths. A command or label read from the screen must stay out of paid speech and live conversation. A refused action or an unfinished drawing must hold dependent jobs.

New drawings for Paint go into a new PNG under Pictures/Bob. The user owns these files and can remove them in Explorer. Explicit mouse, existing-canvas and no-save instructions still use live drawing. A simulated launch cannot establish whether the reported native crash is gone on a particular PC. Confirm the actual file in Paint before calling this resolved.

### Changes in 4.8.0

Desktop tools opens existing Home pages in an optional side panel. The desktop widget is opt-in. It stores tool IDs and window preferences. Keep form data, examples, editions and grocery items inside their protected pages. The widget never grants permission to take a picture, submit a form, send mail or run a batch. The named launch commands and guide steps are in `src/main/daily/desktop.js` and `src/main/daily/guide.js`. The main controller is `src/main/parts/quick.js`. Session uses `desktopCommand` for these requests and keeps its existing `quick` method for conversational replies.

Run `node --require ./test/own-home.js --test test/desktop-tools.test.js test/desktop-ui.js test/tool-widget.test.js test/paper-panel.test.js test/dinner-panel.test.js` with Chromium available. Run `node test/assistants-electron.js` and repeat with `--packaged` after building. The hidden Electron check uses a disposable profile, fixture news and a simulated speaker. Also check a real microphone, Windows narration, the widget across multiple monitors and edge docking with display scaling before distribution.

### Changes in 4.7.0

Everyday adds Dinner planner, Morning paper and Finish it. See README → Everyday for limits and commands. The main parts register automatically. Shared helpers are in `src/main/daily`. The planner and the paper use separate encrypted records. The pattern engine keeps examples in memory and runs reviewed batches through `src/main/routines.js`. Never run the live folder tests against personal files. The included regression suite creates its own files.

Use `node --test test/daily.test.js test/daily-ui.js` with a local Chromium installation and `node test/assistants-electron.js --packaged` after a Windows build. The 60 hand-authored regression jobs give 47 uniquely correct continuations, 11 with the intended continuation among the choices, one stop and one unsupported transformation after two examples. These jobs informed development. They are not a blind estimate of user success. Check real provider delivery, site permissions and writing quality before release. The grocery checker is a planning aid and does not verify package contents or cross-contact.

### Changes in 4.6.0

Includes the 4.5 work below. Personalize opens from the header and Settings → Look. The editor previews preferences locally. Apply writes the changed appearance keys through the existing settings channel. The optional styleKit contains only visual choices and tool IDs. Reset in the editor restores defaults on Apply. Start follows the current plan and the toolbar has optional automatic pinning. Bob’s overlay shares its pointer drawing with the editor and a click cancels any unfinished glide.

Run the offline menu checks in README → Develop. Check pointer placement on live high-DPI and mixed-scale displays before release.

### Changes in 4.5.0

Includes 4.3 and 4.4 below. Start groups the new tools, the bar marks completed work and local commands can use the site from the previous request. Voice routing checks who was addressed and carries the original source of a direct request through to the feature. Keep scheduled work, suggestions, rewritten commands and recalled text out of the direct path.

- Paperwork keeps a fixed set of user-entered details in the Windows encrypted vault. The card is separate from ordinary memory. A private page owns the form and single-use review tokens. Only reviewed labels can go to the model. Saved PDFs have readable answers. Web filling uses accessible, initially empty controls and can trigger a site's own input handlers. Signing, declarations and submission belong to the user.
- Scam guard starts off. Automatic checks stay on the PC. A domain registration lookup and a model review have separate destination and payload previews. Read [the archived password-page benchmark](test/guard-benchmark.md) before drawing conclusions. The reserved sample had 63 missed phishing pages out of 200 and no alerts on 200 legitimate pages. It covers neither mail nor download prompts.
- Translate window uses Windows OCR and checks the foreground again before sending new text. The in-memory cache and rolling minute of charges belong to translation. Check unusual app layouts, private fields, scaling and language packs on Windows.
- Game sidekick uses one requested window picture for a visual question. A separate topmost window shows clues in borderless solo play. Competitive detection relies on visible signals and game recognition. Check mixed-mode games before release. No game process memory or injected input is needed.
- Desktop play starts only on a direct invitation. The idle benchmark runs a hidden Electron window and simulated desktop. Test on a live desktop with full-screen apps, meeting tools, screen sharing, reduced motion and multiple displays before making performance or coverage claims.

Use the isolated checks under Develop in the README. Live provider responses, actual websites and mail accounts, and real games still need field testing.

### Changes in 4.4.0

Includes the local 4.3 work below. The resting face, listening expressions, toolbar shortcuts, pinned progress, UI targeting, guarded skill rehearsal and long-job recovery have changed.

Evidence tables reads user-selected documents in workers and saves rows after each file. A saved comparison contains local paths and short quotes. Files with only scanned images need a text copy. The optional model step sends one previewed packet per approval. Tests use synthetic documents, a simulated file chooser and scripted model replies. Check the live Windows chooser, real-world layouts, speech and model accuracy before a release.

### Changes in 4.3.0

Home, the toolbar and tasks have new layouts. Session spending stays in Home and Settings. See the README for Camera, Show me first, workspace cleanup and repeat protection. The changes also cover parallel jobs, screen controls and Paint.

The camera test uses a synthetic device and the UI checks use fixtures. Before release, check a physical camera, a live model response, real Paint under load, multi-monitor cleanup and user takeover on Windows. A mock Paint stall reproduces the repeated work pattern. There is no crash dump identifying the cause of the original crash.

Known weak spots, open to anyone:

- What the real model answers is untested; every test has scripted replies.
- A few Windows scripts sometimes fail by chance on GitHub's machines. `windows-share` ("without losing a letter") prints since 4.2 where a letter went wrong: look at that before calling it chance.
- Arranging Bob's things in unusual words often still goes to the model. Of 40 sentences that nobody had tuned for, 31 were understood at once.
- `main.js` has no catch around the whole start.
- The spare copy of the key is only written at the second start.

## Claims

Who works where right now. A request to others, not a lock. Only seen once it is pushed. Take your line out when you are done.

| Area (paths) | Branch | What for | Since (UTC) | Until (UTC) |
| --- | --- | --- | --- | --- |
| none | | | | |

## Handoffs

The newest first. Keep about ten; older ones are in the Git history. Copy this:

```
### YYYY-MM-DD, topic
- Branch and last commit:
- Done:
- Not done:
- Tested (what, where, result):
- Not checked:
- Watch out for:
- Next step:
```

### 2027-01-02, Bob 10.0.0 is ready and not published

- Branch and last commit: the shared one. All streams are joined; nothing of them lies elsewhere.
- Done: what “Changes in 10.0.0” above lists.
- Tested: three examiners put 405 fresh sentences to 9.2 and to this version, side by side. Every place where this one did worse was mended and has a test; 94 came out better. What both versions still do poorly stands below. The logic suite ran with Node 24. The Windows run has to be one of the very commit that is published: see the last run of “Windows” on the shared branch.
- Not checked: anything with a real key, so neither what the real model answers nor whether its second look really notices a false “done”. Nobody has used it on a PC of their own.
- Left, worst first: a second sentence behind a reminder can end up in the reminder (“Remind me at 4 to ring back. Write a mail to the school.”); a time in the middle of two joined to-dos is not read; “yes please, and close Word when you’re done” is not taken for a yes (nothing is sent); “the first of every April” is not read as yearly; short follow-ups to advice go to the hands with a picture, which costs more than it has to.
- Next step: the owner's yes, then “Publishing” in CLAUDE.md.

### 2026-12-31, Bob 9.2.0 is published

- Branch and last commit: the shared one. The code is that of `ea262107`; what came after changes one interface test and these notes.
- Done: what “Changes in 9.2.0” above lists.
- Tested: Windows run 52995194310 on `ea262107`, 66 of 66. `windows-share` passed only when repeated: on the first machine a “System Properties” window of Windows stood open, which may have taken the focus. Real Blender 5.3 on Windows: run 52992896635 on `71b4f3cb`, with the fruit; after it one line of the brief changed. The logic and interface tests ran in a container; there the files of Number Detective and two of `proof-*` need a newer SQLite and fail in 9.1.0 too (seen for `detective-ui`).
- Not checked: anything with a real key, so also whether the model really goes a step beyond in music, slides and films. The live Blender window on a user's PC.
- Published after the owner's yes with release run 52998399039. The public download was compared with GitHub: 141,801,227 bytes, SHA-256 `b779be0288702f397b2d25156e6848f0d157e775f12e6f6f08d307c3b4e06806`. Not installed on a PC of a user.

### 2026-12-31, Bob 9.1.0 is published

- [Windows run 52900145532](https://github.com/georrrgess-jpg/Skyplunge/actions/runs/52900145532) passed on `c82c5c0d`. Chrome startup, the Workshop preview and timing checks, and the quicker.json test passed on retry without changes.
- [Release run 52902575136](https://github.com/georrrgess-jpg/Skyplunge/actions/runs/52902575136) published that installer. The public download matched GitHub at 141,789,415 bytes with SHA-256 `a440f715624004a7436856c0e6895244bdc7d8489c727bd0d2ad14b664681673`.
- [Checks, examples and limitations](reports/90-goals-and-editors.md) cover the replay results, Blender assemblies, local menu directions and music handoffs.
- Previously learned incorrect file choices may require a fresh demonstration. Live music editor imports and Windows menu interaction remain to be checked on installed apps.

### 2026-12-31, Bob 9.0.0 is published

- Branch: the shared one. Sixteen streams worked on branches of their own (`claude/bob90-<name>`), all merged.
- Done: what [the review](BOB-9.0-REVIEW.md) lists, with numbers, decisions, known faults and what to try first.
- Tested: Windows run 52883732194 on `11167328`, 66 of 66, four of them only when repeated; see “Tests on Windows” at the end of the review. A release takes that run and that commit; later commits change only notes.
- Not checked: anything with a real key, account or model of Bob's, a microphone, a graphics card, or the real Photoshop, FL Studio, Ableton Live, BandLab, DaVinci Resolve, Canva, Tinkercad and Google pages.
- Watch out for: two switches with a price or a risk, Critic mode (on) and Claude Code (off at first).
- Published after the owner's yes from Windows run 52883732194. The installer of the latest release was downloaded: 141,778,759 bytes, and size and SHA-256 are what GitHub shows. Not installed on a PC of a user.
- `bob-browser-source` holds the extension 9.0.0 since then. What that builds is byte for byte what this source builds.
- `claude/bob90-probe` was only for finding a fault and must not be merged. It can go once the owner says so.
- Next step: what people report from real programs with a real key, then the points under “Known faults and limits” in the review. `windows-master` is the shakiest Windows script.

### 2026-12-30, Bob 8.3.0 is published

- Branch and last commit: `claude/busy-lovelace-ifr3ld`. Since the owner's yes the shared branch holds it, and `bob-browser-source` the extension 8.2.0. What that builds is byte for byte what this source builds.
- Done: the four phases of an audit of 8.2, about two hundred places. See [the review](BOB-8.3-REVIEW.md).
- Not done: the points under “Left for later” in the review, and the proposal for pages that overlap, which is for the owner to decide.
- Tested: Windows run 52799251875 on `5ad9b9e`, 62 of 62; `windows-music` only when repeated, since the sound on that machine stood still. With Node 24 on Linux 7,326 logic tests, 5 skipped, and 400 of 400 Home checks. Later commits change only notes. A release takes that run and that commit.
- Not checked: anything with a real key, account, mailbox or a second monitor; the list is in the review.
- Watch out for: Windows scripts that open Chrome (`windows-web`, `windows-brain`) or wait for a window of their own (`windows-skills`, `windows-write`, `windows-quicker`) fail now and then on a slow machine and pass when repeated.
- Published from Windows run 52799251875; size and SHA-256 of the download match what GitHub shows. Not installed on a real PC.
- Next step: a new update begins from the shared branch.

### 2026-12-29, Bob 8.2.0 is published

- Branch: `claude/release-8.2.0-c4e1`, released from `3d9cc6e` after the owner's yes. 8.1 was never published by itself, so its changes come with it. The claim is out.
- Done: the release. Only tests, texts and the workflow changed since the preview, nothing in `src`. The logic tests run on Node 24 now, as in Bob's Electron: SQLite in Node 22 cannot lock a query.
- Since 2026-12-30, after the owner's yes: the shared branch holds 8.2.0, and `bob-browser-source` the extension 8.1.0. What that builds is byte for byte what this source builds.
- Not done: Google and Microsoft sign-in needs registrations of the owner.
- Tested: Windows run 52637971510, 62 of 62. "the list of jobs carries how far one is" in `test/crew-large.test.js` only passed when repeated: the progress moved on by a millisecond between two readings. In the run before it (52634699410, the same `src`) `windows-music` (key refused in the middle of a check) and `windows-write` (the test's window came too late) failed and did not come back.
- Measured on GitHub's Windows against 8.0.0, five starts each: at rest 269 MB instead of 362 MB (private working set), start 1.83 s instead of 1.89 s, installer 0.1 % larger.
- The installer from the latest release was downloaded: 139,465,946 bytes, and size and SHA-256 are what GitHub shows.
- Not checked: eight hours at rest, real crashes, real airline mails and pages, answers of a real model, the installer on a PC of a user.
- Watch out for: when the cursor jumps while he types, a letter can still be lost or a sentence stand twice (`test/pen-race.test.js`). 8.0 failed 2 of 1,080 rounds and 8.2 3 of 720, so it is old and rare, but not solved. Rounds 33, 90 and 256 show it now and then.
- Next step: the cursor jumps.
- Before the next update, on 2026-12-30 with Node 24 on Linux: 6,919 logic tests, 4 skipped, and 384 of 384 Home checks. “No, I mean Tuesday” in `test/mended.test.js` had passed only on December 29, since it fixed the date after the parts had taken their clock. It is corrected on `claude/busy-lovelace-ifr3ld`; without that every Windows run fails. “The total is told during a job too” failed once under load and passes alone.
- The Windows run compares with the push before it: more than 5 % more memory at rest, start time or installer size fails, see `test/rest/README.md`.
- For the logic tests use Node 24. With Node 22 the tests of Number Detective fail with “This version of SQLite can’t lock the query”.

### 2026-12-29, Bob 8.0.0 is published

- Branch: `claude/busy-lovelace-ifr3ld` (called `claude/account-two-9d3e` in the folder it was made in). Published after the owner's yes. Merged into the shared branch after the owner's yes. The claim is out.
- `test/marks.test.js` is about the marked sentences now. The checks for ink and labels on the screen, which had that name before, are in `test/screen-marks.test.js`.
- Done: eight branches joined, doubled work taken out, version, README, news and privacy texts. Three reviews (does it work, is it safe, how does it feel), and their findings mended, nearly all with a test.
- Not done:
  - The short menu of Windows 11 and its share window need a signed build. Until then Bob stands under "Show more options".
  - Answers to comments are not typed into Google Docs or an open Word. Comments in a PDF are only read.
  - Spreadsheets: no `.xls` or `.xlsb`, and no repair by himself for mixed currencies or most circular formulas.
  - PDFs: a word that runs over two lines and words in a scan can't be changed. PDF to Word keeps no form fields and no columns. The width of a black bar hints at how long the word was.
  - Photos: no videos, no RAW, none that lie only in the cloud. Albums can't be renamed or deleted on the page.
  - Templates of PhraseExpress can't be imported, and only Ctrl+P is held while a gap is open. Quicker ways knows English programs only. Website tables don't read the `X-Robots-Tag` and TDM headers. Which jobs fit into a gap is not decided by itself.
- Measured, most of it before the last mends:
  - Start 2.07 to 2.17 s with 114 of 114 parts, about 1,145 MB at rest. Before it was 1.92 to 2.02 s and about 1,055 MB.
  - Spreadsheets: 80 of 87 planted faults in books he had not seen, 86 after tuning on them.
  - Proofreader: 257 of 337 mistakes found, 9 wrong marks.
  - Times: 91 % within the range he gives, but the range is wide, up to one to six.
  - Dialects: 79 % at first sight, 89 % after tuning, all typed, none spoken.
  - Photos: about 2 s for the first question, then fast. Two things in one photo are found in 61 to 67 %.
  - Videos: the place is found by words alone in about 60 %. The tutorials were 15 written ones with pretend programs.
  - Website tables: 50 of 50 lists without a fault, but all 50 are made by us.
  - Marked sentences, without a key: of those that two markings both chose he marks 32 %. Both markings were made by the same AI, not by two people.
- Tested: after the mends, on Linux: the logic suite with 6,630 tests, none failed, 3 skipped; the pages, dark and light, 362 of 362; and `test/assistants-electron.js` with the real app.
- On a real Windows: the first runs (52410103462, 52412554590) failed in nine new scripts and in the installer. Real faults that came out of it and are mended: the installer did not build; photos were in pictures of the screen once their page was opened twice; the picture of a window reached the reader of Windows in a form it can't take, in 7.0 as well, so that translating or marking such text failed; a press on Bob's bubble counted for the program below it; the ring took the label of a text box for what is in it; the menu had no “Ask Bob” for more than 100 files; menus of programs that do not say that they open were not looked into for a tutorial; an older .NET program fell silent when a menu entry that opens a window was pressed from inside, so such entries are clicked now (`choose` in `src/main/menus/walk.js`); `set` wrote behind the old text in boxes that know no Ctrl+A. Run 52421946108 on `7f5fc2b` is green, 61 of 61. One job, logic 4 of 4, passed only when repeated: “talk is answered by the voice alone” in `test/call.test.js` and “the shelf keeps the step” in `test/depth.test.js` wait for fixed times and were too early on a slow machine. `windows-music`, `windows-choice` and the logic jobs each failed once in the runs before and passed when repeated. In `windows-choice` all checks had passed, and Bob crashed while he was closing (`napi_throw`), seen once and not explained.
- “Send to” takes what fits into a command line, a few hundred files. A way without that limit would need a library inside File Explorer. A `DropTarget` under the user's own `App Paths` or `Applications` is not used by Windows, and a `DropHandler` has to be such a library (tried in run 52415054356).
- Not checked: no answer of a real model, no real website, no real video page, no real faces, no spoken accent.
- Watch out for:
  - `Relay.cs` may now start `Bob.exe` for "Send to Bob": only the one beside it, only with `--from-windows`, and only after a press in the menu. It was looked at a second time.
  - Under load the ring can take more than 100 ms to appear.
  - Three tests depend on timing and may fail when the computer is busy: "the total is told during a job too" in `test/cost.test.js`, "the moment somebody begins again" in `test/over.test.js` and "typing follows a click" in `test/aim.test.js`. They pass alone.
- The installer from the latest release was downloaded: 139,324,299 bytes, and size and SHA-256 are what GitHub shows.
- `bob-browser-source` holds the extension 8.0.0 since the owner's yes: the files of `browser-extension/`, with `src/main/video/in-page.js` as `video.js` and `assets/icon.png` beside them, since it has to build by itself. What it builds is byte for byte what this source builds.
- Next step: try 8.0.0 on a real PC with a real key, a real tutorial video and real photos. Nothing else is open.

### 2026-12-28, Bob 7.0.0 is published

- Branch and last commit: `claude/dazzling-ritchie-sf1bvx`, released from `7efb7d4`, the commit that Windows run 52298068998 tested. The claim on publishing is out.
- Done: everything under "Changes in 7.0.0". The last mends before that commit: he waits with his keys while the owner clicks in a program beside him, and puts right what was lost on the way. When a page takes the cursor away just as a text is complete, the next text still goes into the box he wrote in. A space of theirs that is crossed with his own on its way is noticed. A file that is gone is named as gone. Typing notices that the cursor went back over a word when the next one begins alike, and puts right several slips side by side. A 3D model rests on a PC without a graphics card. A tutorial covers a password box also when Windows is slow to name it.
- Not done: `bob-browser-source` still holds the preview of the extension from 6.3. It needs the files of `browser-extension/` in version 7.0.0. The owner's yes was for the app only, so ask before that branch is changed.
- Tested: the Windows run above, 52 of 52 jobs green at the first try, installer included. Three more runs of `windows-web` and two of `windows-tutorial` on the same commit, all green. The runs before it had each a failure or two; what caused them was mended, except two that only passed when repeated: `windows-reading` on a slow machine, where the time ran out, and once the time limit for a huge page in `windows-web`, which has been faster since.
- Not checked: what the real model answers, a real Chrome, Edge or Firefox of a user with the extension, real websites, Excel, Outlook and Gmail, real news feeds, and how smooth the 3D pictures are with a real graphics card.
- Watch out for: when the cursor is moved by a program in the very instant that a backspace for a slip is on its way, that key can hit a letter of theirs (`test/pen-race.test.js`, about one round in 400): he stops then. `test/access.test.js` runs only where there is no Windows, so the Windows run says nothing about it. A few Windows scripts depend on how fast the machine is.
- The installer from the latest release was downloaded: 137,240,068 bytes, and size and SHA-256 are what GitHub shows.
- Next step: ask the owner whether the extension's source branch shall get the 7.0.0 files.

### 2026-12-28, Bob 6.4.0 is published

- Branch and last commit: `codex/bob-workspace-7321b80`, released from `d106102`. The shared branch was moved up to it, without force. The claim on publishing is out.
- Done: the release, and what the Windows runs brought up on the way. A job no longer ends when the window changes while Bob looks. “Yes” is found in nested boxes. A new Paint gets time, and the pointer over an empty sheet is not taken for a drawing. Bob leaves Chrome's last welcome page (“Start browsing”). At the end of a page he waits for a steady picture before he turns the wheel. Clearing his memory waits for a file that is held. The background look at the address bar (`parts/recall.js`) goes to the second worker, so that a press on a huge page need not wait for it.
- The logic tests run in four parts beside each other (`--test-shard`), and the sentences of `routes.test.js` in four files. A whole Windows run takes about 7 minutes instead of 15 or more. `npm test` still runs everything.
- Tested: Windows run 52206690924 on `d106102`, 47 of 47, 5,193 logic tests with none failed and 86 skipped. The installer from the latest release has the size and SHA-256 that GitHub shows.
- Not checked: the installer on a PC of a user, a real browser with the extension, and what the real model answers.
- Watch out for: an earlier run (52206132204, on `3c31b74`, cancelled before its end) had four failures that did not come back: `windows-music` (the key of the test was refused in the middle of a check), `windows-share` (the welcome took 10 seconds), `windows-reading` (2.3 seconds on a slow machine) and `windows-close` (“press Don't save” pressed nothing, not explained). Look at the last one if it returns. Long text can still get garbled when the user clicks elsewhere while Bob types.
- Whoever has the 6.4.0 preview has to install the release by hand: the number is the same, so the updater is not expected to offer it.
- Next step: `bob-browser-source` needs the new `access.html` with a new extension version.

### 2026-12-28, Browser link: consent and secrets

- Branch and last commit: `codex/bob-workspace-7321b80`, see `git log`. Pushed by another session with the owner's yes for these three fixes. The claim on publishing 6.4.0 stays where it is, and nothing was released.
- Done: the site chooser says that page text can go to OpenAI. The setup question says that Bob sees the addresses of open sites and what can go to OpenAI. In a normal job, page text goes through `blot` before the model gets it.
- Tested on Linux: `test/browser-consent-64.test.js` (each case failed before its fix) and the other browser link tests. In Windows run 52194942197 on `33eae44` the relay's own tests passed.
- Not checked: a real Chrome, Edge or Firefox with the installed host. `blot` knows patterns such as keys and card numbers, not everything private, and does not cover pictures of the screen.
- Watch out for: `bob-browser-source` still has the old `access.html` and needs the same change with a new extension version. Check Firefox's `data_collection_permissions: none` against Mozilla's rules, since page text can go on to OpenAI.
- Next step: six Windows jobs were red on `33eae44`: work, art, holo, talk, ui, share. In `windows-ui`, `siteactivity` is a dialog and not a page. Leave it out of the loop over the pages and check the dialog by itself.

### 2026-12-27, Bob 6.0 local preview

- Local branch `codex/bob-6.0-4955c34` starts at the 5.0 handoff `4955c34`. Program commit `eacc051` includes the new tests, UI and version. Commit `2d7555a` adds an offline cost comparison only. No new production dependencies, push, GitHub run, installer launch or release.
- The unsigned Windows x64 installer and SHA-256 file are in `dist/preview-6.0.0`. The previous preview is separate. Both manifest hashes, all 118 payload files, the source, assets, dependency entry points, x64 native module and WebAssembly files were checked. Program inputs match `eacc051`.
- The final local `npm test` on the code in `2d7555a` passed 4,778 cases with zero failures or skips. Put FFmpeg and ffprobe on the test process's PATH to run the two video checks. The last run used version 7.1.5 of both.
- All 160 Home and 49 additional UI checks passed. Hidden Win32 controls, source and packaged Electron fixtures, 14 PNG exports per run, a synthetic camera and idle character behavior were checked. See the [6.0 review](BOB-6.0-REVIEW.md) for details. The Paint launch was simulated. Live Windows focus, Search, Run, Paint stability, microphone behavior and provider charges remain unverified.
- The 88 development requests now finish locally without a screen capture or model call. The separate language set still missed 15 of 142 commands and misclassified one of 210 similar phrases. Use `node --require ./test/own-home.js test/cost-bench.js --paces` to compare Smart and Saver with identical scripted replies. Include the initial request when comparing costs.
- Before distribution, reconcile the shared branch and any active claims, perform live checks on a disposable desktop, run required Windows CI and get approval. The 4.8 web automation and hologram failures below remain open.

### 2026-12-27, Bob 5.0 local preview

- The local branch `codex/bob-5.0-b709811` starts at `b709811` on `claude/release-4.8.0-3e27`. Program commit `ba6f4c8`. Includes the shared 4.8 handoff from `6354a16`. No push, installer launch, CI dispatch or release.
- Work covered screen targeting and local shortcuts, Paint, queue completion, voice and spending, Pointer lens, Button alerts, Cost coach, Pantry match, full screen, app recognition, menus and keyboard and error recovery across Home. No additional production dependencies.
- The unsigned Windows x64 installer and its SHA-256 file are local to `dist/preview-5.0.0`. The 4.8 output remains separate. Verified the build manifest, all 1,020 archived source files and both source and packaged Electron checks. The two Chromium suites passed 52 and 49 cases. See the review for commands and caveats.
- `npm test` on the program commit passed 4,164, with zero failures and two tutorial video checks skipped for missing FFmpeg and ffprobe. After a test-only change to keep a shared temporary profile until its last writer closes, 39 restart, Workshop and queue cases passed without the teardown warnings.
- Before any distribution, check the current shared branch and outstanding claims, test live Windows behavior, and get approval for a release. The 4.8 Windows web and hologram results below remain relevant until a new run verifies them.

### 2026-12-27, 4.8.0: ready but for two checks

- Branch and last commit: `claude/release-4.8.0-3e27`. The program is `643264c`; `cb6f3c6` and `b709811` on top change only what `test/windows-holo.js` prints. Not published.
- Done since the first Windows run (15 of 44 red): the keyboard goes back to the user's program, a page asked for while the window loads comes up, menus of .NET and File Explorer, duplicates with long file numbers, previews of background jobs leave the keyboard alone, a page that opens while something is finished shows all of it. The 4.2.1 repair is in.
- Tested: `npm test` on Windows, 3961 passed, 0 failed, 78 skipped. Windows run 52030436457 on `643264c`: 42 of 44 green, also after two reruns of the red jobs.
- The two that are red:
  - `windows-web`, "pressing by name does not wait": not new. 4.2.0 fails it too on an EPYC 7763 (2450 and 2624 ms; 4.8.0 there 2345 to 2741 ms) and passes on the faster machines, as 4.8.0 does. The right button is pressed each time.
  - `windows-holo`: a longer wait is **not** the answer, and no check was changed. Six runs of this script alone on `b709811` (52033892299, 52033898339, 52033904084, 52033909896, 52033915560, 52033921385) wrote down what the page did: 4 passed, 2 failed. In the steps that were measured (cut open, a part tells) the page was visible all the time and went on drawing, a picture about every 0.5 to 1.5 s, all by software (SwiftShader, no graphics card). What came late was the answer to the test's own question to the page: one took 14.4 s in the run that failed at "a part tells", one 15 s in a run that passed. So these two checks measure how long a question takes and not when the name is there; the page's own clock would tell.
  - The other failure (52033915560) is a new one and **not explained**: "one written slowly is built as well" was not done after 20 s, and that check asks the page nothing. By the times of the pictures, that stretch took 64 s instead of 10 to 16. A possible cause is that this request looks at the screen first, which may be slow while the hologram draws by software; not proven. Whether Bob himself is held up then, and so a PC without a graphics card too, is open.
  - Of 17 runs of `windows-holo` on 4.8.0 so far 6 failed; 4.2.0 passed 3 of 3, which is too few to say that 4.2.0 is better. `src/renderer/holo.js` is the same in both. Next: the same stopwatch, with one for the main process, on 4.2.0 and 4.8.0 side by side.
- Known and not mended: `windows-share`, "without losing a letter", failed 1 of 6 full runs. It was on the list of weak spots before 4.8.
- Not checked: a real microphone, real answers of the model, several monitors, a real camera. The installer is not signed.
- Next step: the owner decides about the two checks. Then one whole Windows run, the owner's yes, the Release workflow with that run, size and SHA-256 of the download, and the shared branch up to the published commit. New work starts from that commit.

### 2026-12-26, 4.8.0 joined with the repair for when OpenAI refuses (planned as 4.2.1)

- Branch and last commit: `claude/dazzling-ritchie-sf1bvx`, see `git log`; `claude/release-4.8.0-3e27` is in up to `f0c11a0`.
- Why: errors that Bob did not know were shown as "Something went wrong between me and OpenAI" and written nowhere, so nobody could find out the cause.
- Done:
  - Every error now goes to `bob.log` with OpenAI's own reason (`reasonOf` in `openai.js`), without keys and account numbers. On the screen a reason that he does not know is quoted; permissions of the key and an unsupported country have words of their own; his own faults are no longer put on OpenAI.
  - Listening: a setting that OpenAI turns down is left out (`cure`), an expired line is opened again in silence, and where only the live words are refused the thrifty way does everything (`refusal` in `listen.js`).
  - The look at the key also tries whether he may listen with it, and works for the saved key ("Check key").
- Tested: the whole logic suite here on the joined state, 4034 passed and none failed (`access` by itself, as it takes two and a half minutes). On Windows the joined state (`d58fc2f`, run 52029152842) had 43 of 44 green; `windows-study-guides` found a real fault, mended in `643264c` on the release branch. That commit had 42 of 44 (run 52030436457): `windows-web` and `windows-holo` failed twice.
- Not checked: what the real OpenAI answers. The cause of the trouble that was reported is not known yet; this version is made to show it.
- Watch out for: publish only a commit that has `test/refused.test.js`. Only the version, the news list, `test/whole.js` and this file clashed; no program file did.
- For the release session, from the logs of those runs:
  - `windows-web`, "pressing by name does not wait": 2345 and 2702 ms on an EPYC 7763, 1427 and 1654 ms (green) on an EPYC 9V45. The right button was pressed each time, so the machine is the likely cause; the comparison with 4.2.0 has to show it. Please do not just raise the limit.
  - `windows-holo`: see the entry of the release branch above for what is known and what is not.
- Next step: `claude/release-4.8.0-3e27` is finished and published by its own session, from a run with all 44 green on that very commit. This session changes no program file and starts no Windows run until then. The commit with this text changes only this file and need not be in the release. New features wait for the version after 4.8.0 and start from its published commit. After the release: bring the shared branch up to it, and look at the reason that Bob shows the owner if OpenAI refuses again.

### 2026-12-26, 4.2: keeps to the task, clicks right, moves his things, draws in Paint

- Branch and last commit: `claude/dazzling-ritchie-sf1bvx`, see `git log`; the parts were joined in `8eca767`, the version was raised in `96cfd0d`.
- Done:
  - Explanations and holograms can be moved, resized and arranged by hand and by voice, and the model is told what of his is on the screen (`src/main/placing`, `parts/placing.js`).
  - The job stays the job while questions are answered in between (`during`, `long/`): a ledger of what is done, checks of claims against what was seen, waiting through lost internet, sleep and a locked PC, going on after a crash (`parts/long.js`), and knowing earlier tasks and how far they got (`recall/`, `parts/recall.js`).
  - Clicks: `agree.js`, `needless.js`, `slipped.js`, `which.js` and `marksman.js`; menus: `menus/`.
  - Paint: `art/paint*.js` with Paint's own tools, exact colours, copying a reference and checking the sheet by eye.
  - Discover, the page for visual learners (`lab/`), and new art and levels for explanations.
  - A crash that was there before: a thread within a call to Windows was ended from outside. See `leave.js`.
- Not done: Paint follow-ups such as "now give it a hat" were not tried after a real drawing.
- Tested: the logic suite, `test/precise-bench.js` (215 of 215) and the whole Windows run on GitHub. All 3517 local tests passed, and 44 of 44 Windows jobs at `ea99424` (run 51909349403).
- Not checked: what the real model answers, real speech, the Paint of Windows 11 (GitHub's machines have the older one with a ribbon), more than one real monitor.
- Watch out for: never `terminate()` a thread that calls Windows through koffi; use `leave.js`.
- Next step: none open. 4.2.0 was published on 2026-12-26 after the owner's yes.

### 2026-12-26, tests keep away from real user files

- Branch and last commit: `claude/second-account-bf41`, on top of `673fa8c`: `439b004` (the isolation), `d1af66f` (two Windows failures and the rig for undo), then this handoff. Pushed, reviewed by the main account and merged into the shared branch on 2026-12-26.
- Done: the logic tests get a home folder of their own, so that they no longer read the real OneDrive, browser history or Recycle Bin, ask Explorer and Office what is open, or set the brightness of the screen. The two tests that failed on a PC with the project on `C:` and no right to make links are mended. Nothing under `src` was changed.
- Changed files: new `test/own-home.js` and `test/own-home.test.js`; `package.json` (only the `test` script), `CLAUDE.md` (one line under Testing), `test/access-checks.js`; one line each in `test/rig.js`, `test/undo-rig.js` and in `engine`, `library`, `main-voice`, `ocr`, `reading`, `rewind`, `spaces`, `toolkit`, `undo-disk` and `worker` (`test/*.test.js`).
- Not done: the version was not touched.
- Tested: the whole logic suite on a Windows 11 PC at `439b004`: 3133 passed, 2 failed, 60 skipped (58 need Playwright, 2 need ffmpeg). After `d1af66f` only the files it affects, each by itself: `undo-disk`, `library`, `undo`, `joints`, `safety`, `toolkit` and `own-home`, 120 passed, none failed, among them the two from before. Then the whole Windows run on GitHub at `5de3795` (51874189526): 44 of 44 jobs green, logic 3135 passed, none failed, 60 skipped. The browser tests that are skipped there (`access`, `access-desk`, `desktop`, `study-guides`) passed on Linux. A record of the file calls made in Node showed none to personal folders.
- Not checked: what Electron itself reads during its one test; which of the 64 test files that do not load the isolation themselves would need it when run alone (`npm test` covers them all).
- Watch out for: a new test file that does not use `test/rig.js` or `test/undo-rig.js` begins with `require('./own-home');`. The isolation covers `execFile` with a callback; a test that asks the desktop through `spawn` would get past it.
- Next step: none for this branch. Fetch the shared branch before going on, and start new work on a new branch.

### 2026-12-25, "delete what you just saved"

- Branch and last commit: `claude/dazzling-ritchie-sf1bvx`, see `git log -1 -- src/main/parts/saved.js`
- Done: Bob deletes whatever he has just saved, in any everyday wording (`src/main/saved.js`, `src/main/parts/saved.js`, `src/main/packs/saved.js`). These two project files.
- Not done: nothing. 4.1.2 was published on 2026-12-26.
- Tested: `test/saved.test.js` and new checks in `test/windows-undo.js`. The result of the full Windows run is on GitHub under Actions.
- Not checked: the wordings that only the real model understands.
- Watch out for: a new kind of thing that Bob keeps needs an entry in `KEPT` in `src/main/parts/saved.js`.
- Next step: none.
