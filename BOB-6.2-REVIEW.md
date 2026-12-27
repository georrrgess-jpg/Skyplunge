# Bob 6.2 Windows preview

Built locally on 2026-12-27 from `ea9c7d4` on `codex/bob-writing-33ab67f`, based on `33ab67f`. See the [quick tour](README.md#bob-62-preview) for voice commands. No new production dependencies. No installation, CI dispatch, push or publication.

## What to expect

- **Movie Night** opens on the desktop with “Bob, pick a movie” or “What should we watch tonight?” A direct request brings the window forward, restores a minimized window and preserves an active screening. The illustrated marquee and spotlights animate once on entry. Reduced motion disables the sweep and the card transitions.
- **The group** answers three questions each, by voice or tap. Viewers can set age limits, country, services and previously seen titles. An explicit yes and enabled memory allow encrypted local storage. A one-night visit keeps the follow-up in memory only while Bob remains open. Forgetting the household removes the saved limits and history.
- **Discovery** uses one OpenAI request for eight candidates, with separate reasons per viewer. The payload includes preferences, age limits, services, country and recent viewing feedback. It omits viewer names. Public JustWatch and Apple catalog searches check titles, release years, runtime, local certificates and services. Age floors are conservative product choices. The current mappings cover 14 countries and 10 providers. Unrated or incompatible picks are excluded. A title with unconfirmed service availability has no launch button.
- **Picking** opens an approved provider title URL through Windows’ HTTPS handler. This may be a browser. The user controls sign-in and playback. Up to three cards are visible. “Seen it”, “Too long” and “Something older” use the checked reserve without another model request. When it runs out, Bob says so. A selected saved setup can open with the title. Film mode queues routine Bob rule and task completion notices for the runtime plus ten minutes, with an early exit. Timers, failures, approvals, other applications and Windows settings remain unaffected. Bob asks for one word once between 6 a.m. and noon the next day if awake, ready and in use. Only a remembered household retains feedback.
- **Calendar** uses local time and encrypted storage. Voice additions avoid a planning call. Invalid or ambiguous dates open an editable draft when the calendar intent is clear. The month, week and agenda support search, colors, date navigation, reminders and recurrence. Drag one-time local events or use the keyboard and editor. Home provides window positioning and full screen. Connected calendars and tasks can be shown read-only. There is no implicit sync or invitation.
- **Clean dictation** works beside the existing scribe. Hold Ctrl+Shift+F8 or say “Write this”. A local draft is available before any formatting call. A correction, list or more than two sentences can trigger one text-only request with program, field and style. Session Saver, sensitive content or unavailable budget can keep formatting local. Ordered wording, numbers and negative scope are checked locally. Failed validation uses the local draft. “No, word for word”, “Make that a list” and “More friendly” require the same verified insertion within 90 seconds. The raw transcript is temporary. It cannot restore words the speech recognizer never heard.
- **Writing help** requires the direct phrase “Help me while I write”. No program is allowed at first. The writing page separates the app list, block list, cloud suggestions, library excerpts and phrase learning. The session ends on stop, lock, suspend or account change. The Windows accessibility provider must report a supported editable field and caret. Uncertain, password, payment and private contexts are skipped. A verified Word, Gmail compose or Notepad field is rechecked for identity and change before dispatch, display and acceptance.
- **Local suggestions** use snippets, saved names and addresses, and optionally learned phrases. On a miss and only with cloud enabled, a four-word paragraph and 400 ms of quiet can trigger a request for up to twelve words. Up to three matching library passages require separate permission. The gray window takes no clicks or focus. Shortcut ownership begins with an acknowledged offer and ends when hidden. Tab accepts, Ctrl+Right takes one word, Escape dismisses. Three ignored offers pause that paragraph. Activity reports daily counts, estimated suggestion cost and the median of up to 100 recent pause times.
- **Personalize** previews Split, coordinated or independent window colors, the Pen pointer, highlights and changing task steps. Progress distinguishes finished steps from the current one. Aurora follows task activity and observes reduced motion and capture restrictions.

## How often the draft needed an edit

The main evaluation uses 150 fictional, independently authored transcript and target pairs, 30 for each of five field types. Two agents wrote the sets without access to the code, earlier examples or output. Each exact mismatch counts once, even if a user might accept either version. The secondary comparison ignores case and compares ordered groups of letters and digits. A punctuation difference can matter. A wording difference can also be a harmless choice between a spoken number and digits.

The **first blind run** at `82b8b1e` matched 88 of 150. The other 62 drafts (41.3%) included 39 formatting differences and 23 with different word or number tokens. One date correction dropped the subject of the sentence. The follow-up guard handles repeated articles and prepositions, and the cleaner now recognizes more units, repeated phrases and year corrections.

The **recheck** at `ea9c7d4` matched 91 of 150. The other 59 (39.3%) included 40 formatting differences and 19 word or number differences. The same examples now serve as regression evidence. The second score is no longer blind. The remaining differences include chat punctuation, some false starts, and speech without clear correction cues. Review important text before sending.

| Field | Exact | Formatting differences | Other wording differences |
| --- | ---: | ---: | ---: |
| Chat | 14 | 9 | 7 |
| Mail | 18 | 8 | 4 |
| Document | 18 | 9 | 3 |
| Search | 26 | 3 | 1 |
| Code comment | 15 | 11 | 4 |

Separately, the 150 development examples match all 150 targets after tuning. Of these, 72 stay local and 78 are eligible for formatting. A further 50 examples initially matched 23 targets and now match 38, with the other 12 differing in formatting. The validator rejected 1,450 individual word or number substitutions across those 200 development examples. These evaluations score the immediate local draft. They do not measure microphone accuracy, optional model quality, insertion failures or the user's own editing decisions.

## Verification

- The full core run passed 4,937 checks. Home passed 179 checks. Additional UI coverage passed 49 checks. All three reported zero skips. The core run began before the final date guard. The final focused run passed 134 checks across all new features including those corrections. These counts overlap.
- Early checks caught outdated routing expectations, a small settings target, calendar keyboard traversal, and an approval that could scroll the wrong panel. The original utterances remain in the route corpus with the intended local Calendar destinations. The accessibility suite now checks mounted Calendar, Writing and Movie Night views, native date input segments and four-way calendar focus. The approval test checks movement in both directions.
- The final synthetic suggestion test measured a local median of 0.109 ms and p95 of 0.187 ms across 250 engine calls. Ten controlled replies with 400 ms quiet and a scripted 35 ms response had a median of 455.734 ms and p95 of 455.760 ms. This excludes native polling, live network service and display time. In the app, Activity measures from the Windows input timestamp through the renderer acknowledgement and show request.
- The hidden Win32 fixture checked owner and visibility behavior. The source and packaged Electron checks used disposable profiles. The packaged checks passed for Home, Evidence and both drawing suites. The real preload handled Movie Night, the encrypted calendar, Writing and an acknowledged suggestion. Input, shortcuts and the Paint launch were simulated. Electron reported deprecation warnings for the existing synchronous safeStorage APIs.
- A public US catalog check found verified service links for eight sample titles after fixes for provider URL formats. No playback, account sign-in or paid model call was made. Catalog responses can change and are not a guarantee of subscription access.
- The unsigned Windows x64 installer is `dist/preview-6.2.0/Bob-Setup-6.2.0.exe`, 136,139,327 bytes. Both SHA-512 fields and the size in `latest.yml` matched. All 1,080 source files and 20 included assets matched the checkout byte for byte. Dependency manifests, runtime assets and the unpacked native module were checked. 7-Zip validated all 118 embedded files, and each payload CRC matched the unpacked build. The archive reader also flagged trailing data after the embedded archive in the NSIS executable. The installer itself was never launched. The separate SHA-256 file contains `8f72b1333a4d78e2849ff5b9ed4835080adfbb692c4f542776855041a1230c3a`.

## Reproduce locally

Use the existing development dependencies, a local Chromium browser, Playwright, FFmpeg and ffprobe. Point the packaged checks at a fresh Windows output directory when rebuilding.

```powershell
npm.cmd test
npm.cmd run test:home
node test/clean-eval-62.js --details
node --require ./test/own-home.js --test --test-concurrency=1 test/crew-preview-ui.js test/sidekick-ui.js test/menu-ui.js test/ui-smoke.js
node --require ./test/own-home.js --test test/scoped-controls-native.js
node --require ./test/own-home.js test/assistants-electron.js
$env:BOB_TEST_DIST = 'dist/preview-6.2.0'
node --require ./test/own-home.js test/assistants-electron.js --packaged
node --require ./test/own-home.js test/evidence-electron.js --packaged
node --require ./test/own-home.js test/art-paint-electron.js --packaged
node --require ./test/own-home.js test/art-60-electron.js --packaged
```

## Before distribution

Use a consenting test account and sample documents for live checks. Try a real microphone, release the shortcut mid-utterance, switch fields during dictation and confirm that unsafe targets receive nothing. Test Word, Gmail and Notepad at multiple display scales, shortcut conflicts, a private browser window and provider latency. Measure the user's actual edit rate separately. Check the desired country's catalog, streaming handoff, chosen setup and next-morning check-in. Production signing and publication require a separate decision.
