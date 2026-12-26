'use strict';
// A pretend PC in made-up time, and models that work on it: a good one, a lazy one and one that errs now and then.
// For test/tasks-bench.js. All of Bob is the real code; what the screens show, how long a page takes, and what a
// model would write next is made up here. No second is really waited for, so hundreds of jobs end within a minute.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { mock } = require('node:test');
const { Server, textTokens } = require('./cost-bench'); // before the time is made up: it holds on to the clock

// What is assumed of the rest of the world, as in speed-bench.js.
const THINKS = 900, LINE = 60, CLOSES = 250, UPLOAD = 1500, FULL = 240e3; // ms until the first line, for each more, until the reply is closed; bytes a ms; letters of a picture
const PICTURE = 45, PRESS = 90, KEY = 24, FIND = 25, NAME = 15, FADE = 120, AGREES = 700; // ms
const SHOT = { w: 1280, h: 720 }, GREY = [384, 216], SMALL = [96, 54], STEP = 10;
const BUTTON = 50000, LINK = 50005, EDIT = 50004;

const tick = () => new Promise((r) => setImmediate(r));
const busy = () => process.getActiveResourcesInfo().some((k) => /^FSReq/.test(k)); // a real file is being read: made-up time waits for that
const real = Date.now.bind(Date);

/** Lets made-up time pass until `over()`; false when that takes too long. */
async function pass(over, most = 240e3) {
  for (let ms = 0; ms < most; ms += STEP) {
    const since = real();
    for (let i = 0; i < 4 || (busy() && real() - since < 2e3); i++) await tick();
    if (over()) return true;
    mock.timers.tick(STEP);
  }
  return false;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The PC. A screen is { title, exe, url, app, text, links, buttons, fields, focus, keys, enter, box, over, ms, hidden }:
 *   buttons and keys lead to another screen by its name, or are a function of the PC; `box` lies on top of the screen before it;
 *   `over` is what comes up on top of it uninvited, once; `hidden` is what nobody can know beforehand, so it has to be seen first.
 */
function machine(r, task, still) {
  const { screens } = task, dots = new Uint8Array(GREY[0] * GREY[1]).fill(120);
  const d = { at: '', top: '', values: {}, marks: [], went: [], used: new Set(), over: new Set(), focus: null, id: 1, waits: 0, commands: 0, home: os.homedir() };
  let paints = [], early = null, shade = 0;
  const screen = (name = d.top || d.at) => screens[name];
  /** Part of the picture changes, fading in as windows do. */
  const paint = ([x, y, w, h]) => paints.push({ at: Date.now(), x, y, w, h, shade: (shade = (shade + 47) % 150) });
  const draw = () => {
    paints = paints.filter((p) => {
      const t = Math.min(1, (Date.now() - p.at + STEP) / FADE), k = Math.floor(t * 4) / 4;
      for (let j = Math.floor(p.y * GREY[1]); j < Math.min(GREY[1], (p.y + p.h) * GREY[1]); j++) for (let i = Math.floor(p.x * GREY[0]); i < Math.min(GREY[0], (p.x + p.w) * GREY[0]); i++) dots[j * GREY[0] + i] = 20 + ((p.shade + Math.floor(k * 60) + (i >> 3) * 7 + (j >> 3) * 13) % 210);
      return t < 1;
    });
    const wheel = Date.now() < d.fetching ? 40 + (Math.floor(Date.now() / 60) % 4) * 50 : 120; // in the tab, as long as a page is on its way
    for (let j = 5; j < 8; j++) for (let i = 9; i < 12; i++) dots[j * GREY[0] + i] = wheel;
    return dots;
  };
  const copy = () => {
    const from = draw(), out = new Uint8ClampedArray(SMALL[0] * SMALL[1] * 4), k = GREY[0] / SMALL[0];
    for (let c = 0; c < SMALL[0] * SMALL[1]; c++) {
      const v = from[Math.floor(c / SMALL[0]) * k * GREY[0] + (c % SMALL[0]) * k];
      out[c * 4] = out[c * 4 + 1] = out[c * 4 + 2] = v;
    }
    return out;
  };
  const eyes = new still.Still({ copy, now: () => Date.now() }), look = () => draw().slice();
  const spots = () => {
    const s = screen(), buttons = Object.keys(s.buttons || {});
    return [
      ...buttons.map((name, i) => ({ type: s.links ? LINK : BUTTON, name, x: 120 + (i % 6) * 190, y: (s.box ? 520 : 120) + Math.floor(i / 6) * 50, w: 150, h: 30 })),
      ...(s.fields || []).map((name, i) => ({ type: EDIT, name, x: 400, y: 330 + i * 40, w: 260, h: 28, value: d.values[name] || '', ...(d.focus === name ? { focused: true } : {}) })),
    ].map((i) => (s.box ? { ...i, front: 1 } : i));
  };
  const words = () => [screens[d.at].title, d.top ? screen().text || '' : '', screens[d.at].text || '', ...spots().map((s) => s.name)].join('\n');
  d.words = words;
  d.spots = spots;
  d.screen = screen;
  d.put = (name) => {
    const s = screens[name];
    if (!s) throw new Error(`no screen called ${name}`);
    if (s.box) d.top = name;
    else {
      if (s.exe !== screens[d.at]?.exe) d.id++;
      [d.at, d.top] = [name, ''];
    }
    d.went.push(name);
    d.focus = s.focus || null;
    if (s.over && !d.over.has(name)) d.over.add(name), (d.top = s.over), (d.focus = null);
    const { title, exe = 'chrome' } = screens[d.at];
    r.input.windows = [{ id: d.id, title, exe, front: true }];
    r.input.title = title;
    s.box ? paint([0.3, 0.25, 0.4, 0.5]) : paint([0, 0, 1, 1]);
  };
  d.close = () => ((d.top = ''), paint([0.3, 0.25, 0.4, 0.5]));
  d.mark = (what, rect = [0.3, 0.4, 0.35, 0.06]) => (d.marks.push(what), rect && paint(rect));
  const go = (to) => {
    if (typeof to === 'function') return void to(d);
    if (!to) return;
    const page = !!screens[to] && !screens[to].exe && !screens[to].box, ms = screens[to]?.ms ?? (page ? 450 : 90);
    if (page) d.fetching = Date.now() + ms;
    setTimeout(() => d.put(to), ms);
  };
  const act = (name, to) => {
    if (to === undefined) return;
    d.used.add(`${d.top || d.at}: ${name}`);
    go(to);
  };
  const sent = () => ((r.input.injectedAt = Date.now()), (r.uia.seen = null));

  const { screen: eyesOf, input, uia, agent } = r;
  Object.assign(eyesOf, {
    async grab() {
      const was = early, now = look(), shot = { ...SHOT, screens: 1, index: 1, displayId: 1, bounds: { x: 0, y: 0, width: SHOT.w, height: SHOT.h }, frame: 1, dataUrl: `img:${SHOT.w}:${SHOT.h}:${Date.now()}:${d.shots = (d.shots || 0) + 1}` };
      early = null;
      if (was && eyes.alike(was.look, now, GREY[0])) return await was.done, { ...shot, look: was.look, plain: was.look, ready: true };
      await sleep(PICTURE);
      return { ...shot, look: now, plain: now };
    },
    settle: async ({ ready, ...how }) => {
      const from = Date.now();
      early = null;
      await eyes.settle({ ...how, soon: ready ? (left) => (left < 0 ? (early = null) : !early && left <= 60 && (early = { look: look(), done: sleep(PICTURE) })) : null });
      d.waits += Date.now() - from;
    },
    look: async () => (await sleep(2), look()),
    part: async (_s, p) => (await sleep(PICTURE / 3), `img:${p.w}:${p.h}:${Date.now()}:${d.shots++}`),
    mark: () => eyes.mark(), watch: () => void eyes.watch(), prepare: () => {},
    toPhysical: (_s, x, y) => ({ x, y }),
  });
  for (const k of ['find', 'sees', 'text', 'focused', 'nameAt', 'focusedName', 'focusedIsPassword', 'tabs']) delete uia[k];
  const { Outline } = require(path.join(d.root = task.root, 'src/main/outline.js'));
  const box = { x: 0, y: 0, width: SHOT.w, height: SHOT.h, scale: 1 };
  const under = (x, y) => spots().find((s) => Math.abs(s.x - x) <= s.w / 2 && Math.abs(s.y - y) <= s.h / 2);
  Object.assign(uia, {
    seen: null,
    outline: async (hwnd) => (uia.seen && String(uia.seen.hwnd) === String(hwnd) && uia.seen.at > (input.injectedAt || 0) && Date.now() - uia.seen.at < 1000 ? uia.seen : (await sleep(FIND), (uia.seen = new Outline([...spots(), ...(d.top && screen().text ? [{ type: 50020, name: screen().text, x: 640, y: 300, w: 400, h: 40, front: 1 }] : [])], { hwnd, box, browser: false })))),
    find: async () => (await sleep(FIND), null),
    sees: async (_w, names) => (await sleep(FIND), names.some((n) => words().toLowerCase().includes(n.toLowerCase()))),
    text: async () => (await sleep(FIND), words()),
    at: async (x, y) => (await sleep(NAME), under(x, y) || { name: '', type: 50033 }),
    nameAt: async (x, y) => (await sleep(NAME), under(x, y)?.name || ''),
    focused: async () => (d.focus ? { ...(spots().find((s) => s.name === d.focus) || { name: d.focus, type: EDIT, x: 400, y: 300, w: 600, h: 300 }), value: d.values[d.focus] || '' } : { name: 'page', type: 50030, x: 640, y: 360, w: 1280, h: 720 }),
    focusedName: async () => '', focusedIsPassword: async () => /password/i.test(d.focus || ''),
    tabs: async () => [],
  });
  input.windowInfo = () => ({ ...box, y: 0 });
  input.area = () => ({ x: 0, y: 0, w: SHOT.w, h: SHOT.h });
  input.foregroundTitle = () => screens[d.at].title;
  input.click = async (x, y) => {
    await sleep(PRESS);
    sent();
    const hit = under(x, y);
    d.clicks = (d.clicks || 0) + 1;
    if (!hit) return;
    if (hit.type === EDIT) return void ((d.focus = hit.name), paint([(hit.x - hit.w / 2) / SHOT.w, (hit.y - hit.h / 2) / SHOT.h, hit.w / SHOT.w, hit.h / SHOT.h]));
    act(hit.name, screen().buttons[hit.name]);
  };
  const enter = () => act('enter', screen().keys?.enter ?? (screen().enter && d.focus ? screen().enter : undefined));
  const write = (text) => {
    if (!text) return;
    if (d.focus) (d.values[d.focus] = (d.all ? '' : d.values[d.focus] || '') + text), (d.all = false);
    else d.marks.push(`typed ${text}`);
    const box = spots().find((x) => x.name === d.focus);
    paint(box ? [(box.x - box.w / 2) / SHOT.w, (box.y - box.h / 2) / SHOT.h, box.w / SHOT.w, box.h / SHOT.h] : [0.3, 0.4, 0.35, 0.06]);
  };
  input.type = async (s) => {
    await sleep(KEY);
    sent();
    write(s.replace(/\n$/, ''));
    if (/\n$/.test(s)) enter();
  };
  const { combo } = input;
  input.combo = async (k) => {
    await sleep(KEY);
    await combo(k);
    sent();
    const keys = k.join('+');
    if (keys === 'ctrl+a') d.all = true;
    else if (keys === 'delete' && d.all && d.focus) d.values[d.focus] = '';
    else if (keys === 'ctrl+v') write(r.pasted.at(-1)?.['text/plain'] || '');
    else if (keys === 'enter') enter();
    else act(keys, screen().keys?.[keys]);
  };
  input.closeWindow = () => (r.input.windows = [], d.marks.push('closed'), setTimeout(() => d.put('desk'), 60));
  const reach = async (key, what) => {
    const hit = Object.entries(screens).find(([, s]) => [s[key]].flat().some((u) => u && what.toLowerCase().includes(u.toLowerCase())));
    if (!hit && key === 'url') throw new Error(`nothing at ${what}`);
    if (hit) d.used.add(`open ${what}`), sent(), go(hit[0]);
    return hit;
  };
  agent.openUrl = (u) => reach('url', u);
  agent.browsers.launch = async () => null;
  const programs = () => Object.values(screens).flatMap((s) => (s.app ? [s.app].flat() : []));
  r.apps.list = [...programs(), 'Calculator', 'Paint', 'Notepad', 'Spotify', 'Excel', 'Word', 'Outlook', 'Zoom'].filter((n, i, all) => all.indexOf(n) === i).map((name) => ({ name }));
  r.apps.find = require(path.join(task.root, 'src/main/apps')).Apps.prototype.find;
  r.apps.search = require(path.join(task.root, 'src/main/apps')).Apps.prototype.search;
  r.apps.launch = async (a) => (await sleep(60), reach('app', a.name));
  r.files.find = async (n) => (task.files || []).filter((f) => n.toLowerCase().split(/\s+/).every((w) => f.name.toLowerCase().includes(w))).map((f) => ({ file: `/home/me/Documents/${f.name}`, score: 1, time: 1.7e12, to: f.to }));
  r.files.open = async (f) => go((task.files || []).find((x) => f.endsWith(x.name)).to);
  d.put(task.start || 'desk');
  d.went.length = 0;
  return d;
}

// --- the models ------------------------------------------------------------------------------------
const NAMES = { Next: 'Continue', Save: 'Store', Send: 'Submit', Search: 'Find it', Export: 'Download', Print: 'Start printing', Install: 'Set up', Apply: 'Confirm' };
const opOf = (line) => line.trim().split(/\s/)[0];
const argOf = (line) => line.trim().slice(opOf(line).length).trim();

/** Where a line leads, as far as somebody can know who has the PC in front of them. */
function leads(d, task, at, line) {
  const s = task.screens[at], op = opOf(line), arg = argOf(line);
  let to;
  if (op === 'press') to = s.buttons?.[Object.keys(s.buttons || {}).find((b) => arg.split(' | ').some((n) => b.toLowerCase() === n.toLowerCase()))];
  if (op === 'key') to = arg === 'enter' ? s.keys?.enter ?? s.enter : s.keys?.[arg];
  if (op === 'type' && /\\n$/.test(arg)) to = s.keys?.enter ?? s.enter;
  if (op === 'open') to = Object.entries(task.screens).find(([, x]) => x.app?.toLowerCase() === arg.toLowerCase() || [x.url].flat().some((u) => u && arg.toLowerCase().includes(u.toLowerCase())))?.[0];
  if (op === 'file') to = (task.files || []).find((f) => arg.toLowerCase().split(/\s+/).every((w) => f.name.toLowerCase().includes(w)))?.to;
  if (op === 'until') to = Object.entries(task.screens).find(([, x]) => `${x.title}\n${x.text}`.includes(arg))?.[0];
  if (typeof to === 'function' && s.box && opOf(line) === 'press') return under(d, task, at); // waved off
  return typeof to === 'string' ? to : null;
}
/** The screen that a box lies on. */
const under = (d, task, at) => Object.keys(task.screens).find((n) => task.screens[n].over === at) || null;

/** Words that only the next screen has. */
const sign = (task, name) => {
  const s = task.screens[name];
  return s.sign || (s.box ? Object.keys(s.buttons || {})[0] || s.fields?.[0] : s.title.split(/ [-|] /)[0]);
};

/** Whether this step has been taken on this screen, which whoever looks can see. */
function taken(d, at, line) {
  const op = opOf(line), arg = argOf(line);
  if (op === 'set') return (d.values[/^([^:]+):/.exec(arg)[1]] || '') === arg.replace(/^[^:]+:\s*/, '').replace(/\\n$/, '');
  if (['type', 'paste', 'write'].includes(op)) return [...Object.values(d.values), ...d.marks].some((v) => v.replace(/^typed /, '').includes(arg.replace(/\\[nt]/g, '\n').split('\n')[0]));
  if (op === 'press') return arg.split(' | ').some((n) => d.used.has(`${at}: ${n}`));
  if (op === 'key') return arg.split(' ').every((k) => d.used.has(`${at}: ${k}`));
  if (op === 'open' || op === 'file') return false;
  return d.did.has(line);
}

/**
 * What a model writes next. The task says what is to be done on each screen (`way`); how much of that goes into one
 * call, and how, is a matter of character.
 *   good   all of it, with an `expect` between screens, up to what it has to see first
 *   lazy   one line a call, clicks by position, looks before it says that it is done, writes `wait` after opening something
 *          when Bob tells it which boxes are still empty, or of a direct way, it goes by that: this much is assumed of a real one
 *   errs   like the good one, but every third call has something wrong in it; the next is right when the answer it got names the right thing
 */
function model(who, task, d) {
  let turn = 0, erred = null, looked = false, hinted = false;
  d.did = new Set();
  const direct = task.lazy && Object.values(task.way).flat().filter((l) => /^open /.test(l));
  const way = (at) => ((who === 'lazy' && !hinted && task.lazy?.[at]) || task.way[at] || (hinted && direct) || task.lazy?.[at] || []);
  const all = (from) => {
    const out = [];
    let at = from, seen = new Set();
    for (let n = 0; n < 12; n++) {
      let next = null;
      for (const line of way(at)) {
        if (at === from ? taken(d, at, line) && !leads(d, task, at, line) : false) continue;
        out.push(line);
        next = leads(d, task, at, line);
        if (next) break;
      }
      if (!next || seen.has(next)) break;
      if (opOf(out.at(-1)) !== 'until' && !(task.screens[at].box && next === under(d, task, at))) out.push(`expect ${sign(task, next)}`);
      seen.add(next);
      at = next;
      if (task.screens[at].hidden) return { out, end: false };
    }
    return { out, end: true };
  };
  const wrong = (line) => {
    const op = opOf(line), arg = argOf(line);
    if (op === 'press') return `press ${NAMES[arg] || `${arg.split(' ').at(-1)} it`}`;
    if (op === 'open' && !/[.:/]/.test(arg)) return `open Microsoft ${arg} App`;
    if (op === 'set') return line.replace(/^set ([^:]+)/, 'set The $1 box');
    return '';
  };
  const spot = (label) => d.spots().find((s) => s.name.toLowerCase() === label.toLowerCase());
  return ({ text, pictures }) => {
    turn++;
    const at = d.top || d.at, finished = task.goal(d), { out, end } = all(at);
    if (/^Ran \d.*(?:`(?:disk|open|file) |ms-settings:)/.test(text)) hinted = who === 'lazy'; // what stands in the guides it passes over; an answer to what it did it takes up
    const blind = !pictures && !/\[On screen|In front|<<<|On screen now/.test(text);
    if (finished) {
      if (who === 'lazy' && !looked && !pictures && turn > 1) return (looked = true), 'look';
      return `done ${task.done || 'That is done.'}`;
    }
    looked = false;
    if (who === 'good') return [...(out.length > 6 ? ['say On it.'] : []), ...out, ...(end ? [`done ${task.done || 'That is done.'}`] : task.reads?.[at] ? [] : [])].join('\n');
    if (who === 'errs') {
      if (erred) {
        const told = text.toLowerCase().includes(argOf(erred).split(/[:|]/)[0].trim().toLowerCase()) || pictures;
        if (!told) return (erred.asked = true), 'list';
        erred = null;
      } else if (turn % 3 === 1 + (task.nth % 2)) {
        const i = out.findIndex((l) => wrong(l));
        if (i >= 0) return (erred = out[i]), [...out.slice(0, i), wrong(out[i]), ...out.slice(i + 1), ...(end ? ['done That is done.'] : [])].join('\n');
      }
      // A needless look and a needless pause are errors as well.
      const extra = turn % 2 ? out.flatMap((l) => (/^open /.test(l) ? [l, 'wait 2000'] : [l])) : out;
      return [...extra, ...(!end ? [] : turn % 2 ? ['look'] : ['done That is done.'])].join('\n');
    }
    // The lazy one.
    if (turn === 1 && blind && task.nth % 3 === 0) return 'look';
    const line = out.find((l) => !/^expect /.test(l));
    if (!line) return 'look';
    if (opOf(line) === 'open') return `${line}\nwait 3000`;
    if (/Still empty here/.test(text) && opOf(line) === 'set') {
      const n = out.findIndex((l) => opOf(l) !== 'set');
      return out.slice(0, n < 0 ? out.length : opOf(out[n]) === 'press' ? n + 1 : n).join('\n');
    }
    const s = opOf(line) === 'press' && pictures && spot(argOf(line).split(' | ')[0]);
    return s && turn % 2 ? `click ${s.x + 6} ${s.y - 4} ${s.name}` : line;
  };
}

/**
 * One job, from the words to the end.
 * @returns { turns, pictures, words, commands, ms, waits, usd, right, asked }
 */
async function job(load, task, who) {
  const after = [], b = load.rig({ after: (f) => after.push(f) }, { budget: 1e6 }), server = new Server();
  const values = { approval: 'risky', budget: 1e6, instructions: '', mouse: 'fast', inkSize: 21, check: 'long' };
  Object.assign(b.agent.settings, { get: (k) => values[k], pace: () => ({ effort: 'none', tier: 'default', adapts: true }) });
  Object.assign(b.voice, { speak() {}, warm() {}, say() {} });
  const d = machine(b, { ...task, root: load.root }, load.still), sum = { turns: 0, pictures: 0, commands: 0, model: 0, usd: 0, asked: 0, asides: 0 };
  d.writes = task.files2 || {};
  const of = (f) => require(path.join(load.root, 'src/main', f)), { Disk } = of('undo/disk'), bin = path.join(d.home, 'bin');
  of('undo/bin').trash = async (file) => (fs.mkdirSync(bin, { recursive: true }), fs.renameSync(file, path.join(bin, path.basename(file))));
  of('packs/disk').disk = Object.assign(new Disk({ where: new (of('undo/where').Where)({ home: d.home, cloud: [], folder: () => null }), note() {}, mark() {} }), { ask: (q, going) => b.agent.consent(q, going) });
  for (const [name, text] of Object.entries(task.disk || {})) fs.mkdirSync(path.dirname(path.join(d.home, name)), { recursive: true }), fs.writeFileSync(path.join(d.home, name), text);
  d.has = (name) => fs.existsSync(path.join(d.home, name));
  b.agent.on('did', ({ line }) => (d.did?.add(line.trim()), sum.commands++));
  b.talk.on('approval', (a) => a && (sum.asked++, setTimeout(() => b.agent.answer(true), AGREES)));
  const trace = [];
  let writes = null;
  b.agent.socket.create = async (body, { onDelta, aside, signal }) => {
    const from = Date.now(), parts = body.input.flatMap((i) => i.content || i.output || []), images = parts.filter((p) => /^img:/.test(p.image_url || ''));
    const news = body.input.filter((i) => i.role !== 'developer').flatMap((i) => i.content || i.output || []).map((p) => p.text || '').join('\n');
    const text = aside ? 'OK' : writes({ text: news, pictures: images.length });
    const reply = server.answer(body, text);
    if (aside) sum.asides++;
    else sum.turns++, trace.push({ news, images: images.length, text });
    sum.pictures += images.length;
    const size = JSON.stringify(body).length + images.reduce((n, p) => n + FULL * ((([, w, h]) => (w * h) / (SHOT.w * SHOT.h))(p.image_url.split(':'))), 0);
    await sleep(size / UPLOAD + THINKS);
    for (const [i, line] of text.split('\n').entries()) {
      if (i) await sleep(LINE);
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta(aside ? 'text' : 'tool', i ? `\n${line}` : line);
    }
    if (!aside) onDelta('written', '');
    sum.model += Date.now() - from;
    await sleep(CLOSES);
    return { ...reply, output: aside ? [{ type: 'message', content: [{ text }] }] : [{ type: 'custom_tool_call', call_id: `c${reply.id}` }] };
  };
  b.agent.socket.prewarm = async (body) => server.answer(body, '');
  let over = false;
  const run = async (ask, t) => {
    writes = model(who, t, d);
    over = false;
    b.talk.submit(ask);
    await sleep(20);
    while (b.agent.running || b.talk.busy > 0) await sleep(10);
    over = true;
  };
  let failed = null;
  const all = (async () => {
    await b.talk.start();
    for (const before of task.before || []) {
      Object.assign(task, before.set || {});
      await run(before.ask, { ...task, ...before });
      d.put(task.start || 'desk');
      Object.assign(d, { values: {}, marks: [], went: [], used: new Set() });
      await sleep(3000);
    }
    trace.length = 0;
    Object.assign(sum, { turns: 0, pictures: 0, commands: 0, model: 0, asked: 0, asides: 0 });
    d.waits = 0;
    sum.bills = server.bills.length;
    sum.from = Date.now();
    await run(task.ask, task);
    sum.ms = Date.now() - sum.from;
  })().catch((e) => (failed = e));
  let ended = false;
  all.then(() => (ended = true));
  await pass(() => ended);
  after.forEach((f) => f());
  await tick();
  const right = ended && !failed && !!task.goal(d);
  for (const name of [...Object.keys(task.disk || {}), ...(task.makes || [])]) fs.rmSync(path.join(d.home, name.split('/').slice(0, 2).join('/')), { recursive: true, force: true });
  const usd = server.bills.slice(sum.bills || 0).reduce((n, x) => n + x.usd, 0);
  return { name: task.name, kind: task.kind, who, right, ...sum, own: (sum.ms || 0) - sum.model - sum.asked * AGREES, waits: d.waits, usd, trace, failed, d, captions: b.captions, log: b.log, report: b.agent.lastReport };
}

/** This version of Bob or another one, by its folder. */
async function load(root) {
  return { root, rig: require(path.join(root, 'test/rig')).rig, still: await import(pathToFileURL(path.join(root, 'src/renderer/still.js')).href) };
}
const start = () => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1.7e12 });
const stop = () => mock.timers.reset();

module.exports = { job, load, start, stop, pass, sleep, textTokens };
