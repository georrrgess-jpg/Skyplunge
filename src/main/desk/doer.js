'use strict';
// Does what phrases.js has understood and what the model asks for, and says how it went.
const { isBrowser, findWindow, toUrl, ofSite } = require('../apps');
const { pageTitle } = require('../guides');
const { keyFor } = require('../browsers');
const { told, cap, sleep } = require('./mover');
const { and } = require('./monitors');
const { grid, topmost } = require('./many');
const { split, CALLED, OPPOSITE } = require('./layout');

const OPENS_MS = 12000; // so long a program may take to show its window
const FOLLOW_MS = 9000;
const LAUNCHED_MS = 6000; // one that was started this short a time ago is still on its way
const EXE = { chrome: 'chrome', edge: 'msedge', brave: 'brave', vivaldi: 'vivaldi', firefox: 'firefox' };

class Desk {
  /**
   * @param open the usual way to open something: (target, app, signal)
   * @param perform does a step of the instant lane
   * @param fresh opens a page in a new window of a browser: (key, url), or null where that is not possible
   * @param show shows the numbers on all monitors
   */
  constructor({ input, agent, monitors, mover, tabs, open, perform, fresh = null, show = () => {}, top }) {
    Object.assign(this, { input, agent, monitors, mover, tabs, open, perform, fresh, show, top });
    this.launched = new Map(); // by the name of the program, when
  }

  // --- which one ------------------------------------------------------------------------------
  monitor(ref, from = null) {
    const m = this.monitors.resolve(ref, { from });
    if (m.problem) throw told(m.problem);
    return m;
  }

  /** The window for "this": the one in front, or the first behind Bob's own. */
  front() {
    const list = this.mover.windows(), w = list.find((x) => x.front) || list.find((x) => !x.minimized);
    if (!w) throw told('There is no window open.');
    return { id: w.id, name: nameOf(w) };
  }

  /** The windows last used, front to back. */
  recent(n, not = []) {
    const list = this.mover.windows().filter((w) => !not.includes(w.id));
    return [...list.filter((w) => !w.minimized), ...list.filter((w) => w.minimized)].slice(0, n).map((w) => ({ id: w.id, name: nameOf(w) }));
  }

  /** The window that is meant, opened if need be. @param on the monitor it is for */
  async window(what, on, signal) {
    if (what.here) return this.front();
    if (what.other) {
      const [, w] = this.recent(2);
      if (!w) throw told('There is no other window open.');
      return w;
    }
    if (what.id) return { id: what.id, name: what.name };
    return this.bringUp(what, on, signal);
  }

  // --- opening ----------------------------------------------------------------------------------
  /** Opens what a step of the instant lane stands for, and waits for its window. */
  async bringUp({ open: step, name }, on, signal) {
    const url = step.orOpen || (/^https?:/.test(step.target || '') ? step.target : ''), app = !url && step.app;
    if (url) return { ...(await this.page(url, keyFor(step.browser) || '', on, signal, step.title || name)), fresh: true };
    const list = () => this.mover.windows();
    if (app) {
      const key = keyFor(app.name), there = list().filter((w) => (key ? w.exe === EXE[key] : findWindow([w], app.name, true)));
      const on1 = on && there.find((w) => this.mover.where(w.id)?.monitor.id === on.id);
      if (on1) return { id: on1.id, name };
      if (there.length && !(key && this.fresh)) return { id: there[0].id, name };
      const before = ids(list());
      const waiting = Date.now() - (this.launched.get(app.name.toLowerCase()) || 0) < LAUNCHED_MS;
      if (!waiting && !(key && there.length && (await this.fresh(key, '').catch(() => false)))) await this.open(step.target || app.name, app, signal);
      const w = await this.arrives(waiting ? new Set() : before, (x) => (key ? x.exe === EXE[key] : !!findWindow([x], app.name, true)), signal, { sure: !key });
      if (!w) throw told(`${name} is taking long to open, so I couldn’t place it.`);
      return { id: w.id, name, fresh: true };
    }
    const before = ids(list()), was = list().find((w) => w.front)?.id;
    await this.perform(step);
    const w = await this.arrives(before, step.kind === 'folder' ? (x) => x.exe === 'explorer' : () => true, signal, { was, sure: true });
    if (!w) throw told(`${name} is taking long to open, so I couldn’t place it.`);
    return { id: w.id, name, fresh: true };
  }

  /** A page on a certain monitor: in the browser window that is there, or in a new one. */
  async page(url, wanted, on, signal, name) {
    const list = () => this.mover.windows().filter(isBrowser);
    const key = wanted || this.agent.browsers?.usual?.() || this.agent.browsers?.preferred || Object.keys(EXE).find((k) => list().some((w) => w.exe === EXE[k])) || '';
    const mine = list().filter((w) => !w.minimized && (!key || w.exe === EXE[key]));
    const there = on && mine.find((w) => this.mover.where(w.id)?.monitor.id === on.id);
    if (there) {
      // It is on the screen already, or will be a new tab of the window that is there: that is where browsers put it.
      const site = new URL(url);
      if (site.pathname === '/' && ofSite(pageTitle(there.title), name.toLowerCase())) return { id: there.id, name };
      await this.agent.bring(there.id);
      await this.open(wanted ? `${url} in ${wanted}` : url, null, signal);
      return { id: there.id, name };
    }
    const before = ids(list());
    const own = mine.length && this.fresh && (await this.fresh(key, url).catch(() => false));
    if (!own) await this.open(wanted ? `${url} in ${wanted}` : url, null, signal);
    const w = await this.arrives(before, (x) => isBrowser(x) && (!key || x.exe === EXE[key]), signal, { sure: true, patience: own ? 6000 : 1500 });
    if (!w) throw told(`${name} is taking long to open, so I couldn’t place it.`);
    return { id: w.id, name };
  }

  /**
   * Waits for the window of what was just opened.
   * @param sure one that was open before will do, once no new one comes  @param was the one that was in front
   */
  async arrives(before, fits, signal, { sure = false, was = null, patience = 1500 } = {}) {
    let seen = null;
    for (const from = Date.now(); Date.now() - from < OPENS_MS; await sleep(25)) {
      if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'Aborted' });
      const list = this.mover.windows(), late = Date.now() - from;
      const w = list.find((x) => !before.has(x.id) && !x.minimized && fits(x)) || (sure && late > patience && list.find((x) => x.front && fits(x) && x.id !== was)) || (sure && late > patience * 2 && list.find((x) => x.front && fits(x)));
      // A welcome picture is gone again at once, so the window has to be there twice, at a size that can be used.
      const at = w && this.input.placement(w.id);
      if (at && at.w > 60 && at.h > 40 && seen?.id === w.id && Date.now() - seen.at > 60) return w;
      if (!at) seen = null;
      else if (seen?.id !== w.id) seen = { id: w.id, at: Date.now() };
    }
    return null;
  }

  /** Something is opened without a word about where: a new window goes to the monitor they are working on. */
  follow(target, before, signal) {
    const all = this.monitors.list();
    if (all.length < 2) return;
    const to = this.where?.() || this.monitors.here(all), url = toUrl(String(target).split(/\s/)[0]), since = Date.now();
    const fits = (w) => (url ? isBrowser(w) : !!findWindow([w], target, true));
    this.following = (async () => {
      for (; Date.now() - since < FOLLOW_MS && !signal?.aborted; await sleep(40)) {
        const w = this.mover.windows().find((x) => !before.has(x.id) && !x.minimized && fits(x));
        const now = w && this.mover.where(w.id);
        if (!now) continue;
        if (now.monitor.id === to.id) return;
        const goal = this.mover.goal(now, to);
        await this.mover.set(w.id, goal);
        return this.mover.hold(w.id, goal, { signal });
      }
    })().catch(() => {}); // one that cannot be moved stays where it is
  }

  // --- doing ------------------------------------------------------------------------------------
  /** @param r from phrases.js  @returns { answer, voice } */
  async run(r, signal) {
    const did = (answer) => ({ answer, voice: '' }), says = (answer) => ({ answer, voice: answer });
    const many = this.monitors.list().length > 1;
    switch (r.act) {
      case 'put': return did(await this.put(r.things, signal));
      case 'split': return did(await this.split(r, signal));
      case 'swap': {
        const two = r.things.length ? await Promise.all(r.things.map((t) => this.window(t))) : this.pair();
        if (two.length < 2) throw told('I need two open windows to swap.');
        await this.mover.swap(two[0].id, two[1].id, two.map((w) => w.name));
        return did(`Swapped ${two[0].name} and ${two[1].name}.`);
      }
      case 'pair': {
        const two = this.pair();
        if (two.length < 2) throw told('I see only one window here. Say which two you want to see.');
        return did(await this.split({ act: 'split', things: two.map((w) => ({ id: w.id, name: w.name })) }, signal));
      }
      case 'swapscreens': {
        const all = this.monitors.list(), one = this.monitors.here(all);
        if (!many) throw told('I see only one monitor here.');
        const { moved, stayed } = await this.mover.exchange(one, this.monitors.resolve({ by: 'other' }, { from: one, all }));
        return moved ? did(`Swapped the windows on ${all.length > 2 ? 'those two' : 'your two'} monitors.${left(stayed)}`) : says('There is nothing there that I can move.');
      }
      case 'gather': {
        const to = this.monitor(r.to), { moved, stayed } = await this.mover.gather(to);
        return moved ? did(`Moved ${count(moved, 'window')} to ${this.monitors.call(to)}.${left(stayed)}`) : stayed ? says(`Windows won’t let me move ${stayed === 1 ? 'that one' : 'those'}.`) : did(`Everything is on ${this.monitors.call(to)} already.`);
      }
      case 'size': {
        if (r.way === 'max') return did(await this.put([{ ...r.what, spot: 'max' }], signal)); // "just Word"
        const w = await this.window(r.what), other = !r.factor && /^(?:bigger|wider|smaller|narrower)$/.test(r.way) && this.beside(w);
        // Of two that fill a screen together one only gets more when the other gives way.
        if (other) return did(await this.share({ what: w, rest: other, much: /bigger|wider/.test(r.way) ? '23' : '13' }));
        const got = await this.mover.size(w.id, r.way, w.name, r.factor);
        if (got.full) return says(`${cap(w.name)} fills the screen already.`);
        if (got.same && r.factor) return says('That window is at its size limit.');
        return got.fixed ? says(`${cap(w.name)} only comes in one size.`) : did(r.way === 'restore' ? 'Back to its usual size.' : `Made ${w.name} ${r.way}.`);
      }
      case 'dismissmenu': {
        const { input, agent } = this, id = input.foreground();
        if (Object.hasOwn(r, 'window') && String(id) !== String(r.window)) return says('The window changed, so I left it alone.');
        // A menu has no minimize button. Escape only while this window
        // actually owns an open menu, never as a guess in a document.
        const open = async () => {
          if (input.menuOpen?.(id)) return true;
          const things = await agent.uia?.level?.(id, { over: true, patience: 500 });
          return things?.some((r) => !r.away && ((r.type === 50011 && (r.front || r.open)) || (r.type === 50003 && r.open)));
        };
        if (!id || !(await open())) return says('I don’t see an open menu in this window.');
        if (signal?.aborted || String(input.foreground()) !== String(id)) return says('The window changed, so I left it alone.');
        await input.combo(['esc'], signal);
        if (agent.uia) agent.uia.seen = null;
        await sleep(100);
        if (String(input.foreground()) !== String(id)) return says('I pressed Escape. The active window changed.');
        const still = await open();
        return still === false ? did('Closed the menu.') : says(still ? 'A menu is still open.' : 'I pressed Escape, but couldn’t verify the menu closed.');
      }
      case 'undo': {
        const n = await this.mover.undo();
        return n ? did(n > 1 ? 'Put them back.' : 'Put it back.') : null;
      }
      case 'grid': return this.grid(r);
      case 'only': case 'putaway': return did(await this.away(r));
      case 'closerest': case 'closethese': return this.closeMany(r, signal);
      case 'share': return did(await this.share(r));
      case 'exact': return says(await this.exact(r));
      case 'top': return says(await this.onTop(r));
      case 'where': {
        const m = this.monitors.here();
        if (!many) return says(`You have one monitor${m.label ? `, a ${m.label}` : ''}.`);
        const words = this.monitors.about(m);
        return says(`You’re on monitor ${m.n}${words ? `: ${said(m)}` : ''}.`);
      }
      case 'whichmain': {
        const m = this.monitors.list().find((x) => x.main);
        this.show([m]);
        return says(many ? `Monitor ${m.n}${m.side ? `, the ${m.side === 'middle' ? 'middle one' : `${m.side} one`}` : ''}${m.name ? `, called ${m.name}` : ''}${m.primary ? '' : '. You told me so, Windows counts another one as main'}.` : 'You have only one monitor.');
      }
      case 'whereis': {
        const w = await this.window(r.what), at = this.mover.where(w.id);
        if (!at) throw told(`${cap(w.name)} is not open.`);
        return says(at.state === 'min' ? `${cap(w.name)} is minimized.` : `${cap(w.name)} is on ${this.monitors.call(at.monitor)}.`);
      }
      case 'list': {
        const all = this.monitors.list();
        if (!many) return says(`One: ${all[0].label ? `a ${all[0].label}, ` : ''}${all[0].w} by ${all[0].h}.`);
        this.show(all);
        return says(`${cap(NUMBERS[all.length] || String(all.length))} monitors. ${all.map((m) => `${m.n} is ${said(m) || (m.label ? `a ${m.label}` : 'one of them')}`).join(', ')}.`);
      }
      case 'identify': {
        const all = this.monitors.list();
        this.show(all);
        return did(many ? 'Each one shows its number.' : 'You have one monitor.');
      }
      case 'name': {
        const m = this.monitor(r.to), name = this.monitors.setName(m, r.name);
        this.show([this.monitors.list().find((x) => x.id === m.id)]);
        return says(name ? `Okay, ${r.to.by === 'cursor' ? 'this' : `monitor ${m.n}`} is the ${name} monitor now.` : 'Okay, I’ve forgotten its name.');
      }
      case 'unname': {
        this.monitors.keep({ names: [] });
        return says('Okay, I’ve forgotten the names.');
      }
      case 'setmain': {
        const m = this.monitor(r.to);
        this.monitors.setMain(m);
        this.show([this.monitors.list().find((x) => x.id === m.id)]);
        return says(`Okay, monitor ${m.n}${m.side ? `, the ${m.side} one,` : ''} is your main monitor for me now.`);
      }
      case 'tabgo': return did(`Here is “${(await this.tabs.go(r.name, signal)).slice(0, 60)}”.`);
      case 'tabout': return did(await this.tabOut(r, signal));
      case 'tabjoin': return did(`Moved “${(await this.tabs.join(r.name || '', signal)).name.slice(0, 50)}” to the other window.`);
      case 'tabside': return did(await this.tabSide(r, signal));
      case 'tabs': {
        if (r.how === 'others') {
          // "The other tab" is one. With more than two there it is not all the rest.
          if (r.one && (await this.tabs.strip(this.tabs.here())).length > 2) return says('There are several other tabs. Which one? Say its name.');
          const n = await this.tabs.others(signal);
          return n ? did(`Closed ${count(n, 'other tab')}. Say “undo that” to have ${n === 1 ? 'it' : 'them'} back.`) : says('This is the only tab here.');
        }
        if (r.how === 'duplicates') {
          const n = await this.tabs.duplicates(signal);
          return n ? did(`Closed ${count(n, 'duplicate tab')}.`) : says('No tab is open twice in this window.');
        }
        if (r.how === 'move') {
          const m = await this.tabs.move(r.name || '', r.place, signal);
          if (m.there) return did(m.moved ? `The tab is number ${m.at} now.` : 'The tab was there already.');
          if (r.place === 'first' && m.moved) return did(`The tab is number ${m.at} now, right behind the pinned ones.`);
          return (m.moved ? did : says)(r.place === 'first' ? 'It is right behind the pinned tabs, and no tab goes in front of those.' : `It goes no further than number ${m.at} in the row.`);
        }
        await this.tabs.mark(r.how, r.name || '', signal);
        return did({ pin: 'Pinned it.', unpin: 'Unpinned it.', mute: 'Muted it.', unmute: 'It can be heard again.' }[r.how]);
      }
      default: return null;
    }
  }

  // --- several at once --------------------------------------------------------------------------
  /** All the windows of what was named: "Word" is every window of Word, "the budget window" is that one. */
  async wins(list) {
    const all = this.mover.windows(), out = [];
    for (const what of list) {
      const w = await this.window(what), own = all.find((x) => x.id === w.id);
      const same = own && !what.here && nameOf(own).toLowerCase() === String(w.name).toLowerCase() && own.exe !== 'applicationframehost' ? all.filter((x) => x.exe === own.exe) : [w];
      for (const x of same) if (!out.some((o) => o.id === x.id)) out.push({ id: x.id, name: w.name });
    }
    return out;
  }

  /** All that can be seen, side by side in a grid: on one monitor, or on each the windows that are there. */
  async grid({ to }) {
    const all = this.monitors.list(), only = to && this.monitor(to), jobs = [];
    const open = this.mover.windows().filter((w) => !w.minimized).map((w) => ({ id: w.id, name: cap(nameOf(w)), at: this.mover.where(w.id, all) })).filter((w) => w.at && w.at.state !== 'min');
    for (const m of only ? [only] : all) {
      const here = open.filter((w) => w.at.monitor.id === m.id).slice(0, 9), cells = grid(here.length, m.work);
      // Each goes to the place closest to where it is, so that nothing jumps across the screen.
      for (const cell of here.length > 1 || only ? cells : []) {
        const off = (w) => Math.hypot(w.at.x + w.at.w / 2 - cell.x - cell.w / 2, w.at.y + w.at.h / 2 - cell.y - cell.h / 2);
        const w = here.reduce((a, b) => (off(b) < off(a) ? b : a));
        here.splice(here.indexOf(w), 1);
        jobs.push({ ...w, goal: { state: 'normal', ...cell } });
      }
    }
    if (!jobs.length) return { answer: open.length ? `Only ${open[0].name} is open.` : 'There is no window open.' };
    const front = this.mover.windows().find((w) => w.front)?.id, { moved, stayed, odd } = await this.mover.frames(jobs);
    for (const j of jobs) this.input.raise(j.id);
    if (jobs.some((j) => j.id === front)) this.input.raise(front);
    return { answer: `${cap(NUMBERS[moved] || String(moved))} window${moved === 1 ? '' : 's'} side by side${only && all.length > 1 ? ` on ${this.monitors.call(only)}` : ''}.${left(stayed)}${notes(odd.slice(0, 2))}`, voice: '' };
  }

  /** Puts windows away: those that were named, or all but those. */
  async away({ act, keep, list }) {
    const all = this.mover.windows(), stay = act === 'only' ? await this.wins(keep) : [], gone = act === 'only' ? all.filter((w) => !w.minimized && !stay.some((s) => s.id === w.id)).map((w) => ({ id: w.id, name: nameOf(w) })) : await this.wins(list);
    const min = (w) => ({ ...w, goal: { ...this.mover.where(w.id), state: 'min' } }), back = stay.filter((s) => all.find((w) => w.id === s.id)?.minimized).slice(0, 1);
    const { stayed } = await this.mover.frames([...gone.map(min), ...back.map((w) => ({ ...w, goal: { ...this.mover.where(w.id), state: 'normal' } }))]);
    if (stay.length) await this.mover.front(stay[0].id);
    const names = [...new Set((act === 'only' ? stay : gone).map((w) => cap(w.name)))];
    return act === 'only' ? `Only ${and(names)} ${names.length > 1 ? 'are' : 'is'} showing.${left(stayed)}` : `Put ${and(names)} away.${left(stayed)}`;
  }

  /** Closes several. Each program is only asked to, so it can offer to save. All but some is a lot, so he asks first. */
  async closeMany({ act, keep, list }, signal) {
    const stay = keep?.length ? await this.wins(keep) : [], all = this.mover.windows(), go = act === 'closerest' ? all.filter((w) => !stay.some((s) => s.id === w.id)).map((w) => ({ id: w.id, name: nameOf(w) })) : await this.wins(list);
    if (!go.length) return { answer: keep && !keep.length ? 'Nothing is open.' : 'Nothing else is open.' };
    const review = this.review?.();
    const picked = review && await review.windows(go, signal);
    if (picked) go.splice(0, go.length, ...picked.targets);
    const names = [...new Set(go.map((w) => cap(w.name)))], said = names.length > 6 ? `${names.slice(0, 5).join(', ')} and ${names.length - 5} more` : and(names);
    if (act === 'closerest') {
      if (!this.agent.running) this.agent.halted = false; // an earlier stop is over
      const { yes, why } = await this.agent.askApproval(`Close ${keep.length ? (go.length === 1 ? 'the other window' : `the ${go.length} other windows`) : go.length === 1 ? 'your window' : `all ${go.length} windows`}: ${said}?`);
      if (!yes) return why ? true : { answer: 'Okay, they stay open.', voice: 'Okay.' };
    }
    if (signal?.aborted) return true;
    if (picked && !picked.valid()) return { answer: 'The windows changed while you were deciding. I left them open.' };
    for (const w of go) this.input.closeWindow(w.id);
    const rest = () => go.filter((w) => this.mover.windows().some((x) => x.id === w.id));
    for (const end = Date.now() + (this.closing ?? 2500); Date.now() < end && rest().length;) await sleep(60);
    const still = [...new Set(rest().map((w) => cap(w.name)))], answer = still.length ? `${and(still)} ${still.length === 1 ? 'is' : 'are'} still open, and may be asking you whether to save.` : `Closed ${said}.`;
    return { answer, voice: still.length ? answer : '' };
  }

  /** "Give Chrome two thirds": on the side it is on already, and another one may have the rest. */
  async share({ what, rest, much, side }) {
    const w = await this.window(what), other = rest && (await this.window(rest)), at = this.mover.where(w.id), m = other ? this.shared([w, other]) : at.monitor;
    const on = side || (at.state === 'normal' && at.x + at.w / 2 > at.monitor.work.x + at.monitor.work.w * 0.55 ? 'right' : 'left'), spot = `${on}${much}`;
    const jobs = [{ ...w, to: m, spot }, ...(other ? [{ ...other, to: m, spot: OPPOSITE[spot] }] : [])];
    return this.report(jobs, await this.mover.put(jobs));
  }

  async exact({ what, w, h }) {
    const win = await this.window(what), at = this.mover.where(win.id), { work } = at.monitor;
    if (w > work.w || h > work.h) return `That does not fit: there is room for ${work.w} by ${work.h} here.`;
    const from = at.state === 'normal' ? at : { ...work }, goal = { state: 'normal', x: Math.min(from.x, work.x + work.w - w), y: Math.min(from.y, work.y + work.h - h), w, h };
    const got = (await this.mover.frames([{ ...win, goal }])).odd[0], now = this.mover.where(win.id);
    await this.mover.front(win.id);
    return got ? `${cap(win.name)} won’t take that size. It is ${now.w} by ${now.h} now.` : `${cap(win.name)} is ${w} by ${h} now.`;
  }

  /** Above all others, and stays there until told otherwise or closed. */
  async onTop({ what, on }) {
    const w = await this.window(what), native = (this.top ??= topmost());
    if (!native) return 'I can’t keep a window on top here.';
    if (!native.set(w.id, on)) return `Windows won’t let me change ${w.name}. It most likely runs as administrator.`;
    if (on) await this.mover.front(w.id);
    return on ? `${cap(w.name)} stays on top now. Say “unpin ${w.name}” to change that back.` : `${cap(w.name)} is a window like any other again.`;
  }

  /** The two that "them" are: those last put side by side if they are still in view, else the last two used. */
  pair() {
    const last = this.mover.last?.was;
    if (last?.length === 2 && last.every((w) => this.mover.windows().some((x) => x.id === w.id && !x.minimized))) return last.map((w) => ({ id: w.id, name: nameOf(this.mover.windows().find((x) => x.id === w.id)) }));
    return this.recent(2);
  }

  /** The one that shares the screen half and half with this window, as the two were set last, or null. */
  beside(w) {
    const two = this.mover.last?.was?.length === 2 && this.mover.last.was.some((x) => x.id === w.id) ? this.pair() : [], other = two.find((x) => x.id !== w.id);
    if (!other || two.length !== 2) return null;
    const a = this.mover.where(w.id), b = this.mover.where(other.id), { work } = a.monitor, near = (x, y) => Math.abs(x - y) < 24;
    return [a, b].every((x) => x.state === 'normal' && near(x.w, work.w / 2) && near(x.h, work.h)) && near(Math.abs(a.x - b.x), work.w / 2) ? other : null;
  }

  async put(things, signal) {
    const list = [], fresh = [];
    for (const t of things) {
      // "The other monitor" is seen from where the window is, and that is known only once it is there.
      const seen = t.open ? null : this.mover.where((await this.window(t)).id)?.monitor;
      const to = t.to ? this.monitor(t.to, seen) : null;
      const w = await this.window(t, to || (t.open && this.monitors.here()), signal);
      list.push({ ...w, spot: t.spot, to: to || (w.fresh ? this.monitors.here() : null) });
      if (w.fresh) fresh.push(list.at(-1));
    }
    // Two halves are of one monitor, though the windows may be on two.
    if (list.length > 1 && list.every((l) => l.spot && !l.to)) {
      const on = this.shared(list);
      list.forEach((l) => (l.to = on));
    }
    const same = list.length === 1 && !list[0].spot && !list[0].fresh && this.mover.where(list[0].id);
    if (same && same.state !== 'min' && same.monitor.id === list[0].to?.id) {
      await this.mover.front(list[0].id);
      return `${cap(list[0].name)} is on ${this.monitors.call(list[0].to)} already.`;
    }
    const odd = await this.mover.put(list);
    this.hold(fresh, signal);
    return this.report(list, odd);
  }

  /** Programs that have just started may still move themselves about. */
  hold(fresh, signal) {
    for (const w of fresh) {
      const at = this.mover.where(w.id);
      if (at) this.mover.hold(w.id, { state: at.state, x: at.x, y: at.y, w: at.w, h: at.h }, { signal }).catch(() => {});
    }
  }

  /** The monitor for windows that share one: where the user is if one of them is there, else where the first is. */
  shared(list) {
    const all = this.monitors.list(), here = this.monitors.here(all), on = list.map((w) => this.mover.where(w.id, all)).filter((w) => w && w.state !== 'min').map((w) => w.monitor);
    return on.find((m) => m.id === here.id) || on[0] || here;
  }

  async split({ things, to }, signal) {
    const on = to && this.monitor(to), list = [];
    for (const t of things) list.push(await this.window(t, on || this.monitors.here(), signal));
    if (list.length < 2) {
      list.push(...this.recent(2 - list.length, list.map((w) => w.id)));
      if (list.length < 2) throw told(list.length ? `Only ${list[0].name} is open. Tell me what to put next to it.` : 'There is no window open to put side by side.');
    }
    if (new Set(list.map((w) => w.id)).size < list.length) throw told('That is the same window twice.');
    const m = on || this.shared(list), spots = split(list.length, m.work);
    const jobs = list.map((w, i) => ({ ...w, to: m, spot: spots[i] }));
    const odd = await this.mover.put(jobs);
    this.hold(jobs.filter((w) => w.fresh), signal);
    const where = this.monitors.list().length > 1 ? ` on ${this.monitors.call(m)}` : '';
    return `${and(list.map((w) => cap(w.name)))} ${spots[0] === 'top' ? 'one above the other' : 'side by side'}${where}.${notes(odd)}`;
  }

  report(list, odd) {
    const many = this.monitors.list().length > 1;
    const line = list.map((l) => {
      const spot = l.spot && CALLED[l.spot], on = l.to && many ? this.monitors.call(l.to) : '';
      if (!spot) return `${l.name} is on ${on || 'your monitor'}`;
      return `${l.name} is ${spot}${on && !(list.length > 1 && l !== list.at(-1) && list.every((x) => x.to?.id === l.to.id)) ? ` ${/left$|right$|size$/.test(spot) ? 'on' : 'of'} ${on}` : ''}`;
    });
    return `${cap(and(line))}.${notes(odd)}`;
  }

  async tabOut({ name = '', to, spot }, signal) {
    const w = await this.tabs.out(name, signal), short = `“${w.name.slice(0, 50)}”`;
    if (!to && !spot) return w.alone ? `${short} has a window of its own already.` : `${short} is in a window of its own.`;
    const from = this.mover.where(w.from || w.id)?.monitor, m = to ? this.monitor(to, from) : from;
    const job = [{ id: w.id, name: short, to: m, spot }];
    const odd = await this.mover.put(job);
    if (!w.alone) this.mover.last = null; // going back would not bring the tab home
    this.hold(job, signal);
    return this.report(job, odd);
  }

  async tabSide({ a, b, to }, signal) {
    let first = await this.tabs.find(a), second;
    if (b === null) { // "these two tabs": the one that is shown and its neighbour
      const i = first.strip.indexOf(first.tab);
      const next = first.strip[i + 1] || first.strip[i - 1];
      if (!next) throw told('There is only one tab here.');
      second = { ...first, tab: next };
    } else second = await this.tabs.find(b);
    if (first.tab === second.tab) throw told('That is the same tab twice.');
    let left = first.w.id, right = second.w.id;
    if (left === right) {
      // The one that is not shown goes out, so the other stays where it is.
      const goes = this.tabs.shown(first.w, first.strip) === first.tab ? second : first;
      const before = ids(this.tabs.windows());
      const out = await this.tabs.out(goes.tab.name, signal);
      if (before.has(out.id)) throw told('The tab would not come out of its window.');
      if (goes === first) (left = out.id), await this.tabs.show(await this.tabs.find(second.tab.name), signal);
      else right = out.id;
    } else {
      await this.tabs.show(second, signal);
      await this.tabs.show(first, signal);
    }
    const list = [{ id: left, name: 'one tab' }, { id: right, name: 'the other' }], m = to ? this.monitor(to) : this.shared(list), spots = split(2, m.work);
    const odd = await this.mover.put(list.map((w, i) => ({ ...w, to: m, spot: spots[i] })));
    return `The two tabs are ${spots[0] === 'top' ? 'one above the other' : 'side by side'}.${notes(odd)}`;
  }
}

const NUMBERS = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
const ids = (list) => new Set(list.map((w) => w.id));
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const left = (n) => (n ? ` ${n === 1 ? 'One' : n} would not move; ${n === 1 ? 'it' : 'they'} most likely run${n === 1 ? 's' : ''} as administrator.` : '');
const notes = (odd) => (odd.length ? ` ${and(odd.map((o) => cap(o.name)))} ${odd.every((o) => o.fixed) ? `only come${odd.length === 1 ? 's' : ''} in one size` : `won’t go that small, so ${odd.length === 1 ? 'it takes' : 'they take'} a bit more room`}.` : '');
/** "your main one, in the middle, called gaming" */
const said = (m) => [m.main && 'your main one', m.side && (m.side === 'middle' ? 'in the middle' : /top|bottom/.test(m.side) ? `at the ${m.side}` : `on the ${m.side}`), m.laptop && 'the laptop', m.tv && 'a TV', m.tall && 'upright', m.name && `called ${m.name}`].filter(Boolean).join(', ');

/** What Bob calls a window: its program, or for a browser the page. */
const PROGRAMS = { winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', brave: 'Brave', code: 'VS Code', explorer: 'the folder', notepad: 'Notepad', outlook: 'Outlook', olk: 'Outlook', mspaint: 'Paint', spotify: 'Spotify', discord: 'Discord', slack: 'Slack', 'ms-teams': 'Teams' };
const nameOf = (w) => PROGRAMS[w.exe] || w.title.split(/\s[-–—|]\s/).at(-1).slice(0, 30) || 'that window';

module.exports = { Desk, nameOf };
