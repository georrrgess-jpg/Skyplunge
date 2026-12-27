# Bob 6.3.0 · Windows preview

This is an unsigned local build based on the 6.2 handoff at `7321b80`. The [quick tour](README.md#bob-63-preview) lists voice commands. No desktop release, store submission, account access, installation or elevated trial was performed. The [extension source](https://github.com/georrrgess-jpg/Skyplunge/tree/bob-browser-source) has its own history at `896a102d98c244327303c2e34cd32e5e9b45ed0c`. That branch contains only the nine extension source, build, license and documentation files.

## What to try

### What did they change?

Start with two files or pick the newer one and look for an earlier copy. Folder search checks older, same-name entries inside the enabled **Your files** folders. For mail, first open the conversation through Bob. Choose the thread and review the earlier attachment candidates in most-recent-first order. The connectors use Gmail thread IDs, Outlook conversation IDs or available IMAP message references. Only attachments up to 10 MB qualify.

The local comparison aligns extracted paragraphs and table rows across formats. Meaning changes, money, dates and figures come before removals, additions, moves and layout differences. The two synchronized panes show matching text, changes and source locations. They are reading views. A PDF page or Word page may look different in its original application. Layout checks cover features available in the extracted text and structure. Examine scans marked uncertain against the original.

- Readable formats include DOCX, PDF, RTF, plain text, Markdown, XLSX, CSV, TSV and common scan images. Windows recognition is needed for image-only text. Compare up to 60 scanned pages per file. Check warnings on partial reads. The PDF reader caps input at 500 pages.
- For sheets, choose a unique row key and distinct column headers. Reordered columns and sorted rows can still correspond. Limits include 6,000 rows per sheet, 300 columns and 75,000 cells per file. Check formulas in the original workbook. The comparison concerns the values available in the file.
- Review excerpts and the estimated charge before requesting explanations. One model request covers up to ten priority changes. The text is treated as outside material, with no tools or permission to act. The local comparison remains available if that request fails.
- **Accept all but the third** works against the numbered list. Choose where to save a new copy. Compatible local Word or text originals support native tracked edits. A marked reading copy records choices for other formats and unsafe structural changes. It does not recreate the original layout or produce an edited workbook. **Write to them about it** prepares an editable draft, with no automatic recipient or send.

### Long documents

Open a DOCX or UTF-8 TXT file. The local map indexes headings, definitions, repeated numbers, claims, references, figures and style. Select a paragraph and ask **“Where do we say something else about this?”** The map uses recorded page breaks where available and estimates pages from word counts otherwise. While the page is open, saving a changed source invalidates the earlier suggestions and triggers a fresh read. The preview also remaps proposed edits.

Choose consistency, spelling, headings, terminology, tone, a shorter target, a new fact, contradictions, order, a missing chapter or a brief for managers. Bob shows a cost and time estimate before online work. Up to four workers process bounded chapter sections with relevant map entries and nearby passages. A later check reviews transitions and a final synthesis checks the reports. These calls can collectively send the editable document to OpenAI in sections. Review the material and the estimate before continuing. Actual costs, times and achieved word counts vary. Check facts and condensed prose yourself.

Pause and resume using the encrypted checkpoint for the current account. One manuscript review is kept per account. A source mismatch stops reuse. Review edits by group, omit individual proposals, or accept a whole group in the copy. Pending changes carry native Word revisions with reasons in comments. Local checks compare accepted and rejected text, formatting properties, numbering, links, field references and protected document parts before publishing a new file. The original is never an export destination.

Detected quotes, legal language, formulas and tables are protected by default. A deliberate override can permit simple protected text. Structural Word features such as table cells, fields and notes stay locked where safe editing cannot be verified. Detection of legal text and quotes is heuristic. A structural check cannot guarantee that Word will paginate identically. Use Word to review consequential edits, comments, layout and print output.

### Program guides

With Learning, Memory and automatic reading enabled, a direct desktop job in an eligible unfamiliar Windows app can trigger a passive read. It only samples accessible controls in the foreground during the job. It never starts a tour on its own. Turn it off in **Program guides**. Browsers, private, elevated and sign-in windows are excluded.

Say **“Learn this program”** to start a deliberate read. Review labels, shortcuts and available local plain text help. For interactive discovery, use a blank file or test account and approve the tour. The checks in `risk.js` permit a limited set of known controls and locations, with Escape and stop checks. Custom controls, localized captions and apps without useful accessibility information may yield only a partial guide.

Correct labels and shortcuts, define up to five terms and teach three jobs by marking steps with **Ctrl+Shift+F9**. A failed known step triggers a targeted reread. Compact context is matched to the app and version. Check the export preview before sharing. It keeps only recognized standard control paths, types, software version and eligible shortcuts. Personal demonstrations, notes and custom labels are excluded.

### Browser link

Follow [the setup and removal guide](browser-host/README.md). After a local confirmation, Bob registers the native host for the selected browser under the current Windows account and helps locate the extension folder and manager. Approve loading in the browser. Chrome and Edge use the unpacked Chromium bundle. Firefox uses a temporary add-on that must be reloaded after restart. One profile per browser can connect. Revoke site choices and remove the link in Bob and the extension in the browser before uninstalling Bob.

- Read one eligible HTTPS tab. Choose **Only this time**, **Always here**, **Never** or dismiss the request. After granting access, repeat the read. Stop with the blue frame or Bob’s Stop button. Bulk tab search and summaries use only origins with **Always here**. A selected tab can stay in the background.
- Local summaries are the default in Browser link. The optional combined summary requests approval before sending excerpts. Normal agent work can include outside text in model context. Page text is marked as outside content. The extension has no independent model connection. Browser link requires confirmation for presses, page advances and fills. A disconnected browser retains ordinary screen controls. Refused linked actions stop that job.
- **Fill this in like last time** requires a deliberately remembered, eligible field and a matching origin and label. Password fields, existing contents and sensitive values are excluded. **Do this for every row** supports local column extraction, case changes, trimming and summation. No sequence of arbitrary website actions is repeated across rows. Table export checks headers, page repetition, overlaps and missing data. It saves a new workbook.
- **Settings → View activity** shows what Bob read today. The encrypted daily log contains site origins, browser, time and counts of reads, characters, controls and tables. Clear it separately from form values and site permissions. The extension’s choices live in that browser profile.
- Private windows and recognized banking, payment, health and password-manager pages are blocked. Detection uses site and page signals and may miss unfamiliar services or block harmless pages. Avoid approving sensitive sites. The top-level reader has text and control limits. Canvas, cross-origin frames, inaccessible widgets and ambiguous controls can stop work.

### Calendar

Day view shows overlaps and open periods. Customize the default view, week start, time format, spacing, preferred hours, event duration and colors. Date-specific requests, availability questions and contextual event edits stay local when using Bob’s calendar. For an account already linked to Bob, say **“What’s on my local calendar today?”** to specify the local one. Connected calendars and tasks remain separate read-only overlays. A local opening can coincide with a meeting on a connected account.

### Administrator access is disabled

The normal build has an empty publisher pin. The companion and its installer are excluded. [Build instructions](accessibility/README.md) and the [threat model and negative checks](accessibility/THREAT-MODEL.md) cover separate signing, installation, process identity, pipe restrictions, focus, revocation, the visible frame and History. The prepared profiles cover only reviewed classic English Notepad and WordPad Find dialogs. Arbitrary Setup windows are excluded. This preview cannot operate an elevated window.

Independent source reviews prompted additional fixes for session routing, display capture behind foreground windows, corrections during approval and recording failed outcomes. The release gate remains closed. An authorized signer, protected machine-wide app build, further independent review and isolated signed Windows trials are required. Verify native peer identity, permissions, UAC and secure desktop exclusions, mixed-DPI frame coverage, ten-minute expiry, shutdown, removal and all denied actions before enabling it. The [Windows UI Automation security overview](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview) describes the platform boundary.

## What was measured

All workloads used synthetic data in disposable profiles. No model calls were purchased. The figures below measure these fixtures only.

### Ten long documents

Five DOCX files and five text files used explicit page breaks at lengths of 100, 125, 150, 175, 200, 225, 250, 300, 350 and 400 pages. The local map processed **517,473 words** in 1.409 seconds in the final run. It identified all **30 seeded pairs** at the correct page locations and reported **zero extra pairs**. Each file contained the same three types of contradiction, a changed renewal interval, reversed negation and inconsistent location. This tests repeatable patterns. It does not establish general semantic accuracy. Simulated model replies cover coordination, limits, stopping, resuming and malformed output.

### Ten program jobs

Two tasks per invented specialist program used the same eight-action ceiling. The baseline searches menus in order. The guide run starts with an existing map. Setup time is excluded. Modeled interaction time assumes 150 ms per action. Context bytes are a size measure, with no token charge.

| Path | Completed | Actions | Modeled time | Context | Model charge |
| --- | ---: | ---: | ---: | ---: | ---: |
| Menu search | 5/10 | 70 | 10.50 s | 922 B | $0 |
| Guide lookup | 10/10 | 13 | 1.95 s | 1,900 B | $0 |

The guide reduced navigation while supplying more context. Real-world accessibility coverage and total model costs need additional trials.

### Forty browser jobs

Chrome 159.0.8154.113 ran offline, alternating which path went first. The fixture set covers summaries, invoice search, multipage export, form filling and column work using the same pages in both runs. The extension path ran the isolated-world page code. The baseline used Chrome’s accessibility tree, Bob’s control picker and foreground Playwright actions. Timings include local checks and exclude browser startup, Windows UI Automation, native messaging, user decisions, server delays and model time.

| Path | Completed | All 40 attempts | Same 30 completions | Steps | Tab switches | Model charge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Foreground accessibility | 30/40 | 1,206.93 ms | 1,077.79 ms | 293 | 96 | $0 |
| Extension reader | 32/40 | 359.46 ms | 300.65 ms | 219 | 0 | $0 |

Stopped tasks count as incomplete. They include an ambiguous or filled field, repeated or inaccessible pages, unsupported canvas content and mixed units. The faster local path does not demonstrate faster live site operation. For the optional online summaries, the pricing calculation using the measured prompts and an assumed 80 output tokens estimated $0.004536 for the baseline and $0.004565 for the extension. These are projections. No savings in model fees were demonstrated.

## Verification and reproduction

Run with project dependencies, the existing Windows test prerequisites, Playwright, a supported Chrome installation, FFmpeg and the .NET Framework compiler available. Commands below use the local preview output directory.

```powershell
npm test
npm run test:home
node accessibility/build.js check
node test/bench-browser-63.js --json
node --require ./test/own-home.js test/assistants-electron.js
$env:BOB_TEST_DIST = 'dist/preview-6.3.0'
npm run dist -- --config.directories.output=dist/preview-6.3.0
node test/verify-preview-63.js
node --require ./test/own-home.js test/assistants-electron.js --packaged
```

The final local suite passed **5,142 of 5,142** with no skips or cancellations. The Home suite passed **199 of 199**. Earlier runs caught a connected-calendar routing conflict, an outdated comparison expectation and a Play fixture missing the session dispatcher. The final checks include the corrected routes and the original Play assertions. The native policy check compiled the unsigned companion and setup separately and passed 93 offline checks. Additional source and packaged Electron runs exercised actual sandboxed preloads, the document workers, PDF-to-Word comparison and a verified tracked copy. The packaged evidence and two drawing suites passed with synthetic input. Chrome and Edge checks used disposable profiles and simulated host requests. Firefox’s bundle was checked without a Firefox runtime. Remaining work includes browser-managed installation, real native messaging with signed-in profiles, live UI Automation and Office, provider accounts, OCR quality on real scans and model quality on representative prose.

The local installer is `dist/preview-6.3.0/Bob-Setup-6.3.0.exe` (136,328,105 bytes). Its SHA-256 is `17d99016bbd647be69b57bb688a4b390fa649d850c142fd9c282a4cc359e418e`. The package check matched all 1,135 application source files, extension files, native browser relay, version, size and SHA-512 metadata. The accessibility binaries are excluded. No GitHub workflow or public Bob release was started.
