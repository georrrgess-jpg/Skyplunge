'use strict';
// Twenty everyday things, once with the ring and once by the menus: what the hand has to do for each. The hand is not
// measured but reckoned with the keystroke-level model (Card, Moran and Newell, 1983), the same for both ways:
//   K 0.28 s a key    P 1.1 s pointing at something    C 0.2 s a click    H 0.4 s a hand to the keyboard or back    M 1.35 s thinking what comes next
// The pointer is on the thing already, and what has to be selected is selected, in both ways. Every wait for a program,
// a page or a search is left out of the way by the menus, which makes it look faster than it is.
const TIME = { K: 0.28, P: 1.1, C: 0.2, H: 0.4, M: 1.35 };
/** 'M H 2K P C' in seconds. */
const seconds = (way) => way.split(' ').filter(Boolean).reduce((s, x) => { const [, n, op] = /^(\d*)([KPCHM])$/.exec(x); return s + (Number(n) || 1) * TIME[op]; }, 0);

// The ring: think, the left hand to three keys, and the way to the place, which counts as a whole pointing although it is
// only a flick in a direction. With a side button of the mouse the keys and the way of the hand fall away.
const HOLD = 'M H 3K P', BUTTON = 'M C P';

/** [what, kind, place, by the menus, a shortcut that some know, what is typed after the ring] */
const WAYS = [
  ['Copy selected words', 'text', 'copy', 'C M P C', 'M H 2K'],
  ['Look selected words up on the web', 'text', 'search', 'C M P C'],
  ['Keep selected words as a note', 'text', 'note', 'C M P C M H K 6K K M 2K'], // copy, Win, "sticky", Enter, paste
  ['Send selected words by mail', 'text', 'mail', 'C M P C M P C M P C M P C H 2K'], // copy, the mail program, New mail, into the text, paste
  ['Copy a picture from a page', 'picture', 'copypicture', 'C M P C'],
  ['A smaller copy of a picture', 'picture', 'smaller', 'C M P C M P C P C M P C P C 3K M P C'], // open with Paint, Resize, percent, OK, save
  ['The text out of a picture', 'picture', 'words', 'M H 3K P P M P C M P C'], // the Snipping Tool: drag, text actions, copy all
  ['A document as PDF', 'file', 'pdf', '2C M P C M P C P C M P C'], // open, File, Export, PDF, Publish
  ['Pack a file into a zip', 'file', 'zip', 'C M P C'],
  ['Open a link', 'link', 'open', 'C', 'C'],
  ['Copy where a link goes', 'link', 'copy', 'C M P C'],
  ['An appointment from a date in a text', 'date', 'calendar', 'M P C M P C P C P C M H 12K P C'], // the calendar, the month, the day, New, a title, Save
  ['How many days until a date', 'date', 'until', 'M H K 4K K M P C P C P C P C P C'], // the calculator, its menu, Date calculation, the date
  ['An address on the map', 'address', 'map', 'M P C P M H 2K M 2K 4K K M 2K K'], // select, copy, new tab, maps, paste
  ['The way to an address', 'address', 'route', 'M P C P M H 2K M 2K 4K K M 2K K M P C'],
  ['An amount in my currency', 'amount', 'convert', 'M H 2K M 16K K'], // new tab, "42.50 eur in usd"
  ['Fifteen percent of an amount', 'amount', 'percent', 'M H K 4K K M 8K K'], // the calculator, 42.50*15%
  ['A table on a page into Excel', 'table', 'excel', 'M P P H 2K M K 5K K K M 2K M 2K M 6K K'], // select, copy, Excel, a new one, paste, save with a name
  ['Add up a column of a table', 'table', 'addup', 'M P P H 2K M K 5K K K M 2K M P C P C'], // the same, and AutoSum
  ['A window to the left half', 'window', 'left', 'M P P C', 'M H 2K'], // to the button for the whole screen, wait, choose the place
];

module.exports = { WAYS, HOLD, BUTTON, seconds, TIME };
