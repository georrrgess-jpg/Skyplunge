# Bob 6.4.0 · Windows preview

This local preview builds on `e87bcbc`. The [quick tour](README.md#bob-64-preview) includes commands you can try. The desktop app and the browser extension have separate version numbers. The extension remains at 6.3.0 and the administrator companion remains disabled and excluded.

## Drawing in Microsoft Paint

Windows logged four application hangs for Paint 11.2609.441.0. The records put the hangs about 48 to 85 seconds after launch. They identify the affected process but do not establish what triggered the hang inside Paint. The older drawing path sent the file through Bob’s general app launcher, which could reposition a window as it was opening and treated an early response as success.

- Bob saves a fresh PNG under **Pictures › Bob** before starting Paint. A disposable Electron utility uses the registered Microsoft Paint edit action for PNGs or the Windows system directory for classic Paint. This path avoids window movement, simulated drawing gestures, the clipboard and Bob’s general launcher.
- The utility checks for an existing unresponsive Paint window before activation. A second request during startup cannot cause a second launch. Startup has a 15-second deadline. Stop, quitting and account changes end the helper without closing Paint.
- Bob requires three responsive observations of the same drawing and Windows process, spaced 750 ms apart. The background watch lasts up to 90 seconds. A closed or changed window retires the watch. Two consecutive missed replies can show a recovery caption if the same request is still current. The PNG remains available even if the application fails.
- Explicit mouse and unsaved drawing requests use the existing live drawing method. That path now checks for a stuck window before trying to restore or inspect it.

### Live Windows evidence

The first apple was closed manually during observation. Two subsequent trials used fresh, independently named files made by Bob’s renderer. They went through the production utility and Windows activation path. Each window stayed on the same file, with the same handle and process, for 19 checks five seconds apart.

| Picture | Confirmed open | Total observation from launch | Replies |
| --- | ---: | ---: | ---: |
| Rocket | 2.458 s | 97.627 s | 19 of 19 |
| Apple | 2.458 s | 97.652 s | 19 of 19 |

Both files were unchanged and both test windows closed normally. No new Paint fault or hang was logged. The trials cover this Windows installation and these PNGs. A responsive window alone cannot establish the correctness of every rendered pixel. Classic Paint, real microphone input and live mouse drawing were not exercised in these trials.

The opt-in `node test/art-paint-live.js --open-test-pictures` harness generates its own images. It opens real Paint windows and can take focus. Use an idle test desktop without existing Paint windows. The regular tests use simulated Paint.

## Menus and everyday tasks

- Explicit typed and spoken paths can use the active program’s Windows accessibility controls directly. Try **“Choose Save As from the File menu”** or **“Click View, then Zoom, then Zoom In.”** Matching accounts for menu mnemonics, localized labels, shortcut annotations, icon tooltips and expanded submenus. A printed shortcut is evidence for matching only.
- A changed foreground window, stale control, ambiguous label or declined action stops the direct path. Bob does not pass the unfinished path to a model for another attempt. The existing approval rules still apply to sensitive commands.
- The request splitter skips repeated skill lookups when there is only one clause. Quoted draft text stays together. For a local prerequisite followed by a research job, the latter waits for the shortcut or its actual helper. Refusal and failure block dependent work without adding the local command to saved job text.
- Clean dictation recognizes a time correction after a filler and a sentence break. **“Be there at seven. Um, actually, eight. Bring a blanket.”** keeps eight. **“Be there at seven. Actually, eight people are coming.”** keeps both facts. The raw words remain available for verbatim replacement.
- Browser link accepts spoken page counts from one through thirty, including a pause before **“All twelve pages.”** The default limit remains twelve. Site access, page approvals, partial table review and saving still apply.

### Local measurements

| Offline workload | Earlier skill scans | Preview skill scans | Reduction |
| --- | ---: | ---: | ---: |
| 2,926 speech recognition samples | 5,142 | 2,782 | 46% |
| 131 everyday skill matches | 375 | 141 | 62% |

Run `node test/crew-routing-bench.js` to count scans on the simulated PC. The final measurement took 4.403 seconds for all 2,926 samples, with 95% of samples recognized within 4.50 ms. The 131 direct skill matches took 114 ms in total. These are local routing measurements. They exclude microphone latency, speech transcription, model calls and actions in other applications. They do not predict end-to-end speed or an API bill.

## Checks and packaging

The packaged Electron checks exercised the drawing canvas, isolated launcher with simulated Paint, cancellation, repeated saves, board recovery and assistant interfaces. Browser and menu checks used fixtures. No personal account, live mail send, real web transaction or paid model call from Bob was needed.

- The initial default run passed 5,172 of 5,176 checks. Four checks concerning overlapping jobs, saved lesson progress, window movement and early voice response failed under parallel load. All 74 tests from the affected files passed serially with unchanged assertions and deadlines. All 199 Home UI tests passed.
- With the additional browser phrase coverage, a five-worker run passed 5,176 of 5,177 checks. It exposed a timing race in the dictation fixture. A delayed 5 ms test pause let the 60 ms test punctuation timer expire before the assertion. That test now controls the clock and checks both 59 ms and 60 ms. All nine dictation tests passed. Production dictation timing is unchanged.
- After the clock fix the eight-worker run passed 5,175 of 5,177 tests. Both outstanding checks were in `test/sooner.test.js`. A volume action took 502 ms against a 256 ms target, and a continued phrase missed its expected early volume adjustment. These same checks passed in the five-worker run. All nine tests in the speech timing file also passed in isolation. The real-time assertions are unchanged. There is no clean single full run to report.
- The final clean dictation adjustment followed that full run. All 50 targeted writing, context, dictation and interface checks passed. Local formatting matched the 150 development examples. In a separate 50-example set, 12 still differed in punctuation or presentation, with no differing words. The packaged assistant and both packaged drawing fixtures passed on the rebuilt installer.
- The package verifier compared all 1,140 files under `src`, both extension manifests and bundles, browser host, disabled helper and installer hashes. The unsigned installer is `dist/preview-6.4.0/Bob-Setup-6.4.0.exe`. Its SHA-256 is `7d3f705baeefb11084471f0f53ebd10010f8c38155870bbb65b72590aeb88a7c`.

## Film

**A Night Under the Stars** is a 104-second illustrated product film. The two MP4s in `out/Bob-Film` have 6,240 frames at 60 fps, stereo audio, 11 chapter markers and optional English captions. Both versions decoded through the end. The illustration of the rocket came from Bob’s drawing canvas. Interfaces are animated interpretations with steps condensed. Open `Watch.html` beside the videos to switch quality and jump to a scene. The player passed an offline Chrome check covering playback, chapter jumps, captions, a quality switch without losing position and a narrow layout. A poster, separate captions, file checksums and the editable project accompany the film. These local artifacts stay outside the application package and Git history.
