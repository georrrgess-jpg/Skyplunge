# Bob 9.0: the tools on real Windows, from the source and packed

`test/windows-craft.js` starts the real Bob in the real Electron and says one wish for each of the 13 tools. Only the model is played (`test/craft-wishes.js`). It checks the files and their insides, that the pictures are not blank, the folder, the card in the Workshop, and that no program and no copy is left over. Documents lies in `OneDrive - Bäckerei & Söhne\Dokumente`, under a folder with a space and umlauts.

| Where | What | Result |
|---|---|---|
| `windows.yml`, `windows-craft` | from the source, none of the programs installed | 68 of 68 |
| `programs.yml`, `only=craft` | out of `win-unpacked\resources\app.asar`, with the real Blender, GIMP, ffmpeg, MiKTeX and Jupyter | 80 of 80 |
| `windows.yml`, installer job, new step | the same archive before it is published, without the programs | see below, last run under way |
| the same job, `test/installed.js` | the published 8.3.0 installed, used, this one over it, used, removed | 16 of 16; a stricter second run is under way |

`only=["installer"]` starts that job alone. A failing step holds the installer back. A PC that is merely slow (270 s) and a download that is refused count as left out, with a warning.

**The installed Bob:** 8.3.0 gets seven settings and a reminder; after the new one is put over it, all are still there, and the window and the Studio open. `Bob.exe` makes a song with all its files, his log holds no error, and removing him leaves Documents\Bob alone. His own notes stay in AppData, as before. The packed Bob knows no test switch: the script attaches from outside (`--inspect`) and plays the model before there is a key.

**Size:** the installer has 141.7 MB, 8.3.0 had 139.5 MB: 1.5 % more. No library was added. His own files grew by 6.5 MB unpacked, 3.4 of them the 13 tools (Blender 0.5, LaTeX 0.5, Arduino 0.3, music 0.3).

Both on 9a51aa3d, my merge of the join a94ffbc1. The mends for several recordings and for notebooks came after it; one more packed run with them (ce65db56) is 80 of 80 too.

**Packing:** nothing was missing in `build.files`, `asarUnpack` or `extraResources`. `test/packed-files.test.js` names each file that another program reads, and fails when a program is handed a path inside Bob.

**Times, packed:** Blender 155 s, LaTeX 72 s (with packages fetched), GIMP 22 s, poster 18 s, music 15 s, the others under 6 s.

**Pictures:** they are artifacts of the runs; small ones also stand in the log of `programs.yml` as lines `look NAME BASE64`, for those who cannot fetch artifacts. I looked at all 13 of the packed run: nothing cut off or blank, umlauts right.

## Mended, also in other streams
- LaTeX: a fresh MiKTeX has only the basics and no document came out. Bob now asks once whether MiKTeX may get its packages. On no, it stays with the project for Overleaf.
- Sources: my pack had a command `cite` that replaced the one for essays. Mine is now `reference`.
- Film and sound: file names that end in an accented letter (“Clip für Zoë.webm”) were not recognised.
- Film: without ffmpeg he did not say why only a timeline came.
- Crew: “read chapter 3 and make Anki cards”, “15 basic and 10 cloze cards”, “analyze the table and tell me what stands out” were split and reached no tool. A listener that was joined later brought it back; mended there, too.
- Notebooks: the stricter wall refused a plain `df["a"] = …`, as pandas looks through Python’s memory (`gc`) before it warns of a copy. The wall stays; that warning is off.
- Sound: several recordings in one go crashed. After the last merge again, as two repairs undid each other.

## Not tried
- Audacity, DaVinci Resolve, FL Studio and Photoshop were not part of these runs.
- Tectonic was installed, but MiKTeX goes first, so Tectonic did not run on Windows.
- What the real model writes. Slow antivirus programs, and paths longer than 260 letters.

## Logic tests on the merged state
588 files, 8415 passed, 10 files red. `study-jobs` is mended since (the notebook above; its test 21 failed once under load and passes alone).
The other nine are red in the join a94ffbc1 as well and not touched: `briefs-a` 4 and 9 (Blender's brief is too long), `call` 25 (“without access he says so once” takes too long), `hearing-terms` 4 (reads `.jsonl` and `.txt` of `test/corpus` as programs), `master-page` 1, `master` 10, `routes-3` (“watch me do this and learn it”), `sense` 1 and 3, `times-precision` 3, `understood` 28.
Left out: `detective*`, `proof-live`, `proof-worker-lifetime`, which already failed here before 9.0 was joined.
