# Bob 9.0, stream `aides`: other AIs, and projects with them

## What a user notices
- **Bob writes the prompt, the user sends it.** Bob picks the AI, writes the prompt with all it has to know, opens the page and fills in the box, or leaves it on the clipboard. He never presses send there; his own hands are kept from it too (`guard` in `parts/aides.js`).
- **“Take that answer.”** He takes what is marked, else what was just copied. Otherwise he says which button under the answer copies it. He never reads it off the page. He checks it for plain slips (missing numbers, wrong sums, open gaps) and goes on with it.
- **Claude Code does jobs by itself**, once its switch is on (off at first: under AI projects, in Settings, or “you may start Claude Code yourself”; until then Bob writes the job and the user starts it), in the folder that was named: one question first, steps in the Workshop, then Bob looks which files changed and runs the project's own tests. If they fail it gets one more try. Changes can be undone. A yes to reading is asked apart from a yes to changing, and again when the job would go on your own paid key.
- **Projects over days**: steps with who does what, decisions, open questions, files, hand-over notes (CLAUDE.md, AGENTS.md, GEMINI.md), and a new page “AI projects” under Automate.
- **“Help me plan and make a small game with a 3D character, music and a presentation about it”** becomes a project without naming an AI. Each step goes to the tool that suits it (13 tools), to another AI, or to the user, and is handed the files of the steps before. “Do the next two steps” starts them side by side; one that needs another waits for it.
- **15 guides** for the windows of ChatGPT, Claude, Gemini, Copilot, Perplexity, NotebookLM, Midjourney, Runway, Suno, ElevenLabs and others.

## Sentences to try
“Ask Claude to make this friendlier” (with text marked) · “Which AI should I use for logos?” · “Write me a prompt for a poster about a summer festival” · “Improve this prompt” · “Take that answer” · “Write a follow-up: the second part is too long” · “Compare what ChatGPT and Claude say about …” · “Let ChatGPT check Claude's answer” · “Let Claude Code fix the tests in my weather project” · “Help me plan and build a snake game with Claude and ChatGPT” · “Where are we with the game?” · “Hand the next step to Claude Code” · “Do the next two steps” · “We decided to use pixel art” · “Always use Claude for writing”

## Before and after
| | before | after |
| --- | --- | --- |
| 18 wishes about other AIs that a skill understood | 0 | all kinds, see the next line |
| spoken wishes for it (first list), understood as what they are | – | 62 of 62 |
| spoken wishes not for it, left alone | – | 64 of 64 |
| everyday sentences near it that were taken over at first (found by a second reader with 214 sentences) | – | corrected, now in the tests |
| example prompts: weakness seen in the first, nothing in the better one | – | 20 of 20 |

The wishes and prompts in this table were written by the same hand as the rules, so they show that nothing breaks, not how well it does with strangers.

## Strangers' wishes
A helper who had not seen the rules wrote the wishes, a small model that is not Bob's wrote the prompts from Bob's instructions, and the helper graded them against the makers' advice.

| | average of 10 | would harm the user |
| --- | --- | --- |
| 20 wishes, first version of the instructions (19 graded) | 5.9 | 6 |
| the same 20, after the repairs | 7.5 | 1 (a Swedish song text) |
| 10 new wishes that the rules had not seen | 7.3 | 1 (oak shelves deeper than the boards are wide) |

- Mended: private reasons leaked (“do not mention my operation”), numbers taken back came along, guesses were not told, checks contradicted the wish, song texts were invented.
- After the ten new wishes the rules were changed once more. Five prompts were written again and looked at by me only, so that last change has no grade.
- The helper wrote both wishes and measure, and knew the earlier version when grading the second. Only Anthropic's advice could be opened; that of the others is from search results. No prompt was sent to its AI.
- The instructions grew by about two thirds, so each prompt costs a little more.
- Ten projects (school, study, research, engineering, music, making) are in `test/aides-together.test.js`. The small model also planned all ten from Bob's instructions, and its steps went to fitting tools.

## Windows
Real programs, installed with npm and unmodified (Claude Code 2.1.358, Codex 0.180.0, Gemini CLI 0.74.1), on a GitHub test PC: **37 of 37 checks** (`test/programs/aides.js`, commit 621d52ec).
- Found behind their `.cmd` files without a shell, in “Jörg Müller”, off the PATH, through a version manager's link, and with the native install first.
- “Not signed in” is seen for all three. Claude Code and Gemini CLI also got a job then, and it was told well.
- Claude Code did a whole job against a made-up server: it wrote in the named folder only, a write outside was refused, it had no shell. Stop ended the whole tree.
- Its `CLAUDE.md` does not go along by itself, so it is right that Bob's job says to read it.

On Linux the same programs were run against a made-up server to see their real switches, lines and errors; the stand-ins in `test/aides-stand-ins` repeat those. The new page was looked at in Chromium: dark, light, high contrast, wide, narrow, 200% text.

## What was not tried
- Codex got no job on Windows, as that would have contacted OpenAI. Its sandbox there is untested.
- The links `claude://` and `codex://` with the apps installed: the test PC does not have the apps.
- Pasting into the real pages, and their window titles.
- **No real account and no real model of Bob's.** The words for a reached limit are from the programs' code and documentation.

## A mistake of mine
The first dry run of the Windows test in the cloud container used the sign-in of this session's own Claude Code, and the real program did one tiny job (one file in a temporary folder). That was against “no real accounts”. The test now removes such sign-ins from the environment, and starts that job only when the program says that nobody is signed in.

## Terms, and what was left out (read on 30 December 2026)
- **Claude Code: allowed for a user's own sign-in, but off until the user switches it on.** https://code.claude.com/docs/en/legal-and-compliance lets users sign in to the unmodified program with their own plan; https://support.claude.com/en/articles/15036540 says that `claude -p` draws from it. The same page asks for Anthropic's Commercial Terms when it runs inside a product. **The owner should accept these, or ask Anthropic, before 9.0 is published.** The default is `CLAUDE_CODE_AT_FIRST` in `src/main/aides/terms.js`, beside `TERMS`.
- **Codex with a ChatGPT plan: prepared, not started.** I found no page that clearly allows or forbids it; OpenAI's terms could not be opened from here. The user pastes the job or sends it in Codex. With the user's own API key Bob starts it.
- **Gemini CLI: only with the user's own API key.** Its README (https://github.com/google-gemini/gemini-cli) says it is closed to private plans since 18 June 2026, and its terms forbid other programs to use its sign-in.
- **Reading an answer from the page is gone.** Only marked or copied text is taken, and the guides say so too.
- Midjourney forbids automated tools, so Bob does not even paste there, nor at Suno. ChatGPT's and Claude's web addresses with a prompt are not documented and not used; `claude://`, `codex://` and `cursor://` are.
- Google's Antigravity CLI was only seen in search results and is left out.

## Open points
- Claude Code gets no shell from Bob: it reads and changes files, Bob runs the tests. The settings, hooks and servers of a project are left out on purpose.
- For a very large folder (up to 6,000 files or 60 MB) Bob reads all of it before and after a job, which may hold him up for a moment.
- “Private” details are found by patterns, which miss some. That is why the user reads each prompt.
- In Cursor's window Bob keeps the guide of VS Code, as `risk.js` asks about terminal commands by that key.
- Full `npm test` on Linux: 8,277 tests, 56 did not pass. 42 are known here: 22 in Number Detective (this SQLite is too old) and 20 in live proofreading. The run overlapped with my last merge, so I repeated the files of the other 14 on the merged state: nine pass, five do not. None of the five is in my files:
  - `audio` (“several recordings stay several files”: `make` in `craft/tools/audio.js` gets no `seen`), `call` (“without access it says so once”), `master` (“a stage is left out”) and `times-precision` (288 instead of 252). These also failed on the joined branch before my second job.
  - `understood`: “close that tab, no the other one” is taken by a skill where the test expects the model. It came with the merge of the other streams.
- `cite` no longer stands in two packs since the last merge.

## Changes outside my own files
`settings.js` (`aidesOk`, `aidesPrefer`), `parts/saved.js` and `saved.js` (projects can be listed and deleted), `self/words.js`, `daily/wayfinder.js`, `know/web.js` (the old guide for chat pages is gone), `know/ai.js`, `pen/layout.js`, and in `src/renderer`: `home.js`, `home.html`, `icons.js`, `appearance.js`, `palette.js`, `home/overview.js`, `home/privacy.js`, `home/kit.css` (two lines of colours). Tests: `all-parts.js`, `access`, `guides`, `saved`, `know/unseen.js`. For stream `window`: `ctx.parts.aides.projects()` and `.view()`, event `aides`.
