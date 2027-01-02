'use strict';
// Runs one carry from the wish to the row that was read back, and the many after it. It knows no sentence and no window:
// `from` and `to` (section 6 of DESIGN-carry.md) read and write, said.js speaks, and this decides what happens when.
//   new Engine({ ctx, from, to, record, now, follow, question })
//     record(id) -> a private record as in daily/common.js, for 'carry-over' (ways) and 'carry-batch' (what waits); or null: nothing is kept
//     follow(text, card) -> Change | null and question(card) -> text are read from follow.js and said.js where they are not given
//   begin(wish, { signal }), write({ signal }), change(change), many(wish, { signal }), goOn(id, { job, signal }) -> Outcome { code, data, failed }
//     A wish may carry `from.ref` or `to.ref`, one of the Refs that were offered with 'which-source' or 'which-target'.
//     many() only prepares a batch ('batch', or 'too-many' when some files stay behind); goOn() does the work, as a job beside.
//   pause(on), stop(), drop(id), take({ id, change }), putAll({ why }), retry(id), leave(id), show(at), sent()
//   plan, batch, ways, fresh(), view(), list(), forget(id), rename(id, name), restore(), undone(), close()
//   Events: 'change' when view() has changed, five times a second at the most; 'card' (card | null) for the bar while its question is open;
//           'said' (text) after a correction, without values; 'later' (wish) when a batch that had to wait can begin
const EventEmitter = require('node:events');
const { LIMITS, Trouble } = require('./types');
const Values = require('./values');
const Plan = require('./plan');
const Ask = require('./ask');
const { Ways } = require('./ways');
const offRecord = require('../off-record');
const { Batch } = require('./batch');
const Said = require('./said');
const Follow = require('./follow');
const { legible } = require('../outside');

const BEAT_MS = 200, ROUNDS = 3;
const REFUSED = new Set(['', 'they said no']);
const TITLES = { invoice: 'Invoice', receipt: 'Receipt', letter: 'Letter', form: 'Form', table: 'Table', mail: 'Mail' };
const outcome = (code, data = {}, failed = false) => ({ code, data, failed });
const options = (refs) => refs.map(({ id, name }) => ({ id, name }));

class Engine extends EventEmitter {
  constructor({ ctx, from, to, record = null, now = Date.now, follow = Follow.read, question = Said.question }) {
    super();
    Object.assign(this, { ctx, from, to, now, follow, question, plan: null, batch: null, stage: 'empty', trouble: '', names: null, waiting: null, asking: null, done: null, later: [], entry: null, lastSent: [], closed: false });
    const kept = (id) => { try { return record?.(id) || null; } catch { return null; } };
    this.records = { ways: kept('carry-over'), batch: kept('carry-batch') };
    this.ways = new Ways(this.records.ways, { now, unsaid: offRecord(ctx || {}) });
    this.restore();
  }

  // --- what the page and the bar hear ----------------------------------------------------------------
  tell() {
    if (this.beat || this.closed) return;
    const wait = Math.max(0, BEAT_MS - (this.now() - (this.told || 0)));
    this.beat = setTimeout(() => {
      this.beat = null;
      this.told = this.now();
      if (!this.closed) this.emit('change');
    }, wait);
    this.beat.unref?.();
  }
  at(stage, more = {}) {
    Object.assign(this, { stage, ...more });
    if (this.asking) this.deal();
    this.tell();
  }
  card() { return this.plan ? { ...(this.look && { look: this.look }), ...Plan.card(this.plan, { stage: { reading: 'reading', writing: 'writing', trouble: 'trouble' }[this.stage] || '' }) } : null; }
  hold() {
    // The values are in memory only, and not for longer than they are of use.
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.asking || this.stage === 'writing') return this.hold(); this.plan = this.source = this.done = this.entry = null; this.at(this.batch ? 'batch' : 'empty', { names: null }); }, LIMITS.fresh);
    this.timer.unref?.();
  }
  fresh() { return !!this.done && this.now() - this.done.at < LIMITS.fresh; }

  view() {
    return { stage: this.stage, trouble: this.trouble, ...(this.stuck && this.stage === 'trouble' && { stuck: this.stuck }), names: this.names, card: this.card(), batch: this.batch?.view() || null, ways: this.ways.list(), waiting: this.batch ? this.batch.view().waiting : [], kept: !this.ways.off, choose: this.waiting ? { what: this.waiting.what, options: options(this.waiting.refs) } : null, sent: this.lastSent.length, fresh: this.fresh() };
  }
  /** The lines that went to OpenAI, letter for letter. */
  sent() { return this.lastSent.map((l) => ({ ...l })); }

  // --- one source ------------------------------------------------------------------------------------
  /** Every way in: one at a time, and what goes wrong becomes an outcome that can be said. */
  async only(work, signal) {
    if (this.closed) return outcome('stopped');
    // Saying something else closes the card, and the next wish may be here before that has got round.
    if (this.going) await Promise.race([this.idle, new Promise((r) => setTimeout(r, 50))]);
    if (this.going) return outcome('busy', { name: this.names?.from || '', single: true });
    const own = this.ctl = new AbortController(), stop = () => own.abort();
    signal?.addEventListener('abort', stop, { once: true });
    if (signal?.aborted) own.abort();
    this.going = true;
    this.stuck = this.look = null;
    let rest;
    this.idle = new Promise((r) => (rest = r));
    this.trouble = '';
    try {
      const out = await work(own.signal);
      return own.signal.aborted && !['written', 'partly', 'batch', 'too-many'].includes(out.code) ? this.ended(outcome('stopped', { in: 0 })) : out;
    } catch (e) {
      if (own.signal.aborted) return this.ended(outcome('stopped', { in: 0 }));
      return this.ended(this.failed(e));
    } finally {
      signal?.removeEventListener('abort', stop);
      this.going = false;
      rest();
      this.tell();
    }
  }
  ended(out) {
    if (['reading', 'writing'].includes(this.stage)) this.at(this.plan ? (this.plan.state === 'done' ? 'done' : 'ready') : 'empty');
    return out;
  }
  failed(e) {
    if (e?.name === 'Trouble' && e.code) {
      const known = ['no-source', 'no-target', 'locked', 'open-elsewhere', 'changed', 'closed', 'scan-bad', 'cloud-sheet', 'which-source', 'which-target'];
      this.trouble = e.message;
      this.at('trouble');
      return outcome(known.includes(e.code) ? e.code : 'trouble', { text: e.message, ...(e.options && { options: e.options }), ...(e.data || {}) }, true);
    }
    if (!e?.short) console.error('Carry over:', e);
    this.trouble = e?.short ? e.message : 'Something went wrong on my side.';
    this.at('trouble');
    return outcome('trouble', { text: this.trouble }, true);
  }

  /** The one that is meant, or the outcome that asks which. */
  async which(what, side, wish, signal) {
    const said = wish[what === 'source' ? 'from' : 'to'] || {};
    if (said.ref) return { ref: said.ref };
    const refs = await side.find(wish, { signal });
    if (refs.length === 1) return { ref: refs[0] };
    if (!refs.length) return { out: outcome(`no-${what}`, { name: said.name || '', kind: said.kind || '' }, true) };
    this.waiting = { what, wish, refs };
    return { out: outcome(`which-${what}`, { options: options(refs), kind: said.kind || '' }) };
  }
  /** The answer to 'which-source' or 'which-target'. @returns the wish to begin with, or null */
  chosen(id) {
    const w = this.waiting, ref = w?.refs.find((r) => r.id === id);
    if (!ref) return null;
    this.waiting = null;
    const side = w.what === 'source' ? 'from' : 'to';
    return { ...w.wish, [side]: { ...w.wish[side], ref } };
  }

  async read(wish, signal) {
    this.waiting = null;
    this.at('reading', { plan: null, names: null });
    // Both at once: which of the two is not clear, they hear as soon as it is known.
    const [a, b] = await Promise.all([this.which('source', this.from, wish, signal), this.which('target', this.to, wish, signal)]);
    if (a.out || b.out) {
      if (a.out?.failed && b.out?.failed) a.out.data.both = true; // neither of the two is anywhere: it may have been meant for somebody else
      if (a.out && b.out && b.out.code === 'which-target' && a.out.code !== 'which-source') this.waiting = null;
      const out = a.out || b.out;
      if (out.failed) this.trouble = '';
      this.at('empty');
      return { out };
    }
    this.at('reading', { names: { from: a.ref.name, to: b.ref.name } });
    const source = await this.from.read(a.ref, { signal });
    signal.throwIfAborted();
    const target = await this.to.open(b.ref, { signal, like: this.like(source, b.ref, wish.want || 'one', wish.skip) });
    signal.throwIfAborted();
    return { source, target, refs: { from: a.ref, to: b.ref }, want: this.wants(wish, source, target) };
  }
  /** What the target may go by when it is opened. A table that cannot be looked into gets its columns from what was found. */
  like(source, ref, want, skip = 0) { return ref.kind === 'paste' ? { file: source.file, want, found: Values.find(source, { want, skip, near: new Date(this.now()).toISOString().slice(0, 10) }) } : source; }
  wants(wish, source, target) {
    if (wish.want) return wish.want;
    return target.kind === 'calendar' ? 'dates' : 'one';
  }

  async make({ source, target, want }, wish, signal) {
    const near = new Date(this.now()).toISOString().slice(0, 10), found = Values.find(source, { want, near, skip: wish.skip || 0 }), who = found.rows[0]?.find((v) => v.role === 'vendor' && v.value)?.value || '', way = want === 'one' ? this.ways.find(source, target, { who }) : null;
    let plan = Plan.make(source, found, target, { way, now: this.now(), only: wish.only || [], blank: want === 'one' });
    if (!plan.rows.length) return plan;
    this.plan = plan;
    this.at('reading');
    plan = await this.small(plan, source, signal);
    return plan;
  }
  /** The one question to the small model, if something is missing and it may be asked. */
  async small(plan, source, signal) {
    const packet = Ask.unclear(plan, source);
    if (!packet) return plan;
    const no = Ask.may(this.ctx);
    if (no) { this.unasked = no; return plan; }
    const { found, usd, why } = await Ask.look(this.ctx, packet, { signal });
    if (!why || usd) this.lastSent = [...this.lastSent, ...packet.lines.map((l) => ({ text: l.text, from: source.name }))].slice(-LIMITS.rows);
    if (why === 'off' || why === 'limit') this.unasked = why;
    return Ask.place(plan, source, packet, found, usd);
  }

  begin(wish, { signal } = {}) {
    this.origin = wish; // as it was said, before it is known which paper and which sheet are meant
    return this.only(async (s) => {
      const got = await this.first(wish, s);
      return got.out || this.agree(s);
    }, signal);
  }
  async first(wish, signal) {
    this.lastSent = [];
    this.second = false;
    this.unasked = '';
    const got = await this.read(wish, signal);
    if (got.out) return got;
    const plan = await this.make(got, wish, signal);
    signal.throwIfAborted();
    Object.assign(this, { plan, source: got.source, refs: got.refs, want: got.want, wish });
    if (Plan.bare(plan)) {
      this.plan = null;
      this.at('empty');
      return { out: outcome('nothing', { from: got.source.name, to: got.target.name, unasked: this.unasked }, true) };
    }
    this.hold();
    this.at('ready');
    return {};
  }

  /** Shows the card and writes after the yes. A correction is never a yes, and a card that has changed is asked about again. */
  async agree(signal) {
    for (let round = 0; round < ROUNDS; round++) {
      const no = await this.confirm(signal);
      if (no) return no;
      const out = await this.put(signal);
      if (out.code !== 'changed') return out;
      this.emit('said', out);
    }
    return outcome('changed', {}, true);
  }

  /** @returns null for a yes, else the outcome. A yes to entries that are all there already adds them. */
  async confirm(signal) {
    this.unanswered = false;
    const { agent, settings } = this.ctx, mode = settings?.get?.('approval') || 'risky', { rows } = this.plan;
    const plain = this.plan.state === 'ready' && !this.plan.target.note && rows.every((r) => r.on && !r.twin && r.how === 'add' && r.cells.every((c) => !c.was));
    if (mode === 'never' && plain) return null;
    // Another question is open. It keeps its place, and this one waits for it.
    while (agent.approval && !signal.aborted) await new Promise((resolve) => {
      const over = () => { agent.off?.('approval-end', over); signal.removeEventListener('abort', over); resolve(); };
      agent.on('approval-end', over);
      signal.addEventListener('abort', over, { once: true });
    }).then(() => new Promise(setImmediate));
    signal.throwIfAborted();
    if (!agent.running) agent.halted = false; // an earlier stop is over
    // What they pick or type meanwhile changes the card, so a yes is about the card as it stands then.
    for (let second = false, n = 0; n < ROUNDS; n++) {
      this.second = second;
      const no = await this.asks(signal);
      if (no) return no;
      const off = this.plan.rows.every((r) => !r.on) ? this.plan.rows.filter((r) => r.twin) : [];
      for (const r of off) this.plan = Plan.change(this.plan, { act: 'twin', id: r.id, how: 'add' }).plan;
      const open = Plan.open(this.plan), some = Plan.rowsToWrite(this.plan).length;
      // Nothing but open boxes: a yes to that says nothing yet. More than one left open is worth a second look.
      if (!open.length || (some && (second || open.length < 2))) return null;
      second = !!some;
    }
    return outcome('asked', { to: this.plan.target.name });
  }
  /** The question that belongs to the card as it is now: also for who hears it again later, or has it read to them. */
  words() { return legible(this.question(this.card(), { second: !!this.second })); }
  /** The card for the bar, with its question while that is open. */
  deal() {
    const { approval } = this.ctx.agent, ask = approval && this.asking && approval.id === this.asking.id ? (approval.question = this.words()) : '';
    this.emit('card', { ...this.card(), ...(ask && { ask }) });
  }
  /** @returns null for a yes, else the outcome */
  async asks(signal) {
    const { agent } = this.ctx, card = this.card(), each = (text) => this.heard(text), twins = this.plan.rows.filter((r) => r.twin), all = twins.length && this.plan.rows.every((r) => !r.on);
    const answer = agent.askApproval(this.words(), { items: [{ id: card.id, title: card.title, carry: card }], each }), id = agent.approval?.id;
    this.asking = { id };
    this.deal();
    const gone = () => agent.answer(false, 'they pressed stop', id);
    signal.addEventListener('abort', gone, { once: true });
    try {
      const { yes, why = '' } = await answer;
      if (yes) return null;
      if (signal.aborted || /pressed stop/.test(why)) return outcome('stopped', { in: 0 });
      // Something else that they say is no "no": the card stays on the page, with its button.
      if (!REFUSED.has(why)) return (this.unanswered = true), outcome('asked', { to: this.plan.target.name });
      return all && !this.plan.rows.some((r) => r.on) ? this.twins(twins) : outcome('kept', { to: this.plan.target.name });
    } finally {
      signal.removeEventListener('abort', gone);
      this.asking = null;
      this.emit('card', null);
      this.tell();
    }
  }
  twins(rows) { return outcome('twin', { at: rows[0].twin.at, same: rows[0].twin.same, what: this.plan.source.what, to: this.plan.target.name, count: rows.length }); }
  /** What is said while the card is open. @returns true when it was about the card, so that it is no answer to the question */
  heard(text) {
    const change = this.follow(text, this.card());
    if (!change) return false;
    if (change.act === 'hush') return true; // it was understood, and whoever read it does what is to be done
    const { data } = this.change(change, true);
    // It was meant as a correction, so it is no yes, even where nothing can be done about it.
    if (!data.changed && !data.said && change.act !== 'show') this.emit('said', outcome('asked', { changed: false, said: 'I can’t change that one.' }));
    return true;
  }

  /** @param change as follow.js reads it, or as a button of the card gives it ({ act: 'twin:add', id }) */
  change(change, aloud = false) {
    const [act, how] = String(change?.act || '').split(':');
    if (act === 'show') { this.show(change.at).catch((e) => console.error('Carry over could not show it:', e.message)); return outcome('asked', { changed: false, said: '' }); }
    if (!this.plan || this.stage === 'writing') return outcome('asked', { changed: false, said: '' });
    const { plan, changed, said } = Plan.change(this.plan, act === 'over' && change.yes === undefined ? { ...change, act, yes: true } : { ...change, act, ...(how && { how }) });
    const look = act === 'look' ? { id: change.id || this.plan.rows[0].id, key: change.key } : aloud && changed && (change.key || change.a) ? { id: change.id || plan.rows.find((r) => r.on)?.id || plan.rows[0].id, key: change.key || change.a } : null, was = this.look;
    this.look = look;
    if ((look || was) && !changed && this.asking) this.deal();
    if (changed) {
      this.plan = plan;
      this.second = false;
      this.hold();
      this.at('ready');
    }
    if (said) this.emit('said', outcome('asked', { changed, said }));
    return outcome('asked', { changed, said });
  }

  write({ signal } = {}) {
    // The button on the page while the bar asks the same thing is the answer to it.
    if (this.asking) { this.ctx.agent.answer(true, '', this.asking.id); return Promise.resolve(outcome('asked', { answered: true })); }
    // The button of a card whose entries are all there already says "Add it".
    if (this.plan?.rows.length && this.plan.rows.every((r) => !r.on && r.twin)) for (const r of this.plan.rows) this.plan = Plan.change(this.plan, { act: 'twin', id: r.id, how: 'add' }).plan;
    return this.only((s) => this.put(s), signal);
  }
  async put(signal) {
    if (!this.plan || !['look', 'ready'].includes(this.plan.state)) return outcome('nothing', { from: '', to: '' }, true);
    const rows = Plan.rowsToWrite(this.plan), { target } = Plan.inner(this.plan), twins = this.plan.rows.filter((r) => r.twin && !r.on);
    if (!rows.length) return twins.length ? this.twins(twins) : outcome('nothing', { from: this.plan.source.name, to: target.name }, true);
    signal.throwIfAborted();
    const before = this.plan;
    this.plan = Plan.as(before, 'writing');
    this.at('writing');
    let result;
    try {
      result = await this.beside(`${TITLES[before.source.what] || 'Values'} into ${target.name}`, async () => {
        const got = await this.to.write(target, rows, { signal });
        const wrong = rows.filter((r) => !got.rows.find((x) => x.id === r.id)?.ok), there = wrong.map((r) => ({ ...r, at: got.rows.find((x) => x.id === r.id)?.at ?? '' })).filter((r) => r.at !== '');
        if (!there.length) return got;
        try { await this.to.takeOut(target, there); } catch (e) { console.error('Carry over could not take a row out:', e.message); return { ...got, stuck: true }; }
        return Plan.moved(got, there);
      });
    } catch (e) {
      this.plan = before;
      if (e?.code !== 'changed') throw e;
      const now = await this.to.open(this.refs.to, { signal, like: this.like(this.source, this.refs.to, this.want, this.wish?.skip) }), next = Plan.again(before, now), other = now.kind === 'form' && now.name !== target.name, same = !other && Plan.alike(before, next);
      this.plan = next;
      this.at('ready');
      // The card says the same as before, so the yes still holds.
      if (same && (this.tries = (this.tries || 0) + 1) < ROUNDS) return this.put(signal);
      this.tries = 0;
      // The yes was for the record that stood on the card.
      return outcome('changed', { to: now.name, ...(other && { text: 'Another form is in front now, so I wrote nothing. Look at the card again.' }) });
    }
    this.tries = 0;
    return this.over(before, result);
  }
  over(before, result) {
    const good = result.rows.filter((r) => r.ok), wrong = result.rows.filter((r) => !r.ok), label = (key) => before.rows.flatMap((r) => r.cells).find((c) => c.key === key)?.label || '', { target } = Plan.inner(before);
    const written = Plan.rowsToWrite(before).filter((r) => good.some((g) => g.id === r.id)), data = { to: target.name, kind: target.kind, what: before.source.what, by: result.by, rows: good.length, of: result.rows.length, cells: written.reduce((n, r) => n + r.cells.length, 0), at: good[0]?.at ?? '', wrong: [...new Set(wrong.flatMap((r) => (r.wrong || []).map((w) => label(w.key))).filter(Boolean))], how: before.rows.find((r) => r.on)?.how || 'add', ...(Plan.inner(before).found.all && { all: Plan.inner(before).found.all, upto: (Plan.inner(before).found.skip || 0) + before.rows.length }), left: before.rows.filter((r) => !r.on).length, open: [...new Set([...Plan.open(before).map((c) => c.label), ...(good.length ? Plan.card(before).missing : [])])], ...(result.stuck && { stuck: true }) };
    this.plan = Plan.written(before, result);
    if (good.length) {
      if (result.by !== 'none') this.learnt = this.ways.learn(this.plan);
      this.done = { plan: this.plan, at: this.now(), refs: this.refs, want: this.want, only: this.wish?.only || [] };
    }
    this.hold();
    // What could not be taken out again stands there, and the page has to say so.
    this.stuck = result.stuck ? { at: wrong.find((r) => r.at !== '' && r.at !== undefined)?.at ?? '' } : null;
    this.trouble = result.stuck ? Said.said(outcome('partly', data)).answer : good.length ? '' : 'Nothing was written.';
    this.at(good.length && !result.stuck ? 'done' : 'trouble');
    if (result.by === 'none') return outcome('cloud-sheet', data);
    return wrong.length ? outcome('partly', data, !good.length) : outcome('written', data);
  }
  /** Everything within is one entry in the history, with one undo. */
  async beside(text, work, mine = (job) => { this.entry = job; }) {
    const { beside, journal } = this.ctx.parts?.undo?.inside || {};
    if (!beside) return work();
    const group = beside(text);
    mine(group.job || null);
    try {
      const got = await group.run(work);
      group.over({ said: '', outcome: 'done' });
      // It was there already, or lies in the clipboard: "undo that" is not about something that has changed nothing.
      if (group.job && !group.job.steps?.length && journal?.drop) journal.drop(group.job), mine(null);
      return got;
    } catch (e) {
      group.over({ said: '', outcome: 'stopped' });
      // Where nothing was written there is nothing to take back, and no entry that says so.
      if (group.job && !group.job.steps?.length) journal?.drop?.(group.job);
      throw e;
    }
  }
  /** It was taken back: the card says so, and it is no example for others any more. */
  undone() {
    if (this.plan?.state === 'done') this.plan = Plan.as(this.plan, 'undone');
    this.done = null;
    this.at(this.plan ? 'done' : 'empty');
  }
  async show(at) {
    const plan = this.plan || this.done?.plan, target = plan && Plan.inner(plan).target;
    if (target) await this.to.show(target, at);
    return !!target;
  }

  /** A list that was too long for one go: the wish for its next part, or null. */
  further() {
    const p = this.fresh() && Plan.inner(this.done.plan), next = p && p.found.all ? (p.found.skip || 0) + p.found.rows.length : 0, { refs, want, only } = this.done || {};
    return next && next < p.found.all ? { from: { kind: '', what: '', name: '', ref: refs.from }, to: { kind: '', name: '', sheet: '', ref: refs.to }, want, only, folder: '', skip: next } : null;
  }

  // --- many ----------------------------------------------------------------------------------------------
  many(wish, { signal } = {}) {
    if (!this.batch?.running) this.origin = wish;
    if (this.batch?.running) {
      this.later.push({ ...wish, like: wish.like || (this.fresh() ? this.done : null) });
      return Promise.resolve(outcome('busy', { name: this.batch.name }));
    }
    return this.only(async (s) => {
      let like = wish.like || (this.fresh() ? this.done : null);
      // Another target than that of the last card is something new.
      if (like && wish.to?.ref && wish.to.ref.id !== like.refs.to.id) like = null;
      if (like && !wish.like && wish.to && (wish.to.name || wish.to.kind)) {
        const refs = await this.to.find(wish, { signal: s });
        if (refs.length !== 1 || refs[0].id !== like.refs.to.id) like = null;
      }
      const got = await this.from.files({ ...wish, last: like?.refs.from || null }, { signal: s }), done = like && like.refs.from.file, all = got.refs.filter((r) => !done || r.file !== done);
      if (!all.length) return outcome('no-source', { folder: got.folder, name: got.name, left: got.left }, true);
      const mode = this.ctx.settings?.get?.('approval');
      let refs = all.slice(0, LIMITS.files);
      if (!like) {
        let one = null, n = 0;
        // The first that has something in it becomes the card; what has nothing waits for a look with the others.
        for (; n < Math.min(refs.length, 5) && (!one || one.out); n++) {
          try { one = await this.first({ ...wish, from: { ...wish.from, ref: refs[n] } }, s); } catch (e) { if (s.aborted || !['scan-bad', 'no'].includes(e.code) || n + 1 >= refs.length) throw e; one = { out: this.failed(e) }; }
          if (one.out && !['nothing', 'scan-bad', 'trouble'].includes(one.out.code)) return one.out;
        }
        if (one.out) return one.out;
        const rest = refs.filter((r, i) => i !== n - 1);
        const out = await this.agree(s);
        if (!['written', 'partly', 'twin'].includes(out.code)) return out;
        like = this.done || { plan: this.plan, refs: this.refs, want: this.want, only: this.wish.only || [] };
        refs = rest;
        if (!refs.length) return out;
      } else if (mode === 'always') {
        const { agent } = this.ctx, { yes } = await agent.askApproval(`Do that for ${refs.length} files into ${like.refs.to.name}?`);
        if (!yes) return outcome('kept', { to: like.refs.to.name });
      }
      s.throwIfAborted();
      this.batch = new Batch({ files: refs, plan: like.plan, way: this.wayOf(like.plan), from: this.from, to: this.to, ref: like.refs.to, name: got.name, want: like.want, only: like.only, more: all.length - Math.min(all.length, LIMITS.files), ...this.deps() });
      this.batch.save();
      this.at('batch');
      const data = { id: this.batch.id, count: refs.length, name: got.name, to: like.refs.to.name, total: all.length, more: this.batch.more, left: got.left, what: like.plan?.source.what || '' };
      return outcome(this.batch.more ? 'too-many' : 'batch', data);
    }, signal);
  }
  /** What the card taught, for its own sender; other senders take over which goes where. */
  wayOf(plan) { const p = plan && Plan.inner(plan); return p ? this.ways.find(p.source, p.target, { who: this.ways.whoOf(plan) }) : null; }
  deps() {
    const record = this.records.batch;
    return {
      now: this.now, note: () => this.tell(),
      ask: async (plan, source, signal) => this.small(plan, source, signal),
      known: (source, target, who) => this.ways.find(source, target, { who }),
      store: record && {
        put: (data) => { if (offRecord(this.ctx || {})()) return; try { record.put({ batch: data }); this.unkept = false; } catch (e) { this.unkept = true; console.error('Carry over keeps no batch:', e.message); } },
        clear: () => { try { for (const r of record.list()) record.drop(r.id); } catch (e) { console.error('Carry over could not let a batch go:', e.message); } },
      },
    };
  }
  /** What waited when Bob was closed waits on, and does not begin by itself. */
  restore() {
    const record = this.records.batch;
    let data = null;
    try { data = record?.read?.()?.batch; } catch { return; }
    if (!data) return;
    const deps = this.deps();
    this.batch = Batch.back(data, { from: this.from, to: this.to, ...deps });
    if (!this.batch) deps.store.clear();
    else this.stage = 'batch';
  }

  async goOn(id = '', { job = null, signal } = {}) {
    const batch = this.batch;
    if (!batch || (id && batch.id !== id)) return outcome('nothing', { from: '', to: '' }, true);
    if (batch.running) return outcome('busy', { name: batch.name });
    const ctl = this.work = new AbortController(), stop = () => ctl.abort();
    signal?.addEventListener('abort', stop, { once: true });
    if (signal?.aborted) ctl.abort();
    this.paused = null;
    this.at('batch');
    const before = new Set(batch.items.filter((i) => i.state === 'in'));
    let entry = null;
    const held = { hold: async (s) => { await job?.hold?.(s); while (this.paused && !s?.aborted) await this.paused.wait; } };
    let result;
    try {
      result = await this.beside(`${batch.items.length} ${batch.name ? `from ${batch.name}` : 'papers'} into ${batch.ref.name}`, () => batch.run(held, ctl.signal), (job) => { entry = job; });
    } catch (e) {
      return this.failed(e);
    } finally {
      signal?.removeEventListener('abort', stop);
      batch.wrote(entry, batch.items.filter((i) => i.state === 'in' && !before.has(i)));
      this.tell();
      const next = this.later.shift();
      if (next) setImmediate(() => !this.closed && this.emit('later', next));
    }
    const data = { ...result, name: batch.name, to: batch.ref.name, total: batch.items.length };
    if (!batch.left()) { this.at('batch-done'); }
    if (result.stopped) return outcome('stopped', data);
    if (result.code) return outcome(['locked', 'open-elsewhere', 'closed'].includes(result.code) ? result.code : 'trouble', { ...data, text: result.why }, true);
    return outcome('batch-over', data);
  }
  pause(on = true) {
    if (on && !this.paused && this.batch?.running) { let go; const wait = new Promise((r) => (go = r)); this.paused = { wait, go }; }
    if (!on && this.paused) { const { go } = this.paused; this.paused = null; go(); }
    this.tell();
    return !!this.paused;
  }
  /** Stops what is under way. What has been written stays, and one undo takes it out. */
  stop() {
    this.ctl?.abort();
    this.work?.abort();
    this.pause(false);
    this.later = [];
  }
  drop(id = '') {
    if (!this.batch || (id && this.batch.id !== id)) return false;
    this.work?.abort();
    this.pause(false);
    const { batch } = this;
    this.batch = null;
    batch.store = null; // what is still being finished writes nothing down any more
    this.deps().store?.clear();
    this.at(this.plan ? 'ready' : 'empty');
    return true;
  }

  /** @returns the card of one that waits, read again where a restart lies between */
  async open(id) { return (await this.batch?.look(id)) ? this.batch.card(id) : null; }
  async take({ id, change }) {
    if (!this.batch) return outcome('nothing', {}, true);
    await this.batch.look(id);
    const { changed, said, also } = this.batch.take(id, change);
    this.tell();
    return outcome('asked', { changed, said, also, ready: this.batch.count('ready') });
  }
  /** "Put in 3": @returns how many are ready now; goOn() writes them */
  async putAll({ why = '', id = '' } = {}) {
    if (!this.batch) return 0;
    for (const i of this.batch.items) if (i.state === 'look' && (!id || i.id === id) && (!why || i.reasons.some((r) => r.group === why || r.kind === why))) await this.batch.look(i.id).catch(() => {});
    this.batch.accept({ why, id });
    this.tell();
    return this.batch.count('ready');
  }
  /** "They are all day first": also for papers that were read before a restart. @returns how many that settles */
  async settle(change) {
    if (!this.batch) return 0;
    for (const i of this.batch.items) if (i.state === 'look' && i.reasons.some((r) => r.kind === 'order')) await this.batch.look(i.id).catch(() => {});
    const n = this.batch.settle(change);
    this.tell();
    return n;
  }
  retry(id) { return !!this.batch?.retry(id); }
  leave(id) { return !!this.batch?.leave(id); }

  // --- what is kept ----------------------------------------------------------------------------------------
  list() {
    return [...this.ways.list().map((w) => ({ id: w.id, name: w.name, at: w.at, kind: 'way' })), ...(this.batch?.left() ? [{ id: this.batch.id, name: `Papers from ${this.batch.name || 'a folder'} that wait for a look`, at: this.batch.at, kind: 'batch' }] : [])];
  }
  /** @returns what brings it back within "Undo", or null when there was no such thing */
  forget(id) {
    const way = this.ways.drop(id);
    if (way) { this.tell(); return () => { const back = this.ways.back(way); this.tell(); return back; }; }
    return this.drop(id) && id ? () => false : null;
  }
  rename(id, name) { const ok = this.ways.rename(id, name); this.tell(); return ok; }

  close() {
    this.closed = true;
    this.stop();
    clearTimeout(this.timer);
    clearTimeout(this.beat);
    this.plan = this.source = this.done = null;
    this.removeAllListeners();
  }
}

module.exports = { Engine, Trouble };
