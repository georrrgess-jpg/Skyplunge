# Bob 9.0, stream `blender`

Bob makes 3D things in the user's own Blender, out of sight, from one sentence. He looks at the pictures, betters them, and leaves a `.blend`, a fine picture and whatever files the purpose needs.

## What a user notices

- “Make me a 3D fox with a red scarf” gives a finished, lit, well framed picture and a tidy `.blend`. Then “make the tail longer”, “now animate it”, “export it for Unity” go on with the same thing.
- Files by purpose: STL and 3MF as one closed solid in millimetres to print; GLB or FBX with baked textures for games; OBJ, USD and PLY on request; MP4 when something moves.
- A game thing that is too heavy is made lighter (about 40,000 triangles unless they say otherwise), and Bob says so. Figures keep their skeleton and their walk in GLB.
- Their own `.blend`, GLB, FBX, OBJ, STL, PLY or USD is worked on as a copy. Bob sees names, sizes, holes, wrong normals and scale before he starts, and can mend them.
- “Let me watch” opens a Blender window in which each version appears. If they change something there, it is left alone and the next version comes in another window.
- In Blender's own window Bob knows shortcuts and ways by editor and task.

Try: “make a low poly island with a hut”, “make a phone stand I can 3D print”, “model a sci-fi crate for my game as fbx with 5000 faces”, “animate a rocket taking off”, “make a 3D logo that says Northwind in gold”.

## How it is built

- `craft/tools/blender.js` (tool), `craft/blender/bob/` (kit), `runner.py`, `guard.py` (allow-list by Python's `ast`), `live.js` and `live.py` (window), `wish.js` (when it is meant), `brief.js` (10,300 letters), `critic/measures/model.js`, `know/blender.js`.
- Quick small pictures while it is being bettered; fine picture, film and files once, of the best version.
- No graphics card: Cycles on the processor with denoising. If the driver takes Blender down, the job runs again without the card.

## Numbers

| | before | now |
|---|---|---|
| Things Bob could make in Blender | none | 16 kinds of wish tried blind, see below |
| Ways out of the allow-list tried | – | 115, all refused; 20 honest sources run |
| Wishes for `wants` | – | 141 that are for it, 199 that are not, all right |
| Follow-ups | – | 99 and 115, all right |
| Building a meadow / letting nine fruits fall | 127 s / 48 s | 3.6 s / under 1 s |

**Blind test.** Sixteen wishes were written from the brief alone by two AI helpers who had not seen the kit. At the first try 8 of the 16 were good; the rest failed or had a clear fault. Those faults were mended in the kit or the brief (missing words, falling through the floor, hollow rings, engraving, gears, mirrored parts, framing).

## Tried with real programs

- Blender as a Python module, 5.3.1, 5.0.1 and 4.2.23, on Linux without a graphics card: pictures on all three, films on all three, the escapes on all three. Exports were read back: STL (4.2), GLB, FBX, OBJ, PLY and USD (5.3), GLB and STL (5.0).
- The real Blender 5.3.0 from Chocolatey on Windows (`programs.yml`, `only=blender`): found by itself, escapes refused, crate as FBX and GLB, stand to print, fox, island, fruit, film, the live script out of sight. All passed; a crate with its textures took about 100 seconds there.
- `test/blender.test.js`, `blender-guard.test.js`, `blender-wish.test.js`. Set `BOB_BPY` to a Python with `bpy` to run the real part; without it that part is skipped.
- `npm test` on Linux: 2,177 of 2,200 pass. 22 failures are the spreadsheet detective's, whose lock this PC's SQLite is too old for (checked: it fails the same before this stream). One, about how far a job is, missed by 0.0001 while the PC was busy and passes alone.
- Every picture in `docs/90/blender` was looked at. Their sources, and more, are in `test/programs/blender`; all 26 run on 4.2.

## Not tried

- **The live window on a real screen.** The Windows test PC has no graphics driver, so Blender could not open a window there. Its script was tried only out of sight (4.2, 5.0, 5.3; it leaves alone what the user has changed), and the hand-over between windows only with a pretend Blender.
- **The quick engine (EEVEE).** It crashes on every PC used here for want of a graphics card; the way back to Cycles works. Films with a real card are untested.
- Cycles on a graphics card; Steam, Scoop and portable copies of Blender; the pictures made on Windows (measured, but not looked at, as they could not be downloaded here).
- What the real model writes: no key was used. The blind test stands in for it.
- The shortcuts in `know/blender.js` were not tried in a window.

## Open points

- For 20 minutes after a 3D job, “make it darker” goes to Blender even if a hologram came up later. `parts/craft.js` should ask what is in front.
- Painted borders on round things are jagged unless the thing is refined first. The car's front is plain. There is no jacket for figures.
- An endless loop in a source is only ended by the time limit of six minutes.
- On a PC without a card a film of some seconds takes minutes; it is made coarser, and then cut short, to end within nine.

## Changes outside my own files, and decisions

- `craft/maker.js`, `craft/index.js`: two optional hooks. `prepare` looks at their file before a word is written; `finish` does once, for the best version, what takes long.
- `parts/craft.js`: a tool with `sure: true` decides alone whether a follow-up is meant. Before, 38 of 99 good ones (“export it for Unity”, “can you make the ears bigger”) were shut out by their first word.
- “Make a 3D model of the heart” and other school subjects stay a hologram unless Blender, a file, a game, a render or a print is named. Brackets, gears and housings in millimetres stay with the solid-model maker.
- A source may not read or write files, use add-ons or start scripts; the live window opens no port and takes only jobs that carry a secret word of that start.
