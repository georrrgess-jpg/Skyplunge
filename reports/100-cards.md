# Bob 10: tasks, widgets, the board, answers, guides, learning

## What is different for the user
- **Tick a task and it travels.** It stays where it was for a moment, its tick arrives, then it goes over to Done and the others close up behind it. Tick several in a row and they go together. Adding, deleting, undoing and editing open and close a gap; the panel grows with them.
- **Widgets** fold, unfold, take another size, get and lose lines as one thing. The words never stand outside their paper, also at sizes S to XL.
- **The list while he is taught, the card for a video, the notes over the screen**: the glass takes its new size once and what is in it goes along. The guide's ring and card glide from one place to the next.
- **The picture board** turns from one picture to the next without a cut, also when their shapes differ, and buttons stay where they are.
- **Answers and questions under the bar and on the sheet of everything**: No and Yes, Copy and More stay in place while the card grows; what goes fades, and the others close up.
- **A press meant for something else no longer says Yes** to a question that came less than a quarter of a second ago. This was found with a fresh case and was so before as well.
- **Tooltips** go along from one button to the next instead of vanishing and popping up. The small card beside the text fades.
- **Holograms**: the next one fades in over the last, one that closes draws back, and the keys glide.
- **Learning with cards was broken and is mended.** In 9.2 the Studio's round play button has the same class name as the table one learns at, and its style sheet is on every page. So the quiz, the pairs and the exam were a column about 200 points wide with dark words on dark. Now it is a proper page again, and question, answer and next question go over into each other: what one has just read neither shrinks nor moves.
- **The introduction** goes from step to step as one page.
- Less motion: nothing travels, things fade within a tenth of a second. That also was not so for some signs before (`theme.css` missed `::before` and `::after`).

There is nothing new to say or press.

## Numbers
96 changes, filmed at sixty pictures a second with `test/motion-film-cards.js`, the same rig on the version before and on this one. Rough is a change in which anything pops up, vanishes, jumps or is cut to other words.

| | before | now |
|---|---|---|
| rough changes | 77 of 96 | 14 of 96 |
| pops up / vanishes | 234 / 402 | 26 / 21 |
| jumps | 369 | 1 |
| cut to other words | 39 | 0 |
| most of its way in one picture (middle of all changes) | 29 % | 14 % |

| rough, of | before | now |
|---|---|---|
| tasks 21 | 19 | 1 |
| widgets 15 | 11 | 2 |
| teaching and video 6 | 6 | 0 |
| guides 6 | 5 | 0 |
| drawings 4 | 1 | 0 |
| board 9 | 7 | 3 |
| tooltips and card beside the text 5 | 2 | 1 |
| answers and questions 9 | 7 | 1 |
| sheet of everything 8 | 7 | 1 |
| learning 10 | 9 | 4 |
| introduction 3 | 3 | 1 |

- I made this rig and its limits, so it is kind to me. I looked at the sheets of pictures of each group.
- **The 14 that are left** are named in `test/motion-cards.test.js` (`KNOWN`, `PASSES`). Most are what a growing edge uncovers, or a button that is built anew and moves, which the rig takes for another one (22 of the 47). The number that vanishes from the small card beside the text is real.
- **On a busy computer five changes under the bar jump.** In one run with other work beside it answers and questions had 83 jumps, in three quiet runs none. The strip goes by the clock, so a picture that comes late is made up for at once. How it steps has not been changed, so I expect the same of the version before, but did not see it there.
- Holograms are not in this count: they were looked at with pictures, and a test holds that the old one goes and cannot be pressed.

**Ten fresh cases**, written after building: another order, a title that becomes long, a list emptied, a widget renamed, a step reworded, a guide that ends half way, an answer that fails, another question on the same card, two tasks gone at once, a quiz ended in the middle.

| | before | now |
|---|---|---|
| rough | 9 of 10 | 3 of 10 |
| pops up / vanishes / jumps / cuts | 30 / 38 / 17 / 6 | 1 / 2 / 1 / 0 |

The count on an emptied widget has been mended since. A title that takes a second line still moves up by 6 points at once, and the beak of a guide goes at once when it changes sides.

**Work for the computer**, `test/deck-bench.js`: about as before. With answers under the bar the page is busy 24 % of the time (24 % before), on the sheet of everything 16 % (16 %), and 95 of 100 changes take less than 6.1 ms (5.2 ms) and 2.1 ms (1.4 ms). At rest nothing is drawn.

## Not reached
- **Menus that vanish and the cut from dark to light** (findings motion-12): they are in `kit.js` and `themes.js`, which stream `rooms` has. I did only the less-motion part.
- The overview of the Study page (decks, plan, editing a card) is still drawn anew in one go. Only the way into a quiz and out of it fades.
- Notices are toasts of `kit.js`: with `rooms`.
- Curves of their own are left where something is swept or drawn: `here.js`, `play.js`, `refs.js`, `work-frame.js`, the board's camera and lift, `deck-river.js`.
- Nothing was seen on real Windows.

## When joining
- `src/renderer/motion.js`: also changed by `rooms`. Mine: `vanish`, `boxOn`, `rectOf` in the px of a zoomed widget, copies keep the shells as they were, a gap that is still opening, `place` leaves `.parting` alone, `flow(..., { many })`. Both sides touch the lines around `opened` and `const next = pushed…` in `flows`: `rooms` looks up through the parents (`ups`), I made it a function `under(n)`. Put the `ups` into `under`.
- `home/study*.js`, `study.css`: nine class names now begin with `sy-` (ask, card, chip, foot, more, play, ring, time, turn). A test holds that Studio and Study share none. `home.css`: only the two lines of the old `step` animation; `rooms` has the rest.
- `rooms` also has a quarter of a second on the first page before a yes counts: the same rule as `unread()` in `deck-kit.js`.
- `src/renderer/tasks.js` is also changed by `goals`, `island.*` by `carry`.
- `deck-kit`, `deck-things` and `deck-river` are used by the Workshop as well.
- A quarter of a second is short for somebody who waits for the question with the finger on the button: they press once more.
- **To try on real Windows:** the writing card (its window lets the mouse through for 130 ms while it fades, then hides), widgets at sizes S, L and XL and with larger words, dragging and pulling them, guides over real programs, the board dragged and resized, tooltips at the edge of a window, holograms on a real graphics card, `test/windows-study.js` (names changed).
- New: `src/renderer/sheet.js` (a small panel that grows with what is in it), `src/renderer/canvas-turn.js`, `test/motion-film-cards.js`, `test/motion-cards.test.js`. `ONLY='tasks|widget' node --test test/motion-cards.test.js` runs a part of it; all of it takes about five minutes on a busy computer.
