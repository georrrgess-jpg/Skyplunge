# The ring, measured

**What is under the pointer.** `node test/ring-kinds-bench.js [folder]`, with the marked sentences of
[Recognizers-Text](https://github.com/microsoft/Recognizers-Text) (MIT; fetched, not kept here). Half of them were looked at
while the rules were made, the other half were only counted. The pointer is on the thing itself, or on words beside it.

| | tuned | held out |
|---|---|---|
| words beside something else are text | 100 % of 278 | 99.7 % of 325 |
| phone numbers | 91.6 % of 167 | 91.6 % of 190 |
| links and mail addresses | 75 % of 24 | 88.9 % of 27 |
| amounts | 77.4 % of 93 | 71.8 % of 103 |
| dates with a day and a month | 90.5 % of 21 | 67.7 % of 31 |

Before the rules were changed on the tuned half, the held out one gave 61.6 % for phone numbers, 57.3 % for amounts and 45.2 % for
dates. What is missed gets the six places for words, and nothing is lost by that: he prefers it to a wrong guess. Most of it is
amounts written out ("thirteen dollars") and numbers without a word such as "phone" before them. Read from the screen instead
of told by Windows, amounts are at 66 %, as they may be broken over two lines. That was done without reading mistakes: the reader
of Windows does not run where this was measured.

**From the press until the ring is painted.** `BOB_TEST=test/ring-bench.js electron .` in the real Bob, on Linux with a pretend
screen and without a graphics card: median 33 ms, 95 of 100 within 58 ms, the longest 69 ms, 60 times. The goal was 100 ms.
With other work keeping every core busy (load 27 on 4) it was 40, 80 and 172 ms: then a few openings miss the goal.
`windows-ring.js` measures the same on a real Windows desktop.

**Twenty everyday things**, from the pointer on the thing until it is done. Bob's own time is measured (13 to 19 ms besides
the flick). The hand is *reckoned* with the keystroke-level model, not measured with people, the steps are in `ring-ways.js`,
and all waits for programs and pages are left out of the way by the menus.

| | the middle one | all twenty |
|---|---|---|
| ring, holding Win+Shift+X | 3.7 s | 74 s |
| ring, holding a side button | 2.7 s | 53 s |
| by the menus | 9.7 s | 169 s |

With the keys the ring is faster in 14 of the 20, with a side button in 19. It is **not** faster where the right-click menu has
the thing in its first list (copy, look up, copy a picture or a link, zip: 2.9 s), and opening a link is one click anyway.
Whoever knows Ctrl+C or Win+Left is faster with those.
