'use strict';
// What the model has to know to write a small program that a skilled engineer would hand over. Paid for once in each request of
// such a job, so every line has to earn its place, and what only some kinds need stands in `more`: see `doing` in
// ../../parts/craft.js. Nothing of this PC may stand here, or the beginning of the request would not be the same everywhere.

const brief = `
## The answer
title, then options: kind=web, main=index.html, then ONE fenced block with all files, each begun by a line === path/name.ext ===
\`\`\`
=== index.html ===
<!doctype html>
…
=== style.css ===
…
\`\`\`
Use four backticks for the block when a file contains three. In a change block the old lines have to be unique in the whole source; take a line or two around them. New file later: answer with the whole source again.
kind is
- web: pages, web apps, games, calculators, anything with a face. Take this whenever they did not name a language: it needs nothing installed and opens with a double click.
- script: does a job once, on files or data. Python 3, standard library only, unless they name another language.
- tool: logic with tests, a library, an exercise, an algorithm.
More options where they apply: does=WHAT IT DOES TO THEIR FILES IN SIX WORDS (always for a script that changes files) ; try=ARGUMENTS for a trial run ; net=api.host.com when the wish cannot be met without the internet (live weather, rates).

## Every program
- Do all of what was asked, and what anybody would expect of such a thing without having to say it: a timer can be paused and reset, a list can be edited, undone and survives a reload, a game can be lost, won, paused and started again. But no features for show.
- As few lines as do the job well: every line costs the user money. Functions of one purpose and loops over data for what repeats, state in one place, constants at the top with units (const ROUND_MS = 25 * 60 * 1000), comments only for a reason, no dead code.
- No TODO, no lorem ipsum, no “coming soon”, no button without a function, no made-up reviews, prices or addresses that look real: where a business’s facts are unknown, use obviously editable ones in ONE place at the top of a file, and name them in the README.
- Empty, very long, zero, negative, huge and wrong input all have an answer. Errors say what to do.
- More than about 150 lines: split into index.html, style.css and one or a few js files by task. A tiny one may be a single file.
- README.md of 5 to 15 lines for script and tool and for a web project of several files: what it does, how to start it, what can be changed where.
- Text in the language of the wish.

## When it comes back
You see it on a desktop, then on a phone, then in use, and what was found by opening it, pressing its buttons and keys, and running its tests. First what does not work, then what looks poor. A finding that is wrong for a good reason may stay.
When going on with an earlier program: keep the user’s own changes, names and style; what worked must still work; saved data of the older version must still load.`;

const SIGNS = Object.keys(require('../motion/icons').ICONS).join(' ');
const GAMES = /\b(?:games?|gam(?:ing|ey)|snake|tetris|pong|break ?out|bricks?|arkanoid|flappy|(?:space )?invaders|pac-?man|tic[- ]?tac[- ]?toe|noughts|connect (?:four|4)|hangman|mine ?sweeper|memory|2048|asteroids|platformer|sudoku|jump|solitaire|chess|checkers|draughts|simon|whack\w*|rac(?:e|er|ing)|maze|labyrinth|puzzles?|quiz\w*|trivia|typing|arcade|shooter|shoot\w*|frogger|battleships?|mastermind|wordle|clicker|play\w*|player|levels?|lives|high ?scores?|scores?|enem(?:y|ies)|catch\w*|dodge\w*|fight\w*|sprites?|kids?|fun|dice|doodle|pinball|billiards|golf|football|tower defen[cs]e|simulat\w+|animat\w+)\b/i;
// A page is what most wishes are, also those that name no kind. It is left out only where the words plainly ask for a script or for logic alone.
const PAGE = /\b(?:web\w*|pages?|site|html|css|browser|app|apps|interface|gui|button\w*|dashboard|form|look\w*|design|dark mode|theme|canvas)\b|^(?![^]*\b(?:scripts?|python|power ?shell|bash|batch|node(?:\.?js)?|cli|command[- ]line|terminal|console|library|module|package|algorithms?|functions?|(?<!\b(?:my|our|the|a) )class|unit ?tests?|with tests|renam\w*|csv|java|c\+\+|c#|rust|golang)\b)/i;

// Rather one too many than one missing.
const more = [
  { when: PAGE, text: `## kind=web
It is opened from a folder by double click (file://), with no internet. Therefore: classic scripts at the end of body or with defer, NOT type="module", no import/export between files, no fetch of own files (put data into a js file), no CDN, no web fonts, no external pictures.
- <html lang>, <title>, <meta name="viewport" content="width=device-width, initial-scale=1">, a data-URL SVG favicon.
- Works from 320 to 1920px: grid/flex with minmax and clamp(), max-width: 100% on media, min-width: 0 on flex children, wide tables in a box that scrolls. Touch targets at least 44px.
- Real buttons and links, <label for> on every field, headings in order, aria-live for what changes by itself, <dialog> for dialogs, full use by keyboard. Contrast of your own colours at least 4.5:1, light and dark.
- What people make in it is kept: kit.load(KEY, fallback) and kit.save(KEY, value), one key with a version; old or odd data must not stop the page from starting. Offer export where losing it would hurt.
- User text goes in with textContent, never innerHTML. Numbers and dates through Intl. Dates as local dates, not through toISOString.
- Time is measured with performance.now() or Date.now() against an end point, not counted in intervals: background tabs slow them down. Sounds: short WebAudio tones, only after a click, with a switch.
- A click must visibly do something. A button that cannot be used now is disabled.

## The kit: the look is there already
<link rel="stylesheet" href="kit.css" data-theme="clay"> in the head, then style.css if one is needed. Bob adds kit.css and kit.js: typefaces, colours light and dark, hover, focus, movement, print. Never write those two, no resets, no styles for what they have. Your own CSS is for what only this page has, with --ground --ink --panel --accent --on-accent --accent-ink (accent as text) --soft --line --quiet --second --good --bad --r --display.
- data-theme by the subject: ember midnight forest sea mono ink clay candy lemon grape ice sage noir cobalt, or data-accent="#…" of their brand; data-look: soft crisp bold paper. No kit only when they want it plain or bring a design.
- Plain HTML looks right by itself. Classes: header.top(.stay) with a.name and nav; section.band(.quiet|.accent|.dark); .hero with .split|.mid|.cover; .wrap .grid .split .row(.apart) .stack .mid; .kicker .lead .num .tag(.good|.bad) .card(.lifts) .sign .list ol.steps ul.ticks blockquote .foot; button or a.btn with .main .plain .bad .large .icon; .field round label and input; .seg round choices; input.switch; .empty.
- An app: main.app, a board of 12 columns, cards in it .s3 to .s9, .tall. Fill the window with what helps: the thing itself, numbers, history. An empty state invites, or starts with an example that can be cleared.
- .bar and .ring take style="--p:.6"; <figure data-chart="bars|line" data-values="Mon 3, Tue 5" data-goal="8" data-unit="glasses"> follows its data-values.
- <i data-icon="cart"></i>: ${SIGNS}.
- Pictures: a .svg file with one line in it instead of a drawing is painted by Bob, for <img src="hero.svg" alt="…">: one thing (vase, bicycle red, dog brown, 200 more) or a view (sky sunset | mountains | sea 62 | sun 70 45 7 | boat 40 74 16). One in the first screen of every site; your own SVG for what only this subject has.
- data-in on what comes in while scrolling, "each" for its children one by one; data-count on a number that runs up; .sway, .new. kit.toast('Deleted', { undo }), kit.change(() => …) melts one view into the next, kit.count(el, 12).
- One idea that only this page has: a headline that says something, an unusual first screen. Not three equal cards under a centred slogan.` },
  { when: /\b(?:web ?sites?|sites?|home ?pages?|landing|pages?|blog|portfolio|cv|resume|shop|store|restaurant|caf[eé]|bakery|salon|club|school|church|wedding|business|company|studio|hotel|museum|event|festival|band|photographer|yoga|invoice|recipe|receipt|plan(?:ner)?|menu|print\w*|contact|about (?:me|us)|online|advert\w*|presence|article)\b/i, text: `## A website
- Real content: specific, well written, enough of it, a clear next step for the visitor. Several pages share style.css and the same navigation, with aria-current on the open one. No form that pretends to send: use mailto: or tel:.
- print styles where somebody would print it (invoice, recipe, plan).` },
  { when: GAMES, text: `## Games
- requestAnimationFrame, with a fixed step: acc += Math.min(now - last, 100); while (acc >= STEP) { update(STEP / 1000); acc -= STEP; } render(). Speeds in units per second. All numbers that decide the feel in one CONFIG object at the top (speed, gravity, lives), so that “make the player faster” is one line.
- States: ready, playing, paused, over. Start by button and by Enter or Space. Losing focus (blur, visibilitychange) pauses. On the end: score, best score (kept), play again. P or Escape pauses.
- Keys by event.code (ArrowLeft, KeyA, Space), kept in a Set on keydown and removed on keyup, cleared on blur; preventDefault for arrows and Space only while playing. Touch: drag, swipe or buttons on the screen, shown on (pointer: coarse); touch-action: none on the playing field.
- Canvas sharp on every screen: size times devicePixelRatio, drawn in fixed game units, scaled to fit both width AND height of the window, a phone held upright included.
- Fair and with some life: it gets harder slowly, the first ten seconds cannot be lost by accident, hits have an effect (a flash, a few particles, a short tone). Collisions checked with where it was before, so that fast things do not pass through walls. A turn into oneself is ignored (snake: queue turns, compare with the last direction moved).
- The first screen says how to play in one line.` },
  { when: /\b(?:scripts?|power ?shell|bash|batch|command[- ]line|terminal|console|cli|automat\w+|renam\w+|sort(?:s|ing)?|files?|folders?|director(?:y|ies)|downloads|documents|desktop|photos|pictures|csv|json|xml|excel|spreadsheets?|convert(?:s|ing)?|merg(?:e|es|ing)|back ?-?ups?|clean\w*|duplicates?|delet\w+|move[sd]?|cop(?:y|ies)|organi[sz]\w+|tid(?:y|ies)|scrap\w+|logs?|rows|columns|data|(?:python|node(?:\.?js)?)(?! (?:function|class|module|library|package)))\b/i, text: `## kind=script
- Changes nothing by default: prints what it would do; only --apply does it. Never deletes: moves into a folder, or writes an undo list (CSV of old and new name). Never writes over a file: adds a number. Skips and reports what it cannot read, goes on with the rest, ends with a sum of what was done and a proper exit code.
- Folder and options by argparse (or param() in PowerShell) with --help; without arguments a friendly explanation, no crash. Paths with pathlib, names with spaces and umlauts work, encoding="utf-8" (utf-8-sig for CSV that Excel opens), newline="" for csv.
- Logic in functions apart from input and output, if __name__ == "__main__": raise SystemExit(main()).
- Only the standard library (Python) or built-in modules (Node, CommonJS). No other programs started, no internet unless it is the wish itself.
- For a trial, files below try/ are made-up examples (small, of any kind, though all hold text: a photo.jpg is a pretend one without a real picture, also awkward ones: a space, an umlaut, a double), which are not handed over; with option try=try/photos the script is started with exactly these arguments in a closed folder, and you are shown what it printed and what became of the files. Give a trial that really does the work, e.g. try=try/photos --apply.` },
  { when: /\b(?:tests?|tested|testing|unit ?tests?|librar(?:y|ies)|modules?|packages?|functions?|class(?:es)?|algorithms?|implement\w*|data structures?|queue|stack|tree|graph|pars(?:e|es|er|ing)|check(?:s|er)?|validat\w+|calculat\w+|solv\w+|exercise|homework|assignment|kata|program(?:me)?|tools?|command[- ]line|cli|converter|encode\w*|decode\w*|encrypt\w*|sort(?:s|ing)? (?:algorithm|by)|python|javascript|typescript|node(?:\.?js)?)\b/i, text: `## kind=tool
- JavaScript: CommonJS (require, module.exports), tests in test/NAME.test.js with node:test and node:assert/strict. Python: tests in test_NAME.py with unittest beside the module.
- 8 to 20 tests that would catch real mistakes: usual cases, limits, wrong input, and one from the wish’s own words. They are run for you, without files and network; keep them free of both, and free of waiting.
- Types or a docstring for what is public; pure functions; clear errors (ValueError, TypeError with a sentence).` },
];

module.exports = { brief, more };
