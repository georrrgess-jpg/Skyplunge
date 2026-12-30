# Presentations: Google Slides, PowerPoint, Canva (branch claude/bob90-slides)

## What a user notices
- "Make a presentation about …" gives a finished deck without any program: a .pptx in which every text, chart, table and arrow
  can be changed, a PDF, and pictures of the slides if they want them. It has a story line, titles that say the point, few words
  on the slides and the rest in the speaker notes.
- 27 layouts (a research poster among them), 12 themes that can be turned dark or light and take a brand colour, 85 icons and
  10 drawings made of shapes, 11 kinds of native charts with their numbers in an embedded workbook.
- Photographs are places with a description; one click puts a picture in. The user's own picture goes in when they named its path.
- "Make slide 3 simpler", "darker theme", "add a chart of these numbers", "notes for five minutes of talking" go on with the deck.
- "Open it in Google Slides", "put the deck into Canva": Google through their Drive account if there is one, else exact steps in
  the browser; Canva through its import; PowerPoint opens it. Afterwards the slides are counted.
- In a deck that is open in PowerPoint: exact places and sizes, align and distribute, one font, one colour for another everywhere,
  text that fits, native charts and tables, notes, simple animations, "check my deck" and "repair my deck".
- Google Slides 68 tasks, Canva 75, PowerPoint 75 in the know-how, with how to be sure of the slide and the box before typing.

## Sentences to try
- Make a presentation about volcanoes for my class, 8 slides, with notes for five minutes
- Make a pitch deck for a coffee subscription in the style of a Swiss poster
- Make a research poster from these results: …
- Make slide 4 simpler. / Use a darker theme. / Put it into Canva.
- With PowerPoint open: Replace all blue with green. / Check my deck. / Make all titles the same size.

## Numbers
| | before | after |
|---|---|---|
| Layouts, themes Bob can draw by himself | a title with points, one look | 27, 12 |
| Tasks known: Google Slides, Canva, PowerPoint | 24, 3, 22 | 68, 75, 75 |
| Average tokens of the know-how for a sentence (three measures) | 123, 111, 119 | 126, 113, 123 |
| Wishes tried: for it, not for it | none | 72, 76; going on with it 60, 58 |
| Time to build, print and draw a deck of 8 slides in Electron | | 1.5 s |
| The brief for the model | | 9,600 letters |

## Tried with real programs
- 13 decks of different subjects (test/decks, ten of them as pictures in docs/90/slides): each opened by LibreOffice 24 and drawn by
  Bob's own printer; both pictures were looked at slide by slide and the layouts bettered in three rounds.
- The files pass a check against the ISO schemas of the format, and python-pptx reads titles, charts and tables.
- PDF and pictures were made in the real Electron (on Linux, without a screen).
- The critic's measures were pointed at these decks, found real faults in them (pale text on
  coloured ground, text on text, missing sources), and these are mended.

- The whole suite: 7,362 tests, 44 not passed. 43 of them fail or are cut off in the same way at the commit this stream began from
  (`detective*`: the SQLite here; `proof-*`: the dictionary worker; `self`: three settings of the core missing in `self/words.js`).
  One in `assist-access-63` failed in the full run and passed twice by itself; why is not known.

## Not tried
- **The real PowerPoint, Google Slides and Canva**: none of them is here. The work in an open deck runs only against a pretended
  PowerPoint; uploading to Google only against pretended answers; the steps in the browser come from search results about the help
  pages, which could not be opened themselves.
- Not confirmed there: Slides: grid view, audience tools, handout preview, /copy and /preview addresses. PowerPoint: eyedropper,
  sections, custom shows, looping, subtitles, video export, outline import, guides. Canva: Translate, Bulk create buttons,
  folders, QR code, Change all, transitions, recording. Canva's Docs to Decks seems to have been discontinued and is not offered.
- What the model really writes from the brief: no test uses a key. The decks were written the way a good model would.
- The typefaces: here with stand-ins of the same or nearly the same widths (Georgia, Century Gothic, Consolas differ a little).
- Windows run on GitHub: not started, all commits carry [skip ci].

## Open points
- After "repair my deck" is undone, empty boxes that it took out come back as the last ones in the order; the repair can't be redone.
- Canva is said to drop charts when it imports, and Google may turn them into pictures; Bob says so. Google's steps for the import and the
  way for files over 5 MB are written from memory.
- Wishes are understood in English; German, Spanish and French sentences go to the model as before.
- Deliberately not taken: no subject given, a single slide, "… and email it", "make it bigger".
- A slide with only a photograph has no title for screen readers unless title: is given.
- Animations and transitions are not written into new decks, on purpose.

## Changes outside my own files
- `src/main/parts/craft.js`: one line, "can you" before a wish to go on.
- `src/main/know/google.js`, `office.js`, `make.js`: the entries for Slides, PowerPoint and Canva moved out; `office.js` exports three texts.
- `src/main/office/helper.js`, `index.js`, `jobs.js`, `looks.js`, `src/main/parts/office.js`, `packs/office.js`, `office/wishes.js`: only for
  slides (longer waiting for work on a whole deck, a copy before a slide is deleted, the wishes and what is said).
- `test/all-parts.js`: the new part `slides`, which listens.
- `src/main/packs/craft.js`: "flash cards" no longer calls up the note on making things in programs, it is Bob's own widget.
- `test/corpus/sense.json`, `natural.json`: "make a powerpoint about …" is now made by Bob in the background, not by clicking on the screen.
