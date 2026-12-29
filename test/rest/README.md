# Windows memory and response time

Before editing Bob we ran five independent fresh 8.1 profiles at c09a3460 on Windows 11 x64. They overlapped, starting at staggered times on a busy 32 GB PC. The CSV files in before record the samples, ordered by run and stage. All bytes are unrounded. Divide by 1,000,000 for MB. The old handoff value has no documented private-memory definition.

- The primary measure is the sum of private working sets from [Windows process counters](https://learn.microsoft.com/windows/win32/api/psapi/ns-psapi-process_memory_counters_ex2). Commit counts memory Windows backs even when paged out. Summing ordinary working sets counts shared pages repeatedly. Processes come from Electron and the PID of each BrowserWindow. A window's charge is the process in its row. Never add a shared process twice.
- Parts share the main heap. Windows has no private working set per JavaScript module. The parts file reports V8 samples of live allocations with a part on the stack at each checkpoint (8 KiB interval), alongside the synchronous heap delta while loading each part. The latter includes dependencies, is repeated as a reference and can be negative during collection. A zero live sample can mean below resolution. Native memory, JIT code and unattributed stacks stay in the main process. The window field can identify windows created through a part's captured factory.
- Startup means the bar is visible. Rest follows loading all four initial windows. Minute samples are relative to the bar. At 60 minutes ten offline jobs run in sequence using synthetic inputs. Their timings and descriptions are in jobs.csv. Five minutes after the last job we measure again. No real microphones, keystrokes, accounts, mail or user files are required. The benchmark uses Electron from source, the existing test hook, separate app and profile paths, a fake input device, unclickable transparent windows and no hotkey registration. Default wake word is off. A separate check exercises wake listening.
- Memory pressure causes paging. The five readings at one minute were 336–349 MB private and 584–603 MB committed. At one hour they were 78–79 MB private and 517–528 MB committed. Right after the jobs private memory was 141–145 MB. These unusually small resident figures do not represent the working cost of an actively used app.
- Five additional quiet runs without sampling measured startup in 940, 1042, 1074, 1121 and 1145 ms. Median private at rest was 392,921,088 bytes. Initial Settings opens were 309–430 ms (median 324). Subsequent switches were 10–26 ms. The earlier loaded timing run reached 38 s startup, 46 s first Settings and 144 ms on one ring press. Keep cold/warm times and machine load separate.

From the repository root set REST_REPORT to a new absolute JSONL path, REST_MINUTES=60 and REST_COOL=1, and run `node test/rest/windows.js` for each file before1.jsonl through before5.jsonl. Use `node test/rest/report.js <directory> before <new-output-folder>` to tabulate. REST_SPEED=1 instead times five ring presses and Home pages, skipping heap instrumentation. Synthetic ring context keeps other apps out of the measurement. It measures through a renderer animation frame, not the physical panel. For the overnight check use REST_MINUTES=480.

## CI comparison

The Windows installer job builds both revisions with their own dependencies, then alternates five fresh launches of each on the same runner. A median startup or private rest measurement, or an installer byte count, more than 5% above the previous push fails the job. First pushes and manual runs compare to the first parent. A missing measurement also fails.

If an increase is necessary, explain the measured cost and the reason in test/rest/exception.json. Set "base" to the full comparison SHA and "reasons" to an object with an explanation for each affected key among residentBytes, startMs and installerBytes. Notes for other revisions or measurements cannot excuse a failure. The installed-app-check artifact contains the comparison and samples.

## Follow-up runs

The five [follow-up profiles](after/totals.csv) repeat the same phases, including the same ten [synthetic jobs](after/jobs.csv). The [process data](after/processes.csv) pairs each window with its PID. The [part estimates](after/parts.csv) cover all 122 registered parts. The initial window set still has four renderers. The bar, capture, overlay and ring must be able to respond independently. The heavy model allocations were the largest clearly removable item in the first samples.

These are five-run medians in decimal MB. The samples are taken from the working checkout used during integration. Before each run the profile starts empty. The follow-up profiles started on December 29, 2026 between 20:06 and 20:10 UTC. Final typing fixes came later. They affect a running live-typing job, which this idle workload does not enter.

| Checkpoint | 8.1 private working set | 8.2 private working set | 8.1 private commit | 8.2 private commit |
| --- | ---: | ---: | ---: | ---: |
| Bar visible | 262.5 | 250.5 | 467.6 | 417.0 |
| Loaded | 348.7 | 297.2 | 606.3 | 509.8 |
| One minute | 339.5 | 277.6 | 591.7 | 527.2 |
| One hour | 78.3 | 76.0 | 521.9 | 465.3 |
| Ten jobs | 141.6 | 143.1 | 668.5 | 610.9 |
| Another 310 seconds | 149.4 | 146.3 | 711.1 | 650.4 |

The apparent increase of 1.5 MB resident immediately after ten jobs is included. Audio, video capture and local file search can still be present after closing Settings. Releasing an ONNX session does not guarantee Chromium immediately returns the WebAssembly heap to Windows.

For a single-profile observation set `REST_STABILITY=1` and `REST_MINUTES=180` to skip the profiler and collect three hours of idle data. The duration was shortened at the owner's request. No artificial clock, memory trimming, forced collection or change to the PC's power settings was used.

For a silent wake-word cycle set `REST_STABILITY=1` and `REST_WAKE_CYCLE=1`. For the recorded-voice fixture set `REST_STABILITY=1` and `REST_WAKE_TEST=1` instead. Both use a fresh test profile, a synthetic device and a loopback server. The earlier generic synthetic microphone emitted tones and a test connection with a dummy key was rejected by OpenAI. That trial was stopped and excluded. The final cycle uses generated silence.

Use `node test/rest/follow-up.js <directory> <paired-run> <output> 180 final-speed <second-paired-run>` for the short observation. Supply the directory holding calm-base1 through calm-base5, final-speed1 through final-speed5, silent-cycle and soak as JSONL files. Each paired run is a performance directory produced by the gate above. An unfinished capture is marked partial. The exported measurements contain no account data or test credentials.

## Checking the cost of opening Settings

In the [first two alternating comparisons](after/before-home-fix.csv) the private working set fell from 392.8 to 292.6 MB and time to the bar from 1,189 to 1,058 ms. A first open of Settings still took a median of 341.5 ms, against 322 ms on 8.1. These figures include ten launches per version. They prompted a second change. Inactive Settings chapters now skip layout until selected, and Home reads its bundled styles together on demand. The original policy and the order of styles are preserved.

Another experiment released a voice model in a separate frame. It saved about 7 MiB after listening but took longer to process the first block of speech, from 82 to 98 ms in ten accelerated restarts. The preview leaves that change out.

In a [separate controlled check](after/settings-open.json), five fresh launches of the original 8.2 and five launches with both Settings changes were alternated. Median first open fell from 328 to 264 ms. Before the helper was called, bar time varied from 923 to 954 ms and sampled resident memory from 277.8 to 282.0 MiB. These figures are a check on the Settings changes within 8.2, separate from the 8.1 comparison.

## Windows comparisons before the narrow panel fix

| Median on the same Windows PC | 8.1 | 8.2 |
| --- | ---: | ---: |
| Private working set with wake off | 392.1 MB | 294.9 MB |
| Private commit | 618.1 MB | 510.3 MB |
| Time to the bar | 925 ms | 905 ms |
| First open of Settings | 314 ms | 260.5 ms |
| Page switch | 15.5 ms | 10 ms |
| Ring | 4.5 ms | 5 ms |

These are the [two alternating runs](after/latency.csv) on the 8.1 snapshot and the 8.2 application source at `2c3a8afc`. Each run uses five fresh profiles per version. The table pools the ten starts per version and the five ring presses and five page switches per start. The Windows installer builds were compared by file size. Timings use the Electron source runner with synthetic input. These are separate from the overlapping heap profiles.

Across the ten paired and five separate 8.2 launches, cold Settings took 189–289 ms. Ring took 2–18 ms, and page switches took 7–22 ms. The longest start took 6,266 ms. The other 14 starts took 868–960 ms. The outlier is included. Its cause was not established. The cold page and ring targets held across this sample. Other pages, a loaded PC or a physical screen may differ.

The paired private working set was 24.8% lower at rest. The fresh 8.1 reference was already below 400 MB. Neither a 75% reduction nor a fixed ceiling on all configurations has been established. In [a quiet wake-word test](after/quiet.csv), the 8.2 private working set was 293.9 MB with wake off, 392.5 MB after 30 seconds of listening, 370.8 MB after five minutes and 362.9 MB five minutes after turning it back off. This test exercises a synthetic input stream in one profile.

The five-run Windows gate passed twice without an exception. The first paired batch measured 392,032,256 to 295,882,752 bytes and 918 to 909 ms. The second measured 393,777,152 to 292,790,272 bytes and 930 to 904 ms. The x64 installer went from 139,403,230 to 139,466,023 bytes. To reproduce the export with these file names, replace `final-speed` with `release-speed` in the command above.

## Recheck with five other test profiles open

In the narrow panel, a voice command could focus the right shopping list heading and still leave it behind the strip when the font and page sizes settled. The fix in `6011bc09` uses the final panel geometry before focusing. In 35 repetitions the heading was hidden eight times before the fix and zero times after. The test and its assertions were unchanged.

The [next two comparisons](after/paired-busy.csv) used the new source and its installer, with five hour-long profiles open alongside the single stability run. The same machine was slower on both versions. Median private working set fell from 389.1 to 293.0 MB. Median bar time fell from 1,250 to 1,203 ms. The two batches measured 1,175 to 1,197 ms and 1,380 to 1,209 ms respectively. The initial launch took 8,002 ms on 8.1 and 6,022 ms on 8.2. All are included.

Median cold Settings time fell from 384 to 323.5 ms. Seven of ten paired 8.2 opens exceeded 300 ms. The slowest was 417 ms. The ring took at most 23 ms and switching pages took at most 24 ms. The installer is 139,465,832 bytes. Both regression gates passed without exceptions. The extra five 8.2 launches recorded under *separate* had a median cold open of 293 ms and include one 6,300 ms launch. The *separate* 8.1 reference repeats the initial baseline.

## Last five hour-long profiles

The [last five sets of readings](release/totals.csv) began on December 29 between 21:38 and 21:42 UTC. They started on `2c3a8afc`. The narrow-panel fix was added before they opened Home. None received a command to focus a target in the side panel. Each run records [processes and windows](release/processes.csv), [part samples](release/parts.csv) and [ten offline jobs](release/jobs.csv). These are additional profiles with a different paging pattern. They do not replace the initial matched sets.

| Checkpoint | Median private working set | Median private commit |
| --- | ---: | ---: |
| Bar visible | 248.1 MB | 412.6 MB |
| Loaded | 296.8 MB | 511.7 MB |
| One minute | 276.0 MB | 527.5 MB |
| One hour | 191.6 MB | 468.4 MB |
| Ten jobs | 245.6 MB | 611.0 MB |
| Another 310 seconds | 246.1 MB | 645.4 MB |

Private commit after ten jobs and a cooldown remained above the fresh idle value. Long-idle stability and release of all resources after work are different checks. The tests do not demonstrate a return to the cold footprint after every task.

## Final comparison after closing the extra profiles

The [final timing data](after/paired-quiet.csv) comes from the built source at `6011bc09`. The single long-idle observation was still open. Two more batches alternated five launches of each version. The table gives medians for those ten starts per version, 50 ring presses and 50 page switches. All four Windows regression gates on this version passed without notes.

| Median on the same Windows PC | 8.1 | 8.2 |
| --- | ---: | ---: |
| Private working set with wake off | 392.8 MB | 293.1 MB |
| Private commit | 620.0 MB | 508.2 MB |
| Time to the bar | 967.5 ms | 956.5 ms |
| First open of Settings | 311 ms | 266 ms |
| Page switch | 16 ms | 10.5 ms |
| Ring | 4 ms | 4.5 ms |

The two fresh comparisons measured 392,728,576 to 293,457,920 bytes and 1,002 to 958 ms, then 395,706,368 to 292,995,072 bytes and 961 to 956 ms. The installer file size was the same as in the busier runs. The five extra 8.2 starts recorded under *separate* gave a median first open of 268 ms. The *separate* 8.1 rows repeat the initial reference and are excluded from the paired results. Across all 15 of these 8.2 starts, first Settings opens took 250–277 ms. The quiet median memory saving was 25.4%. Use `quiet-speed` as the prefix when exporting these five extra runs.

## Three hours at rest

The [uninterrupted observation](after/soak-180.csv) started with the 8.2 source at `460c04a6`. It ran on December 29 from 3:07:44 pm to 6:07:44 pm Eastern. This profile stayed idle with wake off. It did not exercise the subsequent changes to active typing, Home or voice navigation. The original eight-hour job was stopped just after its three-hour sample, as requested. No post-idle jobs were run in that profile.

At the first loaded checkpoint 293.9 MB was resident. From minute 10 through 180, private commit stayed between 463.1 and 464.8 MB. The main JavaScript heap went from 63.1 to 63.7 MB. Seven processes and four windows were present at every ten-minute sample. The private working set fell as Windows paged memory out, then rose from 35.3 MB at one hour to 41.2 MB at three hours. These paged values understate the cost of fresh use. No sustained increase in private commit was apparent in that interval. This run does not establish eight-hour stability.
