'use strict';
// The rules at work: tries a new one out without touching anything, takes up what arrives, one after the
// other, and keeps account of what was done so that it can be taken back.
const path = require('path');
const EventEmitter = require('events');
const { inside, look } = require('../undo/pick');
const { KINDS, sentence, needs, templates, and } = require('./rule');
const { given, whole, fieldsIn, HERE } = require('./fields');
const { COMING, print } = require('./watch');
const { HELD } = require('../undo/hands');

const SHOWN = 3, LOOKED = 40; // files in a test run, and how many are looked at for them
const HOUR = 3600e3, MOST = 40; // runs of one rule in an hour, after which something must be wrong
const AGAIN_MS = 45e3, TRIES = 40; // until what is open elsewhere is tried again, and how often for a file
const OPEN = new Set(['held', 'waiting', 'asking', 'going']);

/** Events: 'changed', 'did'(rule, run), 'asks'(rule, run, text) */
class Rules extends EventEmitter {
  /** @param deps { store, work, reading, where, tell(text), now } */
  constructor(deps) {
    super();
    Object.assign(this, { now: Date.now, most: MOST, again: AGAIN_MS }, deps);
    this.tests = new Map(); // rule: what its test run showed
    this.line = Promise.resolve();
    this.store.on('changed', () => this.emit('changed'));
  }

  /** One thing after the other, so that no two rules ever have hold of a file. */
  queue(fn) {
    const mine = this.line.then(fn);
    this.line = mine.catch((e) => console.error('Rules:', e.message));
    return mine;
  }

  // --- making and trying -----------------------------------------------------------------------
  /** Keeps a new rule, switched off, and tries it out. @returns { rule, test } */
  async define(rule) {
    await this.check(rule);
    const { trigger: t } = rule, twin = this.store.rules.find((r) => r.name.toLowerCase() === rule.name.toLowerCase());
    if (twin?.on) this.watch.open.delete(twin.id);
    const made = this.store.add({ ...rule, trigger: t.type === 'file' ? { ...t, dir: this.where.short(this.where.path(t.dir)) } : t });
    return { rule: made, test: await this.test(made.id) };
  }

  /** Every place that it names must be one where Bob may touch files. */
  async check({ trigger, steps, ...rule }) {
    if (trigger.type === 'file') {
      const dir = this.where.path(trigger.dir);
      await this.where.check(dir);
      if (!(await look(dir))?.dir) throw new Error(`there is no folder ${trigger.dir}`);
    }
    // With something in every field, so that a place which is out of bounds is told now and not with the first file.
    const fields = Object.fromEntries(needs({ steps }).map((f) => [f, 'x']));
    const plan = await this.work.plan({ name: '', trigger, steps, ...rule }, trigger.type === 'file' ? path.join(this.where.path(trigger.dir), 'x.pdf') : '', { ...whole(given({ name: 'x' })), ...fields });
    if (trigger.type === 'file' && plan.to === plan.file && !plan.copies.length && !plan.rows.length && !plan.others.length) throw new Error('with that, every file would stay as it is');
  }

  /** What it would do with files that are there already. Touches nothing. */
  async test(id) {
    const rule = this.store.get(id), { trigger: t } = rule, out = { at: this.now(), examples: [], looked: 0, why: '' };
    this.tests.set(id, { ...out, busy: true });
    this.emit('changed');
    try {
      if (t.type === 'file') {
        const files = (await inside(this.where.path(t.dir))).filter((f) => !f.dir && !f.link && this.fits(rule, f.name)).sort((a, b) => b.time - a.time);
        const used = new Set();
        for (const f of files.slice(0, LOOKED)) {
          if (out.examples.length >= SHOWN) break;
          out.looked++;
          const got = await this.reading.file(rule, f.file).catch((e) => ({ fits: true, error: e.message }));
          if (!got.fits) continue;
          try {
            if (got.error) throw new Error(got.error);
            out.examples.push(this.work.shown(await this.work.plan(rule, f.file, got.values, used)));
          } catch (e) {
            out.examples.push({ name: f.name, problem: e.message });
          }
        }
        if (!out.examples.length) out.why = files.length ? 'Nothing in that folder fits it yet' : 'There is no such file in that folder yet';
      } else if (t.type === 'app') out.examples.push(this.work.shown(await this.work.plan(rule, '', whole(given({ name: t.app })))));
      else out.why = 'I can only show it once such a mail comes in';
    } catch (e) {
      out.why = e.message;
    }
    this.tests.set(id, out);
    this.emit('changed');
    return out;
  }

  /** Only ever at a word or a press of the user's. */
  async switch(id, on) {
    const rule = this.store.get(id);
    if (!rule) throw new Error('That rule is no longer there.');
    if (rule.on === on && !rule.flood) return rule;
    const flooded = rule.flood;
    if (on) {
      await this.check(rule);
      const test = this.tests.get(id) || (await this.test(id)), held = this.store.runs.filter((r) => r.rule === id && r.state === 'held');
      // Nothing has been seen of what it does: then the first time is shown before it is done.
      const proven = this.store.runs.some((r) => r.rule === id && r.state === 'done');
      this.store.set(id, { on: true, flood: false, why: '', since: this.now(), first: !proven && !test.examples.some((x) => !x.problem) });
      if (!flooded) await this.watch.begin(rule);
      for (const run of held) this.queue(() => this.take(rule, run));
    } else this.store.set(id, { on: false, flood: false, away: false, why: '' });
    return rule;
  }

  remove(id) {
    for (const r of this.store.runs) if (r.rule === id && OPEN.has(r.state)) Object.assign(r, { state: 'failed', why: 'the rule was deleted' });
    this.tests.delete(id);
    const at = this.store.rules.findIndex((r) => r.id === id), rule = this.store.remove(id);
    if (rule) this.gone = { rule, at };
    return rule;
  }
  /** The rule that was deleted last is there again, where it was. What it watches begins anew: nothing that came meanwhile is touched. */
  async restore() {
    const { rule, at } = this.gone || {};
    this.gone = null;
    if (!rule) throw new Error('That can’t be brought back any more.');
    this.store.back({ ...rule, on: false }, at);
    if (rule.on) await this.switch(rule.id, true);
    return rule;
  }

  /** Another name, folder or template. It is tried out again, and stays off until they have seen that. */
  async change(id, patch) {
    const was = this.store.get(id);
    if (!was) throw new Error('That rule is no longer there.');
    const next = { ...was, ...patch };
    await this.check(next);
    this.store.set(id, { ...patch, on: false, flood: false, away: false, why: '' });
    await this.test(id);
  }

  // --- what arrives -------------------------------------------------------------------------------
  fits({ trigger: t }, name) {
    return !COMING.test(name) && KINDS[t.kind][1].test(name) && (!t.named || name.toLowerCase().includes(t.named.toLowerCase()));
  }

  /** The first rule that it fits has it, and no other. */
  arrived(file, id, rules) {
    return this.queue(async () => {
      const name = path.basename(file);
      for (const rule of rules) {
        const { on, flood } = this.store.get(rule.id) || {};
        if (!(on || flood) || !this.fits(rule, name)) continue;
        const now = await look(file);
        if (!now || this.store.done.includes(id)) return;
        let got;
        try {
          got = await this.reading.file(rule, file);
        } catch (e) {
          got = { fits: true, why: e.message };
        }
        if (!got.fits) continue;
        this.store.mark(id);
        return this.take(rule, this.store.begin({ rule: rule.id, name: rule.name, file, values: got.values, why: got.why }));
      }
    });
  }
  /** The folder that it watches was moved or deleted. It stays on, for a drive may come back. */
  gone(rule) {
    const name = rule.trigger.dir;
    this.store.set(rule.id, { away: true, why: `I can’t find the folder ${name}. If you moved it, give me the new one under Edit` });
    this.tell(`Your rule “${rule.name}” watches ${name}, but that folder is not there any more.`);
  }
  back(rule) {
    this.store.set(rule.id, { away: false, why: '' });
  }
  mailed(rule, mail) {
    return this.queue(async () => {
      const got = await this.reading.mail(rule, mail).catch((e) => ({ fits: true, why: e.message }));
      if (got.fits && this.store.get(rule.id)?.on) await this.take(rule, this.store.begin({ rule: rule.id, name: rule.name, file: '', values: got.values, why: got.why }));
    });
  }
  happened(rule) {
    return this.queue(() => this.take(rule, this.store.begin({ rule: rule.id, name: rule.name, file: '', values: whole(given({ name: rule.trigger.app })) })));
  }

  async take(rule, run) {
    const lately = this.store.runs.filter((r) => r.rule === rule.id && r !== run && r.began <= this.now() && r.began > Math.max(this.now() - HOUR, rule.since || 0)); // the clock may have been set back
    if (!rule.on) return this.end(run, 'held');
    if (lately.length >= this.most) {
      this.end(run, 'held');
      this.store.set(rule.id, { on: false, flood: true, why: `It ran ${this.most} times within an hour, so I stopped it to be safe` });
      return this.tell(`I paused the rule “${rule.name}”: it ran ${this.most} times within an hour. Say “resume the ${rule.name} rule” if that is right.`);
    }
    try {
      if (!run.values) throw new Error(run.why || 'I could not read it');
      run.plan = await this.work.plan(rule, run.file, run.values);
      run.shown = this.work.shown(run.plan);
    } catch (e) {
      return this.fail(rule, run, e.message);
    }
    if (rule.first) {
      this.end(run, 'asking');
      return this.emit('asks', rule, run, this.asking(rule, run));
    }
    return this.carry(rule, run);
  }
  asking(rule, { shown: s }) {
    const does = [s.to && s.to !== s.name && `call it “${s.to}”`, s.folder && `move it to ${s.folder}`, ...s.rows.map((r) => `add a row to ${r.sheet}`), ...s.copies.map((c) => `put a copy in ${c}`), ...s.others.map((o) => o.replace(/^\p{Lu}/u, (x) => x.toLowerCase()))].filter(Boolean);
    return `“${s.name}” is the first one for your rule “${rule.name}”. I would ${and(does)}. Shall I?`;
  }
  /** Their answer to the first one. After a yes the rule goes on by itself. */
  async answer(id, yes) {
    const run = this.store.runs.find((r) => r.id === id && r.state === 'asking'), rule = run && this.store.get(run.rule);
    if (!rule) throw new Error('That question is no longer open.');
    if (!yes) {
      this.end(run, 'skipped');
      this.store.set(rule.id, { on: false, why: 'You said no to the first one' });
      return run;
    }
    this.store.set(rule.id, { first: false });
    await this.queue(() => this.carry(rule, run));
    for (const r of this.store.runs.filter((x) => x.rule === rule.id && x.state === 'asking')) this.queue(() => this.carry(rule, r));
    return run;
  }

  async carry(rule, run) {
    run.began ||= this.now();
    this.end(run, 'going');
    try {
      await this.work.go(run);
    } catch (e) {
      await this.noted(run);
      // Still open in the program that made it: most files are free again after a while.
      const busy = !e.held && HELD.has(e.code) && (run.tries = (run.tries || 0) + 1) <= TRIES;
      if (!e.held && !busy) return this.fail(rule, run, e.message);
      if (!run.told) this.tell(`${e.message.replace(/^\p{Ll}/u, (x) => x.toUpperCase())}. I’ll ${busy ? `go on with “${rule.name}”` : `add the row for “${rule.name}”`} as soon as it is ${busy ? 'free' : 'closed'}.`);
      Object.assign(run, { told: true, why: e.message });
      this.end(run, 'waiting');
      setTimeout(() => run.state === 'waiting' && this.queue(() => run.state === 'waiting' && this.carry(rule, run)), this.again).unref?.();
      return;
    }
    await this.noted(run);
    run.shown = this.work.shown(run.plan);
    run.why = '';
    this.end(run, 'done');
    this.emit('did', rule, run);
  }
  /** What Bob has just put somewhere is not new, for no rule. */
  async noted(run) {
    const files = run.back.map((b) => b.to || b.file);
    this.store.mark(...(await Promise.all(files.map(async (f) => (f && (await look(f).then((x) => x && print({ ...x, name: path.basename(f) }), () => null)))))));
  }
  fail(rule, run, why) {
    run.why = why;
    this.end(run, 'failed');
    this.tell(`Your rule “${rule.name}” could not deal with “${run.shown?.name || path.basename(run.file) || rule.name}”: ${why}.`);
  }
  end(run, state) {
    run.state = state;
    this.store.changed();
  }

  /** Once more, for one that failed. */
  retry(id) {
    const run = this.store.runs.find((r) => r.id === id && ['failed', 'waiting'].includes(r.state)), rule = run && this.store.get(run.rule);
    if (!rule) throw new Error('The rule for that is no longer there.');
    return this.queue(async () => {
      if (run.back.length || run.plan) return this.carry(rule, run);
      const got = await this.reading.file(rule, run.file);
      run.values = got.values;
      run.plan = await this.work.plan(rule, run.file, got.values);
      run.shown = this.work.shown(run.plan);
      return this.carry(rule, run);
    });
  }

  /** @returns what to say about it */
  undo(id) {
    const run = id ? this.store.runs.find((r) => r.id === id) : this.store.runs.findLast((r) => r.state === 'done' || r.state === 'waiting');
    if (!run) return Promise.resolve('None of your rules has done anything that I could take back.');
    if (!run.back.length) return Promise.resolve('There is nothing to take back in that one.');
    return this.queue(async () => {
      const left = await this.work.undo(run);
      const { rule } = run, at = run.file && (await look(run.file));
      if (at) this.store.mark(print({ ...at, name: path.basename(run.file) }));
      run.why = left.join('; ');
      this.end(run, left.length ? 'partly' : 'undone');
      const name = run.shown?.name || this.store.get(rule)?.name || run.name;
      return left.length ? `I took back what I could for “${name}”, but ${left.join(', and ')}.` : `Done. “${name}” is as it was.`;
    });
  }

  /** After a start: a row that waited for its sheet is still to be written. */
  resume() {
    for (const run of this.store.runs) {
      const rule = this.store.get(run.rule);
      if (run.state === 'waiting' && rule && run.plan) this.queue(() => run.state === 'waiting' && this.carry(rule, run));
    }
  }

  /** What the model and the user hear of a test run. */
  told(rule, test) {
    const head = `“${rule.name}”: ${sentence(rule)}`;
    if (!test.examples.length) return `${head} ${test.why}, so the first one will be shown to you before I do it.`;
    const one = (x) => (x.problem ? `${x.name}: ${x.problem}` : [x.to && x.to !== x.name ? `${x.name} → ${x.to}` : x.name, x.folder && `into ${x.folder}`, ...x.rows.map((r) => `row in ${r.sheet}${r.there ? '' : ' (new)'}: ${r.cells.map((c) => c.value).join(', ')}`), ...x.others].filter(Boolean).join('; '));
    return `${head} Test run, nothing touched: ${test.examples.map(one).join(' | ')}`;
  }
}

/** Fields that only the model may find, for the note on the page. */
const reads = (rule) => [...new Set(rule.steps.flatMap((s) => templates(s).flatMap(fieldsIn)))].filter((f) => !HERE.has(f) && f !== 'date');

module.exports = { Rules, reads, MOST };
