# Bob the engineer (stream `engineer`, branch `claude/bob90-engineer`)

Numbers marked * are an estimate; everything else was measured. No real model was used: the programs and answers were written by hand, as a good model would write them.

## What a user notices
- **Small programs.** "Make me a website for my bakery", "a snake game", "a script that sorts my photos by date" gives a folder in Documents\Bob that opens. Before he hands it over, Bob has read every file, opened every page on a desktop and a phone, pressed the buttons, played the game with and without its keys, opened it a second time and run its tests. What is wrong goes back to be mended first.
- **Going on.** "Add a dark mode", "make the player faster" changes that program, by its name too. What the user changed in the files is kept.
- **Scripts are not let loose.** A script that touches files is tried only after a question that says what it does, on made-up files in a closed folder. Bob says beforehand if it deletes for good, goes to the internet or starts other programs.
- **Their own projects, without the mouse.** "Why does the test fail?", "where is the login handled?", "what did I change today?", "undo my last commit", "I committed to the wrong branch", "solve the merge conflict", "which commit broke it?". Changes are shown and asked for; push, force, reset, throwing away and deleting branches always ask.
- **Files that have to be exact** are checked on the PC: JSON, YAML, GitHub and GitLab CI, compose, Dockerfile, cron, regex, SQL, VS Code tasks and launch, package.json and more.
- **Guides** for VS Code and the other programs engineers use, with only the part that fits the question. In cloud consoles Bob asks before anything that costs.

## Try
"Make a memory game with animals for my kids" · "make the cards bigger" · "write a Python script that finds duplicate files" · "why does my test fail?" · "what did I change today?" · "undo my last commit" · "add a dark mode to it" · "is my Dockerfile right?"

## Numbers
| Ten everyday tasks in a pretend repository | before* | now |
|---|---|---|
| Failing test | 7 turns, 25,914 tokens | 1, 1,067 |
| What changed today | 2, 7,211 | 0, 0 |
| Commit with a good message | 3, 11,197 | 1, 185 |
| Where is the login | 3, 11,109 | 0, 0 |
| Undo the last commit | 2, 8,116 | 0, 0 |
| Commit on the wrong branch | 4, 14,107 | 0, 0 |
| Merge conflict | 5, 18,230 | 1, 219 |
| A feature in two files | 8, 28,424 | 3, 2,753 |
| Which commit broke it | 6, 20,553 | 0, 0 |
| A Python error | 5, 18,343 | 2, 992 |
| **All ten** | **45, 163,204** | **8, 5,216** (9 questions to the user) |

- Programs: 2 turns each (written, then looked over), 7,300 to 13,000 tokens in, 800 to 5,700 out, 0.1 to 7.3 s on the PC. The projects pack adds about 245 tokens, and only where it applies.
- 16 good programs: all run, nothing to complain about. 7 poor ones (typo, dead button, things from the internet, pale and too wide, deletes files, freezes, deaf game): all caught.
- Wishes: more than 60 that are for it and 60 that are not, all told apart. False alarms of the checkers on about 27,000 real files: none for js, css, json, toml, sql and ini; the few hits elsewhere were real mistakes or odd files.

## Tried with what
WINDOWS_AND_VSCODE

## Not tried
- A real model. The brief is long and strict, but how often the first try is right is unknown.
- Projects with the user's own npm, Maven or Gradle on Windows, and programs that run on and on (`npm start`).
- Cloud consoles, Xcode, Unity, databases and the like: the guides come from their documentation, not from use.
- A program that gets data from the internet is looked at without the internet, and Bob says so.

## Open points
- When a flash card or Anki tool joins: `packs/craft.js` mentions flash cards only when a tool there makes them, and then `test/sense.test.js` (flashcards about the periodic table) has to be settled between it and the widgets.
- Four sentences in `test/corpus/sense.json` (a website with a timer and the like) now go to the program maker instead of the agent.
- The detection of patterns that hang is a rule of thumb. Dark colours are looked at only when a page has them.
- `test/detective*.test.js` fails under Node 22 (its SQLite is too old) and passes under Bob's own Node; nothing to do with this branch.

## Changes outside my own files
- `craft/index.js`, `maker.js`, `shelf.js`: a tool can ask the user, tell them something, make folders, and go on from files the user has changed. `parts/craft.js`: passes the question on, says "made with" only for real programs, understands "fix it", "can you", and goes on by a program's name. `packs/craft.js`: when its lines apply.
- `src/main/saved.js`, `parts/saved.js`, `test/saved.test.js`: the commands Bob may run in a project can be deleted. `test/all-parts.js`: the new part. `know/code.js`: the VS Code guide.
- Not touched: `session.js`, `agent.js`, `prompt.js`, version, README, news. For the news: small programs, and git by voice.
