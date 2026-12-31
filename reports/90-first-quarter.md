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

## Not mended, the worst first
1. **The best-known example is a dead end without Blender.** “Make me a 3D fox” ends with “It’s free at blender.org”. He could offer the hologram or a part to print, both without Blender. Which one is a decision for the owner.
2. **An update tells nobody of the Studio.** “What’s new” still speaks of 8.3 and shows 8.3.0, and the Studio is the second tab of Workshop. It has to be the first thing in the news before publishing.
3. **Work on a file that he doesn’t know yet fails instead of asking.** “Cut the silence out of my recording”: first “I’ll make it”, then “I couldn’t finish … I can’t tell which clips you mean” (a sound, and he speaks of clips). One question with a button to choose the file would do. It also stands under “Needs you” on Start.
4. “Make a video” and “edit my photo”, with nothing chosen, go to the hand on the screen, which looks at the desktop for money.
5. “How long will it take?” has no number the first times: “thinking it through, just begun”. Nothing is said of the usual cost either.
6. On the smallest window the stage and the buttons of a running job still lie under its picture.
7. When Bob quits, `src/main/screen.js:25` can throw “Object has been destroyed” into the log.

## In good order
- All tried settings from 8.3 (pace, voice, mouse, look, size of ink, limit, doze, approval) are kept; 9.0 only adds some.
- An old browser extension goes on working and is mentioned once, with the way to the new one. Read in the code and covered by its tests, not tried in a browser.
- A beat and a deck were really made, shown, opened and changed. Fifteen pages looked at in the 910 window, Start and Studio also in the 1093 one: none empty, nothing pushed out at the side. The welcome works without a key.

## Tests
- Pass: the new file, crew, craft, studio (with its 13 in a browser), self, routes, browser link, home pages, understood.
- Fail in the joined branch without my changes too: `test/blind-wishes.test.js` “the parts are all that is to be done”; `test/blind.test.js` is a script that wants a file, but its name lets `npm test` start it.
- Still fails from the earlier report: `test/call.test.js` “without access it says so once” (a follow-up question gets “was that for me?”). The one in `test/master.test.js` passes now. `fz1.json` to `fz5.json` are still in the main folder.
- Not tried: Windows itself, real voices, real answers of a model, a screen reader.
