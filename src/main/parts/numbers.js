'use strict';
// "Show numbers", "press 14", "show the grid", "press and hold", "start scrolling": working the PC by voice where nothing
// has a name one could say. All of it on this PC, at once and for free. What is understood is in ../easier/numbers.js,
// and the numbers are drawn by renderer/onscreen.js, in the window that ./signals.js keeps on every monitor.
const { parse, holding, hands, things, place, part, middle } = require('../easier/numbers');
const { Outline, follow, holds, tidyName } = require('../outline');
const { assess } = require('../risk');
const { isRun, runOK } = require('../active-field');
const { version, isProtected } = require('../private-view');

const LOOK_MS = 700, SETTLE_MS = 380, HOLD_MOST_MS = 60e3, ROLL_MS = [0, 420, 190, 80];
const DEED = { press: 'Pressed', double: 'Double-clicked', right: 'Opened the menu of', point: 'The mouse is on', focus: 'The cursor is in' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MOVED = 'The window or control changed. Check where it is and ask again.';
const failed = (answer) => ({ answer, voice: '', ok: false, reason: answer });
const label = (answer) => ({ local: true, answer });
const deny = (message = MOVED) => { throw Object.assign(new Error(message), { numbers: true }); };
const sameId = (a, b) => !!a && String(a) === String(b);

module.exports = (ctx) => {
  const { talk, agent, input, uia, eyes, screen, settings, toDip = (p) => p } = ctx;
  let up = null; // { kind: 'numbers', where, list, hwnds, at, keep } or { kind: 'grid', box, path, mark, display }
  let held = null, rolls = null, watch = null, turn = 0;
  const signs = () => ctx.parts.signals;
  const size = () => Math.round(14 * (ctx.textFactor?.() || 1));
  const about = () => ({ numbers: up?.kind === 'numbers' ? up.list.length : 0, grid: up?.kind === 'grid' });

  // --- numbers -----------------------------------------------------------------
  const front = () => input.foreground();
  const raw = input.raw || input;
  let operation;
  // A tab change can keep the same HWND. Capture the title as well as the process.
  function windowKey(id) {
    return JSON.stringify([String(id), String(raw.pidOf?.(id) || ''), input.titleOf?.(id) ?? input.foregroundTitle?.()]);
  }
  function current() {
    const id = front();
    if (!id || (raw.foreground && !sameId(id, raw.foreground())) || isProtected(id)) deny();
    return JSON.stringify([windowKey(id), input.foregroundTitle?.(), input.foregroundExe?.()]);
  }
  function check(task) {
    const { signal, panel, epoch, key, since } = task;
    if (signal.aborted || talk.active === false || epoch !== talk.epoch) deny('Canceled.');
    if (agent.running || agent.approval || up !== panel || isProtected(front(), since) || key !== current()) deny();
  }
  // A failure after mouse-down may already have taken effect. Keep the result
  // local so Session never retries the command through its model fallback.
  async function safely(run, panel = up, read = false) {
    operation?.abort();
    const job = operation = new AbortController();
    try {
      const task = { signal: job.signal, panel, epoch: talk.epoch, key: panel?.key || current(), since: panel?.since ?? version() };
      check(task);
      const result = await run(task);
      if (job.signal.aborted || task.epoch !== talk.epoch) return failed('Canceled.');
      if (!result?.local) return result;
      // A name from the screen is transient. Neither the conversation nor
      // paid speech should receive it, even after an approved action.
      talk.emit('local-caption', { kind: 'done', text: result.answer, read });
      return { local: true, ok: true };
    } catch (e) {
      if (job.signal.aborted || e.refused || e.name === 'Aborted') return failed('Canceled.');
      return failed(e.numbers || e.pushedBack ? e.message : 'I couldn’t verify that action. Check the screen before trying again.');
    } finally { if (operation === job) operation = null; }
  }
  /** The taskbar has no title and is in no list, so it is looked for where it stands: at the edges of the screen. */
  function taskbar() {
    // Where a screen begins in dots depends on the scale of the others as well, so Windows is asked.
    const d = eyes.current(), { bounds: b, scaleFactor: k = 1 } = d, { x, y, width: w, height: h } = eyes.physicalBounds?.(d) || { x: b.x * k, y: b.y * k, width: b.width * k, height: b.height * k };
    for (const [px, py] of [[x + w / 2, y + h - 8], [x + 8, y + h / 2], [x + w - 8, y + h / 2], [x + w / 2, y + 4]]) {
      const id = input.windowAt?.(Math.round(px), Math.round(py));
      if (id && input.area?.(id) && !input.listWindows().some((win) => win.id === id)) return id;
    }
    return 0;
  }
  async function take(where) {
    const key = current(), since = version();
    const ids = [where !== 'taskbar' && front(), where !== 'window' && taskbar()].filter(Boolean), found = [];
    for (const id of ids) {
      const o = await uia.outline(id, { max: 300, patience: 2500 });
      if (key !== current() || isProtected(id, since) || (o?.hwnd && !sameId(o.hwnd, id))) deny();
      if (o?.items) found.push({ id, o });
    }
    const all = found.length > 1 ? new Outline([]) : found[0]?.o;
    if (found.length > 1) Object.assign(all, { items: found.flatMap((f) => f.o.items), spots: found.flatMap((f) => f.o.spots || []) });
    // things() orders the labels for speech. Retain the identity and window
    // layer of each original control for the final point check.
    const controls = new Map(), slot = (r) => [r.x, r.y, r.type, r.name].join('|');
    for (const { id, o } of found) for (const r of [...o.items, ...(o.spots || [])]) {
      const k = slot(r);
      if (!controls.has(k)) controls.set(k, { ...r, owner: id });
    }
    const list = all ? things(all).map((t) => ({ ...controls.get(slot(t)), ...t })) : [];
    return { ids, list, key, since };
  }
  const shape = () => (up?.ids || []).map((id) => { const w = input.windowInfo(id) || {}; return [id, w.x, w.y, w.width, w.height, input.titleOf?.(id)].join(); }).join('|') + (up?.where === 'taskbar' ? '' : `|${front()}`);

  /** How many dots one of Electron's units has on a screen. */
  const dotsOn = (d) => (ctx.toDip && eyes.physicalBounds ? eyes.physicalBounds(d).width / d.bounds.width || 1 : 1);
  function draw() {
    const displays = screen.getAllDisplays();
    const on = up.list.map((t) => ({ ...t, at: toDip({ x: t.x, y: t.y }) }));
    for (const d of displays) {
      // A size goes by the scale of the screen it is drawn on: the corner of a thing may lie on another one, with another scale.
      const b = d.bounds, k = dotsOn(d), here = on.filter(({ at }) => at.x >= b.x && at.x < b.x + b.width && at.y >= b.y && at.y < b.y + b.height);
      const list = here.map((t) => ({ n: t.n, x: t.at.x - b.x, y: t.at.y - b.y, w: Math.max(4, t.w / k), h: Math.max(4, t.h / k) }));
      if (up.lens && !list.length) continue;
      signs()?.show(d, 'numbers', { labels: place(list, { w: b.width, h: b.height }, size()), size: size(), ...(up.lens && { outlines: list }) });
    }
  }
  async function show(where, keep = up?.keep || false) {
    const mine = ++turn;
    const { ids, list, key, since } = await take(where);
    if (mine !== turn) return null;
    if (!list.length) return hide(), { none: true };
    up = { kind: 'numbers', where, ids, list, keep, key, since, at: Date.now() };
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
      if (up.lens && Date.now() - up.at > 30000) return hide();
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

  // The lens uses the same labels, but owns its choices and final safety
  // checks. A subset must never be interpreted as numbers for the whole page.
  function subset(lens, items) {
    hide();
    up = { kind: 'numbers', where: 'window', ids: [lens.id], list: items.map((r, i) => ({ ...r, n: i + 1 })), lens, at: Date.now() };
    up.shape = shape();
    draw();
    look();
  }

  /** Where it is now: a page scrolls and a list grows between the number and the word for it. */
  async function still(t, task) {
    const old = task.panel.list, now = await take(task.panel.where);
    check(task);
    const hit = follow(t, old, now.list);
    if (!hit || !sameId(t.owner, hit.owner) || hit.off || hit.on !== t.on || hit.open !== t.open || hit.rowLabel !== t.rowLabel || hit.rowKey !== t.rowKey) return null;
    return hit;
  }

  /** Check both ends of the pointer's journey. For the grid the control
   * may be unnamed, but its window and its identity must still be the same. */
  async function click(task, p, { button = 'left', count = 1, target, here = false } = {}) {
    const { x, y } = p, { signal } = task;
    const owner = input.windowAt?.(x, y) ?? front();
    if (!owner || (target && !sameId(owner, target.layer || target.owner))) deny();
    const key = windowKey(owner), run = isRun(input);
    const stable = () => {
      check(task);
      if ((input.windowAt && !sameId(owner, input.windowAt(x, y))) || key !== windowKey(owner) || run !== isRun(input) || isProtected(owner, task.since)) deny();
      if (run && !sameId(owner, front())) deny();
      if (!sameId(owner, front()) && /^run$/i.test(input.titleOf?.(owner))) deny();
    };
    const read = async () => {
      stable();
      const hit = uia.lookAt ? await uia.lookAt(x, y, target, { strict: true }) : { name: target?.name || await uia.nameAt?.(x, y) };
      stable();
      if (target && uia.lookAt && !hit?.mine) deny();
      if (hit?.password || target?.password || hit?.off || target?.off) deny('Choose an enabled control outside a password field.');
      const name = hit?.button || hit?.name || target?.name || '';
      if (run && (!name || (target && runOK(input, target.name) !== runOK(input, name)))) deny();
      return { name, type: hit?.buttonType || hit?.type, id: hit?.automationId, x: hit?.x, y: hit?.y };
    };
    const hit = await read();
    const submit = button === 'left' && runOK(input, hit.name);
    if (submit && count !== 1) deny('Use a single click on OK in Run.');
    if (button === 'left' && !submit && settings.get('approval') !== 'never') {
      const question = assess({ op: 'click', label: target?.name }, { windowTitle: input.titleOf?.(owner) || '', elementName: hit.name }) ||
        (settings.get('approval') === 'always' && (hit.name ? 'Click “' + hit.name.slice(0, 60) + '”?' : 'Click here?'));
      if (question) {
        agent.halted = false;
        if (!(await agent.askApproval(question, { local: true })).yes) deny('Canceled.');
        stable();
      }
    }
    if (here) {
      const cursor = input.cursor();
      if (cursor.x !== x || cursor.y !== y) deny();
    }
    await input.click(x, y, { button, count, signal, sure: async () => {
      stable();
      const verifyRun = submit && await agent.guardRunSubmit(signal, { local: true });
      if (JSON.stringify(hit) !== JSON.stringify(await read())) deny();
      if (target?.rowLabel || target?.rowKey) {
        const now = await still(target, task);
        if (!now || now.x !== x || now.y !== y) deny();
      }
      if (verifyRun) await verifyRun();
      stable();
    } });
    return hit.name;
  }
  const called = (t) => (t.name ? `“${t.name.slice(0, 60)}”` : `number ${t.n}`);

  async function onNumber(r, task) {
    const t = up.list[r.n - 1], to = r.to ? up.list[r.to - 1] : null;
    if (!t || (r.to && !to)) return failed(`There is no ${t ? r.to : r.n}. The numbers go up to ${up.list.length}.`);
    if (r.act === 'what') return t.password ? failed('That is a password field.') : label(ctx.parts.tell?.thing(t) || called(t));
    const at = await still(t, task);
    if (!at) {
      await show(up.where);
      return failed(up ? 'That has moved. These are the new numbers.' : 'That is no longer there.');
    }
    const edit = r.act === 'type' || r.act === 'focus';
    if (edit && (at.type !== 50004 || at.password || /[\r\n\t]/.test(r.text || ''))) return failed('Choose an editable text field and a single line of text.');
    if (isRun(input) && ['hold', 'drag'].includes(r.act)) return failed('Use a single click in Run.');
    const keep = up.keep, where = up.where;
    signs()?.ring?.(r.n);
    if (edit || ['press', 'double', 'right'].includes(r.act)) {
      if (!edit || !at.focused) await click(task, at, { target: at, count: r.act === 'double' ? 2 : 1, button: r.act === 'right' ? 'right' : 'left' });
      if (edit) {
        if (!at.focused) await wait(60);
        check(task);
        const now = await uia.focused({ identity: true, value: isRun(input), most: 300 });
        check(task);
        if (now?.type !== 50004 || now.password || tidyName(now.name) !== tidyName(at.name) || !holds(now, at, 4) || !holds(at, now, 4)) deny();
        if (r.act === 'type') {
          if (isRun(input) && (now.long || now.value !== '')) deny('Run already contains a command. Check the Open field first.');
          await input.type(r.text, task.signal);
        }
      }
    } else if (r.act === 'point') await input.glide(at.x, at.y, task.signal);
    else if (r.act === 'hold') {
      const result = await hold({ mouse: true, at, s: r.s || 0 }, called(t), task);
      hide();
      return label(result.answer);
    } else if (r.act === 'drag') {
      const end = await still(to, task);
      if (!end) deny();
      await input.drag(at.x, at.y, end.x, end.y, task.signal);
    } else if (r.act === 'scroll') await input.scroll(at.x, at.y, r.by, false);
    else return failed('Choose a number and say what to do with it.');
    const said = r.act === 'type' ? `Typed it in ${called(t)}.` : r.act === 'drag' ? `Dragged ${called(t)} to ${called(to)}.` : r.act === 'scroll' ? 'Scrolled.' : `${DEED[r.act]} ${called(t)}.`;
    // A menu or a box that it has opened needs numbers as well.
    hide();
    if (keep || ['press', 'right', 'scroll'].includes(r.act)) again(where, keep, r.act).catch(() => {});
    return label(said);
  }
  async function again(where, keep, act) {
    const mine = ++turn;
    await wait(SETTLE_MS);
    if (mine !== turn || up) return;
    const { ids, list, key, since } = await take(where);
    if (mine !== turn || up || !list.length) return;
    const menu = list.some((t) => [50011].includes(t.type));
    if (!keep && act !== 'scroll' && !menu) return;
    up = { kind: 'numbers', where, ids, list, keep, key, since, at: Date.now() };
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
    up = { kind: 'grid', display: d, path, box, mark: up?.mark, key: current(), since: version() };
    signs()?.show(d, 'grid', { box, size: size(), mark: up.mark ? { x: up.mark.x - d.bounds.x, y: up.mark.y - d.bounds.y } : null });
    return true;
  }
  /** In what the mouse goes by: physical pixels. */
  const spot = (box, d = up.display) => {
    const m = middle(box), p = { x: m.x + d.bounds.x, y: m.y + d.bounds.y };
    return { ...p, ...(ctx.toPhysical ? ctx.toPhysical(p) : screen.dipToScreenPoint?.(p) || p), dip: p };
  };
  async function onGrid(r, task) {
    const box = r.n ? part(up.box, r.n) : up.box, p = spot(box);
    if (r.act === 'zoom') return grid([...up.path, r.n]) ? true : failed('That is as fine as it gets. Say “click”.');
    if (r.act === 'out') return grid(up.path.slice(0, -1)), true;
    if (r.act === 'mark') return (up.mark = { ...p, x: p.dip.x, y: p.dip.y, at: p }), grid([]), { answer: 'Marked. Now go to where it should go and say “drop”.' };
    if (isRun(input) && ['drop', 'drag', 'hold'].includes(r.act)) return failed('Use a single click in Run.');
    if (r.act === 'drop' || r.act === 'drag') {
      const from = r.act === 'drag' ? spot(part(up.box, r.n)) : up.mark?.at, to = r.act === 'drag' ? spot(part(up.box, r.to)) : p;
      if (!from) return failed('Say “mark” first, where the drag begins.');
      hide();
      await input.drag(from.x, from.y, to.x, to.y);
      return { answer: 'Dragged it.', voice: '' };
    }
    if (!['press', 'double', 'right', 'point', 'hold'].includes(r.act)) return failed('Use “show numbers” to identify a control or focus a text field.');
    signs()?.clear('grid');
    try {
      await wait(40);
      check(task);
      if (r.act === 'hold') return await hold({ mouse: true, at: p, s: r.s || 0 }, 'the mouse', task);
      if (r.act === 'point') await input.glide(p.x, p.y, task.signal);
      else await click(task, p, { count: r.act === 'double' ? 2 : 1, button: r.act === 'right' ? 'right' : 'left' });
    } finally { if (up === task.panel) hide(); }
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
  async function hold({ key, mouse, at, s, name }, what, task) {
    letGo();
    if (isRun(input) && (mouse || name || ['enter', 'space'].includes(key))) deny('Use a single click or key in Run.');
    if (name) {
      const found = await Promise.resolve(uia.find?.(front(), [name])).catch(() => null);
      if (!found?.name) deny('I couldn’t verify that control.');
      [at, mouse, what] = [found, true, `“${found.name}”`];
    }
    if (mouse && !input.button) deny('Holding the mouse is unavailable.');
    check(task);
    if (at) await input.glide(at.x, at.y, task.signal);
    check(task);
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
  async function mouse(r, task) {
    if (r.act === 'roll') return roll(r.down, r.speed);
    if (r.act === 'rollstop') return stopRolling(), { answer: 'Stopped.', voice: '' };
    if (r.act === 'rollspeed') return (rolls.speed = Math.max(1, Math.min(3, rolls.speed + r.by))), true;
    if (r.act === 'rollway') return (rolls.down = r.down ?? !rolls.down), true;
    const p = r.here || input.cursor();
    if (r.act === 'nudge') {
      const by = r.by * ((screen.getDisplayNearestPoint?.(toDip(p)) || eyes.current()).scaleFactor || 1); // that of the screen it is on
      await input.glide(p.x + (r.way === 'left' ? -by : r.way === 'right' ? by : 0), p.y + (r.way === 'up' ? -by : r.way === 'down' ? by : 0));
      return { answer: `Moved it ${r.way}.`, voice: '' };
    }
    const name = await click(task, p, { button: r.button, count: r.count, here: true });
    return name ? label(`Clicked “${name.slice(0, 60)}”.`) : { answer: 'Clicked.', voice: '' };
  }

  // --- what is said ---------------------------------------------------------------
  async function act(r, task) {
    if (r.act === 'hide') return hide(), { answer: 'They’re gone.', voice: '' };
    if (r.act === 'grid') return grid([]), { answer: 'Say a number to go closer, then “click”.', common: true };
    if (r.act === 'show' || r.act === 'keep') {
      const got = await show(r.where || up?.where || 'window', r.act === 'keep' || up?.keep || false);
      if (!got) return failed('Canceled.');
      if (got.none) return grid([]), { answer: 'This window doesn’t tell me what is in it. Here is the grid instead: say a number, then “click”.' };
      if (r.act === 'keep') return { answer: 'I keep them on. Say “hide numbers” when you’re done.' };
      return { answer: `${got.n} ${got.n === 1 ? 'number' : 'numbers'}. Say one to press it, or “type hello in 7”.`, voice: r.tells ? undefined : `${got.n} numbers.`, common: true };
    }
    if (up?.lens) return failed('Ask me directly to press a highlighted number.');
    return up?.kind === 'grid' ? onGrid(r, task) : up ? onNumber(r, task) : failed(MOVED);
  }
  const perform = (r, panel = up, read = false) => r.act === 'hide' ? act(r) : safely((task) => act(r, task), panel, read);
  let scrolled = false;
  talk.on?.('instant', ({ steps }) => (scrolled = !!steps?.some((s) => s.kind === 'scroll')));
  talk.use({
    order: 9.01, // after what is ringing, before all that hears "press" and "open"
    brief: true,
    match(text, { running, wasAsked, spoken = false, direct } = {}) {
      if (wasAsked && !up) return null;
      if (!up && !wasAsked && ctx.parts?.text?.inside?.lane?.claims?.(text)) return null; // “the second one” is a version on his card then
      const r = parse(text, about());
      const panel = up, read = direct === 'spoken' || spoken;
      if (r) return { care: 'now', run: async () => perform(r, panel, read) };
      const h = holding(text);
      if (h && (h.act === 'hold' || held)) {
        if (h.act === 'letgo') return { care: 'soon', run: async () => (letGo(), { answer: 'Let go.', voice: '' }) };
        return { care: 'soon', run: async () => safely(async (task) => {
          const result = await hold(h, null, task);
          return h.name ? label(result.answer) : result;
        }, panel, read) };
      }
      if (running && !rolls) return null; // his own hands are at it
      const m = hands(text, { rolls: !!rolls, scrolled });
      if (m?.act === 'click') {
        // The request may wait behind another command. Never transfer “here”
        // to the next window or to wherever the user moved the pointer.
        let key, here;
        try { key = current(); here = input.cursor(); } catch { return { care: 'now', run: async () => failed(MOVED) }; }
        return { care: 'now', run: async () => safely((task) => {
          if (task.key !== key) deny();
          return mouse({ ...m, here }, task);
        }, panel, read) };
      }
      return m ? { care: 'now', run: async () => safely((task) => mouse(m, task), panel, read) } : null;
    },
  });
  const cancel = () => { operation?.abort(); hide(); letGo(); stopRolling(); };
  talk.on?.('stopped', cancel);
  talk.on?.('state', (s) => s.state === 'off' && cancel());
  ctx.onQuit(cancel);

  /** "Stop" that is only about a key that is held or a page that scrolls by itself; ./sense.js asks. */
  const stopped = () => (stopRolling() || letGo() ? { answer: 'Stopped.', voice: '' } : null);
  return { stopped, show: (where = 'window') => (up ? (hide(), null) : show(where)), hide, subset, grid, get up() { return up; }, inside: { act: perform, about, held: () => held, rolls: () => rolls } };
};
