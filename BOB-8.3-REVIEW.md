# Bob 8.3.0 · what was checked and mended

An audit of 8.2 named about two hundred places, in four phases. Each claim was reproduced first; what turned out to be no fault was left alone and is listed below. Nearly every mended place has a test that fails on the old code.

## What is done

| Phase | Area | Result |
| --- | --- | --- |
| 1 | Food | Allergies are found under other names (tahini, ghee, soy sauce, olive oil), so fewer recipes are left for some of them |
| 1 | Films | Age limits hold for children, also after a change of the key |
| 1 | PDF | Blacked out text goes from hidden layers, notes, forms and attachments too. What cannot be read under a box is said first |
| 1 | Private data | Passwords, card and account numbers stay out of the clipboard shelf, spreadsheets for the model and paperwork. An older key does not stay in a copy of the settings |
| 1 | Connected services | Tools of others are checked more closely, addresses at each redirect, sign-in codes are bound to who asked |
| 1 | Freezes | 20 patterns that could stand still for seconds or minutes, found in speech, files, websites and answers |
| 1 | Asking first | Risky wording in more forms; seven settings that send, keep or hear more wait for a yes |
| 1 | Private windows | More browsers and languages; nothing of them reaches Rewind, tutorials or the ring |
| 1 | Pictures and calendars | Drawings pass a list of what is allowed; meetings keep their hour when the clocks change |
| 2 | Typing | When the cursor jumps, he finds his way back: 0 of 2,880 tries in real time went wrong, and 1 of 26,000 on a simulated clock lost a letter (41 of 12,000 before) |
| 2 | Windows | The marks of “Explain this right here” no longer flicker, “hold on” before sending goes with its button, a password on the clipboard is never overwritten, and moving windows and Bob's own drawings are two commands |
| 2 | Running | Bob brings back a page that crashed, says when he cannot start, and closes only once Windows has let go |
| 2 | Voice | Hanging connections end, no double answers, a wish for one job never reaches the next |
| 3 | Web | Scam guard, comparing, price alerts, feeds, tables from websites, the browser extension 8.2 |
| 3 | Documents | Number Detective, Spreadsheet Doctor, Office, library, comments, evidence, maps |
| 3 | Everyday | Trip Keeper, PC Doctor, Photos, videos, undo, rules, tasks, forms, morning paper, PC controls |
| 3 | Learning and making | Marking maths, build plans, study cards, translation, game help, reference pictures |
| 4 | Speed | Home rests while minimized, holograms with holes, 10,000 faces and 90 days of Rewind without a standstill, no waiting window for a ring that is never used |
| 4 | Ease of use and packaging | Switches are told as such, larger drawings keep the keyboard, each part has its own place in the line, C++ sources stay out of the installer, Node 24 everywhere |

## What was run

| Check | Result |
| --- | --- |
| Logic tests, Linux with Node 24 | 7,326, none failed, 5 skipped (they need Windows). 8.2 had 6,919 |
| Home window, real Chromium | 400 of 400, one of them only when repeated: the test did not wait for an answer, and does now. 8.2 had 384 |
| GitHub's Windows, a real desktop, and the installer | 62 of 62 jobs, run 52799251875 on `5ad9b9e`; `windows-music` only when repeated |
| Memory at rest on Windows, five starts each | 249 MB instead of 264 MB for somebody who never used the ring at the mouse |
| Start and size of the installer | the same within the noise of the measurement |

## Claims that did not hold

Checked and left as they were:

- Leaving out all of `node_modules/koffi/src`, as the plan proposed, would keep Bob from starting: `koffi/index.cjs` loads from there. Only the C++ files are left out, and `test/packed-files.test.js` watches over it.
- Checking known words before dialect made the understanding worse (95.3 % to 93.8 % of the tuned sentences).
- Another formula for two subjects in a photo found fewer (68 instead of 73 of 261). See `test/photos-pairs-bench.md`.
- Loading the styles of the pages later gained 5 ms and put their order at risk.
- A plain shader for weak graphics gained nothing (14.0 against 13.8 pictures a second).
- Number formats 41 and 43 have no currency. Ctrl+Y is redo in VS Code, browsers and Slack on Windows. Deleting a trip, a comparison or a crash report already asked. The lens of the lab gave no wrong number in 59,040 settings.

## Left for later

- Several browser profiles at once, and Brave and Vivaldi in the relay: this needs decisions about setup screens.
- An address that changes its target within the second between check and call (about 1 s) is not caught.
- White letters on white ground are not found when blacking out by voice.
- “Help me while I write” switches suggestions on without a further question, since it is a direct request.
- When everything left is put in at once and the cursor jumps just then, he sometimes stops and says so instead of finishing.
- If a program freezes while its text can still be read, live typing may wait for it without an end.
- For marks in a browser, checking the address and taking the picture wait for each other. At the new pace it matters little.
- Grouping 2,000 loosely tied files in a map takes about 3.4 s in the background; the aim was 1 to 2 s.
- `/.well-known/tdmrep.json` is not read, only the header and the tag in the page.

## Still to be tried on a real PC

No test uses a real key, account or mailbox, so these are open:

- With an OpenAI key: a live conversation with long pauses, gradings, own designs, questions across several tables.
- With accounts: Google and Microsoft sign-in, suggested edits in Google Docs, a real mailbox.
- Real sites: airlines past midnight, YouTube and streamed videos, sites that move between addresses.
- Real Office: Word and Excel left open by the user, undo in Excel, closing Bob in the middle of a job.
- Hardware: two monitors with different scaling, a side button of the mouse for the ring, printers, a PC that overheats, a virus scanner or OneDrive that holds files.
- The game help over a game without a frame, and Bob coming out to play in a recording.

## Proposal: pages that overlap

Nothing was removed. If the owner likes, these could be joined in a later version. All voice commands would stay, and old names would lead to the new place.

1. **Tables**: “Table from files” and “Number Detective” (Documents) and “Table from a website” (Automate) → one page “Tables” in Documents. All three end in a table that is checked, asked about or saved to Excel. “Check a spreadsheet” would stay, since it repairs a file.
2. **Forms**: “Fill in a form” (Documents) and “Fill in the rest” (Automate) → one page “Forms” in Documents. Both fill gaps from what is known, and people cannot tell from the names which one they need.
3. **Writing**: “Writing help”, “Proofreader” and “Templates” (Everyday) → one page “Writing” with a tab for each, as Study, Worksheets and Study guides are joined already.
4. **Learn and Explain**: “Mark what matters” (Everyday) moves to Learn, next to kept explanations and study guides.

A sensible order would be 3, 4, 2, 1: the first ones only need tabs that exist already and show whether people find their way.
