# Bob 9.0, stream `blender`

Bob makes 3D things in the user's own Blender, out of sight, from one sentence. He looks at the pictures, betters them, and leaves a `.blend`, a fine picture and whatever files the purpose needs.

## What a user notices

- “Make me a 3D fox with a red scarf” gives a finished, lit, well framed picture and a tidy `.blend`. Then “make the tail longer”, “now animate it”, “export it for Unity” go on with the same thing.
- Short wishes work: “make me a dragon”, “a donut”, “my dream house”, “a gaming setup”. The kit has 22 whole things (houses, ships, guitars, tents …), a dragon and four dinosaurs, nine breeds, robots, monsters, eight kinds of car, four bikes, and eleven pieces of clothing for figures.
- “Make it darker” goes to what was made, opened or shown last, for every tool. A hologram, a painted picture or a drawing on the board that came later has it; “make the tail longer” still finds the fox.
- Files by purpose: STL and 3MF as one closed solid in millimetres to print; GLB or FBX with baked textures for games; OBJ, USD and PLY on request; MP4 when something moves.
- A game thing that is too heavy is made lighter (about 40,000 triangles unless they say otherwise), and Bob says so. Figures keep their skeleton and their walk in GLB.
- Their own `.blend`, GLB, FBX, OBJ, STL, PLY or USD is worked on as a copy. Bob sees names, sizes, holes, wrong normals and scale before he starts, and can mend them.
- “Let me watch” opens a Blender window in which each version appears. If they change something there, it is left alone and the next version comes in another window.
- In Blender's own window Bob knows shortcuts and ways by editor and task.
- Try: “make a low poly island with a hut”, “make a phone stand I can 3D print”, “model a sci-fi crate for my game as fbx with 5000 faces”, “animate a rocket taking off”, “make a 3D logo that says Northwind in gold”.

## How it is built

- `craft/tools/blender.js` (tool), `craft/blender/bob/` (kit), `runner.py`, `guard.py` (allow-list by Python's `ast`), `live.js` and `live.py` (window), `wish.js` (when it is meant), `brief.js` (7,200 letters, 8,000 to 11,500 with the chapters that a wish calls for), `critic/measures/model.js`, `know/blender.js`.
- Quick small pictures while it is being bettered; fine picture, film and files once, of the best version.
- No graphics card: Cycles on the processor with denoising. If the driver takes Blender down, the job runs again without the card.

## Numbers

| | before | now |
|---|---|---|
| Things Bob could make in Blender | none | 16 kinds of wish tried blind, see below |
| Ways out of the allow-list tried | – | 118, all refused; 22 honest sources run |
| Wishes for `wants` | – | 141 that are for it, 199 that are not, all right |
| Follow-ups | – | 99 and 115, all right |

**Blind test, first round.** Sixteen wishes, written from the brief alone: 8 good at the first try.

**Second round.** Small-model helpers answered from Bob's real request only, two answers at most. I looked at every picture; the verdicts are mine alone.

| Wishes | Good | Passable | Weak |
|---|---|---|---|
| The 20 of the second job, with the kit improved for them | 20 | | |
| 8 others that the kit was not made for: teapot, lighthouse, guitar, ice cream, campsite, trophy, octopus, helicopter | 2 | 4 | 2 |
| 8 new ones at the end: cat asleep on a sofa, cupcake, astronaut, gift box, “something cute”, windmill, reading corner, treasure chest | 1 | 3 | 4 |

**The 20 flatters.** Those wishes showed what was missing, and whole things were then built for them; 17 were good in the first run with the new kit, and dragon, plant and snowman only after one more mend and a fresh start. The other two lines are what to expect of a wish that nobody has thought of. Guitar, ice cream, tent and campfire became whole things only afterwards.

**Ten more, all unknown to the kit** (camera, grand piano, submarine, wishing well, telescope, hot dog cart, cuckoo clock, coffee machine, catapult, birdhouse), to find a general remedy. As Bob stands: 1 good, 7 passable, 2 weak. With a brief a fifth longer (a written plan of parts and measures, three sizes of detail, a richer example): 0 good, 5 passable, 5 weak. More parts came, but not in the right places, so that brief was left out. So was a measured finding “only 8 parts, it looks like toy blocks”: the one test of it failed for another reason, so its use is not shown.

**Placing a part by its neighbour, tried and left out.** The kit got `in_front_of=body, spot=(.8,.8)`, corners, rings, lines and a finding for hidden parts; it did what it should, and the helpers used it at once. Fifteen wishes (the ten above, sewing machine, typewriter, toy train, fire hydrant, wheelbarrow), each way run once, two answers each: as Bob stands 3 good, 8 passable, 4 weak; with the new words 0, 6, 9; with a list of parts and a richer example besides (brief at 2,210 tokens, over its limit of 1,900) 2, 6, 5 and 2 without a picture. The bar was 4 good and at most 2 weak. The judge was the maker: the first comparison was shuffled and unlabelled, in the second the old pictures were already known. Those 45 runs showed one thing worth mending: six answers were lost, five to a material such as “stainless” or “hemp” and one to `ground=` in the studio. Both are now understood, and an unknown one gives plain grey and a note; what that brings was not measured blind.

What helped most: whole things that are right as they are; reading `bob.` words without `bob.`, questions like `hasattr(bob, …)`, moods and views by other names; and pieces that hang a little off are put against what they belong to (Bob tells the maker so).

## Tried with real programs

- Blender as a Python module, 5.3.1, 5.0.1 and 4.2.23, on Linux without a graphics card: pictures on all three, films on all three, the escapes on all three. Exports were read back: STL (4.2), GLB, FBX, OBJ, PLY and USD (5.3), GLB and STL (5.0).
- The real Blender 4.0.2 from Ubuntu: 12 samples, the escapes, all whole things and the live script out of sight. That build has no denoiser, so its pictures take more samples and stay a little grainy. Older than 4.0, Bob says which version there is and that he needs 4.0 (the sentence was tried with a pretended 3.6).
- The real Blender 5.3.0 from Chocolatey on Windows (`programs.yml`, `only=blender`): found by itself, escapes refused, crate as FBX and GLB, stand to print, fox, island, fruit, film, the live script out of sight. All passed, also with the kit of the second job; a crate with its textures took about 100 seconds there.
- `test/blender.test.js`, `blender-guard.test.js`, `blender-wish.test.js`. Set `BOB_BPY` to a Python with `bpy` to run the real part; without it that part is skipped.
- `npm test` on Linux: besides the 22 of the spreadsheet detective, whose lock this PC's SQLite is too old for, five failed at first. Four were put right here or in the joined branch; the arrow keys in the settings ran out of time while the PC was busy, and pass alone. After the last merge only the files concerned were run again, not the whole suite.
- Every picture in `docs/90/blender` was looked at. Their sources, and more, are in `test/programs/blender`.

## Not tried

- **The live window on a real screen.** The Windows test PC has no graphics driver, so Blender could not open a window there. Its script was tried only out of sight (4.2, 5.0, 5.3; it leaves alone what the user has changed), and the hand-over between windows only with a pretend Blender.
- **The quick engine (EEVEE).** It crashes on every PC used here for want of a graphics card; the way back to Cycles works. Films with a real card are untested.
- Cycles on a graphics card; Steam, Scoop and portable copies of Blender; the pictures made on Windows (measured, but not looked at, as they could not be downloaded here).
- What the real model writes: no key was used. The blind test stands in for it. Nor were the shortcuts in `know/blender.js` tried in a window.

## Open points

- What the small model builds freely is still often plain or crooked. Neither a longer brief nor words that place a part by its neighbour helped: parts then touch, but the form is as poor, and with the easier words the sources got shorter (4 to 13 parts instead of 7 to 40). What did help each time was a whole thing that is right as it is, so a next try could be half-finished forms to change (a body on wheels, a case with a front, a thing on a stand). More rules did not help. Next in line after the last eight: windmill, treasure chest, cupcake, space suit, and a sleeping pose for animals.
- That a Blender is too old shows only when the first source is run, after one request was paid.
- Cars have dark, closed windows, and doors that do not open; the bus is plain. Under a vest or dress the shirt stretches when an arm goes up; a coat on a sitting figure ends open on the lap.
- An endless loop in a source is only ended by the time limit of six minutes.
- On a PC without a card a film of some seconds takes minutes; it is made coarser, and then cut short, to end within nine.

## Changes outside my own files, and decisions

- `parts/craft.js`: `covered()` asks `visual/about.js` what is up and since when; what was opened from the shelf counts as shown. Test in `test/craft.test.js`.
- `craft/source.js`: “done: no” at the end of an answer is no longer taken for done.
- `craft/maker.js`, `craft/index.js`: two optional hooks. `prepare` looks at their file before a word is written; `finish` does once, for the best version, what takes long.
- `parts/craft.js`: a tool with `sure: true` decides alone whether a follow-up is meant. Before, 38 of 99 good ones (“export it for Unity”, “can you make the ears bigger”) were shut out by their first word.
- A source may not read or write files, use add-ons or start scripts; the live window opens no port and takes only jobs that carry a secret word of that start.
