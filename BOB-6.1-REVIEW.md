# Bob 6.1 visual preview

Built locally on Windows x64 on 2026-12-27. Program and tests are in `261cf7c` on `codex/bob-visuals-c2c4fe9`, based on `c2c4fe9`. No new production dependencies. The [quick tour](README.md#bob-61-preview) lists commands.

## What changed

- **Reading light** matches words and short phrases in the visible portion of a verified Windows app. It uses the existing browser, privacy, game and foreground checks, masks sensitive regions and rechecks the target before drawing. Only rectangles, display options and match information go to the click-through highlight surface. Up to 100 matches are available for 30 seconds. A recent pointer target can also be spotlighted without another click.
- **Window guide** resolves a known page, tab or control name locally in the current layout. F1 shows a short tour. In a tiny window or with a collapsed group, Bob can offer the parent page or search instead of a hidden control. Opening a page uses Home’s ordinary navigation checks.
- **Visual lessons** combine five illustrated topics with worked examples, quiz feedback and Windows narration. Try dragging the fraction or slope control. Review a personal deck by number from the lesson chooser. The card exercise leaves the Study schedule alone and only reads a card aloud on request. Other subjects can use the existing model-assisted board. Its accuracy and cost depend on the request and service.
- **Personalize** previews three window treatments and a coordinated icon option. The Working tab controls the screen edge, progress label and marker color. Aurora traces the edge on activity changes, yields to the pointer and stops on reduced motion.
- **Desktop play** adds an entrance from the bar, a taskbar seat, jumps, dancing, flips and a finite landing effect. Only a direct invitation can start a visit. The existing restrictions for sharing, calls, games and full-screen apps still apply.

## Verification

| Local check | Result |
| --- | --- |
| Full Node suite | 4,811 passed, zero skips in 221.4 seconds on the second run. |
| Home suite | 166 passed, zero skips. |
| Additional UI run | 56 passed, zero skips. Includes overlapping visual checks and a new normal-motion check. |
| Final targeted run on the committed code | 136 passed, zero skips, including the added deck-order case, reading, keyboard routes, native control fixture, play, lessons and seven offline renderer checks. |
| Hidden Desktop play Electron window | Verified transitions and six self-removing rays after a spoken flip command, reduced motion, sharing pause and Home instructions. During a simulated 30-second idle sample there were zero additional scene messages and combined CPU was about 0.57% of one core. |
| Hidden source and packaged Electron windows | The sandboxed Home renderer opened a lesson, advanced, showed extra help, highlighted Quiz me, scored an answer and opened Working. Packaged checks also covered document comparison and simulated Paint export, recovery and Stop. |
| Windows installer | Both manifest SHA-512 entries and size matched. The embedded 7-Zip archive passed its test. The 118 payload files matched the unpacked app by path, size and CRC. All 1,048 source files and 20 included runtime assets matched the archive byte for byte. |

The counts overlap. The full run preceded the last numbered-deck and motion refinements, which were covered by targeted and packaged checks. The first full run passed 4,804 of 4,807 tests. The changes restored help for Cost coach and the shortcuts for selecting the address and next word. The routing corpus now requires the local photosynthesis lesson for the step-by-step request. The new UI checks also exposed a Study tab overflow at 300 and 480 pixels. Tabs now wrap and pass at both widths.

The unsigned installer is `dist/preview-6.1.0/Bob-Setup-6.1.0.exe` (136,064,147 bytes). SHA-256 is `6f9ef731134a5f9cfe9732efad9fcaf29931dc5358d12a51397f8543c35a5740`. No installer launch, remote workflow, push or release was performed.

## Reproducing the checks

Use the existing development dependencies, Chrome, Playwright, FFmpeg and ffprobe. Use a fresh output directory when rebuilding. Set `BOB_VISUAL_CAPTURE=1` to write synthetic screenshots under `test-output/61-preview`.

```powershell
npm.cmd test
npm.cmd run test:home
node --require ./test/own-home.js --test --test-concurrency=1 test/visuals-61-ui.js test/crew-preview-ui.js test/sidekick-ui.js test/menu-ui.js test/ui-smoke.js
node --require ./test/own-home.js --test --test-concurrency=1 test/feature-help-50.test.js test/shortcuts-60.test.js test/lessons-61.test.js test/wayfinder-61.test.js test/reading-61.test.js test/play-61.test.js test/visuals-61-ui.js test/play.test.js test/play-context.test.js test/lens.test.js test/scoped-controls-60.test.js test/scoped-controls-native.js
node --require ./test/own-home.js test/play-electron.js
node --require ./test/own-home.js test/assistants-electron.js
$env:BOB_TEST_DIST = 'dist/preview-6.1.0'
node --require ./test/own-home.js test/assistants-electron.js --packaged
node --require ./test/own-home.js test/evidence-electron.js --packaged
node --require ./test/own-home.js test/art-paint-electron.js --packaged
node --require ./test/own-home.js test/art-60-electron.js --packaged
```

## Remaining live checks

1. On a non-private article in a supported Windows browser, try a repeated phrase near an edge, a wrapped phrase and a mixed-DPI second display. Try both spoken and typed follow-ups. Check refusal after changing tabs or foreground windows. A stationary wheel turn dismisses the marks. Simultaneous pointer movement and scrolling or a page moving on its own may temporarily leave a stale overlay. Repeat the request to refresh it. The aid does not continuously capture the desktop.
2. Test a real microphone, Windows narration, interruption and a live explanation of a subject outside the five built-in topics. The fixtures used synthetic speech and model input. Check pronunciation and actual service usage before making performance or pricing claims.
3. Confirm real taskbar placement and app-specific behavior during screen sharing. Check Windows SmartScreen and installer behavior only with approval. The Electron fixtures reported existing warnings about synchronous safeStorage calls.
4. Run the required Windows CI checks on a reviewed commit before release. The earlier 4.8 web and hologram failures remain unverified on GitHub. Publishing requires explicit approval.
