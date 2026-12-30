# Pictures and design (stream `picture`)

Branch `claude/bob90-picture`. Nothing here was tried with a real key, so what the model itself writes is not proven.

## What a user notices

- **Bob designs by himself, with no program**: posters, flyers, logos, thumbnails, posts, stories, carousels, cards, invitations, menus, covers, product pictures. He gives a PNG in the exact size, a PDF for the printer with 3 mm bleed (paper sizes), a layered PSD, an SVG for logos, and other sizes on request. The model writes one page; a hidden window without network and scripts draws it. Ten new typefaces come along (0.45 MB, all OFL).
- **He looks before he says done**: contrast letter by letter from the pixels, cut, tiny, hidden or colliding words, torn phone numbers, facts left out or made up, margins, safe zones of stories, photo resolution. An art director's rubric does the rest.
- **Photoshop from the inside**, no mouse, no window in front: 57 steps in one small language, never free code. One line is one undo.
- **GIMP without its window**, one photo or a whole folder; originals are only read. **Photopea** opens ready to work; own files only after a question, and chosen by the user in Photopea's own dialog.
- **He knows the windows**: 73 jobs for Photoshop, 14 GIMP, 8 Photopea, 12 Illustrator, 8 Affinity, 9 Krita, 8 Inkscape, 17 Lightroom.
- Changing a real person's face, body or clothes to mislead or degrade gets a polite no, in all three ways.

## Sentences to try

“Make me a poster for our jazz night, Friday 12 June at 8 pm, tickets 15 dollars, A3” · “in blue” · “square for Instagram” · “I need a logo for my coffee roastery Northbound” · “Make an Instagram carousel with 4 slides about sleeping better” · “Edit my photo lake.jpg with GIMP: brighter, and straighten it” · with Photoshop in front: “remove the background”, “what layers are there”, “export this as a PNG”.

## Numbers

| | before | now |
| --- | --- | --- |
| Photoshop guide | 1 short entry | 73 jobs |
| Files of a design | a picture | PNG, print PDF, PSD, SVG |
| Example designs with a grave fault by measure | – | 0 of 18, after mending |
| Wishes sorted right in the test | – | 81 for, 114 not for; follow-ups 47 and 69 |
| Time for one look (Linux, 4 cores) | – | 1 to 9 s |
| Time for all files | – | 2 to 9 s; A3 with grain about 20 s |

The twelve best are in `docs/90/picture/`. Their sources, written by hand as a good model would, are in `test/picture-designs/`. Looking at them by eye found what the measures had missed (letters grown together, a y in the line below, a wrong last pixel column); each has a measure or a test now.

## Tried with real programs

- Chromium, and Electron 45 on Linux without a screen: 3 designs with all files; a page's requests to the network are blocked, and under the policy of a design a script does not run.
- PSD: psd-tools shows the same picture; GIMP 2.10.36 opens it with named layers.
- PDF: page and trim boxes, bleed and text read with PyMuPDF. QR codes read with OpenCV.
- GIMP 2.10.36 and 3.2.2 on Linux, without a window: every step, pixels checked. A 2-megapixel photo with 7 to 8 steps takes 5 to 7 s, a 24-megapixel one 26 to 30 s, a folder of 20 about 40 s. The photos were generated, not real ones.

## Not tried

- **No Photoshop here.** Its scripts were read by an ES3 parser and run against a stand-in for its objects that we wrote ourselves from the documentation. That proves the logic, not Photoshop's answers. The ES3 check was run by hand and is not among the tests. To try first on a PC that has it, since these come from memory: `select what=color`, `what=ellipse` and `what=layer`, `cutout color=`, `mask from=none`, artboard colour, `heal` on a smart object, `glow`, `smart`; then `undo`. A job in the background with Photoshop has no test.
- Windows as a whole: the hidden window, GIMP and where it lies on Windows (the Microsoft Store one is a guess), HEIC and raw files in GIMP. No Windows run was started (`[skip ci]`).
- Menu paths: the keys of GIMP, Krita and Inkscape come from the programs' own files; much of Affinity, Illustrator and Photopea from general knowledge and search summaries.
- **Photopea itself**: its site could not be reached. The form of the address comes from search excerpts and was run against a stand-in. Open one by hand before a release.
- Photopea's claim that files stay on the PC is its own; Bob says so and asks.

## Limits, and what is open

- Words in the PSD are pixels, not type that can be edited. PSDs with grain are large (A3 about 50 MB).
- The print PDF is RGB; only Photoshop makes CMYK. The bleed is the mirrored edge of the design.
- The new typefaces hold Latin letters only; other scripts fall back to what Windows has.
- Photoshop can be stopped between two steps, not within one. In the background it is only there while Office can be reached, as both hang on one switch.
- Faces that text covers are not found by measure; the art director is asked to look for them.
- “A poster of a tiger” and birthday cards stay with the picture painter (`art`).

## Changed outside my own files

**When the streams come together**, `craft/maker.js` will conflict: seven streams touch it. Take the critic's version, which passes `given` already, and put my `if (tool.finish) { … }` block right behind the line that picks the best version, with the same arguments that `tool.make` gets. Without it a design has only its first look, and no files for print. In `parts/craft.js` the longer `ON` list wins.

`src/main/craft/maker.js` and `craft/index.js` (what was given reaches a tool; optional `finish` writes the files only for the version that stays), `src/main/parts/craft.js` (more sentences count as going on with a piece, for every tool), `src/main/parts/video.js` (a thumbnail to design is not a video search), `src/main/know/make.js` (Photoshop moved out), `src/main/crew/commands.js`, `crew/hand.js`, `src/main/parts/crew.js` (Photoshop for jobs in the background), `src/main/parts/undo.js` (undo inside Photoshop), `src/main/packs/craft.js` (flashcards alone do not bring its notes), `test/routes.js` and `test/corpus/parts.js` (logos, posters and thumbnails go to the design desk), `test/all-parts.js`, `assets/LICENSES.md`.

## Tests

The whole suite ran here in three parts at once, on a busy machine: 22 tests of the spreadsheet detective fail because this Node (22) is too old for them, it has no `setAuthorizer`, and they fail the same way without my changes; 20 of the spelling tests stop the same way without my changes; four that depend on timing failed under the load and pass alone. One in `self.test.js` fails since the shared base has settings without a description (`critic`, `craftOk`, `craftPlaces`), which this stream did not add. Three were mine and are mended: craft notes that came along with flashcards, a logo that the list still expected at the painter, a Photoshop guide that was too long. After that our tests and those next to them ran again (602 pass, none fails), not the whole suite. Ours: `picture`, `picture-wishes`, `pictures-know`, `photo-gimp` (skips without GIMP), `photopea`, `photoshop`, `photoshop-people`. In real Electron: `test/design-electron.js`.
