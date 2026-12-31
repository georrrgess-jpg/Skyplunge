# Stream `office` of Bob 9.0: documents, mail and the web

Branch `claude/bob90-office`, from 2c679feb. No real key and no real account was used; see "Not tried".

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
- "Page one without a number", "who has not answered me this week?", "what is due in Canvas?"

## Numbers

Browser link: the unmodified extension in a real browser, its host, and Bob's own end; the model is played by the same simple rule on both sides (`node test/link-bench.js --real [FOLDER OF AN OLDER BOB] [--with=FOLDER WHOSE EXTENSION IS LOADED] [--fresh]`):

| 37 pretend pages | done | replies | tokens read |
| --- | --- | --- | --- |
| before: 8.2 with its extension | 13 | 158 | 122,590 |
| **9.0 with its extension** | **37** | **90** | **7,810** |
| 9.0 with the older extension | 13 | 152 | 74,624 |
| 8.2 with the new extension | 17 | not kept | 114,181 |

- 8 more pages, written after the changes: 2 before, 7 now. Pages and changes were made side by side, so 37 of 37 is not a blind score; the 8 are nearer to that.
- **Real Windows, installed Chrome and Edge** (`test/windows-extension.js`, compiled host, real registration): 44 of 45 pages in each, 116 replies, 9,926 tokens, 50 s; Reload keeps "always"; taken out, nothing stays in Windows.
- The real browser showed one fault that the pretend one had not: "scroll to WORDS" saw only the first 200 letters of a page. Mended.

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

**An essay in a pretend Google Docs** (`test/docs-essay.test.js`: a real browser, text on a canvas, a hidden frame for the keys, tabs, slow saving, somebody else typing; Bob's own keyboard and his way of sharing a PC with two screens): about 1,150 words, five headings, four sources with citations and Works Cited, while the user writes in another window. Whole and in order after 22 s and 6 replies, no key in the wrong window. Also right when they click elsewhere in the document between two parts or during his check, and when the page stands still for 3 s, loses a paste or takes half of one. Four faults came out and are mended:
- After one click of theirs into the document **the rest of the essay went into the middle of a heading**, and he called it done. Now he goes back behind his own last words, or writes nothing and says why (when text of others follows there).
- When Docs was busy for longer than half a second he pasted again, and a mark of his own could end up in the text. Now he waits up to 4 s, and the mark is invisible and taken out.
- Before the list of sources he pressed ctrl+enter for a new page and stopped with "Send this?". `citelist` now begins the page itself, once the cursor is known to be in the text; the rule for sending is as it was.

Two parts of 9.0 had a command `cite`; the joint branch had settled that already. Sources found by DOI now also stand in the finished list.

## The extension, looked at strictly

- **Updating**: with the older extension everything goes on as before. Bob says once for each version, when he has nothing else to do: "I've been updated. Chrome still has my old extension, which goes on working. For the new one say 'reload the browser link', and I'll press Reload." Before, he said it at every start.
- **No permission was added or widened** since 2c679feb; only the version changed.
- One test each in `test/real-extension.test.js`, in the real browser: nothing without a yes for the site; password, card and one-time code never read nor sent, also not in rows; banks, health and sign-in pages; sites on "Never"; private windows; nothing kept after the job; no website and no other page can give it orders.
- **"Show me how"** stands under that notice: he opens the extensions page, names the two steps (Developer mode, then Reload) in the words of Chrome or Edge, lights each up there, and says once when the new one runs, also if they do it alone or after a restart of Bob. In the real browser: Reload while Developer mode is off switches the extension off, and turning it on brings it back, so the switch comes first, and he never presses it himself here. Whether closing and opening the browser is enough could not be tried (an extension loaded by a test does not survive that), so he does not say it.

## Tried, and how

- All of `test/*.test.js` with the joint branch (fbeeb60f) merged in: 8,569 tests, 8,451 pass, 37 fail, 20 are cancelled, 61 skipped. Not from this stream: 22 in `detective*` (the SQLite of this Node) and the 20 cancelled in `proof-live`, as on 2c679feb; **14 fail on the joint branch by itself too**: `aftermath`, `blind-wishes`, `blind`, `during`, `jobs` (3), `learned`, `many`, `music-critic`, `call`, `together*` (3). One in `pdf-page` ran over midnight and passes alone. The last change to `office/landed.js` came during that run; `landed`, `essay`, `quiet` and two of the essays in Docs were run again after it.
- Windows, last state (7186af27): `windows-office`, `windows-extension`, `windows-write` green. Two faults had shown there: the second of two tables was not put in when the sheet changed its own title (mended), and the check of Reload did not wait for an answer (the test, mended; green three times since).
- Windows, everything, one state earlier (45d0e72a), looked at before it was over: `windows-master-more` and all four logic parts red as well (`windows-master-more` also on the master stream's branch, partly in other checks; that branch has part of this stream in it, so the cause is open); `windows-music` red there, green twice after.
- The Chromium checks of the link and the extension: `extension-63-ui` 10 of 10, `extension-70-ui` 8 of 8, `browser-link-63-ui` 4 of 4. The other UI scripts (`npm run test:home`) were not started.

## Not tried

- The real Google Docs, Gmail, Outlook, Canvas and so on, Firefox, a restart of the browser with the extension in it, two real screens, and a real model. Google's and most help pages were blocked here, so many button names come from search results. Names that no source confirmed: Gmail's `#settings/filters`, `#snoozed`, `#scheduled`; some Docs and Sheets shortcuts; Outlook's Clean Up path; Slack's `/remind`; Confluence and Dropbox menus; button places in Blackboard, Brightspace and Schoology.
- Window titles of Blackboard Ultra, Brightspace, Monday, ClickUp, Linear, Miro and Classroom are assumed.

## Open points

- **The browser extension is now 9.0.0** and has to be reloaded, or put in the stores, before the gains are there.
- A box with "card" in its name ("Enter a title for this card" in Trello) is still refused by the rule for card numbers, and that ends the browser task. I left the rule alone.
- What stands in frames is still not read through the link, as promised in its README. Dragging through a site's API is not built.
- To write into a rich editor its selection is moved there for a moment and then put back. The cursor is not taken otherwise.
- On one screen he waits until they pause, and then needs the front; writing while they work needs a second screen.
- To check in real Docs first: whether the cursor field reports as an edit box and whether the names of boxes and modes are right (English only). If not, he only says that he could not prove it.
- The expected references were partly written from memory, as the sites of MLA, APA and Chicago were blocked: check them against the manuals. APA titles are not put into sentence case, Chicago footnotes are not matched, and a made-up quotation passes if he has read his own document in that job.
- Tables filled into desktop Excel and LibreOffice Calc this way are not read back.
- `test/self.test.js` failed before this stream: `critic`, `craftOk` and `craftPlaces` of the core are missing from what Bob knows of himself.

## Changes outside own files

- Second job: `browser-link/host.js`, `host-setup.js`, `checkup.js`, `parts/browserlink.js` (said once), `clip.js` (the mark), `packs/scholar.js` (2 lines), `main.js` (2 lines: buttons under such a notice), `agent.js` (1 line), `windows.yml` (1 name).
- `src/main/agent.js`, about 30 lines: hooks for the check of a draft (before a question to send), for sure writing (before and after `write`, `paste` and `done`), and no picture after a browser step that was told in words.
- `src/main/packs/live-typing.js`, 1 line: text put in at once is checked too. `src/main/web/helper.js`, 5 lines: days and numbers in the form that a box wants.
- `test/extension-63-ui.js` was changed on purpose in two places: his own words in a box may be replaced, and the Stop frame now lies over an open dialog, where before the page was refused. Both have stricter checks beside them. `test/extension-70.test.js`: the version.
