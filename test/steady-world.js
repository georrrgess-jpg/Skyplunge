'use strict';
// A pretend desktop for longer tasks: programs and pages with boxes, lists and buttons that react in the time real ones take,
// and on which things go wrong. A page is slow, a box comes up, a button is elsewhere, a site has logged them out, a search
// finds nothing. The picture that Bob gets is drawn from what is there, so what has changed in it is what really changed.
// steady-tasks.js has the tasks, steady-model.js the model that works them, and steady-bench.js measures.
const { sleep } = require('./rig');
const { Outline } = require('../src/main/outline');
const { LOOK } = require('../src/main/sight');

const WIDE = 1920, HIGH = 1080, K = WIDE / LOOK.w; // the monitor, and how many of its dots are one of the small copy
const BARS = 100, FOOT = 40; // what a browser has above the page and below it
const TYPES = { button: 50000, check: 50002, list: 50003, field: 50004, link: 50005, row: 50007, menu: 50011, radio: 50013, tab: 50019 };
const FIELDS = new Set(['field', 'list', 'check', 'radio']);
const TIMES = { local: 90, page: 700, outline: 45, text: 60, sees: 35, focus: 6, act: 40, glide: 170 }; // ms

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

// On a bad day (`day` 1, 2 …) things go wrong at other places as well: a press or an entry that isn't taken the first time, pages
// that take several times as long, a box that nobody asked for. The same things at the same places for whoever does the task.
const TROUBLE = { dead: 0.04, dropped: 0.03, slow: 0.12, stray: 0.05 };
const STRAY = { box: true, title: 'Message', text: 'Stay up to date\nMay we show you news from time to time?', items: [['button', 'Allow', {}], ['button', 'No thanks', { does: (d) => d.back() }]] };

/**
 * @param r a rig  @param day which of the days it is, 0 for the plain one  @param task { start, screens: { name: (d) => ({ title, exe, id, url, text, items: [[kind, name, more]], box }) }, state }
 *   `more`: does(d) what a press leads to, choices of a list, grey: true, y: a place of its own, away: true for what is further down
 */
function desktop(r, task, { day = 0 } = {}) {
  const d = {
    s: structuredClone(task.state || {}), // what the programs keep
    at: '', top: '', values: {}, focus: null, open: null, went: [], acts: [], twice: [], loading: null, slid: 0, version: 0, asked: { outline: 0, text: 0 }, user: { signedIn: 0 }, all: false,
    snaps: new Map(), born: Date.now(),
  };
  const times = new Map();
  /** Whether this goes wrong now. Each thing has its own fate the first time, and is fine from then on. */
  const fate = (what, where) => {
    const n = (times.get(what + where) || 0) + 1;
    times.set(what + where, n);
    return !!day && n === 1 && (hash(`${day}|${task.name}|${what}|${where}`) % 9973) / 9973 < TROUBLE[what];
  };
  const page = (name) => (name === 'stray' ? { ...STRAY } : { exe: 'chrome', id: 1, text: '', items: [], ...task.screens[name](d) });
  const now = () => page(d.at), over = () => (d.top ? page(d.top) : null);
  const key = (name, where = d.top || d.at) => `${where}/${name}`;
  d.value = (name, where) => d.values[key(name, where)] ?? '';
  const isWeb = (p) => /^(?:chrome|msedge)$/.test(p.exe);

  /** Where everything stands: boxes below each other, rows and links in a list, buttons in lines under that. */
  function spots() {
    const lay = (p, front, box) => {
      let y = (box ? box.y + 60 : isWeb(p) ? BARS + 90 : 130) - (front ? 0 : d.slid), n = 0;
      const left = box ? box.x + 260 : 700, out = [];
      for (const [kind, name, more = {}] of p.items) {
        const block = FIELDS.has(kind) || kind === 'row' || kind === 'link';
        const x = more.x ?? (block ? left : left - 200 + (n % 5) * 190);
        if (block) y += 46;
        else if (n % 5 === 0) y += 60;
        n = block ? 0 : n + 1;
        const v = d.value(name, front ? d.top : d.at);
        out.push({
          type: TYPES[kind], kind, name, x, y: more.y ?? y, w: kind === 'button' || kind === 'menu' || kind === 'tab' ? 160 : kind === 'check' || kind === 'radio' ? 26 : 420, h: 30, more, where: front ? d.top : d.at,
          ...(kind === 'field' || kind === 'list' ? { value: String(v) } : {}), ...(kind === 'check' ? { toggle: v ? 1 : 0 } : {}), ...(kind === 'radio' ? { selected: !!v } : {}), ...(more.grey ? { off: true } : {}), ...(front ? { front: 1 } : {}),
        });
      }
      return out;
    };
    const p = now(), o = over(), box = o && { x: 560, y: 260 };
    const all = [...lay(p, false), ...(o ? lay(o, true, box) : [])];
    if (d.open) all.push(...d.open.more.choices.map((name, i) => ({ type: 50007, kind: 'choice', name, x: d.open.x, y: d.open.y + 34 * (i + 1), w: 420, h: 30, front: 1, of: d.open })));
    return all;
  }
  const seen = (i) => i.y > (isWeb(now()) && !i.front ? BARS : 30) && i.y < HIGH - FOOT;
  const words = () => {
    const p = now(), o = over();
    return [p.title, p.text, ...spots().filter((i) => !i.front).map((i) => `${i.name}${i.value ? `: ${i.value}` : ''}`), o?.text || '', ...spots().filter((i) => i.front).map((i) => i.name)].filter(Boolean).join('\n');
  };
  d.words = words;

  // --- the picture ---------------------------------------------------------------------------------------------------
  function draw() {
    const out = new Uint8Array(LOOK.w * LOOK.h).fill(214), p = now(), o = over();
    const fill = (x, y, w, h, of) => {
      const seed = hash(of), x0 = Math.max(0, Math.round(x / K)), y0 = Math.max(0, Math.round(y / K)), x1 = Math.min(LOOK.w, Math.round((x + w) / K)), y1 = Math.min(LOOK.h, Math.round((y + h) / K));
      for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) out[v * LOOK.w + u] = 30 + ((seed ^ Math.imul((u - x0) * 7 + (v - y0) * 131 + 1, 2654435761)) >>> 24) * 0.7;
    };
    if (isWeb(p)) fill(10, 8, 240, 26, p.title);
    fill(60, 60, 380, 26, p.url || p.exe);
    // The banner and the pictures of a site are the same on all its pages, and other ones on the next site.
    if (isWeb(p)) for (const [i, [x, y, w, h]] of [[20, 105, 1880, 50], [30, 190, 360, 520], [1240, 640, 640, 380]].entries()) fill(x, y - d.slid, w, h, `${(p.url || p.title).split('/')[0]} ${i}`);
    // Its words, a line at a time, so that one more line changes only its place.
    p.text.split('\n').slice(0, 60).forEach((l, i) => l && fill(1180, (isWeb(p) ? BARS + 20 : 60) + i * 26 - d.slid, Math.min(700, l.length * 9), 18, l));
    if (o) {
      for (let v = 230 / K; v < 800 / K; v++) for (let u = 520 / K; u < 1360 / K; u++) out[Math.floor(v) * LOOK.w + Math.floor(u)] = 245;
      o.text.split('\n').forEach((l, i) => l && fill(560, 270 + i * 24, Math.min(700, l.length * 9), 18, l));
    }
    for (const i of spots()) if (seen(i)) fill(i.x - i.w / 2, i.y - i.h / 2, i.w, i.h, `${i.name}|${i.value || ''}|${i.toggle ?? ''}|${i.selected ?? ''}|${i.off || ''}`);
    if (d.loading) fill(14, 10, 20, 20, `wheel ${Math.floor(Date.now() / 90) % 8}`); // it turns in the tab
    return out;
  }
  const small = (look) => { // 96 x 54 with four numbers each, for still.js
    const out = new Uint8ClampedArray(96 * 54 * 4);
    for (let y = 0; y < 54; y++) for (let x = 0; x < 96; x++) out.fill(look[(y * 4 + 1) * LOOK.w + x * 4 + 1], (y * 96 + x) * 4, (y * 96 + x) * 4 + 3);
    return out;
  };

  // --- what happens ----------------------------------------------------------------------------------------------------
  d.act = (what, idle = false) => (d.acts.push(what), idle && d.twice.push(what));
  d.show = (name, ...rest) => {
    if (!task.screens[name] && name !== 'stray') throw new Error(`no screen called ${name}`);
    if (page(name).box) d.top = name;
    else [d.at, d.top, d.slid] = [name, '', 0];
    Object.assign(d, { focus: null, open: null, loading: null });
    d.went.push(name);
    d.version++;
    windows();
    task.shown?.(d, name, ...rest);
    if (!d.top && isWeb(now()) && d.went.length > 1 && fate('stray', name)) setTimeout(() => d.at === name && !d.top && d.show('stray'), 600);
  };
  d.back = () => d.close();
  d.close = () => ((d.top = ''), (d.focus = d.open = null), d.version++, windows());
  /** Leads to another page, which takes its time. The old one stands still until then. */
  d.go = (name, ms = TIMES.page) => {
    const mine = (d.loading = { name });
    const slow = fate('slow', name) ? 4000 + (hash(`${day}${name}`) % 7000) : 0;
    setTimeout(() => d.loading === mine && d.show(name), Math.max(slow, task.slow?.(name, d) || ms));
  };
  const windows = () => {
    const p = now();
    d.others = { ...(d.others || {}), [p.id]: { id: p.id, title: isWeb(p) ? `${p.title} - Google Chrome` : p.title, exe: p.exe, at: d.at } };
    r.input.windows = Object.values(d.others).map((w) => ({ ...w, front: w.id === p.id }));
    r.input.title = r.input.windows.find((w) => w.front).title;
  };
  const press = async (i) => {
    if (i.off) return;
    if (i.kind === 'choice') {
      const { of } = i;
      d.act(`set ${key(of.name, of.where)}=${i.name}`, d.values[key(of.name, of.where)] === i.name);
      d.values[key(of.name, of.where)] = i.name;
      d.open = null;
      return void of.more.does?.(d);
    }
    d.open = null;
    if (i.kind === 'field') return void (d.focus = i);
    if (i.kind === 'list') return void ((d.focus = i), setTimeout(() => (d.open = i), TIMES.local));
    if (i.kind === 'check') {
      d.act(`tick ${key(i.name, i.where)}`);
      d.values[key(i.name, i.where)] = !d.values[key(i.name, i.where)];
      return void i.more.does?.(d);
    }
    if (i.kind === 'radio') {
      d.act(`choose ${key(i.name, i.where)}`, !!d.values[key(i.name, i.where)]);
      for (const other of spots()) if (other.kind === 'radio' && other.more.group === i.more.group) d.values[key(other.name, other.where)] = false;
      d.values[key(i.name, i.where)] = true;
      return void i.more.does?.(d);
    }
    if (fate('dead', key(i.name, i.where))) return void d.act(`dead press ${key(i.name, i.where)}`);
    const once = i.more.once?.(d); // whether that has been done already
    d.act(`press ${key(i.name, i.where)}`, !!once);
    setTimeout(() => i.more.does?.(d), i.more.ms ?? TIMES.local);
  };
  const put = (i, text) => {
    const k = key(i.name, i.where);
    if (fate('dropped', k)) return d.act(`dropped ${k}`), false;
    d.act(`set ${k}=${text}`, String(d.values[k] ?? '') === text && text !== '');
    d.values[k] = text;
    i.more.does?.(d);
    return true;
  };
  Object.assign(d, { press, spots, now, over, key });

  // --- the hands -----------------------------------------------------------------------------------------------------------
  const { input, uia, screen } = r;
  Object.assign(input, {
    injectedAt: 0, mark: () => (input.injectedAt = Date.now()), userIdleFor: () => input.idle,
    area: () => ({ x: 0, y: 0, w: WIDE, h: HIGH }), windowInfo: () => ({ x: 0, y: 0, width: WIDE, height: HIGH, scale: 1 }),
    popupsOver: () => (d.top ? [90] : []), titleOf: (id) => (id === 90 ? over()?.title || '' : Object.values(d.others).find((w) => w.id === id)?.title || ''),
    glide: async () => sleep(TIMES.glide),
    focusWindow: (id) => {
      const w = d.others[id];
      if (!w || String(now().id) === String(id)) return;
      d.show(w.at);
    },
    click: async (x, y, { sure, count = 1 } = {}) => {
      await sleep(30);
      await sure?.();
      input.mark();
      const hit = spots().filter((i) => seen(i) && Math.abs(i.x - x) <= i.w / 2 && Math.abs(i.y - y) <= i.h / 2).at(-1);
      input.emit('click', { x, y });
      if (hit && !(d.top && !hit.front)) await press(hit, count);
      else d.open = null;
    },
    scroll: async (_x, _y, n) => {
      input.mark();
      const most = Math.max(0, ...spots().filter((i) => !i.front).map((i) => i.y + d.slid)) - HIGH + 200, was = d.slid;
      d.slid = Math.max(0, Math.min(Math.max(0, most), d.slid + n * 100));
      d.act('scroll', d.slid === was);
      await sleep(40);
    },
    type: async (text) => {
      await sleep(8 + text.length * 2);
      input.mark();
      if (d.goTo) return void (d.goTo = text);
      const enter = /\n$/.test(text), said = text.replace(/\n$/, '');
      if (d.focus && said) {
        const k = key(d.focus.name, d.focus.where), next = d.all ? said : String(d.values[k] ?? '') + said;
        d.act(`set ${k}=${next}`, d.values[k] === next || (d.all && d.was === said));
        d.values[k] = next;
        d.focus.more.does?.(d);
      } else if (said) d.act(`type ${said.slice(0, 30)}`), now().types?.(d, said);
      d.all = false;
      if (enter) await enterKey();
    },
    combo: async (keys) => {
      await sleep(14);
      input.mark();
      const k = keys.join('+');
      if (d.goTo && k === 'enter') return void (d.act(`cell ${(d.cell = d.goTo)}`), (d.goTo = ''));
      if (k === 'ctrl+a') return void ((d.all = true), d.focus && (d.was = String(d.values[key(d.focus.name, d.focus.where)] ?? '')));
      if (k === 'delete' && d.all && d.focus) return void ((d.values[key(d.focus.name, d.focus.where)] = ''), (d.all = false));
      if (k === 'enter') return enterKey();
      if (k === 'esc' && d.open) return void (d.open = null);
      if (k === 'ctrl+v') {
        const text = await r.agent.clip.clipboard?.readText?.().catch(() => '');
        if (d.focus) return void put({ ...d.focus }, d.all ? text : `${d.value(d.focus.name, d.focus.where)}${text}`), (d.all = false);
        d.act(`paste ${String(text).slice(0, 30)}`);
        return void (over() || now()).pastes?.(d, String(text ?? ''));
      }
      const act = (over() || now()).keys?.[k];
      d.act(`key ${k}`);
      if (act) setTimeout(() => act(d), TIMES.local);
    },
  });
  const enterKey = async () => {
    d.act('key enter');
    const act = d.focus?.more.enter || (over() || now()).keys?.enter;
    if (act) setTimeout(() => act(d), TIMES.local);
  };

  // --- what Windows tells ------------------------------------------------------------------------------------------------------
  const raw = () => spots().filter(seen).map(({ more, kind, where, of, ...i }) => ({ ...i, ...(d.focus && i.name === d.focus.name && i.type === d.focus.type ? { focused: true } : {}) }));
  const told = (i) => i && { ...i, wanted: i.name, more: undefined, ...(i.toggle !== undefined ? { on: i.toggle === 1 } : i.selected !== undefined ? { on: i.selected } : {}), ...(seen(i) ? {} : { away: true }) };
  const match = (names, { exact = false, types = null } = {}) => {
    const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), all = spots().filter((i) => !i.off && (!types || types.has(i.type)));
    for (const n of names) {
      const some = all.filter((i) => plain(i.name) === plain(n)), more = some.length || exact ? some : all.filter((i) => ` ${plain(i.name)} `.includes(` ${plain(n)} `));
      if (more.length === 1) return { ...told(more[0]), wanted: n };
      if (more.length > 1) return { many: more.length, wanted: n };
    }
    return null;
  };
  const notes = () => [...now().text.split('\n').slice(0, 40).map((name, i) => ({ type: 50020, name, x: 1400, y: BARS + 30 + i * 26, w: 600, h: 18 })), ...(over()?.text.split('\n') || []).map((name, i) => ({ type: 50020, name, x: 900, y: 280 + i * 24, w: 600, h: 18, front: 1 }))].filter((n) => n.name);
  Object.assign(uia, {
    quiet: true,
    outline: async (hwnd) => {
      d.asked.outline++;
      const at = Date.now();
      await sleep(TIMES.outline);
      const o = new Outline([...raw(), ...notes()], { hwnd, at, box: { x: 0, y: 0, width: WIDE, height: HIGH, scale: 1 } });
      return (uia.seen = o);
    },
    level: async () => spots().map(told),
    surroundings: async (hwnd) => Object.assign(new Outline([...raw(), ...notes()], { hwnd, max: 1200 }), { wide: true }),
    find: async (_h, names, how) => (await sleep(TIMES.sees), match(names, how)),
    sees: async (_h, names) => (await sleep(TIMES.sees), names.some((n) => words().toLowerCase().includes(n.toLowerCase()))),
    text: async () => (d.asked.text++, await sleep(TIMES.text), words()),
    focused: async () => (await sleep(TIMES.focus), d.focus ? { name: d.focus.name, type: d.focus.type, x: d.focus.x, y: d.focus.y, w: d.focus.w, h: d.focus.h, value: String(d.values[key(d.focus.name, d.focus.where)] ?? '') } : { name: 'page', type: 50030, w: 1000, h: 800, x: 900, y: 500, value: '' }),
    focusedName: async () => d.focus?.name || '',
    nameAt: async (x, y) => at(x, y)?.name || '',
    at: async (x, y) => (await sleep(4), told(at(x, y)) || { name: 'page', type: 50030, x: 900, y: 500, w: 1800, h: 900 }),
    lookAt: async (x, y, hit) => {
      await sleep(4);
      const i = at(x, y);
      return i ? { ...told(i), button: i.type === TYPES.button ? i.name : '', mine: !!hit && i.name === hit.name && i.type === hit.type } : { name: 'page', type: 50030, x: 900, y: 500, w: 1800, h: 900, mine: false };
    },
    canPress: () => false,
    act: async (_h, hit, how) => {
      await sleep(TIMES.act);
      const i = spots().find((x) => x.name === hit.name && x.type === hit.type);
      if (!i || (d.top && !i.front)) return ''; // a window under a box takes nothing
      if (how === 'scroll') return (d.slid = Math.max(0, d.slid + i.y - 540)), how;
      if (how === 'focus') return (d.focus = i), how;
      await press(i);
      return how;
    },
    setIn: async (_h, hit, text) => {
      await sleep(TIMES.act);
      const i = spots().find((x) => x.name === hit.name && x.type === hit.type && !x.off);
      if (!i || (d.top && !i.front) || i.kind !== 'field' || i.more.stubborn) return { needsMouse: true };
      input.mark();
      const was = String(d.values[key(i.name, i.where)] ?? '');
      return put(i, text) ? { quiet: true, was } : { needsMouse: true, was, value: was }; // it reads back what is there
    },
  });
  const at = (x, y) => spots().filter((i) => seen(i) && Math.abs(i.x - x) <= i.w / 2 && Math.abs(i.y - y) <= i.h / 2 && !(d.top && !i.front)).at(-1);

  // --- the camera ------------------------------------------------------------------------------------------------------------------
  let still = null, n = 0;
  d.ready = import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../src/renderer/still.js')).href).then(({ Still }) => {
    still = new Still({ copy: () => small(draw()) });
  });
  const W = 1280, H = 720;
  Object.assign(screen, {
    grab: async () => {
      await sleep(40);
      const look = draw(), id = ++n;
      d.snaps.set(id, d.snap());
      return { w: W, h: H, bounds: { x: 0, y: 0, width: WIDE, height: HIGH }, screens: 1, index: 1, displayId: 1, frame: id, look, plain: look, dataUrl: `img:${W}:${H}:${id}` };
    },
    look: async () => draw(),
    part: async (shot, p) => `img:${p.w + 34}:${p.h + 18}:${shot.frame}`,
    settle: (how) => still.settle(how), mark: () => still.mark(), watch: () => void still.watch(),
    crop: async (shot) => `img:960:640:${shot.frame}`,
    toPhysical: (_s, x, y) => ({ x: (x * WIDE) / W, y: (y * HIGH) / H }),
  });
  d.last = () => n;
  /** How it all stands, as whoever sees the picture knows it. */
  d.snap = () => ({ at: d.at, top: d.top, loading: !!d.loading, text: now().text, over: over()?.text || '', names: spots().filter(seen).map((i) => i.name), grey: spots().filter((i) => i.off).map((i) => i.name), values: { ...d.values }, s: structuredClone(d.s) });

  r.agent.openUrl = async (u) => {
    const p = now(), hit = Object.keys(task.screens).find((k) => { const { url } = page(k); return url && u.includes(url); });
    d.act(`open ${u}`, !!p.url && u === d.opened && u.includes(p.url) && !d.loading && !p.broken);
    d.opened = u;
    if (!hit) throw new Error(`nothing at ${u}`);
    d.go(task.opens?.(d, hit, u) || hit);
  };
  r.agent.browsers.launch = async () => null;
  // The box of a sheet that goes to a cell opens, unless something is in the way.
  r.agent.openBox = async () => {
    await sleep(500);
    if (d.top || !now().pastes) throw new Error('the box to type in did not open');
    d.goTo = ' ';
    return () => {};
  };
  r.agent.apps.find = (name) => (task.apps?.[name.toLowerCase()] ? { name } : null);
  r.agent.apps.launch = async ({ name }) => {
    const to = task.apps[name.toLowerCase()];
    d.act(`launch ${name}`, now().exe === page(to).exe);
    setTimeout(() => d.show(to), 1100);
  };
  d.show(task.start);
  d.acts.length = 0;
  return d;
}

module.exports = { desktop, TIMES, sleep };
