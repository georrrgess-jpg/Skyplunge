'use strict';
// "Show numbers", "press 14", "show the grid", "press and hold", "start scrolling": working the PC by voice where nothing
// has a name one could say. All of it on this PC, at once and for free. What is understood is in ../easier/numbers.js,
// and the numbers are drawn by renderer/signs.js, in the window that ./signals.js keeps on every monitor.
const { parse, holding, hands, things, place, part, middle } = require('../easier/numbers');
const { Outline, follow } = require('../outline');
const { assess } = require('../risk');

const LOOK_MS = 700, SETTLE_MS = 380, HOLD_MOST_MS = 60e3, ROLL_MS = [0, 420, 190, 80];
const DEED = { press: 'Pressed', double: 'Double-clicked', right: 'Opened the menu of', point: 'The mouse is on', focus: 'The cursor is in' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = (ctx) => {
  const { talk, agent, input, uia, eyes, screen, settings, toDip = (p) => p } = ctx;
  let up = null; // { kind: 'numbers', where, list, hwnds, at, keep } or { kind: 'grid', box, path, mark, display }
  let held = null, rolls = null, watch = null, turn = 0;
  const signs = () => ctx.parts.signals;
  const size = () => Math.round(14 * (ctx.textFactor?.() || 1));
  const about = () => ({ numbers: up?.kind === 'numbers' ? up.list.length : 0, grid: up?.kind === 'grid' });

  // --- numbers -----------------------------------------------------------------
  const front = () => input.foreground();
  /** The taskbar has no title and is in no list, so it is looked for where it stands: at the edges of the screen. */
  function taskbar() {
    const { bounds: b, scaleFactor: k = 1 } = eyes.current(), x = b.x * k, y = b.y * k, w = b.width * k, h = b.height * k;
    for (const [px, py] of [[x + w / 2, y + h - 8], [x + 8, y + h / 2], [x + w - 8, y + h / 2], [x + w / 2, y + 4]]) {
      const id = input.windowAt?.(Math.round(px), Math.round(py));
      if (id && input.area?.(id) && !input.listWindows().some((win) => win.id === id)) return id;
    }
    return 0;
  }
  async function take(where) {
    const ids = [where !== 'taskbar' && front(), where !== 'window' && taskbar()].filter(Boolean), found = [];
    for (const id of ids) {
      const o = await uia.outline(id, { max: 300, patience: 2500 });
      if (o?.items) found.push({ id, o });
    }
    const all = found.length > 1 ? new Outline([]) : found[0]?.o;
    if (found.length > 1) Object.assign(all, { items: found.flatMap((f) => f.o.items), spots: found.flatMap((f) => f.o.spots || []) });
    return { ids, list: all ? things(all) : [] };
  }
  const shape = () => (up?.ids || []).map((id) => { const w = input.windowInfo(id) || {}; return [id, w.x, w.y, w.width, w.height, input.titleOf?.(id)].join(); }).join('|') + (up?.where === 'taskbar' ? '' : `|${front()}`);

  function draw() {
    const displays = screen.getAllDisplays();
    const on = up.list.map((t) => ({ ...t, at: toDip({ x: t.x, y: t.y }), corner: toDip({ x: t.x + t.w / 2, y: t.y + t.h / 2 }) }));
    for (const d of displays) {
      const b = d.bounds, here = on.filter(({ at }) => at.x >= b.x && at.x < b.x + b.width && at.y >= b.y && at.y < b.y + b.height);
      const list = here.map((t) => ({ n: t.n, x: t.at.x - b.x, y: t.at.y - b.y, w: Math.max(4, (t.corner.x - t.at.x) * 2), h: Math.max(4, (t.corner.y - t.at.y) * 2) }));
      signs()?.show(d, 'numbers', { labels: place(list, { w: b.width, h: b.height }, size()), size: size() });
    }
  }
  async function show(where, keep = up?.keep || false) {
    const mine = ++turn;
    const { ids, list } = await take(where);
    if (mine !== turn) return null;
    if (!list.length) return hide(), { none: true };
    up = { kind: 'numbers', where, ids, list, keep, at: Date.now() };
    up.shape = shape();
    draw();
    look();
    return { n: list.length };
  }
  /** Scrolled, moved or another window in front: the numbers go along when they are to stay, and else they go. */
  function look() {
    clearTimeout(watch);
    watch = setTimeout(async () => {
      if (up?.kind !== 'numbers') return;
      if (shape() !== up.shape) return up.keep || up.renews ? void (await show(up.where).catch(hide)) : hide();
      look();
    }, LOOK_MS);
    watch.unref?.();
  }
  function hide() {
    turn++;
    clearTimeout(watch);
    if (up) signs()?.clear('numbers'), signs()?.clear('grid');
    up = null;
  }

  /** Where it is now: a page scrolls and a list grows between the number and the word for it. */
  async function still(t) {
    const old = up.list, now = await take(up.where);
    const same = now.list.length === old.length ? now.list[t.n - 1] : null;
    if (same && same.name === t.name && same.type === t.type && Math.hypot(same.x - t.x, same.y - t.y) < 40) return same;
    return follow({ ...t, name: t.name || '' }, old, now.list);
  }
  async function allowed(t, how) {
    if (!['press', 'double'].includes(how) || settings.get('approval') === 'never') return true;
    const question = assess({ op: 'click' }, { windowTitle: input.titleOf?.(up?.ids?.[0]) || '', elementName: t.name });
    return !question || (await agent.askApproval(question)).yes;
  }
  const called = (t) => (t.name ? `“${t.name.slice(0, 60)}”` : `number ${t.n}`);

  async function onNumber(r) {
    const t = up.list[r.n - 1], to = r.to ? up.list[r.to - 1] : null;
    if (!t || (r.to && !to)) return { answer: `There is no ${t ? r.to : r.n}. The numbers go up to ${up.list.length}.` };
    if (r.act === 'what') return { answer: ctx.parts.tell?.thing(t) || called(t) };
    const at = await still(t);
    if (!at) {
      await show(up.where);
      return { answer: up ? 'That has moved. These are the new numbers.' : 'That is no longer there.' };
    }
    if (!(await allowed(at, r.act))) return { answer: 'Okay, I won’t.' };
    const keep = up.keep, where = up.where;
    signs()?.ring?.(r.n);
    if (r.act === 'press') await input.click(at.x, at.y);
    else if (r.act === 'double') await input.click(at.x, at.y, { count: 2 });
    else if (r.act === 'right') await input.click(at.x, at.y, { button: 'right' });
    else if (r.act === 'point') await input.glide(at.x, at.y);
    else if (r.act === 'focus') await input.click(at.x, at.y);
    else if (r.act === 'hold') return hide(), hold({ mouse: true, at, s: r.s || 0 }, called(t));
    else if (r.act === 'drag') await input.drag(at.x, at.y, to.x, to.y);
    else if (r.act === 'scroll') await input.scroll(at.x, at.y, r.by, false);
    else if (r.act === 'type') {
      await input.click(at.x, at.y);
      await wait(60);
      await input.type(r.text);
    }
    const said = r.act === 'type' ? `Typed it in ${called(t)}.` : r.act === 'drag' ? `Dragged ${called(t)} to ${called(to)}.` : r.act === 'scroll' ? 'Scrolled.' : `${DEED[r.act]} ${called(t)}.`;
    // A menu or a box that it has opened needs numbers as well.
    hide();
    if (keep || ['press', 'right', 'scroll'].includes(r.act)) again(where, keep, r.act);
    return { answer: said, voice: r.act === 'type' || t.name ? undefined : '' };
  }
  async function again(where, keep, act) {
    const mine = ++turn;
    await wait(SETTLE_MS);
    if (mine !== turn || up) return;
    const { ids, list } = await take(where);
    if (mine !== turn || up || !list.length) return;
    const menu = list.some((t) => [50011].includes(t.type));
    if (!keep && act !== 'scroll' && !menu) return;
    up = { kind: 'numbers', where, ids, list, keep, at: Date.now() };
    up.shape = shape();
    draw();
    look();
  }

  // --- the grid -----------------------------------------------------------------
  function grid(path = []) {
    const d = up?.kind === 'grid' ? up.display : eyes.current(), b = { x: 0, y: 0, w: d.bounds.width, h: d.bounds.height };
    const box = path.reduce(part, b);
    if (box.w < 9 || box.h < 9) return false; // finer than anything one could want to hit
    if (up?.kind !== 'grid') hide();
    up = { kind: 'grid', display: d, path, box, mark: up?.mark };
    signs()?.show(d, 'grid', { box, size: size(), mark: up.mark ? { x: up.mark.x - d.bounds.x, y: up.mark.y - d.bounds.y } : null });
    return true;
  }
  /** In what the mouse goes by: physical pixels. */
  const spot = (box, d = up.display) => {
    const m = middle(box), p = { x: m.x + d.bounds.x, y: m.y + d.bounds.y };
    return { ...p, ...(ctx.toPhysical ? ctx.toPhysical(p) : screen.dipToScreenPoint?.(p) || p), dip: p };
  };
  async function onGrid(r) {
    const box = r.n ? part(up.box, r.n) : up.box, p = spot(box);
    if (r.act === 'zoom') return grid([...up.path, r.n]) ? true : { answer: 'That is as fine as it gets. Say “click”.' };
    if (r.act === 'out') return grid(up.path.slice(0, -1)), true;
    if (r.act === 'mark') return (up.mark = { ...p, x: p.dip.x, y: p.dip.y, at: p }), grid([]), { answer: 'Marked. Now go to where it should go and say “drop”.' };
    if (r.act === 'drop' || r.act === 'drag') {
      const from = r.act === 'drag' ? spot(part(up.box, r.n)) : up.mark?.at, to = r.act === 'drag' ? spot(part(up.box, r.to)) : p;
      if (!from) return { answer: 'Say “mark” first, where the drag begins.' };
      hide();
      await input.drag(from.x, from.y, to.x, to.y);
      return { answer: 'Dragged it.', voice: '' };
    }
    const hid = () => hide();
    if (r.act === 'hold') return hid(), hold({ mouse: true, at: p, s: r.s || 0 }, 'the mouse');
    hid();
    await wait(40);
    if (r.act === 'point') await input.glide(p.x, p.y);
    else {
      const name = await Promise.resolve(uia.nameAt?.(p.x, p.y)).catch(() => '');
      if (!(await allowed({ name: name || '' }, r.act))) return { answer: 'Okay, I won’t.' };
      await input.click(p.x, p.y, r.act === 'double' ? { count: 2 } : r.act === 'right' ? { button: 'right' } : {});
    }
    return { answer: r.act === 'point' ? 'The mouse is there.' : 'Clicked.', voice: '' };
  }

  // --- holding -------------------------------------------------------------------
  function letGo() {
    if (!held) return false;
    clearTimeout(held.timer);
    held.mouse ? input.button?.(false) : input.press(held.key, false);
    held = null;
    return true;
  }
  async function hold({ key, mouse, at, s, name }, what) {
    letGo();
    if (name) {
      const found = await Promise.resolve(uia.find?.(front(), [name])).catch(() => null);
      if (!found?.name) return null; // whoever sees the screen finds it
      [at, mouse, what] = [found, true, `“${found.name}”`];
    }
    if (mouse && !input.button) return null;
    if (at) await input.glide(at.x, at.y);
    if (mouse) input.button(true);
    else input.press(key, true);
    held = { key, mouse, timer: setTimeout(letGo, s ? s * 1000 : HOLD_MOST_MS) };
    held.timer.unref?.();
    return { answer: s ? `Holding ${what || (mouse ? 'the mouse button' : key)} for ${s} ${s === 1 ? 'second' : 'seconds'}.` : `Holding ${what || (mouse ? 'the mouse button' : key)}. Say “let go” when it’s enough.` };
  }

  // --- scrolling by itself --------------------------------------------------------
  function stopRolling() {
    if (!rolls) return false;
    clearTimeout(rolls.timer);
    rolls = null;
    return true;
  }
  function roll(down, speed) {
    stopRolling();
    rolls = { down, speed };
    const step = async () => {
      if (!rolls) return;
      await Promise.resolve(input.scroll(null, null, rolls.down ? 1 : -1, false)).catch(stopRolling);
      if (rolls) (rolls.timer = setTimeout(step, ROLL_MS[rolls.speed])).unref?.();
    };
    step();
    return { answer: `Scrolling ${down ? 'down' : 'up'}. Say “faster”, “slower” or “stop”.` };
  }
  async function mouse(r) {
    if (r.act === 'roll') return roll(r.down, r.speed);
    if (r.act === 'rollstop') return stopRolling(), { answer: 'Stopped.', voice: '' };
    if (r.act === 'rollspeed') return (rolls.speed = Math.max(1, Math.min(3, rolls.speed + r.by))), true;
    if (r.act === 'rollway') return (rolls.down = r.down ?? !rolls.down), true;
    const p = input.cursor();
    if (r.act === 'nudge') {
      const by = r.by * (eyes.current().scaleFactor || 1);
      await input.glide(p.x + (r.way === 'left' ? -by : r.way === 'right' ? by : 0), p.y + (r.way === 'up' ? -by : r.way === 'down' ? by : 0));
      return { answer: `Moved it ${r.way}.`, voice: '' };
    }
    const name = await Promise.resolve(uia.nameAt?.(p.x, p.y)).catch(() => '');
    if (!(await allowed({ name: name || '' }, 'press'))) return { answer: 'Okay, I won’t.' };
    await input.click(p.x, p.y, { button: r.button, count: r.count });
    return { answer: name ? `Clicked “${name.slice(0, 60)}”.` : 'Clicked.', voice: '' };
  }

  // --- what is said ---------------------------------------------------------------
  async function act(r) {
    if (r.act === 'hide') return hide(), { answer: 'They’re gone.', voice: '' };
    if (r.act === 'grid') return grid([]), { answer: 'Say a number to go closer, then “click”.', common: true };
    if (r.act === 'show' || r.act === 'keep') {
      const got = await show(r.where || up?.where || 'window', r.act === 'keep' || up?.keep || false);
      if (!got) return true;
      if (got.none) return grid([]), { answer: 'This window doesn’t tell me what is in it. Here is the grid instead: say a number, then “click”.' };
      if (r.act === 'keep') return { answer: 'I keep them on. Say “hide numbers” when you’re done.' };
      return { answer: `${got.n} ${got.n === 1 ? 'number' : 'numbers'}. Say one to press it, or “type hello in 7”.`, voice: r.tells ? undefined : `${got.n} numbers.`, common: true };
    }
    return up?.kind === 'grid' ? onGrid(r) : up ? onNumber(r) : null;
  }
  let scrolled = false;
  talk.on?.('instant', ({ steps }) => (scrolled = !!steps?.some((s) => s.kind === 'scroll')));
  talk.use({
    order: 9, // after what is ringing, before all that hears "press" and "open"
    brief: true,
    match(text, { running, wasAsked } = {}) {
      if (wasAsked && !up) return null;
      const r = parse(text, about());
      if (r) return { care: 'now', run: async () => act(r) };
      const h = holding(text);
      if (h && (h.act === 'hold' || held)) return { care: 'soon', run: async () => (h.act === 'letgo' ? (letGo(), { answer: 'Let go.', voice: '' }) : hold(h)) };
      if (running && !rolls) return null; // his own hands are at it
      const m = hands(text, { rolls: !!rolls, scrolled });
      return m ? { care: 'now', run: async () => mouse(m) } : null;
    },
  });
  // "Stop" with nothing going on but this is about this.
  process.nextTick(() => { // ./sense.js, which starts after this, has something to let go of too
    const before = talk.letGo;
    talk.letGo = (text) => (!agent.running && (stopRolling() || letGo()) ? { answer: 'Stopped.', voice: '' } : before?.call(talk, text) ?? null);
  });
  talk.on?.('state', (s) => s.state === 'off' && (hide(), letGo(), stopRolling()));
  ctx.onQuit(() => (hide(), letGo(), stopRolling()));

  return { show: (where = 'window') => (up ? (hide(), null) : show(where)), hide, grid, get up() { return up; }, inside: { act, about, held: () => held, rolls: () => rolls } };
};
