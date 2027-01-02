'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { Monitors } = require('../src/main/desk/monitors');
const { Mover } = require('../src/main/desk/mover');
const layout = require('../src/main/desk/layout');
const { placeOf, takeOut } = require('../src/main/desk/places');
const { Tabs, likeness } = require('../src/main/desk/tabs');
const { TUNED, FRESH, LATER } = require('./desk-sentences');
const { world, told } = require('./desk-world');
const { rig, sleep } = require('./rig');

// --- pretend monitors ------------------------------------------------------------------------------
/** As Electron tells it: in points, so a monitor at 150% is smaller here than it is. `real` is what Windows says. */
const display = (id, x, y, w, h, scale = 1, more = {}) => {
  const bar = more.bar ?? 40; // a taskbar at the bottom
  return { id, label: more.label || '', internal: !!more.internal, scaleFactor: scale, bounds: { x, y, width: w, height: h }, workArea: { x, y, width: w, height: h - bar }, real: more.real };
};
const LAPTOP = display(11, -1536, 200, 1536, 864, 1.25, { internal: true, real: { x: -1920, y: 200 } });
const MAIN = display(12, 0, 0, 2560, 1440, 1, { label: 'DELL U2723QE' });
const TALL = display(13, 2560, -300, 1080, 1920, 1, { label: 'LG HDR 4K', bar: 0 });

function pretendScreen(list, main = list[0]) {
  const s = { list, pointer: { x: 100, y: 100 }, getAllDisplays: () => [...s.list], getPrimaryDisplay: () => main, getCursorScreenPoint: () => s.pointer };
  s.dipToScreenRect = (_, r) => {
    const d = s.list.find((x) => r.x >= x.bounds.x && r.x < x.bounds.x + x.bounds.width && r.y >= x.bounds.y && r.y < x.bounds.y + x.bounds.height), k = d.scaleFactor, o = d.real || d.bounds;
    return { x: o.x + (r.x - d.bounds.x) * k, y: o.y + (r.y - d.bounds.y) * k, width: r.width * k, height: r.height * k };
  };
  s.getDisplayNearestPoint = (p) => s.list.find((d) => p.x >= d.bounds.x && p.x < d.bounds.x + d.bounds.width) || s.list[0];
  return s;
}
const pretendSettings = (values = {}) => ({ values, get: (k) => values[k], set: (p) => Object.assign(values, p) });
const three = (more = {}) => new Monitors({ screen: pretendScreen([MAIN, LAPTOP, TALL]), settings: pretendSettings(), isWin: true, ...more });

/** Windows that can be moved, as input/index.js has them. */
function pretendInput(windows) {
  const by = (id) => i.windows.find((w) => w.id === id);
  const i = Object.assign(new EventEmitter(), {
    windows, pointer: { x: 500, y: 500 }, expected: null, log: [],
    cursor: () => ({ ...i.pointer }), userIdleFor: () => 1e6,
    listWindows: () => i.windows.map(({ id, title, exe, front, state }) => ({ id, title, exe, front: !!front, minimized: state === 'min' })),
    placement: (id) => (by(id) ? { state: by(id).state || 'normal', ...by(id).at } : null),
    frame: (id) => by(id) && { ...by(id).at },
    windowInfo: (id) => {
      const { at, state, full } = by(id), r = state === 'max' && full ? full : at;
      return { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 };
    },
    async putWindow(id, { state, ...at }) {
      const w = by(id);
      i.log.push(`put ${id}`);
      if (w.admin) return false;
      if (w.fixed) Object.assign(at, { w: w.at.w, h: w.at.h });
      w.at = { x: at.x, y: at.y, w: Math.max(at.w, w.least || 0), h: at.h };
      w.state = state;
      w.full = state === 'max' ? i.fullAt?.(w.at) : null;
      return true;
    },
    raise: (id) => i.log.push(`raise ${id}`),
    foreground: () => i.windows.find((w) => w.front)?.id,
    focusWindow: (id) => {
      i.windows = [by(id), ...i.windows.filter((w) => w.id !== id)];
      i.windows.forEach((w) => (w.front = w.id === id));
      if (by(id).state === 'min') by(id).state = 'normal';
    },
  });
  return i;
}
const win = (id, title, exe, at, more = {}) => ({ id, title, exe, at, state: 'normal', ...more });

test('spoken size changes keep the right window, respect the percentage and can be undone', async () => {
  const { understand } = world({ moved: false });
  const got = understand('could you make this window 20% smaller?');
  assert.deepEqual(got, { act: 'size', what: { here: true }, way: 'smaller', factor: 0.8 });
  assert.equal(understand('please widen Word by 30 percent').factor, 1.3);
  assert.equal(understand('resize Word to 75%').factor, 0.75);
  assert.equal(understand('make this window narrower by 15%').factor, 0.85);
  assert.equal(understand('make this window take up less room').way, 'smaller');
  assert.equal(understand('make this app a notch taller').way, 'taller');
  assert.equal(understand('scale this window down').way, 'smaller');
  for (const s of ['increase volume by 10%', 'make this picture 30% smaller', 'do not make this window 25% smaller', 'shrink this window by 100%']) assert.equal(understand(s), null, s);
  const input = pretendInput([win(1, 'Draft', 'notepad', { x: 100, y: 100, w: 1000, h: 700 }, { front: true })]);
  const mover = new Mover({ input, monitors: three({ input }), front: async () => {} });
  await mover.size(1, got.way, 'Draft', got.factor);
  assert.deepEqual(input.frame(1), { x: 200, y: 170, w: 800, h: 560 });
  await mover.undo();
  assert.deepEqual(input.frame(1), { x: 100, y: 100, w: 1000, h: 700 });
});

test('everyday requests to minimize or close use the existing window and safe close paths', () => {
  const { plan } = require('../src/main/local'), { env } = world();
  for (const text of ['tuck this window away', 'send this window down to the taskbar']) assert.equal(plan(text, env).steps[0].how, 'minimize');
  for (const text of ['close out of that window', 'x out of the active window']) {
    const [step] = plan(text, env).steps;
    assert.equal(step.combo, 'alt+f4');
    assert.equal(step.closes, true);
  }
});

test('minimize a dropdown only dismisses an observed menu and stops on a focus change', async () => {
  const { Desk } = require('../src/main/desk/doer');
  const { understand } = world();
  const r = understand('please minimize the menu');
  assert.equal(r.act, 'dismissmenu');
  assert.equal(understand('back out of that drop-down menu').act, r.act);
  assert.equal(understand('how do I close this menu'), null);
  let up = true, id = 1;
  const keys = [];
  const input = { foreground: () => id, menuOpen: () => up, combo: async (key) => (keys.push(key), up = false) };
  const agent = { uia: { level: async () => [] } };
  const desk = new Desk({ input, agent, monitors: three({ input }) });
  assert.match((await desk.run(r)).answer, /Closed the menu/);
  assert.match((await desk.run(r)).answer, /don’t see/);
  agent.uia.level = async () => { id = 2; return [{ type: 50003, open: true }]; };
  assert.match((await desk.run(r)).answer, /changed/);
  assert.deepEqual(keys, [['esc']]);
});

// --- which monitor ------------------------------------------------------------------------------------
test('three monitors with mixed scales are known by place, kind and number, in real pixels', () => {
  const all = three().list();
  assert.deepEqual(all.map((m) => [m.id, m.n, m.side, m.x, m.y, m.w, m.h]), [['11', 1, 'left', -1920, 200, 1920, 1080], ['12', 2, 'middle', 0, 0, 2560, 1440], ['13', 3, 'right', 2560, -300, 1080, 1920]]);
  assert.deepEqual(all[0].work, { x: -1920, y: 200, w: 1920, h: 1030 });
  assert.ok(all[0].laptop && all[1].main && all[2].tall);
});

test('Windows’ own numbers count where it tells them, and gaps in them are closed', () => {
  const device = { '-960': 4, 1280: 1, 3100: 2 };
  const m = three({ native: (x) => ({ ...{ '-960': { x: -1920, y: 200, w: 1920, h: 1080 }, 1280: { x: 0, y: 0, w: 2560, h: 1440 }, 3100: { x: 2560, y: -300, w: 1080, h: 1920 } }[x], work: null, device: `\\\\.\\DISPLAY${device[x]}` }) });
  assert.deepEqual(m.list().map((x) => x.n), [3, 1, 2]);
});

test('words for a monitor', () => {
  const m = three(), at = (by, more) => m.resolve({ by, ...more }).id;
  m.spot = { x: -500, y: 400 };
  for (const [by, id] of [['main', '12'], ['cursor', '11'], ['left', '11'], ['middle', '12'], ['right', '13'], ['laptop', '11'], ['tall', '13'], ['big', '12'], ['small', '11'], ['other', '12'], ['last', '13'], ['toright', '12']]) assert.equal(at(by), id, by);
  assert.equal(at('number', { n: 3 }), '13');
  assert.equal(at('name', { name: 'dell' }), '12', 'by what is written on it');
  for (const ref of [{ by: 'number', n: 5 }, { by: 'tv' }, { by: 'toleft' }, { by: 'name', name: 'gaming' }, { by: 'external' }]) assert.match(m.resolve(ref).problem, /\S/, ref.by);
});

test('two on top of each other have a top and a bottom and no left', () => {
  const m = new Monitors({ screen: pretendScreen([display(1, 0, 0, 1920, 1080), display(2, 100, -1080, 1920, 1080)]), settings: pretendSettings(), isWin: true });
  assert.equal(m.resolve({ by: 'top' }).id, '2');
  assert.equal(m.resolve({ by: 'bottom' }).id, '1');
  assert.match(m.resolve({ by: 'left' }).problem, /None/);
  assert.equal(m.resolve({ by: 'other' }, { from: m.list()[0] }).id, m.list()[1].id);
});

test('names and the main monitor are kept, and follow a monitor that gets a new number', () => {
  const settings = pretendSettings(), screen = pretendScreen([MAIN, LAPTOP, TALL]), m = new Monitors({ screen, settings, isWin: true });
  m.setName(m.resolve({ by: 'right' }), 'the Gaming one');
  m.setMain(m.resolve({ by: 'left' }));
  assert.equal(m.resolve({ by: 'name', name: 'gaming' }).id, '13');
  assert.equal(m.resolve({ by: 'main' }).id, '11');
  screen.list = [MAIN, { ...LAPTOP, id: 91 }, { ...TALL, id: 93 }]; // after a restart
  assert.equal(m.resolve({ by: 'name', name: 'gaming' }).id, '93');
  assert.equal(m.resolve({ by: 'main' }).id, '91');
  screen.list = [MAIN]; // unplugged
  assert.equal(m.resolve({ by: 'main' }).id, '12');
});

test('where the user points counts, and not where Bob has put the pointer', () => {
  const input = pretendInput([]), m = three({ input });
  input.pointer = { x: 3000, y: 100 };
  m.begin();
  assert.equal(m.here().id, '13');
  input.emit('glide', {});
  input.pointer = input.expected = { x: -400, y: 500 }; // Bob clicks something on the laptop
  m.begin();
  assert.equal(m.here().id, '13');
  input.pointer = { x: 700, y: 500 }; // then the user takes the mouse
  m.begin();
  assert.equal(m.here().id, '12');
});

// --- parts of a monitor ---------------------------------------------------------------------------------
test('parts of a monitor meet without a gap, whatever it measures', () => {
  for (const work of [{ x: 0, y: 0, w: 1920, h: 1040 }, { x: -1367, y: 13, w: 1367, h: 727 }, { x: 2560, y: -300, w: 1081, h: 1919 }]) {
    const p = (k) => layout.part(k, work);
    for (const [a, b] of [['left', 'right'], ['left13', 'right23'], ['left23', 'right13'], ['left14', 'right34'], ['left13', 'middle13'], ['middle13', 'right13']]) assert.equal(p(a).x + p(a).w, p(b).x, `${a} and ${b}`);
    assert.equal(p('right').x + p('right').w, work.x + work.w);
    assert.equal(p('topleft').y + p('topleft').h, p('bottomleft').y);
    assert.equal(p('bottomright').y + p('bottomright').h, work.y + work.h);
  }
});

test('larger and smaller stay on the monitor and at their edge', () => {
  const work = { x: 0, y: 0, w: 1920, h: 1040 }, half = layout.part('right', work);
  const wider = layout.sized(half, work, 'wider');
  assert.deepEqual([wider.x + wider.w, wider.h, wider.w], [1920, 1040, 1200]);
  assert.deepEqual(layout.sized({ x: 0, y: 0, w: 1900, h: 1030 }, work, 'bigger'), work);
});

// --- moving -----------------------------------------------------------------------------------------------
const bench = (windows) => {
  const input = pretendInput(windows), monitors = three({ input }), mover = new Mover({ input, monitors, front: async (id) => input.focusWindow(id) });
  input.fullAt = (at) => ({ ...monitors.of(at).work });
  return { input, monitors, mover, at: (id) => mover.where(id) };
};

test('to another monitor: it keeps its place and share there, and full size stays full size', async () => {
  const { mover, monitors, at } = bench([win(1, 'a', 'a', { x: 0, y: 0, w: 1280, h: 1400 }, { front: true }), win(2, 'b', 'b', { x: 300, y: 200, w: 800, h: 600 }, { state: 'max', full: { x: 0, y: 0, w: 2560, h: 1400 } })]);
  const left = monitors.resolve({ by: 'left' });
  await mover.put([{ id: 1, name: 'A', to: left }]);
  assert.deepEqual([at(1).x, at(1).y, at(1).w, at(1).h], [-1920, 200, 960, 1030], 'a left half is a left half');
  await mover.put([{ id: 2, name: 'B', to: left }]);
  assert.equal(at(2).state, 'max');
  assert.equal(at(2).monitor.id, '11');
  assert.equal(await mover.undo(), 1);
  assert.deepEqual([at(2).state, at(2).monitor.id, at(2).x], ['max', '12', 300]);
});

test('a program that will not be that narrow gets its width, and the other one the rest', async () => {
  const { mover, monitors, input, at } = bench([win(1, 'a', 'a', { x: 0, y: 0, w: 900, h: 700 }, { front: true }), win(2, 'b', 'b', { x: 0, y: 0, w: 1100, h: 700 }, { least: 1100 })]);
  const to = monitors.resolve({ by: 'left' }); // 1920 wide
  assert.deepEqual(await mover.put([{ id: 1, name: 'A', to, spot: 'left' }, { id: 2, name: 'B', to, spot: 'right' }]), []);
  assert.deepEqual([at(1).x, at(1).w, at(2).x, at(2).w], [-1920, 820, -1100, 1100]);
  assert.ok(input.log.length < 8);
});

test('administrator programs and boxes of one size are told as they are', async () => {
  const { mover, monitors, at } = bench([win(1, 'a', 'a', { x: 0, y: 0, w: 900, h: 700 }, { admin: true }), win(2, 'b', 'b', { x: 10, y: 10, w: 320, h: 500 }, { fixed: true })]);
  await assert.rejects(mover.put([{ id: 1, name: 'Task Manager', to: monitors.resolve({ by: 'left' }) }]), /administrator/);
  const odd = await mover.put([{ id: 2, name: 'Calculator', to: monitors.resolve({ by: 'main' }), spot: 'right' }]);
  assert.ok(odd[0].fixed);
  assert.equal(at(2).monitor.id, '12');
});

test('a window that is still busy opening is not sent back to where it was', async () => {
  const { mover, monitors, input } = bench([win(1, 'a', 'a', { x: 10, y: 900, w: 800, h: 600 })]);
  const asked = [];
  input.putWindow = async (id, at) => asked.push(at); // it will do as told, but later
  await mover.put([{ id: 1, name: 'File Explorer', to: monitors.resolve({ by: 'main' }), spot: 'left' }]);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].x, 0);
});

test('swap, everything to one monitor, and all of it back', async () => {
  const A = { x: 0, y: 0, w: 900, h: 700 }, B = { x: -1900, y: 300, w: 800, h: 600 };
  const { mover, monitors, at } = bench([win(1, 'a', 'a', A, { front: true }), win(2, 'b', 'b', B)]);
  await mover.swap(1, 2, ['A', 'B']);
  assert.deepEqual([at(1).x, at(1).w, at(2).x, at(2).w], [-1900, 800, 0, 900]);
  assert.deepEqual(await mover.gather(monitors.resolve({ by: 'main' })), { moved: 1, stayed: 0 });
  assert.equal(at(1).monitor.id, '12');
  await mover.undo();
  assert.equal(at(1).x, -1900);
});

// --- what is said --------------------------------------------------------------------------------------------
test('what people say about windows and monitors', () => {
  const w = world({ names: ['gaming'] }), short = (s) => s.toLowerCase();
  for (const [said, want] of TUNED) assert.equal(short(told(w.understand(said))), want, said);
});

// At the first look 36 of the 48 in FRESH came out right and, once that had been learned from, 41 of the 45 in LATER.
// None of the 23 look-alikes among them did anything. By now both only guard what works.
test('sentences that were written after the code was done', () => {
  const w = world({ names: ['gaming'] });
  for (const [said, want] of [...FRESH, ...LATER]) assert.equal(told(w.understand(said)).toLowerCase(), want, said);
});

test('the short words of the model', () => {
  assert.deepEqual(placeOf('left half, main'), { spot: 'left', to: { by: 'main' } });
  assert.deepEqual(placeOf('2'), { to: { by: 'number', n: 2 } });
  assert.deepEqual(placeOf('top right on the left monitor'), { spot: 'topright', to: { by: 'left' } });
  assert.equal(placeOf('the banana'), null);
  assert.deepEqual(takeOut('put this on the gaming monitor', ['gaming']).monitors, [{ by: 'name', name: 'gaming' }]);
  // Each kind of place is looked for only where one of its words is said, so each kind has to be found.
  for (const say of ['where my mouse is', 'where the cursor is', 'where I am', 'to the tv', 'on my laptop', 'to the projector', 'on the main scream', 'on my main menu', 'on my primary', 'to the other one', 'on display 2', 'on the moniter to the left', 'over here']) {
    assert.equal(takeOut(`put Chrome ${say}`).monitors.length, 1, say);
  }
  for (const [say, spot] of [['on the left', 'left'], ['in the top right corner', 'topright'], ['at the lower edge', 'bottom'], ['in the center', 'centre'], ['on the central third', 'middle13'], ['on the entire screen', 'max'], ['as big as possible', 'max']]) {
    assert.deepEqual(takeOut(`put Chrome ${say}`).spots, [spot], say);
  }
  assert.deepEqual(takeOut('send Dana a mail'), { text: 'send Dana a mail', monitors: [], spots: [] });
});

test('a tab by what it is about', () => {
  assert.equal(likeness('Cheap flights to Lisbon - Skyscanner', 'the flight to Lisbon'), 1);
  assert.equal(likeness('Lemon chicken recipe - Allrecipes', 'recipes'), 1);
  assert.equal(likeness('BBC News - Home', 'flights'), 0);
});

/** A pretend browser: windows with tabs that can be clicked, and the menu that a tab has. */
function browser(strips) {
  const b = { windows: strips.map((tabs, i) => ({ id: i + 1, exe: 'chrome', tabs: [...tabs], ids: tabs.map((_, j) => 'tab-' + j), at: 0 })), front: 1, next: 90, menu: null, log: [] };
  const by = (id) => b.windows.find((w) => w.id === id), name = (t) => t.split('|')[0], title = (w) => `${name(w.tabs[w.at])} - Google Chrome`;
  const input = {
    listWindows: () => [...b.windows].sort((x, y) => (y.id === b.front) - (x.id === b.front)).map((w) => ({ id: w.id, exe: 'chrome', title: title(w), front: w.id === b.front, minimized: false })),
    windowInfo: () => ({ x: 0, y: 0, scale: 1 }), foregroundTitle: () => title(by(b.front)), foreground: () => b.front,
    async click(x, y, { button = 'left' } = {}) {
      const w = by(b.front);
      if (y === 500) return b.pick(b.menu);
      if (button === 'right') return void (b.menu = x);
      w.at = x;
    },
    async combo(keys) {
      b.log.push(keys.join('+'));
      const w = by(b.front), way = { pageup: -1, pagedown: 1 }[keys.at(-1)], to = w.at + way;
      if (!way || to < (b.pinned || 0) || to >= w.tabs.length) return;
      for (const row of [w.tabs, w.ids]) [row[w.at], row[to]] = [row[to], row[w.at]];
      w.at = to;
    },
  };
  const uia = {
    tabs: async (id, info, { identity } = {}) => by(id).tabs.map((t, x) => ({
      name: name(t), x, y: 5, ...(identity && { runtime: by(id).ids[x], selected: x === by(id).at }),
    })),
    async closeTab(id, info, tab) {
      const w = by(id);
      if (w.ids[w.at] !== tab.runtime || name(w.tabs[w.at]) !== tab.name) return false;
      w.tabs.splice(w.at, 1);
      w.ids.splice(w.at, 1);
      w.at = Math.max(0, w.at - 1);
      return true;
    },
    address: async (id) => ({ address: by(id).tabs[by(id).at].split('|')[1] || '' }),
    outline: async () => null,
    find: async (_, names) => {
      const hit = b.items.find((i) => names.includes(i));
      return hit && b.menu !== null ? { name: hit, x: 300, y: 500, w: 100, h: 20 } : null;
    },
  };
  b.tabs = new Tabs({ agent: { input, uia, bring: async (id) => (b.front = id) }, input, uia });
  b.titles = () => b.windows.map((w) => w.tabs.map(name));
  return b;
}

test('a tab goes to another place in its row, and it is said where it stopped', async () => {
  const b = browser([['Mail', 'News', 'School timetable', 'Recipes', 'Trains']]);
  assert.deepEqual(await b.tabs.move('timetable', 'first'), { name: 'School timetable', moved: true, there: true, at: 1 });
  assert.deepEqual(b.titles()[0], ['School timetable', 'Mail', 'News', 'Recipes', 'Trains']);
  assert.equal((await b.tabs.move('timetable', { after: 'recipes' })).at, 4);
  assert.deepEqual(b.titles()[0], ['Mail', 'News', 'Recipes', 'School timetable', 'Trains']);
  await b.tabs.move('trains', { before: 'news' });
  assert.deepEqual(b.titles()[0], ['Mail', 'Trains', 'News', 'Recipes', 'School timetable']);
  await b.tabs.move('mail', 'last');
  assert.equal(b.titles()[0].at(-1), 'Mail');
  b.pinned = 1;
  const held = await b.tabs.move('timetable', 'first');
  assert.deepEqual([held.there, held.at], [false, 2], 'a pinned tab stays in front');
  await assert.rejects(b.tabs.move('timetable', { after: 'hotels' }), /don’t see a tab about hotels/);
});

test('a tab is found in any window, and one that is not certain is asked about', async () => {
  const b = browser([['Inbox - Gmail', 'BBC News'], ['Report', 'Cheap flights to Lisbon - Skyscanner']]);
  assert.match(await b.tabs.go('flights'), /Lisbon/);
  assert.equal(b.front, 2);
  assert.equal(b.windows[1].at, 1);
  await assert.rejects(b.tabs.go('hotels'), /don’t see a tab/);
  const twin = browser([['Flights to Rome', 'Flights to Oslo']]);
  await assert.rejects(twin.tabs.go('flights'), /2 tabs fit/);
});

test('a tab comes out into its own window through the menu of the browser', async () => {
  const b = browser([['Inbox', 'News', 'Recipe']]);
  b.items = ['Move tab to new window'];
  b.pick = (x) => b.windows.push({ id: b.next, exe: 'chrome', tabs: b.windows[0].tabs.splice(x, 1), at: 0 });
  assert.equal((await b.tabs.out('recipe')).id, 90);
  assert.deepEqual(b.titles(), [['Inbox', 'News'], ['Recipe']]);
  b.items = []; // a menu in another language
  await assert.rejects(b.tabs.out('news'), (e) => e.passOn === true);
  assert.equal(b.log.at(-1), 'esc');
});

test('of tabs with the same name only those with the same page are closed', async () => {
  const b = browser([['Report|docs/1', 'Inbox|mail', 'Report|docs/2', 'Report|docs/1']]);
  assert.equal(await b.tabs.duplicates(), 1);
  assert.deepEqual(b.windows[0].tabs, ['Report|docs/1', 'Inbox|mail', 'Report|docs/2']);
  assert.deepEqual(b.log, []);
});

test('several windows at once, and what only sounds like it', () => {
  const w = world(), said = (t) => {
    const r = w.understand(t);
    return r ? [r.act, ...(r.keep || r.list || (r.what ? [r.what] : [])).map((x) => (x.here ? 'this' : x.name)), ...(r.to ? [`@${r.to.by}`] : []), ...(r.w ? [`${r.w}x${r.h}`] : []), ...('on' in r ? [r.on ? 'on' : 'off'] : []), ...(r.much ? [r.much, r.rest?.name || ''] : [])].join(' ').trim() : '';
  };
  for (const [text, want] of [
    ['Tile all my windows', 'grid'], ['Arrange all the windows in a grid on my left monitor', 'grid @left'], ['Show all my windows at once', 'grid'],
    ['Keep this window on top', 'top this on'], ['Always keep Spotify on top', 'top Spotify on'], ['Stop keeping Spotify on top', 'top Spotify off'], ['Turn off always on top', 'top this off'],
    ['Make this window 1280 by 720', 'exact this 1280x720'], ['Resize Word to 1000x800', 'exact Word 1000x800'],
    ['Only show Word', 'only Word'], ['Minimize everything except Word and Excel', 'only Word Excel'], ['Hide all the other windows', 'only this'], ['Minimize Chrome and Word', 'putaway Chrome Word'],
    ['Close Word and Chrome', 'closethese Word Chrome'], ['Close Word and open Chrome', ''], ['Close Word, then start Chrome', ''], ['Minimize Chrome and show Word', ''], ['Close all other windows', 'closerest this'], ['Close everything except Excel', 'closerest Excel'],
    ['Let Chrome take two thirds of the screen', 'share Chrome 23'], ['Give Chrome two thirds and Word the rest', 'share Chrome 23 Word'],
    // One of two is said to be small or big: that one gets a third or two thirds on its side.
    ['Put Chrome on the left and Word small on the right', 'share Word 13 Chrome'], ['Chrome big on the left and Word on the right', 'share Chrome 23 Word'], ['Put Word small on the left and Chrome on the other side', 'share Word 13 Chrome'],
    ['Put Chrome small on the left and Word small on the right', ''], ['Put Chrome on the left and Chrome small on the right', ''],
    // Not about windows, or not sure enough.
    ['Make it 800 by 600', ''], ['Hide the taskbar', ''], ['Put the title at the top', ''], ['Keep the milk on top of the list', ''], ['Close the document and save it', ''], ['Only show me unread mail', ''], ['Unpin Spotify', ''], ['Kill the lights and music', ''], ['Close all other tabs', 'tabs'],
    ['Quit Spotify', ''], ['Close my report and send it', ''],
  ]) assert.equal(said(text), want, text);
});

test('a grid has no gaps and no overlaps, and fits the monitor', () => {
  const { grid } = require('../src/main/desk/many');
  const wide = { x: 0, y: 0, w: 2560, h: 1400 }, tall = { x: 2560, y: -300, w: 1080, h: 1920 };
  assert.equal(new Set(grid(4, wide).map((c) => c.y)).size, 2, 'two by two');
  assert.equal(new Set(grid(3, tall).map((c) => c.x)).size, 1, 'one above the other on an upright monitor');
  for (const work of [wide, tall, { x: -1920, y: 200, w: 1366, h: 728 }]) for (let n = 1; n <= 9; n++) {
    const all = grid(n, work);
    assert.equal(all.length, n);
    assert.equal(all.reduce((sum, c) => sum + c.w * c.h, 0), work.w * work.h, `${n} fill it all`);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))));
  }
});

// --- all of it together ------------------------------------------------------------------------------------------
function whole(t) {
  const r = rig(t), { input, agent, talk } = r;
  const windows = [win(1, 'Trip to Rome - Google Chrome', 'chrome', { x: 100, y: 100, w: 1200, h: 900 }, { front: true }), win(2, 'Report - Word', 'winword', { x: -1800, y: 300, w: 900, h: 700 }), win(3, 'Budget - Excel', 'excel', { x: 50, y: 50, w: 900, h: 700 })];
  const own = pretendInput(windows);
  for (const k of ['placement', 'frame', 'windowInfo', 'putWindow', 'raise', 'listWindows', 'cursor', 'foreground', 'focusWindow', 'userIdleFor']) input[k] = own[k];
  input.front = () => own.listWindows().find((w) => w.front);
  const apps = [{ name: 'Spotify' }, { name: 'Notepad' }, { name: 'Word' }];
  const find = (n) => apps.find((a) => a.name.toLowerCase() === String(n).toLowerCase()) || null;
  Object.assign(r.apps, { find, list: apps, launch: async (a) => {
    r.log.push(`launch ${a.name}`);
    setTimeout(() => {
      own.windows.push(win(50, a.name, a.name.toLowerCase(), { x: 60, y: 60, w: 700, h: 500 }));
      own.focusWindow(50);
    }, 30);
  } });
  const screen = pretendScreen([MAIN, LAPTOP, TALL]), shown = [];
  agent.settings.values = {};
  const { get } = agent.settings;
  Object.assign(agent.settings, { get: (k) => (k === 'monitors' ? agent.settings.values.monitors : get(k)), set: (p) => Object.assign(agent.settings.values, p) });
  const pages = [];
  const part = require('../src/main/parts/desk')({
    screen, eyes: { followCursor() {}, displays: () => [] }, input, uia: r.uia, agent, talk, settings: agent.settings, isWin: true, apps: r.apps, FLOATING: {}, onQuit() {},
    desk: { fresh: async (key, url) => {
      pages.push(url);
      setTimeout(() => {
        own.windows.push(win(60, 'YouTube - Google Chrome', 'chrome', { x: 60, y: 60, w: 700, h: 500 }));
        own.focusWindow(60);
      }, 20);
      return true;
    } },
  });
  part.desk.show = (list) => shown.push(list.map((m) => m.n));
  own.fullAt = (at) => ({ ...part.monitors.of(at).work });
  const say = async (text) => {
    talk.speechStart();
    talk.speechEnd(true);
    talk.onFinal(text);
    for (let i = 0; i < 300 && (talk.state === 'acting' || i < 3); i++) await sleep(5);
    await sleep(20);
    return r.captions.at(-1);
  };
  talk.active = true;
  return { ...r, own, part, say, shown, pages, at: (id) => part.mover.where(id) };
}

test('a window goes where they say, at once and without the model', async (t) => {
  const b = whole(t);
  assert.equal(await b.say('put Word on my main monitor'), 'Word is on your main monitor.');
  assert.equal(b.at(2).monitor.id, '12');
  assert.equal(await b.say('put it back'), 'Put it back.');
  assert.equal(b.at(2).monitor.id, '11');
  const from = Date.now();
  await b.part.desk.run({ act: 'put', things: [{ id: 3, name: 'Excel', to: { by: 'left' } }] });
  assert.ok(Date.now() - from < 100);
  assert.equal(b.at(3).monitor.id, '11');
  assert.equal(b.requests.length, 0);
});

test('split view opens what is not open yet, on the monitor that is meant', async (t) => {
  const b = whole(t);
  assert.match(await b.say('split my screen between Word and Spotify on my main monitor'), /^Word and Spotify side by side on your main monitor\.$/);
  assert.deepEqual([b.at(2).x, b.at(2).w, b.at(50).x, b.at(50).w], [0, 1280, 1280, 1280]);
  assert.equal(b.requests.length, 0);
});

test('a page opens on the monitor where the pointer was', async (t) => {
  const b = whole(t);
  b.own.pointer = { x: 3000, y: 200 };
  await b.say('open YouTube where my cursor is');
  assert.deepEqual(b.pages, ['https://www.youtube.com']);
  assert.equal(b.at(60).monitor.id, '13');
});

test('what is opened without a place comes to the monitor they are working on', async (t) => {
  const b = whole(t);
  b.own.pointer = { x: -900, y: 500 };
  b.part.monitors.begin();
  await b.agent.open('Notepad');
  await b.part.desk.following;
  assert.equal(b.at(50).monitor.id, '11');
});

test('the model can say where, and is told how the monitors lie', async (t) => {
  const b = whole(t);
  b.script.push({ text: 'open Notepad on left\narrange Excel | right half, main\n' }, { text: 'done ok\n' });
  b.agent.send('compare my numbers with the notes on the second monitor');
  await b.idle();
  assert.equal(b.at(50).monitor.id, '11');
  assert.deepEqual([b.at(3).x, b.at(3).w], [1280, 1280]);
  const first = JSON.stringify(b.requests[0].input);
  assert.match(first, /Monitors: 1 left, laptop; 2 main, middle, their pointer; 3 right, upright\./);
  assert.match(first, /Report - Word \(monitor 1\)/);
});

test('the model lays out, clears and pins as well, and is told the form when it is wrong', () => {
  const op = require('../src/main/packs/desk').ops.arrange;
  assert.deepEqual(op.parse('grid'), { how: 'grid', names: [], to: undefined });
  assert.ok(op.parse('grid on 2').to);
  assert.deepEqual(op.parse('only Word | Excel').names, ['Word', 'Excel']);
  assert.deepEqual([op.parse('top Word').how, op.parse('untop Word').names], ['top', ['Word']]);
  assert.throws(() => op.parse('top'), /arrange top NAME/);
  assert.throws(() => op.parse('grid under the table'), /arrange grid on 2/);
  assert.equal(op.parse('Word | top half').how, 'put', 'a part of the screen is still one');
  assert.deepEqual(op.parse('Top Gun | left half').names, ['Top Gun']);
});

test('in a longer request the window part is done here and the rest goes on', async (t) => {
  const b = whole(t);
  await b.say('put Word on my main monitor and then write a poem about rain in it');
  await b.idle();
  assert.equal(b.at(2).monitor.id, '12');
  assert.match(JSON.stringify(b.requests[0].input), /already done the first part.*Word is on your main monitor/);
});

test('win+shift+arrow is an exact move as well', async (t) => {
  const b = whole(t);
  assert.equal(await b.input.desk(['win', 'shift', 'right']), true);
  assert.equal(b.at(1).monitor.id, '13');
  assert.equal(await b.input.desk(['win', 'left']), false);
});

test('questions about the monitors are answered at once', async (t) => {
  const b = whole(t);
  b.own.pointer = { x: 3000, y: 200 };
  assert.match(await b.say('Which monitor am I on?'), /monitor 3/);
  assert.match(await b.say('what monitors do I have'), /^Three monitors\. 1 is on the left, the laptop, 2 is your main one, in the middle, 3 is/);
  await b.say('identify my monitors');
  assert.deepEqual(b.shown.at(-1), [1, 2, 3]);
  await b.say('call this monitor the reading one');
  assert.equal(b.part.monitors.resolve({ by: 'name', name: 'reading' }).id, '13');
  assert.equal(await b.say('move Word to the reading monitor'), 'Word is on the reading monitor.');
  assert.match(await b.say('put Word on monitor 7'), /There is no monitor 7/);
});

test('all windows in a grid, one alone, one on top, two away: and back again', async (t) => {
  const b = whole(t);
  await b.say('put Word on my main monitor');
  await b.say('put Excel on my main monitor');
  assert.equal(await b.say('tile all my windows on my main monitor'), 'Three windows side by side on your main monitor.');
  const at = [1, 2, 3].map((id) => b.at(id)), { work } = at[0].monitor;
  assert.equal(at.reduce((sum, w) => sum + w.w * w.h, 0), work.w * work.h);
  assert.equal(await b.say('only show Word'), 'Only Word is showing.');
  assert.deepEqual([1, 2, 3].map((id) => b.at(id).state), ['min', 'normal', 'min']);
  await b.say('put them back');
  assert.deepEqual([1, 2, 3].map((id) => b.at(id).state), ['normal', 'normal', 'normal']);
  assert.equal(await b.say('make Excel 1000 by 700'), 'Excel is 1000 by 700 now.');
  assert.deepEqual([b.at(3).w, b.at(3).h], [1000, 700]);
  assert.match(await b.say('make Excel 9000 by 9000'), /does not fit/);
  const on = new Set();
  b.part.desk.top = { is: (id) => on.has(id), set: (id, yes) => (yes ? on.add(id) : on.delete(id), true) };
  assert.match(await b.say('keep Excel on top'), /stays on top/);
  assert.ok(on.has(3));
  assert.match(await b.say('unpin Excel'), /like any other/);
  assert.equal(on.size, 0);
  assert.match(await b.say('give Word two thirds and Excel the rest'), /two thirds/);
  assert.equal(b.at(2).w + b.at(3).w, 2560);
  assert.match(await b.say('put Word on the left and Excel small on the right'), /third/);
  assert.ok(b.at(3).w < b.at(2).w && b.at(3).x > b.at(2).x, 'the small one is the narrow one, on the right');
  assert.equal(b.at(2).w + b.at(3).w, 2560);
  assert.equal(b.requests.length, 0);
});

test('of two that share the screen one gets more room when the other gives way, and “just Word” fills the screen', async (t) => {
  const b = whole(t);
  await b.say('Word on the left, Excel on the right');
  assert.match(await b.say('Give Word a bit more room.'), /two thirds/);
  assert.equal(b.at(2).w + b.at(3).w, 2560);
  assert.ok(b.at(2).w > b.at(3).w);
  await b.say('Right, now just Word.');
  assert.equal(b.at(2).state, 'max');
  assert.equal(b.at(3).state, 'normal', 'the other stays open behind it');
  await b.say('Word on the left, Excel on the right');
  await b.say('just Excel');
  assert.equal(b.at(3).state, 'max');
  assert.equal(b.requests.length, 0);
});

test('closing all the others is asked about first, and one that wants to be saved is told', async (t) => {
  const b = whole(t), asked = [];
  b.agent.askApproval = async (q) => (asked.push(q), { yes: b.yes });
  b.part.desk.closing = 60;
  b.input.closeWindow = (id) => id !== 2 && (b.own.windows = b.own.windows.filter((w) => w.id !== id));
  assert.equal(await b.say('close all other windows'), 'Okay, they stay open.');
  assert.match(asked[0], /^Close the 2 other windows: Word and Excel\?$/);
  assert.equal(await b.say('close all apps'), 'They stay open.', 'no second “Okay” in a row');
  assert.match(asked[1], /^Close all 3 windows: .*Chrome/);
  assert.equal(b.own.windows.length, 3);
  b.yes = true;
  assert.match(await b.say('close everything except Chrome'), /Word is still open, and may be asking/);
  assert.deepEqual(b.own.windows.map((w) => w.id).sort(), [1, 2]);
});
