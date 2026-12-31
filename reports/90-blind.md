# Bob 9.0: the blind test for all 13 tools

Branch `claude/bob90-music`. 141 wishes were played by small models that saw only what Bob would send, and their answers went through the real maker. **After the mending, 214 of 218 pieces of work (98 %) ran at the first or second answer, 194 of them at the first.** Every tool is at nine in ten or better.

| Tool | Wishes | Before: ran at 1st, by 2nd | After: at 1st, by 2nd | The last fresh wishes, by 2nd | Tokens in / out | Bob's own score, middle (range) |
|---|---|---|---|---|---|---|
| audio | 8 | 4, 4 of 4 | 10, 12 of 12 | 4 of 4 | 6.7k / 0.3k | 6.6 (5.2 to 8.2) |
| blender | 11 | 0, 0 of 2 | 15, 17 of 17 | 8 of 8 | 9.1k / 0.4k | 6.1 (4.3 to 8.3) |
| cards | 7 | 3, 4 of 4 | 9, 9 of 10 | 4 of 4 | 4.9k / 0.7k | 6.6 (6.0 to 8.2) |
| circuit | 7 | 4, 4 of 4 | 8, 10 of 10 | 4 of 4 | 8.6k / 0.6k | 7.8 (7.2 to 8.5) |
| film | 7 | 3, 4 of 4 | 9, 10 of 10 | 4 of 4 | 7.0k / 0.5k | 5.8 (3.8 to 7.8) |
| latex | 8 | 2, 3 of 4 | 11, 11 of 12 | 4 of 4 | 5.8k / 0.9k | 7.2 (5.7 to 7.9) |
| music | 47 | 4, 4 of 4 | 72, 79 of 79 | 73 of 73 | 7.0k / 0.4k | about 5.8 (4.2 to 8.2), see below |
| notebook | 8 | 2, 2 of 4 | 11, 12 of 12 | 4 of 4 | 9.4k / 1.6k | 7.1 (6.4 to 8.1) |
| photo | 8 | 3, 4 of 4 | 8, 11 of 12 | 5 of 6 | 6.9k / 0.2k | 6.8 (5.8 to 7.5) |
| picture | 9 | 4, 4 of 4 | 12, 13 of 14 | 4 of 4 | 7.9k / 0.6k | 6.3 (4.3 to 8.3) |
| program | 7 | 4, 4 of 4 | 10, 10 of 10 | 4 of 4 | 11.4k / 2.5k | 7.0 (6.3 to 8.0) |
| shape | 7 | 4, 4 of 4 | 9, 10 of 10 | 4 of 4 | 7.6k / 0.5k | 6.8 (4.7 to 8.9) |
| slides | 7 | 3, 4 of 4 | 10, 10 of 10 | 4 of 4 | 8.9k / 1.1k | 6.4 (5.9 to 7.3) |

A wish and its follow-up count as two pieces of work. "Before" is the first round, two wishes a tool; "after" is everything later, mended as we went. Tokens are the middle for one piece of work, guessed from the length of the text, without the judge's look at the end. It takes three calls as a rule: make, better, judge.

## How far to trust this

- The players were **other small models than Bob's own**, with a system text of their own that could not be taken away. The numbers for Bob's model may differ. No key was used and nothing went to the real service.
- A few wishes each; some later ones repeat an earlier wish after the mending. "Ran" means made and measured, not beautiful.
- The first round is a little too dark: the test did not yet send the changed source again, one failure was a mistake of mine, and one was numpy missing for Blender here.
- The scores come from the same small models. I looked at pictures from every tool; nobody has listened to the music or the sound.
- Blender 4.0.2 without its denoiser (hence the grain), GIMP but no Photoshop, Linux and not Windows. One Blender animation had not finished rendering, and two songs were cut off when the disk here was full; they are not counted.

## The four that did not make it by the second answer

- `latex`: a table line directly before a `[[blank]]` made TeX run forever, three minutes a try. Mended; the same source now compiles at once.
- `photo`: "put the word Boss at the bottom" of a cat picture was refused as putting a real person somewhere. Mended, and played again with success. "Put my boss at the casino" is still refused.
- `cards` and `picture`: an honest "cannot" (it was so already; no phone number was given). Counted as failures, though the answer was right.

## Why answers were refused, and what is accepted now

- **The form of the answer**: a closing fence forgotten, changes without a fence, other indentation, an old line remembered not quite right. All read now when only one meaning is possible.
- **"done" to a follow-up without changing anything** (4 times): told to change it or to say why not.
- **Other names for the same thing**: `radius`, `location`, `color` in Blender, `array` in notebooks, `fade` in films, `value` in GIMP curves, sizes in `px`.
- **Numbers just outside the range**, drum bars miscounted by one or two steps, `[[blanks]]` inside units, a style block closed twice.
- Still refused once and then put right: a share such as `8%` where pixels are needed; cutting ums when nothing is known of what is said.

## Mistakes of ours that it brought to light

- Several recordings in one go did not work at all. They do again.
- The version with "(to be written)" as its conclusion could win over the finished one; the judge of notebooks did not see their text.
- A "fade in" made the first bars of a song inaudible.
- When the ums could not be cut, Bob did not tell the user. Now he says so.
- "LOST CAT" was set as LOSTCAT, and a flyer could be a headline and nothing else.

## Is it good?

- **Good**: circuits, the chess pawn, donut and robot, the birthday card, charts and notebooks, the tip calculator, the coffee truck pitch.
- **Middling**: slides and LaTeX are mostly blanks when no facts are given. That is honest, but thin.
- **Weak**: landscapes and night scenes in Blender, animals drawn as vectors, films made of a single clip and without sound.

## Music, worked on again (23:30 to 00:20 UTC)

- **A sketch of a few lines is now a whole song** (`craft/music/arrange.js`): genre, mood, length, chords and a motif become intro, verse, build, hook, bridge and end, drums that vary and fill, a bass on the kick, a tune that repeats, answers, climbs and comes home, automation and levels. What is written out is played as written; full scores are as before.
- **Old against new, side by side**: two blind judges saw only pictures of five pairs (lo-fi, orchestral, trap, techno, boom bap). Both chose the new one all five times: 7.1 and 6.8 against 4.4 and 4.6. The wishes in a pair were alike, not the same.
- **The aim of 7 by Bob's own strict judge was not reached.** At first sight it gives 6.0 in the middle to the last 19 songs, hardly more than before; 8 of 39 came to 6.8 or more after a change, the best to 8.2. Its complaints did change, from "one loop" to details: tune too sparse, low end, hats. It contradicts itself about loudness and bass.
- **Not the same song each time**: of the 45 pairs among ten new songs none shared form, chords or tune; 3 shared the first kick bars (all four to the floor), 2 the hats. But nearly half of the songs were in D minor, and two of three vague wishes became the same night drive. So the key, and the genre when none is named, are now drawn by lot. Four more vague wishes ("make music", "a beat please" and so on) then became rock in E flat, funk in G, lo-fi in E minor and ambient in E, each with 6.3 or 6.4 at first sight.
- A single added "sections" line once turned a whole song into a 20-second bridge (2.2 points). In a sketch it now changes only that part. That fix is tested, but no blind talk has tried it.
- Nobody has listened. The measures found nothing grave in the 18 sketches that I rendered, and the few light things they named are mended. Films from a single clip were not begun.

## The room on the disk (00:21 to 00:30 UTC)

- **A song of 80 seconds now takes 49 to 56 MB, before 162 to 243; of an old version 7 to 9 MB are left once its large files have gone, see below.** Measured on an orchestral piece with 11 stems and a trap beat with 17; longer songs take more.
- Stems are FLAC, by an encoder of our own (`craft/music/flac.js`). ffmpeg decodes all 28 stems of the two songs to the same bits as the WAV. The song itself is WAV 24 bit, and FLAC 16 bit as the small file; there is no MP3 or M4A yet.
- **No file that somebody may be using is taken away.** Each version has a stems folder of its own (`Stems`, `Stems v2`); sound and projects of earlier versions stay in their places under their names. Before, version 2 took the paths of version 1.
- The stems, WAV and REAPER project of an old version go only if all of this holds: two newer versions were handed over, it is over a day old, Bob never opened, showed, exported or handed on that song while it was there, no file of it was changed or moved, no program has laid a file beside the stems, and none is held open. Songs with a recording of the user's in them keep everything. The card and the page then say "The separate tracks of version 1 can be made again: say “bring back version 1”". Each condition has a test (`test/shelf-sweep.test.js`).
- So ten versions in one day keep all their stems: about 50 MB each until the next thing is made a day later.
- **What Bob can not know**: somebody opens the folder in Explorer by themselves and drags the stems into a program that leaves nothing beside them, as FL Studio may. After a day and two newer versions these would go.
- "Put it into BandLab" writes the stems as WAV first; the project for Bitwig, Studio One and Cubase is made when one of them is asked for. Both play the song once more and leave their files in its folder.
- It costs time: about 12 seconds more per song here, on a busy machine. FL Studio, Live, REAPER and Bitwig themselves have not opened these FLAC files.

## For whoever goes on

- 27 answers that taught something lie in `test/blind/<tool>/`; `test/blind.test.js` plays them again without any model. `test/blind/run.js` runs a new talk: it lays each letter in a folder and waits for the answer.
- The brief for music is new, a sketch first and hardly longer than before; the others were hardly touched, a few lines in picture and audio. `claude/bob90-picture` had no brief changes when I last looked (23:25 UTC).
- Tests after merging what had joined by 00:20 UTC: all 397 of music, critic, craft, blind, film, producer and safety pass. The whole suite and the Windows run were not started.
- Next: play the same wishes with Bob's real model and a real key, listen to the music, then let Bob's judge compare two versions instead of giving points; that told far more.
