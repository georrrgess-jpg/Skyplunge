# Bob 10: Carry over

What a paper, a mail or a window says goes into a sheet, a form, a document, a list or a calendar. Bob finds the values on the PC, shows one card with every value and the place in the paper that it comes from, asks once, writes, and reads back what he wrote. What he is not sure of is marked and not claimed. One "undo that" takes all of it out again.

**From**: PDF, Word, Excel, CSV, HTML, saved mails, photos and scans, what is selected or copied, a page or a window, a mail that is open.
**Into**: Excel (open or closed), CSV, the boxes of a page or a program, a Word template (into a copy), his calendar or a connected one, his own lists and tasks, a sheet in the browser (he copies the row, the user presses Ctrl+V).

He never presses send, submit or save. Passwords, card, bank and identity numbers are not kept and not sent; such boxes stay "Yours to fill in".

## Sentences to try

- "Put this invoice into my expenses sheet", then "category is office", then "yes", then "undo that"
- "Do that for all the receipts in the folder"
- "Fill in this form from that PDF"
- "Put these dates in my calendar" (with a letter in front, or some lines selected)
- "Copy the total and the invoice number from this PDF into my expenses table"
- "Get everyone in this mail onto the guest list"
- "Fill in the contract template with the details from Dana's mail"
- "Open the carry over page"

"Copy this", "paste it there", "save this", "fill in this form" and "put this in my calendar" stay what they were.

## Numbers

All on Linux, with made-up papers and a scripted stand-in for the model.

| What | Result |
|---|---|
| 20 new cases that nobody had listed, code as I got it | 10 of 20 right in every point |
| the same 20 after mending | 20 of 20 |
| a second set of 20 papers, written after that | 4 wrong or missed (one of them wrong and marked sure), mended; 5 more leave a box empty that a person could fill |
| 86 papers of the builders into a sheet with 7 columns: time to a plan | half within 2.3 ms, 95 of 100 within 8 ms, the slowest about 0.1 s |
| how many of these 86 would ask the small model | 37, before my change 59 |
| such a question | about 510 letters, or 130 tokens; at most about 2,800 letters, or 700 tokens. The answer is limited to 300 tokens, the wait to 8 s |
| what the model for big jobs gets in addition | 293 letters, about 75 tokens, and only for a sentence with a verb, a paper and a target |
| most wishes | no model at all |
| tests of the feature | 271 pass, 0 fail |
| tests of its neighbours | 1,889 in 98 files pass, 0 fail |

Tokens are counted as letters divided by four. The first run of the 20 is a strict count: a case is wrong when one of its values is. My cases became the tests in `test/carry-unseen.test.js`, so "20 of 20" says that they are mended, not how the next 20 will do. The second set is the better guess for that. The neighbours were run in groups, most of them before the last three commits; the ones that hang on sentences, the calendar and the lists were run again after the last change. The whole `npm test` was not run.

## Mended in this last look

- **Wrong and marked sure:** "Total inkl. MwSt 119" went into the VAT column; "Price" got the sum of the line; an address became the title of an appointment.
- **Lost in silence:** a deadline that stood alone in a sentence was taken for the date of the letter; "20–22 June 2026"; a guest with a remark in brackets; the name on a business card; the fee on a parking slip.
- **Two rates of tax** are added up when only that makes the total. Before, he offered two wrong choices.
- **A time away** ("from 20 July to 31 July") is one entry and no second one called "To".
- **Fewer questions to the model:** a category or a remark stands on no paper, and he asked for it each time.
- "Put these dates in my calendar" is an example on his own page, and he did not understand it. A test now says every example on that page to him.
- Subtotal, currency and country columns were left empty; the sender at the foot of an invoice was not seen.
- A helper that loaded two files in a roundabout way is gone from `engine.js`.

## Limits

- Languages of papers: English, German, French, Spanish, Italian, Dutch. A Swedish invoice was not understood.
- A form with a box of its own for the house number gets the whole street in "Street".
- A period in the calendar is an entry on its first day, with the period in the notes.
- "09:00–17:30" of a single paper does not go into Start and End, and the billing period not into From and Until. A bare "$" fills no currency column.
- Tax that stands only in a small table at the foot of a till slip is left out. A place after a comma behind the time is not taken.
- A photographed receipt from a shop that is not in the sheet yet waits for a look.
- After it has gone in, "move it to the other sheet instead" goes to the model; so does "put it back in" after an undo.
- A yes within a moment after a correction gets "Just to be sure: was that for my question?". That is the general guard of the bar.
- In a narrow window a long mail address is broken over two lines.

## To be tried on a real Windows

Nothing here has run on Windows. `test/windows-carry.js` is in the list of `windows.yml` and has never been started.

1. That script: Notepad into a closed CSV, one Chrome page into the boxes of another one, both undone.
2. The real Excel: a table with formulas and a sum under it, a protected sheet, a filter, a cell that is being edited, a workbook in OneDrive.
3. The real Word and Outlook, new and classic; a connected calendar and mailbox.
4. Boxes in Chrome, Edge and Firefox that show what was typed in their own way, such as dates and phone numbers.
5. Photos of till slips with the text recognition of Windows.
6. What the small model really answers, and how long it takes.
7. The card on the bar at 100, 150 and 200 percent, with keyboard and screen reader.

## To know when joining

- 114 files, 14,800 lines, most of them new under `src/main/carry-over` and `test/carry-*`. None of the files that only one session may touch: no `agent.js`, `session.js`, `prompt.js`, `uia`, `package.json`, `README.md`, `HANDOFF.md`, news or `test/whole.js`.
- A trial merge with the other streams, on their state of now, conflicts here. In each place **both sides stay**:
  - `goals`: `parts/saved.js` (`NAMES`), `daily/common.js` (`CALLED`), `renderer/home.js` (`PRIVATE`), `test/access.test.js`
  - `helpful`: `parts/saved.js` (`NAMES`), `src/main/saved.js` (list of kinds), `test/saved.test.js`
  - `daily`: `parts/calendar.js`; the function `add` stays beside their new ones, and the calendar as a target needs it
  - `rooms`: `renderer/home.js`; `carry-over` belongs into `PRIVATE`, and their `SHIELDED` is built from that
- Order 7.105, before the calendar (7.11). The test in `test/routes.test.js` finds two skills at one place.
- **Its skill has `passes: true`**: it may find that there is nothing to carry and give null. Whoever rebuilds the skills has to keep that, or a spoken sentence ends in silence.
- Lines in other parts that are easily lost: `parts/undo.js` (`added`, `lastJob`, `done`, `takeBack`), `rules/sheet.js` (`table`, `addAll`, `cutEnd`), `island.js` (the card), `parts/paperwork.js` (`requested()` gives way to this feature).
- After joining run `carry-*`, `undo*`, `saved`, `sheets`, `rules`, `calendar-*`, `many`, `paperwork-*`, `routes*`, `home-pages`, `page-names`, `access`.
- `DESIGN-carry.md` lies at the top of the project. Section 18 is the one that holds; decide whether the file goes along or into `docs`.
