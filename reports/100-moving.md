# Moving pictures, websites, film titles, charts, 3D places, piano (branch b100/moving)

Findings making-4, making-5, making-7, making-8, making-10 and making-11. The model was a scripted stand-in throughout: what the real one writes with the new briefs is not measured.

## What a user notices
- **Moving pictures out of nothing** (new maker "motion"). Explainers, channel intros, a logo that comes alive, birthday videos with text, moving typography, racing bar charts, a presentation as a film, looping GIFs. Out come an MP4 with music, a GIF, or a page that plays in every browser. Without ffmpeg a film becomes such a page, and Bob says so. "Slower", "upright for TikTok", "now as a GIF" go on with the last one.
- **Websites and small apps look designed.** One line in the head brings typefaces, 14 colour worlds for day and night, icons, charts, movement, and pictures that Bob paints. A small tool stands in the middle of the window, what goes in beside what comes out, instead of in a corner of an empty page.
- **Titles in films** come in five looks (clean, editorial, bold, handwritten, cinema), each with an entrance of its own. In upright films the word that is being said lights up. New transitions: flash, slide, zoom.
- **Charts in notebooks** have one calm look for all, are sharp, and maps of colours have no grid across them. Names that lie on each other and legends that cover data are found.
- **3D models stand somewhere.** Beach, meadow, street, mountains, desert, with horizon, sun and what belongs there, by day, at sunset and at night. Windows, doors and signs lie in a bent body instead of standing off it (`inlay`).
- **A piano, guitar or harp alone** has two hands: a bass and broken chords that ring on.

## Sentences to try
- Make a 20 second explainer video about how vaccines work
- Make a gif of a bouncing ball
- Make an animated bar chart race of these numbers: …
- Turn my presentation into a video
- Make a website for my pottery studio
- Model an old camper van on the beach at sunset
- Write a quiet piano piece for reading

## Numbers
| What | 9.2 | now |
|---|---|---|
| Wishes for moving pictures that start the right maker (audit `wishes.js`) | 0 of 8 | 8 of 8 |
| All wishes of that list | 13 of 40 | 21 of 40 (the other makers belong to other streams) |
| Pottery website: the old source, weighed by the new measures | 10 by the old ones | 7.9 |
| Pottery website written with the kit | not possible | 10 |
| Water tracker: old source / with the kit | 10 / not possible | 8.6 / 10 |
| Rain piece for piano: lowest note | C3 | A flat 1 |
| Rain piece: energy below 130 Hz against the whole | -18 dB | -12.3 dB |
| Rain piece: score | 10 | 10 (the old measures did not hear the missing hand; now they do) |
| Trip film: score | 9.3 | 9.3 (did not move: its title and subtitle stand 2.5 s, too short) |
| Coffee notebook: score | 6.8 | 6.8 (did not move: sentences "to be written" and no limits: that is the scripted source, not the charts) |
| Camper van "on the beach at sunset" | sand only, windows standing off | sea, horizon, sun, palms, windows in the body (looked at) |
| The same moment of a film drawn 100 times | 30 to 38 differ at the edges (first version of this branch) | 0 |

A film of 10 s in 1080p took 134 s while eight streams shared this computer. A film of 10 s, one of 20 s and a GIF together took 145 s after the change to how frames are drawn, at another load, so the two do not compare. Not timed on Windows.

### Tokens
- motion: 1133 for its brief, +100 for a race, +292 for a stage of its own; only for such a wish.
- web pages: the chapter grew from 584 to 1091. In return the model writes less CSS; how much less is not measured.
- film about +60, notebook about the same, blender 1897 of 1900 allowed.
- Nothing is added to an ordinary turn. A day without such wishes costs the same.

## Eleven fresh cases, and what they showed
| Case | First | After mending |
|---|---|---|
| Story of a bakery's opening | 10 | 10 |
| Explainer about compound interest, "short" | 7.5, upright by mistake | 10 |
| Loading dots | 10, though the dots could not be seen | the critic now finds that; mended source 10 |
| Lighthouse on a beach in the morning | looked right | |
| Motorbike in a street at night | black before bright windows | lamps light it |
| Fox in a meadow | looked right | |
| Cinema titles | 8.6, too short to read | left, the finding is right |
| Heat map of visitors | grid lines through the map | gone; score 6.8 for missing conclusions |
| Bill splitter | 10, but plain: number small, page in a corner | centred, number large; a class that nobody knows is now found |
| Guitar waltz | 10 | 10 |
| Days left until a date | card much too wide | 9.3; "only 15 percent of the window used" stays |

Two of the first scores were 10 for something that did not look like 10. The scores here are weaker evidence than the pictures.

## Tests
- Related suites pass: motion, wishes, briefs, film, notebook, program, kit, music, critic, blender, studio, packs, saved, whole, all-parts.
- The nine tests with a real Blender passed on this Linux computer. Two of them, the one for places among them, passed again after the lamps of the street were added; the other seven were not run again.
- One test of mine ("any moment can be drawn in any order") failed about one time in five. The cause was real: layers kept a place between two pixels. Frames for a film are now drawn without layers. The test draws the page the same way.
- `test/review-craft-jobs.test.js`, "what gets ready beside it ends with the job", failed several times in the full file while the computer was overloaded (it waits 4 s) and passed alone, here and on the untouched checkout. In the last run of all related files it passed with the rest. Not changed; it depends on time.
- An expectation changed: `test/craft-notebook.test.js`, `cells[2]` became `cells[3]`, because the cell with the look now stands in front.
- The whole `npm test` was not run on this branch.

## Not reached
- Nothing here ran on Windows: the fallback to the encoder `h264_mf` when ffmpeg has no libx264, the typefaces handed to ffmpeg (`fontsdir`), Blender's places on a slow graphics card.
- A speaking voice in explainers. They have music and words on the screen only.
- Pictures of a presentation do not go into its film, only its words.
- A place in 3D is always one of five. Forest, city from above, snow and under water are not there.
- The shop windows of the street at night are still plain bright panes.

## For whoever joins
- `papers`: the table `MAKES` in `src/main/parts/craft.js` needs a line for `motion`. Until then only `wants()` of the tool starts it. `papers` may also have drawings of its own that overlap `src/main/craft/motion/art.js`, which the web kit uses.
- `rooms`: the names of kinds in `src/renderer/home/studio.js` (`NAMES`) want "motion".
- Shared tests with one entry added each: `test/craft-wants.test.js`, `test/briefs-b.test.js`.
- `src/main/craft/audio/hear.js`: each caption also carries `words` with their times.
- `src/main/craft/film/render.js` no longer exports `lines`.
- New in the installer: `assets/film/*.ttf`, 271 KB, licences in `assets/LICENSES.md`.
- `src/main/craft/blender/bob/places.py` is copied out with the rest by itself.
- The critic is stricter with web pages, notebooks, solo piano and 3D scenes out of doors. Expect lower first scores for the same source, and more second rounds.
