'use strict';
// How the parts that every program is made of are worked, and the quickest way
// that can be relied on. A line goes along only when the request is about such
// a part and one is on the screen, or when something has just gone wrong.
// `wish`: what people ask for.  `kinds`: what Windows calls the part.  `trouble`: words in the report of what failed.

const DROPDOWN = 50003, EDIT = 50004, ITEM = 50007, MENU = 50011, SLIDER = 50015, TAB = 50019, TREE = 50024, HEADER = 50035;

module.exports = [
  { key: 'dropdown', kinds: [DROPDOWN], wish: /\b(?:choose|select|pick|set|change|country|language|month|fill)\b/i, trouble: /drop-?down/i, text: 'Drop-downs: `set NAME: CHOICE`. By hand: click it, type the first letters, enter. A long list scrolls to what you type; never hunt through it with the wheel.' },
  { key: 'dates', kinds: [EDIT, DROPDOWN], wish: /\b(?:date|birthday|check-?in|check-?out|arrival|departure|deadline|due|(?:on|from|until) (?:the )?\d|january|february|march|april|june|july|august|september|october|november|december)\b/i, trouble: /\bdate/i, text: 'Dates: type into the box in the format it shows (03/27/2026 or 27.03.2026), then tab. If only a calendar opens: arrows go by day, pageup and pagedown by month, enter picks.' },
  { key: 'slider', kinds: [SLIDER], wish: /\b(?:slider|volume|brightness|louder|quieter|brighter|darker|zoom|size|opacity|speed)\b/i, trouble: /slider/i, text: 'Sliders: click the handle once, then left and right arrows for single steps, pageup and pagedown for big ones, home and end for the ends. Dragging rarely stops where you want.' },
  { key: 'tree', kinds: [TREE], wish: /\b(?:folder|expand|collapse|open up|subfolder|section|navigation)\b/i, trouble: /tree/i, text: 'Tree lists: right arrow opens a branch, left closes it; typing letters jumps to a name. The little arrow in front opens it, the name selects it.' },
  { key: 'menu', kinds: [MENU], wish: /\bmenu\b/i, trouble: /menu/i, text: 'Menus: open one and press its item by name in the same call; `press` waits for it to appear. esc closes one level. A submenu opens with right arrow, not by hovering. alt or f10 shows a hidden menu bar.' },
  { key: 'context', wish: /\bright.?click|\bcontext menu/i, trouble: /"right [\d#]|\bright[- ]click|context menu/i, text: 'Right-click menus: `right X Y`, then press the item by name. From the keyboard: shift+f10. In Windows 11 the older items are under Show more options.' },
  { key: 'many', kinds: [ITEM, 50029, TREE], wish: /\b(?:all (?:of )?(?:the|these|those|my)|several|multiple|every|both|first (?:two|three|\d+))\b.*\b(?:files?|photos?|pictures?|emails?|rows?|items?|messages?|songs?)\b/i, text: 'Selecting several: click the first, then click X Y +shift the last; +ctrl adds single ones; ctrl+a takes all. Check the count the program shows before you act on them.' },
  { key: 'drag', wish: /\bdrag|\bmove .* (?:to|into|between|above|below)|\breorder/i, trouble: /\bdrag\b/i, text: 'Dragging: `drag X1 Y1 X2 Y2` from the middle or its handle. If it does not take, do not repeat it: ctrl+x and ctrl+v, a Move to in the right-click menu, or alt or ctrl+shift with the arrows usually does the same.' },
  { key: 'endless', wish: /\b(?:scroll|feed|timeline|all (?:the )?(?:posts|comments|results|reviews)|older|further down)\b/i, trouble: /scroll/i, text: 'Pages that go on for ever: use their search or filter first, `read` for the text, ctrl+f for a word. To load more: key end, then wait, a few times at most.' },
  { key: 'tabs', kinds: [TAB], wish: /\b(?:tabs?|options|preferences|settings)\b/i, trouble: /\btab\b/i, text: 'Tabs inside a window: ctrl+tab goes to the next, ctrl+pagedown in sheets and editors, or press the tab by name. Settings windows keep changes only after OK or Apply.' },
  { key: 'ribbon', kinds: [HEADER], trouble: /ribbon|toolbar/i, text: 'Ribbons: press a tab by name and then the button in the same call, or alt+q and the command’s name. Hidden: ctrl+f1 shows it.' },
  { key: 'dialog', trouble: /covered by|dialog|cancel|save as|another window/i, text: 'Dialogs: enter presses the highlighted button, esc cancels, tab and shift+tab move, space ticks a box. In a file dialog type the full path into File name and press enter. Deal with the one in front first.' },
  { key: 'focus', trouble: /cursor|did not go into|now reads|keyboard|keys did nothing/i, text: 'Keys go to what has the cursor: click the box first, or move there with tab, f6 between the parts of a window. If letters open things instead, no box is focused; esc and click again.' },
];
