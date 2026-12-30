# Tinkercad window and maker guides: notes for the report of `maker`

**What a user notices.** Bob knows 14 maker programs by task: Tinkercad 3D and Circuits (told apart by the page title), Fusion, Onshape, SolidWorks, FreeCAD, OpenSCAD, KiCad, Fritzing, Wokwi, Arduino IDE, Cura, PrusaSlicer, Bambu Studio and Orca. In Tinkercad Circuits he no longer guesses where a hole is: he looks at two or three and works out the rest. Bends of wires avoid holes, parts and the ends of other wires.

**To try.** "Build a circuit in Tinkercad where an LED blinks", "Connect a5 to pin 8", "Export this as Gerbers", "The corners come off the bed", "It says access is denied when I upload".

**Files.** `know/maker.js`; `craft/tinkercad/boards.js` (geometry), `canvas.js` (`locate`), `wires.js` (`route`), `circuit.js` (`plan(plan, seen)`, `lines`), `solids.js` (`plan(parts)`, `lines`); `packs/tinkercad.js` (the lines `holes`, and `tinker shape` / `tinker circuit`: the steps for what these tools made last), `parts/tinkercad.js`.

**Measured** (pretend canvas; its holes come from Fritzing's part files and KiCad's Uno footprint, not from the planner's tables; seen holes up to 2 px wrong in x and y)
- 8000 holes asked for in four settings (three holes seen; turned by 30 degree steps and up to 5 degrees more; mirrored; two holes seen), 9 to 40 px between holes: every place that was given was right, 99% inside the drawn hole itself. With only 4 to 9 px between holes he refuses four of five times and asks to zoom in; 3 of the 418 places he did give were one hole beside.
- A page in Chromium tests 2000 clicks with `elementFromPoint`: 2000 on the right circle.
- One of three holes miscounted by one, 12 px or more apart: none of 2000 gets a place, all are asked to look again. With only two holes seen, 639 of 2000 such mistakes went unnoticed and 308 clicks were wrong, so the model is told that a third hole would prove it.
- Uno: 60 layouts x 31 pins, all right, also over the 4.06 mm gap between 7 and 8.
- 3D: 200 random models with over 1000 shapes, carried out from the typed words alone: every solid and hole stands within 0.02 mm, and there is material in the same places. The same for 150 random designs with groups inside groups (30,000 points). `solids.plan` takes what `shape/native.js` lists as it is.
- `tinker circuit`: the good Uno circuits of `test/circuit-examples.js` and one with a 74HC595 and eight LEDs, planned by `craft/circuit/breadboard.js`: the nets, read back from the drawn board, are the same, the clicks of all wires hit the right holes, and chips lie the right way round. For that the rows are renamed (a and j change places) as long as `breadboard.js` draws a at the top with 1 on the left; real boards and Tinkercad have j there. **Without the same change its own hole names put chips mirrored on a real breadboard.**
- Guides: 51 requests, right program and line in all, 165 tokens on average; the older 225 cases are unchanged.

**Not confirmed, as the real Tinkercad could not be reached** (its pages are blocked here)
- That its breadboards are drawn to the same measures as Fritzing's, and in which order + and - lie. So rails need one hole that was seen, and the fit is checked with the third hole.
- Whether typing into the ruler's boxes counts as the move that ctrl+d repeats (help says "transform the copy"); the step says what to do if not. Whether hidden shapes stay out of ctrl+a. Whether the ruler shows a height box (otherwise d and ctrl+up).
- Which digit gives which colour to a wire; names of parts in the list of Circuits (from memory; the search finds them by a word).
- From general knowledge, not from a source found: menus of Fusion, SolidWorks, FreeCAD and Fritzing beyond the keys, b and u in KiCad's board editor, tabs of the slicers.

**Sources.** Tinkercad shortcut sheets (images.tinkercad.com, assets.ctfassets.net), help centre (wiring, importing 3D models, importing 2D designs, moving shapes, duplicate and repeat, circuits workspace), blog (official guide to Circuits, 22 tips, Codeblocks guide); Fabbaloo and Hackaday 2025 on new features; Autodesk Fusion shortcut page; Onshape help; docs.kicad.org 9.0; help.prusa3d.com; wiki.bambulab.com; docs.wokwi.com; Ubuntu packages fritzing-parts 0.9.6 and kicad-footprints 7.0.11.
