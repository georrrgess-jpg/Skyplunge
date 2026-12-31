# The first quarter of an hour with 9.0

Tried in the real program (Electron on Linux, no real key, the model played by a script at a human pace), as somebody who comes from 8.3 with settings of their own, and as somebody new without a key. No Blender, ffmpeg, Photoshop or Python in reach. Windows of 1093 × 574 and 910 × 472, which is what a small laptop has left at 125 and 150 per cent.

## Mended, with tests in `test/first-quarter.test.js`
1. **No key, and “Make a beat”:** he said “I’ll make it”, and nothing ever came. Now he says that he needs a key and where it goes. “OpenAI didn’t accept your key” is no longer said to somebody who has none.
2. **“Write an essay about foxes and make a 3D fox” without Blender:** he promised “both at once, with Blender”. Now he says first that Blender is missing and that he writes the essay.
3. **Examples in the Studio:** the first one was a video from “my vacation photos” and failed at the click. Examples on top now need nothing of the user’s. Under Programs, one that does goes into the field, with a word on what to add. Two that no tool could do were replaced.
4. **A wish from the Studio that failed** vanished, and the page said “Nothing made yet”. Now the reason stands there, and the wish is back in the field.
5. **“Make it” in a low window** seemed to do nothing, as the work began below the edge. The page goes there now, the empty frame is lower, and “… is ready” comes with “See it”.
6. **“Show me what you can make”, “What can you make?”, “Which programs can you use?”, “What’s new”** went to the model, which cannot know. They open the page that does.
7. **“Open it”** right after something was ready cost a request and a look at the screen. Now it opens.
8. “I couldn’t get it to work. I tried it several ways.” named no way on; it does now. Two full stops in a row are gone.

## Mended afterwards: one question before any promise (`src/main/parts/lacking.js`, `test/lacking.test.js`)
- **A program is missing.** “Blender isn’t on this PC. It’s free at blender.org. Shall I show it as a hologram?”, with a button. “Yes”, “the hologram” and “it’s installed now” work by voice, and after the last he looks again and goes on with the same wish. “Make a part to print” stands beside it for things, not for animals, people or scenes: his workshop builds from plain shapes. If the wish is one that his own workshop takes anyway, such as a phone stand, it just makes it. Without GIMP he offers his own darkroom, only where that understands the wish.
- **He doesn’t know which file.** “Which recording? The newest is “Interview.m4a”. You can also drop it on me.” Buttons: that file, or choose one. Selecting it and saying “this one” works too. The same wish then goes on with the file. It holds for sound, film, photos in GIMP, notes for Anki cards, “judge this”, and for a bare “edit my photo” or “make a video” with nothing in front.
- In the Studio the window for the file opens at once, as they have just pressed a button there.
- Of several wishes only the one with something missing is asked about; the others begin.
- A tool says what it needs with `needs` and `without`, see `src/main/craft/lacks.js`; a new tool gets the question for nothing.
- Buttons under answers of private skills never reached the bar (`privateRequest` in `src/main/session.js`). They do now, which is also new for other everyday skills.
- Not tried: the file window and dropping in real Windows. With two things missing in one sentence he asks about the first; the second fails with the old sentence.

## Not mended, the worst first
1. **An update tells nobody of the Studio.** “What’s new” still speaks of 8.3 and shows 8.3.0, and the Studio is the second tab of Workshop. It has to be the first thing in the news before publishing.
2. “How long will it take?” has no number the first times: “thinking it through, just begun”. Nothing is said of the usual cost either.
3. On the smallest window the stage and the buttons of a running job still lie under its picture.
4. When Bob quits, `src/main/screen.js:25` can throw “Object has been destroyed” into the log.

## In good order
- All tried settings from 8.3 (pace, voice, mouse, look, size of ink, limit, doze, approval) are kept; 9.0 only adds some.
- An old browser extension goes on working and is mentioned once, with the way to the new one. Read in the code and covered by its tests, not tried in a browser.
- A beat and a deck were really made, shown, opened and changed. Fifteen pages looked at in the 910 window, Start and Studio also in the 1093 one: none empty, nothing pushed out at the side. The welcome works without a key.

## Tests
- Pass: the new file, crew, craft, studio (with its 13 in a browser), self, routes, browser link, home pages, understood.
- Fail in the joined branch without my changes too: `test/blind-wishes.test.js` “the parts are all that is to be done”; `test/blind.test.js` is a script that wants a file, but its name lets `npm test` start it.
- Still fails from the earlier report: `test/call.test.js` “without access it says so once” (a follow-up question gets “was that for me?”). The one in `test/master.test.js` passes now. `fz1.json` to `fz5.json` are still in the main folder.
- After the second round: `test/lacking.test.js` and the files nearest to it pass. The whole suite was begun and cut off by the clock after about 1,860 tests, in the order of their names up to “detective”; all that failed there are the detective tests, as the SQLite on the machine used is too old for them (“can’t lock the query”).
- Not tried: Windows itself, real voices, real answers of a model, a screen reader.
