'use strict';
// Pointer lens and Button alerts. Read the real foreground, never a job’s
// virtual desktop. A successful read grants no permission for a later click.
const { version, isProtected } = require('../private-view');
const { offLimits } = require('../text/selected');
const { assess } = require('../risk');
const { holds, tidyName } = require('../outline');
const { runOK } = require('../active-field');
const { request, choices, same, safe, describe } = require('../easier/lens');

const MOVED = 'The window or control changed. Point to it and ask again.';
const PRIVATE = 'Choose an ordinary app window. I leave games, private windows and password managers alone.';
const NONE = 'I couldn’t identify that control. Move closer or say “Show numbers”.';
const INCOMPLETE = 'I couldn’t read all the controls in front. Try pointing to one and asking “What’s under my cursor?”';
const reply = (answer) => ({ answer, voice: '' });
const sameId = (a, b) => !!a && String(a) === String(b);
const limited = (name) => name.slice(0, 48);
const deny = (message) => { throw Object.assign(new Error(message), { lens: true }); };

module.exports = (ctx, { now = Date.now, later = setTimeout } = {}) => {
  const { input, talk, uia, agent, settings } = ctx;
  const light = require('../easier/reading').reading(ctx, { now, later });
  const numbers = () => ctx.parts.numbers;
  const subset = () => numbers()?.up?.lens && numbers().up;
  const hide = () => { if (subset()) numbers().hide(); };
  const raw = input.raw || input;
  let watch, operation;
  const working = () => agent.running || agent.approval || agent.studio?.job || talk.jobs?.starting;
  const busy = () => working() || talk.busy > 0 || talk.asked;
  const power = ctx.electron?.powerMonitor;

  function current() {
    const id = raw.foreground(), pid = id && raw.pidOf(id);
    const title = id && input.titleOf(id), exe = id && raw.exeOfWindow(id);
    if (!id || !pid || !exe || !sameId(id, input.foreground()) || raw.ownWindow?.(id) ||
      isProtected(id) || offLimits({ title, exe }) || /^(?:consent|logonui|credentialui(?:broker)?|lockapp)$/i.test(exe) ||
      ctx.parts.sidekick?.isGame?.({ id, title, exe })) deny(PRIVATE);
    return { id, pid, title, exe, since: version() };
  }

  function check(t, signal) {
    signal?.throwIfAborted();
    if (talk.active === false || isProtected(t.id, t.since) || raw.ownWindow?.(t.id) || raw.exeOfWindow(t.id) !== t.exe || !sameId(t.id, raw.foreground()) ||
      !sameId(t.id, input.foreground()) || raw.pidOf(t.id) !== t.pid || input.titleOf(t.id) !== t.title ||
      input.protectedGame?.(t.id)) deny(MOVED);
  }
  function top(t, r) {
    const id = r.layer || t.id;
    return !isProtected(id, t.since) && !raw.ownWindow?.(id) && sameId(input.windowAt(r.x, r.y), id) &&
      (!r.beside || sameId(input.windowAt(r.beside.x, r.beside.y), id));
  }
  async function read(t, signal, patience = 1150) {
    check(t, signal);
    const o = await uia.outline(t.id, { max: 300, patience });
    check(t, signal);
    if (!o?.items || (o.hwnd && !sameId(o.hwnd, t.id))) return null;
    return o;
  }
  async function verified(t, r, signal) {
    check(t, signal);
    if (!top(t, r)) return null;
    if (r.beside) {
      // A web popover can obscure the row within the very same HWND.
      // Verify its caption as well as the button before dispatching input.
      const by = r.beside;
      const label = await uia.lookAt(by.x, by.y, { ...by, direct: true }, { strict: true });
      check(t, signal);
      if (!label?.mine || label.off || label.away || label.password || (r.rowRuntime && label.runtime !== r.rowRuntime) || !top(t, r)) return null;
    }
    const hit = await uia.lookAt(r.x, r.y, { ...r, direct: true }, { strict: true });
    check(t, signal);
    if (!hit?.mine || hit.password || hit.off || hit.away || !top(t, r) || (r.runtime && r.runtime !== hit.runtime)) return null;
    const layers = t.lookup && (raw.popupsOver?.(t.id) || input.popupsOver?.(t.id));
    return !layers || sameId(layers[0] || t.id, r.layer || t.id) ? hit : null;
  }
  async function scoped(t, signal) {
    check(t, signal);
    const found = await uia.controls(t.id, t.lookup);
    check(t, signal);
    if (found?.items?.some((r) => !safe(r) || !top(t, r))) deny(MOVED);
    return found;
  }
  async function recheck(t, item, signal) {
    if (t.lookup) {
      const found = await scoped(t, signal);
      if (!found?.items || found.total !== t.total || found.enabled !== t.enabled) return null;
      const matches = found.items.filter((r) => !r.off && same(item, r) &&
        item.rowRuntime === r.rowRuntime && item.runtime === r.runtime && item.own === r.own &&
        (item.type !== 50004 || !!r.focused === !!item.focused));
      return matches.length === 1 ? matches[0] : null;
    }
    const o = await read(t, signal);
    const matches = o && choices(o, {}).filter((r) => !r.off && same(item, r));
    return matches?.length === 1 ? matches[0] : null;
  }
  async function inspect(t, p, signal) {
    // The common case takes one point query, even on a page with hundreds of buttons.
    const id = input.windowAt(p.x, p.y);
    const popup = !sameId(id, t.id);
    if (popup && !input.popupsOver?.(t.id)?.some((hwnd) => sameId(hwnd, id))) return reply(MOVED);
    const hit = await uia.lookAt(p.x, p.y, null, { strict: true });
    check(t, signal);
    if (!sameId(id, input.windowAt(p.x, p.y)) || !hit || hit.password || hit.away) return reply(NONE);
    const r = hit.button ? { ...hit, name: hit.button, type: hit.buttonType || 50000 } : hit;
    if (!popup && safe(r)) return reply('The pointer is on ' + describe(r) + '.');
    const o = await read(t, signal);
    const under = o && choices(o, { here: true }, p).filter((item) => sameId(item.layer || t.id, id) && top(t, item));
    return reply(under?.length === 1 ? 'The pointer is on ' + describe(under[0]) + '.' : NONE);
  }

  function show(t, items) {
    const list = items.filter((r) => !r.off).slice(0, 8);
    if (!list.length) return reply(items.length ? 'That control is disabled.' : NONE);
    if (!ctx.parts.signals || !numbers()?.subset) return reply('The number overlay is unavailable. Try restarting Bob.');
    numbers().subset({ ...t, until: now() + 30000 }, list);
    const prefix = t.suggested && t.total === 1 ? 'I found a similar label. ' :
      t.enabled > list.length ? 'Showing the first ' + list.length + ' of ' + t.enabled + '. ' :
      t.lookup && t.enabled < t.total ? 'Only enabled controls are numbered. ' : '';
    return reply(prefix + list.slice(0, 3).map((r, i) => (i + 1) + ' · ' + limited(r.name)).join('   ') +
      (list.length > 3 ? '   +' + (list.length - 3) : '') + '. Say “press 1” or “hide numbers”.');
  }

  async function act(t, item, action, signal) {
    if (action === 'what') return reply(describe(item) + '.');
    if (item.off) return reply('That control is disabled.');
    if (!['press', 'point', 'focus', 'set'].includes(action)) return reply('Use “press”, “point to” or “describe” with a highlighted number.');
    if (action === 'focus' && item.type !== 50004) return reply('Choose a text field to focus.');
    const guard = () => { check(t, signal); if (busy() || !top(t, item)) deny(MOVED); };
    guard();
    // A numbered follow-up still means "turn on", never "toggle".
    const set = t.lookup?.act === 'set' && ['set', 'press'].includes(action);
    const desired = set && t.lookup.scope.checked, state = desired ? 'on' : 'off';
    if (set && item.on == null) return reply('I can’t tell whether that control is on. I left it alone.');
    if (set && item.on === desired) {
      if (!await verified(t, { ...item, check: ['on', desired] }, signal)) return reply(MOVED);
      return reply('“' + limited(item.name) + '” is already ' + state + '.');
    }
    if (action === 'point') {
      if (!await verified(t, item, signal)) return reply(MOVED);
      guard();
      await input.glide(item.x, item.y, signal);
      if (t.lookup && !await recheck(t, item, signal)) return reply(MOVED);
      guard();
      await light.point(item.x, item.y);
      return reply('Pointed to “' + limited(item.name) + '”.');
    }
    if (item.type === 50004 && item.focused) {
      const focused = await uia.focused({ identity: true });
      guard();
      if (!focused || focused.password || (item.runtime && focused.runtime !== item.runtime) ||
          focused.type !== item.type || tidyName(focused.name) !== tidyName(item.own ?? item.name) ||
          !holds(item, focused, 4) || !holds(focused, item, 4) || !await verified(t, { ...item, check: ['focused', true] }, signal)) return reply(MOVED);
      guard();
      return reply('That field already has the keyboard. You can type now.');
    }
    const link = t.lookup && item.type === 50005;
    const originalLink = link && await verified(t, item, signal);
    if (link && !originalLink?.destination) return reply(originalLink ? 'I couldn’t verify where that link goes. I left it alone.' : MOVED);
    const cmd = { op: 'click', label: item.name, x: item.x, y: item.y, mods: [] };
    const submit = runOK(input, item.name);
    const question = submit ? '' : await agent.risk(cmd, () => item, item.name);
    guard();
    const ask = question || assess(cmd, { windowTitle: t.title, elementName: item.name }) ||
      (settings.get('approval') === 'always' || /\b(?:sign in|log in|allow|authorize|confirm|run|yes|ok|accept|install)\b/i.test(item.name) ? 'Press “' + limited(item.name) + '”?' : '');
    if (ask && !submit) {
      agent.halted = false;
      const context = t.lookup?.scope.row ? 'In the row for “' + limited(item.rowLabel) + '” — ' : '';
      if (!(await agent.askApproval(context + ask, { local: true })).yes) return reply('Cancelled.');
      guard();
      if (!await recheck(t, item, signal)) return reply(MOVED);
    }
    guard();
    const target = item.on != null ? { ...item, check: ['on', item.on] } :
      item.open != null ? { ...item, check: ['open', item.open] } : item;
    await input.click(item.x, item.y, { signal, sure: async () => {
      guard();
      let verifyRun;
      if (submit) {
        agent.halted = false;
        verifyRun = await agent.guardRunSubmit(signal, { local: true });
        guard();
      } else if (runOK(input, item.name)) deny(MOVED);
      // A point lookup can't identify the row of a repeated action, e.g.
      // "Edit" in a table which re-sorted while the pointer was moving.
      if ((t.lookup || submit || item.rowLabel || item.rowKey || (item.open != null && item.on != null)) && !await recheck(t, item, signal)) deny(MOVED);
      const hit = await verified(t, target, signal);
      if (!hit || (link && hit.destination !== originalLink.destination)) deny(MOVED);
      // The UIA reads above can take time after approval. A different
      // command must not inherit that approval at mouse-down.
      if (verifyRun) await verifyRun();
      guard();
    } });
    if (set) {
      // A provider may lag or the row may disappear. Never toggle again
      // just because the new state could not be confirmed.
      const changed = await recheck(t, { ...item, on: desired }, signal).catch(() => null);
      signal.throwIfAborted();
      return reply(changed ? '“' + limited(item.name) + '” is ' + state + '.' : 'I pressed it once. I couldn’t confirm the new state.');
    }
    return reply('Pressed “' + limited(item.name) + '”.');
  }

  // A single, time-limited alert. No screenshot, OCR, model, background
  // window reads or automatic activation. Back off when the app is slow.
  function cancel() {
    if (!watch) return;
    clearTimeout(watch.timer);
    watch.stop.abort();
    watch = null;
  }
  function finish(w, text) {
    if (watch !== w) return;
    cancel();
    if (!talk.active || agent.approval) return;
    talk.emit('local-caption', { kind: 'say', text, read: w.read });
    ctx.parts.signals?.signal?.('done', text);
  }
  async function poll(w) {
    if (watch !== w) return;
    const { t, stop, label, until } = w;
    try {
      if (now() >= until) return finish(w, 'Button alert ended after five minutes.');
      check(t, stop.signal);
      const o = !busy() && await read(t, stop.signal, 650);
      if (watch !== w) return;
      if (!o && !busy() && ++w.missed >= 3) return finish(w, 'Button alert stopped. This window isn’t responding.');
      if (o) w.missed = 0;
      const hits = o ? choices(o, { label, role: 'button' }) : [];
      if (hits.length > 1) return finish(w, 'Button alert stopped. More than one button has that name.');
      const r = hits[0];
      if (r && !r.off && !busy() && (!w.initial || (r.layer === w.initial.layer && r.automationId === w.initial.automationId)) &&
          await verified(t, r, stop.signal)) return finish(w, '“' + limited(label) + '” is available. You can press it now.');
      if (watch === w) schedule(w);
    } catch { finish(w, 'Button alert stopped because the window changed.'); }
  }
  function schedule(w) {
    w.timer = later(() => poll(w), w.missed ? 5000 : now() - w.began < 15000 ? 1500 : 3200);
    w.timer.unref?.();
  }
  async function start(t, ask, o, p, signal) {
    const hits = choices(o, { ...ask, label: ask.here ? '' : ask.label }, ask.here ? p : null);
    if (hits.length > 1 || (ask.here && !hits.length)) return reply('Name one button, such as “Tell me when the Export button is ready”.');
    const initial = hits[0], label = initial?.name || ask.label;
    if (initial && !initial.off && await verified(t, initial, signal)) return reply('“' + limited(label) + '” is available now.');
    cancel();
    watch = { t, label, read: ask.read, initial: initial && { layer: initial.layer, automationId: initial.automationId },
      began: now(), until: now() + 300000, missed: 0, stop: new AbortController() };
    schedule(watch);
    return reply('Watching for “' + limited(label) + '” for five minutes. Keep this window in front or say “Cancel button alert”.');
  }

  async function run(ask, signal) {
    if (ask.act === 'reading') {
      if (ask.mode !== 'off' && busy()) return reply('Finish the open request before highlighting text.');
      hide();
      const answer = await light.run(ask, signal);
      return answer ? reply(answer) : true;
    }
    light.hide();
    if (ask.act === 'cancel') { cancel(); return reply('Button alert is off.'); }
    if (ask.act === 'status') return reply(watch ? 'Watching for “' + limited(watch.label) + '”.' : 'No button alert is running.');
    if (ask.act === 'hide') { hide(); return reply('Highlights hidden.'); }
    if (ask.act === 'clarify') { hide(); return reply('Name one control and one row, such as “Click Edit beside Invoice 104”.'); }
    if (busy()) return reply('Finish the open request first, then ask again.');
    if (ask.pick) {
      const up = subset(), item = up?.list[ask.n - 1];
      if (!item || now() >= up.lens.until) return reply('Choose a highlighted number or ask me to show nearby controls again.');
      if (ask.act === 'what' && !up.lens.lookup) return reply(describe(item) + '.');
      if (ask.act !== 'what') hide();
      const match = await recheck(up.lens, item, signal);
      if (!match) { hide(); return reply(MOVED); }
      return act(up.lens, match, ask.act, signal);
    }
    const t = current(), p = input.cursor();
    if (ask.anchor && !sameId(t.id, ask.anchor)) return reply(MOVED);
    if (ask.act === 'inspect') return inspect(t, p, signal);
    if (ask.act !== 'watch') numbers()?.hide();
    if (ask.scope) {
      const { act: action, label, role, scope } = ask;
      t.lookup = { act: action, label, role, scope };
      const found = await scoped(t, signal);
      if (!found?.items?.length) return reply(found?.problem || INCOMPLETE);
      t.total = found.total;
      t.enabled = found.enabled;
      t.suggested = found.suggested;
      if (action === 'show' || found.total !== 1 || found.suggested) return show(t, found.items);
      return act(t, found.items[0], action, signal);
    }
    const o = await read(t, signal);
    if (!o) return reply(NONE);
    if (ask.act === 'watch') return start(t, ask, o, p, signal);
    const scale = o.scale || input.windowInfo?.(t.id)?.scale || 1;
    const items = choices(o, ask, ask.act === 'find' ? null : p, scale).filter((r) => top(t, r));
    if (!items.length) return reply(NONE);
    if (ask.act === 'show' || ask.act === 'find') return show(t, items);
    if (items.length > 1 && items[1].d - items[0].d < 12) return show(t, items);
    const cursor = input.cursor();
    if (Math.hypot(cursor.x - p.x, cursor.y - p.y) > 18 * scale) return reply(MOVED);
    return act(t, items[0], ask.act, signal);
  }

  function stop() { operation?.abort(); cancel(); hide(); light.hide(); }
  const command = (text) => {
    const words = light.match(text);
    if (words && /["“]|\b(?:words?|phrase|term|text(?! (?:box|field|entry)))\b/i.test(text)) return words;
    return request(text, subset()?.list.length) || words;
  };
  function targeted(text) {
    const ask = command(text);
    return !!ask && !['help', 'hide', 'cancel', 'status', 'clarify'].includes(ask.act);
  }
  const skill = {
    order: 6.7, own: true, brief: true,
    match(text, { direct, practice, anchor } = {}) {
      const ask = command(text);
      if (!ask || (ask.act === 'inspect' && ctx.parts.own?.pointed?.())) return null;
      ask.read = direct === 'spoken';
      ask.anchor = anchor;
      return { care: 'soon', read: ask.read, run: async () => {
        if (practice || !['typed', 'spoken'].includes(direct) || talk.jobs?.starting) return reply('Say or type this directly to me while the window is in front.');
        operation?.abort();
        const task = operation = new AbortController();
        try { return await run(ask, task.signal); }
        catch (e) {
          if (task.signal.aborted) return true;
          if (e.refused) return reply('Cancelled.');
          return reply(e.lens || e.pushedBack ? e.message : 'I couldn’t verify that control. I won’t try it again automatically.');
        }
        finally { if (operation === task) operation = null; }
      } };
    },
  };
  talk.lens = skill;
  talk.use(skill);
  talk.on('stopped', stop);
  talk.on('state', ({ state }) => { if (state === 'off') stop(); });
  talk.on('asked', () => { operation?.abort(); hide(); light.hide(); });
  talk.on('account-changed', stop);
  talk.on('clear', light.hide);
  input.on?.('user', (e) => { if (e?.wheel || e?.scroll) light.hide(); });
  for (const event of ['lock-screen', 'suspend']) power?.on?.(event, stop);
  ctx.onQuit(() => {
    stop();
    for (const event of ['lock-screen', 'suspend']) power?.removeListener?.(event, stop);
  });
  return { stop, composer: light.composer, point: light.point, watching: () => !!watch, recognizes: (text) => !!command(text), targeted };
};
