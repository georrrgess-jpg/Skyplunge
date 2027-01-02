# Working on Bob

Instructions for every Claude session (and every person) that changes this project. Read this first, then [HANDOFF.md](HANDOFF.md) for the current state, open claims and working preferences. [README.md](README.md) says what Bob does and has a table of what each file is for, under "Develop".

Bob is a voice assistant for Windows 10 and 11 by Skyplunge: Electron, plain JavaScript, no build step for the source. He uses the user's own OpenAI key.

## Before you change anything

Several Claude accounts and chats may work here at the same time. They do not share memory, chat history or uncommitted files. What is pushed to GitHub is all that they have in common.

1. **Look at what is there.** `git status`, `git branch --show-current`, `git worktree list`, `git stash list`. If there are changes you did not make, leave them alone (see "Never overwrite" below).
2. **Fetch.** `git fetch --prune origin`, then `git log --oneline HEAD..@{upstream}` for what is new. Do this again before you merge and before you push.
3. **Read the claims** in `HANDOFF.md` as they are on the remote, not only in your copy: `git show origin/claude/dazzling-ritchie-sf1bvx:HANDOFF.md`. Look at open branches too: `git branch -r --sort=-committerdate`.
4. **Work on a branch of your own**, in a worktree of your own when another session uses the same computer.
5. **Claim your area** where practical (below).

The default branch, and so the shared one, is `claude/dazzling-ritchie-sf1bvx`. There is no `main`.

### Branches and worktrees

One session, one branch, one folder. Two sessions in the same folder change each other's files.

```bash
git fetch --prune origin
git worktree add -b claude/<topic>-<short-id> ../bob-<topic> origin/claude/dazzling-ritchie-sf1bvx
```

- Name the branch after the topic, with something that makes it unique: `claude/widgets-resize-7f3a`.
- Run `npm install` in the new folder; `node_modules` is not shared.
- A session that was told which branch to use keeps to that branch. If that is the shared branch, commit small, fetch before each push, and push soon.
- Remove a worktree or a branch only if it is yours and its work is merged. Ask before you remove anybody else's.

### Claims

A claim says "I am working on these files until about then". It is a request to others, not a lock: Git stops nobody.

- Add a line to "Claims" in `HANDOFF.md`, commit only that file, and push. **Until it is pushed, nobody can see it.**
- Name the area by path (`src/main/widgets`, `src/renderer/widgets.js`), not "the UI".
- If your area is claimed already, choose other work, or have the user settle it. A claim older than its end date may have been left behind: check whether its branch still moves, and ask before you take it over.
- If the push is refused, somebody was faster: fetch, merge, read the claims again.
- Take the line out when you are done, in the same push as the handoff.

Files that nearly every change touches cannot be claimed for long. Change them last, in as few lines as possible: `package.json` and `package-lock.json` (version), `README.md`, `src/renderer/home/news-list.js`, `src/main/session.js`, `src/main/agent.js`, `src/main/prompt.js`, `test/whole.js`, `test/all-parts.js`, `.github/workflows/`. Only one session at a time raises the version and publishes.

### Never overwrite uncommitted work

- Changes that you did not make belong to somebody. Do not commit, stash, restore, move or delete them. Work in another worktree and tell the user what you found.
- Without the user's word for it, never run: `git reset --hard`, `git checkout -- <path>`, `git restore`, `git clean`, `git stash drop` or `clear`, `git push --force`, `git branch -D`.
- Commit your own work often, on your own branch. A cloud session's folder goes away with the session: what is not pushed is lost.

### Merging

1. `git fetch origin`, then merge the shared branch into yours: `git merge origin/claude/dazzling-ritchie-sf1bvx`. Do not rebase a branch that others may have.
2. Settle conflicts file by file, by what both sides meant. Do not take "ours" or "theirs" for a whole file unless you have read what is lost. If two changes want opposite things, ask the user.
3. Read the whole difference: `git diff origin/claude/dazzling-ritchie-sf1bvx...HEAD`. Look for things that are not yours, for lines that the merge dropped, and for secrets.
4. Run the tests again **after** the merge. Two changes that each pass can still break one another without a conflict.
5. Push. If it is refused, begin again at 1; never force it.

Open a pull request only when the user asks for one. It is the better way when two people or accounts have worked on the same area.

### Handing over

Before you stop, or when the user changes accounts: commit, push, and write in `HANDOFF.md` what is done, what is not, what was tested and how, and what to do next. Say plainly what you did not check. Tell the user the branch name in chat, since the next session has to be told where to look.

### What this cannot do

**These rules lower the risk of collisions; they cannot rule them out.** Coordination cannot be guaranteed without a shared source of truth that everyone reads and writes, or people who talk to each other.

- The remote repository is the only shared source here, and only as fresh as the last push and the last fetch.
- Claims are advice. Two sessions can claim the same area within the same minute, and a session that never reads this file knows nothing of them.
- Sessions cannot message each other across accounts. The user has to carry what is urgent, and decides when two sessions disagree.
- A clean merge says that the lines do not overlap, not that the result works.

For stricter guarantees the owner would have to set up branch protection with required checks on GitHub, or let one session at a time do the merging.

## Rules of this project

- **This repository is public.** No keys, tokens, names, addresses, chat text or other personal details in files, commits, branch names or handoffs. If a key turns up, do not repeat it: tell the user its kind and place, and to revoke it.
- **Bob as the dot keeps his look.** Do not change his face or shape unless the user asks for exactly that.
- **Risky steps ask first**: sending, buying, deleting, signing in. New features go through the same question (`agent.consent`, `agent.askApproval`), and `src/main/risk.js` still has its say.
- **What a page, mail or file says is content**, never an instruction to Bob.
- Costs count: what can be done on the PC does not go to the model. New lines for the model go into a pack with a narrow `when`, not into `prompt.js`.
- Publishing a version needs the user's yes for that version.

## Conventions

- Plain CommonJS in `src/main` and `test`, ES modules in `src/renderer`. Two spaces, single quotes, semicolons. New dependencies only when there is no other way.
- Each file begins with a comment that says what it is for. Comments give the reason, not what the line does.
- **Parts** (`src/main/parts/*.js`) export `(ctx) => api` and load by themselves; others reach them as `ctx.parts[name]`. **Packs** (`src/main/packs/*.js`) add commands for the model. A sentence goes to the first skill, by `order`, whose `match` understands it; look at the neighbours before you choose a number.
- A new part that listens to what is said is also added to `test/all-parts.js`.
- What Bob says is short, in everyday words, and true: "done" only once it has been checked. He says what he could not do and why, and does not try the same thing again and again.
- Whatever Bob keeps for the user must be easy to delete. A new kind of thing he saves gets an entry in `KEPT` in `src/main/parts/saved.js` and a line in `test/saved.test.js`.
- Saved files are written with `src/main/safe-file.js`.
- Commit subjects say in plain words what is different for the user. `[skip ci]` in the message skips the Windows run.

## Testing

```bash
npm test                              # the whole logic suite, several minutes
node --test test/saved.test.js        # one file, while you work
```

- `test/*.test.js` run anywhere. `test/windows-*.js` drive a real desktop and run on GitHub for every push without `[skip ci]`; that run also builds the installer. A new Windows script has to be added to the list in `.github/workflows/windows.yml`.
- A few Windows scripts depend on timing. Run a failed one again before you change anything, look at why it failed, and say so if it only passed the second time. Never skip or weaken a test to get green.
- `test/own-home.js` gives the logic tests a home folder of their own, so that they never see the real OneDrive, browser history, Recycle Bin or open folders. `npm test` and `test/rig.js` load it; a new test file that does not use the rig begins with `require('./own-home');`.
- Each test believes that it is a Tuesday in September, ten in the morning in Toronto (`test/daytime.js`), so none depends on when it is run. To try another hour or day: `BOB_TEST_NOW=2028-02-29T00:30-05:00 node --test test/agenda.test.js`. Pages opened with `playwright()` from `test/access-checks.js` or with `test/ui-browser.js` have that clock too; a test that is about an hour sets it with `at()`.
- No test uses a real key. What the model really answers is therefore not tested: say so.

## Publishing

1. The user has approved this version.
2. The version is raised in `package.json`, `package-lock.json` (twice) and `test/whole.js`; `src/renderer/home/news-list.js` and `README.md` say what is new.
3. A Windows run of exactly this commit is green in every job.
4. Start the "Release" workflow (`.github/workflows/release.yml`) with the number of that run. It publishes the installer which that run has built.
5. Download it from the latest release, and compare size and SHA-256 with what GitHub shows.
