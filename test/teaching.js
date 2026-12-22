'use strict';
// A lesson on the pretend computer: what a user's hands would do, as the events
// that input/watch.js gives, and the parts of skills.js wired as in the app.
const EventEmitter = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { world } = require('./world');

const TYPES = { button: 50000, check: 50002, drop: 50003, edit: 50004, link: 50005, item: 50007, tab: 50019, text: 50020, picture: 50006, doc: 50030, cell: 50029 };

/**
 * @param screens as for world(), and each may have `things`: { label: { type, x, y, value, password } }
 */
function lesson(t, screens, { start, options, now } = {}) {
  const r = rig(t, options);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-skills-'));
  const w = world(r, screens, { start });
  // What is where, for the user's hands.
  const things = () => Object.entries(screens[w.at].things || {}).map(([name, d], i) => ({ name: d.name ?? name, label: name, type: TYPES.button, x: 200, y: 100 + i * 40, w: 120, h: 30, ...d }));
  const near = (x, y) => things().find((d) => Math.abs(d.x - x) <= d.w / 2 && Math.abs(d.y - y) <= d.h / 2) || null;
  let focus = null;
  const plain = (d) => d && { name: d.name, type: d.type, x: d.x, y: d.y, w: d.w, h: d.h, password: !!d.password, value: d.value ?? '', ...(d.on === undefined ? {} : { on: d.on }) };
  r.uia.lookAt = async (x, y) => plain(near(x, y));
  const { find, focused } = r.uia;
  r.uia.find = async (id, names, about) => {
    if (names.includes('Address and search bar')) return screens[w.at].url ? { value: screens[w.at].url } : null;
    const box = things().find((d) => names.includes(d.name) && d.type !== TYPES.button);
    return (await find(id, names, about)) || (box ? { ...plain(box), wanted: box.name } : null);
  };
  let teaching = true;
  r.uia.focused = async (o) => (focus ? plain(focus) : teaching ? null : focused(o));
  r.uia.focusedIsPassword = async () => !!focus?.password;

  const heard = new Map(), sent = [], quit = [], pages = {}, told = [];
  const win = new Proxy({ isDestroyed: () => false }, { get: (o, k) => (k in o ? o[k] : k === 'then' ? undefined : () => {}) });
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  r.agent.apps.find = (n) => ['Google Chrome', 'Excel', 'Notepad'].map((name) => ({ name })).find((a) => a.name.toLowerCase() === String(n).toLowerCase() || (n === 'chrome' && a.name === 'Google Chrome')) || null;
  const ctx = {
    app: { getPath: () => dir }, FLOATING: {}, screen: { getCursorScreenPoint: () => ({ x: 5, y: 5 }), getDisplayNearestPoint: () => display },
    eyes: { current: () => display }, input: r.input, uia: r.uia, agent: r.agent, talk: r.talk, apps: r.agent.apps, settings: r.agent.settings,
    clip: { isSecret: async () => false }, clipboard: r.board,
    makeWindow: () => (setImmediate(() => heard.get('teach:ready')()), win), send: (_w, channel, data) => sent.push({ channel, data }), listen: (_, c, fn) => heard.set(c, fn),
    home: { page: (_n, handlers) => Object.assign(pages, handlers), tell: (_n, data) => told.push(data), open: (p) => told.push({ open: p }), window: () => null },
    wake: () => r.talk.start({ voice: false }), onSettings() {}, onQuit: (fn) => quit.push(fn),
  };
  const part = require('../src/main/parts/skills')(ctx);
  part.watch.pretend = true;
  part.watch.start = () => {}; // no worker: the test is the user
  if (now) part.teacher.now = () => now;
  t.after(() => {
    quit.forEach((fn) => fn());
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });

  let at = Date.now();
  const emit = (e) => part.watch.emit('event', { own: false, mods: [], at: (at += 700), ...e });
  const settle = () => sleep(270); // Bob looks at the front window every 220 ms
  const hands = {
    async click(label, more = {}) {
      const d = things().find((x) => x.label === label) || { x: 900, y: 450 };
      emit({ kind: 'rest', x: d.x, y: d.y });
      await sleep(5);
      emit({ kind: 'button', button: 'left', down: true, x: d.x, y: d.y, ...more });
      emit({ kind: 'button', button: 'left', down: false, x: d.x, y: d.y, ...more });
      if ([TYPES.edit, TYPES.doc].includes(d.type)) focus = d;
      else if (d.to) await sleep(5).then(() => (focus = null, w.show(d.to)));
      await settle();
    },
    async type(text) {
      for (const char of text) {
        emit({ kind: 'key', name: char === ' ' ? 'space' : char, char });
        await sleep(1);
        if (focus) focus = Object.assign(things().find((d) => d.label === focus.label) ? focus : {}, { value: (focus.value || '') + char });
      }
      await sleep(5);
    },
    async key(combo) {
      const parts = combo.split('+');
      emit({ kind: 'key', name: parts.pop(), char: '', mods: parts });
      const to = screens[w.at].on?.[combo];
      await sleep(5);
      if (combo === 'backspace' && focus) focus.value = (focus.value || '').slice(0, -1);
      if (combo === 'ctrl+v' && focus) focus.value = await r.board.readText();
      if (to) (focus = null, w.show(to));
      await settle();
    },
    focus(label) { focus = things().find((d) => d.label === label) || null; },
  };
  /** The lesson is over: from here on Bob's own hands use the same computer. */
  const over = async () => {
    await r.talk.submit('that’s it');
    teaching = false;
    focus = null;
  };
  return { ...r, w, part, pages, sent, told, hands, over, settle, things, setFocus: (d) => (focus = d) };
}

module.exports = { lesson, TYPES, sleep };
