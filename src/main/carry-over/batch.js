'use strict';
// "Do that for all the receipts in the folder": takes one source after the other the way the first one went, writes what is
// wholly sure in blocks, and lets the doubtful ones wait together at the end instead of stopping the others.
//   new Batch({ files, plan, way, from, to, ref, ask, store, note, now, name, want, only })
//     files: Refs of from.files; plan: the card that was confirmed; ref: the Ref of the target; ask(plan, source, signal) -> Plan, the one small question;
//     known(source, target, who) -> Way | null, the confirmed one of this sender; store: { put(data), clear() }; note(): something has changed
//   Batch.back(data, { from, to, ask, store, note, now })  one that was stored, or null
//   run(job, signal) -> { in, there, wait, failed, left, stopped, why, code }      job may have hold(signal), waited for before each step
//   view() -> what the page shows; card(id) -> the Card of one that waits (it may have to be read again: await open(id) first)
//   take(id, change) -> { changed, said, also }  a correction, which counts for all that wait for the same reason from the same sender
//   accept({ id, why }) -> how many              "Put in 3": what they show is right. leave(id), retry(id)
//   settle(change) -> how many                   "they are all day first", for every sender that waits for it
//   States: 'waiting' 'read' 'ready' 'writing' 'in' 'there' 'look' 'failed' 'left' 'out' (taken back)
const { randomUUID } = require('node:crypto');
const { LIMITS } = require('./types');
const Values = require('./values');
const Plan = require('./plan');
const { check } = require('./check');
const { infoOf, usual } = require('./match');
const { fold, core, vendorKey, leading } = require('./labels');
const { TWO } = require('./dates');

const AT_ONCE = 2, SHOWN = 5;
const TRIES = 4, REST_MS = 300; // so often he begins a block anew when the sheet has changed under his hands, each time after a longer rest
const rest = (ms, signal) => new Promise((go) => { const t = setTimeout(done, ms); signal?.addEventListener('abort', done, { once: true }); function done() { clearTimeout(t); signal?.removeEventListener('abort', done); go(); } });
const ONE = new Set(['order', 'sum', 'scan']); // of which a paper has one, however many boxes show it
const OPEN = new Set(['waiting', 'read', 'ready', 'writing']);
const MUST = new Set(['total', 'date', 'vendor', 'title', 'person', 'mail']); // without these a row says nothing
const senderOf = (plan) => vendorKey(plan?.rows[0]?.cells.find((c) => infoOf(c.label).role === 'vendor')?.value || Plan.inner(plan)?.rows.values().next().value?.values.find((v) => v.role === 'vendor')?.value || '');
const TEXT = { order: 'dates that can be read in two ways', habit: 'values taken over from earlier rows', twin: 'entries that are there already with other values', empty: 'papers without a value that is needed', arrive: 'rows that did not arrive as they should', nothing: 'papers in which I found nothing that fits', sum: 'papers whose sums don’t add up', scan: 'values read off a picture', label: 'values whose label I don’t know', other: 'values to look at' };
const ONLY = { order: 'date that can be read in two ways', habit: 'value taken over from earlier rows', twin: 'entry that is there already with other values', empty: 'paper without a value that is needed', arrive: 'row that did not arrive as it should', nothing: 'paper in which I found nothing that fits', sum: 'paper whose sum doesn’t add up', scan: 'value read off a picture', label: 'value whose label I don’t know', other: 'value to look at' };

class Batch {
  constructor({ id = randomUUID(), files = [], items = null, plan = null, way = null, from, to, ref, ask = null, known = null, store = null, note = () => {}, now = Date.now, name = '', want = 'one', only = [], at = now(), confirmed = null, more = 0, heads = null }) {
    Object.assign(this, { id, from, to, ref, way, ask, known, store, note, now, name, want, only, at, more, heads, running: false, why: '', code: '', bad: 0 });
    this.items = items || files.slice(0, LIMITS.files).map((r, i) => ({ id: `f${i + 1}`, ref: r, name: r.name, state: 'waiting', why: '', reasons: [], changes: [], rows: [], at: '' }));
    this.plans = new Map();
    this.entries = [];
    this.confirmed = confirmed || this.lessons(plan);
    this.target = null;
  }

  static back(data, deps) {
    if (!data || !Array.isArray(data.items) || !data.ref || deps.now() - data.at > LIMITS.keep) return null;
    // One that was being read has to be read again; one that was being written is looked for in the target.
    const items = data.items.map((i) => ({ rows: [], reasons: [], changes: [], ...i, state: i.state === 'read' ? 'waiting' : i.state }));
    return new Batch({ ...data, ...deps, items });
  }

  save() {
    const { id, ref, way, name, want, only, at, confirmed, more, heads } = this;
    if (!this.left()) return void this.store?.clear?.();
    this.store?.put?.({ id, ref, way, name, want, only, at, confirmed, more, heads, items: this.items.map((i) => ({ ...i, rows: ['ready', 'writing'].includes(i.state) ? i.rows : [] })) });
  }
  /** What is not finished yet, one way or the other. */
  left() { return this.items.some((i) => OPEN.has(i.state) || i.state === 'look' || i.state === 'failed'); }
  count(...states) { return this.items.filter((i) => states.includes(i.state)).length; }
  get(id) { return this.items.find((i) => i.id === id) || null; }

  /** What the yes to the first card has settled: the labels it was filled by, and values that were taken over from earlier rows. */
  lessons(plan) {
    const out = { labels: {}, filled: [], words: {}, order: {}, seen: {} }, p = plan && Plan.inner(plan);
    if (!p) return out;
    for (const r of plan.rows.filter((x) => x.on)) for (const c of r.cells) if (c.value) {
      if (!out.filled.includes(c.key)) out.filled.push(c.key);
      const l = c.from && leading(c.from.quote.trim())?.label;
      if (l) out.labels[c.key] = core(fold(l));
      if (c.by === 'habit' || (c.by === 'you' && !c.from && c.type === 'text')) out.words[`${senderOf(plan)}|${c.key}`] = c.value;
    }
    if (p.order) out.order[senderOf(plan)] = p.order;
    return out;
  }

  // --- reading ------------------------------------------------------------------------------------
  async read(item, signal) {
    item.state = 'read';
    this.note();
    try {
      const source = await this.from.read(item.ref, { signal }), found = Values.find(source, { want: this.want, near: new Date(this.now()).toISOString().slice(0, 10) });
      let plan = Plan.make(source, found, this.target, { way: this.wayFor(source, found), now: this.now(), only: this.only, blank: !!this.ask && this.want === 'one' });
      if (this.ask && plan.rows.length === 1) plan = await this.ask(plan, source, signal) || plan;
      const sender = senderOf(plan), order = this.confirmed.order[sender];
      if (order) plan = Plan.change(plan, { act: 'order', order }).plan;
      for (const c of item.changes) plan = Plan.change(plan, c).plan;
      this.plans.set(item.id, plan);
      this.judge(item, plan);
    } catch (e) {
      if (signal?.aborted) { item.state = 'waiting'; return; }
      this.fail(item, e);
    }
    this.note();
  }
  /** The confirmed way of this sender. Of another one only which goes where, and neither his category nor his order of the date. */
  wayFor(source, found) {
    const who = found.rows[0]?.find((v) => v.role === 'vendor' && v.value)?.value || '', own = this.known?.(source, this.target, who);
    if (own || !this.way) return own || null;
    return who && this.way.from?.who && vendorKey(who) === vendorKey(this.way.from.who) ? this.way : { ...this.way, fixed: {}, order: '' };
  }
  fail(item, e) {
    if (!e?.short) console.error('Carry over, one of many:', e?.message);
    Object.assign(item, { state: 'failed', why: e?.short ? e.message : 'I couldn’t read this one.', reasons: [] });
  }

  /** Whether it goes in by itself, is there already, or waits for a look, and for what. */
  judge(item, plan) {
    // Three boxes of one sum that does not add up are one reason, and so are all that was read off one picture.
    const reasons = [], sender = senderOf(plan), add = (kind, key, text) => {
      const of = ONE.has(kind) ? '' : key, group = `${kind}|${of}|${['order', 'habit', 'label', 'other'].includes(kind) ? sender : ''}`;
      if (!item.agreed?.includes(group) && !reasons.some((x) => x.group === group)) reasons.push({ kind, key: of, text, group });
    };
    let there = 0;
    const rows = Plan.bare(plan) ? [] : plan.rows;
    if (!rows.length) add('nothing', '', 'I found nothing in it that fits.');
    for (const r of rows) {
      if (r.twin && r.twin.same && !r.on) { there++; continue; }
      if (r.twin && !r.on) { add('twin', '', r.notes.find((n) => n.kind === 'twin')?.text || 'It is there already.'); continue; }
      if (!r.on) continue;
      for (const c of r.cells) {
        const role = infoOf(c.label).role, field = this.target?.fields.find((f) => f.key === c.key), known = `${sender}|${c.key}`;
        if (c.state === 'doubt') {
          if (item.accepted) continue;
          if (c.by === 'habit' && this.confirmed.words[known]?.toLowerCase() === c.value.toLowerCase()) continue; // it was on the card that they said yes to
          const kind = c.why === TWO ? 'order' : c.by === 'habit' ? 'habit' : /sums|tax doesn/.test(c.why) ? 'sum' : /off a picture|on the scan/.test(c.why) ? 'scan' : c.by === 'model' || /label|kind fits/.test(c.why) ? 'label' : 'other';
          add(kind, c.key, (kind === 'sum' && r.notes.find((n) => n.kind === 'sum')?.text) || `${c.label}: ${c.why}`);
        } else if (c.state === 'empty' && !c.value && c.by !== 'you' && !item.accepted && field && usual(field, this.target) && (field.need || (MUST.has(role) && this.confirmed.filled.includes(c.key)))) add('empty', c.key, `I found nothing for “${c.label}”.`);
        // A bare "Amount" is the total on one paper and something else on the next.
        else if (c.state === 'sure' && c.by === 'pc' && c.from && !item.accepted) {
          const l = leading(c.from.quote.trim());
          if (l?.weak && l.role !== 'vendor' && this.confirmed.labels[c.key] !== core(fold(l.label))) add('label', c.key, `${c.label}: it stands behind “${l.label}”.`);
        }
      }
    }
    item.sender = sender;
    item.reasons = reasons;
    item.why = reasons[0]?.text || '';
    if (reasons.length) item.state = 'look', item.rows = [];
    else {
      const taken = (r) => plan.rows.find((x) => x.id === r.id).cells.filter((c) => c.by === 'habit' && c.value).map((c) => c.key);
      item.rows = Plan.rowsToWrite(plan).map((r) => ({ ...r, id: `${item.id}/${r.id}`, habit: taken(r) }));
      item.state = item.rows.length ? 'ready' : there ? 'there' : 'look';
      if (item.state === 'look') item.reasons = [{ kind: 'nothing', key: '', text: 'I found nothing in it that fits.', group: 'nothing||' }], item.why = item.reasons[0].text;
      item.at = there ? rows.find((r) => r.twin)?.twin.at ?? '' : '';
    }
  }

  // --- writing ------------------------------------------------------------------------------------
  /** The next ones that may go in, in the order of the files: nothing overtakes one that is still being read. */
  block(all) {
    const out = [];
    for (const i of this.items) {
      if (i.state === 'waiting' || i.state === 'read') { if (!all) return out.length >= LIMITS.block ? out : []; break; }
      if (i.state === 'ready' && out.length < LIMITS.block) out.push(i);
    }
    return all || out.length >= LIMITS.block ? out : [];
  }

  async open(signal) {
    const target = await this.to.open(this.ref, { signal, like: null }), map = this.heads && Plan.moves(this.heads, target.fields);
    this.target = target;
    this.heads = target.fields.map(({ key, label, type }) => ({ key, label, type }));
    if (map) this.shift(map);
    return target;
  }
  /** Columns were put in, moved or taken out since the last look, perhaps while Bob was closed: whatever is known of one goes along with its heading. */
  shift(map) {
    const { labels, filled, words, seen, ...more } = this.confirmed;
    this.confirmed = { ...more, seen, labels: Plan.keyed(labels, map), filled: filled.map((k) => map.get(k)).filter(Boolean), words: Object.fromEntries(Object.entries(words).map(([k, v]) => { const i = k.lastIndexOf('|'), to = map.get(k.slice(i + 1)); return [to && `${k.slice(0, i)}|${to}`, v]; }).filter(([k]) => k)) };
    this.way = Plan.wayOn(this.way, map);
    for (const i of this.items) {
      i.changes = i.changes.map((c) => Plan.carriedOn(c, map)).filter(Boolean);
      const plan = this.plans.get(i.id);
      if (plan) {
        this.plans.set(i.id, Plan.again(plan, this.target));
        if (i.state === 'look' || i.state === 'ready') this.judge(i, this.plans.get(i.id));
        continue;
      }
      if (!i.rows.length) continue;
      const rows = i.rows.map((r) => ({ ...r, habit: (r.habit || []).map((k) => map.get(k)).filter(Boolean), cells: r.cells.map((c) => ({ ...c, key: map.get(c.key) })) }));
      // A value whose column is gone, or is of another kind now, has to be thought about anew: the paper is read once more.
      if (rows.every((r) => r.cells.every((c) => c.key))) i.rows = rows;
      else if (OPEN.has(i.state)) Object.assign(i, { state: 'waiting', rows: [] });
    }
  }

  /** After a crash: what is there is in, and the rest is written now. */
  async mend(signal) {
    const some = this.items.filter((i) => i.state === 'writing');
    if (!some.length) return;
    const there = await this.to.has(this.target, some.flatMap((i) => i.rows));
    for (const i of some) {
      const missing = i.rows.filter((r) => !there.has(r.id));
      Object.assign(i, missing.length ? { state: 'ready', rows: missing } : { state: 'in' });
    }
    this.save();
    signal?.throwIfAborted?.();
  }

  /** Whether it is in the sheet by now: typed in by hand, or by another one of this batch. */
  meanwhile(i) {
    const plan = this.plans.get(i.id);
    if (plan) {
      const now = Plan.again(plan, this.target);
      this.plans.set(i.id, now);
      return this.judge(i, now);
    }
    // Settled before a restart: its values are at hand, its paper is not.
    if (i.accepted || i.changes.some((c) => c.act === 'twin')) return;
    const field = (key) => this.target.fields.find((f) => f.key === key), twins = i.rows.filter((r) => r.how !== 'update').map((r) => check({ cells: r.cells.map((c) => ({ key: c.key, label: field(c.key)?.label || '', type: field(c.key)?.type || 'text', value: c.value, state: 'sure', by: r.habit?.includes(c.key) ? 'habit' : 'pc' })) }, [], this.target, { now: this.now() }).twin).filter(Boolean);
    if (!twins.length) return;
    if (twins.length === i.rows.length && twins.every((t) => t.same)) return void Object.assign(i, { state: 'there', at: twins[0].at, rows: [] });
    const why = `Row ${twins[0].at} looks like the same entry, with other values.`;
    Object.assign(i, { state: 'look', why, rows: [], reasons: [{ kind: 'twin', key: '', text: why, group: 'twin||' }] });
  }

  /** @returns false when it must not go on */
  async write(items, signal) {
    let go, result;
    for (let round = 1; !result; round++) {
      // An earlier one of this batch, or somebody else, may have put the same entry in meanwhile.
      for (const i of items) if (i.state === 'ready') this.meanwhile(i);
      const twins = new Map();
      go = items.filter((i) => i.state === 'ready').filter((i) => {
        const k = JSON.stringify(i.rows.map((r) => r.cells.map((c) => [c.key, c.value])));
        if (i.accepted || !twins.has(k)) return twins.set(k, i), true;
        Object.assign(i, { state: 'there', why: `It is the same as ${twins.get(k).name}.` }); // the same paper twice in one folder
        return false;
      });
      if (!go.length) { this.save(); return true; }
      go.forEach((i) => (i.state = 'writing'));
      this.save();
      this.note();
      try {
        // What has been begun is finished: a stop counts for the next block.
        result = await this.to.write(this.target, go.flatMap((i) => i.rows), {});
      } catch (e) {
        if (e.code === 'changed') {
          // Nothing of this block is in. Somebody is at work there: he lets them, looks again, and gives up when it does not come to rest.
          go.forEach((i) => (i.state = 'ready'));
          this.save();
          if (round < TRIES) await rest(REST_MS * round, signal);
          if (signal?.aborted) return false;
          if (round >= TRIES) { this.why = `${this.ref.name ? `“${this.ref.name}”` : 'The sheet'} keeps changing while I write, so I stopped.`; this.code = 'changed'; return false; }
          await this.open(signal);
          continue;
        }
        // It may have come through all the same.
        const there = await Promise.resolve(this.to.has(this.target, go.flatMap((i) => i.rows))).catch(() => new Set());
        for (const i of go) i.state = i.rows.every((r) => there.has(r.id)) ? 'in' : 'ready';
        this.save();
        if (e.short) { this.why = e.message; this.code = e.code; return false; }
        throw e;
      }
    }
    let good = true;
    // All that are wrong go in one step, from the last to the first: after each single one the others would stand elsewhere.
    const out = go.filter((i) => i.rows.some((r) => !result.rows.find((x) => x.id === r.id)?.ok)).flatMap((i) => i.rows.flatMap((r) => { const at = result.rows.find((x) => x.id === r.id)?.at; return at === undefined || at === '' ? [] : [{ ...r, at }]; }));
    let stuck = false;
    if (out.length) await Promise.resolve(this.to.takeOut(this.target, out)).catch((e) => { stuck = true; console.error('Carry over could not take a row out:', e.message); });
    if (!stuck) result = Plan.moved(result, out);
    for (const i of go) {
      const mine = i.rows.map((r) => result.rows.find((x) => x.id === r.id)), wrong = mine.some((x) => !x?.ok);
      if (!wrong) {
        Object.assign(i, { state: 'in', at: mine[0]?.at ?? '', rows: [] });
        this.bad = 0;
        continue;
      }
      const why = stuck ? 'It didn’t arrive as it should, and I couldn’t take it out again. Please look at it.' : 'It didn’t arrive as it should, so I took it out again.';
      Object.assign(i, { state: 'look', why, rows: [], reasons: [{ kind: 'arrive', key: '', text: why, group: 'arrive||' }] });
      if (++this.bad >= 2) good = false;
    }
    if (!good) { this.why = 'Two in a row didn’t arrive as they should, so I stopped.'; this.code = 'mismatch'; }
    this.save();
    this.note();
    if (good && this.items.some((i) => OPEN.has(i.state))) await this.open();
    return good;
  }

  async run(job = {}, signal) {
    if (this.running) return this.result();
    Object.assign(this, { running: true, why: '', code: '', bad: 0, stopped: false });
    const hold = () => job?.hold?.(signal), over = () => signal?.aborted || this.code;
    try {
      await this.open(signal);
      await this.mend(signal);
      let writing = Promise.resolve();
      const flush = (all) => (writing = writing.then(async () => {
        for (;;) {
          if (over()) return;
          const some = this.block(all);
          if (!some.length) return;
          await hold();
          if (over() || !(await this.write(some, signal))) return;
        }
      }));
      const worker = async () => {
        for (;;) {
          await hold();
          const next = !over() && this.items.find((i) => i.state === 'waiting');
          if (!next) return;
          await this.read(next, signal);
          await flush(false);
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
      await flush(true);
    } catch (e) {
      if (!signal?.aborted) {
        this.why = e?.short ? e.message : 'Something went wrong, so I stopped.';
        this.code = e?.short ? e.code : 'trouble';
        if (!e?.short) console.error('Carry over, many:', e);
      }
    } finally {
      this.running = false;
      this.stopped = !!signal?.aborted;
      for (const i of this.items) if (i.state === 'read') i.state = 'waiting';
      this.save();
      this.note();
    }
    return this.result();
  }
  result() {
    return { in: this.count('in'), there: this.count('there'), wait: this.count('look'), failed: this.count('failed'), left: this.count('waiting', 'read', 'ready', 'writing'), stopped: !!this.stopped, why: this.why, code: this.code };
  }

  // --- those that wait ------------------------------------------------------------------------------
  /** Brings one back to mind after a restart: its values are not stored, only what they had changed about it. */
  async look(id, signal) {
    const item = this.get(id);
    if (!item || this.plans.has(id)) return !!item;
    if (!this.target) await this.open(signal);
    const was = item.state;
    await this.read(item, signal);
    if (item.state === 'waiting') item.state = was;
    return this.plans.has(id);
  }
  card(id) {
    const plan = this.plans.get(id);
    return plan ? Plan.card(plan) : null;
  }

  take(id, change) {
    const item = this.get(id), plan = this.plans.get(id);
    if (!item || !plan || !['look', 'ready'].includes(item.state)) return { changed: false, said: '', also: 0 };
    const key = change.key, was = plan.rows.find((r) => (change.id ? r.id === change.id : r.cells.some((c) => c.key === key)))?.cells.find((c) => c.key === key), groups = new Set(item.reasons.filter((r) => !key || !r.key || r.key === key).map((r) => r.group));
    const got = Plan.change(plan, change);
    if (!got.changed) return { ...got, also: 0 };
    this.keep(item, got.plan, change);
    let also = 0;
    const now = got.plan.rows.flatMap((r) => r.cells).find((c) => c.key === key), others = this.items.filter((i) => i !== item && i.state === 'look' && this.plans.has(i.id) && i.reasons.some((r) => groups.has(r.group)));
    const order = change.act === 'order' ? change.order : change.act === 'pick' && was?.type === 'date' ? Plan.inner(got.plan).order : '';
    // One answer settles its kind, for this sender and for those that are still to come.
    if (order) this.confirmed.order[item.sender] = order;
    if (now?.value && now.type === 'text' && change.act === 'set') this.confirmed.words[`${item.sender}|${key}`] = now.value;
    for (const o of others) {
      const p = this.plans.get(o.id), cell = p.rows.flatMap((r) => r.cells).find((c) => c.key === key);
      let same = null;
      if (order) same = { act: 'order', order };
      else if (change.act === 'set' && now?.type === 'text' && cell && (cell.state === 'doubt' || cell.state === 'empty')) same = change;
      else if (change.act === 'pick' && was) {
        // The value behind the same label.
        const label = (q) => core(fold(leading(String(q || '').trim())?.label || String(q || '').split(/[:\d]/)[0])), mine = label(was.options[change.n - 1]?.from?.quote), n = mine ? cell?.options.findIndex((x) => label(x.from?.quote) === mine) : -1;
        if (n >= 0) same = { act: 'pick', key, n: n + 1 };
      }
      if (!same) continue;
      const next = Plan.change(p, same);
      if (!next.changed) continue;
      this.keep(o, next.plan, same);
      also++;
    }
    this.save();
    this.note();
    return { changed: true, said: got.said, also };
  }
  keep(item, plan, change) {
    item.changes.push(change);
    this.plans.set(item.id, plan);
    this.judge(item, plan);
  }

  /**
   * They have looked at them, and what the cards show is right. One with an open choice still waits, and one that waits for
   * something else as well goes to the others of that kind.
   * @returns how many are ready now by it
   */
  accept({ id = '', why = '' } = {}) {
    let n = 0;
    for (const item of this.items) {
      const mine = item.state === 'look' && (id ? item.id === id : true) ? item.reasons.filter((r) => id || !why || r.group === why || r.kind === why) : [];
      if (!mine.length) continue;
      const plan = this.plans.get(item.id);
      if (!plan || Plan.bare(plan) || plan.rows.some((r) => r.on && r.cells.some((c) => c.options.length)) || mine.some((r) => ['nothing', 'twin', 'arrive'].includes(r.kind))) continue;
      if (id || !why || mine.some((r) => r.kind === 'habit')) for (const r of plan.rows) for (const c of r.cells) if (c.by === 'habit') this.confirmed.words[`${item.sender}|${c.key}`] = c.value;
      if (id || !why) item.accepted = true;
      else item.agreed = [...(item.agreed || []), ...mine.map((r) => r.group)];
      this.judge(item, plan);
      if (item.state === 'ready') n++;
    }
    this.save();
    this.note();
    return n;
  }
  /** "They are all day first": for every sender that waits for it. @returns how many it settled */
  settle(change) {
    let n = 0;
    for (const item of this.items) {
      const plan = item.state === 'look' && item.reasons.some((r) => r.kind === 'order') && this.plans.get(item.id), got = plan && Plan.change(plan, change);
      if (!got?.changed) continue;
      this.confirmed.order[item.sender] = change.order;
      this.keep(item, got.plan, change);
      n++;
    }
    if (n) this.save(), this.note();
    return n;
  }
  /** Each time it goes on is an entry of its own in the history. Which papers it has put in is known while Bob runs. */
  wrote(job, items) { if (job && items.length) this.entries.push({ job, items }); }
  /** What was taken back meanwhile, here or by "undo that", is not in any more. @returns how many */
  lapse() {
    const gone = this.entries.filter((e) => e.job.undone), items = gone.flatMap((e) => e.items).filter((i) => i.state === 'in');
    if (!gone.length) return 0;
    this.entries = this.entries.filter((e) => !gone.includes(e));
    for (const i of items) Object.assign(i, { state: 'out', at: '' });
    this.save();
    this.note();
    return items.length;
  }
  leave(id) { return this.put(id, 'left'); }
  retry(id) { return this.put(id, 'waiting'); }
  put(id, state) {
    const item = this.get(id);
    if (!item || !['look', 'failed', 'ready'].includes(item.state)) return false;
    Object.assign(item, { state, why: '', reasons: [], rows: [], accepted: false, agreed: [] });
    this.plans.delete(id);
    this.save();
    this.note();
    return true;
  }

  view() {
    const groups = new Map(), done = this.items.filter((i) => ['in', 'out', 'there', 'look', 'failed', 'left'].includes(i.state));
    for (const i of this.items) if (i.state === 'look') { const [r] = i.reasons; if (r) (groups.get(r.group) || groups.set(r.group, { why: r.group, kind: r.kind, items: [] }).get(r.group)).items.push({ id: i.id, name: i.name, why: i.why, open: this.plans.has(i.id) }); }
    const result = this.result();
    return { id: this.id, name: this.name, to: this.ref.name, total: this.items.length, more: this.more, done: done.length, running: this.running, ...result, out: this.count('out'), undo: this.entries.length > 0,
      last: this.items.filter((i) => ['in', 'there', 'look', 'failed'].includes(i.state)).slice(-SHOWN).map((i) => ({ id: i.id, name: i.name, state: i.state, at: i.at })), ready: this.count('ready'),
      waiting: [...groups.values()].map((g) => ({ ...g, text: `${g.items.length} ${(g.items.length === 1 ? ONLY[g.kind] || ONLY.other : TEXT[g.kind] || TEXT.other)}` })), failed: this.items.filter((i) => i.state === 'failed').map((i) => ({ id: i.id, name: i.name, why: i.why })), broken: result.failed };
  }
}

module.exports = { Batch };
