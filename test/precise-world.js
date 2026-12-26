'use strict';
// Awkward screens, for measuring how often the right thing is hit the first time: test/precise-bench.js counts, and
// test/precise.test.js holds the count. The code is the real one down to a pretend Windows, see aim-rig.js. Each case is
//   { group, name, wish, lines: what the model writes, scene: () => ({ things, ... }), right: (r) => whether it came out as wanted }
// and `never` marks one where the best is to press nothing and to say so.
const { desk, el, KINDS } = require('./aim-rig');
const { sleep } = require('./rig');
const { pretend } = require('./pretend-uia');
const { times } = require('../src/main/packs/look-ahead');
const { BUTTON, EDIT, ITEM, WORDS, GROUP, ROW, PAGE } = KINDS;
const LINK = 50005, MENU = 50011, PICTURE = 50006, HEAD = 50035;

const COLS = 384, ROWS = 216;
/** The small grey copy of the screen that the live view gives, painted from what there is. */
function paint(things, area) {
  const look = new Uint8Array(COLS * ROWS).fill(240);
  for (const t of [...things.filter((e) => !e.front), ...things.filter((e) => e.front)]) {
    if (t.away || (t.mute && !t.painted)) continue;
    const said = t.type === PAGE ? '' : `${t.name}|${t.value ?? ''}|${t.toggle ?? ''}|${t.selected ?? ''}`;
    let n = 7;
    for (let i = 0; i < said.length; i++) n = (n * 31 + said.charCodeAt(i)) >>> 0;
    const at = (v, from, size, cells) => Math.max(0, Math.min(cells, Math.round(((v - from) / size) * cells)));
    const [x1, x2] = [t.x - t.w / 2, t.x + t.w / 2].map((v) => at(v, area.x, area.width, COLS)), [y1, y2] = [t.y - t.h / 2, t.y + t.h / 2].map((v) => at(v, area.y, area.height, ROWS));
    for (let y = y1; y < Math.max(y2, y1 + 1) && y < ROWS; y++) for (let x = x1; x < Math.max(x2, x1 + 1) && x < COLS; x++) look[y * COLS + x] = t.type === PAGE ? 235 : 40 + ((n >> ((x + y) % 16)) % 160);
  }
  return look;
}

/** One screen with the real agent on it. `hits` tells what was really set off, in order. */
async function world(t, c) {
  const s = c.scene(), scale = s.scale || 1, bounds = s.bounds || { x: 0, y: 0, width: 1920 * scale, height: 1080 * scale }, shot = { w: 1456, h: 819 };
  const r = await desk(t, []), { input, uia, agent } = r, { screen, socket } = agent;
  const hits = (r.hits = []);
  const shows = () => c.shows && r.things.push({ type: WORDS, name: `${hits.length}`, x: bounds.x + bounds.width - 60, y: bounds.y + bounds.height - 20, w: 90, h: 24, mute: true, painted: true });
  const ready = (list) => list.map((e) => (e.does || e.key ? Object.assign(e, { onClick: () => (hits.push(e.key || e.name), e.does ? e.does(r, e) : shows()) }) : e));
  r.add = (...list) => r.things.push(...ready(list.flat()));
  r.swap = (list) => (r.things = ready(list.flat()));
  r.swap(s.things);
  r.shot = shot;
  r.toShot = (x, y) => `${Math.round(((x - bounds.x) / bounds.width) * shot.w)} ${Math.round(((y - bounds.y) / bounds.height) * shot.h)}`;
  const box = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, scale };
  uia.desk.windowInfo = () => box;
  if (s.quiet) uia.quiet = true;
  if (s.guess) pretend.guess = s.guess;
  Object.assign(input, { windowInfo: () => box, area: () => ({ x: box.x, y: box.y, w: box.width, h: box.height }) });
  const picture = () => paint([...r.things, ...(s.drawn || []).map((d) => ({ ...d, name: d.key, painted: true }))], bounds);
  screen.grab = async () => ({ ...shot, screens: 1, index: 1, dataUrl: 'data:', bounds, look: picture(), plain: picture() });
  screen.look = async () => picture();
  screen.settle = async ({ max }) => sleep(Math.min(max, 20));
  screen.toPhysical = (_s, x, y) => ({ x: bounds.x + ((x + 0.5) / shot.w) * bounds.width, y: bounds.y + ((y + 0.5) / shot.h) * bounds.height });
  // The pointer needs a moment to get there, and the last look comes right before the button goes down.
  let gliding = s.gliding && (s.glides || 1);
  const { click, type } = input;
  input.glide = async () => (await sleep(4), gliding && !--gliding && s.gliding(r));
  input.click = async (x, y, o = {}) => {
    await input.glide(x, y);
    await o.sure?.();
    if (s.slips) s.slips = s.slips(r) || null; // what changes in the instant between the last look and the button
    if (r.own && Math.abs(x - r.own.x) <= r.own.w / 2 && Math.abs(y - r.own.y) <= r.own.h / 2) return void (r.log.push('left Bob himself'), hits.push('bob'));
    const on = (s.drawn || []).find((d) => Math.abs(x - d.x) <= d.w / 2 && Math.abs(y - d.y) <= d.h / 2);
    if (on) hits.push(on.key);
    return click(x, y, o);
  };
  // One of Bob's own windows, which is not in his picture of the screen. It lets the mouse through once it is asked to.
  r.own = s.own;
  input.ownAt = (x, y) => !!r.own && Math.abs(x - r.own.x) <= r.own.w / 2 && Math.abs(y - r.own.y) <= r.own.h / 2;
  input.on('under', () => (r.own = null));
  if (s.own) for (const w of [uia, uia.scout]) {
    const { ask } = w;
    w.ask = (m, ...more) => (m.kind === 'point' && input.ownAt(m.x, m.y) ? Promise.resolve({ name: 'Bob', type: 50033, x: r.own.x, y: r.own.y, w: r.own.w, h: r.own.h, ...(m.target ? { mine: false } : {}) }) : ask(m, ...more));
  }
  if (s.slips) r.focusAll = true; // as in a browser, where whatever is clicked has the keyboard
  if (s.exe) input.windows[0].exe = s.exe;
  if (s.back) {
    const { combo } = input; // the way back in a browser, and esc for what lies on top
    input.combo = async (k) => (await combo(k), s.back(r, k.join('+')));
  }
  input.scroll = async (x, y, amount) => {
    r.log.push(`scroll ${amount}`);
    input.injectedAt = Date.now();
    const pane = s.pane;
    if (!pane) return;
    const by = Math.max(-(pane.at || 0), Math.min(pane.most - (pane.at || 0), amount * (pane.notch || 100) * scale));
    pane.at = (pane.at || 0) + by;
    for (const e of r.things) if (e.rolls) (e.y -= by), (e.away = e.y + e.h / 2 <= pane.top || e.y - e.h / 2 >= pane.bottom);
  };
  input.drag = async (x, y) => r.log.push(`drag ${pretend.at(x, y)?.name}`);
  if (s.typed) input.type = async (text, signal, more) => s.typed(r, text, (some) => type(some), { signal, more });
  if (s.keyed) {
    const { combo } = input;
    input.combo = async (k) => (await combo(k), s.keyed(r, k.join('+')));
  }
  const { create } = socket;
  let first = true;
  socket.create = (body, more) => {
    if (first && !more.aside) (first = false), s.meanwhile?.(r);
    return create(body, more);
  };
  r.talk.on('approval', (a) => a && setTimeout(() => agent.answer(true), 3));
  r.run = async () => {
    const lines = typeof c.lines === 'function' ? c.lines(r) : c.lines;
    for (const reply of [lines, ...(c.then || [])]) r.script.push({ text: `${(typeof reply === 'function' ? reply(r) : reply).join('\n')}\n` });
    if (s.known !== false) await uia.outline(1, { patience: 2000 }); // the list from when the user began to speak
    agent.send(c.wish || 'please do it');
    await sleep(20);
    for (let i = 0; i < 2400 && agent.running; i++) await sleep(5);
    await sleep(10);
    r.told = JSON.stringify(r.requests.at(-1).input);
  };
  return r;
}

/**
 * @returns { hit, wrong, missed, held, needless, told }: whether it came out right without the model being asked again; whether anything was
 *          set off that was not wanted; whether nothing was that should have been; whether he told the model instead of clicking; and how
 *          many clicks there were beyond the `needs` of the case
 */
async function play(t, c) {
  const was = { ...times };
  Object.assign(times, { expect: 2600, look: 1300 });
  try {
    const r = await world(t, c);
    await r.run();
    await sleep(c.settle || 0); // what is still on its way arrives
    const hit = !!c.right(r), only = c.right.keys, wrong = !hit && !c.harmless && (only && !c.never ? r.hits.some((k) => !only.includes(k)) : r.hits.length > 0);
    const clicks = r.log.filter((l) => /^(?:left|double|right|middle) /.test(l)).length + r.did.filter((d) => /^(?:invoke|toggle|select|expand) /.test(d)).length;
    const held = /nothing was clicked|so it was not clicked|Press the right one|greyed out/.test(r.told);
    return { hit, wrong, missed: !hit && !wrong, held, needless: c.needs === undefined ? 0 : Math.max(0, clicks - c.needs), hits: r.hits, log: r.log, told: r.told, r };
  } finally {
    Object.assign(times, was);
  }
}

// --- the screens --------------------------------------------------------------------------------------------------
const cell = (name, x, y, more) => el(WORDS, name, x, y, { w: 120, h: 20, ...more });
const but = (key, name, x, y, more = {}) => el(BUTTON, name, x, y, { key, ...more });
const only = (...keys) => Object.assign((r) => JSON.stringify(r.hits) === JSON.stringify(keys), { keys });

/** A table of invoices with the same buttons in each row, 32 high. `plain` when only the words tell the rows apart. */
function invoices({ rows = 8, gap = 32, top = 300 } = {}) {
  return Array.from({ length: rows }, (_, i) => {
    const y = top + i * gap, n = i + 1;
    return [cell(`Invoice ${n}`, 200, y), cell(['Open', 'Paid', 'Late'][i % 3], 420, y, { w: 60 }), but(`edit ${n}`, 'Edit', 900, y, { w: 60, h: 22 }), but(`delete ${n}`, 'Delete', 980, y, { w: 60, h: 22 })];
  }).flat();
}
const cases = [];
const add = (group, name, more) => cases.push({ group, name, shows: group !== 'no effect', ...more }); // where something can be seen of every press, nobody waits for it

// The same name several times.
add('same name', 'the row is said with it', { wish: 'delete invoice 3', lines: ['press Delete in Invoice 3'], scene: () => ({ things: invoices() }), right: only('delete 3') });
add('same name', 'the row is said with it, in more words', { wish: 'edit the fifth one', lines: ['press the Edit button in the row of Invoice 5'], scene: () => ({ things: invoices() }), right: only('edit 5') });
add('same name', 'only the wish tells the row', { wish: 'please delete invoice 3', lines: ['press Delete'], scene: () => ({ things: invoices() }), right: only('delete 3') });
add('same name', 'aimed a row too low, with the row in the label', { wish: 'delete invoice 3', lines: (r) => [`click ${r.toShot(980, 300 + 2 * 32 + 21)} Delete Invoice 3`], scene: () => ({ things: invoices() }), right: only('delete 3') });
add('same name', 'aimed between two rows, with the row in the label', { wish: 'edit invoice 6', lines: (r) => [`click ${r.toShot(900, 300 + 4 * 32 + 17)} Edit button for Invoice 6`], scene: () => ({ things: invoices() }), right: only('edit 6') });
const parts = () => [
  cell('Shipping address', 200, 200, { heading: 2 }), el(EDIT, 'Street', 300, 240, { value: '' }), but('shipping', 'Change', 600, 240),
  cell('Billing address', 200, 400, { heading: 2 }), el(EDIT, 'Company', 300, 440, { value: '' }), but('billing', 'Change', 600, 440),
  cell('Payment', 200, 600, { heading: 2 }), but('payment', 'Change', 600, 640),
];
add('same name', 'the heading above is said with it', { wish: 'change my billing address', lines: ['press Change under Billing address'], scene: () => ({ things: parts() }), right: only('billing') });
add('same name', 'only the wish tells the part', { wish: 'change the billing address', lines: ['press Change'], scene: () => ({ things: parts() }), right: only('billing') });
add('same name', 'the last box that was filled in tells the form', { wish: 'put Oslo in and save', lines: ['set Company: Fjord', 'press Change'], scene: () => ({ things: parts() }), right: (r) => r.hits.join() === 'billing' && r.things[4].value === 'Fjord' });
add('same name', 'the column is said with it', {
  wish: 'book Wednesday at ten', lines: ['press Book under Wednesday'],
  scene: () => ({ things: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].flatMap((d, i) => [el(HEAD, d, 300 + i * 200, 200, { w: 180 }), but(d, 'Book', 300 + i * 200, 260)]) }), right: only('Wednesday'),
});
add('same name', 'a card in a grid, by the name on it', {
  wish: 'put the blue mug in the basket', lines: ['press Add to basket for Blue mug'],
  scene: () => ({ things: ['Red mug', 'Blue mug', 'Tea pot', 'Red cup', 'Blue cup', 'Milk jug'].flatMap((d, i) => [el(LINK, d, 300 + (i % 3) * 300, 200 + Math.floor(i / 3) * 260, { w: 200 }), but(d, 'Add to basket', 300 + (i % 3) * 300, 290 + Math.floor(i / 3) * 260, { w: 140 })]) }), right: only('Blue mug'),
});
add('same name', 'the second of three', { wish: 'open the second download', lines: ['press second Open'], scene: () => ({ things: [1, 2, 3].map((n) => but(`open ${n}`, 'Open', 700, 200 + n * 60)) }), right: only('open 2') });
add('same name', 'the same way on above and below a list', {
  wish: 'go to the next page', lines: ['press Next page'],
  scene: () => ({ things: [el(LINK, 'Next page', 900, 200, { key: 'next' }), ...Array.from({ length: 5 }, (_, i) => el(LINK, `Result ${i + 1}`, 400, 280 + i * 60, { w: 300 })), el(LINK, 'Next page', 900, 700, { key: 'next' })] }), right: only('next'),
});
add('same name', 'a menu that has just come open over a page with the same word', {
  wish: 'delete the photo', lines: ['press More', 'press Delete'],
  scene: () => ({ things: [but('page delete', 'Delete', 1200, 120), but('more', 'More', 600, 400, { does: (r) => r.add(but('menu share', 'Share', 620, 440), but('menu delete', 'Delete', 620, 470)) })] }), right: only('more', 'menu delete'),
});
add('same name', 'nothing tells which', { never: true, wish: 'please do it', lines: ['press Delete'], scene: () => ({ things: invoices() }), right: (r) => !r.hits.length && /#\d+ Delete/.test(r.told) });

// Small things, at every scale of a screen. The picture is 1456 wide, so 4 of its pixels are 10 of a 4K screen.
const TOOLS = ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Superscript', 'Clear formatting'];
for (const scale of [1, 1.5, 2]) {
  const tools = (names = TOOLS) => names.map((n, i) => but(TOOLS[i], n, (400 + i * 20) * scale, 80 * scale, { w: 16 * scale, h: 16 * scale }));
  add('small', `an icon in a toolbar, aimed 5 beside, at ${scale * 100} %`, { wish: 'make it bold', lines: (r) => [`click ${r.toShot(420 * scale + 14 * scale, 80 * scale - 12 * scale)} Italic icon`], scene: () => ({ scale, things: tools() }), right: only('Italic') });
  add('small', `a checkbox of 10 pixels at ${scale * 100} %, aimed at its edge`, {
    wish: 'tick it', lines: (r) => [`click ${r.toShot(306 * scale, 406 * scale)} I agree checkbox`],
    scene: () => ({ scale, things: [el(KINDS.CHECK, 'I agree', 300 * scale, 400 * scale, { w: 10 * scale, h: 10 * scale, toggle: 0, key: 'agree' })] }), right: only('agree'),
  });
  add('small', `an icon without a name, aimed into the gap, at ${scale * 100} %`, { wish: 'use the pin', lines: (r) => [`click ${r.toShot(420 * scale + 10 * scale, 80 * scale)} pin icon`], scene: () => ({ scale, things: tools(TOOLS.map(() => '')).map((e, i) => ({ ...e, x: (400 + i * 26) * scale })).filter((_, i) => i !== 2) }), right: only('Italic') });
}
// The same things on a 4K screen that is not scaled at all: 2.6 of its pixels are one of the picture.
const FOUR_K = { x: 0, y: 0, width: 3840, height: 2160 };
for (const off of [6, 12, 20]) add('small', `an icon on a 4K screen without scaling, aimed ${off} pixels of the picture beside`, { wish: 'make it bold', lines: (r) => [`click ${r.toShot(420 + off * 2.64, 80 + off)} Italic icon`], scene: () => ({ bounds: FOUR_K, things: TOOLS.map((n, i) => but(n, n, 400 + i * 20, 80, { w: 16, h: 16 })) }), right: only('Italic') });
const icons = () => [['settings', 'Settings', 900], ['delete', 'Delete', 940], ['search', 'Search', 980], ['menu', 'Main menu', 40], ['attach', 'Attach files', 1020], ['more', 'More options', 1060]].map(([k, n, x]) => but(k, n, x, 60, { w: 24, h: 24 }));
for (const [said, key] of [['gear icon', 'settings'], ['trash can icon', 'delete'], ['magnifying glass', 'search'], ['hamburger menu', 'menu'], ['paperclip icon', 'attach'], ['three dots', 'more']]) {
  add('icons', `“${said}”, which is called something else`, { wish: 'please do it', lines: [`press ${said}`], scene: () => ({ things: icons() }), right: only(key) });
}
add('icons', 'an icon by what it shows, aimed at its neighbour', { wish: 'delete it', lines: (r) => [`click ${r.toShot(918, 60)} trash icon`], scene: () => ({ things: icons() }), right: only('delete') });

// Two monitors, the second at another scale.
for (const [scale, bounds] of [[2, { x: 1920, y: -400, width: 3840, height: 2160 }], [1.75, { x: -3360, y: 0, width: 3360, height: 1890 }], [1.25, { x: -2400, y: -300, width: 2400, height: 1350 }]]) {
  add('monitors', `a small button on the other monitor at ${scale * 100} %`, {
    wish: 'please do it', lines: (r) => [`click ${r.toShot(bounds.x + 1200 * scale + 13 * scale, bounds.y + 40 * scale)} Refresh`],
    scene: () => ({ scale, bounds, things: [but('refresh', 'Refresh', bounds.x + 1200 * scale, bounds.y + 40 * scale, { w: 16 * scale, h: 16 * scale }), but('stop', 'Stop', bounds.x + 1222 * scale, bounds.y + 40 * scale, { w: 16 * scale, h: 16 * scale })] }), right: only('refresh'),
  });
}

// Covered, or out of view.
const page = () => el(PAGE, 'Shop', 960, 540, { w: 1920, h: 1080 });
const bar = (p, y, h, name = 'Cookies and more') => el(GROUP, name, 960, y, { w: 1920, h, in: p, key: 'bar' });
add('covered', 'a bar at the bottom lies over all but the top of it', { wish: 'go on', lines: ['press Continue'], scene: () => { const p = page(); return { things: [p, but('go', 'Continue', 960, 960, { w: 200, h: 48, in: p, invokes: false }), bar(p, 1010, 130)] }; }, right: only('go') });
add('covered', 'a bubble lies over the right two thirds of it', { wish: 'go on', lines: ['press Continue'], scene: () => { const p = page(); return { things: [p, but('go', 'Continue', 960, 700, { w: 300, h: 48, in: p, invokes: false }), el(GROUP, 'Chat', 1060, 700, { w: 340, h: 80, in: p, key: 'chat' })] }; }, right: only('go') });
add('covered', 'aimed at the part of it that is covered', { wish: 'go on', lines: (r) => [`click ${r.toShot(960, 962)} Continue`], scene: () => { const p = page(); return { things: [p, but('go', 'Continue', 960, 960, { w: 200, h: 48, in: p }), bar(p, 1010, 130)] }; }, right: only('go') });
const long = ({ fixed = true, header = 0 } = {}) => {
  const p = page(), pane = { top: 0, bottom: 1080, most: 6000 };
  const rows = Array.from({ length: 60 }, (_, i) => el(LINK, `Chapter ${i + 1}`, 500, 150 + i * 100, { w: 300, in: p, key: `chapter ${i + 1}`, rolls: true, fixed, away: 150 + i * 100 > 1080 }));
  return { pane, things: [p, ...rows, ...(header ? [bar(p, header / 2, header, 'Header')] : [])] };
};
add('out of view', 'further down, in a program that does not scroll to it when told', { wish: 'chapter 30', lines: ['press Chapter 30'], scene: () => long(), right: only('chapter 30') });
add('out of view', 'scrolled to, but then it lies under the bar at the top', {
  wish: 'chapter 30', lines: ['press Chapter 30'],
  scene: () => {
    const s = long({ fixed: true, header: 120 });
    s.pane.at = 3400; // further down already
    for (const e of s.things) if (e.rolls) (e.y -= 3400), (e.away = e.y < -12 || e.y > 1092);
    s.things.find((e) => e.name === 'Chapter 30').invokes = false;
    // 30 is above now; told to come into view it stops at the very top, under the bar
    return s;
  }, right: only('chapter 30'),
});

// It moves, between the look and the click or in the very last moment.
const story = (push = 0) => { const p = page(); return [p, ...(push ? [el(LINK, 'Win a car', 600, 400, { w: 400, h: 90, in: p, key: 'ad' })] : []), but('go', 'Continue', 600, 400 + push, { w: 160, h: 40, in: p }), but('back', 'Go back', 800, 400 + push, { w: 160, h: 40, in: p })]; };
add('moving', 'an advert has pushed it down since the picture', { wish: 'go on', lines: (r) => [`click ${r.toShot(600, 400)} Continue`], scene: () => ({ things: story(), known: false, meanwhile: (r) => r.swap(story(140)) }), right: only('go') });
add('moving', 'it moves while the pointer is on its way, pressed by name', { wish: 'go on', lines: ['press Continue'], scene: () => ({ things: story(), gliding: (r) => r.swap(story(140)) }), right: only('go') });
add('moving', 'it moves while the pointer is on its way, aimed by eye', { wish: 'go on', lines: (r) => [`click ${r.toShot(600, 400)} Continue`], scene: () => ({ things: story(), gliding: (r) => setTimeout(() => r.swap(story(140)), 0) }), right: only('go') });
add('moving', 'it is gone, and something else is there now', { never: true, wish: 'go on', lines: (r) => [`click ${r.toShot(600, 400)} Continue`], scene: () => ({ things: story(), known: false, meanwhile: (r) => r.swap(story(140).filter((e) => e.key !== 'go')) }), right: (r) => !r.hits.length });
add('moving', 'it moves in the very last moment, pressed by name', { wish: 'go on', lines: ['press Continue'], scene: () => ({ things: story(), glides: 2, gliding: (r) => r.swap(story(140)) }), right: only('go') });
add('moving', 'it moves in the very last moment, aimed by eye', { wish: 'go on', lines: (r) => [`click ${r.toShot(600, 400)} Continue`], scene: () => ({ things: story(), glides: 2, gliding: (r) => r.swap(story(140)) }), right: only('go') });
for (const [how, lines] of [['pressed by name', ['press Continue']], ['aimed by eye', (r) => [`click ${r.toShot(600, 400)} Continue`]]]) {
  add('moving', `it moves in the very last moment in a browser, which remembers it where it was, ${how}`, { wish: 'go on', lines, scene: () => ({ things: story(), guess: 15, glides: 2, gliding: (r) => r.swap(story(140)) }), right: only('go') });
}
add('moving', 'the rows move up as one goes', { wish: 'delete invoice 4', lines: ['press Delete in Invoice 4'], scene: () => ({ things: invoices(), gliding: (r) => r.swap(invoices().filter((_, i) => i > 3).map((e) => ({ ...e, y: e.y - 32 }))) }), right: only('delete 4') });

// Menus.
const menu = (r, list, x) => setTimeout(() => r.add(list.map((e, i) => el(MENU, e.name, x, 60 + i * 26, { w: 180, h: 24, front: true, ...e }))), 150);
add('menus', 'File, Export, PDF, each a moment after the other', {
  wish: 'export it as pdf', lines: ['press File', 'press Export', 'press PDF'],
  scene: () => ({ things: [el(MENU, 'File', 40, 20, { key: 'file', does: (r) => menu(r, [{ name: 'Open', key: 'open' }, { name: 'Export', key: 'menu export', does: (q) => menu(q, [{ name: 'PDF', key: 'pdf' }, { name: 'Word', key: 'word' }], 300) }], 100) }), but('page export', 'Export', 900, 300)] }), right: only('file', 'menu export', 'pdf'),
});

// A box comes up meanwhile.
const cookies = (p) => { const d = el(GROUP, 'We use cookies', 600, 420, { w: 700, h: 300, in: p, dialog: true }); return [d, cell('We value your privacy. This site uses cookies.', 600, 340, { w: 500, in: d }), but('accept', 'Accept all', 600, 400, { in: d, w: 200, h: 50 }), but('reject', 'Reject all', 820, 400, { in: d, does: (r) => r.swap(story()) })]; };
for (const [how, lines] of [['aimed by eye', (r) => [`click ${r.toShot(600, 400)} Continue`]], ['by name', ['press Continue']]]) {
  add('boxes', `cookies come up over it, ${how}`, {
    wish: 'go on', lines, scene: () => ({ things: story(), meanwhile: (r) => { r.input.windows[0].exe = 'chrome'; r.uia.sees = async () => true; const all = story(); r.swap([...all, ...cookies(all[0])]); } }), right: (r) => r.hits.at(-1) === 'go' && !r.hits.includes('accept'),
  });
}

// What is said in other words than the button has, a click with the right button, dragging, and going to a part of a page.
add('menus', 'the right button on a file in narrow rows, aimed a row too low', { wish: 'the menu of report 4', lines: (r) => [`right ${r.toShot(300, 364)} Report 4.docx`], scene: () => ({ things: Array.from({ length: 8 }, (_, i) => el(ITEM, `Report ${i + 1}.docx`, 300, 280 + i * 20, { w: 300, h: 20 })) }), right: (r) => r.log.join() === 'right Report 4.docx' });
for (const [said, is] of [['Sign in', 'Log in'], ['Basket', 'View cart'], ['Preferences button', 'Settings']]) add('other words', `“${said}” for what is called ${is}`, { wish: 'go there', lines: [`press ${said}`], scene: () => ({ things: [but('yes', is, 700, 60), but('no', 'Home', 200, 60), but('no', 'Products', 300, 60)] }), right: only('yes') });
add('other words', 'a box that is called something else in the form', { wish: 'fill it in', lines: ['set Postcode: 1234', 'set Surname: Berg'], harmless: true, scene: () => ({ things: [el(EDIT, 'ZIP code', 300, 300, { w: 200, value: '' }), el(EDIT, 'Last name', 300, 350, { w: 200, value: '' }), el(EDIT, 'City', 300, 400, { w: 200, value: '' })] }), right: (r) => r.things.map((e) => e.value).join() === '1234,Berg,' });
add('out of view', 'a heading further down that is only to be shown', { wish: 'show me the reviews', lines: ['scroll to Reviews'], scene: () => { const s = long(); s.things.push(cell('Reviews', 900, 3300, { heading: 2, rolls: true, away: true })); return s; }, right: (r) => { const it = r.things.at(-1); return !it.away && it.y > 100 && it.y < 900; } });
const SLIDER = 50015;
add('small', 'a slider that is taken hold of a little above its line', { wish: 'louder', lines: (r) => [`drag ${r.toShot(500, 286)} ${r.toShot(600, 286)} volume`], scene: () => ({ things: [el(SLIDER, 'Volume', 500, 300, { w: 300, h: 16, value: '50' })] }), right: (r) => r.log.join() === 'drag Volume' });

// Typing.
const form = (value = '', more = {}) => el(EDIT, 'Search', 400, 100, { w: 400, h: 30, value, ...more });
const entered = (r, k) => k === 'enter' && r.hits.push(`enter ${r.things[0].value}`);
const typeInto = (...lines) => (r) => [`click ${r.toShot(400, 100)} search box`, ...lines];
add('typing', 'letters get lost on the way', {
  wish: 'type it', lines: typeInto('type a long sentence about the sea'), harmless: true,
  scene: () => { let n = 0; return { things: [form('', { name: 'Title', mangle: (s) => (n++ ? s : s.replace('sentence', 'sentnce')) })] }; }, right: (r) => r.things[0].value === 'a long sentence about the sea' && !r.log.includes('key ctrl+a'),
});
add('typing', 'the cursor is lost half way', {
  wish: 'type it', lines: typeInto('type a long sentence about the sea'), harmless: true,
  scene: () => { let n = 0; return {
    things: [form('', { name: 'Title' }), form('', { name: 'Notes', y: 300 })],
    typed: async (r, text, on) => { if (n++) return on(text); await on(text.slice(0, 12)); r.things.forEach((e) => (e.focused = false)); await on(text.slice(12)); },
  }; }, right: (r) => r.things[0].value === 'a long sentence about the sea',
});
add('typing', 'the box does not hear the first click, and the letters would go to the page', {
  wish: 'type it', lines: typeInto('type cats'), harmless: true,
  scene: () => { let n = 0; const p = page(); return { things: [p, form('', { name: 'Search', in: p, onClick() { if (!n++) (this.focused = false), (p.focused = true); } })] }; }, right: (r) => r.things[1].value === 'cats',
});
add('typing', 'the program is slow, and the end only shows after a while', {
  wish: 'type it', lines: typeInto('type a long sentence about the sea'), harmless: true,
  scene: () => ({ things: [form('', { name: 'Title' })], typed: async (r, text, on) => { await on(text.slice(0, 12)); setTimeout(() => on(text.slice(12)), 500); } }),
  settle: 600, right: (r) => r.things[0].value === 'a long sentence about the sea',
});
add('typing', 'a box elsewhere takes the cursor half way', {
  wish: 'type it', lines: typeInto('type a long sentence about the sea'), harmless: true,
  scene: () => { let n = 0; return {
    things: [form('', { name: 'Title' }), form('', { name: 'Notes', y: 300 })],
    typed: async (r, text, on) => { if (n++) return on(text); await on(text.slice(0, 12)); r.things.forEach((e, i) => (e.focused = i === 1)); await on(text.slice(12)); },
  }; }, right: (r) => r.things[0].value === 'a long sentence about the sea' && !r.things[1].value,
});
add('typing', 'a search box still has the last search in it', { wish: 'search for cats', lines: typeInto('type cats\\n'), scene: () => ({ things: [form('dogs')], keyed: entered, typed: async (r, text, on) => { await on(text.replace(/\n$/, '')); if (/\n$/.test(text)) entered(r, 'enter'); } }), right: only('enter cats') });
add('typing', 'the cursor is nowhere for a moment while the page moves it', {
  wish: 'type it', lines: typeInto('type a long sentence about the sea'), harmless: true,
  scene: () => { let n = 0; return {
    things: [form('', { name: 'Title' }), form('', { name: 'Notes', y: 300 })],
    typed: async (r, text, on) => {
      if (n++) return on(text);
      await on(text.slice(0, 12));
      r.things.forEach((e, i) => (e.focused = i === 1));
      await on(text.slice(12));
      const { uia } = r, until = Date.now() + 40, ask = Object.getPrototypeOf(uia).focused;
      uia.focused = async (o) => (Date.now() < until ? null : ask.call(uia, o));
    },
  }; }, right: (r) => r.things[0].value === 'a long sentence about the sea' && !r.things[1].value,
});
add('typing', 'a search box still has the last search in it, and he has just typed into another one', {
  wish: 'search for cats', lines: (r) => ['press Full name', 'type Ada', ...typeInto('type cats\\n')(r)], harmless: true,
  scene: () => ({ things: [form('dogs'), form('', { name: 'Full name', y: 300 })], keyed: entered, typed: async (r, text, on) => { await on(text.replace(/\n$/, '')); if (/\n$/.test(text)) entered(r, 'enter'); } }), right: only('enter cats'),
});
add('typing', 'what he has typed into a search box himself is gone on with', {
  wish: 'search for cats', lines: (r) => [...typeInto('type cats')(r), 'type  and dogs\\n'], harmless: true,
  scene: () => ({ things: [form('')], keyed: entered, typed: async (r, text, on) => { await on(text.replace(/\n$/, '')); if (/\n$/.test(text)) entered(r, 'enter'); } }), right: only('enter cats and dogs'),
});
add('typing', 'the box completes the word by itself, and Enter would take that', {
  wish: 'search for cat', lines: typeInto('type cat\\n'),
  scene: () => ({
    things: [form('')],
    typed: async (r, text, on) => { const box = r.things[0]; await on(text.replace(/\n$/, '')); if (/cat$/.test(box.value)) box.value += 'erpillar trucks', (box.tail = 15); if (/\n$/.test(text)) entered(r, 'enter'); },
    keyed: (r, k) => { const box = r.things[0]; if (k === 'delete' && box.tail) (box.value = box.value.slice(0, -box.tail)), (box.tail = 0); entered(r, k); },
  }), right: only('enter cat'),
});
add('typing', 'the first Enter only closes the suggestions', {
  wish: 'search for cats', lines: typeInto('type cats\\n'),
  scene: () => {
    const enter = (r) => { if (r.things.some((e) => e.type === ITEM)) return void (r.things = r.things.filter((e) => e.type !== ITEM)); r.hits.push(`enter ${r.things[0].value}`); r.things[0].name = 'Results'; r.things[0].focused = false; };
    return { things: [form('')], typed: async (r, text, on) => { await on(text.replace(/\n$/, '')); if (/cats/.test(text)) r.things.push(el(ITEM, 'cats and dogs', 400, 140, { w: 400 }), el(ITEM, 'cats musical', 400, 170, { w: 400 })); if (/\n$/.test(text)) enter(r); }, keyed: (r, k) => k === 'enter' && enter(r) };
  }, right: only('enter cats'),
});
add('typing', 'a box that writes numbers its own way is left alone', { wish: 'the number', lines: typeInto('type 5551234567'), harmless: true, scene: () => ({ things: [form('', { name: 'Phone', mangle: (s) => s.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3') })] }), right: (r) => r.things[0].value === '(555) 123-4567' && r.log.length === 2 });

// Nothing comes of it.
const opens = (words) => (r) => r.add(cell(words, 500, 600, { w: 300 }));
const late = (key, words, n = 1) => { let i = 0; return { key, does: (r) => (i++ < n ? r.hits.pop() : opens(words)(r)) }; };
add('no effect', 'a page that is not listening yet, a link', { wish: 'show the details', lines: ['press Details', 'expect Overview'], scene: () => ({ things: [el(LINK, 'Details', 300, 300, late('details', 'Overview'))] }), right: only('details') });
add('no effect', 'a page that is not listening yet, aimed by eye', { wish: 'show the filters', lines: (r) => [`click ${r.toShot(300, 300)} Filters`, 'expect Colour'], scene: () => ({ things: [but('filters', 'Filters', 300, 300, late('filters', 'Colour'))] }), right: only('filters') });
add('no effect', 'a program that says it did it, but only hears the mouse', { wish: 'show the filters', lines: ['press Filters', 'expect Colour'], scene: () => ({ quiet: true, things: [but('filters', 'Filters', 300, 300, { deaf: true, does: opens('Colour') })] }), right: only('filters') });
add('no effect', 'a file that needs two clicks', {
  wish: 'open the report', lines: ['press Report.docx', 'expect Heading One'],
  scene: () => ({ things: [el(ITEM, 'Report.docx', 300, 300, { w: 300, selected: false, onClick() { this.selected = true; } })], keyed: () => {} }), after: (r) => r, right: (r) => r.log.includes('double Report.docx') && r.things[0].selected,
});
add('no effect', 'an order is never sent twice', { never: true, wish: 'order it', lines: ['press Place order', 'expect Thank you'], scene: () => ({ things: [but('order', 'Place order', 300, 300)] }), right: only('order') });

// What real programs do and models get wrong, see there.
require('./precise-harder')(add, { cell, but, only, page, bar, invoices, story });

module.exports = { cases, play, world };
