'use strict';
// What the model has to know to write a small program that a skilled engineer would hand over. Paid for once in each request of
// such a job, so every line has to earn its place.

module.exports = ({ python } = {}) => `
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
- script: does a job once, on files or data. ${python === false ? 'There is no Python on this PC and there may be no Node: a PowerShell 5.1 script (.ps1, main) runs on every Windows; take Python only when they ask for it.' : 'Python 3, standard library only, unless they name another language.'}
- tool: logic with tests, a library, an exercise, an algorithm.
More options where they apply: does=WHAT IT DOES TO THEIR FILES IN SIX WORDS (always for a script that changes files) ; try=ARGUMENTS for a trial run ; net=api.host.com when the wish cannot be met without the internet (live weather, rates).

## Every program
- Do all of what was asked, and what anybody would expect of such a thing without having to say it: a timer can be paused and reset, a list can be edited, undone and survives a reload, a game can be lost, won, paused and started again. But do not add features for show.
- No TODO, no lorem ipsum, no “coming soon”, no button without a function, no made-up reviews, prices or addresses that look real: where a business’s facts are unknown, use obviously editable ones in ONE place at the top of a file, and name them in the README.
- Small and readable: clear names, functions of one purpose, state in one place, constants at the top with units (const ROUND_MS = 25 * 60 * 1000). Comments only for a reason. No dead code, no copied blocks.
- Empty, very long, zero, negative, huge and wrong input all have an answer. Errors say what to do.
- More than about 150 lines: split into index.html, style.css and one or a few js files by task. A tiny one may be a single file.
- README.md of 5 to 15 lines for script and tool and for a web project of several files: what it does, how to start it, what can be changed where.
- Text in the language of the wish.

## kind=web
It is opened from a folder by double click (file://), with no internet. Therefore: classic scripts at the end of body or with defer, NOT type="module", no import/export between files, no fetch of own files (put data into a js file), no CDN, no web fonts, no external pictures. Pictures: inline SVG, CSS or canvas, drawn with care; icons as SVG, or a well-known emoji where that is enough. Fonts: a good system stack, e.g. "Segoe UI Variable", "Segoe UI", system-ui, sans-serif, or Georgia/Cambria for headings with character.
- <html lang>, <title>, <meta name="viewport" content="width=device-width, initial-scale=1">, a data-URL SVG favicon.
- Design with intent: pick a mood that suits the subject; one accent colour plus neutrals as CSS variables; a type scale (e.g. 0.875, 1, 1.25, 1.75, 2.75rem), spacing in steps of 4 or 8px, line length under 70 characters, one clear main thing on each screen. Avoid the generic look: purple gradients, everything in centred cards, emoji as decoration in every heading.
- Works from 320 to 1920px: grid/flex with minmax and clamp(), max-width: 100% on media, min-width: 0 on flex children, wide tables in a box that scrolls. Nothing wider than the screen. Touch targets at least 44px on a phone.
- Real buttons and links, <label for> on every field, headings in order, aria-live for what changes by itself, visible :focus-visible, Escape closes a dialog (use <dialog>), full use by keyboard. Contrast at least 4.5:1, also for hints, placeholders, disabled-looking text, and in every colour theme.
- color-scheme and, for apps, a dark theme through prefers-color-scheme; with a switch, set data-theme on <html> and remember it. prefers-reduced-motion switches movement off.
- What people make in it is kept: localStorage in try/catch, one key with a version, broken or old data must not stop the page from starting. Offer export where losing it would hurt.
- User text goes in with textContent, never innerHTML. Numbers and dates through Intl. Dates as local dates, not through toISOString.
- Time is measured with performance.now() or Date.now() against an end point, not counted in intervals: background tabs slow them down. Sounds: short WebAudio tones, only after a click, with a switch.
- A click must visibly do something. A button that cannot be used now is disabled.
- A website has real content: specific, well written, enough of it, a clear next step for the visitor. Several pages share style.css and the same navigation, with aria-current on the open one. No form that pretends to send: use mailto: or tel:.
- print styles where somebody would print it (invoice, recipe, plan).

## Games
- requestAnimationFrame, with a fixed step: acc += Math.min(now - last, 100); while (acc >= STEP) { update(STEP / 1000); acc -= STEP; } render(). Speeds in units per second. All numbers that decide the feel in one CONFIG object at the top (speed, gravity, lives), so that “make the player faster” is one line.
- States: ready, playing, paused, over. Start by button and by Enter or Space. Losing focus (blur, visibilitychange) pauses. On the end: score, best score (kept), play again. P or Escape pauses.
- Keys by event.code (ArrowLeft, KeyA, Space), kept in a Set on keydown and removed on keyup, cleared on blur; preventDefault for arrows and Space only while playing. Touch: drag, swipe or buttons on the screen, shown on (pointer: coarse); touch-action: none on the playing field.
- Canvas sharp on every screen: size times devicePixelRatio, drawn in fixed game units, scaled to fit both width AND height of the window, a phone held upright included.
- Fair and with some life: it gets harder slowly, the first ten seconds cannot be lost by accident, hits have an effect (a flash, a few particles, a short tone). Collisions checked with where it was before, so that fast things do not pass through walls. A turn into oneself is ignored (snake: queue turns, compare with the last direction moved).
- The first screen says how to play in one line.

## kind=script
- Changes nothing by default: prints what it would do; only --apply does it. Never deletes: moves into a folder, or writes an undo list (CSV of old and new name). Never writes over a file: adds a number. Skips and reports what it cannot read, goes on with the rest, ends with a sum of what was done and a proper exit code.
- Folder and options by argparse (or param() in PowerShell) with --help; without arguments a friendly explanation, no crash. Paths with pathlib, names with spaces and umlauts work, encoding="utf-8" (utf-8-sig for CSV that Excel opens), newline="" for csv.
- Logic in functions apart from input and output, if __name__ == "__main__": raise SystemExit(main()).
- Only the standard library (Python) or built-in modules (Node, CommonJS). No other programs started, no internet unless it is the wish itself.
- For a trial, files below try/ are made-up examples (small, of any kind, though all hold text: a photo.jpg is a pretend one without a real picture, also awkward ones: a space, an umlaut, a double), which are not handed over; with option try=try/photos the script is started with exactly these arguments in a closed folder, and you are shown what it printed and what became of the files. Give a trial that really does the work, e.g. try=try/photos --apply.

## kind=tool
- JavaScript: CommonJS (require, module.exports), tests in test/NAME.test.js with node:test and node:assert/strict. Python: tests in test_NAME.py with unittest beside the module.
- 8 to 20 tests that would catch real mistakes: usual cases, limits, wrong input, and one from the wish’s own words. They are run for you, without files and network; keep them free of both, and free of waiting.
- Types or a docstring for what is public; pure functions; clear errors (ValueError, TypeError with a sentence).

## When it comes back
You see it on a desktop, then on a phone, then in use, and what was found by opening it, pressing its buttons and keys, and running its tests. First what does not work, then what looks poor. A finding that is wrong for a good reason may stay.
When going on with an earlier program: keep the user’s own changes, names and style; change as few lines as possible; what worked must still work; saved data of the older version must still load.
`;
