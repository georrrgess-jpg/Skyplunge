'use strict';
// The six places of the ring for each kind of thing: what can stand there, what stands there from the start, and what the
// person has put there instead. A place never changes by itself, so that the hand learns the way to it.
const { KINDS } = require('./kinds');

const PLACES = 6;
/** Clockwise from the top. */
const WHERE = ['up', 'up right', 'down right', 'down', 'down left', 'up left'];

/**
 * What the ring can do. `t` stands in the ring, `long` is for a screen reader and Settings. `pay` says what it costs with the
 * model: 'words' one short question, 'long' a whole document, 'page' reading a web page, 'picture' a picture, 'job' what comes of
 * a sentence that they still have to write, so only the least of it is known; without it the step runs on this PC, for free. `asks` waits for a yes. `opens` opens Bob's line instead, with something to finish in it.
 */
const ACTS = {
  copy: { t: 'Copy', long: 'Copy it', icon: 'copy' },
  aloud: { t: 'Read aloud', long: 'Read it aloud', icon: 'speak', pay: 'voice' },
  translate: { t: 'Translate', long: 'Translate it', icon: 'translation', pay: 'words' },
  explain: { t: 'Explain', long: 'Explain it in plain words', icon: 'bulb', pay: 'words' },
  shorter: { t: 'Shorter', long: 'Say it in fewer words', icon: 'shrink', pay: 'words' },
  search: { t: 'Look up', long: 'Search the web for it', icon: 'search' },
  note: { t: 'Note', long: 'Keep it as a note on the screen', icon: 'pin' },
  ask: { t: 'Ask', long: 'Ask me about it', icon: 'spark', opens: true, pay: 'job' },
  mail: { t: 'Send', long: 'Start a mail with it. Nothing is sent by itself', icon: 'send' },

  smaller: { t: 'Smaller', long: 'Make a smaller copy', icon: 'shrink' },
  cutout: { t: 'Cut out', long: 'Take the background away', icon: 'cut', pay: 'picture' },
  words: { t: 'Get text', long: 'Copy the text out of it', icon: 'scan' },
  pdf: { t: 'To PDF', long: 'Make a PDF of it', icon: 'page' },
  sendfile: { t: 'Send', long: 'Send it. I open my line, and you say to whom', icon: 'send', opens: true, pay: 'job' },
  copypicture: { t: 'Copy', long: 'Copy the picture', icon: 'copy' },
  name: { t: 'Name it', long: 'Name it after what’s in it', icon: 'tag', pay: 'long' },
  sum: { t: 'Sum up', long: 'Sum it up', icon: 'text', pay: 'long' },
  zip: { t: 'Zip', long: 'Pack it into a zip', icon: 'folder' },

  open: { t: 'Open', long: 'Open it in your browser', icon: 'open' },
  sumpage: { t: 'Sum up', long: 'Tell me what is behind it', icon: 'text', pay: 'page' },

  calendar: { t: 'Calendar', long: 'Put it in my calendar', icon: 'calendar' },
  remind: { t: 'Remind me', long: 'Remind me then. I open my line, and you say of what', icon: 'bell', opens: true },
  until: { t: 'How long', long: 'How many days until then', icon: 'clock' },
  weekday: { t: 'Weekday', long: 'Which day of the week it is', icon: 'sun' },

  map: { t: 'Map', long: 'Show it on a map', icon: 'place' },
  route: { t: 'Way there', long: 'Show the way there', icon: 'compass' },
  weather: { t: 'Weather', long: 'The weather there', icon: 'cloud' },

  call: { t: 'Call', long: 'Call it with your phone program', icon: 'call', asks: true },

  convert: { t: 'Convert', long: 'In another currency, at today’s rate', icon: 'money' },
  percent: { t: 'Percent', long: '10, 15 and 20 percent of it', icon: 'percent' },
  share: { t: 'Split', long: 'Split it between two, three or four', icon: 'person' },

  copytable: { t: 'Copy', long: 'Copy the table, ready for Excel', icon: 'copy' },
  excel: { t: 'To Excel', long: 'Make an Excel file of it', icon: 'table' },
  addup: { t: 'Add up', long: 'Add up its columns', icon: 'plus' },
  sumtable: { t: 'Sum up', long: 'Tell me what it shows', icon: 'text', pay: 'words' },

  rgb: { t: 'As RGB', long: 'Copy it as red, green and blue', icon: 'cards' },
  shades: { t: 'Shades', long: 'Lighter and darker shades of it, copied', icon: 'sun' },
  mine: { t: 'Wear it', long: 'Make it my color', icon: 'brush' },

  left: { t: 'Left half', long: 'Put the window on the left half', icon: 'half' },
  right: { t: 'Right half', long: 'Put the window on the right half', icon: 'halfright' },
  other: { t: 'Next screen', long: 'Move the window to the other screen', icon: 'screens' },
  top: { t: 'Keep on top', long: 'Keep the window on top, or let it go again', icon: 'up' },
  shot: { t: 'Picture', long: 'Take a picture of the window', icon: 'camera' },
  small: { t: 'Put away', long: 'Put the window away in the taskbar', icon: 'minus' },

  jot: { t: 'New note', long: 'Write a note. I open my line for it', icon: 'pin', opens: true },
  timer: { t: 'Timer', long: 'Set a timer. I open my line for it', icon: 'clock', opens: true },
  screen: { t: 'Picture', long: 'Take a picture of the screen', icon: 'camera' },
  desktop: { t: 'Desktop', long: 'Show the desktop', icon: 'window' },
  arrange: { t: 'Tidy up', long: 'Lay out the open windows', icon: 'layout' },
};

/** What can stand in the ring of each kind; the first six do from the start. Asking comes last, so it is always up left. */
const CHOICE = {
  text: ['copy', 'aloud', 'translate', 'explain', 'search', 'ask', 'shorter', 'note', 'mail'],
  picture: ['smaller', 'cutout', 'words', 'pdf', 'sendfile', 'ask', 'copypicture', 'name'],
  file: ['name', 'sum', 'smaller', 'pdf', 'sendfile', 'ask', 'zip'],
  link: ['open', 'copy', 'sumpage', 'note', 'mail', 'ask'],
  date: ['calendar', 'remind', 'until', 'weekday', 'copy', 'ask', 'note'],
  address: ['map', 'route', 'copy', 'weather', 'mail', 'ask', 'note'],
  phone: ['call', 'copy', 'note', 'search', 'mail', 'ask'],
  amount: ['convert', 'copy', 'percent', 'share', 'note', 'ask'],
  table: ['copytable', 'excel', 'addup', 'sumtable', 'mail', 'ask'],
  colour: ['copy', 'rgb', 'shades', 'mine', 'note', 'ask'],
  window: ['left', 'right', 'other', 'top', 'shot', 'ask', 'small'],
  empty: ['jot', 'timer', 'screen', 'desktop', 'arrange', 'ask'],
};
/** The same step has another name where it is about something else. */
const CALLED = { phone: { note: 'Keep it' }, colour: { copy: 'Copy code' } };

const usual = (kind) => CHOICE[kind].slice(0, PLACES);
/** Six different steps that this kind has, or null. */
const right = (kind, list) => (Array.isArray(list) && list.length === PLACES && new Set(list).size === PLACES && list.every((id) => CHOICE[kind].includes(id)) ? list : null);
/** @param own what they have changed, as it is kept in the settings: { picture: ['pdf', …] } */
const setOf = (kind, own = {}) => (KINDS.includes(kind) ? right(kind, own?.[kind]) || usual(kind) : null);
/** Only what is sound of a file that may have been written by an older Bob. */
const sound = (own) => Object.fromEntries(KINDS.filter((k) => right(k, own?.[k]) && own[k].join() !== usual(k).join()).map((k) => [k, own[k]]));

/**
 * Puts a step in a place. What stood there changes places with it, so that nothing is lost and all others stay.
 * @returns the new `own`
 */
function put(own, kind, id, to) {
  if (!CHOICE[kind]?.includes(id) || !(to >= 0 && to < PLACES)) throw new Error('That has no place in this ring.');
  const list = [...setOf(kind, own)], from = list.indexOf(id);
  if (from >= 0) list[from] = list[to];
  list[to] = id;
  return sound({ ...own, [kind]: list });
}
const label = (kind, id) => CALLED[kind]?.[id] || ACTS[id].t;

/**
 * What a step will cost, in dollars, or 0. An estimate from the size of what goes out, at the prices of the model that is chosen.
 * @param deps { cost(tokensIn, tokensOut) in dollars, picture() in dollars, voice: 'natural' | 'windows' | 'off' }
 */
function price(id, { text = '', deps }) {
  const pay = ACTS[id]?.pay, letters = Math.min(text.length, 12000);
  if (!pay) return 0;
  if (pay === 'voice') return deps.voice === 'natural' ? (letters / 900) * 0.02 : 0; // about 900 letters a minute, two cents each
  if (pay === 'picture') return deps.picture();
  if (pay === 'long') return deps.cost(300 + Math.max(letters, 6000) / 4, 160);
  if (pay === 'job') return deps.cost(3000 + letters / 4, 150);
  if (pay === 'page') return deps.cost(9000, 400);
  return deps.cost(400 + letters / 4, Math.min(600, 80 + letters / 5));
}
/** In small print: “0.2¢”. '' for what is free. */
function tag(usd, id = '') {
  if (usd > 0 && ACTS[id]?.pay === 'picture') return `up to ${tag(usd)}`; // a plain background goes on this PC, for free
  if (usd > 0 && ACTS[id]?.pay === 'job') return `from ${tag(usd).replace('under ', '')}`;
  const c = usd * 100;
  if (!(c > 0)) return '';
  if (c < 0.1) return 'under 0.1¢';
  return c < 9.95 ? `${Number(c.toFixed(1))}¢` : c < 99.5 ? `${Math.round(c)}¢` : `$${usd.toFixed(2)}`;
}

module.exports = { PLACES, WHERE, ACTS, CHOICE, usual, setOf, sound, put, label, price, tag };
