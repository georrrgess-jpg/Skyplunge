# Bob 9.0: the plan that all streams share

Read [CLAUDE.md](CLAUDE.md) first; it is binding. This file says what 9.0 is, how the new core works, who builds what, and how the parts come together.

## What the owner wants

A very large update that makes Bob noticeably better, not only bigger: **expert work in the programs that students, engineers, researchers and makers use** (Google Slides, Docs and mail, Canva, Photoshop, Blender, Tinkercad for models and circuits, DaVinci Resolve, Audacity, FL Studio, BandLab, Ableton Live and others), **better understanding** of what is meant and of when he is spoken to, **several jobs in several programs at once** at low cost (an essay while a 3D model and a beat are made), **better use of Claude, ChatGPT and other AIs**, and two new abilities: **Watch and master** (shown once, he turns it into a reliable skill that works with other files and settings) and **Critic mode** (he looks at what he made as a strict expert, scores it and betters it before he calls it finished).

Quality before quantity. Precision, speed and cost are measured, with numbers before and after. What cannot be tried here is said plainly.

## The core (done, on the shared branch)

- `src/main/craft/index.js`: tools. Every file in `src/main/craft/tools/` is one program or kind of thing and loads by itself. The head of that file is the contract.
- `src/main/craft/maker.js`: the conversation. The model writes **one source** (Python for Blender, a score as JSON for music …), the tool checks and runs it, the critic measures it, the model sees a picture and answers with a small `change` block. The best version counts. Only the newest source goes along, so a round is cheap.
- `src/main/craft/run.js`: starts a program without a shell and without Bob's secrets, with limits. `find.js`: where a program is.
- `src/main/craft/shelf.js`: what was made, with its source, so that "make the tail longer" goes on with it. Finished things are in `Documents\Bob\<title>`; what the user has changed is never written over.
- `src/main/critic/index.js`: `measure`, `rubric`, `best`. One file in `src/main/critic/measures/<kind>.js` for each kind: `{ measure({ request, made, source }) => [{ what, fix, grave }], rubric: 'what an expert looks at' }`.
- `src/main/parts/craft.js`: jobs beside all others, the question before a program is started for the first time, and "make it bigger". `src/main/packs/craft.js`: the line `craft TOOL: REQUEST` for the model that works on the screen. `src/main/crew/plan.js`: a wish that is split may have parts for a tool (`craft:blender`).
- `src/main/know/*.js`: what Bob knows of a program when he works in its window. Every file there with `programs` loads by itself. Take a **new file** for your programs; `guide` short, `more` and `jobs` with narrow patterns, as they are paid for.

A tool in short: `wants(text)` must be sure, since it starts work without asking the model; `brief` is what makes the result good, so test it hard against what a model would really write, and keep it under 14,000 letters; `check` is an allow-list, never a list of what is forbidden, wherever a source could reach files, the network or other programs; `make` writes only into `dir`; `mend: true` errors say what to do about it. A program is never installed by Bob without a question, and settings of a program are changed only after one.

## Streams

| Name | Area | Its own files |
| --- | --- | --- |
| `blender` | 3D in Blender | `craft/tools/blender.js`, `craft/blender/`, `know/blender.js`, `critic/measures/model.js` |
| `music` | Beats and songs; FL Studio, BandLab, Ableton Live, others | `craft/tools/music.js`, `craft/music/`, `know/music.js`, `critic/measures/music.js` |
| `picture` | Photoshop, GIMP, Photopea, Illustrator, posters | `craft/tools/picture.js`, `craft/picture/`, `know/pictures.js`, `critic/measures/picture.js` |
| `film` | DaVinci Resolve, Premiere, CapCut, Audacity, podcasts, subtitles | `craft/tools/film.js`, `audio.js`, `craft/film/`, `craft/audio/`, `know/film.js`, `critic/measures/film.js`, `audio.js` |
| `slides` | Presentations: Google Slides, PowerPoint, Canva | `craft/tools/slides.js`, `craft/slides/`, `know/slides.js`, `critic/measures/slides.js`; the Slides and Canva parts of `know/google.js`, `know/make.js` |
| `office` | Google Docs, Gmail, Outlook, everyday websites | the rest of `know/google.js`, `know/web.js`, `know/work.js`, `src/main/web`, `browser-extension` |
| `maker` | Tinkercad 3D and Circuits, Arduino, 3D printing, CAD, KiCad | `craft/tools/circuit.js`, `shape.js`, `craft/circuit/`, `craft/shape/`, `know/maker.js`, `critic/measures/circuit.js`, `shape.js` |
| `engineer` | VS Code, Git, GitHub, terminals, Docker, databases, Postman, Figma; small programs that are really run | `craft/tools/program.js`, `know/code.js`, `know/engineer.js`, `src/main/code*`, `critic/measures/program.js` |
| `study` | Jupyter, R, MATLAB, LaTeX and Overleaf, Zotero, Anki, Desmos, GeoGebra, Notion, Obsidian | `craft/tools/notebook.js`, `latex.js`, `cards.js`, `know/science.js`, `critic/measures/notebook.js`, `latex.js` |
| `aides` | Claude, ChatGPT, Gemini and others: the right one, the best prompt, whole projects | `src/main/aides/`, `parts/aides.js`, `packs/aides.js`, `know/ai.js` |
| `critic` | Critic mode | `src/main/critic/`, `parts/critic.js`, `craft/maker.js` |
| `master` | Watch and master | `src/main/teach/`, `src/main/master/`, `parts/skills.js`, `parts/master.js` |
| `meaning` | What is meant: whole wishes, nothing left out, corrections | `src/main/heard.js`, `meant.js`, `goal.js`, `src/main/sense`, `talk/missing.js`, `crew/wishes.js`, `crew/clauses.js` |
| `listening` | When he is spoken to, and when a sentence is over | `src/main/addressed.js`, `hearing.js`, the end of a sentence, `parts/wake*` |
| `together` | Several programs at once, cost, speed, handing results on | `src/main/crew/plan.js`, `crew/`, `jobs.js`, `parts/crew.js`, `parts/craft.js`, `craft/index.js` |
| `window` | The page "Studio", live views, settings, first steps | `src/renderer/home/`, `parts/start.js`, `src/renderer/settings*` |

Need something in a file of another stream? Keep it to a few lines, and say so in your report. The shared files in CLAUDE.md (version, README, news list, `session.js`, `agent.js`, `prompt.js`, `whole.js`) are changed only where there is no other way; README, news and version are written when all is joined.

## How to work

1. Branch `claude/bob90-<name>` from `claude/dazzling-ritchie-sf1bvx`. Never push to the shared branch.
2. **Every commit message has `[skip ci]`**, or 62 Windows jobs start. Push early and often: what is not pushed is lost.
3. Real programs where they can be had: `pip install bpy` for Blender, `apt` for GIMP, Audacity, OpenSCAD, LaTeX, Octave and R, `pip` for Jupyter. A real Windows for one program: `test/programs/<name>.ps1` installs, `test/programs/<name>.js` tests, started as the head of `.github/workflows/programs.yml` says. For one of Bob's own Windows scripts: `windows.yml` with `inputs[only]=["windows-…"]`. A few such runs, not one after each commit.
4. No test uses a real key, and nothing contacts api.openai.com. Write by hand what a good model would answer, and also what a poor one would: at least ten different wishes for your area, run through the real tool, and **look at every result**.
5. Tests for each new thing, `node --test` on your files and on those around them. The whole suite is run when all is joined.
6. No model names, no names of people, no links to sessions in files.
7. Nobody can answer questions. Decide, and write down what you decided.
8. At the end, `reports/90-<name>.md` on your branch, under 80 lines: what a user notices, sentences to try, numbers before and after, what was tried with which real program, what was not, open points, changes outside your own files.
