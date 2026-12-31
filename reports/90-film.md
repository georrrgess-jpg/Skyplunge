# Film and sound (stream `film`)

## What a user notices

- **Films from their own clips.** Bob looks at every clip first (length, size, light, sharpness, movement, scene changes, sound, pauses, beat), then cuts: titles, transitions, music that steps back under speech, cuts on the beat, slow motion, pictures over speech, captions, vertical versions with free room for the buttons of the app. Shaky clips are held still, clips on their side set upright.
- **Timelines to go on with**: FCPXML for DaVinci Resolve, XML for Premiere, OTIO, EDL, SRT and VTT. Where Resolve still runs scripts he offers one under Workspace, Scripts.
- **Recordings like from a studio**: hum, noise, s-sounds, EQ, compression, pauses, ums, retakes, chapters, one file for each chapter, many files in one go, music with ducking, -16 LUFS in stereo and -19 in mono, MP3 with tags.
- **"In Audacity"** the same work is done in the real program on a copy, and its project comes along. Without Audacity, or with a project open in it, he does it with his own tools and says so.
- **He sees his cut**: titles, shots, words, music and sound on their tracks over the seconds, above the pictures of the film. Still one picture for the judge. Without ffmpeg he sees the tracks and what each shot shows in its clip; before, he saw nothing.
- **A film from one single clip** no longer is one shot from end to end: he cuts between the whole picture and a nearer one on the face, in the pauses and with the sound running through, begins with a title and goes back at the end. Silent clips are taken apart into their best moments. Slow zooms go to where something happens, and titles come slowly nearer. This was the weak spot of the blind test (`90-blind.md`); it has not been judged blind again.
- He goes on with a thing: "make it shorter", "put the music lower". The originals are only ever read.
- He asks once each (Audacity's own first window he never answers himself): before he sends sound away to be written down, before he gets ffmpeg, before he switches on Audacity's connection, before he puts a script into Resolve. "Switch off Audacity's connection for scripts" and "remove your script from DaVinci Resolve" take these back.
- Expert answers about Resolve, Premiere, After Effects, CapCut, Clipchamp, Descript, Audacity and OBS (`know/film.js`, `know/make.js`).

## Sentences to try

"Make a two minute film out of the clips in my holiday folder with music" · "Make a vertical short with subtitles from talk.mp4" · "Remove the silences from my tutorial video and give me a timeline for Resolve" · "Clean up my latest recording and make an MP3" · "Edit my podcast episode in Audacity, cut the pauses and the ums" · "Split my lecture recording into chapters" · "Convert all the wav files in this folder to MP3" · "Stabilise beach.mp4"

## Numbers

| Job (material made here) | Before | After |
|---|---|---|
| Noisy talk with hum, 48 s | -31.4 LUFS, voice 19.5 dB over the noise | -19.0 LUFS, 30.7 dB, true peak -1.2, five pauses shorter, 3 s of work |
| 45 minute recording | -34.5 LUFS, 19.7 dB | -19.0 LUFS, 30.9 dB, 226 pauses shorter, 2:20 of work |
| Loudness meter against ffmpeg's | -31.4, -19.1, -16.0 | the same |
| Two cameras and a separate microphone | 3.40 and 2.75 s apart | found by ear, exact to a hundredth; the timelines within one frame |
| Shaky clip, movement from picture to picture | 21.9 pixels | 0.4 (4.2 with an ffmpeg without vidstab) |
| Music at 112 beats a minute | first bar at 0.37 s | found at 0.36 s; every cut within half a frame of a beat |
| Two hours in stereo | refused as too long | done in 5:40 with 1.5 GB |
| Memory for 45 minutes of sound | 2850 MB | 607 MB, the same result bit by bit (2.3 GB with music under all of it) |
| Wishes that start the right tool without the model, on sentences written after the rules | 338 of 411, 6 wrong starts in 158 others | 405 of 411 after mending, on the same sentences |
| The same talk in Audacity 3.4.2, with music | -31.4 LUFS | -16.0 LUFS, true peak -1.1, 15 s of work, project kept |
| The same talk in Audacity, voice only | -31.4 LUFS, 19.5 dB | -19.0 LUFS, 35.8 dB, true peak -1.1 |
| Single steps in Audacity | pause at -51.7 dB; hum at -26 dB | -69.6 dB; under -78 dB; ducking 14 dB; cuts to the millisecond |

Twenty jobs were run through the real tool with answers written by hand, good and poor ones; the pictures of most films were looked at: holiday film, vertical short, silences, montage of 26 clips, 110 cuts, multicam, trailer, slideshow, captions only, shaky clip, podcast, podcast with music, chapters, ums, audiobook, conversion, batch, 45 minutes, going on with a finished film. Poor lists ("music": "song.wav", start and end, file names for ids) are now taken as meant instead of costing another round.

## Tried with real programs

- **ffmpeg** 6.1 and 9.0 on Linux and 9.1 on Windows. The new ones dropped an option and refuse an empty output; both were found and mended.
- **Windows**, a real one (`programs.yml`, `only=film`): Windows' own voice as podcast, film and short, with ffmpeg and without it through a hidden page. All checks passed; umlauts, spaces and apostrophes in names too.
- **Audacity** 3.4.2 on Linux and 3.7.7 on Windows (`only=audio`): each step measured in the real program, noise, hum, pauses, EQ, compressor, limiter, loudness, ducking, joining, tags, project, closing without a question, switching off again. All checks passed, also a whole podcast as somebody asks for it, with music, chapters, project and MP3. The first runs on Windows failed: a new Audacity shows a window about updates first and opens no file until it is answered. Bob now leaves that window to the user, says so, waits up to 90 seconds and goes on.
- **Timelines**: opened with the independent reader opentimelineio (FCPXML, XML, OTIO and EDL: right clips, places, lengths and sound); the FCPXML also is valid by its 1.9 DTD.

## Not tried

- DaVinci Resolve, Premiere, Final Cut, CapCut and Clipchamp themselves. The Resolve script ran only against a pretend Resolve in real Lua.
- What a real model writes, and real transcription: no key is used in tests. Real speech was only espeak and the voice of Windows; no real microphone, phone clip, and only an HDR clip made here.
- The pictures of the Windows run could not be fetched here; titles were counted as white dots there, and looked at only on Linux.

## Open points

- The free DaVinci Resolve from 21.1 on no longer takes scripts for sure, so the timeline file is the main road; the script is offered up to 21.0 and in Studio. Audacity 4 has no connection for scripts and can't be steered.
- CapCut has no documented way in for timelines: the finished film and the .srt go there by dragging.
- Without ffmpeg there is no finished film and no MP3, only timelines, captions and WAV. He offers to get it from Microsoft's package source.
- Not possible, and said so: strong echo, two voices at once, taking a voice out of a song. Coughs are only found through pauses and words.
- Stabilising and turning are only in the finished film, not in the timelines.
- Some menu names in the guides come from general knowledge: Resolve's stabilisation modes, 3D Keyer on the Edit page, Relink, proxy resolution, render cache, LUT folder; Premiere's ducking keyframes; Clipchamp's auto cut.
- An audiobook made from a noisy recording may still miss the shops' rule for quiet moments (-58.5 dB here, -60 asked); he measures it and says so.
- Music under a whole long recording still needs memory: 2.3 GB for 45 minutes.

## Tests

- The whole suite ran here after merging `bob90-join`: 8433 of 8522 passed, 28 failed, 20 were cancelled, the rest skipped. No failure is from this stream.
- `detective*` (this machine's SQLite is too old) and `proof-*` fail here without this stream as well.
- In `bob90-join` itself, for whoever looks after it: `briefs-a.test.js` (the briefs of shape and blender), `routes-3.test.js` ("watch me do this and learn it" goes to the model), `hearing-terms.test.js` (a file it loads doesn't parse), `call.test.js` ("without access it says so once": the usual voice doesn't answer in time).
- After the last merge only the files of this stream were run again, not the whole suite. `blind.test.js` can't be read there: it takes the scripts in `test/blind/meaning` for JSON.
- `packed-files.test.js` fails once Blender's Python files were compiled beside their source, as a test run does.
- Windows, after merging: film and Audacity trials passed again.

## Changes outside the files of this stream

- `craft/maker.js`, `craft/index.js`: a tool may look at the user's files first (`look`), do something once the files are in place (`placed`), ask a second question, find files and hear speech.
- `parts/craft.js`: these second questions are asked once and remembered; what he left in other programs is taken out again (`craft/traces.js`).
- `parts/saved.js`: one line for the same. `know/make.js`: the OBS guide is better.
- `bob90-join` as of 23:52 is merged in.
- Tests: `craft.test.js`, `saved.test.js`; trials `test/programs/film.*` and `audio.*`.
