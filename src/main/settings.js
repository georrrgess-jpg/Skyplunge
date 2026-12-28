'use strict';
const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');
const { LUNA } = require('./thrift');
const { read, writeSync, forget } = require('./safe-file');
const { EASE } = require('./ease');

const DEFAULTS = {
  homeAt: {}, // how his window was left: { x, y, width, height, max }
  pace: 'smart', // smart | fast | careful | saver
  mouse: 'fast', // instant | fast | balanced | slow
  browser: '', // chrome | edge | brave | vivaldi | firefox, for every page Bob opens; empty for the one that Windows uses
  approval: 'risky', // risky | never | always
  share: true, // with two monitors, they can go on with theirs while he works on the other
  lanes: 4, // how many jobs may go on side by side, see jobs.js
  forward: 'normal', // how much he thinks ahead aloud: 'quiet', 'normal' or 'eager'; see parts/forward.js
  goOn: true, // when they take the mouse, he finishes the job behind their windows; see parts/crew.js
  check: 'long', // long | always | off: which jobs he has looked over before he calls them done
  learning: true, // what they correct is kept, on this PC, and done right the next time
  shortcut: 'Control+Shift+Space',
  shortcutTold: '', // the one of which he has said that another program holds it
  micId: '',
  listening: 'thrifty', // thrifty | live: what a word costs to be written down, see listen.js
  doze: 10, // minutes without a word for him after which he only listens for his name, on this PC; 0 for never
  voice: 'natural', // natural | windows | off
  misheard: {}, // words that he took for others, as they have told him: { crumb: 'Chrome' }, see parts/heard.js
  spellings: {}, // how names are written that sound otherwise, as they have taught him: { shivon: 'Siobhan' }, see parts/names.js
  conversation: 'quick', // quick | natural: like on the phone, for which OpenAI is paid by the minute; see talk/call.js
  talkLimit: 1, // dollars a day for that
  narrate: true, // while he works he says aloud what he is at; else that only stands on his bar
  readAll: false, // long answers are read out to the end; else the first sentences are, and the rest is shown
  accent: '#FFB020',
  styleKit: {}, // Display preferences only. Each window applies known choices from appearance.js.
  desktopTools: {}, // Desktop panel preferences and tool identifiers only.
  barAt: 0.5, // where the bar stands along the top edge: 0 left, 1 right; see bar-place.js
  barOn: '', // the monitor that his bar was sent to and stays on, see parts/bar.js; else it goes where they work
  look: 'auto', // auto | dark | light. Auto is what Windows uses for its programs
  monitors: { main: null, names: [] }, // which one is theirs to work on, and what they call them; see desk/monitors.js
  ...EASE, // text size, contrast, captions and all else that makes him easier to use, see ease.js
  inkSize: 21, // text that Bob writes on the screen, in pixels
  inkColour: '', // empty for Bob's own colour
  boardDark: false, // paper of the board for diagrams and pictures
  placed: {}, // where they have put his boards and holograms, and how large: { explanation: { at, on } }, see placing/keeper.js
  // (numbers and the kind of thing, nothing of theirs: a setting like the size of a window, so not in KEPT of parts/saved.js)
  town: '', // for the weather; empty to go by the clock's time zone
  units: 'auto', // auto | c | f
  widgetTimers: true, // a timer shows itself as a widget on the screen instead of in the task list
  budget: 1,
  easyAfter: 5, // dollars in a day, after which he goes the cheapest way until midnight; 0 for never
  wallpaper: { before: '', mine: '' }, // the user's own, and the picture of Bob's that is there instead
  liveSpeed: 'natural', // steady | natural | quick: when he types a text out like a person, see pen/
  liveSlips: 'natural', // natural | few | none
  liveStyle: '', // calm | natural | quick | careful | demo | own; empty to go by the two above, as it was before there were styles
  liveOwn: {}, // their own style: numbers only, see pen/styles.js
  penAt: {}, // where they have put the controls of the live typing, and how large: numbers only, see pen/panel.js
  liveOffer: true, // he may offer that himself where it is nice to watch
  ownWords: '', // something they wrote, for the tone of what he writes in their name
  instructions: '',
  memory: true, // Bob keeps what he learns about the user, on this PC
  fileSearch: true, // the words in the user's documents are kept in an index, on this PC
  rewind: false, // what was on the screen is kept as words, on this PC, so that it can be found again; see rewind/
  rewindDays: 30, // and for how long
  rewindSkip: '', // programs and sites that are left out, separated by commas
  studyRemind: true, // he says so once a day when study cards are due
  wakeWord: false, // he listens for “Hey Bob” while he rests, on this PC
  wakeEase: 'balanced', // strict | balanced | easy: how near to it has to sound
  wakeBare: false, // “Bob, open Chrome” wakes him too, without a “hey”
  wakeSound: false, // a quiet sound once he has heard his name
  keepUndo: 7, // days that copies for undoing are kept
  launchAtLogin: false,
  updates: true, // he asks GitHub once a day whether there is a newer Bob, see parts/updates.js
  onboarded: false,
  lensMet: false, // Windows Magnifier was running once, and he has asked whether to show himself in it
  habits: {}, // what he has found out about how he is used, to save money: numbers only, see habits.js
  format: 2, // of this file. Before 2, `pace` said "fast" for everyone who had never chosen
};

// `tier` is the speed of the first reply, which they are waiting for, and `later` that of the steps after it, if it is another.
// The fast tier costs twice as much.
const PACES = {
  smart: { effort: 'none', tier: 'default', adapts: true }, // the first reply at the fast tier only where the standard one is slow, see habits.js
  fast: { effort: 'none', tier: 'fast' },
  careful: { effort: 'low', tier: 'default' },
  saver: { effort: 'none', tier: 'default', model: LUNA }, // and the small model for plain requests
};

const fits = (k, v) => k in DEFAULTS && typeof v === typeof DEFAULTS[k] && v !== null && (typeof v !== 'number' || Number.isFinite(v));

class Settings {
  constructor() {
    this.file = path.join(app.getPath('userData'), 'settings.json');
    // A disk that fails must not cost them their key. The copy is from the last start that went well.
    const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v), saved = read(this.file, { copy: (v) => v.onboarded, fits: plain }) || {};
    this.keyGeneration = 0;
    this.secret = typeof saved.secret === 'string' ? saved.secret : '';
    for (const k of Object.keys(saved)) if (!fits(k, saved[k])) delete saved[k];
    if (saved.pace === 'fast' && !(saved.format >= 2)) saved.pace = 'smart'; // just once: whoever picks "fast" from now on keeps it
    this.values = { ...DEFAULTS, ...saved, format: DEFAULTS.format };
  }

  get(k) {
    return this.trial && k in this.trial ? this.trial[k] : this.values[k];
  }

  /**
   * Shows how something would be, without keeping it: it counts everywhere, but is never written down, and is over when
   * Bob is closed. Whatever is set for good in the meantime takes its place. @param patch null for as it is kept
   */
  try(patch) {
    const trial = patch && Object.fromEntries(Object.entries(patch).filter(([k, v]) => fits(k, v)));
    this.trial = trial && Object.keys(trial).length ? trial : null;
  }

  // User-facing saves must succeed before new values become visible. Routine
  // updates (window positions, habits, etc.) may live in memory until a retry.
  set(patch, { strict = false } = {}) {
    const values = strict ? { ...this.values } : this.values;
    for (const [k, v] of Object.entries(patch)) {
      if (fits(k, v)) values[k] = v;
    }
    try {
      this.save(values);
      this.values = values;
    } catch (e) {
      if (strict) throw e;
      console.error('Could not save the settings:', e.message); // a full disk. They count until he is closed
    }
    if (this.trial) this.try(Object.fromEntries(Object.entries(this.trial).filter(([k]) => !(k in patch))));
  }

  /** Written only when there is something new in it: it goes all the way to the disk. */
  save(values = this.values, secret = this.secret) {
    const text = JSON.stringify({ ...values, secret }, null, 2);
    if (text === this.written) return;
    writeSync(this.file, text);
    this.written = text;
  }

  /** The daily threshold and Cost coach's one-session override are independent. Neither overwrites the saved pace. */
  pace({ session = true } = {}) {
    return this.sparing || (session && this.sessionSaver) ? PACES.saver : PACES[this.values.pace] || PACES.smart;
  }

  // The key is encrypted by Windows for this user account and never leaves the main process.
  setKey(key) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer cannot encrypt the key, so it was not saved.');
    const secret = safeStorage.encryptString(key.trim()).toString('base64');
    this.save(this.values, secret);
    this.secret = secret;
    this.keyGeneration++;
  }

  key() {
    if (process.env.BOB_OPENAI_KEY) return process.env.BOB_OPENAI_KEY;
    this.lost = false;
    if (!this.secret) return '';
    try {
      return safeStorage.decryptString(Buffer.from(this.secret, 'base64'));
    } catch {
      this.lost = true; // a new Windows password that somebody else has set, or the files came from another PC
      return '';
    }
  }

  clearKey() {
    this.save(this.values, '');
    this.secret = '';
    this.keyGeneration++;
    forget(this.file); // the key is in there as well
  }

  // What renderers may see. Never the key itself.
  view() {
    const key = this.key();
    return { ...this.values, ...this.trial, sessionSaver: !!this.sessionSaver, hasKey: !!key, keyLost: !!this.lost, keyHint: key ? `…${key.slice(-4)}` : '' };
  }
}

module.exports = { Settings, DEFAULTS, PACES };
