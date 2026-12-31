# Bob 10, stream "hands": pointing, pressing, dragging, typing, filling in

## What is different for the user

- **He drags what you mean.** Both ends of a drag go by their names, `drag Report to Archive`, also with ctrl or shift held, and above or below another row. Before the button is let go he looks again whether the target is still the target; if not, esc ends the drag. The recycle bin and buttons with consequences are asked about first.
- **Several files at once**, each by its name with ctrl, or a run with shift. Keys may be held during any click.
- **Menus that open under the pointer** open by name, and one list on a page can be turned alone.
- **A button is found although its name is only nearly right**: in another language, with other umlauts, in the plural, with a slip of the pen, or by a few words of a long mail row. Never for what sends, deletes, buys or closes, and never when two things fit.
- **The small part of a row is the one that is pressed**: the X, the star, the bell, the arrow, the Remove button of the row that was named, even when the point is on the name or on the row above.
- **Text with emoji is put right without eating what stands before it**, and a text that was cut short or lost a letter is never sent off with Enter.
- **A message of several lines is one message** in Slack, Teams, WhatsApp and the like, with one question before it goes.
- **Sliders, switches, dates and times by name**: 40, 40%, max, +10; switches without a name beside their words; dates and times spread over several boxes; round buttons under their words.
- **One word in a long text is changed without writing the text anew.** A word that is there more than once is asked about. When a long text is set again with few differences, only these are changed.
- **He goes on down a list that loads as it is scrolled** until the name comes, and puts the list back when it does not.

## Numbers

| | 9.2 | now |
|---|---|---|
| Audit, 69 awkward cases: right | 24 | 68 |
| of these done wrongly | 12 | 0 |
| told or missed, so another trip to the model | 33 | 1 |
| Audit, orders written in another way (`keys.js`) | 3 of 16 | 16 of 16 |
| `test/precise-bench.js` | 215 of 215 | 215 of 215 |
| Ten fresh cases, written after building | not run | 6 of 10 at first, 10 of 10 after mending |

The one audit case that is still missed changes a word by selecting it. The audit's pretend box does not replace a selection, so it cannot come out there; the same case is right in `test/hands-world.js`, where the box does.

The requests in the benches did not move (140 and 140): each case is scripted with one reply and one "done". What is saved is the reply that would have had to follow a case which was missed, and that is an inference from the table, not a measurement.

The own bench, `node test/hands-bench.js [words]`, has these cases and more of the same kind; `test/hands.test.js` holds all of them.

Tokens for an ordinary day, estimated from the length of the text and not measured: about 4 more in the part that is kept in the cache (`set` names sliders and switches). The new section "Changing words" is about 50, once for a wish that speaks of changing or taking out words. The how-to lines on dates, long lists, dragging and marking are 10 to 20 longer each and come only with a wish or a failure of that kind; the one on hovering is new, about 17.

## New for the model

`drag NAME to NAME [+ctrl]`, `drag A above B`, `click A | B | C +ctrl`, `move NAME`, `scroll in NAME 5`, `set NAME: 40%`, `change OLD => NEW [+all]`. `change` is in a pack of its own with a narrow `when`.

## What was not reached

- Nothing of this has been tried on real Windows, and no real model has written the new orders.
- Google Docs draws its text itself, so `change` can only say there that it cannot read it.
- A date and a time together in one row of boxes are not split; he says so and names the boxes one by one.
- `press` on a name that is not there takes up to six seconds longer when a list is in view. It ends as soon as nothing new comes, and never starts for ordinary buttons such as Save.
- "Search, type a name, Enter, type the message" as one single line in a chat still goes back into the search box for the second line, as in 9.2.
- With the browser link, `set` goes its own way in the page; sliders and split dates there were not looked at.

## For whoever joins the branches

Files that others may touch as well: `agent.js` (the cases move, drag, scroll and press, the beginning of `typeText`, one word in `STAYS`), `browser-link/agent.js` (one line), `undo/watch.js` (one word), `pen/layout.js` (its list of chats now comes from `chats.js`), `private-view.js` (one word), `know/mechanics.js`, `agree.js`, `relative.js`. No order among the streams is needed and nothing waits for another one.

To try on real Windows, as the pretend one cannot show it:

1. Dragging files in Explorer: whether Windows answers what is under the pointer while the button is down and the picture of the file hangs there; whether esc before letting go ends the drag.
2. Marking files with ctrl and shift by name; a menu that opens under the pointer; `scroll in NAME`.
3. Sliders: Windows Settings (brightness, volume), a page in Chrome (does it notice the change?), and one that only hears the arrow keys. The order of the functions of `IUIAutomationRangeValuePattern` in `uia-worker.js` is from memory of the header and has to be checked first.
4. Backspace over a joined emoji in Chrome, Word, Notepad and Teams.
5. `change` in Word, Notepad, Outlook and a text box in Chrome: selecting by `FindText`, and moving the ends when an emoji stands before the word.
6. shift+enter in each of the chats listed in `chats.js`.
7. A long list in WhatsApp, Teams and Spotify: how far one notch goes, and whether new names come within half a second.
8. The date, time and check boxes of Chrome and Edge.

## Tests

44 test files that touch these parts: 760 passed, none failed (Linux, with the pretend desktop). The whole suite was not run here, as agreed for the time after joining. No existing test had its expectation changed. Two helpers were: in `test/aim-rig.js` one backspace takes a whole emoji, as in Windows, and `test/pretend-uia.js` has sliders and finds words in a text.
