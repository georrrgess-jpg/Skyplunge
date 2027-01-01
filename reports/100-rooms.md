# Bob 10: his window

How the pages, Settings, the Workshop, Studio, Start, History, lists, folds, menus and the finder change. Built on `src/renderer/motion.js` (see `100-motion.md`).

## What is different for the user
- **Pages.** One page fades out while the next comes from the side on which it lies. The sign of a tool that was pressed goes along to the head of its page, and back again.
- **Settings.** The list at the side and the sheet beside it change their width as one movement; the words stay on their ground. Chapters follow the direction of the list.
- **Workshop.** Choosing a job, a question, an answer, a step, a new job and an ending: whatever stays keeps its place or slides there, and the cards grow with what is in them.
- **Start.** An answer, a task, a job or something that needs a yes pushes the rest of the page along. The line below the list at the side changes its words softly.
- **History, lists, folds.** What stands below goes along when something comes, goes or opens. "Undo" and "Delete it?" take the place of the row without a jump.
- **Finder.** The box grows and shrinks with what is found. Menus, dialogs and short messages leave instead of vanishing.
- **Dark and light** fade over instead of switching from one picture to the next.
- **A yes needs a quarter of a second.** A question that has just come up under the mouse does not take a press that was meant for something else, in the Workshop and on Start. The keyboard works at once.
- A press counts at once everywhere. What is seen leaving is only a picture, which takes no clicks and is not read out.
- Less motion: everything only fades.

There is nothing new to say. Bob's face and shape are not touched.

## Numbers
Filmed at sixty pictures a second with the clock stopped, `test/motion-film-home.js`, the same rig on 9.2 and on this branch. I made these cases and limits, so this is the kinder of the two counts.

| 54 changes | 9.2 | now |
|---|---|---|
| rough changes | 45 | 22 |
| pops up | 333 | 31 |
| vanishes | 795 | 40 |
| jumps | 506 | 33 |
| cut to other words | 5 | 3 |
| together, without what is only covered | 1639 | 107 |
| together, with it | 1644 | 204 |

- Twenty of the jumps are in the list at the side: nine of 6 to 7 pixels when Settings opens, eleven when the narrow list opens its names over the page.
- The three cuts are in the hint line of the finder, which changes its words with each letter.
- The finder jumped once (its box took its new height at once) in one of six films, the one taken under the heaviest load. It did not happen in the others, reading the code gave no reason, and I do not know the cause.

- "Covered" is what the edge of something runs over on its way. It is counted, and shown apart.
- What is left on purpose: a page under screen protection leaves without its words (27 of what vanishes), because the protection ends when the page is left.

**Ten fresh cases, thought of after the building**, counted apart and without what is covered: History with something new and with nothing found, two chapters in a row, a window of 760 pixels, the light look, a job and a question within 70 ms, Settings and straight back, "Show 3 more", a page chosen in the finder, a job that drops out.

| | 9.2 | first try | after mending |
|---|---|---|---|
| pops up, vanishes, jumps, cut | 707 | 86 | 38 |

Most of what is left is Settings opened and left again within a fifteenth of a second: the names in the list at the side, which are just on their way back or out, vanish at once and leave only the signs for about 50 ms.

**The analyst's rig, 25 changes in the window**

| | 9.2 | now |
|---|---|---|
| rough changes | 17 | 15 |
| pops up | 176 | 74 |
| vanishes | 259 | **266, did not move** |
| jumps | 189 | 49 |
| changes size at once | 24 | 15 |

"Vanishes" stays because that rig follows elements, and what leaves is a picture of the element: the element is gone at once, the picture fades. My own count, which follows the picture too, says 40 instead of 795 for its 54 changes. Of the 49 jumps and 66 pops all but a few are in one change, the opening of Settings. `100-motion.md` found that this rig's clock runs on for a moment after a change; with the clock stopped my films show nine shifts of 6 to 7 pixels there and nothing larger. What is true in its complaint: the buttons in the list take their narrow width at once. Only the chosen one has a ground on which that can be seen.

**What it costs.** Time from the press until the window has the next page ready, on a computer that did other things at the same time (load 7 to 40 on 4 processors). Middle value of five or six runs, with the lowest and highest:

| milliseconds | 9.2 | now |
|---|---|---|
| another page | 32 (25 to 36) | 39 (31 to 67) |
| Settings | 31 (27 to 37) | **59 (42 to 101)** |
| Start, when Bob's state changes | 1.0 | 2.8 |
| Start, when a job takes a step | 1.7 | 3.9 |

**So Settings is ready later than in 9.2**, by about 28 thousandths of a second here. It is the hardest change, as the list at the side and the page both take another size. This has to be felt on a real, slow PC.

## Tests
- New: `motion-film-home.test.js`, 43 tests. 36 films with limits for each change; less motion; a press counts at once; private pages leave without words; a question does not take a press in its first moment.
- Logic and window tests that touch these files: 976 tests, 958 pass, none fails, 18 are skipped here.
- 51 scripts that drive the window in a browser: 49 pass at once. `detective-ui.js` fails in the same way with the source of 9.2, so it says nothing here. `home-navigation-60-ui.js` failed in 2 of 17 runs because it sometimes read the page that was still fading; mended in the test, then 32 of 32.
- Not run: the whole suite, anything on Windows, anything with a real key.

Existing tests changed. Only what they look for: a picture that is still fading is left out (`:not(.parting *)`).
- `house.test.js`, `settings-ui.js`, `workshop-interaction-ui.js`, `menu-ui.js`, `start-hub-ui.js`, `studio-ui.js`, `documents-home.js`, `dinner-planner-ui.js`, `library-60-ui.js`, `home-navigation-60-ui.js`.
- `studio-ui.js` also looks for the exact words of a notice. On a busy computer the line for screen readers was found as well.
- `home-pages.test.js`: the pattern looks for the rule of the narrow list where it is written now, in `narrow()`.
- `motion-film.test.js`: `crew.js` has no curve of its own any more, so the list of exceptions is shorter.

## Mended on the way
- After another key was put in, words of the earlier one could have been seen fading for a tenth of a second. They are taken away at once. A test that was there already caught it.
- Private pages: a test compares the pages that hide from screenshots in `src/main` with those that leave without words, so that a new one cannot be forgotten.
- Escape right after a menu was not heard, as the leaving picture still counted as a menu.
- "Stop" of one job looked like "Stop" of the next and could have kept its old deed. Buttons of another job are always new.

## What is not done
- The field of the Workshop takes its other width at once when the first job begins or the last one ends.
- The lines between jobs that wait for each other fade in at their new place, they do not bend.
- Other pages with a list of their own (files, rules, memory) move only where they use the shared list, fold and question. I did not film them one by one.

## For whoever joins
**Files of others, changed in few lines**
- `src/renderer/motion.js` (motion): new `part()`; a picture of a list box keeps its choice; the shell of a fold is a `div`, as a closed one hides its content; new rows in a fold that opens respect the gap; what leaves is cut off by what moves up; while somebody types leaving takes 70 ms.
- `test/motion-film.js` (motion): waits for changes that take a moment, measures grounds drawn in `::before`. That last one is on only for the window (`film.grounds`). Turned on for the bar it shows one jump more: in `goes-off` the emptied list of jobs is 33 pixels shorter at once, faintly seen under its leaving picture. That belongs to motion.

**Rule for new pages.** A box whose colour is written as `--ground` needs the class `ground`, or it has none. A test that asks right after a change whether something is gone has to leave out `.parting *`.

**To try on real Windows**
- Dark to light and back, also with "Automatic" while Windows changes.
- Open Settings and go back, quickly and several times, on a slow PC and at 125 and 150 percent.
- A private page (Privacy, Paper): leave it while a screen recording runs. No words may be seen.
- The room for the scroll bar, which is now always kept, with the bars of Windows set to always visible.
- High contrast of Windows: Start, Workshop, the short message at the bottom.
