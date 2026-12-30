# Stream `office` of Bob 9.0: documents, mail and the web

Branch `claude/bob90-office`, from 2c679feb. No real key, no real account and no Windows PC was used; see "Not tried".

## What a user notices

- **In their own browser** (Browser link) Bob gets much more done, and faster. He tells the third "Show" button from the others by its row, opens menus and lists that only react to a mouse button, picks from drop-downs and suggestions, writes dates the way the box wants them, writes into rich editors, waits until the page is ready, and goes down endless lists until some words come up.
- After a press he is told in a few words what is new on the page. No picture is paid for unless the words were not enough.
- What somebody has written in a box is replaced only after a question that says so. His own words he may put right.
- **Mail**: before he asks "Send?", the draft is looked over: nobody in To, a promised file that is missing, "Friday, 7 January" on a Thursday, "Dear Clara" to Ben, a slip in the address, gaps like [time], a sharp word. He hears it first and puts it right; what is left stands in the question.
- **Google Docs, Word and mail**: see "Sure writing" below.
- He knows many more exact ways in Docs, Sheets, Gmail, Calendar, Drive, Forms, Meet, Maps and Outlook, on 11 learning platforms, in Wikipedia, research sites, shops, Jira, Confluence, Trello, Asana, Miro, Dropbox and more. On learning platforms he does not answer graded tests, and checks file, course and due date before anything is handed in.

## Sentences to try

- "Show report 3" on a list where each row has the same button; "Set the country to Canada and the day to 14 March 2027".
- "When does event 95 start?" on a page that loads more as you scroll.
- "Write to Ben that the plan is attached and send it" without a file.
- "Write a 1,200 word essay in MLA about … with three sources" in an empty Google document.
- "Page one without a number", "one page landscape", "who has not answered me this week?", "what is due in Canvas?"

## Numbers

Browser link, the same simulated model for both, real Chromium, real extension code (`node test/link-bench.js [FOLDER OF AN OLDER BOB] [--fresh]`):

| | before | after |
| --- | --- | --- |
| 37 pretend pages: done | 13 | 37 |
| replies of the model | 151 | 89 |
| tokens read (words and pictures) | 114,400 | 9,500 |
| 8 more pages, written afterwards: done | 2 | 6 at first try, 7 now |

The 37 pages and the changes were made side by side, so 37 of 37 is not a blind score; the 8 later ones are nearer to that. The model is played by a simple rule, not by a real one. Work in the page itself takes longer now, about 0.5 to 3 s for a task, because he waits for the page; fewer replies more than make up for it.

Knowledge (does the right line come along with a sentence?):

| | before | after |
| --- | --- | --- |
| Google and Outlook, 354 sentences | 102 | 354 (fitted; about 6 in 10 on new wordings, before 4 in 10) |
| websites, work and school, 139 sentences | 16 | 139 (fitted; 33 of 48 new ones at first try, before 4) |
| letters sent for each, Google and Outlook | 445 | 487 |
| letters sent for each, programs known before | 340 | 397 |
| letters sent for each, with 22 new sites | 198 | 415 |

`know-bench` stays at about 120 tokens a sentence.

## Sure writing

Before he writes, Bob makes sure of the document (its address and tab), the title, the box the cursor is in, a selection, and view-only or suggesting mode. Afterwards he reads back what he wrote and compares it, adds what is missing and takes back what came twice. What he cannot prove, he says. Over 29 pretend mishaps, 27 went wrong or unnoticed before, none now. It costs about half a second for each piece in Google Docs and nothing at the model.

For essays there is a short note that comes only with such a wish: outline first, section by section, sources only if they were opened. `cite` and `citelist` write references in MLA 9, APA 7 and Chicago. Before "done", code checks quotations against what was read, citations against the list, the length, placeholders and repeats.

## Tried, and how

- All of `test/*.test.js` on the merged code: 7,366 tests, 7,318 pass, 23 fail, 20 are cancelled, 5 skipped. The same 43 do not pass on 2c679feb here either: 22 in `detective*.test.js` (the SQLite of this Node), 20 in `proof-live` and `proof-worker-lifetime`, 1 in `self`.
- The Chromium checks of the link and the extension: `extension-63-ui` 10 of 10, `extension-70-ui` 8 of 8, `browser-link-63-ui` 4 of 4.
- The other UI scripts (`npm run test:home`) and the Windows run were not started.
- Real programs: Chromium with the extension's own code on pretend pages. Nothing else.

## Not tried

- The real Google Docs, Gmail, Outlook, Canvas and so on, the extension inside a real Chrome, Edge or Firefox, and a real model. Google's and most help pages were blocked here, so many button names come from search results. Names that no source confirmed: Gmail's `#settings/filters`, `#snoozed`, `#scheduled`; some Docs and Sheets shortcuts; Outlook's Clean Up path; Slack's `/remind`; Confluence and Dropbox menus; button places in Blackboard, Brightspace and Schoology.
- Window titles of Blackboard Ultra, Brightspace, Monday, ClickUp, Linear, Miro and Classroom are assumed.

## Open points

- **The browser extension is now 9.0.0** and has to be reloaded, or put in the stores, before any of the browser gains are there. With the older one Bob works as before.
- A box with "card" in its name ("Enter a title for this card" in Trello) is still refused by the rule for card numbers, and that ends the browser task. I left the rule alone.
- What stands in frames is still not read through the link, as promised in its README. Dragging through a site's API is not built.
- To write into a rich editor its selection is moved there for a moment and then put back. The cursor is not taken otherwise.
- To check in real Docs first: whether the cursor field reports as an edit box and whether the names of boxes and modes are right (English only). If not, he only says that he could not prove it.
- The expected references were partly written from memory, as the sites of MLA, APA and Chicago were blocked: check them against the manuals. APA titles are not put into sentence case, Chicago footnotes are not matched, and a made-up quotation passes if he has read his own document in that job.
- Tables filled into desktop Excel and LibreOffice Calc this way are not read back.
- `test/self.test.js` failed before this stream: `critic`, `craftOk` and `craftPlaces` of the core are missing from what Bob knows of himself.

## Changes outside own files

- `src/main/agent.js`, about 30 lines: hooks for the check of a draft (before a question to send), for sure writing (before and after `write`, `paste` and `done`), and no picture after a browser step that was told in words.
- `src/main/packs/live-typing.js`, 1 line: text put in at once is checked too.
- `src/main/web/helper.js`: days and numbers in the form that a box wants, 5 lines.
- `test/extension-63-ui.js` was changed on purpose in two places: his own words in a box may be replaced, and the Stop frame now lies over an open dialog, where before the page was refused. Both have stricter checks beside them. `test/extension-70.test.js`: the version.
