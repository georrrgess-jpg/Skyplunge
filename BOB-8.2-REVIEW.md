# Bob 8.2.0 · Windows preview

These notes describe the local, unsigned x64 preview built from `6011bc09` before the release. The published installer is built and checked again by GitHub, so its size and SHA-256 differ from the ones below. The preview is in `dist/preview-8.2.0`. Keep the previous installer while evaluating the new one. The optional Windows 11 short context menu package was left out because this PC lacks the C++ Windows SDK. The ordinary file helper and browser hosts are included.

The installer is 139,465,832 bytes. The 8.1 preview was 139,403,230 bytes. All 1,642 files under `src`, 38 external helper and extension files and the four speech model assets were checked in the built app. Installer SHA-256 is `d43991132dd529e66709bea7189a856c0a6d2a933de0455cee5e6a5eca35678c`.

## What changed at rest

Ask **“How much memory are you using?”** to get the current Windows figure and the three largest processes, with window or service names where available. Windows charges memory to processes. Parts share a JavaScript heap, so their recorded figures use sampled allocations. The older 1,145 MB handoff figure has no documented counter. This preview uses the private working set and reports private commit separately.

Bob now waits until needed to run speech detection while retaining the beginning of speech. Home prepares the page being approached. Settings skips layout work for inactive chapters and reads its local styles together. Photo search uses a compact place index, expands saved face records on demand and retires idle workers. Proofreading reuses its dictionary, the studio opens its drawing library on demand and completed text recognition tasks release images. The four startup windows stay independent for quick access. The rejected voice-frame change saved about 7 MiB after listening and slowed first-block processing.

| Median on the same Windows PC | 8.1 | 8.2 |
| --- | ---: | ---: |
| Private working set with wake off | 392.8 MB | 293.1 MB |
| Private commit | 620.0 MB | 508.2 MB |
| Time to the bar | 967.5 ms | 956.5 ms |
| First open of Settings | 311 ms | 266 ms |
| Page switch | 16 ms | 10.5 ms |
| Ring | 4 ms | 4.5 ms |

The [last paired trials](test/rest/after/paired-quiet.csv) covered ten fresh starts per version with the five hour-long profiles closed. Median private working set was below 400 MB, down 25.4%. The original 8.1 build on this machine was already below 400 MB. These results do not establish a 75% reduction. In 15 total quiet 8.2 starts the ring took at most 19 ms, the first Settings page took 250–277 ms and subsequent switches took 7–15 ms. Bar time ranged from 870 to 982 ms.

Under [heavier load](test/rest/after/paired-busy.csv), first Settings opens improved from 384 to 323.5 ms at the median. Seven of ten paired opens still missed the 300 ms goal, and one separate launch took 6.3 seconds. Paired startup improved overall, but one five-pair batch rose from 1,175 to 1,197 ms. The measurements cannot guarantee that every launch or task will be faster.

In [five additional hour-long profiles](test/rest/release/totals.csv), median private working set was 245.6 MB after ten jobs and 246.1 MB after another 310 seconds. Private commit remained elevated after those jobs. Windows paging affected all longer measurements. The tests cover a single PC using synthetic inputs.

The [Windows measurement notes](test/rest/README.md) explain how to repeat the tests and how the new Windows CI check compares five launches per version. It fails if private rest memory, time to the bar or installer size increases by over 5% without an explanation tied to that baseline. Only local runs have been performed for this preview.

On a separate fresh profile, quiet wake listening used 370.8 MB after five minutes. Five minutes after turning it off, the app still used 362.9 MB, above the 293.9 MB cold reading. Chromium retained memory after the model was released. The 18 recorded voice checks passed on Windows. An earlier fake microphone generated a tone and the test attempted a connection to OpenAI with a dummy key. The service rejected it. The trial was stopped and excluded, and the harness now uses a loopback address and generated silence. No personal audio or real key was used.

The [three-hour idle observation](test/rest/after/soak-180.csv) finished at 6:07:44 pm Eastern. Private commit stayed within 463.1–464.8 MB from minute 10 onward. This profile began before the final changes to active typing and Home and remained idle throughout. The check ended after three hours at the owner's request. Eight-hour stability remains unverified.

## Checks on this build

The JavaScript suite ran twice after the Settings change. The final run, after a further fix to narrow panel navigation, had 6,918 passes, no failures and four skips. The opt-in visual test passed separately. Two video conversion tests need FFmpeg and the PDF round-trip needs LibreOffice. Those three checks were unavailable here.

All 384 Home checks passed on the final app source, including the new tools. A previous run found that the keyboard could focus a shopping list heading behind the toolbar when the text size changed in a narrow panel. The failure occurred in eight of 35 repeated trials. Applying the final panel geometry before focusing eliminated it in the next 35.

## Using the preview

### PC Doctor

Say **“Why did it crash?”** or open **Everyday → PC Doctor**. A quiet notification can open the same view after Windows reports an application failure or unexpected restart. The notice can be turned off. Choose a failure to see the preceding ten minutes, recent changes, recurrence, confidence and a first step.

The local collector reads Windows event records, reliability history, error report metadata, update and device history and available memory and thermal warnings. It only lists dump names and dates. Known codes link to their sources. A rare code can be explained after approval using the code, a valid module name and its version. Missing privileges lead to a guide. Bob never elevates in the background.

The automatic trial is limited to a supported power-plan change after a driver power-state failure. It asks for approval, attempts a restore point where permitted and checks again if one cannot be confirmed. It records the trial and checks for recurrence. Rollback verifies the current state first. Other actions are guided. Signs of possible hardware failure take priority and prompt a backup.

The first diagnosis matched **35 of 40 controlled records**. **0 of 28** diagnoses rated Strong were wrong. Four cases remained unclear and one received a mistaken tentative explanation. These are synthetic failure classifications. They cannot establish real-world root causes or how often a repair works. The Windows event filter was accepted and closed without reading an event. The tests used synthetic event providers and simulated changes. No user logs, dumps, administrator prompts, restore points or power settings were used. See [the cases and sources](test/pc-doctor-results.md).

### Trip Keeper

Open **Everyday → Trip Keeper**, paste a booking message or import an EML or text file. You can also opt into a connected mailbox, review the candidate messages and choose which to import. Check the local times, time zones, addresses and codes before saving. **“What’s the plan for Friday?”** opens the itinerary and uses the saved trip locally.

Travel checks are optional. While Bob is running on the day of a flight, he can check approved airline messages or a supported public result link at 15-minute intervals. The reader recognizes 15 airline domains. It needs a flight-specific result that can be read without signing in. A future paid provider has an adapter interface. No paid feed or key is included. Check the source if a flight has no match or the reports disagree.

Bob checks connection gaps on the PC and only shows alternatives backed by quoted times and prices, up to two. There may be none. No itinerary change is made with the provider and no payment is submitted. This version supports up to 24 trips. Mail, status pages and disruptions were tested with controlled inputs. Live airline sites and personal mailboxes were not used. Google and Microsoft mail still depend on the [desktop registrations](GOOGLE-MICROSOFT-SETUP.md).

### Number Detective

Open **Documents → Number Detective**. Drop CSV, TSV, XLSX or XLSM files or choose a folder. Up to 16 files and 16 MiB in total can be read at once. Folder selection uses files directly inside that folder. Hidden sheets are skipped. Use saved formula results and save the workbook first. Macros are never run.

Ask a question such as **“Total amount by region”**. Open **How I got this** to check filters, excluded rows, source files and join checks. Try **“only 2026”** or **“without returns”**, then save the question for compatible files next month.

Common questions and follow-ups run locally. For other questions the user reviews the masked question, headings, inferred types and synthetic examples before a model call. Review headings carefully because they can contain personal information. The response has to be a single structured query. A worker uses bound values and generated column identifiers in read-only, in-memory SQLite with an authorizer. It rejects unsafe joins and incompatible units. Queries time out after four seconds. Opening a dataset has its own 25-second limit. The room closes when the tool is left or after five idle minutes.

All **40 known answers** passed through the local query path, including joins, groupings, filters and excluded rows. These tests do not measure a live model’s ability to translate arbitrary questions. See [the questions](test/detective-answers.test.js) and [safety tests](test/detective.test.js).

### Menus, explanations and Windows navigation

Use **Ctrl+F** in Learn, Everyday or Automate to filter tools. **Enter** focuses a matching tool and **Escape** clears the filter. Change between grid and list without losing the search. Settings shows actual shortcuts and permission state. Explanation cards wrap long text and show progress and keyboard controls. Checks covered narrow layouts, light and dark themes, high contrast and large text.

The catalog covers 94 Settings pages, eight Explorer locations and six Control Panel tools. The destination resolver improved from **14 to 50 correct out of 50 development cases**. All 50 requests also passed through the speech router with the OS launcher simulated. This measures known requests. It does not prove a requested page exists on every Windows build.

When the task window is too small, Bob checks the current window, focus, page, monitor and available space before fitting it. He skips ambiguous, snapped or changed windows and offers Undo after a verified change. Simulations covered 100 geometry combinations, 25 interruption cases and 23 exclusions. Physical multi-monitor scaling, live app navigation and screen readers still need validation. The typing checks also cover delayed letters, cursor jumps and cancellation while a correction is pending.
