'use strict';
// Follows what the user does while Bob is being taught, and puts names to it:
// not "a click at 412, 230" but "a click on the button Save". What is typed into
// a password box is never kept, and neither is anything where Bob can't tell what
// kind of box it is. Everything stays in memory until the user saves the skill.
const path = require('path');
const EventEmitter = require('events');
const { pageTitle } = require('../guides');
const { isBrowser } = require('../apps');
const { tidyName } = require('../outline');
const { isSecret } = require('../memory/secrets');

const EDIT = 50004, DOCUMENT = 50030;
const BOXES = new Set([EDIT, 50003, 50016, DOCUMENT]);
const PRESSED = new Set([50000, 50005, 50031]);
const DOUBLE_MS = 500, NEAR = 6, DRAG = 14;
const SCREEN_MS = 220; // how often to look which window is in front
const VALUE_MS = 350; // after the last letter, a look at what the box holds now
const LOOK_MS = 900; // a program that takes longer to say what is where won't be waited for
const LONGEST = 2000;
const SCENE_MS = 380; // after something was done, before he looks what came of it
const FILES_MS = 700;
const SECRET_BOX = /\b(?:pass ?(?:word|code|key|phrase)s?|pin(?: code)?|cvv2?|cvc|security code|secret|one[- ]time|verification code|2fa|otp|card number|api key|token|ssn|social security)\b/i;
const ADDRESS = ['Address and search bar', 'Search or enter address', 'Search with Google or enter address', 'Address bar', 'Adress- und Suchleiste', 'Barre d’adresse et de recherche', 'Barre d\'adresse et de recherche', 'Barra de direcciones y de búsqueda'];
const SHELL = /^(?:searchhost|searchapp|searchui|startmenuexperiencehost|shellexperiencehost|shellhost)$/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inTime = (promise, ms = LOOK_MS) => Promise.race([Promise.resolve(promise).catch(() => null), sleep(ms).then(() => null)]);
/** A title without what changes by itself: "(3) Inbox", "* notes.txt". */
const steady = (title) => pageTitle(title || '').replace(/^[*●•]\s*/, '').replace(/^\(\d+\+?\)\s*/, '').trim();

/** Events: 'acts' whenever there is something new to show */
class Recorder extends EventEmitter {
  /** @param deps { watch, uia, input, readClip: () => the text on the clipboard or null when it is private, paused: () => Bob himself is at work, place: (x, y) => where in its window that is, in words;
   *   and, to understand it and not only to repeat it: spot(x, y) => { rx, ry } in its window, scene() => see ../master/scene.js, picture(scene), effects: see ../master/effects.js } */
  constructor(deps) {
    super();
    Object.assign(this, { place: () => '', paused: () => false, readClip: async () => null }, deps);
    this.onEvent = (e) => this.arrived(e);
    this.reset();
  }

  reset() {
    this.acts = [];
    this.run = null; // what is being typed just now
    this.typing = false;
    this.line = Promise.resolve(); // things are gone through one by one, in the order they happened
    this.hover = this.lastDown = this.shown = this.into = this.scene_ = null;
  }

  start() {
    this.reset();
    this.on_ = true;
    this.watch.on('event', this.onEvent);
    this.watch.start();
    this.look();
    this.timer = setInterval(() => this.look(), SCREEN_MS);
    this.timer.unref?.();
    if (this.effects) {
      this.effects.start().catch(() => {});
      this.fileTimer = setInterval(() => this.files(), FILES_MS);
      this.fileTimer.unref?.();
    }
    if (this.scene) this.after(null);
  }

  /** What came of the last thing: once it has settled, a look at the window. Only the last look of a quick row counts. */
  after(act) {
    if (!this.scene) return;
    clearTimeout(this.sceneTimer);
    this.sceneTimer = setTimeout(() => this.see(act), SCENE_MS);
    this.sceneTimer.unref?.();
  }
  see(act) {
    clearTimeout(this.sceneTimer);
    this.sceneTimer = null;
    return (this.looking = Promise.resolve(this.looking).then(async () => {
      if (this.paused()) return;
      const seen = await inTime(this.scene(), 1500);
      if (!seen) return void (this.scene_ = null); // a private window: what was before says nothing about what comes after
      this.scene_ = seen;
      if (!act) return;
      act.then = seen;
      const pic = this.picture && (await inTime(this.picture(seen), 1200));
      if (pic) act.pic = pic;
    }).catch(() => {}));
  }
  /** Files that are new or gone belong to what was done last. */
  files() {
    if (this.filing) return this.filing;
    return (this.filing = this.effects.news().then((news) => {
      const done = news.length ? this.acts.filter((a) => !['hint', 'screen'].includes(a.k)) : [];
      for (const n of news) {
        // On a busy PC the news comes late. Who has clicked a file already did not make it with that click.
        const name = n.what === 'changed' || n.what === 'gone' ? '' : path.basename(n.to || '');
        let i = done.length - 1;
        while (name && i > 0 && done[i].k === 'click' && done[i].name === name) i--;
        if (done[i]) (done[i].files ||= []).push(n);
      }
    }).catch(() => {}).finally(() => (this.filing = null)));
  }

  /** @returns all that was done, once the last names have come in */
  async stop() {
    if (!this.on_) return this.acts;
    this.on_ = false;
    this.watch.off('event', this.onEvent);
    this.watch.stop();
    clearInterval(this.timer);
    clearTimeout(this.valueTimer);
    this.queue(() => this.endRun());
    await this.line;
    const last = this.acts.findLast((a) => !['hint', 'screen'].includes(a.k));
    if (this.scene && last && (this.sceneTimer || !last.then)) await this.see(last);
    await this.looking;
    clearTimeout(this.sceneTimer);
    if (this.effects) {
      clearInterval(this.fileTimer);
      await this.filing;
      await this.files();
      this.effects.stop();
    }
    await Promise.all(this.acts.map(async (a) => a.reading && ((a.url = clean(await a.reading)), delete a.reading)));
    return this.acts;
  }

  queue(fn) {
    this.line = this.line.then(fn).catch((e) => console.error('While watching:', e.message));
    return this.line;
  }

  add(act) {
    act.at = Date.now();
    if (this.scene && !['hint', 'screen'].includes(act.k)) {
      act.was = this.scene_; // how it looked before
      this.after(act);
    }
    this.acts.push(act);
    this.emit('acts');
  }

  /** Something the user said meanwhile. */
  hint(text) {
    this.queue(() => this.add({ k: 'hint', text }));
  }

  /** A spoken checkpoint belongs here, even if the last thing typed is still buffered. */
  checkpoint(name) {
    this.typing = false;
    clearTimeout(this.valueTimer);
    this.queue(async () => {
      await this.endRun();
      this.add({ k: 'checkpoint', name });
    });
  }

  // --- which window is in front --------------------------------------------------
  look() {
    if (this.paused()) return;
    const w = this.input.front();
    if (!w || !w.title) return;
    const title = steady(w.title), exe = (w.exe || '').toLowerCase(), was = this.shown;
    if (was && was.id === w.id && was.title === title) return;
    const browser = isBrowser(w);
    // A window that takes its name from what is being typed is still the same one. What it is called in the end is seen after that.
    if (this.typing && was && was.id === w.id && !browser) return;
    this.shown = { id: w.id, title, exe };
    const act = { k: 'screen', id: w.id, title, exe, full: w.title, browser, shell: SHELL.test(exe) };
    // The address is there a little after the title. One that is read when they are already elsewhere belongs to another page.
    const mine = this.shown;
    const still = () => this.shown === mine && steady(this.input.front()?.title) === title;
    // A browser that has only just started finds nothing yet on a slow PC, so it is asked three times. Without its address the page could not be opened again.
    const read = async () => {
      for (let i = 0; ; i++) {
        const r = await inTime(this.uia.find(w.id, ADDRESS, { types: new Set([EDIT]) }));
        if (!still()) return '';
        if (r || i === 2) return r?.value || '';
        await sleep(400 * (i + 1));
      }
    };
    if (browser) act.reading = sleep(was ? 140 : 0).then(read);
    this.queue(async () => {
      await this.endRun();
      this.add(act);
    });
  }

  // --- the mouse and the keys --------------------------------------------------------
  /** Straight away: ask what is there, before it is gone. The rest waits its turn. */
  arrived(e) {
    if (!this.on_ || this.paused()) return;
    if (e.kind === 'rest') return void (e.own || (this.hover = { x: e.x, y: e.y, look: inTime(this.uia.lookAt(e.x, e.y)) }));
    if (e.own) return void (this.typing = false);
    if (e.kind === 'button') {
      if (e.down) {
        // Capture a keyboard-selected option before the click moves focus
        // or submits the form. The letter typed may only be its initial.
        if (this.typing) e.selection = inTime(this.uia.focused({ value: true }), 200);
        this.typing = false;
        this.look();
        const known = this.hover && Math.abs(this.hover.x - e.x) + Math.abs(this.hover.y - e.y) <= NEAR ? this.hover.look : null;
        e.look = known ? known.then((r) => r || inTime(this.uia.lookAt(e.x, e.y))) : inTime(this.uia.lookAt(e.x, e.y));
        e.where = this.place(e.x, e.y);
        this.hover = null;
      }
    } else if (e.kind === 'key') {
      const letter = !!e.char || (this.typing && e.name === 'backspace' && !e.mods.length);
      if (letter ? !this.typing : /^(?:ctrl\+v|shift\+insert)$/.test([...e.mods, e.name].join('+'))) e.look = inTime(this.uia.focused({ value: true }));
      if (!letter && !this.typing) this.look();
      this.typing = letter;
      clearTimeout(this.valueTimer);
      if (letter) {
        this.valueTimer = setTimeout(() => {
          const look = inTime(this.uia.focused({ value: true }));
          this.queue(async () => this.reads(await look));
        }, VALUE_MS);
        this.valueTimer.unref?.();
      } else if (this.run && /^(?:enter|tab)$/.test(e.name)) e.last = inTime(this.uia.focused({ value: true }), 200); // before it moves on
    }
    this.queue(() => this.happened(e));
  }

  async happened(e) {
    if (e.kind === 'held') return void (this.run && (this.run.edited = true));
    if (e.selection && this.run?.field?.type === 50003) this.reads(await e.selection, true);
    if (e.kind === 'button') return e.down ? this.pressed(e) : this.released(e);
    if (e.waiting) return;
    const combo = [...e.mods, e.name], keys = combo.join('+');
    if (e.char) return this.typed(e);
    const { run } = this;
    if (run && e.name === 'backspace' && !e.mods.length) return void (run.keys && !run.edited ? (run.keys = [...run.keys].slice(0, -1).join('')) : (run.edited = true));
    // In a sheet an arrow puts what was typed into its cell and goes to the next one.
    const leaves = run && !run.edited && !e.mods.length && /^(?:left|right|up|down)$/.test(e.name) && /^(?:excel|scalc|soffice(?:\.bin)?)(?:\.exe)?$/i.test(this.shown?.exe || '');
    if (run && !leaves && !e.mods.some((m) => m !== 'shift') && /^(?:left|right|up|down|home|end|delete)$/.test(e.name)) return void (run.edited = true);
    if (run && e.name === 'enter' && (run.field?.type === DOCUMENT || e.mods.join() === 'shift')) return void (run.keys += run.secret ? '' : '\n');
    if (e.last && run) this.reads(await e.last, true);
    await this.endRun();
    if (/^(?:ctrl\+v|shift\+insert)$/.test(keys)) {
      const [field, text] = await Promise.all([e.look, inTime(this.readClip())]);
      const secret = hidden(field) || isSecret(text || ''); // the name of a box does not always tell
      return this.add({ k: 'paste', field: known(field), secret, text: secret || !text ? '' : text.slice(0, LONGEST) });
    }
    if (/^ctrl\+[cx]$|^ctrl\+insert$/.test(keys)) {
      await sleep(120); // the program puts it there first
      return this.add({ k: 'copy', cut: e.name === 'x', text: quiet((await inTime(this.readClip())) || '').slice(0, LONGEST) });
    }
    this.add({ k: 'key', combo });
  }

  async pressed(e) {
    await this.endRun();
    const { lastDown: was } = this;
    this.lastDown = e;
    if (was && was.button === e.button && e.at - was.at < DOUBLE_MS && Math.abs(was.x - e.x) + Math.abs(was.y - e.y) <= NEAR && was.act && this.acts.at(-1) === was.act) {
      was.act.double = true;
      e.act = was.act;
      return;
    }
    const at = await e.look;
    const button = at && !PRESSED.has(at.type) && at.button; // a picture or some words on a real button
    const type = button ? 50000 : at?.type || 0;
    e.act = { k: 'click', how: e.button, name: at?.password ? '' : tidyName((button || at?.name || '').replace(/\s+/g, ' ')).trim(), type, shell: !!e.shell, mods: e.mods || [], where: e.where, ...(at?.on === undefined ? {} : { on: at.on }), ...(this.spot?.(at?.x ?? e.x, at?.y ?? e.y) || {}) };
    this.into = at && privateBox(at) ? { at, act: e.act } : null;
    this.add(e.act);
  }

  released(e) {
    const d = this.lastDown;
    if (!d?.act || d.button !== e.button || Math.abs(d.x - e.x) + Math.abs(d.y - e.y) <= DRAG) return;
    d.act.k = 'drag';
    this.emit('acts');
  }

  // --- typing ---------------------------------------------------------------------------
  async typed(e) {
    if (!this.run) {
      // A program that is slow to say where the cursor is: right after a press into a private box it is there.
      const field = (await e.look) || (this.into && this.acts.at(-1) === this.into.act ? this.into.at : null);
      // Space on a button presses it.
      if (e.char === ' ' && field && !BOXES.has(field.type) && field.type !== 50029) return this.add({ k: 'key', combo: ['space'] });
      const before = this.acts.findLast((a) => a.k !== 'hint');
      this.run = { field, secret: hidden(field), keys: '', edited: false, all: before?.k === 'key' && before.combo.join('+') === 'ctrl+a', before: field?.value || '' };
    }
    if (!this.run.secret) this.run.keys += e.char;
  }

  /** What the box holds now. It may have added or put right something by itself. */
  reads(field, last = false) {
    const { run } = this;
    if (!run || !field) return;
    if (run.secret) return void (!run.field && hidden(field) && (run.field = field)); // it had not been told in time
    if (hidden(field)) return void Object.assign(run, { secret: true, keys: '', value: undefined }); // it turned into one
    if (run.field && field.type === run.field.type && field.name === run.field.name && Math.abs((field.y || 0) - (run.field.y || 0)) < 40) run.value = field.value;
    else if (last) run.moved = true;
  }

  async endRun() {
    const { run } = this;
    if (!run) return;
    this.run = null;
    if (run.secret) return this.add({ k: 'text', field: known(run.field), secret: true, unsure: !run.field, text: '' });
    const { value, keys } = run, fits = typeof value === 'string' && value.length <= LONGEST && run.field?.type !== DOCUMENT;
    // Letters are what they typed; the box itself is what came of it.
    const whole = fits && value !== '' && (run.edited || run.all || !run.before || value !== run.before);
    if (!whole && !keys && !run.edited) return;
    if (!whole && run.edited) return this.add({ k: 'text', field: known(run.field), unsure: true, text: '' });
    if (isSecret(whole ? value : keys)) return this.add({ k: 'text', field: known(run.field), secret: true, text: '' });
    this.add({ k: 'text', field: known(run.field), text: whole ? value : keys, whole });
  }
}

/** What was copied, unless it is a key or a card number. */
const quiet = (text) => (isSecret(text) ? '' : text);
/** Whether nobody may know what goes in there. Not being told counts as that. */
const hidden = (field) => !field || !!field.password || SECRET_BOX.test(field.name || '');
/** Whether what is typed there is nobody's business. The name of a whole page says nothing about it. */
const privateBox = (at) => !!at.password || (BOXES.has(at.type) && at.type !== DOCUMENT && SECRET_BOX.test(at.name || ''));
const known = (field) => (field ? { name: tidyName((field.name || '').replace(/\s+/g, ' ')).trim(), type: field.type } : null);

const NOISE = /^(?:utm_\w+|gclid|fbclid|ref|ref_src|source|sid|session\w*|token|auth\w*|code|state|key|sig\w*|ved|ei|sca_\w+|oq|aqs|gs_\w+|sourceid|ie|rlz|authuser)$/i;
/** An address without what belongs to this visit only, or '' when it is none. */
function clean(text) {
  try {
    const s = (text || '').trim();
    if (!s || (/^[a-z-]+:/i.test(s) && !/^https?:/i.test(s) && !/^[\w.-]+:\d+/.test(s))) return '';
    // Browsers leave the beginning out. What is on this PC or in the house has no certificate, everything else has one.
    const home = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|[\w-]+\.(?:local|lan|home|box))(?::\d+)?(?:[/?#]|$)/i.test(s);
    const u = new URL(/^https?:/i.test(s) ? s : `${home ? 'http' : 'https'}://${s}`);
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return '';
    u.username = u.password = '';
    for (const [k, v] of [...u.searchParams]) if (NOISE.test(k) || /(?=\S*\d)(?=\S*[a-z])\S{24,}/i.test(v)) u.searchParams.delete(k);
    if (u.hash.length > 40) u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return '';
  }
}

module.exports = { Recorder, privateBox, clean, steady, ADDRESS, SECRET_BOX, SHELL };
