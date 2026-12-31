# Bob 9.0 · what is new, what was measured, what is open

Put together from the reports of all streams (`reports/90-*.md`) as of 00:45 UTC on 31 December 2026, and checked against the joined code where they differed. **No real key, no account and no real model of Bob's was used, and no person has tried it.** Sources and prompts were written by hand or by other models standing in for his. So how good his first try is, and what it really costs, is not known.

## What is new

1. **Bob makes things by himself**, with 13 tools: 3D in Blender, exact parts to print, circuits, music, films, sound, slides, posters and logos, photos in GIMP, small programs, notebooks, LaTeX papers, flash cards.
2. **He goes on with them**: “make the tail longer”, “darker theme”. Older versions are kept, and what somebody changed by hand is not written over.
3. **Several things at once**: an essay, a model and a beat side by side, and one is handed to the next (the poster goes into the letter).
4. **Critic mode**: he judges what he makes, mends the worst first and hands over the best version. He also judges the user's own work.
5. **Watch and master**: shown once, he repeats a job with other files, names and numbers, often without the mouse.
6. **Whole wishes**: a quick skill no longer takes half of a sentence with several parts. A part that was forgotten is noticed before “done” about every second time, before hardly ever.
7. **He knows better when he is meant**: he keeps out of TV, calls and talk in the room. In doubt the bar asks quietly “was that for me?”. He waits when a sentence still lacks something.
8. **Other AIs**: a well-made prompt that the user sends, jobs for Claude Code in one folder (once its switch is on), and projects over days.
9. **Browser, mail and documents**: more kinds of pages, a check of each mail before it goes, writing that is read back.
10. **The Studio**, a new page with all he makes, and guides for well over a hundred programs and sites.

## Numbers

| What | 8.3 | 9.0 | How, and what it does not show |
| --- | ---: | ---: | --- |
| Twelve wishes for several things: time / price | 1,225 s / $2.27 | 690 s / $0.53 | `together-bench`, made-up time; how long 8.3 needs at the screen is a guess. Two or three of them take longer now |
| An ordinary day | 13.80 cents | 13.80 cents | `cost-bench`, pretend server. Making things comes on top: about 1 to 3 cents each at Balanced |
| Not meant for him, but he acts | 9 % of 120 | 2.5 % | written moments by somebody who had not seen the code; no microphone |
| The same, sent to the large model | 59 % | 3 % | as above |
| Not meant for him: the quiet line “was that for me?” | 0 % | **41 %** | the price of it, in hard moments; about 5 times in an hour of TV |
| Meant for him, and he stays silent | 1 of 219 | 0 of 220 | as above; in 19 % he shows the quiet line first |
| Cut off in the middle of a sentence | 15 % | 13 % | fresh set of 151, pauses drawn from recordings |
| From the end of a sentence to the deed | 35 to 39 ms | **82 ms** | one Bob, warmed up; slowest twentieth 104 to 108 ms. Started cold, six at once: 98 → 179 ms. 9.0 is slower |
| Wishes done wholly right by a stand-in model | 104 of 120 | 107 of 120 | 60 unseen wishes, twice; the report says itself that this may be chance |
| Sentences that go the right way, without a model | 194 of 200 | 194 of 200 | `meaning-bench`. The 200 were read while mending, so they are no longer unseen: nothing is lost, no more. Of 98 new everyday sentences none goes elsewhere than in 8.3 |
| Taught jobs somebody else thought up, first try | not measured on this set | **32 of 50 right, 13 wrongly “done”** | `master-bench`, pretend windows, the third such set. The first gave 23 of 50, the second 37 with 8 wrongly “done”. After mending 49 of 50 on each and no wrong “done”, which proves less: no fresh set has been tried since |
| The same, asked for in a sentence never tried | – | **18 of 30 right, 8 wrongly “done”** | a small stand-in model; 28 of 30 after mending |
| 37 pretend pages in the browser: done / tokens | 13 / 122,590 | 37 / 7,810 | the real extension in a real browser. Pages and code were made side by side; of 8 later pages 2 before, 7 now |
| Things made that ran by the second answer | – | 214 of 218 | small models playing Bob's, 141 wishes, after mending. “Ran” does not mean beautiful: Bob's own score lies around 6 to 7 of 10 |
| Blender, 18 wishes the kit did not know | – | 2 good, 10 passable, 6 weak | two rounds, judged by the stream that made it; what the kit was built for (20 wishes) came out good. A longer brief was tried and made it worse |
| Prompts for other AIs, strangers' wishes, of 10 | – | 7.3 | ten unseen wishes, graded by a helper; one would have done harm |
| Size of the installer | 139.5 MB | 141.8 MB | measured |

## Which real programs were used

| Program | Where | What worked |
| --- | --- | --- |
| Blender 4.0, 4.2, 5.0, 5.3 | Linux; 5.3.0 on Windows | models, pictures, film, exports. No graphics card anywhere |
| GIMP 2.10 and 3.2 | Linux; one job on Windows | photos and folders without a window |
| ffmpeg 6.1, 9.0 / 9.1 | Linux / Windows | films, shorts, podcasts |
| Audacity 3.4.2 / 3.7.7 | Linux / Windows | every step measured, a whole podcast |
| Python 3.13 / Jupyter | Linux; one job on Windows | seven notebooks |
| TeX (pdfTeX, biber) / MiKTeX | Linux / Windows | eight documents / one, packages fetched after a question |
| LMMS 1.2.2 | Linux | opens four songs right |
| OpenSCAD 2021, PrusaSlicer, avr-gcc, ngspice | Linux | parts are closed and can be sliced, sketches compile, voltages agree |
| LibreOffice 24, the ISO schemas | Linux | 13 slide decks open |
| Claude Code 2.1.358, Codex 0.180.0, Gemini CLI 0.74.1 | Linux, Windows | found and stopped; whole jobs only for Claude Code, against a made-up server |
| VS Code, git, PowerShell, Python 3.12 | Windows | git and scripts yes; of about 63 checks 52 to 57 in one run, each passed at least once |
| Notepad, File Explorer, Paint | Windows | taught jobs, 22 checks |
| Edge, LibreOffice Calc, File Explorer | Windows | more taught jobs, 22 of 22 in four runs, after a fault of Bob's had been mended |
| Chrome and Edge with the extension 9.0.0 | Windows | 44 of 45 pretend pages in each |
| Bob with all 13 tools, out of the packed archive | Windows | 80 of 80 checks, model played |
| The installer: 8.3.0, this one over it, used, removed | Windows | settings kept, one song made, documents left alone |

## Not tried: what to try first on your own PC

1. **Install it and speak to it with your key.** “What can you make?” The Studio opens with examples and with the programs he found.
2. **Is he meant?** Talk to somebody in the room, then say “what's the weather tomorrow?”. He leaves the talk alone, or asks quietly on the bar, and answers the question. If he got it wrong: “I wasn't talking to you”, or “yes, you”.
3. **A first thing.** “Make a presentation about volcanoes for my class, 8 slides.” A card shows the stages; a .pptx and a PDF lie in Documents\Bob. Open it in the real PowerPoint.
4. **Blender with a graphics card.** “Make me a 3D fox with a red scarf”, then “let me watch”. One question, then a picture and a .blend; a Blender window shows each version. That window has never been seen on a real screen.
5. **Listen.** “Make a lo-fi beat, 80 bpm.” Nobody has heard any of his music. Then “put it into FL Studio”.
6. **Several at once.** “Write an essay about foxes, make a poster about foxes and a lo-fi beat.” Three jobs side by side, told as one.
7. **The browser link**, after the extension 9.0.0 has been loaded again. “Set the country to Canada” on a form. He picks it from the list; before he writes over your words he asks.
8. **Watch and master with your own programs.** “Watch me”, file one paper, “that's it, call it filing”, then “do the filing for all files in Downloads”. The first run stops before anything that sends or deletes.
9. **Sources.** “Find papers about naps and memory”, “cite the second one in APA”. The catalogues could not be reached from here.
10. **Photoshop, if you have it.** With a photo open: “remove the background”, then “undo”. His scripts have only met a stand-in.

After that: Tinkercad and DaVinci Resolve, a printed part and a wired circuit, Google Slides and Canva, Claude Code with your sign-in (switch it on first).

## Decisions

**Taken while the owner was away**
- **Claude Code is not started by Bob until the user switches it on**: a switch under AI projects and in Settings, off at first, or “you may start Claude Code yourself” and a yes. Until then he writes the job and the user starts it.
- Bob never presses send in other AIs, and does not read their answers off the page: the user marks or copies them.
- When a program is missing he asks first and offers what goes without it: for “make me a 3D fox” a hologram. When he doesn't know which file is meant he asks for it.
- Codex and Gemini CLI start only with the user's own API key; the terms for private plans are not clear or forbid it.
- No Ableton set and no KiCad or Fritzing files are written, as nothing here could prove that they open.
- On learning platforms he does not answer graded tests. A real person's picture is not changed to mislead or degrade.
- Useful parts go to his own workshop, figures to Blender; “a 3D model of the heart” stays a hologram.
- Projects that somebody sent and whose git settings would start programs are left alone.

**Left to the owner**
- **Claude Code in a published version.** Anthropic asks for its Commercial Terms when it runs inside a product. The switch is off at first, which may not settle that question for those who turn it on. The default is one line, `CLAUDE_CODE_AT_FIRST` in `src/main/aides/terms.js`.
- **Are the guards for Python enough?** They are no sandbox: script and guard share one process with the user's rights. A real wall would be a restricted process or a container.
- **Critic mode is on by default.** Whoever comes from 8.3 pays for at least one more request on longer texts and more rounds on what is made. Keep it, or start with it off?
- The quiet “was that for me?” comes often in talk with others. Too often?
- The extension 9.0.0 has to be reloaded by everybody, or go through the stores.
- And, as always, the yes to publish this version.

## Known faults and limits

- A guard for scripts or notebooks may still have a hole. After a coding helper's job Bob runs the project's tests, which the helper may have written; nothing confines them. A page that Bob made can put a network address together while it runs, once the user opens it.
- Free modelling in Blender is often plain or crooked when no ready piece fits. Slides and papers without facts are mostly blanks to fill in.
- On a busy PC a taught job now and then notes “the roof” for “The roof”. A notice that opens while he types can swallow what he types; he now mostly notices and says so. For a job that nobody has tried, a “done” that is not so must still be expected.
- A song of 80 seconds takes about 50 MB on the disk, and each further version as much again. Nothing is removed by itself; “clean up the old versions of my beat” asks one question first.
- “Keep no history” holds for the Studio too, but the source of a made thing stays on the disk, or it could not be changed later.
- Music under 45 minutes of sound needs 2.3 GB of memory (0.6 GB without music). Without a graphics card a few seconds of 3D film take minutes.
- Free DaVinci Resolve from 21.1 on takes no scripts for sure; the timeline file remains. Without ffmpeg there is no finished film and no MP3.
- New typefaces and engraved letters are Latin only. The print PDF is RGB. Words in a PSD are pixels.
- Many menu names in the guides come from search results or from memory, since makers' sites were blocked here.
- The references for MLA, APA and Chicago were partly checked from memory; APA titles keep their capitals.
- **Tests:** Windows: see “Tests on Windows” at the end of this file.

## Privacy and safety

| New | What leaves the PC, starts or is kept | What comes before it |
| --- | --- | --- |
| Making and judging | wish, source and small pictures of the result go to OpenAI; on “judge this window” a picture of it | the wish itself; critic mode can be switched off |
| Blender, GIMP, Python, TeX | started out of sight | one question for each, then not again |
| Trial of a script | runs on made-up files in a folder of Bob's | a question for scripts that touch files, with what it does |
| Speech in recordings | the sound goes to OpenAI, about half a cent a minute | one question, for now and later |
| ffmpeg, MiKTeX packages | downloaded | one question each |
| Audacity, Resolve, FL Studio | a switch or script is put there | a question; Audacity and Resolve can be undone by a sentence |
| Google Slides, Photopea | the deck or picture goes to their site | a question each time |
| Papers | search words go to five catalogues | no question; he names them before the first search |
| Zotero, Anki | something is added | a question each time |
| Claude Code, Codex, Gemini CLI | what it reads goes to its maker | one for each tool, for reading and changing apart; a switch for Claude Code, off at first; again for a folder that Bob found by himself, and every time when the model worded the job |
| Prompts for other AIs | nothing until the user sends | the user reads and sends; private details are hidden by patterns, which miss some |
| Is he meant? | names of programs that play sound or use the microphone are looked at; a dozen numbers are kept | none |

New things that he keeps and that can be listed and deleted by voice: what he made, verdicts, taste, projects with AIs, known code projects, what he learned about being spoken to, what he put into other programs.
The attack review (`reports/90-safety.md`) and the general one (`reports/90-review.md`) found and closed many holes, among them sent projects that started programs without a question, and keys in a text that went to the model with critic mode. Still open: a program that is let into a folder reads its `.env` itself, pictures are not searched for keys, and a secret without a known form is not found. On a real Windows 110 of 112 attack tests passed and 2 were left out, before the last join.

## Tests on Windows

Windows run **52883732194** on `11167328`: 66 of 66 green, the installer among them. Sixty-two were green at once. Four failed at first and passed when that run repeated them; their machines were slow, and nothing was changed in between:

| Script | What failed the first time | Repeats |
| --- | --- | --- |
| `windows-master` | “Notepad: another text and name”. While he was shown the job, Bob could not tell in time whether the box was one for passwords, so he left the typing to the user. That is meant so, but it makes the lesson useless on such a PC | 3 of 4. The fourth failed at another place: after “cut” and “paste” Windows had copied the file, so Bob learned to copy it. Why is not known; Bob only reads the clipboard there |
| `windows-reading` | something else waited 4.2 s while a page was read | 1 of 1, and 4 of 4 on an earlier commit |
| `windows-web` | one stroke with the mouse in a drawing page | 1 of 1 |
| `windows-widgets` | a widget that is made larger did not stay round its middle | 1 of 1 |

In the full runs shortly before, `windows-talk`, `windows-film`, `windows-video`, `windows-close`, `windows-sense`, `windows-ui`, “why does this test fail” (`projects-part.test.js`) and “one key takes a correction” in `windows-write` each failed now and then and passed when repeated. The last one did so before 9.0 as well.

Mended because of these runs: the browser's address was asked for only once, so that a drop-down was not learned; a new file on a slow disk was waited for twice; the warm-up after the start held up the marks while somebody typed. `windows-master` is therefore the shakiest script: 2 of 5 runs on this commit were red, each for another reason, and none of 3 full runs before. Look there first after the next change. No bar was lowered. Two tests were corrected: one looked at the settings before their values were there, and two sets of jobs did not allow for the line ends of Windows.
