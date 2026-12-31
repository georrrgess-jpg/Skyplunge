### Changes in 9.0.0

[BOB-9.0-REVIEW.md](BOB-9.0-REVIEW.md) says what is new, what was measured, what was not tried and what is left to the owner. The reports of the streams are in `reports/90-*.md`; the plan they shared is [BOB-9.0-PLAN.md](BOB-9.0-PLAN.md). What the next session should know:

**State**
- Not published. The joined work is on `claude/bob90-join`; the streams' branches (`claude/bob90-<name>`) are merged into it, so look there first. Whether a branch still has something of its own: `git log origin/claude/bob90-join..origin/claude/bob90-<name>`.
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
- How the last Windows runs went stands at the end of the review. A release needs one of exactly its commit that is green in every job. The whole logic suite has not been run to its end on the last commit either.
- The page “What's new” and the version still speak of 8.3. The Studio has to be the first thing there, as an update tells nobody of it otherwise.
- `reports/90-first-quarter.md` and `90-review.md` list what is known and not mended, worst first.
- The briefs were shortened late (`90-costs.md`) and nobody has tried them with Bob's own model: one job for each tool with a real key before publishing.
- `risk.js` asks about a click on “Format” for no reason, and refuses boxes with “card” in their name. Left alone on purpose, as the file belongs to all.

**Running things**
- One real program on Windows: `programs.yml` with `inputs[only]=<name>`; `test/programs/<name>.ps1` installs, `<name>.js` tests. One of Bob's own scripts: `windows.yml` with `inputs[only]=["windows-…"]`.
- All 13 tools in the real Bob: `test/windows-craft.js`, from the source and out of the packed archive.
- What small models really answer to Bob's requests is kept in `test/blind/<tool>/`; `test/blind/run.js` runs a new round.
- Before and after: `node test/<name>-bench.js [folder of an older Bob]` for `link`, `meaning`, `master`, `addressed`, `turns`, `ears`; `together-bench` and `critic-bench` need no older folder.
- Under Node 22, `detective*` and `proof-*` fail because of the machine, not the code. Use the Node that Bob brings, or look at the run on GitHub.
