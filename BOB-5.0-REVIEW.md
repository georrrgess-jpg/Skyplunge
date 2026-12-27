# Bob 5.0 preview review

This is a local Windows build. The review used synthetic app controls, disposable profiles and offline fixtures. [Try the commands](README.md#bob-50-preview) or see [the handoff](HANDOFF.md) for the release state.

## What slowed people down

| Finding | Change | How to check |
| --- | --- | --- |
| Search and Run could already have the keyboard. A click in the same place could mean a different control. | Check the live edit, window, popup and control under the point. Reuse a verified field. Check the full Run value again after consent. | `active-field.test.js`, `number-safety-50.test.js` |
| A background tab lookup could occupy the worker needed to press a button. | Reuse an in-progress outline and give optional tab context one 120 ms allowance. Explicit tab operations still request current identities. | `tab-speed.test.js` simulates a stalled outline and checks the exact requests. The allowance is for context only. |
| Small tasks could invoke a model, wait on an unrelated scan or open a second copy of an app. | One point query handles a typical pointer inspection. More arithmetic, tab, zoom, volume and Bob page commands run locally. Guard ambiguous requests and exact app matches. | `quick-everyday.test.js` requires all 17 examples to use zero network calls, agent sends or screen grabs. Also see `apps-reliability.test.js` and `everyday-shortcuts.test.js`. |
| Repeated Paint tool changes could stall or focus a different window. | Render and check a new PNG, save it once, open it in Paint and check for the matching responsive window. Keep the file if launch fails. Show the image on Bob’s board if saving fails. | `art-paint-file.test.js`, `art-paint-electron.js`. The latter checks 1536 × 1024 files and visible red and green in the apple. |
| A queued command could release the next step after a refusal or before drawing finished. | Keep completion tied to that submission even when Bob cleans up the wording. Stop dependents on refusal or a changed Run value. | `reliability-50.test.js` includes delayed rendering, Stop, a declined numbered click and a changed command. |
| Typing could pay to prepare a model reply. A local confirmation could reach live voice through Undo. | Skip speculative calls for typing and Saver. Keep private prompts and numbered labels on local output. Rank optional changes by recent estimated spend and support undo. | `coach.test.js`, `voice-reliability.test.js`, `undo-local-50.test.js`. Compare the same period of typical usage before and after. Savings depend on actual requests. |

## Interface audit

| Surface | Problem and correction |
| --- | --- |
| Home, search and shared menus | Settings preload could disable keyboard help. Assigned numbers and help now agree. Long menus scroll inside the screen, dismissal returns focus, and dialog padding keeps a draft open. |
| Floating bar, tray and approvals | Make the selected suggestion and approval actions reachable at large text sizes. Keep multiline editing keys. Show registered shortcuts and available pages, with distinct waiting and error states. |
| Settings and first run | Restore controls after a failed key check. Keep later edits after a late response. Failed writes retain the previous key, settings and shortcut. |
| Reminders and Workshop | Validate the latest time before saving. Preserve drafts while a response is pending. Tie Workshop edits and approvals to the selected job and current question. |
| Desktop tools and widgets | Serialize edits, show rejected saves and recover focus. Keep appearance controls reachable with a keyboard and enlarged text. |
| Dinner planner | Match available ingredients and quantities to planned dinners, list what is missing and support a 15-minute filter. Open the planner directly or full screen. |

## Local verification record

The 5.0.0 Windows x64 preview contains the program from `ba6f4c8`. All 1,020 files under `src` matched the unpacked application archive byte for byte. The installer size and both SHA-512 entries matched the local build manifest. No code-signing certificate was configured.

- The full local suite passed 4,164 of 4,166 cases with zero failures. Two tutorial video checks skipped because FFmpeg and ffprobe were unavailable. Two restart fixtures logged a missing temporary folder during teardown. After changing test cleanup to wait for both sessions, all 39 related cases passed without that warning.
- Home and companion interfaces passed 52 Chromium cases, including 40 new audit cases. The menu, Workshop preview, sidekick and layout suites passed another 49. The checks cover dark and light modes, narrow windows, high contrast, large text and keyboard access.
- Source and packaged Electron runs passed. The Cost coach test applied Saver and restored Smart through the real sandbox. Both Paint checks exported an apple, a lighthouse and a cat with a simulated launch. These timings exclude real Paint startup.
- The initial combined runs exposed a voice approval shape mismatch and a compact menu tooltip mismatch. Both were corrected in the application. The original assertions remain in place.
- Electron warned about the existing synchronous `safeStorage` calls. Encrypted writes and reads passed. Plan an asynchronous migration before an Electron upgrade that removes those calls.

## Repeat the checks

Use the repository’s existing Node, Electron and Windows build dependencies. The accessibility tests need Playwright. The UI suite uses Chrome or Edge. Set `BOB_TEST_CHROME` to the installed browser executable if discovery fails. The tutorial video checks require both FFmpeg and ffprobe.

```powershell
npm.cmd test
npm.cmd run test:home
node --require ./test/own-home.js --test --test-concurrency=1 test/crew-preview-ui.js test/sidekick-ui.js test/menu-ui.js test/ui-smoke.js
node test/assistants-electron.js
node test/art-paint-electron.js
npm.cmd run dist -- --config.directories.output=dist/preview-5.0.0
$env:BOB_TEST_DIST = 'dist/preview-5.0.0'
node test/assistants-electron.js --packaged
node test/art-paint-electron.js --packaged
```

## Before distribution

- On a disposable Windows desktop, open Search and Run before asking Bob to use them. Check a harmless command, decline it, and change the value during approval. Check switching tabs, overlapping menus and a password field. The Run checks assume the English Windows dialog. Some custom controls expose no accessibility information.
- Try an apple, a second subject and an explicit unsaved drawing in real Paint. Keep a separate unsaved document open. Check an unavailable Paint installation, a slow startup and Stop. The hidden Electron checks simulate the launch. There is no native crash dump identifying the original failure.
- Check the actual tray, keyboard, voice, microphone and multiple displays with mixed scaling. Test full screen, Escape and returning to a docked panel. Verify real provider costs separately. The local ledger contains estimates.
- Run the required Windows checks before release. The earlier 4.8 web timing and software-rendered hologram failures are still open. Keep the existing assertions and timing limits.
