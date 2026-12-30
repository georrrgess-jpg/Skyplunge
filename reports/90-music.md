# Bob 9.0, stream `music`: beats and songs

Branch `claude/bob90-music`. **Nobody has listened to it with ears.** Everything below about sound was measured or looked at in pictures. Please listen first: `reports/90-music/*.ogg`, five previews of 8 seconds (247 KB), and `house.png`, the picture that the model gets of each mix.

## What a user notices

- "Make a trap beat" gives a finished track without any music program: a mastered WAV, one WAV per track, MIDI (all tracks, and one file each), projects for REAPER, LMMS and DAWproject (Bitwig, Studio One, Cubase), a piano roll script for FL Studio, and a one-page sheet with key, chords, levels and what to do in each program. All in Documents\Bob\<title>.
- He goes on with it: harder, slower, another key, without the melody, a bridge, longer, only the stems. The version before is kept.
- He listens to a recording (WAV, MP3, M4A, OGG, FLAC) or reads a MIDI file on the PC: tempo, key, chords, the notes of a hummed tune. A beat can be made to fit a voice, and the voice then plays along in the mix, at its place, as a track of its own.
- "Put it into FL Studio" copies the notes to FL's script folder after a question; for Live and BandLab he opens the folder and says the steps; REAPER, LMMS and others get their project opened.
- Guides for the windows of FL Studio, Ableton Live and BandLab, shorter ones for nine other programs.

## Sentences to try

"Make a dark trap beat in F minor at 142" · "lo-fi beat, 80 bpm, with vinyl crackle" · "epic orchestral soundtrack" · "make the drums harder" · "slower and darker" · "add a bridge" · "without the melody" · "loop it to two minutes" · "only the stems" · "transpose to A minor" · "what key is loop.wav in" · "explain song.mid" · "turn hum.wav into a beat" · "make a beat that fits vocals.wav" · "put it into FL Studio"

## The engine

About 55 instruments and 10 drum kits, all calculated, no samples; 16 genres; plain JavaScript in workers, no new dependency. Humanised timing and velocity, sidechain, room, and a master with tone correction, glue, clipping and a limiter that also looks between the samples.

| 16 test scores (`test/music-scores`) | Result |
| --- | --- |
| Loudness | within 1 LU of the target (dance -8.9 to -9.5, pop and rock -9.2 to -9.8, lo-fi and orchestra -14, ambient -18 LUFS) |
| True peak | never above -1.0 dBTP |
| Spectrum | inside the usual band except by intention: lo-fi has no top, ambient no bass, orchestra is dark above 5 kHz |
| Low end | mono below 110 Hz; whole mix correlates 0.5 (ambient) to 0.98 |
| Time | 5 to 37 s a song with four rendered at once on 4 cores |
| Loudness meter against ffmpeg | within 0.06 LU |

Found by measuring and put right: guitars, harp and pizzicato died twice as fast as real ones; strings had no air; hats of house and techno too loud; peaks between samples; a melody over power chords never came back (would have hung). 2,800 damaged scores now give a song or a reason, never a crash. Small slips of the model are put right instead of paid for again.

Listening (52 made-up recordings): kind 52 of 52, tempo 37 of 42 exactly and all of them counting half and double, key 37 of 40. Harder, our own 16 mixes: tempo 12 of 16, key 10 of 16 (the misses are related keys); so he says how sure he is and names the second choice.

Wishes: 104 for it, 123 not for it, 101 about the piece just made or not; all go right, and they were also sent through all of Bob's parts together.

## Tried with a real program

- **LMMS 1.2.2**: opens and plays the projects of four real scores to the right length, pitch right; an earlier MIDI import works, but it shows 140 instead of 142 and joins the drum tracks.
- **Electron 45** (Linux): MP3, M4A, OGG, FLAC and Opus are decoded in under a second in a hidden, sandboxed window without network, in time to a sample; `test/electron-sound.js`, by hand.
- DAWproject files pass the official schema; the sheet was looked at in Chromium; the FL script ran in Python against a stand-in.

- **All 498 logic test files**: 492 pass. Six do not in this container, and do the same on the shared branch without my work: `detective` and `detective-answers` (this Node's SQLite is too old), `proof-live`, `proof-worker-lifetime`, `access` (hangs), `self` (one test). The decoder came while that run was going; the music and craft tests ran again after it.

## Not tried

- FL Studio, Ableton Live, BandLab, REAPER, Bitwig, Studio One, Cubase: none was here. Their steps come from documentation read through a search engine, as the makers' sites were blocked. The FL script needs FL 21.1 or later.
- **No .als is written.** Live's format is not documented and nothing here can open it; a set that breaks is worse than a folder to drop in. An untested writer was thrown away, and no set of Live was compared.
- No real model has written a score (no key), no human hum was tested, nothing ran on Windows. BandLab's free Studio is said to end on 22 January 2027; check the guide then.

## Open points

- A recording is never stretched: the beat takes its tempo. A voice memo without a steady pulse will drift. The melody is not taken out of a full song.
- For 20 minutes after a beat, "make the drums harder" means that beat, even with FL Studio in front.
- Ranges per genre are own estimates; no published table was found.
- Drum and bass, techno and reggaeton still make the master correct one band by about 6 dB; the result is in the band.

## Changes outside my own files

- `src/main/craft/shelf.js`: a file may have `in`, a folder below the top one (Stems, MIDI).
- `src/main/craft/maker.js`: optional `tool.before()`, what has to be known before the first word; `craft/index.js`: described there.
- `src/main/parts/craft.js`: a tool that is `sure` decides itself what is about its things.
- `src/main/packs/craft.js`: a tool may say its own words (`about`), or the note about specialists would be paid for whenever somebody says "photo" or "app" now that one tool is always there. **Other streams whose tool needs no program should set `about` too.**
- `test/all-parts.js`: `producer` added. New part: `src/main/parts/producer.js`, order 7.153.
- Not touched: version, README, news, HANDOFF, workflows. For the news: "Bob makes beats and songs".
