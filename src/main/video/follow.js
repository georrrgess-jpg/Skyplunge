'use strict';
// Does one step of what a video showed, in the program as it is on this PC, and looks whether the screen then shows what
// the video did. Where something is goes by what worked here before, then by the guide of the program, then as the video
// has it. What is not there is looked for in the menus under other names; then the model may say which of the names that
// are really there is meant; and then the user is asked, with the still beside it. Whatever is found out is kept with the
// step, so that the next run does not have to find it out again.
const { sleep, Aborted } = require('../input');
const { walk } = require('../menus/walk');
const { bare, key: keyOf, others } = require('../menus/names');
const { labelRisk } = require('../risk');
const { tokens, stem } = require('./search');
const { sentence } = require('./steps');
const { learn } = require('./knowhow');
const { takesCommands } = require('../shells');

const MENU = 50011, TAB = 50019, BUTTONS = new Set([50000, 50002, 50003, 50011, 50013, 50019, 50031, 50005, 50007]), BOXES = new Set([50002, 50003, 50004, 50013, 50015, 50016]);
const LOOK_MS = 90, SHOWS_MS = 2600, MOST_MENUS = 14, MOST_DEEP = 14, MOST_ROWS = 260, SEARCH_MS = 16000;
const SURE = 0.86, AHEAD = 0.18; // how alike two names have to be, and how far ahead of the next, to press without asking
const SAME = 0.00006, LITTLE = 60, STAYS_MS = 650; // of the picture; dots, as many as the clock may have; a caret is gone again before that

const pathKey = (p) => p.map(keyOf).join('>');
const quoted = (s) => String(s).replace(/"/g, '');
/** The line of the command language for a way. */
const pressLine = (path) => (path.length > 1 ? `menu exactly ${path.join(' > ')}` : `press ${path[0]}`);

/** How alike two names are, by their words: 1 for the same. */
function alike(a, b) {
  const x = tokens(bare(a)).map(stem), y = tokens(bare(b)).map(stem);
  if (!x.length || !y.length) return 0;
  if (keyOf(a) === keyOf(b) || others(a).includes(keyOf(b))) return 1;
  let met = 0;
  const left = [...y];
  for (const w of x) { const i = left.findIndex((v) => v === w || (w.length > 4 && v.length > 4 && (v.startsWith(w) || w.startsWith(v)))); if (i >= 0) { met++; left.splice(i, 1); } }
  return (2 * met) / (x.length + y.length);
}
/** Which of what is there comes closest to a step. @returns [{ path, score }], the best first */
function closest(things, step) {
  const above = (step.path || []).slice(0, -1);
  return things.filter((t) => !t.off).map((t) => {
    const own = alike(t.path.at(-1), step.label), up = t.path.slice(0, -1);
    const near = above.length && up.length ? above.reduce((n, a) => n + Math.max(...up.map((u) => alike(a, u))), 0) / above.length : 0;
    return { ...t, own, near, score: own * 0.9 + near * 0.1 + (step.does === 'menu' && !above.length ? 0.1 : 0) };
  }).filter((t) => t.own > 0.3).sort((a, b) => b.score - a.score || a.path.length - b.path.length);
}

class Follow {
  /**
   * @param tools { guide(name) => [ways], still(step) => { image } or null, ask(request) => object, or null without a key,
   *                wait(what) => how the user answered, tell(state) for the panel, shot() => a picture of the screen }
   * @param how the know-how that is worked on, see knowhow.js  @param values what the user has chosen: { s4: '30' }
   */
  constructor({ agent, how, values = {}, tools }) {
    Object.assign(this, { agent, how, values, tools });
    this.map = null; // what is in the menus here
    this.count = { model: 0, asked: 0, searched: 0, fixed: 0, done: 0, skipped: 0, taste: 0 };
    this.trouble = [];
    this.skipped = new Set(); // the steps that were left out
  }

  get hwnd() { return this.agent.input.foreground(); }
  halt(batch) { if (batch.signal.aborted || this.agent.halted) throw new Aborted(); }

  /** A line of the command language, with all its checks and questions, that may go wrong without ending the job. */
  async line(text, batch) {
    this.halt(batch);
    const fine = await batch.tryLine(text), missed = !!batch.failing, why = batch.failing?.note || '';
    batch.failing = null;
    this.halt(batch);
    if (this.agent.refused) return { no: true };
    if (batch.stopped) throw Object.assign(new Error(batch.notes.at(-1) || 'it did not work'), { pushedBack: true });
    return { fine, missed, why };
  }

  /** Whether something goes by exactly this name, or one that every program has for it. */
  async there(name) {
    const hit = await this.agent.uia.find(this.hwnd, [name, ...others(name)], { exact: true });
    return !!hit && !hit.many && !hit.off;
  }

  // --- one step -----------------------------------------------------------------------------------------------------
  /** @param batch of the agent, whose lines these are  @returns 'done', 'skipped', or throws when it has to end here */
  async step(id, batch, given = '') {
    const how = await this.one(id, batch, given);
    if (how === 'skipped') { this.count.skipped++; this.skipped.add(id); this.tools.tell?.({ step: id, does: 'skipped' }); }
    return how;
  }
  async one(id, batch, given) {
    const step = this.how.steps.find((s) => s.id === id);
    if (!step) throw new Error('that step is no longer there');
    if (given) this.values[id] = given;
    this.now = step;
    this.touched = false;
    this.tools.tell?.({ step: id, does: 'do' });
    if (this.tools.home && !(await this.tools.home())) this.stop(step, batch, `${this.how.program || 'The program'} isn’t in front any more, so I stopped before “${step.words || step.label}”.`);
    if (step.does === 'hand' || (step.taste && !this.values[id] && !given)) return this.theirs(step, batch);
    // The program in front counts, whatever the video calls it: nothing out of a video is typed where it would be carried out.
    if (takesCommands(this.agent.front?.())) return this.theirs({ ...step, does: 'hand' }, batch);
    for (let tries = 0; ; tries++) {
      const before = await this.view(step);
      const did = await this.act(step, batch);
      if (did === 'skipped') return did;
      if (did === 'theirs') return this.over(step);
      const seen = await this.look(step, before, batch, did);
      if (seen.ok) {
        learn(step, { way: did.way, by: did.by, missed: did.missed, ok: seen.labels || [], ...(seen.loose !== undefined ? { loose: seen.loose } : {}) });
        return this.over(step);
      }
      // That one does nothing here. Where there is another way to it he takes that; else it may well be right as it is.
      if (did.way && !tries && seen.nothing && this.ways(step).some((w) => pathKey(w.path) !== pathKey(did.way))) { this.forget(step, did.way); continue; }
      const answer = await this.asks(step, batch, { kind: 'check', why: seen.why });
      if (answer.kind === 'again' && tries < 2) continue;
      if (answer.kind === 'stop') this.stop(step, batch, 'You stopped me there.');
      learn(step, { way: did.way, by: did.by, loose: true }); // they say that it is right as it is
      return this.over(step);
    }
  }

  over(step) {
    this.count.done++;
    if (this.touched) this.count.fixed++;
    this.tools.tell?.({ step: step.id, does: 'done' });
    return 'done';
  }

  stop(step, batch, why) {
    this.trouble.push({ step: step.id, why });
    throw Object.assign(new Error(why), { pushedBack: true, video: true });
  }

  forget(step, path) { step.ways = (step.ways || []).filter((p) => pathKey(p) !== pathKey(path)); (this.dead ||= new Set()).add(`${step.id}:${pathKey(path)}`); }

  /** The ways to a step, those that are known to work here first. */
  ways(step) {
    const out = [], had = new Set((step.not || []).map(pathKey)), dead = this.dead || new Set();
    const add = (path, by) => {
      const k = pathKey(path);
      if (!path.length || out.some((o) => pathKey(o.path) === k) || dead.has(`${step.id}:${k}`) || (by === 'video' && had.has(k))) return;
      out.push({ path, by });
    };
    for (const p of step.ways || []) add(p, 'known');
    if (step.does === 'menu') add(step.path, 'video');
    else add([step.label], 'video');
    for (const p of this.tools.guide?.(step.label) || []) add(p, 'guide');
    return out;
  }

  /** Does it. @returns { way, by, missed }, 'theirs' when the user did, or 'skipped' */
  async act(step, batch) {
    if (step.does === 'key') {
      const r = await this.line(`key ${step.keys}`, batch);
      if (r.fine) return { by: 'keys' };
      return this.lost(step, batch, []);
    }
    if (step.does === 'type') {
      const r = await this.line(`type ${this.valueOf(step).replace(/\\/g, '\\\\')}`, batch);
      if (r.fine) return { by: 'typed' };
      return this.lost(step, batch, []);
    }
    const missed = [];
    for (const { path, by } of this.ways(step)) {
      const r = await this.try(step, path, batch);
      if (r === 'no') return this.declined(step, batch);
      if (r) return { way: path, by: by === 'known' ? step.by || 'video' : by, missed };
      missed.push(path);
      if (by === 'known') this.forget(step, path);
    }
    return this.lost(step, batch, missed);
  }

  valueOf(step) { return String(this.values[step.id] ?? step.value ?? ''); }

  /** @returns true, 'no' when the user does not want it, or false when it is not there */
  async try(step, path, batch) {
    if (step.does === 'set') {
      const name = path.at(-1);
      if (path.length > 1 && !(await this.there(name))) { const open = await this.line(pressLine(path.slice(0, -1)), batch); if (open.no) return 'no'; if (!open.fine) return false; }
      if (!(await this.waited(name))) return false;
      const r = await this.line(`set "${quoted(name)}": ${this.valueOf(step).replace(/\\/g, '\\\\')}`, batch);
      return r.no ? 'no' : r.fine;
    }
    if (path.length === 1 && !(await this.waited(path[0]))) return false; // never something that only sounds like it
    const r = await this.line(pressLine(path), batch);
    return r.no ? 'no' : r.fine;
  }

  /** A dialog may still be on its way. */
  async waited(name) {
    for (let i = 0; i < 6; i++) { if (await this.there(name)) return true; await sleep(LOOK_MS); }
    return false;
  }

  declined(step, batch) { this.agent.refused = false; return this.asksOn(step, batch, 'You said no to this step.'); }
  async asksOn(step, batch, why) {
    const a = await this.asks(step, batch, { kind: 'declined', why });
    if (a.kind === 'skip' || a.kind === 'fine') return 'skipped';
    return this.stop(step, batch, why);
  }

  // --- it is not there ----------------------------------------------------------------------------------------------
  /** Another name in the menus, then the model, then the user. */
  async lost(step, batch, missed) {
    this.touched = true;
    if (step.label && !['key', 'type'].includes(step.does)) {
      let things = await this.everything(batch, step, true), dead = this.dead || new Set();
      const rank = () => closest(things, step).filter((t) => !missed.some((m) => pathKey(m) === pathKey(t.path)) && !dead.has(`${step.id}:${pathKey(t.path)}`));
      let best = rank();
      if (!(best[0]?.own === 1 && best[0].near > 0.4)) { things = await this.everything(batch, step); best = rank(); } // not in the menu of the video: all of them, then
      const [one, two] = best;
      // The same name in another menu, or one that is nearly it. A dangerous one is never taken for a harmless one.
      // And where the menu that the video goes to has something of nearly that name, the other one is only a namesake.
      const namesake = one && best.some((t) => t !== one && t.near > one.near + 0.3);
      if (one && !namesake && one.score >= SURE && (!two || one.score - two.score >= AHEAD || pathKey(two.path.slice(-1)) !== pathKey(one.path.slice(-1)) && one.own === 1 && two.own < 1) && (!labelRisk(one.path.at(-1)) || labelRisk(step.label))) {
        const r = await this.try(step, one.path, batch);
        if (r === 'no') return this.declined(step, batch);
        if (r) return { way: one.path, by: 'menus', missed };
      }
      const picked = await this.picked(step, things, best, missed);
      if (picked) {
        const r = await this.try(step, picked, batch);
        if (r === 'no') return this.declined(step, batch);
        if (r) return { way: picked, by: 'model', missed };
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = await this.asks(step, batch, { kind: 'missing', tried: missed.map((p) => p.join(' > ')), why: i ? 'I can’t find that one either.' : '' });
      if (a.kind === 'skip') return 'skipped';
      if (a.kind === 'stop') return this.stop(step, batch, `I couldn’t find “${step.label || step.words}”.`);
      if (a.kind === 'done') { if (a.way?.length) learn(step, { way: a.way, by: 'you', missed }); return 'theirs'; }
      if (a.kind !== 'name' || !a.name) continue;
      const path = a.name.split(/\s*(?:>|→|,? then )\s*/i).map((s) => s.trim()).filter(Boolean);
      let r = await this.try({ ...step, label: path.at(-1) }, path, batch);
      if (!r && path.length === 1) {
        const [hit] = closest(this.map || [], { ...step, label: path[0], path: undefined });
        if (hit?.own >= SURE) { r = await this.try(step, hit.path, batch); if (r === true) return { way: hit.path, by: 'you', missed }; }
      }
      if (r === 'no') return this.declined(step, batch);
      if (r) return { way: path, by: 'you', missed };
    }
    return this.stop(step, batch, `I couldn’t find “${step.label || step.words}”.`);
  }

  /** All that can be pressed here: what is in view, and what is in each menu. Opened once, closed again, and kept for this run. */
  async everything(batch, step, first = false) {
    const { agent } = this, { uia, input } = agent, hwnd = this.hwnd, end = Date.now() + SEARCH_MS;
    this.tools.tell?.({ step: step.id, does: 'search' });
    const now = (await uia.level?.(hwnd, { far: true })) || [], out = [], had = new Set();
    const add = (path, off) => { const k = pathKey(path); if (keyOf(path.at(-1)) && !had.has(k)) { had.add(k); out.push({ path, off: !!off }); } };
    now.filter((r) => (step.does === 'set' ? BOXES : BUTTONS).has(r.type) && !r.password).forEach((r) => add([bare(r.name)], r.off));
    const keep = (path, off) => { const n = out.length; add(path, off); if (out.length > n) this.map.push(out.at(-1)); };
    const dialog = uia.layers?.(hwnd).length > 1;
    const title = input.foregroundTitle();
    // A box to set is where the video has just been, and not in a menu.
    if (step.does === 'set' && out.length) return out;
    if (this.map?.title !== title) this.map = Object.assign([], { title, tops: new Set() });
    for (const t of this.map) if (!had.has(pathKey(t.path))) out.push(t), had.add(pathKey(t.path));
    const tops = dialog ? [] : now.filter((r) => !r.front && !r.off && ((r.type === MENU && (r.open !== undefined || /^alt/i.test(r.key || ''))) || r.type === TAB)).sort((a, b) => a.y - b.y || a.x - b.x).slice(0, MOST_MENUS);
    if (tops.length && !first) this.count.searched++;
    const shown = tops.find((r) => r.type === TAB && r.on), quiet = Object.create(batch, { notes: { value: [], writable: true } });
    const open = async (path) => {
      this.halt(batch);
      try { return (await walk(agent, { path: path.map((n) => [n]), exact: true, look: true }, quiet)).things || []; } catch (e) { if (e instanceof Aborted) throw e; return []; } finally { await this.shut(); }
    };
    // The menu that the video names first: mostly the thing is still in there.
    const wish = (step.path || [])[0];
    const wished = (r) => !!wish && alike(r.name, wish) === 1;
    let opened = false;
    for (const top of tops.filter((r) => !this.map.tops.has(bare(r.name)) && (!first || wished(r)))) {
      if (Date.now() > end) break;
      opened = true;
      const name = bare(top.name), things = await open([name]);
      for (const r of things) keep([name, bare(r.name)], r.off);
      for (const r of things.filter((x) => x.open !== undefined && !x.off && !RECENT.test(x.name)).slice(0, MOST_DEEP)) {
        if (Date.now() > end) break;
        for (const x of await open([name, bare(r.name)])) keep([name, bare(r.name), bare(x.name)], x.off);
      }
      if (Date.now() <= end) this.map.tops.add(name);
    }
    if (shown && opened) await this.line(`press ${bare(shown.name)}`, batch).catch(() => {});
    return out;
  }

  /** Closes the menus that a look into them has left open. */
  async shut() {
    const { uia, input } = this.agent, hwnd = this.hwnd;
    for (let i = 0; i < 4 && (uia.layers?.(hwnd).length > 1 || input.menuOpen?.(hwnd)); i++) { await input.combo(['esc']); await sleep(40); }
    input.mark?.();
    uia.seen = null;
  }

  /** Which of the names that are really here is the one that the video means. Only one out of the list counts. */
  async picked(step, things, best, missed) {
    if (!this.tools.ask) return null;
    const rows = [], had = new Set(missed.map(pathKey));
    // Names of files and people that stand in a menu stay here.
    for (const t of [...best, ...things]) if (!t.off && !had.has(pathKey(t.path)) && t.path.every((p) => !PRIVATE.test(p) && p.length < 60) && !t.path.some((p) => RECENT.test(p))) { had.add(pathKey(t.path)); rows.push(t.path); if (rows.length >= MOST_ROWS) break; }
    if (!rows.length) return null;
    const still = await this.tools.still?.(step);
    this.count.model++;
    const data = await this.tools.ask({ instructions: PICK, payload: { program: this.how.program, video_calls_it: (step.path || [step.label]).join(' > '), for: step.meaning, changes: step.changes, words: step.words, here: rows.map((p, i) => `${i + 1} ${p.join(' > ')}`) }, images: still ? [{ image: still.image, note: 'The video at this step' }] : [], max: 120 }).catch((e) => { if (e instanceof Aborted) throw e; return null; });
    const i = Number(data?.pick);
    return data?.sure === true && Number.isInteger(i) && rows[i - 1] && (!labelRisk(rows[i - 1].at(-1)) || labelRisk(step.label)) ? rows[i - 1] : null;
  }

  // --- what the user does --------------------------------------------------------------------------------------------
  /** A matter of taste, or something that only a hand can do. */
  async theirs(step, batch) {
    if (step.does !== 'hand') {
      this.count.taste++;
      const a = await this.asks(step, batch, { kind: 'taste' });
      if (a.kind === 'skip') return 'skipped';
      if (a.kind === 'stop') this.stop(step, batch, 'You stopped me there.');
      if (a.kind === 'done') { const v = await this.nowAt(step); if (v) this.values[step.id] = v; return this.over(step); }
      this.values[step.id] = a.value || step.value;
      if (!this.values[step.id]) return this.over(step);
      return this.one(step.id, batch, this.values[step.id]);
    }
    const a = await this.asks(step, batch, { kind: 'hand' });
    if (a.kind === 'skip') return 'skipped';
    if (a.kind === 'stop') this.stop(step, batch, 'You stopped me there.');
    return this.over(step);
  }

  async asks(step, batch, what) {
    if (!['taste', 'hand'].includes(what.kind)) { this.count.asked++; this.touched = true; }
    const still = await this.tools.still?.(step);
    this.agent.watching = true; // their hand on the mouse is what is wanted now
    try {
      const a = await this.tools.wait({ ...what, step, still: still?.image || '' }, batch.signal);
      this.halt(batch);
      return a || { kind: 'stop' };
    } finally {
      this.agent.watching = false;
      if (!batch.signal.aborted) await this.agent.yieldToUser?.(batch.signal);
      batch.touched = true;
      batch.settled = false;
      this.agent.uia.seen = null;
    }
  }

  /** What stands in a box now, so that what they have set is known the next time. */
  async nowAt(step) {
    const names = [...(step.ways || []).map((p) => p.at(-1)), step.label].filter(Boolean);
    const all = await this.agent.uia.called?.(this.hwnd, names) || [], hit = all.find((r) => !r.password && (typeof r.value === 'string' || r.toggle !== undefined));
    if (!hit) return '';
    return hit.value ? String(hit.value).trim().slice(0, 60) : hit.toggle !== undefined ? (hit.toggle === 1 ? 'on' : 'off') : '';
  }

  // --- did it work --------------------------------------------------------------------------------------------------
  async view(step) {
    const { agent } = this, want = step.ok?.length ? step.ok : step.see, title = agent.input.foregroundTitle();
    const had = [];
    for (const w of want) if (sameTitle(title, w) || await agent.uia.sees(this.hwnd, [w])) had.push(w);
    return { title, had, hwnd: String(this.hwnd), look: await agent.glimpse().catch(() => null) };
  }

  /** @returns { ok, labels: what showed it, loose, nothing: the screen is as it was, why } */
  async look(step, before, batch, did) {
    const { agent } = this, { uia, input } = agent;
    this.tools.tell?.({ step: step.id, does: 'check' });
    if (step.does === 'set') {
      const now = await this.nowAt({ ...step, ways: [did.way] }), want = this.valueOf(step);
      if (now && fits(now, want)) return { ok: true, labels: [] };
      if (now && !fits(now, want)) return { ok: false, why: `“${step.label}” says ${now} and not ${want}.` };
    }
    const known = !!step.ok?.length, all = known ? step.ok : step.loose ? [] : step.see, want = all.filter((w) => !before.had.includes(w)), end = Date.now() + (want.length ? SHOWS_MS : 700);
    let moved = false, small = 0, till = end; // since when only a little is different
    do {
      this.halt(batch);
      const title = input.foregroundTitle();
      for (const w of want) if (sameTitle(title, w) || await uia.sees(this.hwnd, [w])) return { ok: true, labels: [w, ...all.filter((x) => x !== w)] };
      const now = await agent.glimpse().catch(() => null);
      moved ||= title !== before.title || String(this.hwnd) !== before.hwnd || !now || !before.look;
      const much = moved ? 0 : this.moved(before.look, now);
      if (much > LITTLE) moved = true;
      // A few dots may be a ticked box, but also the clock or a caret that blinks: they have to be in this window, and to stay.
      else if (much) { small ||= Date.now(); till = Math.max(end, small + STAYS_MS); if (Date.now() - small >= STAYS_MS) moved = true; } else small = 0;
      if (moved && !want.length) break;
      await sleep(LOOK_MS);
    } while (Date.now() < till);
    if (step.loose && moved) return { ok: true };
    if (!moved) {
      // A tool that is chosen already, or a tick that is there already, changes nothing, and it need not.
      if (before.had.length && !want.length) return { ok: true, labels: before.had };
      if (await this.chosen(did.way)) return { ok: true, labels: [] };
      return { ok: false, nothing: true, why: 'Nothing on the screen has changed.' };
    }
    if (!want.length) return { ok: true, labels: [] }; // it did something, and the video names nothing to look for
    // Something else came. The model compares both pictures, once; what it goes by is looked up here and kept.
    const still = await this.tools.still?.(step), shot = still && this.tools.ask ? await this.tools.shot?.() : null;
    if (shot) {
      this.count.model++;
      const data = await this.tools.ask({ instructions: COMPARE, payload: { step: step.words || sentence(step), changes: step.changes, looked_for: want }, images: [{ image: still.image, note: 'The video after this step' }, { image: shot, note: 'The screen of the user after it' }], max: 160 }).catch((e) => { if (e instanceof Aborted) throw e; return null; });
      if (data?.same === true) {
        const labels = [];
        for (const w of (Array.isArray(data.see) ? data.see : []).slice(0, 4)) if (typeof w === 'string' && w.length > 1 && w.length < 60 && !before.had.includes(w) && await uia.sees(this.hwnd, [w])) labels.push(w);
        return { ok: true, labels, loose: !labels.length };
      }
      if (data?.same === false) return { ok: false, why: typeof data.why === 'string' ? data.why.slice(0, 140) : '' };
    }
    return { ok: false, why: `I expected to see “${want[0]}”.` };
  }

  /** How many dots of the small picture are different, or 0 when that is nothing or only outside of the window. */
  moved(was, now) {
    const { agent } = this, n = Math.round(differs(was, now) * now.length);
    if (n / now.length <= SAME) return 0;
    if (n > LITTLE) return n;
    let bounds = null;
    try { ({ bounds } = agent.screen.target(agent.screen.current())); } catch {} // no live view to say how large the screen is
    return !bounds || require('../agent').moved(was, now, { bounds }, agent.input.area?.(this.hwnd)) ? n : 0;
  }

  async chosen(path) {
    if (!path || path.length > 1) return false;
    const hit = await this.agent.uia.find(this.hwnd, path, { exact: true });
    return !!hit && hit.on === true;
  }
}
/** The name of a file, an address, a folder or a long number, which stand in menus too. */
const PRIVATE = /\.[a-z][a-z0-9]{1,4}$|@|\\|:\/|\d{5}|^\d+[. ]/i;
const RECENT = /\brecent\b|zuletzt|récent|reciente/i;
const sameTitle = (title, w) => { const t = keyOf(title), k = keyOf(w); return k.length > 3 && (t === k || t.startsWith(`${k} `) || t.endsWith(` ${k}`)); };
const plainValue = (v) => String(v).toLowerCase().replace(/,(?=\d{3}\b)/g, '').replace(/[^\p{L}\p{N}.-]+/gu, ' ').trim();
/** "24", "24.0" and "24 px" are the same in a box. */
function fits(now, want) {
  const a = plainValue(now), b = plainValue(want), x = /-?\d+(?:\.\d+)?/.exec(a), y = /-?\d+(?:\.\d+)?/.exec(b);
  return a === b || (!!x && !!y ? Math.abs(Number(x[0]) - Number(y[0])) < 0.051 : a.includes(b) && b.length > 1);
}
function differs(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 8) n++;
  return n / a.length;
}

const PICK = 'A tutorial video presses a control, and in the program of the user, which may be another version, nothing goes by that name. "here" lists, by number, what there is. Return {"pick":number of the one that does the same thing, or 0,"sure":true or false}. Only take one that clearly has the same purpose. If in doubt, 0.';
const COMPARE = 'Two pictures: a tutorial video after one step, and the screen of a user who did the same step in his own program, maybe of another version, with his own file. Return {"same":true if the step has had the same effect (the same dialog, panel, tool or change), false if it plainly has not, null if you cannot tell,"see":["up to 3 short labels on the screen of the user that show it, copied exactly"],"why":"if false, what is different, in at most 14 plain words"}. The contents of the file, colors, sizes and places of windows do not matter.';

module.exports = { Follow, closest, alike, fits, pressLine };
