# Maker: parts to print, circuits to build, and Tinkercad

## What a user notices
- **Exact parts.** “Design a phone stand I can 3D print” gives, after a minute or two, a 3MF for the slicer, an STL for each part, an OpenSCAD file with the same numbers to change, an OBJ, an SVG for the laser when it is flat, a drawing with measures and a cut through the middle, and a page that says which Tinkercad shapes to place where. No program has to be installed.
- **Checked like a print shop would.** Closed, stands, does not tip, fits on the bed, walls, overhangs, bridges (with the place), whether a lid fits and how much play there is, material and time. What is wrong goes back to the model before the user sees it.
- **Ready pieces** the model only has to name: boxes and lids, gears, threads and screw caps, hinges, snaps, screw holes, honeycombs, laser boxes with tabs, letters as wide as wanted.
- **Circuits.** “Make a traffic light with a button for walkers” gives a wiring guide with breadboard picture, circuit diagram, steps, parts list, sketch (`.ino` or MicroPython) and a project for Wokwi. Before that Bob has run the sketch on the PC, pressed the buttons and turned the knobs, and checked currents, pins and resistors. Uno, Nano, Mega, ESP32, Pico or no board at all.
- **Tinkercad.** In Circuits Bob looks at two or three holes and works out all others, so wires hit; `tinker shape` and `tinker circuit` give the steps to build there what he has designed. He knows 14 maker programs by task (Tinkercad 3D and Circuits, Fusion, Onshape, SolidWorks, FreeCAD, OpenSCAD, KiCad, Fritzing, Wokwi, Arduino IDE, Cura, PrusaSlicer, Bambu Studio and Orca).

## To try
“Make a box with a lid for eight AA batteries” · “make it 10 mm taller” · “Make a laser cut box from 3 mm plywood, 100 x 80 x 60 mm” · “Make a small jar with a screw lid” · “Make a traffic light with an Arduino” · “Build it in Tinkercad” · “Connect a5 to pin 8” · “The corners come off the bed”

## Measured
**Shapes**
- Eight kept designs (box with lid, clip, gears, hinge, tag, phone stand, planter, bracket) and 20 fresh ones from the trial loops: every STL closed with one winding (trimesh), sliced by PrusaSlicer. Volume against OpenSCAD: at most 0.005% apart; laser boxes with a word 0.02 to 0.03%, as that OpenSCAD sets letters closer.
- 1629 random combinations of solids against a slower first version: no open edge, no other volume.
- The eight take 1 to 4 s each, a jar with a thread up to 9 s. Material within 6% of the slicer from 20 g up, 12 to 43% too high for smaller parts.
- Whole way through `craft/maker.js`: 20 wishes by two helper models of different size, all 20 finished. Only the look at the picture is a matter of taste (6 to 8 of 10); four repeated after the brief was improved came out better built, but one hook kept an overhang that Bob names.
- 16 sources written by the small model without any feedback: all ran, 6 or 7 had grave faults (lids in the air, tipping), and the checks named them.
- Wishes: 57,770 sentences from the tests of all streams read by both tools; what was taken wrongly was mended, no wish is taken by both.

**Circuits**
- 14 of 14 example sketches and 7 of 7 fresh ones for the Uno compile with avr-gcc and the real Arduino core (`arduino-cli` could not be loaded here). They include blink, traffic light, debounced button, ultrasonic distance, servo, DHT with LCD over I2C, motor with driver, RGB with PWM.
- Bob's run against the real machine code in avr8js, 8 circuits: blink within 0.05 ms, buttons 1.4 ms, motor pins 4.3 ms, servo within 1 degree, same text on the LCD.
- Voltages against ngspice, 500 random circuits: at most 1.1 mV apart wherever more than 0.1 µA flows.
- 10 good circuits: nothing found. 8 poor ones: every fault found. 66 of 70 official Arduino examples run; for the other 4 he says that he cannot.
- Breadboard and diagram read back from the picture: same nets in all examples and thousands of random circuits. About 7% of the random ones do not fit on a board, which he says.
- Ten fresh wishes the whole way: 10 of 10 finished, 8 to 9 of 10.

**Tinkercad's window** (a pretend canvas, holes from Fritzing's part files and KiCad's footprint, seen holes up to 2 px wrong)
- 8000 of 8000 holes right at 9 to 40 px between holes, 99% inside the drawn hole; 2000 of 2000 on a real page in Chromium. At 4 to 9 px he refuses four of five and asks to zoom; 3 of the 418 places he gave were one hole beside.
- One of three holes miscounted: noticed in all 2000 cases. With only two holes 308 of 2000 clicks were wrong, so he asks for a third.
- 200 random models (over 1000 shapes) and 150 nested designs carried out from the typed words alone: within 0.02 mm, material in the same places.
- Guides: 51 of 51 requests right, under 200 tokens on average; the older cases unchanged.

## Tried with which real program
OpenSCAD 2021, trimesh, PrusaSlicer (slices every 3MF), avr-gcc 7.3 with the Arduino core 1.8.6, avr8js, ngspice 42, Wokwi's diagram linter (an earlier state: no error; not repeated at the end), Chromium. Before this there was nothing of the kind in Bob, so there are no numbers “before”.

## Not checked
- **The real Tinkercad**: its site is blocked here. So not confirmed: that its breadboards have Fritzing's measures (hence the third hole), the order of + and - on the rails, whether ctrl+d repeats a typed move, the names of parts in its list, the digits for wire colours.
- No real printer, laser or breadboard; no real Fusion, SolidWorks, Cura or Bambu Studio (their guides come from help pages, partly from general knowledge).
- The replies in the trial loops came from a helper model that played Bob's model, not from the user's own; Windows was not run.
- No board was wired or flashed. ESP32 sketches were not compiled, MicroPython ran only in Bob's own interpreter, and no project was opened on Wokwi's site.
- The whole test suite: 7,352 tests, 48 not passed. 3 were mine and are mended, 1 was a new test with a wrong expectation. 43 fail the same way on the shared branch in this container (its Node has an older SQLite; proofreading waits for a program that is not here). The last one: see “rival notes” below. After that only the tests near the changes were run again.

## Open points
- **Overlap with the Blender tool** (its branch, as of today): it also takes plain “… to 3D print” wishes such as “design a phone stand I can 3D print” and would win by order. When merging, useful parts to print should go to `shape`, figures and sculptures to `blender`. `test/maker-wishes.js` has the sentences.
- `craft/maker.js` does not show the model the result of its last change, so the last version has no score and no closing sentence. Not my file.
- Letters are Latin only (Liberation Sans, which comes with pdfjs-dist).
- No KiCad or Fritzing export: it could not be proven to open with the same nets, so it is left out.
- “Never went on in the run” is a hint: in a game of chance a light may not have had its turn. References (`int &x`) and unknown libraries are said to be “not simulated”; wiring is still checked.
- Circuits with eight modules or more make a wide picture with small writing.
- `sense.test.js`, “rival notes”, fails as soon as any craft tool exists: `packs/craft.js` speaks up at the word “flash cards”, which belongs to the widgets. One word to take out when merging.
- `self.test.js` wants words for the settings `critic`, `craftOk`, `craftPlaces`; it fails the same on the shared branch.

## Changes outside my own files
None. New: `craft/shape`, `craft/circuit`, `craft/tinkercad`, `craft/tools/shape.js`, `craft/tools/circuit.js`, `critic/measures/shape.js`, `critic/measures/circuit.js`, `know/maker.js`, `packs/tinkercad.js`, `parts/tinkercad.js`, their tests and `docs/90/maker`.
