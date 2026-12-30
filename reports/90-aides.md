# Bob 9.0, stream `aides`: other AIs, and projects with them

## What a user notices
- **Bob writes the prompt, the user sends it.** Bob picks the AI, writes the prompt with all it has to know, opens the page and fills in the box, or leaves it on the clipboard. He never presses send there; his own hands are kept from it too (`guard` in `parts/aides.js`).
- **“Take that answer.”** He takes what is marked, else what was just copied, else the last answer on the visible page, once, on that word. He checks it for plain slips (missing numbers, wrong sums, open gaps) and goes on with it.
- **Claude Code does jobs by itself** in the folder that was named: one question first, steps in the Workshop, then Bob looks which files changed and runs the project's own tests. If they fail it gets one more try. Changes can be undone. A yes to reading is asked apart from a yes to changing, and again when the job would go on your own paid key.
- **Projects over days**: steps with who does what, decisions, open questions, files, hand-over notes (CLAUDE.md, AGENTS.md, GEMINI.md), and a new page “AI projects” under Automate.
- **15 guides** for the windows of ChatGPT, Claude, Gemini, Copilot, Perplexity, NotebookLM, Midjourney, Runway, Suno, ElevenLabs and others.

## Sentences to try
“Ask Claude to make this friendlier” (with text marked) · “Which AI should I use for logos?” · “Write me a prompt for a poster about a summer festival” · “Improve this prompt” · “Take that answer” · “Write a follow-up: the second part is too long” · “Compare what ChatGPT and Claude say about …” · “Let ChatGPT check Claude's answer” · “Let Claude Code fix the tests in my weather project” · “Help me plan and build a snake game with Claude and ChatGPT” · “Where are we with the game?” · “Hand the next step to Claude Code” · “We decided to use pixel art” · “Always use Claude for writing”

## Before and after
| | before | after |
| --- | --- | --- |
| 18 wishes about other AIs that a skill understood | 0 | all kinds, see the next line |
| spoken wishes for it (first list), understood as what they are | – | 62 of 62 |
| spoken wishes not for it, left alone | – | 64 of 64 |
| everyday sentences near it that were taken over at first (found by a second reader with 214 sentences) | – | corrected, now in the tests |
| example prompts: weakness seen in the first, nothing in the better one | – | 20 of 20 |

The wishes and prompts were written by the same hand as the rules, so these numbers show that nothing breaks, not how well it does with strangers.

## What was tried with which real program
- Claude Code 2.1.358, Codex 0.180.0 and Gemini CLI 0.74.1 were run on Linux against a made-up server, to see their real switches, lines and errors. The stand-ins in `test/aides-stand-ins` repeat those: a job, not signed in, limit reached, busy, hanging, stopped, a wrong result.
- The page was looked at in Chromium: dark, light, high contrast, wide, narrow, 200% text.

## What was not tried
- **Nothing ran on Windows**: finding the programs behind their `.cmd` files, pasting into the real pages, window titles, the `claude://` and `codex://` links, Codex's sandbox.
- **No real account and no real model**: what the model writes as a prompt, plan or comparison has not been seen. Without a key Bob uses his plainer built-in versions; those were seen.
- The words with which the programs report a reached limit are from their code and documentation.

## Terms, and what was left out (read on 30 December 2026)
- **Claude Code: on.** https://code.claude.com/docs/en/legal-and-compliance lets users sign in to the unmodified program with their own plan; https://support.claude.com/en/articles/15036540 says that `claude -p` draws from it. The same page asks for Anthropic's Commercial Terms when it runs inside a product. **The owner should accept these, or ask Anthropic, before 9.0 is published.** One line in `TERMS` (`src/main/aides/tools.js`) switches it off.
- **Codex with a ChatGPT plan: prepared, not started.** I found no page that clearly allows or forbids it; OpenAI's terms could not be opened from here. The user pastes the job or sends it in Codex. With the user's own API key Bob starts it.
- **Gemini CLI: only with the user's own API key.** Its README (https://github.com/google-gemini/gemini-cli) says it is closed to private plans since 18 June 2026, and its terms forbid other programs to use its sign-in.
- **Reading an answer from the page** happens once per spoken wish and never in a loop. It still comes close to OpenAI's ban on extracting output by program. To be strict, take the `page` line out of `read()` in `parts/aides.js`; marking and copying stay.
- Midjourney forbids automated tools, so Bob does not even paste there, nor at Suno. ChatGPT's and Claude's web addresses with a prompt are not documented and not used; `claude://`, `codex://` and `cursor://` are.
- Google's Antigravity CLI was only seen in search results and is left out.

## Open points
- Claude Code gets no shell from Bob: it reads and changes files, Bob runs the tests. The settings, hooks and servers of a project are left out on purpose, so the job tells it to read CLAUDE.md. Whether it does has to be seen with the real program.
- For a very large folder (up to 6,000 files or 60 MB) Bob reads all of it before and after a job, which may hold him up for a moment.
- “Private” details are found by patterns, which miss some. That is why the user reads each prompt.
- In Cursor's window Bob keeps the guide of VS Code, as `risk.js` asks about terminal commands by that key.
- `test/self.test.js` misses words for `critic`, `craftOk` and `craftPlaces`, which other streams added.
- Full `npm test` on Linux: 7,354 tests, 43 did not pass. The same files give the same counts on the shared branch: 22 in Number Detective (this SQLite is too old), 20 in live proofreading (cancelled here), and the one in `self`.

## Changes outside my own files
`settings.js` (`aidesOk`, `aidesPrefer`), `parts/saved.js` and `saved.js` (projects can be listed and deleted), `self/words.js`, `daily/wayfinder.js`, `know/web.js` (the old guide for chat pages is gone), `pen/layout.js`, and in `src/renderer`: `home.js`, `home.html`, `icons.js`, `appearance.js`, `palette.js`, `home/overview.js`, `home/privacy.js`, `home/kit.css` (two lines of colours). Tests: `all-parts.js`, `access`, `guides`, `saved`, `know/unseen.js`. For stream `window`: `ctx.parts.aides.projects()` and `.view()`, event `aides`.
