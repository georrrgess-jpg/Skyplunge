'use strict';
// Easier to use, joined to the rest: each choice by voice, how fast and loud he speaks, "say that again" and "spell that",
// as much time to speak as somebody wants, keys that work everywhere, the text size of Windows, and a screen reader that he
// finds out about. What the choices are stands in ../ease.js, what is understood in ../easier/wishes.js.
const { execFile } = require('child_process');
const { wish, spells } = require('../easier/wishes');
const { flat } = require('../easier/numbers');
const { quieting } = require('../talk/quiet');
const { isStop } = require('../local');
const { EASE } = require('../ease');

const DONE = /(?:^|[\s,.;!?])(?:that(?:'s| is) (?:all|it)(?: bob)?|(?:okay |ok )?bob,? go|go(?: ahead)?,? bob|i(?:'m| am) (?:done|finished))[\s.!]*$/i, SCRAP = /^(?:never ?mind|forget it|scrap that|start over|cancel)[\s.!]*$/i;
const ACCESSIBLE = 'HKCU\\Software\\Microsoft\\Accessibility';
const LENS = 'HKCU\\Software\\Microsoft\\ScreenMagnifier', LENS_EVERY_MS = 60e3;
const SETTING_CHANGED = 0x001a; // what Windows tells every window when one of its settings has changed
const OWN_WINDOW = /\b(?:your|bob['’]s) (?:own )?window\b/i;
const FILM = /\bthe subtitles\b/i; // those of what they are watching, and not his captions
const DEEDS = { bar: 'Go to my bar', stop: 'Stop everything', mute: 'Mute or unmute the microphone', again: 'Say it again', where: 'Where am I?', numbers: 'Numbers on everything', captions: 'Captions on or off' };

const LOOK = new Set(['textSize', 'contrast', 'typeface', 'glass']), NAMES_HIM = /\b(?:you|your|yours|bob|windows|captions?|interface|menus?|panels?|percent|%)\b/i;

module.exports = (ctx) => {
  const { talk, speaker, settings, app, input, send, windows, listen, home, onSettings, onQuit, isWin, system = {}, broadcast = () => {} } = ctx;
  const { globalShortcut } = ctx.electron || {};
  const now = () => ({ ...EASE, ...settings.view?.(), ...(settings.view ? {} : pick(settings)), asWindows: system.textScale || 100 });
  const pick = (s) => Object.fromEntries(Object.keys(EASE).map((k) => [k, s.get(k)]).filter(([, v]) => v !== undefined));
  const island = () => { const w = windows?.().island; return w && !w.isDestroyed?.() ? w : null; };

  // --- by voice --------------------------------------------------------------------
  function done(w) {
    if (w.act === 'open') return open(), { answer: 'Here is all that makes me easier to use.' };
    if (w.act === 'keys') return open('keys'), { answer: keysTold() };
    const before = settings.get('patience');
    if (w.patch) talk.emit('prefer', w.patch);
    if (w.patch?.patience && before === 'endless') drop();
    return { answer: w.says };
  }
  const open = (part = '') => home.open(part === 'keys' ? 'settings#easier-keys' : 'settings#s-easier');
  const keysTold = () => {
    const mine = Object.entries(keys()).filter(([, k]) => k).map(([d, k]) => `${spoken(k)}: ${DEEDS[d].toLowerCase()}`);
    return `${spoken(settings.get('shortcut') || 'Control+Shift+Space')} wakes me. ${mine.join('. ')}${mine.length ? '. ' : ''}Escape twice stops me.`;
  };
  const spoken = (k) => k.replace(/Control|CommandOrControl/, 'Ctrl').split('+').join(' plus ');

  /** "Bigger letters", right after he has made a sign: those of the sign, and not his own. */
  const ofMade = (text, patch) => Object.keys(patch).some((k) => LOOK.has(k)) && !NAMES_HIM.test(text) && !!ctx.parts?.craft?.last?.();
  let last = ''; // what he said last, for "spell that"
  talk.on('caption', (c) => !c.maybe && ['done', 'ask', 'say'].includes(c.kind) && c.text && (last = c.text));
  talk.use({
    order: 6.02, // before the volume of the PC, which hears "louder" too
    match(text, { wasAsked } = {}) {
      if (wasAsked) return null;
      if (OWN_WINDOW.test(text) && home.window?.()?.isVisible?.()) return null; // the window itself, and not what is written in it: ./placing.js
      const w = wish(text, now());
      if (w && (w.patch && 'voiceSpeed' in w.patch ? ctx.parts?.speech : FILM.test(text))) return null; // see below
      if (w?.patch && ofMade(text, w.patch)) return null;
      if (w?.patch?.voiceVolume || /quietest/.test(w?.says || '')) return { care: 'soon', run: async () => {
        // "Shh, the baby is asleep": softer, and no word aloud about what is over in the meantime. "Speak up" ends that.
        const soft = quieting(text);
        if (soft?.softer) talk.hush?.(soft); else if (w.patch?.voiceVolume > (settings.get('voiceVolume') ?? 1)) talk.softUntil = 0;
        return soft?.softer && /\b(?:sh+|hush|quiet|silent|asleep|sleep\w*|whisper)\b/i.test(text) ? { ...done(w), voice: '' } : done(w);
      } };
      if (w) return { care: 'soon', run: async () => done(w) };
      const quiet = !isStop(text) && quieting(text); // "be quiet" alone is a stop, which session.js has heard before this
      if (quiet) return { care: 'soon', run: async () => (talk.hush?.(quiet), { answer: 'Okay.', voice: '' }) };
      const s = /^(?:please )?spell (?:that|it|this|the (?:word|name|address|last word))\b/i.test(flat(text)) ? spells(text, last) : null;
      return s && { care: 'soon', run: async () => (s.none ? { answer: 'Which word shall I spell?' } : { answer: `${s.word}: ${s.says}`, voice: `${s.voice}.` }) };
    },
  });

  // How fast he speaks is changed step by step in speech.js, which also takes the "slower" that comes after it. What it does not know comes here.
  talk.use({ order: 6.1, match: (text, { wasAsked } = {}) => {
    const w = !wasAsked && wish(text, now());
    return w?.patch && 'voiceSpeed' in w.patch ? { care: 'soon', run: async () => done(w) } : null;
  } });

  // --- how fast and how loud -----------------------------------------------------------
  if (speaker) speaker.pace = () => settings.get('voiceSpeed') || EASE.voiceSpeed;
  const loud = () => send?.(island(), 'voice', { op: 'loud', by: settings.get('voiceVolume') ?? 1 });

  // --- as much time as they want ---------------------------------------------------------
  // "As long as I like": what is said is gathered, pause after pause, until "that's all". A yes, a no and "stop" go through.
  // `own`: whether all of it came from their own mouth ('spoken' as it was said). Some things he does only for them, see
  // `source` and `heard` in session.js, and it must not count less because it came in pieces.
  const OWN = { heard: true, direct: 'spoken' };
  let gathered = [], told = false, own = OWN;
  const submit = talk.submit?.bind(talk);
  const gathers = () => settings.get('patience') === 'endless';
  const drop = () => ((gathered = []), (told = false), (own = OWN));
  function finish() {
    const all = gathered.join(' ').replace(/\s+/g, ' ').trim(), theirs = own;
    drop();
    talk.emit('caption', { kind: 'clear' });
    return all ? submit(all, { spoken: true, ...theirs }) : undefined;
  }
  const STOPS = /^(?:(?:bob|please)[\s,]+)*(?:stop|halt|abort)\b[\s\S]{0,20}$/i;
  if (submit) talk.submit = function (text, how = {}) {
    if (!how.spoken || !gathers() || talk.agent?.approval || talk.asked || STOPS.test(String(text).trim())) return submit(text, how);
    const words = String(text).trim(), t = words.replace(/[‘’]/g, "'");
    if (gathered.length && SCRAP.test(t)) return drop(), talk.emit('caption', { kind: 'done', text: 'Okay, let’s start again.' }), Promise.resolve();
    const over = DONE.exec(t);
    // A choice of his own, such as "answer quicker", needs no "that's all" behind it, or nobody would find the way out.
    if (!gathered.length && !over && (wish(words, now()) || flat(words).length < 3)) return submit(text, how);
    own = { heard: own.heard && !how.by && (how.heard ?? !!(how.direct || how.turn)), direct: own.direct && !how.by && how.direct === 'spoken' ? 'spoken' : null };
    gathered.push(over ? words.slice(0, over.index) : words);
    if (over) return Promise.resolve(finish());
    talk.emit('caption', { kind: 'say', voice: '', text: `${gathered.join(' ')} …`, acts: [{ label: 'That’s all', send: 'island:thatsall' }] });
    if (!told) (told = true), speaker?.say?.('Go on. Say “that’s all” when you’re done.', { stock: true });
    talk.setState?.('ready');
    return Promise.resolve();
  };
  listen(() => island(), 'island:thatsall', finish);
  talk.on('state', (s) => s.state === 'off' && drop());
  // How much quiet is left before he takes them to be done: a line on the bar that runs out, see renderer/reach.js.
  listen(() => windows?.().capture, 'mic:pause', (ms) => send(island(), 'easier:pause', Number(ms) || 0));

  // --- keys that work everywhere -----------------------------------------------------------
  const keys = () => ({ ...EASE.keys, ...settings.get('keys') });
  const held = new Map(); // deed -> the keys that are taken for it
  const refused = {};
  const DO = {
    bar: () => reach(),
    stop: () => talk.stopEverything(),
    mute: () => ctx.switchMic?.(),
    again: () => say(talk.lastLine),
    where: async () => say((await ctx.parts.tell?.where?.())?.answer),
    numbers: async () => { const p = ctx.parts.numbers, got = await p?.show(); if (got?.none) p.grid([]); },
    captions: () => ctx.parts.captions?.toggle(),
  };
  const say = (text) => text && (talk.active ? talk.emit('caption', { kind: 'done', text }) : speaker?.say(text, { as: speaker.mode?.() === 'off' ? 'windows' : '' }));
  function bind() {
    if (!globalShortcut) return;
    for (const [deed, k] of Object.entries(keys())) {
      if (held.get(deed) === k) continue;
      if (held.has(deed)) globalShortcut.unregister(held.get(deed)), held.delete(deed);
      delete refused[deed];
      if (!k || !DO[deed]) continue;
      let ok = false;
      try { ok = globalShortcut.register(k, () => Promise.resolve(DO[deed]()).catch((e) => console.error('Shortcut:', e.message))); } catch {}
      ok ? held.set(deed, k) : (refused[deed] = true);
    }
  }
  /** @returns { keys, error } */
  function setKey({ deed, keys: k = '' } = {}) {
    if (!(deed in DEEDS) || (k && !/^(?:(?:Control|Alt|Shift|Super)\+)+[^+\s]{1,12}$/.test(k))) throw new Error('These keys don’t work. Use Ctrl, Alt or Shift with another key.');
    if (k && [settings.get('shortcut'), settings.get('ring') !== false && settings.get('ringKey'), ...Object.entries(keys()).filter(([d]) => d !== deed).map(([, v]) => v)].includes(k)) throw new Error('I use these keys for something else already.');
    const before = keys();
    settings.set({ keys: { ...before, [deed]: k } });
    bind();
    if (refused[deed]) {
      settings.set({ keys: before });
      bind();
      throw new Error('Another program uses these keys already.');
    }
    broadcast();
    return view();
  }

  // --- the bar, from the keyboard ------------------------------------------------------------
  // It never takes the keyboard by itself. With this it does: the question, the answer's buttons or the tools get it, and
  // Escape gives it back to the program they were in.
  let from = null;
  async function reach() {
    const w = island();
    if (!w) return;
    if (from) return leave();
    if (!talk.active) return ctx.wake?.({ keyboard: true });
    from = { id: input.foreground?.() };
    w.setFocusable(true);
    w.setAlwaysOnTop(true, 'screen-saver', 2);
    input.focusOwn(w);
    send(w, 'hover', true);
    send(w, 'easier:reach', true);
  }
  function leave() {
    const w = island(), { id } = from || {};
    if (!from) return;
    from = null;
    send(w, 'easier:reach', false);
    send(w, 'hover', false);
    w?.setFocusable(false);
    w?.setAlwaysOnTop(true, 'screen-saver', 2);
    if (id) input.focusWindow?.(id);
  }
  listen(() => island(), 'island:leave', leave);
  island()?.on?.('blur', () => from && ((from = null), send(island(), 'easier:reach', false), send(island(), 'hover', false), island()?.setFocusable(false)));

  // --- what Windows is set to ------------------------------------------------------------------
  /** The text size of Windows, 100 to 225 percent. Chromium leaves a page alone with it, so it is put on here, once; test/windows-access.js holds that. */
  function askWindows() {
    if (!isWin) return;
    execFile('reg', ['query', ACCESSIBLE, '/v', 'TextScaleFactor'], { windowsHide: true, timeout: 4000 }, (_e, out = '') => {
      const n = parseInt(/TextScaleFactor\s+REG_DWORD\s+(0x[0-9a-f]+)/i.exec(out)?.[1] || '0x64', 16);
      if (!(n >= 100 && n <= 225) || system.textScale === n) return;
      system.textScale = n;
      broadcast();
    });
  }
  let again = 0;
  if (isWin) island()?.hookWindowMessage?.(SETTING_CHANGED, () => (clearTimeout(again), (again = setTimeout(askWindows, 400))));

  // --- a screen reader ---------------------------------------------------------------------------
  /** Both talking at once is of no use to anybody, so it is asked once, in words that both can say. */
  const reads = () => !!app?.isAccessibilitySupportEnabled?.() || !!app?.accessibilitySupportEnabled;
  function met(yes) {
    if (!yes || settings.get('readerMet')) return;
    settings.set({ readerMet: true });
    if (talk.active) offer();
    else talk.once?.('state', () => setTimeout(offer, 1500).unref?.());
  }
  const offer = () => talk.active && talk.emit('caption', { kind: 'say', text: 'It looks like a screen reader is running. I can speak myself, or leave that to it. Say “you speak” or “leave it to the screen reader”.', acts: [{ label: 'You speak', send: 'island:reader', data: 'speak' }, { label: 'Leave it to the reader', send: 'island:reader', data: 'leave' }] });
  function share(how) {
    // Whichever of them talks, what is written must not go before it was read.
    talk.emit('prefer', how === 'leave' ? { voice: 'off', readerSays: 'all', stay: 0 } : { voice: settings.get('voice') === 'off' ? 'natural' : settings.get('voice'), readerSays: 'questions', stay: 0 });
    return { answer: how === 'leave' ? 'Okay, I only write, and your screen reader reads it out.' : 'Okay, I speak myself. Your screen reader only hears my questions.' };
  }
  listen(() => island(), 'island:reader', (how) => talk.emit('caption', { kind: 'done', text: share(how).answer }));
  const SHARES = [[/^(?:you (?:speak|talk|do the talking)(?: yourself)?|speak yourself)$/i, 'speak'], [/^(?:leave (?:it|that|the talking) to (?:the|my) (?:screen )?reader|(?:let )?(?:the|my) (?:screen )?reader (?:should )?(?:speaks?|talks?|reads?)(?: it)?|leave it to (?:that|it|narrator|nvda|jaws))$/i, 'leave']];
  talk.use({ order: 6.03, match: (text) => { const how = SHARES.find(([re]) => re.test(flat(text)))?.[1]; return how ? { care: 'soon', run: async () => share(how) } : null; } });
  app?.on?.('accessibility-support-changed', (_e, yes) => met(yes));

  // --- Magnifier ---------------------------------------------------------------------------------
  // As a lens or docked it shows a picture of the screen, and he is left out of those. Who uses it can't find the switch for
  // that either, so he asks aloud, once. He does not switch it by himself: shared screens show him then as well.
  let lensAt = 0;
  const SHOWN = 'You can see me in Magnifier now, and in recordings and shared screens too.';
  function lens(runs) {
    if (!runs || settings.get('seen') || settings.get('lensMet') || !talk.active) return;
    settings.set({ lensMet: true });
    const text = 'Magnifier is on, and my windows are hidden from it. Say “show yourself in Magnifier” to see me there.';
    talk.emit('caption', { kind: 'say', text, acts: [{ label: 'Show yourself', send: 'island:lens' }] });
    if (!reads()) speaker?.say?.(text);
  }
  function askLens() {
    if (!isWin || settings.get('lensMet') || settings.get('seen') || Date.now() - lensAt < LENS_EVERY_MS) return;
    lensAt = Date.now();
    execFile('reg', ['query', LENS, '/v', 'RunningState'], { windowsHide: true, timeout: 4000 }, (_e, out = '') => lens(/RunningState\s+REG_DWORD\s+0x1\b/i.test(out)));
  }
  talk.on('state', () => talk.active && askLens());
  listen(() => island(), 'island:lens', () => (talk.emit('prefer', { seen: true }), talk.emit('caption', { kind: 'done', text: SHOWN })));

  // --- the page in the settings ---------------------------------------------------------------------
  const view = () => ({ keys: keys(), deeds: DEEDS, refused: { ...refused }, wake: settings.get('shortcut'), windows: system.textScale || 100, reader: reads() });
  home?.page?.('easier', {
    view, key: setKey,
    hear: () => speaker?.say('This is how I sound now. Is it a good pace for you?', { as: settings.get('voice') === 'windows' ? 'windows' : 'natural' }),
    flash: () => ctx.parts.signals?.signal('timer', 'Timer: this is what it looks like.', { force: true }),
    signal: (kind) => ctx.parts.signals?.signal(['heard', 'question', 'done', 'error', 'muted'].includes(kind) ? kind : 'question', '', { force: 'sound' }),
    numbers: () => ctx.parts.numbers?.show('window'),
    share: (how) => share(how === 'leave' ? 'leave' : 'speak').answer,
  }, { of: 'settings#s-easier' });

  onSettings?.(() => {
    if (!gathers()) drop(); // or what was left over would come before the first sentence of the next time
    bind();
    loud();
  });
  setTimeout(() => (bind(), loud(), askWindows(), met(reads())), process.env.BOB_TEST ? 0 : 1200).unref?.();
  onQuit?.(() => { for (const k of held.values()) globalShortcut?.unregister(k); });

  return { view, setKey, reach, leave, share, wish: (t) => wish(t, now()), gathered: () => gathered, inside: { finish, keys, askWindows, lens } };
};
