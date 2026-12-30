'use strict';
// Does what was asked of the setups, and says so in a sentence or two.
const { understand } = require('./phrases');
const { keyOf } = require('./store');

const ABOUT_MS = 3 * 60e3; // for so long "it" is the setup they were talking about
const UNDO_MS = 5 * 60e3;
const ASK_MS = 45e3;
const QUICK_MS = 1800; // what is done by then is told at once, the rest when it is

const say = (list, most = 4) => {
  const some = list.length > most ? [...list.slice(0, most - 1), `${list.length - most + 1} more`] : list;
  return some.length < 2 ? some.join('') : `${some.slice(0, -1).join(', ')} and ${some.at(-1)}`;
};
const things = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** "your school setup" */
const called = (s) => `your ${/^(?:\p{Lu}{2}|\p{Lu}.*\p{Lu})/u.test(s.name) ? s.name : s.name.charAt(0).toLowerCase() + s.name.slice(1)} setup`;
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** What is in a setup, in words: "Word, Chrome with 4 tabs and Spotify". */
function contents(s, most = 5) {
  const seen = new Map();
  for (const i of s.items) {
    const name = i.file ? i.file.split(/[\\/]/).pop() || i.name : i.name;
    const old = seen.get(name) || { n: 0, tabs: 0 };
    seen.set(name, { n: old.n + 1, tabs: old.tabs + (i.tabs?.length || 0) });
  }
  return say([...seen].map(([name, { n, tabs }]) => (tabs > 1 ? `${name} with ${tabs} tabs` : n > 1 ? `${things(n, `${name} window`)}` : /^::/.test(name) ? 'a folder' : name)), most);
}

class SpacesSkill {
  /**
   * @param deps { store, look, opener, talk, agent, home, sites(name) => address, files, apps, input, music, now, say(text, voice), settle(ms) }
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, quick: QUICK_MS, own: () => true, music: null }, deps);
    this.order = 8.03; // before the widgets, whose boards for a meeting or the morning are called setups as well
    this.recent = this.last = this.asked = this.opening = null;
  }

  touch(s) {
    this.recent = s && { id: s.id, at: this.now() };
  }

  context(running) {
    const { store } = this, fresh = this.recent && this.now() - this.recent.at < ABOUT_MS ? store.get(this.recent.id) : null;
    const last = this.last && this.now() - this.last.at < UNDO_MS && this.talk.request - this.last.request <= 1;
    return { find: (n, loose) => store.find(n, loose), recent: fresh, opened: this.opened && this.now() - this.opened.at < ABOUT_MS ? store.get(this.opened.id) : null, undoable: !running && last, running, monitorIn: this.monitorIn };
  }

  match(text, { running = false, wasAsked = false, ...about } = {}) {
    const asked = this.asked && this.now() - this.asked.at < ASK_MS ? this.asked : null;
    if ('spoken' in about) this.asked = null; // whatever they say, it was the answer
    if (asked && !running) {
      const name = text.trim().replace(/[.!?\s]+$/, '').replace(/^(?:(?:call|name) it|as|my|the|please|just|um+|uh)[ ,]+/i, '').replace(/^my /i, '');
      const r = understand(text, this.context(running));
      if (!r && /^[\p{L}\p{N}][\p{L}\p{N}'’ &-]{0,39}$/u.test(name) && name.split(' ').length <= 4 && keyOf(name) && !/^(?:no|nothing|never mind|stop|cancel|forget it|yes|okay|ok)$/i.test(name)) return this.does({ act: 'save', name: upper(name.replace(/ set-?up$/i, '')) }, 'certain');
    }
    if (wasAsked) return null; // it may be the answer to a question of the model
    const r = understand(text, this.context(running));
    if (!r || ('spoken' in about && !this.own())) return null;
    return this.does(r, ['list', 'what', 'page', 'undo'].includes(r.act) ? 'soon' : 'certain');
  }

  does(r, care) {
    return { care, run: async () => {
      const told = await this[`do_${r.act}`](r);
      return typeof told === 'string' ? { answer: told } : told;
    } };
  }

  /** What "undo that" would take back. */
  can(undo, name) {
    this.last = { undo, name, at: this.now(), request: this.talk.request };
  }

  // --- keeping ------------------------------------------------------------------------------
  async do_save({ name }) {
    if (!name) {
      this.asked = { at: this.now() };
      return { answer: 'What should I call this setup? School, work, or anything you like.', voice: 'What should I call it?' };
    }
    this.talk.setState?.('acting', 'Looking at what is open');
    const { request, epoch } = this.talk, now = await this.take();
    if (epoch !== this.talk.epoch) return true;
    if (!now.items.length) return 'There’s nothing open that I could save. Open what you need, then tell me again.';
    const old = this.store.find(name, false), s = this.store.put(name, now);
    this.touch(s);
    if (request === this.talk.request) this.can(async () => (old ? this.store.restore(s.id) : this.store.remove(s.id), old ? `${upper(called(s))} is as it was before.` : `I’ve let go of ${called(s)}.`));
    return this.saved(s, now, old ? 'Updated' : 'Saved');
  }
  saved(s, now, how) {
    const unseen = s.items.reduce((n, i) => n + (i.unseen || 0), 0), kept = s.items.length;
    const but = [unseen && `I couldn’t see the address of ${things(unseen, 'tab')}`, now.left && `I left out ${now.left === 1 ? 'a private window' : `${now.left} private windows`}`].filter(Boolean);
    const answer = `${how} ${called(s)}: ${contents(s)}.${but.length ? ` ${upper(but.join(', and '))}.` : ''}`;
    return { answer, voice: `${how} ${called(s)}, with ${things(kept, 'window')}.${but.length ? ` ${upper(but.join(', and '))}.` : ''}`, acts: [{ label: 'Show', send: 'island:home', data: 'spaces' }] };
  }
  /** What is open right now, with the playlist that is on. */
  async take() {
    const [now, music] = await Promise.all([this.look.all(), Promise.resolve(this.music?.()).catch(() => null)]);
    return { ...now, music: music || null };
  }
  do_update({ setup }) {
    return this.do_save({ name: setup.name });
  }
  do_rename({ setup, name }) {
    const before = setup.name;
    try {
      this.store.rename(setup.id, name);
    } catch (e) {
      return e.message;
    }
    this.touch(setup);
    this.can(() => (this.store.rename(setup.id, before), `It’s called ${before} again.`));
    return `It’s ${called(this.store.get(setup.id))} now.`;
  }
  do_delete({ setup }) {
    this.store.remove(setup.id);
    this.can(() => (this.store.restore(setup.id), this.touch(setup), `${upper(called(setup))} is back.`));
    return { answer: `Deleted ${called(setup)}. Your windows and files stay as they are. Say “undo that” to have it back.`, voice: `Deleted ${called(setup)}.` };
  }

  // --- what is in them ----------------------------------------------------------------------------
  do_none({ name }) {
    const all = this.store.items;
    return { answer: `I don’t know a setup called ${name}.${all.length ? ` You have ${say(all.map((s) => s.name), 6)}.` : ''} Arrange your windows and say “save this as my ${name.toLowerCase()} setup”.`, voice: `You don’t have a setup called ${name} yet.${all.length ? '' : ' Arrange your windows and tell me to save it.'}` };
  }
  do_list() {
    const all = this.store.items;
    if (!all.length) return { answer: 'None yet. Open the programs, files and pages you need for something, then say “save this as my school setup”.', voice: 'None yet. Arrange your windows, then say: save this as my school setup.' };
    if (all.length === 1) this.touch(all[0]);
    return { answer: `${all.length === 1 ? 'One' : upper(String(all.length))}: ${say(all.map((s) => s.name), 9)}.`, acts: [{ label: 'Show', send: 'island:home', data: 'spaces' }] };
  }
  do_what({ setup }) {
    this.touch(setup);
    if (!setup.items.length) return `${upper(called(setup))} is empty.`;
    return { answer: `${contents(setup, 9)}${setup.music ? `, with ${setup.music.name} playing` : ''}.`, acts: [{ label: 'Show', send: 'island:home', data: 'spaces' }] };
  }
  do_page({ setup }) {
    if (setup) this.touch(setup);
    this.home.open('spaces');
    if (setup) this.home.tell('spaces', { show: setup.id });
    return { answer: setup ? `Here’s ${called(setup)}.` : 'Here are your setups.', voice: 'Here you go.' };
  }

  // --- changing them ---------------------------------------------------------------------------------
  async do_add({ setup, what }) {
    const made = await this.find(what);
    if (made === undefined) return { answer: `I couldn’t find “${what}”. Open it, then say “add this window to ${called(setup).replace('your', 'my')}”.`, voice: `I couldn’t find ${what}. Open it, and tell me to add this window.` };
    if (!made) return 'That one is private, so I don’t keep it.';
    const s = this.put(setup, made);
    if (!s) return `${made.item.name} is in ${called(setup)} already.`;
    this.touch(s);
    this.can(() => (this.store.restore(s.id), `Taken out of ${called(s)} again.`));
    return `Added ${made.named || contents({ items: [made.item] })} to ${called(s)}.`;
  }
  /** Adds an item, or pages to a browser that is in the setup. @returns the setup, or null when it is in there already */
  put(setup, { item, screens, page }) {
    const items = structuredClone(setup.items);
    if (page) {
      const there = items.find((i) => i.kind === 'browser' && (!item.exe || i.exe === item.exe)) || items.find((i) => i.kind === 'browser');
      if (there) {
        if (there.tabs.some((t) => t.url === page.url)) return null;
        there.tabs.push(page);
        return this.store.edit(setup.id, { items });
      }
    }
    const same = (i) => i.kind === item.kind && (item.file ? i.file?.toLowerCase() === item.file.toLowerCase() : item.kind === 'program' && i.name === item.name);
    if (items.some(same)) return null;
    const next = { ...item };
    let all = setup.screens;
    if (item.at && screens) { // its place is on the screens of now
      const { pair, fit } = require('./place');
      if (!all.length) all = screens;
      else {
        const { to } = pair(screens, all);
        next.at = fit(item.at, screens[item.screen], all[to[item.screen]]);
        next.at.x -= all[to[item.screen]].work.x;
        next.at.y -= all[to[item.screen]].work.y;
        next.screen = to[item.screen];
      }
    }
    delete next.front;
    return this.store.edit(setup.id, { screens: all, items: [...items, next] });
  }
  /** What they mean by "Spotify", "youtube.com", "this window" or "budget.xlsx". @returns null for something private, undefined for nothing at all */
  async find(what) {
    const said = what.replace(/^["“](.*)["”]$/, '$1').trim();
    if (/^(?:this|that|it|the (?:front |current )?window|(?:this|that|the current|my current|the open) (?:window|program|app|page|tab|website|site|file|document|folder|browser)(?: here)?)$/i.test(said)) {
      const w = this.look.windows().find((x) => x.front) || this.look.windows()[0];
      if (!w) return undefined;
      const made = await this.look.one(w);
      if (!made) return null;
      const { item } = made;
      if (item.kind === 'browser' && /page|tab|site/i.test(said)) return item.tabs[0] ? { item: { ...item, tabs: item.tabs.slice(0, 1), unseen: 0 }, screens: made.screens, page: item.tabs[0], named: item.tabs[0].title } : undefined;
      return made;
    }
    const app = this.apps.find(said, 80);
    if (app) return { item: { kind: 'program', name: app.name.replace(/^(?:Google|Microsoft) (?=\w)/, ''), exe: this.exeFor(said) } };
    const url = this.sites(said);
    if (url) {
      const { cleanUrl, hostOf } = require('./safe'), clean = cleanUrl(url);
      if (!clean) return null;
      const b = this.browser(), page = { url: clean, title: said.charAt(0).toUpperCase() + said.slice(1) };
      return { item: { kind: 'browser', name: b.name, exe: b.exe, tabs: [page], unseen: 0 }, page, named: /\./.test(said) ? hostOf(clean) : page.title };
    }
    const hits = await this.files.find(said.replace(/^(?:the |my )?(?:file|document|spreadsheet|presentation) (?:called |named )?/i, '')).catch(() => []);
    if (hits[0] && (hits.length === 1 || hits[0].score > hits[1].score || hits[0].score === 3)) return { item: { kind: 'file', name: hits[0].file.split(/[\\/]/).pop(), file: hits[0].file, exe: '' } };
    const near = this.apps.find(said);
    return near ? { item: { kind: 'program', name: near.name, exe: '' } } : undefined;
  }
  do_remove({ setup, what }) {
    const key = keyOf(what.replace(/ (?:window|app|program|tab|page)$/i, '')), text = (i) => keyOf(`${i.name} ${i.file ? i.file.split(/[\\/]/).pop() : ''}`);
    const words = key.split(' ').filter(Boolean), fits = (t) => words.length && words.every((w) => ` ${t}`.includes(` ${w}`));
    const items = structuredClone(setup.items);
    let gone = items.filter((i) => fits(text(i))), named = '';
    let rest = items.filter((i) => !gone.includes(i));
    if (!gone.length) { // a page in a browser
      const pages = items.flatMap((i) => (i.tabs || []).map((t) => ({ i, t }))).filter(({ t }) => fits(keyOf(t.title)) || t.url.toLowerCase().includes(key.replace(/ /g, '')));
      if (!pages.length) return `I don’t see ${what} in ${called(setup)}. It has ${contents(setup)}.`;
      for (const { i, t } of pages) i.tabs = i.tabs.filter((x) => x !== t);
      rest = items.filter((i) => i.kind !== 'browser' || i.tabs.length || i.unseen || !pages.some((p) => p.i === i));
      named = pages.length === 1 ? pages[0].t.title : things(pages.length, 'page');
    }
    const s = this.store.edit(setup.id, { items: rest });
    this.touch(s);
    this.can(() => (this.store.restore(s.id), `${upper(called(s))} is as it was.`));
    return `Took ${named || contents({ items: gone })} out of ${called(s)}.`;
  }

  // --- opening -----------------------------------------------------------------------------------------
  async do_open({ setup, rest = false, to = null }) {
    this.touch(setup);
    const on = to ? this.screenAt(to) : null; // says so when there is no such monitor
    if (on?.problem) return on.problem;
    if (!setup.items.length) return `${upper(called(setup))} is empty. Open what belongs to it and say “update my ${setup.name.toLowerCase()} setup”.`;
    this.talk.setState?.('acting', `Opening ${called(setup)}`);
    const { epoch } = this.talk, mine = (this.opening = {}), going = () => epoch === this.talk.epoch && this.opening === mine;
    const begun = this.now(), work = this.bring(setup, going, on?.at ?? null).catch((e) => (console.error('Setup:', e), { failed: true }));
    const done = (r) => {
      if (this.opening === mine) this.opening = null;
      if (!r || r.failed) return r;
      this.store.used(setup.id);
      this.opened = { id: setup.id, ids: r.ids, at: this.now() };
      return r;
    };
    const early = await Promise.race([work, sleep(this.quick).then(() => 'later')]);
    if (early !== 'later') {
      const r = done(early);
      if (!r) return true;
      this.undoOpen(setup, r);
      if (rest && !r.failed) return this.do_rest({ setup, before: this.told(setup, r) });
      return this.told(setup, r);
    }
    const { request } = this.talk;
    work.then(async (late) => {
      const r = done(late);
      if (!r) return;
      if (request === this.talk.request) this.undoOpen(setup, r);
      if (rest && !r.failed) return void this.tell(await this.do_rest({ setup, before: this.told(setup, r) }));
      const told = this.told(setup, r);
      // When all went well they see it themselves, and need not be told aloud.
      this.tell(this.fine(r) ? { ...told, voice: this.now() - begun > 8000 ? told.voice : '' } : told);
    }).catch((e) => console.error('Setup:', e));
    return { answer: `Opening ${called(setup)}.`, voice: `Opening ${called(setup)}.` };
  }
  /** The windows, and then the music, whose player likes to come to the front. */
  async bring(setup, going, on = null) {
    const r = await this.opener.open(setup, { going, on });
    if (r && setup.music && this.play && going()) {
      if (!(await Promise.resolve(this.play(setup.music, going)).catch(() => false))) r.wrong.push({ name: setup.music.name, why: 'music' });
      if (r.front && going()) await this.opener.front(r.front);
    }
    return r;
  }
  undoOpen(setup, r) {
    if (r.was) this.can(async () => {
      const n = await this.opener.back(r.was);
      return n ? `The windows are back where they were.${r.started ? ' What I opened is still open.' : ''}` : 'Those windows are gone, so there was nothing to put back.';
    });
  }
  /** What did not work, each with its reason in a few words. */
  told(setup, r) {
    if (r.failed) return { answer: `Something went wrong with ${called(setup)}. Please try once more.` };
    const [late, slow] = ['late', 'slow'].map((why) => r.wrong.filter((w) => w.why === why).map((w) => w.name)), fixed = r.wrong.filter((w) => w.why === 'fixed').map((w) => w.name), other = r.wrong.filter((w) => !['late', 'slow', 'fixed'].includes(w.why));
    const but = [
      late.length && `${say(late)} did not come up`,
      slow.length && `${say(slow)} ${slow.length === 1 ? 'is still starting, and I’ll put it in place when it comes' : 'are still starting, and I’ll put them in place when they come'}`,
      other.length && `${say(other.map((w) => w.name))} could not be opened`,
      fixed.length && `Windows doesn’t let me move ${say(fixed)}`,
      r.unseen && `${things(r.unseen, 'tab')} had no address I could keep`,
      r.missing && (r.missing === 1 ? 'one screen is missing, so its windows are on this one' : `${r.missing} screens are missing, so their windows are on this one`),
    ].filter(Boolean);
    if (!r.ok.length) return { answer: `I couldn’t get ${called(setup)} up: ${say(but)}.` };
    return { answer: `${upper(called(setup))} is ready.${but.length ? ` ${upper(but.join('; '))}.` : ''}`, voice: `${but.length ? '' : 'Ready.'}${but.length ? `${upper(but.join('; '))}.` : ''}` };
  }
  fine(r) {
    return !r.failed && r.ok.length > 0 && !r.wrong.length && !r.unseen && !r.missing;
  }
  /** Closes what does not belong to a setup, once they have said yes. Each program is only asked to, so it can offer to save. */
  async do_rest({ setup, before = null }) {
    const ids = this.opened?.id === setup.id ? this.opened.ids : [], list = this.opener.others(ids);
    if (!list.length) return before || 'Nothing else is open.';
    const first = before && before.voice && !/^Ready/.test(before.voice) ? `${before.voice} ` : '';
    const { parts, NAMES } = require('./look');
    const names = list.map((w) => (/^(?:chrome|msedge|firefox|brave|explorer)$/.test(w.exe) ? `${NAMES[w.exe]} (${parts(w.title).first.slice(0, 40)})` : NAMES[w.exe] || parts(w.title).last || parts(w.title).first).slice(0, 60));
    if (!this.agent.running) this.agent.halted = false; // an earlier stop is over
    const { yes, why } = await this.agent.askApproval(`Close ${list.length === 1 ? 'the other window' : `the ${list.length} other windows`}: ${say(names, 6)}?`);
    if (!yes) return why ? true : 'Okay, they stay open.';
    const still = await this.close(list);
    return `${first}${still.length ? `${say(still.map((w) => NAMES[w.exe] || parts(w.title).last || w.title))} ${still.length === 1 ? 'is' : 'are'} still open, and may be asking you whether to save.` : `Closed ${list.length === 1 ? 'it' : `all ${list.length}`}.`}`;
  }
  async close(list) {
    for (const w of list) this.input.closeWindow(w.id);
    const left = () => {
      const here = new Set(this.input.listWindows().map((w) => String(w.id)));
      return list.filter((w) => here.has(String(w.id)));
    };
    for (const end = this.now() + (this.closing ?? 2500); this.now() < end && left().length; ) await sleep(80);
    return left();
  }
  async do_undo() {
    const { last } = this;
    this.last = null;
    return last.undo();
  }
}

module.exports = { SpacesSkill, contents, called, say };
