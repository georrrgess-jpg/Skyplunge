# Papers, slides, posters and the pictures in them (branch b100/papers)

## What a user notices
- "Write my CV", "make an invoice for 6 hours of gardening at 35 euros", "draw up a rental contract for my garage" give a finished
  PDF and a Word file that looks the same and can be changed. Bob works out amounts, discounts, taxes and totals himself. What only
  the user can know is marked yellow in both files, and he says which things those are. An agreement comes with "no legal advice".
- Slides fill the page. The second list, comparison or row of figures in a deck looks different from the first. Slides change with
  a soft fade; "one point after another" makes the parts come in by themselves or on each press.
- Pictures are there. Slides, documents and posters get a free photo with its author named, after one yes that counts from then on
  ("don't look for free photos any more" takes it back). Without a yes, offline, or without a good hit, there is one of some
  200 drawings that Bob has. A place for "our team" stays open for their own picture.
- Posters and flyers use good drawings instead of clumsy ones, a badge puts itself where it hides nothing, and a face that is
  covered or cut off by the edge is found before the user sees it.
- Calendars have their days under the right weekdays, since the PC works them out.
- What a background job found out is saved as a well-set report, with its title once and sources that can be pressed.
- More wishes begin at once: comics, colouring books, certificates, menus, rotas, dashboards, landing pages, ringtones.

## Sentences to try
- Make an invoice for 6 hours of gardening at 35 euros, with 19 % VAT.
- Do me a presentation on whales with photos, one point after another.
- Design a poster for the school play with a dragon on it.
- Make a calendar for September that I can write in.
- Create a packing checklist for camping with two kids as a Word document.

## Numbers
Measured with the scripts of the audit, which were not changed. No real model was asked: the texts of documents, decks and designs
were written by hand after the briefs.

| | 9.2 | now |
|---|---|---|
| 40 fresh wishes to make something: the right maker starts | 13 | 23 (24 with the CV, for which the script still expects LaTeX) |
| of these, no maker starts and the model hears of none | 24 | 12 (8 want something that moves, 3 have parts of their own, 1 a diagram) |
| 12 wishes for documents that reach or hear of a maker | 0 | 11 (the 12th, a worksheet, belongs to the worksheets) |
| Wishes for motion with a maker | 0 of 8 | 0 of 8: waits for the stream "moving" |
| Height used on inner slides, 3 fresh decks | median 63 %, 3 of 15 under half | 84 %, 0 of 15 |
| the same, seven decks of the repository | 73 %, 9 of 39 | 79 %, 1 of 39 |
| the same, a deck written after building | 46 %, 3 of 5 | 70 %, 1 of 5 |
| Empty places in the deck "with photos" | 3 of 9 slides | 0 (drawings here, as there is no network) |
| Score of the flyer whose badge covers the dog's face | 10, no finding | 9.3 with the finding; 5 when the dog is Bob's own drawing |
| Score of the three hand-written designs | 4.3, 10, 6.8 | 4.3, 10, 6.8: unchanged |
| False alarms of the new measures on 16 good designs | | 0 |
| 14 further sentences written at the end: begin at once | 4 | 8 before mending, 11 after; 22 that are for others: none taken |

Tokens on an ordinary day: none more for talk, work in windows or questions. A sentence that asks for a thing which no table knows
brings one paragraph of 178 tokens. The brief for documents has 1,161 tokens, the one for slides 2,029 (before 2,018), the one for
designs 1,749 (as before) and 470 more for posters, flyers and cards (names of the drawings). A document costs about
0.8 cents at Cheapest, 1.6 at Balanced and 1.9 at Best with the pretended model of `test/cost-crafts.js`.

## Ten fresh cases at the end
Receipt, garage contract, holiday flat, packing list, dragon poster, dinosaur invitation, party menu, kitchen rota, whales, and a
calendar. What they showed and what was mended: the packing list ran onto a second page (short lists now stand side by side); a paid
receipt said "Balance due €0.00" (now "Paid €180.00"); a Word file slipped one box onto a new page (it now gets some air when the
page is full); the dinosaur's snout was cut off by the edge and nobody said so (now a finding); a typeface that is not on the PC
was replaced in silence (now the designer hears it); "== closing" was refused as a slide (now understood).

## Not reached
- Recipes without a photo leave half of the page empty.
- "Write a letter to my landlord", "put my trip notes into a nice PDF": the model hears of the maker and chooses; they do not begin by themselves.
- "I need a receipt for the bike I sold" is still taken by the search for files.
- An infographic does not begin by itself, as "infographic about" may also be an explanation; the model hears of the maker.
- Where the face is in a photo, or in a drawing that the model made, is not known. For drawings the upper middle is taken, and it is a warning only.
- The measures of a design still give 10 to a design without a fault but without an idea. The critic who looks has to say so.

## Not checked
- Nothing was opened in the real Word or PowerPoint. The files are well-formed and open in LibreOffice and python-pptx; the timing of
  the movements, the boxes to tick and the charts have to be seen on Windows once.
- No free photo was fetched: there is no network here. The way was tried with a pretended collection, and it is the one that the parts
  for reference pictures already use.
- Typefaces differ here from those on Windows (Segoe UI, Georgia, Century Gothic), so lines may break elsewhere.

## Safety and privacy
- For photos only the search words leave the PC, after a yes; addresses of mail and the web and long numbers are taken out of them. The model
  chooses the words, so a name in a wish could be among them.
- Designs still run nothing and load nothing; drawings and photos are put in by Bob, not by the source.
- Nothing is sent, bought or signed. Agreements and letters are files only.
- A no to a question of a maker holds for the whole job, so it is not asked in every round.
- New things that are kept: none. Files land where made things always do; the yes is in `craftOk`.

## For joining
- `craft/parts.js` names a tool `motion` that "moving" brings; until it is there these lines are passed over.
- `craft/pictures.js` serves web pages, films and motion too: `drawn('dog brown')`, `scene(…)`, `gather(places, { ctx, ask, … })`,
  `address(picture)`. A tool gets `ctx` with `prepare: ({ ctx }) => ({ ctx })`. The author (`credit`) has to be shown.
- Few lines in files of others: `crew/save.js` (reports through `craft/document/report.js`, the plain way stays as fallback),
  `parts/craft.js`, `craft/index.js`.
- `craft/maker.js` was not touched.
- To see on Windows: a deck with `motion: press` in PowerPoint, an invoice and a form in Word, one deck with free photos.

## Tests
Not the whole suite: the tests of the makers, the critic, slides, designs, briefs, routes, crew, costs, safety and saved files.
- 170 tests of the makers, slides, designs and briefs: 160 passed, 0 failed, the rest are skipped here.
- 524 tests of the neighbours: 513 passed, 3 failed while the computer was ten times overloaded, 8 skipped. All three depend on time ("how much did
  that cost" during a job, five wishes mixed, an endless deck). Each passed alone afterwards; the second failed once more under load and fails in the
  same way on the untouched 9.2. The endless deck takes as much computing time as in 9.2 (431 ms, before 630).
- New: `test/craft-products`, `test/craft-document`, `test/slides-ways`, `test/picture-drawings`. Changed expectations: `test/briefs-a` (a flyer now
  also brings the chapter on drawings; one wish more for calendars).
