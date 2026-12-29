'use strict';
// Monitors, windows and tabs: which monitor is meant, and everything in its place at a word.
// The pieces are in ../desk; here they get the real screens, the browsers and their ears.
const { spawn } = require('child_process');
const { Monitors } = require('../desk/monitors');
const { Mover, cap } = require('../desk/mover');
const { Tabs } = require('../desk/tabs');
const { Desk, nameOf } = require('../desk/doer');
const { DeskSkill } = require('../desk/skill');
const { Labels } = require('../desk/labels');
const { opening } = require('../desk/opening');
const { placeOf } = require('../desk/places');
const { windowOf } = require('../phrases');
const { findWindow, toUrl } = require('../apps');
const { plan } = require('../local');
const pack = require('../packs/desk');

const launch = (file, args) => new Promise((resolve, reject) => {
  const child = spawn(file, args, { detached: true, stdio: 'ignore' });
  child.once('error', reject);
  child.once('spawn', () => (child.unref(), resolve()));
});

module.exports = (ctx) => {
  const { screen, eyes, input, uia, agent, talk, settings, isWin } = ctx;
  const monitors = new Monitors({ screen, settings, input, isWin, native: input.monitorAt && ((x, y) => input.monitorAt(x, y)) });
  const mover = new Mover({ input, monitors, front: (id) => agent.bring(id).catch(() => input.raise?.(id)) });
  const tabs = new Tabs({ agent, input, uia });
  tabs.review = () => talk.review;
  const labels = new Labels(ctx);
  const open = agent.open.bind(agent);
  /** A page in a window of its own, where a browser would else add it to one on another monitor. */
  async function fresh(key, url) {
    const b = agent.browsers?.find?.(key || undefined);
    if (!b?.file) return false;
    await launch(b.file, [...b.args(), '--new-window', ...(url ? [url] : [])]);
    return true;
  }
  const desk = new Desk({ input, agent, monitors, mover, tabs, open, perform: (step) => talk.perform(step), fresh: ctx.desk?.fresh || fresh, show: (list) => labels.show(list) });
  desk.review = () => talk.review;

  // --- opening somewhere --------------------------------------------------------------------------
  // The model's `open NAME on main` and everything that is opened without a word about where come through here.
  const count = () => screen.getAllDisplays().length;
  let serial = 0;
  ctx.onQuit?.(() => { serial++; });
  // Only watch a known task that Bob has just opened. Explicit layouts and
  // requests to place something on a particular screen take precedence.
  function observe(token, before, to, name, signal) {
    if (!isWin || !input.taskWindow || !input.raw?.inputStamp) return;
    if (!to && !/^(?:(?:microsoft )?(?:excel|word|powerpoint)|task manager|file explorer|notepad|visual studio code)$/i.test(name)) return;
    try {
      const room = require('../desk/task-room');
      return room.prepare(ctx, mover, to || room.target(name), before, () => serial === token, signal || talk.stopped?.signal);
    } catch { /* inability to verify a window must never prevent opening it */ }
  }
  agent.open = async (target, app = null, signal = null) => {
    const token = ++serial;
    const m = /^(.+?) on (?:the |my )?([\w ,]{1,40})$/i.exec(target || ''), names = monitors.kept.names.map((n) => n.name);
    const place = m && !(app || ctx.apps?.find?.(target, 95)) && placeOf(m[2], names);
    if (place) {
      if (count() > 1 && !place.to && /^(?:left|right|top|bottom|middle)$/i.test(m[2])) Object.assign(place, { to: { by: place.spot === 'centre' ? 'middle' : place.spot }, spot: null }); // "open Word on left"
      const [, bare, browser] = /^(\S+) (?:in|with|using) (.+)$/i.exec(m[1]) || [null, m[1], null], url = toUrl(bare);
      const found = url ? null : ctx.apps?.find?.(m[1]);
      if (!url && !found) throw new Error(`no installed app is called "${m[1]}"; try its website, or the Start menu (key win, then type its name)`);
      const step = url ? { kind: 'open', target: url, browser, title: bare } : { kind: 'open', target: m[1], app: found };
      await desk.run({ act: 'put', things: [{ open: step, name: found?.name || bare, ...place }] }, signal);
      return;
    }
    const before = new Set(input.listWindows().map((w) => w.id));
    if (app || target) desk.launched.set(String(app?.name || target).toLowerCase(), Date.now());
    // The instant launcher and the PC skill can both open the same page.
    // Give both paths the same verified target without changing their reply.
    const page = isWin && app?.cmd?.[0] === 'explorer.exe' && /^ms-settings:[a-z0-9-]+$/.test(app.cmd[1]);
    const to = app?.destination || (page && require('../pc/destinations').byAddress.get(app.cmd[1]));
    const watch = observe(token, before, to, app?.name || target, signal);
    await open(target, app, signal);
    // A page name (e.g. "Display") is not an application name. Never move
    // an unrelated newly opened window merely because its title matches.
    if (count() > 1 && !to) desk.follow(app?.name || target, before, signal || talk.stopped?.signal);
    if (watch) void watch().catch(() => {});
  };
  if (isWin && agent.openFolder) {
    const folder = agent.openFolder.bind(agent);
    agent.openFolder = async (name, ...args) => {
      const token = ++serial;
      const to = /^(?:downloads|pictures|music|videos|documents|desktop)$/i.test(name) && require('../pc/destinations').folders.get(name.toLowerCase());
      const watch = to && observe(token, new Set(), to);
      const result = await folder(name, ...args);
      if (watch) void watch().catch(() => {});
      return result;
    };
  }

  // --- where they are ----------------------------------------------------------------------------------
  // Their place counts as it is when they begin to speak, not once the sentence has been understood.
  const { speechStart, submit } = talk;
  talk.speechStart = function (...args) {
    if (this.active !== false) monitors.begin();
    return speechStart.apply(this, args);
  };
  talk.submit = function (text, about = {}, ...rest) {
    if (!about.spoken) monitors.begin();
    return submit.call(this, text, about, ...rest);
  };
  const follow = eyes?.followCursor?.bind(eyes);
  if (follow) {
    // `screen 2` and "monitor 2 of 3" go by the same numbers as all the rest.
    eyes.displays = () => {
      const all = screen.getAllDisplays(), n = new Map(monitors.list().map((x) => [x.id, x.n]));
      return all.sort((a, b) => n.get(String(a.id)) - n.get(String(b.id)));
    };
    eyes.followCursor = () => {
      follow();
      // Where Bob has left the pointer says nothing about where they are looking.
      if (monitors.bobs && count() > 1) eyes.chosen = screen.getAllDisplays().find((d) => String(d.id) === monitors.here().id)?.id ?? eyes.chosen;
    };
  }

  // --- the ways in -----------------------------------------------------------------------------------------
  const plainEnv = () => ({ ...talk.env, desk: null }); // or opening something would come back here
  const env = () => ({ ...plainEnv(), opening: (text) => opening(text, plainEnv(), plan) });
  const skill = new DeskSkill({ desk, talk, agent, env });
  // Every move is noted down, so that it is among what can be undone later on, too.
  const run = desk.run.bind(desk);
  let entry = null; // the last one, which "put it back" takes away again
  desk.run = async (r, signal) => {
    const was = mover.last, told = await run(r, signal), undo = ctx.parts?.undo?.inside, now = mover.last;
    if (r.act === 'undo') return undo?.forget?.(entry), (entry = null), told;
    if (!undo?.done || !now || now === was) return told;
    const open = mover.windows(), known = now.was.filter((w) => open.some((o) => o.id === w.id)), frame = ({ state, x, y, w, h }) => ({ state, x, y, w, h });
    const about = (id) => ({ id, exe: open.find((o) => o.id === id).exe, name: cap(nameOf(open.find((o) => o.id === id))) });
    const step = { op: 'windows', was: known.map((w) => ({ ...about(w.id), ...frame(w) })), after: known.map((w) => ({ ...about(w.id), ...frame(mover.where(w.id)) })) };
    if (JSON.stringify(step.was) !== JSON.stringify(step.after)) entry = undo.done(step, { text: skill.heard || told?.answer || '', said: told?.answer || '' }) || null;
    return told;
  };
  skill.setup = () => ctx.parts?.spaces?.skill?.context?.().opened;
  talk.use(skill);
  talk.env.desk = (text) => skill.step(text);
  talk.desk = skill;
  /** win+shift+arrow without the keys: from the model, and from the older phrases. */
  input.desk = async (keys) => {
    if (keys.length !== 3 || keys[0] !== 'win' || keys[1] !== 'shift' || !/^(?:left|right)$/.test(keys[2]) || count() < 2) return false;
    const w = mover.windows().find((x) => x.front), now = w && mover.where(w.id);
    if (!now) return false;
    const all = monitors.list(), i = all.findIndex((m) => m.id === now.monitor.id), to = all[(i + (keys[2] === 'right' ? 1 : -1) + all.length) % all.length];
    return mover.put([{ id: w.id, name: nameOf(w), to }]).then(() => true, () => false);
  };
  pack.desk = {
    names: () => monitors.kept.names.map((n) => n.name),
    find: (name) => {
      const w = windowOf(name, plainEnv())?.w || findWindow(mover.windows(), name);
      return w ? { id: w.id, name: nameOf(w) } : null;
    },
    run: (r, signal) => desk.run(r, signal),
  };
  agent.desk = {
    display: (id) => (count() > 1 && mover.where(id)?.monitor.id) || null,
    layout: () => (count() > 1 ? ` ${monitors.forModel()}.` : ''),
    on: (id) => {
      const at = count() > 1 && mover.where(id);
      return at && at.state !== 'min' ? ` (monitor ${at.monitor.n})` : '';
    },
  };
  return { desk, monitors, mover, tabs, skill, labels };
};
