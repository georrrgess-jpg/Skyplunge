'use strict';
// A pretend desktop with somebody at it, for the tests of what Bob notices: windows with buttons, fields and headings that they
// press and that then change, as the real ones do. See src/main/parts/notice.js.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.env.BOB_ROOT || path.join(__dirname, '..'); // the measurement also drives an earlier Bob
const { whole, sleep } = require(path.join(ROOT, 'test/whole'));

const TYPES = { button: 50000, field: 50004, link: 50005, item: 50007, box: 50002, tab: 50019 };
/** A thing in a window. */
const thing = (kind, name, x, y, more = {}) => ({ type: TYPES[kind], name, x, y, w: 80, h: 30, ...more });

/** @returns everything of whole() with `world`, which is the desktop, and `person`, who uses it */
async function desk(t, options = {}) {
  const b = await whole(t, options), { input, uia, agent, ctx } = b, asked = { outline: 0, lookAt: 0, sees: 0 };
  const world = {
    boxes: [], asked,
    /** Puts a window there; `page` is what is in it. */
    open(id, title, page = {}, { exe = 'chrome', front = true } = {}) {
      input.windows = [...input.windows.filter((w) => w.id !== id).map((w) => (front ? { ...w, front: false } : w)), { id, title, exe, front, page }];
      b.uia.moved?.();
    },
    /** Another page in the same window. */
    page(id, title, page = {}) {
      input.windows = input.windows.map((w) => (w.id === id ? { ...w, title, page } : w));
    },
    front(id) { input.windows = input.windows.map((w) => ({ ...w, front: w.id === id })); },
    close(id) {
      input.windows = input.windows.filter((w) => w.id !== id);
      world.boxes = world.boxes.filter((w) => w.id !== id);
      if (input.windows.length && !input.windows.some((w) => w.front)) input.windows[input.windows.length - 1].front = true;
    },
    /** A dialog on top of a window. */
    box(owner, id, title, page = {}) { world.boxes = [...world.boxes, { id, owner, title, page }]; },
    at: (x, y) => all().filter((r) => Math.abs(r.x - x) <= r.w / 2 && Math.abs(r.y - y) <= r.h / 2).at(-1) || null,
  };
  const front = () => input.windows.find((w) => w.front);
  const boxesOf = (id) => world.boxes.filter((w) => String(w.owner) === String(id));
  const of = (id) => input.windows.find((w) => String(w.id) === String(id)) || world.boxes.find((w) => String(w.id) === String(id));
  const all = () => { const w = front(); return w ? [...(w.page?.items || []), ...boxesOf(w.id).flatMap((x) => (x.page?.items || []).map((r) => ({ ...r, front: true })))] : []; };
  // Windows knows its windows by number and refuses the same number as text. input/index.js then says that there is nothing.
  const refused = (id) => typeof id === 'string' && /^-?\d+$/.test(id);
  Object.assign(input, {
    popupsOver: (id) => (refused(id) ? [] : boxesOf(id).map((w) => w.id)), titleOf: (id) => (!refused(id) && of(id)?.title) || '',
    frame: (id) => (refused(id) ? null : of(id)?.frame || { x: 0, y: 0, w: 1000, h: 500 }), isBox: (id) => !refused(id) && !!of(id)?.fixed,
    windowAt: (x, y) => { const w = front(), over = w && boxesOf(w.id).find((q) => (q.page.items || []).some((r) => Math.abs(r.x - x) <= r.w / 2 && Math.abs(r.y - y) <= r.h / 2)); return over?.id ?? w?.id; },
    holding: (keys) => keys.every((k) => (person.down || []).includes(k)), foregroundTitle: () => front()?.title || '',
  });
  Object.assign(uia, {
    outline: async (id) => {
      asked.outline++;
      await sleep(12); // as long as a small window takes
      const w = of(id), over = boxesOf(id);
      if (!w || refused(id)) return null;
      const list = (k) => [...(w.page?.[k] || []), ...over.flatMap((q) => (q.page?.[k] || []).map((r) => ({ ...r, front: true })))];
      return { items: list('items'), headings: list('headings'), notes: list('notes'), hwnd: id };
    },
    lookAt: async (x, y) => { asked.lookAt++; const r = world.at(x, y); return r ? { ...r, button: r.type === TYPES.button ? r.name : '' } : { name: '' }; },
    sees: async (id, names) => { asked.sees++; const w = of(id), text = JSON.stringify([w?.title, w?.page]); return names.some((n) => text.toLowerCase().includes(n.toLowerCase())); },
    address: async (id) => (of(id) ? { address: of(id).page?.address || '', hidden: false } : null), tabs: async (id) => (of(id)?.page?.tabs || []).map((name) => ({ name })),
    find: async (_id, names) => { const r = all().find((q) => names.includes(q.name)); return r ? { ...r, wanted: r.name } : null; },
    focusedIsPassword: async () => !!person.focus?.password, focused: async () => person.focus || { name: '', type: 0 },
  });
  // His own click does what a real one does.
  const { click } = input;
  input.click = async (x, y, ...rest) => {
    await click(x, y, ...rest);
    world.at(x, y)?.does?.('bob');
  };
  const press = (x, y, button = true) => {
    input.idle = 0;
    input.emit('user', { x, y, pressed: true, button });
    setTimeout(() => (input.idle = 1e6), 30);
  };
  const person = {
    pressed: [], focus: null, down: [],
    /** Presses a thing by its name; what it does happens a moment later, as in a real window. */
    async click(name, { takes = 60 } = {}) {
      const r = all().find((q) => q.name === name);
      if (!r) throw Error(`there is no ${name}`);
      person.pressed.push(name);
      press(r.x, r.y);
      if (r.does) setTimeout(() => r.does('person'), takes);
    },
    at: (x, y) => press(x, y),
    async key(keys, does, { takes = 60 } = {}) {
      person.down = keys;
      press(0, 0, false);
      if (does) setTimeout(does, takes);
      await sleep(25);
      person.down = [];
    },
  };
  const file = path.join(ROOT, 'src/main/parts/notice.js');
  const notice = !options.blind && fs.existsSync(file) ? require(file)(ctx, { make: null, ...options.notice }) : null;
  if (notice) ctx.parts.notice = notice;
  t.after(() => b.quit());
  const until = async (is, most = 4000) => {
    for (const end = Date.now() + most; Date.now() < end; await sleep(5)) if (is()) return true;
    return false;
  };
  return { ...b, world, person, notice, until };
}

/** Until he has started up: right after that he makes his phrases ready (tasks/skill.js, warm), which holds everything up and is no part of what is measured. */
async function started(most = 10e3) {
  for (let calm = 0, end = Date.now() + most; calm < 25 && Date.now() < end;) {
    const from = Date.now();
    await sleep(10);
    calm = Date.now() - from < 30 ? calm + 1 : 0;
  }
}

module.exports = { desk, thing, sleep, started };
