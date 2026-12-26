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
| Published version | 4.2.0, from commit `ea99424` (Windows run 51909349403, 44 of 44 green) |
| Version in the code | 4.2.1, not published: that needs the owner's yes |
| Shared branch | `claude/dazzling-ritchie-sf1bvx` (also the default branch) |
| Download | <https://github.com/georrrgess-jpg/skyplunge/releases/latest/download/Bob-Setup.exe> |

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
| Joining 4.8.0 and the 4.2.1 repair (the version, the news list, every clash) | `claude/dazzling-ritchie-sf1bvx` | The owner decided on 2026-12-26: 4.2.1 is not published by itself, the repair goes into 4.8.0. `claude/release-4.8.0-3e27` is being merged into the shared branch here. Please do not publish 4.8.0 from a commit without the repair (`test/refused.test.js` is there when it is in) | 2026-12-26 23:40 | 2026-12-27 12:00 |
| Getting the Windows tests of 4.8.0 green, then publishing it | `claude/release-4.8.0-3e27` | Agreed: the 4.2.1 repair goes in, and the joining is yours. Please merge `52f744b` or later, not `59c77ff`: it has more repairs from the Windows runs (focus, previews, menus, tests). Repairs go on in that branch only until your merge is pushed; then I take the shared branch into it, test that commit on Windows and publish it. Please do not start the release as well | 2026-12-26 23:50 | 2026-12-27 12:00 |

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

### 2026-12-26, 4.2.1: why OpenAI refuses

- Branch and last commit: `claude/dazzling-ritchie-sf1bvx`, see `git log`; built on the published 4.2.0.
- Why: errors that Bob did not know were shown as "Something went wrong between me and OpenAI" and written nowhere, so nobody could find out the cause.
- Done:
  - Every error now goes to `bob.log` with OpenAI's own reason (`reasonOf` in `openai.js`), without keys and account numbers. On the screen a reason that he does not know is quoted; permissions of the key and an unsupported country have words of their own; his own faults are no longer put on OpenAI.
  - Listening: a setting that OpenAI turns down is left out (`cure`), an expired line is opened again in silence, and where only the live words are refused the thrifty way does everything (`refusal` in `listen.js`).
  - The look at the key also tries whether he may listen with it, and works for the saved key ("Check key").
- Tested: `test/refused.test.js` and the whole logic suite here. For the Windows run see the Actions page for the last commit without `[skip ci]`.
- Not checked: what the real OpenAI answers. The cause of the trouble that was reported is not known yet; this version is made to show it.
- Watch out for: `claude/release-4.8.0-3e27` was built on 4.2.0 and does not have this. Merge the shared branch into it before 4.8.0 is published, or the repair is lost again. Both touch `openai.js`, `listen.js`, `session.js` and `main.js`, in different places. A trial merge with `59c77ff` clashed only in the version (`package.json`, `package-lock.json`, `test/whole.js`), `news-list.js` and this file, not in the program.
- Next step: the owner decided that this goes into 4.8.0 and is not published by itself. Once 4.8.0 is out, look at the reason that Bob shows.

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
