'use strict';
// Holograms: models in space above the desktop, which they can turn, take apart, cut open and
// ask about. Those of ../holo/models.js stand there at once and cost nothing; for anything else
// the model writes the parts, see ../packs/holo.js, and each appears as it is written.
//
//   show(model), start(title), add(line), finish(), current(), close(), act({ act, value }), tour()
//   replace(m) puts the same thing with other measures in its place, page(what, data) tells its page something, both for ./buildplan.js
//   change(wish) makes it taller, of wood, hollow ... see ../holo/change.js; undo(), redo(); solid(kind) writes it as a 3D file
//   seat(wish, monitor) moves and sizes it, see ../../renderer/seat.js; box() is where it is on the desktop
const { saveNew } = require('../save-once');
const path = require('path');
const { build, readPart, keyOf, linesOf } = require('../holo/parse');
// The ready ones are many lines that only a hologram needs: they are read when one is asked for.
const known = (what) => require('../holo/models').known(what);
const { mend } = require('../holo/mend');
const { wanted, change, take, BRIEF } = require('../holo/change');
const { understand, wantsTold, partOf, words } = require('../holo/phrases');
const { Once, dataIn } = require('../text/once');
const { fileName } = require('./canvas');
const { readBack } = require('../holo/files');
const { Keeper } = require('../placing/keeper');

const FRESH_MS = 60e3, NEAR_MS = 6 * 60e3; // how long "it" and "take it apart" are about the hologram
const SHOOT_MS = 20e3, IDLE_MS = 120e3, START_MS = 15e3, LETTER_MS = 62, LATE_MS = 7000, COUGH_MS = 2600;
const BACK = 20, REPAIR_USD = 0.004; // how many changes can be undone, and what a question for the last wrong parts may cost at most
const STAYS = new Set(['place', 'size', 'zoom', 'look', 'names', 'speed', 'around', 'view']);
const LIST = 'the solar system, a volcano, a beating heart, the brain, a skeleton, the lungs, DNA, a car engine, a jet engine, a watch, a lock, a guitar, a sailing ship, a bridge, a dinosaur, a black hole, or any atom and many molecules';

/** Whether there is something inside that a cut would show */
function opens(m) {
  if (m.open !== undefined || m.cut) return true;
  if (m.parts.some((p) => p.orbit || p.four)) return false;
  const big = m.parts.filter((p) => ['ball', 'shell', 'box', 'pipe', 'tube', 'dome', 'capsule', 'turned'].includes(p.shape) && p.finish !== 'glass' && !p.copies && !p.whole);
  const size = (p) => Math.min(...(p.points ? [Math.max(...p.points.map((q) => Math.abs(q[0] || 0)))] : p.size.slice(0, p.shape === 'pipe' ? 2 : 3)));
  return m.parts.some((p) => p.shape === 'shell') || big.some((b) => m.parts.some((p) => p !== b && !p.in && Math.hypot(...p.at.map((v, k) => v - b.at[k])) < size(b) * (b.shape === 'box' ? 0.4 : 0.8) && size(p) < size(b) * 0.85));
}

module.exports = (ctx) => {
  const { app, screen, settings, input, agent, talk, speaker, send } = ctx;
  let win = null, loaded = null, quitting = false, count = 0, gaveUp = 0; // when the graphics could not do it
  let item = null, draft = null; // what is up, and what the model is just writing
  let state = {}; // { apart, open, turn, names, look }
  let rects = [], over = false, holding = false, watch = null, idle = null, touched = null;
  const jobs = new Map();

  // ------------------------------------------------------------- the window ---
  const KIND = 'hologram', keeper = new Keeper(ctx, { name: 'holo', window: () => win, rect: () => rects[0] });
  ctx.reach?.add({ name: 'the hologram', level: 1, win: () => win, shown: () => !!item, away: () => close() });
  function open() {
    clearTimeout(idle);
    if (win && !win.isDestroyed()) return loaded;
    win = ctx.makeWindow('holo', { ...ctx.FLOATING, ...keeper.area(KIND), title: 'Bob hologram' });
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.setContentProtection(true); // Bob must see the screen underneath
    win.setIgnoreMouseEvents(true);
    win.on('close', (e) => {
      if (quitting) return;
      e.preventDefault();
      close();
    });
    const mine = win;
    // A page that never says it is ready must not keep anyone waiting.
    const late = setTimeout(() => mine === win && fail(true), START_MS);
    loaded = new Promise((resolve) => (win.ready = resolve)).then(() => (clearTimeout(late), tell('settings', settings.view())));
    mine.webContents.on('render-process-gone', () => mine === win && fail(false));
    return loaded;
  }
  const tell = (channel, data) => send(win, channel, data);
  function fail(never) {
    const up = !!item;
    win?.ready();
    lost();
    if (up) agent.emit('caption', { kind: 'done', text: never ? 'The graphics of this PC can’t show holograms.' : 'The graphics card let the hologram go. Ask me again.' });
  }
  /** The page or the graphics card gave up. */
  function lost() {
    const old = win;
    gaveUp = Date.now();
    clearInterval(watch);
    watch = win = item = teller = null;
    quiet();
    old?.destroy();
  }
  ctx.onQuit?.(() => {
    quitting = true;
    clearInterval(watch);
  });
  ctx.onSettings?.((s) => tell('settings', s));

  const pass = (through) => win && !win.isDestroyed() && win.setIgnoreMouseEvents(through);
  /** The window covers the screen, but takes the mouse only on the hologram itself, and never from Bob. */
  function track() {
    if (holding === 'move') return keeper.follow();
    if (!win || win.isDestroyed() || holding) return;
    const p = screen.getCursorScreenPoint(), b = win.getBounds(), x = p.x - b.x, y = p.y - b.y;
    const on = rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) && !(input.gliding || input.bobMovedLast);
    if (on !== over) pass(!(over = on));
  }
  input.on('glide', () => holding || (over && pass(!(over = false))));

  function appear() {
    if (!win || win.isDestroyed()) return;
    const a = keeper.area(KIND), b = win.getBounds();
    if (['x', 'y', 'width', 'height'].some((k) => a[k] !== b[k])) win.setBounds(a);
    if (!win.isVisible()) win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    ctx.windows().island?.moveTop?.();
    watch ||= setInterval(track, 50);
  }
  /** To a place, in a size or on another monitor, see ../../renderer/seat.js. */
  const seat = async (wish, d) => (item ? (used(), keeper.ask(wish, d)) : null);
  const { where, box } = keeper;
  function vanish() {
    keeper.leave();
    clearInterval(watch);
    watch = null;
    over = holding = false;
    rects = [];
    pass(true);
    win?.hide();
    // It holds a good deal of the graphics card's memory.
    clearTimeout(idle);
    idle = setTimeout(() => item || !win || (win.destroy(), (win = null)), IDLE_MS);
    idle.unref?.();
  }

  const listen = (name, fn) => ctx.listen(() => win, `holo:${name}`, fn);
  listen('ready', () => win?.ready()); // it may come after he has given it up
  listen('rect', (r) => (rects = Array.isArray(r) ? r.slice(0, 60) : []));
  listen('gone', () => item || vanish());
  listen('lost', (why) => fail(!!why?.never));
  listen('hold', (on) => {
    holding = on || false;
    if (on === true) state.turn = false; // whoever has it in hand looks at it from where they left it
    used();
    on || track();
  });
  listen('kept', ({ kind, at: how }) => keeper.keep(kind, how));
  listen('seated', (got) => (got.rect && (rects = [got.rect, ...rects.slice(1)]), keeper.seated(got))); // where it is now, before the slower "rect" says so
  listen('out', () => holding || (over && pass(!(over = false))));
  listen('pick', ({ id }) => (used(), endTour(), (picked = part(id) || null)));
  listen('act', ({ name }) => {
    if (!item) return;
    used();
    if (name === 'apart') act({ act: 'apart', value: state.apart ? 0 : 1 });
    else if (name === 'open') act({ act: 'open', value: state.open ? 0 : 1 });
    else if (name === 'spin') act({ act: 'turn', value: !state.turn });
    else if (name === 'names') act({ act: 'names', value: !state.names });
    else if (name === 'look') act({ act: 'look', value: { real: 'light', light: 'blueprint', blueprint: 'real' }[state.look] });
    else if (name === 'tour') going ? endTour() : tour();
    else if (name === 'save') save().then((file) => agent.emit('caption', { kind: 'done', text: `Saved to Pictures, in Bob: ${path.basename(file)}` }), (e) => console.error('Hologram:', e.message));
    else if (name === 'close') close();
  });
  listen('plan', (m) => (used(), item?.plan && ctx.parts?.buildplan?.press(m))); // the panel beside a building plan
  listen('made', ({ job, data, error }) => {
    const j = jobs.get(job);
    jobs.delete(job);
    if (error) j?.reject(new Error(error));
    else j?.resolve(Buffer.from(data));
  });
  talk.on?.('approval', (a) => tell('holo:room', { top: a ? 230 : 0 }));

  // ------------------------------------------------------------ what "it" means ---
  const front = () => {
    const id = input.listWindows().find((w) => w.front)?.id;
    return id === undefined ? null : Number(id);
  };
  const used = () => (touched = { at: Date.now(), front: front() });
  function attention() {
    if (!item) return { fresh: false, near: false };
    if (over || holding || going) return { fresh: true, near: true };
    // What was put on the board since then is what they mean.
    const board = ctx.parts?.canvas;
    if (board?.attention?.().fresh && (board.current()?.at || 0) > (touched?.at || 0)) return { fresh: false, near: false };
    if (!touched || front() !== touched.front) return { fresh: false, near: false };
    // Nor is "close it" about this once they have gone on to the pictures beside it.
    const ago = Date.now() - touched.at;
    return { fresh: ago < FRESH_MS && !(ctx.parts?.refs?.lately?.() > touched.at), near: ago < NEAR_MS };
  }

  // --------------------------------------------------------------- what is shown ---
  let onPage = { of: null, parts: [] }; // what the page has been given, so that nothing is given to it twice
  const bare = ({ parts, past, next, ...rest }) => rest;
  /** Puts all of it on the page. @param how 'show' as something new, 'swap' in place of what stands there, without a new entrance */
  function put(how) {
    onPage = { of: item, parts: item.parts.map((p) => JSON.stringify(p)) };
    tell(`holo:${how}`, { ...bare(item), parts: item.parts, seat: keeper.seat(KIND), keep: { apart: state.apart, open: state.open } });
  }
  /** Only what is new goes there. */
  function putMore() {
    if (onPage.of !== item) return; // the window is still opening, and gets all of it then
    for (const p of item.parts.slice(onPage.parts.length)) onPage.parts.push(JSON.stringify(p)), tell('holo:more', { part: p });
  }

  function show(m, { writing = false } = {}) {
    endTour();
    if (picked) (picked = null), does('pick', null);
    makeRoom();
    // It stands there already: once more from the front, but not all over again.
    if (item && !writing && !item.writing && item.id === m.id && !item.past?.length) {
      Object.assign(state, { apart: 0, open: item.open ? 1 : 0, turn: true });
      used();
      return open().then(() => {
        appear();
        for (const [how, value] of [['apart', 0], ['open', state.open], ['turn', true], ['reset']]) does(how, value);
      });
    }
    item = { ...m, key: ++count, opens: !writing && opens(m), writing };
    state = { apart: 0, open: m.open ? 1 : 0, turn: true, names: true, look: state.look || 'real' };
    const mine = item;
    used();
    return open().then(() => {
      if (item !== mine) return;
      appear();
      put('show');
      if (state.look !== 'real') tell('holo:do', { do: 'look', value: state.look });
    });
  }
  /** An explanation on the board would stand right behind it, and talk about something else. The shelf keeps it. */
  function makeRoom() {
    const board = ctx.parts?.canvas, told = !ctx.parts?.placing?.both() && agent.explainer?.now?.();
    if (told && board?.current?.()?.id === told.id) board.close(told.id);
  }

  function close() {
    if (!item) return false;
    endTour();
    item = picked = teller = null;
    tell('holo:close');
    setTimeout(() => item || !watch || vanish(), 900);
    return true;
  }

  /** What the model writes, part by part */
  function start(title) {
    // One that he knows by heart is better than any that is made up; what is written for it goes unread.
    const ready = known(title), id = keyOf(title);
    // Written once more, better or because the first reply broke off: the old one stands until the new one is whole.
    draft = { title, id, lines: [], epoch: talk.epoch, ready: !!ready, again: !ready && !!item && item.id === id };
    if (ready) show(ready);
    else if (!draft.again) open();
  }
  function add(line) {
    if (!draft) throw new Error('a line starting with | belongs under a hologram command');
    if (draft.ready) return;
    const about = /^about\s*:\s*(.+)$/i.exec(line), view = /^view\s*:\s*(.+)$/i.exec(line);
    if (about) return void (draft.about = about[1].slice(0, 200));
    if (view) return void (draft.open = /\bopen\b/i.test(view[1]) || undefined);
    if (!line.trim()) return;
    draft.lines.push(line);
    if (draft.again) return;
    const good = draft.lines.filter((l) => typeof readPart(l) !== 'string');
    if (!good.length) return;
    const { parts } = build(draft.title, good);
    if (!parts.length) return;
    if (!draft.up) {
      draft.up = true; // once: closed meanwhile, it stays away
      return void show({ id: draft.id, title: draft.title, parts, about: '', tilt: 0.25 }, { writing: true });
    }
    if (!item?.writing || item.id !== draft.id) return;
    item.parts = parts;
    putMore();
  }
  /** @returns what is wrong with it, for the model; throws when nothing can be shown */
  function finish() {
    if (!draft) return [];
    const { title, id, lines, about = '', open: cut, ready, again, epoch } = draft;
    draft = null;
    const tellIt = () => wantsTold(agent.wish || agent.request) && (teller = { item, epoch });
    if (ready) return tellIt(), [];
    let m;
    try {
      m = build(title, lines);
    } catch (e) {
      whole(); // what stands there from before stays, as it is
      throw e;
    }
    if (!item || item.id !== id || (!again && !item.writing)) return m.problems; // they have closed it already
    // What hangs in the air or lies hidden is put right here; only for the rest there is one small question.
    const right = mend(m);
    m.parts = right.parts;
    if (again) item = { key: ++count };
    Object.assign(item, m, { id, about, tilt: 0.25, open: cut, writing: false, opens: opens({ ...m, open: cut }) });
    // Written once more, it stays as they had it: apart, or cut open.
    if (!again) Object.assign(state, { apart: 0, open: cut ? 1 : 0 });
    else if (!item.opens || (state.apart && !item.cut)) state.open = 0;
    picked = null;
    const mine = item;
    open().then(() => {
      if (item !== mine) return;
      // A later line can change an earlier part: what goes round something that had no name yet.
      const same = onPage.of === mine && mine.parts.length === onPage.parts.length && mine.parts.every((p, i) => JSON.stringify(p) === onPage.parts[i]);
      if (!same) return put('swap');
      tell('holo:more', { done: true, model: bare(mine) });
      if (cut) does('open', 1);
    });
    tellIt();
    if (right.wrong.length || m.problems.length) repair(mine, right.wrong, m.problems, lines);
    return m.problems;
  }

  // ---------------------------------------------------------- what the model is asked for besides ---
  let asked = 0; // what the questions of this part have cost
  const once = new Once({ socket: agent.socket, settings, session: () => agent.thrift?.session, spend: (usd, kind, session) => ((asked += usd), talk.addCost?.(usd, true, null, kind, session)) });
  /** One small question, and never a second try. @returns what came back, or null */
  async function ask(brief, material, line, budget) {
    if (!settings.key?.() || (Number.isFinite(agent.limit) && (agent.spent || 0) + budget > agent.limit)) return null;
    try {
      return (await once.data(brief, material, line, { read: (t) => dataIn(t) || { none: true } })) || null;
    } catch (e) {
      return console.error('Hologram:', e.message), null;
    }
  }
  /** The parts that nobody here can put right: far off, or written so that they could not be read. Once for each hologram. */
  async function repair(mine, wrong, problems, lines) {
    const bad = [...wrong.map((w) => `${w.name}: it ${w.why}`), ...problems].slice(0, 10), near = linesOf(mine.parts).slice(0, 60);
    if (!bad.length || bad.length > Math.max(4, lines.length / 2)) return; // that much is not mended by a few lines
    const got = await ask(BRIEF, { model: near.join('\n'), wrong: bad.join('\n'), 'as it was written': lines.filter((l) => typeof readPart(l) === 'string').slice(0, 10).join('\n') || '-' }, `This is ${mine.title}. Write the wrong parts anew, and nothing else.`, REPAIR_USD), made = item === mine && !mine.past?.length && take(mine, got);
    if (!made) return;
    mine.parts = mend({ title: mine.title, parts: made.parts }).parts;
    mine.opens = opens(mine);
    open().then(() => item === mine && put('swap'));
  }

  // ------------------------------------------------------------------- changed by saying so ---
  /** Puts other parts in the place of those that are there. */
  function turnInto(parts, { cut, part: id } = {}) {
    const fresh = parts.filter((p) => !item.parts.some((q) => q.id === p.id)).map((p) => p.id);
    Object.assign(item, { parts });
    item.opens = opens(item);
    if (!item.opens) state.open = 0;
    else if (cut) (state.open = 1), (state.apart = 0);
    endTour();
    picked = null;
    const mine = item;
    open().then(() => {
      if (item !== mine) return;
      onPage = { of: item, parts: item.parts.map((p) => JSON.stringify(p)) };
      tell('holo:swap', { ...bare(item), parts: item.parts, seat: keeper.seat(KIND), keep: { apart: state.apart, open: state.open }, fresh: fresh.length ? fresh : id ? [id] : [] });
    });
    used();
  }
  /** The same thing worked out anew, as a building plan with other measures: it takes the place of the old one. */
  function replace(m) {
    if (!item || item.writing) return void show(m);
    const { key } = item;
    item = { ...m, key, opens: opens(m), writing: false };
    turnInto(m.parts);
  }
  const keepOld = () => ((item.past ||= []).push(item.parts), item.past.length > BACK && item.past.shift(), (item.next = []));
  function undo() {
    if (!item?.past?.length) return null;
    (item.next ||= []).push(item.parts);
    turnInto(item.past.pop());
    return item.past.length ? 'One step back.' : 'It is as it was.';
  }
  function redo() {
    if (!item?.next?.length) return null;
    item.past.push(item.parts);
    turnInto(item.next.pop());
    return 'There it is again.';
  }
  /** @param w what they want, as wanted() has understood it  @returns what to say */
  async function remake(w) {
    if (w.act === 'undo') return undo();
    if (w.act === 'redo') return redo();
    if (w.act !== 'wish') {
      const made = change(item, w);
      if (!made) return null;
      if (made.parts) keepOld(), turnInto(made.parts, { cut: made.open, part: made.part });
      return made.say;
    }
    const mine = item, before = asked, lines = linesOf(mine.parts);
    if (!settings.key?.()) return 'For that I need your OpenAI key. Its size, color, material, a door, windows, a chimney or wheels I can change without it.';
    talk.emit?.('caption', { kind: 'say', text: `I’ll work that out. It costs about ${lines.length > 60 ? 'a cent' : 'half a cent'}.`, voice: '' });
    const got = await ask(BRIEF, { model: lines.slice(0, 160).join('\n') }, `This is ${mine.title}. They want: ${w.text}`, 0.01), made = got && item === mine && take(mine, got), paid = asked - before, cost = paid ? ` That cost ${paid < 0.001 ? 'less than 0.1' : (paid * 100).toFixed(1)}¢.` : '';
    if (got?.other === true) return null; // it was about something else of theirs, and goes on to whoever that is for
    if (item !== mine) return '';
    if (!made) return `That did not work out, so I left it as it was.${cost}`;
    const old = new Set(mine.parts.map((p) => JSON.stringify([p.name, p.at, p.size, p.points]))), only = new Set(made.parts.filter((p) => !old.has(JSON.stringify([p.name, p.at, p.size, p.points]))).map((p) => p.id));
    keepOld();
    turnInto(mend({ title: mine.title, parts: made.parts }, { only }).parts);
    return `${made.say ? made.say.replace(/[.!]*$/, '.') : 'Done.'}${cost}`;
  }
  /** What is still marked as being written is all that there will be. */
  function whole() {
    if (!item?.writing) return;
    Object.assign(item, { writing: false, opens: opens(item) });
    const mine = item;
    open().then(() => item === mine && tell('holo:more', { done: true, model: bare(mine) }));
  }
  let teller = null; // the one that they wanted explained
  agent.on?.('finished', () => {
    try {
      finish(); // cut off: what there is can be looked at
    } catch {}
    whole();
    const mine = teller;
    teller = null;
    // After what he says at the end of the job, which would push it out of the way
    if (mine) setTimeout(() => item && item === mine.item && talk.epoch === mine.epoch && !agent.running && !going && tour(), 400).unref?.();
  });

  // --------------------------------------------------------------- what is done to it ---
  const part = (id) => item?.parts.find((p) => p.id === id);
  let picked = null;
  const does = (what, value) => (tell('holo:do', { do: what, value }), used());

  /** @returns what to say about it, or null when it cannot be done */
  function act({ act: how, value, id }) {
    if (!item) return null;
    if (how === 'close') return close(), '';
    if (how === 'tour') return tour() ? '' : null;
    if (how === 'skip') return skip(value);
    // To move it, or look at it from closer by, is no reason to stop explaining it.
    if (!STAYS.has(how)) endTour();
    if (how === 'part') {
      const p = part(id);
      picked = p;
      does('pick', p.id);
      if (!p.note) talk.submit?.(`What is the ${p.name} of ${item.title}?`);
      return p.note ? `${p.name}. ${p.note}.` : '';
    }
    if (picked && !STAYS.has(how)) (picked = null), does('pick', null);
    if (how === 'open' && !item.opens) return value ? 'There is nothing inside this one. Try taking it apart.' : '';
    if (how === 'open' && value && state.apart) (state.apart = 0), does('apart', 0);
    if (how === 'apart' && value && state.open && !item.cut) (state.open = 0), does('open', 0);
    if (how in state) state[how] = value;
    if (how === 'freeze') state.turn = !value;
    does(how, value);
    if (how === 'size' || how === 'place') ctx.parts?.placing?.about('holo', how === 'size' ? { k: value } : { to: { h: String(value).replace('center', 'middle') } });
    return '';
  }

  /** One part out to the front and larger, or all of them back. @returns its name, or null when there is none like that */
  function bring(name, k = 0) {
    if (!item) return null;
    const p = name ? partOf(String(name).trim().replace(/^(?:the|its|your|my) /i, ''), item.parts) || part(name) : null;
    if (name && !p) return null;
    endTour();
    picked = p;
    tell('holo:do', { do: 'front', value: p?.id || null, k });
    used();
    return p ? p.name : '';
  }

  // ----------------------------------------------------------------- told part by part ---
  let going = null, cough = null; // the tour, and the wait after somebody made a sound in it
  const speaks = () => !!speaker && speaker.mode() !== 'off' && talk.active !== false;
  const at = () => going?.stops[going.i] || null; // the part that he is telling them about
  const unpick = () => item && tell('holo:do', { do: 'pick', value: null });
  function endTour() {
    clearTimeout(cough);
    if (!going) return;
    const { spoken } = going;
    quiet();
    if (spoken) speaker.stop();
    unpick();
  }
  function quiet() {
    clearTimeout(cough);
    clearTimeout(going?.timer);
    going = null;
  }
  /** Goes from part to part, by the voice or by reading time. */
  function tour() {
    const stops = item?.parts.filter((p) => !p.quiet && p.note).slice(0, 12) || [];
    if (!stops.length) return false;
    endTour();
    if (item.opens && !state.open && !state.apart) (state.open = 1), does('open', 1); // so that there is something to see
    walk(stops, -1);
    return true;
  }
  /** @param i where it begins; -1 is what there is to say about all of it */
  function walk(stops, i) {
    const mine = (going = { stops, i, spoken: false, timer: null }), wait = (fn, ms) => (mine.timer = setTimeout(() => going === mine && fn(), ms));
    const next = () => (mine.i++, go());
    /** Says it, and goes on when it has been heard to its end: a gap in the sound is not the end. */
    const say = (text) => {
      const least = 900 + text.length * LETTER_MS, from = Date.now();
      if (!speaks()) return void wait(next, Math.max(2600, least));
      mine.spoken = true;
      let begun = false, still = 0;
      speaker.say(text, { more: true });
      const look = () => {
        const now = Date.now(), rest = speaker.left?.() ?? 0;
        if (speaker.playing) (begun = true), (still = 0);
        else if (begun && !rest) still ||= now;
        if ((still && now - still > 380) || (!begun && now - from > LATE_MS + least) || now - from > 40e3) return next();
        wait(look, 120);
      };
      wait(look, 120);
    };
    const go = () => {
      const p = stops[mine.i];
      if (mine.i < 0) return item.about ? say(item.about) : next();
      if (!p) return quiet(), void does('pick', null);
      does('pick', p.id);
      say(`${p.name}. ${p.note}.`);
    };
    go();
  }
  /** Another stop of the tour than the next one */
  function skip(by) {
    if (!going) return null;
    const { stops, i } = going;
    endTour();
    walk(stops, Math.max(0, i + by));
    return '';
  }
  talk.on?.('stopped', () => {
    clearTimeout(cough);
    if (going) quiet(), unpick();
  });
  // They speak, or something else is said: he falls silent. If it was nothing, he goes on with the part he was at.
  speaker?.on?.('silence', () => {
    if (!going) return;
    const { stops, i } = going, mine = item, { epoch, request } = talk, from = Date.now();
    quiet();
    unpick();
    const look = () => {
      if (item !== mine || going || talk.epoch !== epoch || talk.request !== request || Date.now() - from > 20e3) return;
      if (talk.speaking || talk.held || talk.spoken?.length || agent.running || speaker.playing) return void (cough = setTimeout(look, 700));
      walk(stops, i);
    };
    cough = setTimeout(look, COUGH_MS);
  });

  /** Something that only the page can make: a picture, a 3D file. */
  const fromPage = (what, how = {}) => new Promise((resolve, reject) => {
    const job = ++count, timer = setTimeout(() => jobs.delete(job) && reject(new Error('the hologram did not answer')), SHOOT_MS);
    jobs.set(job, { resolve: (v) => (clearTimeout(timer), resolve(v)), reject: (e) => (clearTimeout(timer), reject(e)) });
    tell(`holo:${what}`, { job, ...how });
  });
  /** @returns the file in Pictures/Bob */
  async function save() {
    if (!item) throw new Error('there is no hologram');
    const title = item.title, data = await fromPage('shoot');
    const dir = path.join(app.getPath('pictures'), 'Bob');
    return (await saveNew(path.join(dir, `${fileName(`Hologram ${title}`)}.png`), data)).file;
  }

  /**
   * A 3D file of what stands there, in Documents/Bob. It is read back before he says so.
   * @param kind 'stl' for a printer or 'glb' with colours  @param o { size: how long the longest side (or `side`, 'x' | 'y' | 'z') is in mm, by: or how many mm one step of the model is }
   * @returns { file, size: [mm], triangles }
   */
  async function solid(kind = 'glb', o = {}) {
    if (!item) throw new Error('there is no hologram');
    const title = item.title, data = await fromPage('solid', { kind, ...o }), { size, triangles } = readBack(data, kind);
    return { file: (await saveNew(path.join(app.getPath('documents'), 'Bob', `${fileName(title)}.${kind}`), data)).file, size, triangles };
  }
  const long = (mm) => (mm >= 1000 ? `${Number((mm / 1000).toFixed(2))} m` : `${Number((mm / 10).toFixed(1))} cm`);
  async function saveSolid({ value: kind = 'glb', mm, side }) {
    try {
      const got = await solid(kind, item?.by ? { size: 0, by: item.by } : { size: mm || 100, side });
      return `Saved as a 3D file in your Documents, in Bob: ${path.basename(got.file)}. ${item?.by ? 'It has its real size.' : mm && side ? `It is ${long(mm)} ${{ x: 'wide', y: 'high', z: 'deep' }[side]}.` : `Its longest side is ${long(Math.max(...got.size))}${mm ? '' : ', but any program can change that'}.`}`;
    } catch (e) {
      console.error('Hologram:', e.message);
      return 'I could not make a 3D file of this one.';
    }
  }

  // ------------------------------------------------------------------- what they say ---
  talk.use?.({
    order: 8.01, // before the widgets and the board: with a hologram up, "take it apart" is about nothing else
    match(text, { wasAsked, practice } = {}) {
      const on = item && !item.writing ? { title: item.title, parts: item.parts, touring: !!going, ...attention() } : null;
      const found = understand(text, on), else_ = !found && on && !item.plan && !wasAsked && wanted(words(text), { ...on, changes: item.past?.length || 0, undone: item.next?.length || 0 });
      if (else_) return { care: else_.act === 'wish' ? 'soon' : 'now', run: async () => {
        const answer = await remake(else_);
        if (answer && else_.act !== 'undo') agent.remember('bob', `(Changed the hologram ${item?.title || ''}: ${answer.replace(/ That cost.*$/, '')})`);
        return answer === null ? null : { answer };
      } };
      if (!found) return null;
      if (wasAsked && !['show', 'which'].includes(found.act)) return null;
      if (found.act === 'which') return { care: 'soon', run: async () => ({ answer: `I know ${LIST} by heart. Anything else I build for you, it only takes a little longer.` }) };
      if (found.act === 'show') {
        const m = known(found.what);
        if (!m) return practice ? null : void open(); // the model builds it, and the window is there by then
        return { care: 'soon', run: async () => {
          await show(m);
          agent.remember('bob', `(${found.told ? 'Explained with' : 'Showed'} a hologram: ${m.title})`);
          return found.told && tour() ? { answer: '', known: `(Explaining it part by part on the hologram: ${m.title})` } : { answer: m.about || `Here is ${m.title}.` };
        } };
      }
      return {
        care: ['close', 'tour', 'skip'].includes(found.act) ? 'soon' : 'now',
        run: async () => {
          if (found.act === 'save') return { answer: await save().then(() => 'Saved to your pictures.', () => 'I could not save it.') };
          if (found.act === 'solid') return { answer: await saveSolid(found) };
          const placing = ctx.parts?.placing;
          if (found.act === 'size' && found.value && placing?.grow) return { answer: await placing.grow('holo', found.value) };
          const answer = act(found);
          return answer === null ? null : { answer };
        },
      };
    },
  });

  /** What the model is told when a conversation starts afresh */
  const about = () => (item ? `Floating over the screen, not in the screenshot: your hologram "${item.title}" with ${item.parts.filter((p) => !p.quiet).map((p) => p.name).slice(0, 24).join(', ')}.${picked ? ` They have picked ${picked.name}.` : at() ? ` You are explaining ${at().name} right now.` : ''}` : '');
  agent.lore?.push(({ texts, fresh }) => (item && (fresh || attention().near || /\b(?:hologram|3-?d|model)\b/i.test(texts.join(' '))) ? about() : ''));
  const api = { gaveUp: () => gaveUp, where, box, seat, bring, replace, page: (what, data) => item && (tell(`holo:${what}`, data), used()), back: () => keeper.back(), front: () => keeper.front(), show, start, add, finish, writing: () => !!draft, current: () => item, lately: () => (item && touched?.at) || 0, change: remake, undo, redo, solid, once, state: () => ({ ...state, picked: (picked || at())?.name || null, touring: !!going }), close, act, tour, save, known, attention, opens, get names() { return Object.keys(require('../holo/models').MODELS); } };
  agent.holo = api;
  return api;
};
module.exports.opens = opens;
