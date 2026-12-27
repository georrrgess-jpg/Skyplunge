# Bob 6.0 Windows preview

Built from the local 5.0 baseline at `4955c34` on `codex/bob-6.0-4955c34`. The [quick start](README.md#bob-60-preview) covers the new commands. This review separates measured offline results from the checks that still need a real desktop.

## Five areas of work

### 1. Understand the screen

- “Show buttons in the row for Invoice 104” narrows a repeated control to its row. “Click Edit beside Invoice 104” works when the control can be identified uniquely. Bob checks the window, row, control state and point again before acting. A hidden owner, uncertain match or changed row can stop the action. See `test/scoped-controls-60.test.js` and `test/scoped-controls-native.js`.
- Windows Search and Run can already own the keyboard. Both shortcuts and model instructions check the focused field before reopening a launcher. Bob allows a newly opened edit time to appear, checks again before typing, and verifies the text in Run after confirmation. A changed or unverifiable field stops the action. An explicit request to toggle or dismiss the launcher still works. See `test/launcher-model-60.test.js`, `test/launcher-60.test.js` and `test/undo-local-50.test.js`.
- Hidden Win32 controls exposed a gap in relying on the accessibility tree alone. All 13 controls in one hidden test window reported that they were on screen. Bob now checks the owning window's visibility. The native fixture reads only its own hidden windows. It sends no input.

### 2. Finish common requests faster

- Local routes cover more tab, editor, launcher, arithmetic and time requests. They check the foreground app before sending an app-specific shortcut. A changed target, refusal or partial action stops dependent work.
- Selected text can be counted, sorted, cleaned or deduplicated locally. The preview renders literal text. Clipboard results are copy-only. For these edits, **Replace my text** requires a verified editable Notepad selection and checks again immediately before paste. Clipboard managers may keep a copy. See `test/text-lines.test.js` and `test/text-lines-ui.js`.
- File search now pairs worker replies with the requesting operation. Results show the folder even when a sheet or slide also matched. Revoking a folder invalidates pending results and opening a file requires a current match. Named downloads avoid inspecting the metadata of every other file.
- Screen capture defers full JPEG encoding until a changed frame is needed. Stops, lock, suspension, blocked apps and changed windows invalidate pending frames. The original pixels remain available for zoom and PNG export. See `test/capture-60.test.js` and `test/capture-60-ui.js`.

### 3. Reduce avoidable requests and account for their cost

- **Session Saver** is optional. The foreground Cost coach button confirms the temporary change. It leaves saved preferences, daily rules and approval limits intact. Natural conversation pauses, muted speech stays off and a sleeping Bob can use the setting on his next wake. End it early or let Bob rest.
- “What’s my session budget?”, “How much did Bob spend on transcription today?” and “Compare Bob’s API costs this week” use the local ledger. A missing breakdown remains unknown. The provider's billing records determine the actual charges.
- Retries recheck the allowance. Research corrections share the remaining search budget. Saver declines an uncapped search when the service rejects the cap. Charged or partially streamed browser instructions stop before automatic replay. A failed or late response with usage can still count, including after the next session starts.
- Opening the typing bar skips paid preparation. Stale prewarm requests and rapid retries after rate limits are suppressed. A dropped call now keeps unsaid lines in order while a replacement voice is connecting. Stop, an account change or a permission question can still interrupt playback.

### 4. Keep work safe through interruption

- Workshop distinguishes waiting, partial, refused and completed work. A handoff to the foreground follows the actual job. Compound tasks wait for their drawings and other dependencies. Stop interrupts pending work, including key sequences. Bob cannot recall an action already dispatched to another program.
- A scheduled job accepted as a local shortcut retains that restriction across queue waits, schedule changes and restarts. A failed shortcut cannot quietly become a paid request. Asking an unrelated question while a picture finishes no longer marks that picture as failed. New alarm and reminder checks include evening hours, changed schedules, skipped occurrences and daylight saving boundaries.
- Changing or removing an API key clears pending private UI text, input recall and relevant native edit history. Late replies and speech from the previous account cannot take over the next one. Taught routines flush the newest revision at quit, including when an earlier disk write is still pending.
- New Paint drawings normally use a separate PNG in **Pictures → Bob**. A failure to launch Paint preserves the saved image. A failed save can keep a preview on the board. Stop cancels pending preparation, rendering and future strokes. Explicit mouse drawing, existing canvases and no-save instructions take a different path. The tests exercise the real drawing renderer with a simulated Paint launch.

### 5. Make Bob easier to use

- Start offers searchable commands and editable drafts. **Ctrl+K** can limit results to one source, including Files, Tasks, Tools, History, Memory or Rewind when available. **Calculate** handles local math and unit conversions. A reviewed draft stays a draft when reopened from recent items.
- Narrow layouts, larger text, high contrast, keyboard focus, active approvals, unsaved work and recovery after failed saves have direct UI tests. Workshop keeps Pause and Stop reachable while showing an inline confirmation. A delayed reply cannot replace a newer draft.
- **Swap** and **Faster** in Dinner planner show the proposed dish, time, ingredients and shopping changes. Cancelling leaves the saved plan intact. The user confirms a replacement. Ingredient aliases and cost estimates are limited, so check packaging and dietary requirements independently.

## Measurements

These are repeatable examples or development measurements on this PC. They use controlled fixtures, a simulated model or a hidden renderer. The command set informed development. It cannot predict general accuracy, network latency or a percentage reduction in a real bill.

| Exercise | 5.0 baseline or reproduced fault | 6.0 result |
| --- | --- | --- |
| 88 handwritten requests in the typed Session | 22 handled locally, 66 simulated model requests, 49 captures | 88 correct, zero model requests and zero captures |
| Direct planner on the same set and 52 similar requests that should be left alone | 17 of 88 correct, 5 false matches | 88 of 88 correct, 0 false matches |
| One incomplete research job | 6 attempts and 30 search calls in the reproducer | 1 attempt and 5 search calls, recorded once |
| Three recurring local shortcuts that failed at the daily cap | 3 model calls | 0 model calls, spending unchanged and the task paused after the third failure |
| Named download in a folder of 2,000 files | 2 directory reads and 4,000 metadata reads | 1 directory read and 1 metadata read |
| Three unchanged screen samples, median of 9 trials | 3 JPEGs, 852,762 bytes encoded, 36.4 ms | 1 JPEG, 284,254 bytes encoded, 22.9 ms |
| Five diagram modules and Explain, 18 alternating pairs of fresh Node processes | Median registration 148.08 ms, first chart 15.87 ms | Median registration 105.25 ms, first chart 20.29 ms |
| 1.152 seconds of simulated speech | 36 appends | 5 appends with the same 55,296 bytes at the same 128 ms pause |
| Start editor in a 230-pixel layout at 200% zoom | 26 usable typing pixels | 136 usable typing pixels |

The separate, untuned language set in `test/language.test.js` gives a broader view. Bob recognized 127 of 142 commands (89.4%). He missed 15 commands and incorrectly treated one of 210 similar phrases as a command. The other recognized commands had the expected meaning. That test compares against a much older version of Bob, so only its current results are reported here.

JPEG bytes measure local encoding work. The diagram timing covers registration of those modules only. Deferring the renderer makes the first chart and first saved tour slower. The median combined registration and first chart time fell from 165.97 to 124.06 ms. Exact timings vary under load. Microphone batching reduces messages without removing words from the test audio. It does not directly measure billed seconds.

### Comparing costs

The 88 requests above test how often Bob can skip a model call. A separate exercise used ten scripted jobs that do need a model, including a form, a report and a three-store price comparison. Each job began on a new simulated desktop after a simple click and a 12-minute break. The two versions used their own code with the same replies and simulated cache rules.

At Smart pace, both 5.0 and 6.0 completed those ten jobs in 33 model turns at an estimated 4.265¢ for the jobs alone. The benefit in 6.0 comes from the extra requests it can complete locally and the retries it avoids. The test found no per-job price reduction for these identical replies.

The new `--paces` command on 6.0 also counts the initial clicks. Including those clicks, the ten pairs cost an estimated 9.972¢ at Smart and 6.350¢ at Saver. Counting just the second job in each pair gave 4.265¢ at Smart and 5.774¢ at Saver. In seven pairs, Saver used the smaller model for the first request and then needed the larger model for the job. Smart could reuse more of the instructions from the first request.

These estimates use the rates and cache assumptions in `test/cost-bench.js`. They cover the model pace only. They exclude speech, real network delays and unexpected retries. Saver can need more turns with a real model. Compare a representative session in Cost coach and check the charges with the provider.

## Repeating the checks

Use the existing development dependencies and an available Chromium installation. Make `ffmpeg` and `ffprobe` available on the test process's PATH for both video checks. The test harness creates a disposable profile. The Windows fixture creates its own hidden controls.

```powershell
npm.cmd test
npm.cmd run test:home
node --require ./test/own-home.js --test --test-concurrency=1 test/crew-preview-ui.js test/sidekick-ui.js test/menu-ui.js test/ui-smoke.js
node --require ./test/own-home.js --test test/scoped-controls-native.js
node --require ./test/own-home.js --test test/shortcuts-60.test.js test/downloads-60.test.js test/diagram-startup.test.js
node --require ./test/own-home.js --test test/cost-boundary-60.test.js test/research-cost-60.test.js test/task-budget-60.test.js test/web.test.js
node --require ./test/own-home.js test/cost-bench.js --paces
```

Use a fresh output directory for each build to keep older installers separate. The following checks open hidden Electron windows and use disposable files. Omit `--packaged` to check source.

```powershell
$env:BOB_TEST_DIST = 'dist/preview-6.0.0'
npm.cmd run dist -- --config.directories.output=dist/preview-6.0.0
node --require ./test/own-home.js test/assistants-electron.js --packaged
node --require ./test/own-home.js test/evidence-electron.js --packaged
node --require ./test/own-home.js test/art-paint-electron.js --packaged
node --require ./test/own-home.js test/art-60-electron.js --packaged
```

## Local verification on Windows

Program commit `eacc051` produced the unsigned Windows x64 installer `dist/preview-6.0.0/Bob-Setup-6.0.0.exe` (136,037,436 bytes). The build used Electron 45.8.2 and disabled publication. The 5.0 installer remains in its own folder.

The first combined suite caught seven failures. The fixes preserved unsaid messages during voice reconnection and separated a new question from a running task. Test fixtures now supply the account boundary and focused control identity used in production. The remaining checks reflect the new alarm wording, Dinner planner routing and draft storage. The original dropped-call timeout was kept. A separate shutdown warning exposed a race when saving a taught routine, which now has regression coverage.

- The final `npm test` run on the program and the benchmark in `2d7555a` passed **4,778 of 4,778** in 219.36 seconds. No tests failed, skipped or were cancelled. An earlier run skipped two video checks because the media tools were outside PATH. With existing FFmpeg and ffprobe 7.1.5 binaries on the test process's PATH, all 15 tutorial cases passed separately and both video cases ran in the final suite. No system environment settings changed.
- Both SHA-512 entries and the size in the update manifest match the installer. The embedded 7-Zip archive passed its integrity test. All 118 payload files matched the unpacked application by path, size and CRC. All 1,035 source files and 20 runtime assets in the application archive matched the checkout byte for byte.
- Of 300 packaged dependency files, 289 matched the local files byte for byte. The other 11 were package manifests normalized by the builder. Their names, versions and entry points matched. The native Koffi module targets x64 and all four WebAssembly modules passed validation.
- The Home suite passed 160 cases and the additional menu, Workshop, Sidekick and layout suite passed 49. The Sidekick checks now target the visible dialog so that hidden search results cannot stand in for its controls. Both suites used offline Chromium.
- The Win32 test read controls from an isolated hidden window. The source and packaged Electron checks exercised the encrypted planner, temporary spending preferences, native PDF output, the document reader, privacy changes and drawing. Both runs exported 14 test drawings including an apple, a cat and a lighthouse. Stop, restart, repeated saves, transparency, blocked launches and recovery from failed saves have separate coverage.
- The camera test used one synthetic frame and verified that the tracks stopped. In a hidden simulated desktop, the idle character used 0.312% of one core over 30 seconds with no additional scene messages. This is a sample for that fixture. It does not predict battery life or overall application CPU usage.
- Node reported module-type warnings for renderer imports. Electron warned about its synchronous secure storage methods. The storage tests passed, but those methods need a future migration. No model account, real microphone, live desktop actions, installer launch, release or GitHub run was part of this check.

The installer SHA-256 is `a812d5747b7af38c92bf04ed62ab88983503064348ccf1521e1f6a565658899f`. Check it against the local `.exe.sha256` file or run the following command.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath 'dist/preview-6.0.0/Bob-Setup-6.0.0.exe'
```

## Before distribution

Use a disposable Windows account with a blank Notepad document and a new, unsaved Paint canvas. Record the Windows and Paint versions, display scaling and the first step that differs from the expected result. Use made-up text only.

| Live check | Expected result |
| --- | --- |
| Open Search with **Win+S**, type a sample word, then ask “Open Windows Search”. Repeat from Start. | Bob recognizes the open field or stops if it is uncertain. The launcher stays open and preserves the sample word. Bob does not read the word back. |
| Open Run with **Win+R**, type `notepad` without pressing Enter and ask “Open Run”. | The dialog stays open. Nothing launches. A separate request to run the command needs its own approval. |
| Change the command or switch to the blank document during approval. | Bob stops. The replacement command does not run and the blank document remains blank. |
| Ask “Draw an apple in MS Paint”, then “Draw a lighthouse in Paint”. | Open each PNG in **Pictures → Bob**. Check the two drawings, original canvas and responsiveness of both programs. A slow or blocked Paint launch should leave the saved file available. |
| In a separate test, request mouse drawing on a disposable canvas and press **Stop**. | No further strokes begin. Existing strokes can remain. Identical untitled tabs can be difficult to distinguish. |

Repeat the focus checks with mixed display scaling and a keyboard-only workflow. Accessibility information varies by app and language.

Check speech with a real microphone, interruption during a live call, a key change, and actual usage receipts if authorized. Allow for charges already in flight, missing terminal usage and provider pricing changes. A local spending limit cannot guarantee an exact final invoice.

Run the required Windows checks on the reviewed commit before publication. The earlier 4.8 Windows run had failures in web automation and hologram rendering. The local checks here do not close those failures. Get explicit approval before publishing.
