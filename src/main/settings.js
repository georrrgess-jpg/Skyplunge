'use strict';
const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');
const { LUNA } = require('./thrift');
const { read, writeSync, keep, drop, forget } = require('./safe-file');
const { EASE } = require('./ease');
const { CLAUDE_CODE_AT_FIRST } = require('./aides/terms');
const { along, dayPatch, levelOf, dayKey } = require('./cost-level');
const { clean, inWords } = require('./manner/lists');

const DEFAULTS = {
  homeAt: {}, // how his window was left: { x, y, width, height, max }
  pace: 'smart', // best | smart | saver, on the page Best, Balanced and Cheapest; see cost-level.js
  costWas: {}, // what Cheapest changed besides, so that it comes back afterwards: { voice: 'natural' }
  costToday: {}, // another step for one day only: { day: '2026-12-28', level: 'cheapest', values: { pace: 'saver' } }
  mouse: 'fast', // instant | fast | balanced | slow
  browser: '', // chrome | edge | brave | vivaldi | firefox, for every page Bob opens; empty for the one that Windows uses
  approval: 'risky', // risky | never | always
  share: true, // with two monitors, they can go on with theirs while he works on the other
  lanes: 4, // how many jobs may go on side by side, see jobs.js
  forward: 'normal', // how much he thinks ahead aloud: 'quiet', 'normal' or 'eager'; see parts/forward.js
  goOn: true, // when they take the mouse, he finishes the job behind their windows; see parts/crew.js
  check: 'long', // long | always | off: which jobs he has looked over before he calls them done
  critic: 'auto', // auto | strict | off: how often a thing that he makes is sent back until it is good, see critic/; auto goes by the pace
  craftOk: [], // programs that he may start out of sight, once they have said yes: ['blender']
  craftPlaces: {}, // where one of them is, when he does not find it: { blender: 'D:\\Tools\\blender.exe' }
  craftOpen: false, // whether a finished thing opens by itself, on top of what they are doing
  scholarTold: false, // has been told what goes out when papers are looked for, see parts/scholar.js
  aidesOk: [], // AI programs that may be given jobs, once they have said yes, for what and on whose account: ['claude-code:change:plan']; see parts/aides.js
  claudeCode: CLAUDE_CODE_AT_FIRST, // whether he may start Claude Code by himself at all; the question for a folder comes on top
  claudeCodeTold: false, // has been told where that switch is
  aidesPrefer: {}, // which AI they want for what: { writing: 'claude' }
  quicker: false, // count which buttons with keys of their own are pressed, and show the keys; see parts/quicker.js
  callMe: 'word', // how he tells that a job is done: 'word', 'sound' or 'light'; see parts/times.js
  ends: 'answers', // whether he says that a background job is over: 'answers' (only what they asked to know, and what needs them), 'all' or 'none'; see crew/endings.js
  askOverMinutes: 0, askOverCents: 0, // above this he waits for a yes before a job, 0 never
  sayTimes: false, // say before a long job how long it will take, without being asked
  learning: true, // what they correct is kept, on this PC, and done right the next time
  shortcut: 'Control+Shift+Space',
  shortcutTold: '', // the one of which he has said that another program holds it
  micId: '',
  listening: 'thrifty', // thrifty | live: what a word costs to be written down, see listen.js
  doze: 10, // minutes without a word for him after which he only listens for his name, on this PC; 0 for never
  voice: 'natural', // natural | windows | off
  misheard: {}, // words that he took for others, as they have told him: { crumb: 'Chrome' }, see parts/heard.js
  halfHour: '', // which hour “half seven” is: 'late' (7:30), 'early' (6:30, as in German), or not asked yet; see parts/terms.js
  quietUntil: {}, // until when they want quiet, and what is to be as before then, see parts/hush.js
  spellings: {}, // how names are written that sound otherwise, as they have taught him: { shivon: 'Siobhan' }, see parts/names.js
  conversation: 'quick', // quick | natural: like on the phone, for which OpenAI is paid by the minute; see talk/call.js
  talkLimit: 5, // dollars a day for that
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
  budget: 5, // dollars in one go, after which he stops and asks
  easyAfter: 5, // dollars in a day, after which he goes the cheapest way until midnight; 0 for never
  wallpaper: { before: '', mine: '' }, // the user's own, and the picture of Bob's that is there instead
  liveSpeed: 'natural', // steady | natural | quick: when he types a text out like a person, see pen/
  liveSlips: 'natural', // natural | few | none
  liveStyle: '', // calm | natural | quick | careful | demo | own; empty to go by the two above, as it was before there were styles
  liveOwn: {}, // their own style: numbers only, see pen/styles.js
  penAt: {}, // where they have put the controls of the live typing, and how large: numbers only, see pen/panel.js
  liveOffer: true, // he may offer that himself where it is nice to watch
  manner: {}, // how texts are to read, kept with their word only: { always: { dialect: 'en-GB' }, programs: { outlook: { level: 'professional' } } }, keys from manner/lists.js and names of programs; see parts/manner.js
  rewriteStrip: true, // the narrow row of choices beside a text that he has just put in other words
  mannerNo: [], // levels and dialects that are not to be offered as lasting, after a no: keys from manner/lists.js, see text/card.js
  suggest: false, // words for how a sentence goes on, while they write in Word or a mail; where and how is kept in parts/writing.js
  proof: false, // thin lines under what looks wrong while they write, checked on this PC; where and how is kept in parts/proof.js
  proofCloud: false, // each finished paragraph goes to the model as well, for what only sense can tell
  marks: true, // the short marks of their templates work while they type; without a template nothing listens, see parts/templates.js
  ownWords: '', // something they wrote, for the tone of what he writes in their name
  instructions: '',
  memory: true, // Bob keeps what he learns about the user, on this PC
  fileSearch: true, // the words in the user's documents are kept in an index, on this PC
  photoSearch: false, // he goes through their photos while they are away, on this PC; needs a download that they say yes to, see photos/
  photoFaces: false, // and groups them by face, with names they give; a switch and a download of its own
  rewind: false, // what was on the screen is kept as words, on this PC, so that it can be found again; see rewind/
  rewindDays: 30, // and for how long
  rewindSkip: '', // programs and sites that are left out, separated by commas
  studyRemind: true, // he says so once a day when study cards are due
  videoJump: true, // an answer about a video plays it from there
  videoStills: true, // still pictures of a video may be looked at: of a tutorial, and where a number or a name has to be checked
  wakeWord: false, // he listens for “Hey Bob” while he rests, on this PC
  wakeEase: 'balanced', // strict | balanced | easy: how near to it has to sound
  wakeBare: false, // “Bob, open Chrome” wakes him too, without a “hey”
  wakeSound: false, // a quiet sound once he has heard his name
  ring: true, // six places at the mouse while a key or a side button is held, see parts/ring.js
  ringKey: 'Super+Shift+X', // what is held; empty for none
  ringButton: '', // back | forward: a side button of the mouse, which then does nothing else
  ringSets: {}, // which place holds what, where they have changed it: { picture: ['pdf', …] }
  ringSigns: false, // signs without words in it
  askMenu: true, // “Ask Bob” in the right-click menu of files, see parts/right-click.js
  keepUndo: 7, // days that copies for undoing are kept
  launchAtLogin: false,
  updates: true, // he asks GitHub once a day whether there is a newer Bob, see parts/updates.js
  onboarded: false,
  lensMet: false, // Windows Magnifier was running once, and he has asked whether to show himself in it
  habits: {}, // what he has found out about how he is used, to save money: numbers only, see habits.js
  format: 3, // of this file. Before 2, `pace` said "fast" for everyone who had never chosen; before 3 there was "fast" instead of "best"
};

// `tier` is the speed of the first reply, which they are waiting for, and `later` that of the steps after it, if it is another.
// The fast tier costs twice as much.
const PACES = {
  best: { effort: 'none', tier: 'fast', later: 'default', thinks: true }, // answers at once, and thinks first where it is hard
  careful: { effort: 'low', tier: 'default' }, // from before version 7: a third cheaper than Best, so whoever chose it keeps it
  smart: { effort: 'none', tier: 'default', adapts: true }, // the first reply at the fast tier only where the standard one is slow, see habits.js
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
    if (saved.pace === 'fast') saved.pace = 'best'; // costs a little less, and thinks where it is hard
    if (saved.pace && !PACES[saved.pace]) delete saved.pace;
    // The sums they had before stay as they are, also where they never touched them: a limit does not rise by itself.
    if (Object.keys(saved).length && !(saved.format >= 3)) for (const k of ['budget', 'talkLimit']) saved[k] ??= 1;
    this.values = { ...DEFAULTS, ...saved, format: DEFAULTS.format };
  }

  get(k) {
    if (this.trial && k in this.trial) return this.trial[k];
    const today = this.values.costToday?.values;
    return today && k in today && this.today() ? today[k] : this.values[k];
  }

  /** The step that counts for this one day, or '' when none was chosen for it. It is over at midnight by itself. */
  today() {
    const { day, level } = this.values.costToday || {};
    return level && day === dayKey() ? level : '';
  }

  /** @param level 'best', 'balanced', 'cheapest', or '' to go on as usual. The saved choice stays as it is. */
  forToday(level) {
    // Cheapest is more than the pace, so it can be chosen for a day also over a pace that is cheap already.
    const usual = level === levelOf(this.values.pace) && level !== 'cheapest';
    this.set({ costToday: level && !usual ? { day: dayKey(), level, values: dayPatch(level, this.values) } : {} }, { strict: true });
  }

  /** Cheapest, but only for today. */
  get sessionSaver() {
    return this.today() === 'cheapest';
  }

  set sessionSaver(on) {
    if (!!on !== this.sessionSaver) this.forToday(on ? 'cheapest' : '');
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
    patch = { ...along(patch, values), ...patch };
    // What they set for good counts at once, also on a day with a step of its own.
    const day = values.costToday || {}, own = day.values && Object.keys(patch).filter((k) => k in day.values);
    if (own?.includes('pace')) patch.costToday ??= {};
    else if (own?.length) patch.costToday ??= { ...day, values: Object.fromEntries(Object.entries(day.values).filter(([k]) => !own.includes(k))) };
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

  /** The sum for a day and the step for today are independent. Neither overwrites the saved pace. */
  pace({ session = true } = {}) {
    if (this.sparing || (session && this.sessionSaver)) return PACES.saver;
    return PACES[session ? this.get('pace') : this.values.pace] || PACES.smart;
  }

  // The key is encrypted by Windows for this user account and never leaves the main process.
  setKey(key) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer cannot encrypt the key, so it was not saved.');
    const secret = safeStorage.encryptString(key.trim()).toString('base64');
    this.save(this.values, secret);
    this.secret = secret;
    this.keyGeneration++;
    // The copy still has the key from before. It goes now that the new one is safe on the disk, and the next copy has the new one.
    try {
      drop(`${this.file}.bak`);
    } catch {} // held by something else: then the next copy is written over it
    if (this.values.onboarded) keep(this.file, this.written);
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
    return { ...this.values, ...(this.today() && this.values.costToday.values), ...this.trial, sessionSaver: !!this.sessionSaver, hasKey: !!key, keyLost: !!this.lost, keyHint: key ? `…${key.slice(-4)}` : '', mannerSaid: inWords(clean(this.values.manner?.always)) };
  }
}

module.exports = { Settings, DEFAULTS, PACES };
