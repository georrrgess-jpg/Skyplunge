'use strict';
// "As last time": which label of a source went into which field of a target. It holds labels, headings and an order, and no
// value of any paper; only a word such as a category that they have set by hand twice. Encrypted, at most 100, each to be deleted.
//   new Ways(record) with record = { read() -> {}, put(value), drop?(…) }, see daily/common.record
//   find(source, target) -> Way | null, learn(plan) -> Way | null, list(), rename(id, name), drop(id) -> the way for "Undo", back(way), clear()
//   unsaid: off-record.js, whether nothing may be written down now; then a way is used until he is closed and never gets into the file
//   off: true when nothing can be kept here, as this PC cannot encrypt it
const { createHash, randomUUID } = require('node:crypto');
const { labelsOf, isPrivate } = require('./values');
const { fold, core, vendorKey } = require('./labels');
const { infoOf } = require('./match');
const Plan = require('./plan');
const { shortName } = require('../rules/papers');

const MOST = 100, SHARE = 2 / 3;
// Kinds that may become a fixed word. A name, a number or a date belongs to one paper.
const FREE = new Set(['text']);
const plainly = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const mark = (value) => createHash('sha256').update(value.toLowerCase()).digest('hex').slice(0, 16);

/** The labels of a source without figures, and nothing that could be a value: a label holds words only. */
const labelled = (source) => labelsOf(source).map(core).filter((l) => l && !/\d/.test(l) && l.length <= 48);
const targetKey = (target) => String(target.key || `${target.kind}|${fold(target.name || '')}`);

class Ways {
  constructor(record, { now = Date.now, unsaid = () => false } = {}) {
    Object.assign(this, { record, now, unsaid, off: false, all: [], loose: new Map() }); // loose: id -> the way as it was in the file before, or null
    try {
      const { ways } = record?.read?.() || {};
      if (Array.isArray(ways)) this.all = ways.filter((w) => w && typeof w.id === 'string' && w.to?.key && w.pairs).slice(0, MOST);
    } catch { this.all = []; } // it was encrypted for another account, or is hurt: he learns anew
  }

  save() {
    if (!this.record) return;
    try {
      this.record.put({ ways: this.all.map((w) => (this.loose.has(w.id) ? this.loose.get(w.id) : w)).filter(Boolean) });
      this.off = false;
    } catch (e) {
      this.off = true;
      console.error('Carry over keeps no ways:', e.message);
    }
  }

  /** Who made the paper out, or which site it is. */
  whoOf(plan) {
    const p = Plan.inner(plan), v = p?.rows.values().next().value?.values.find((x) => x.role === 'vendor' && x.value);
    return v && !isPrivate(v.value) ? shortName(v.value).slice(0, 60) : '';
  }

  /** @param who the sender, where it is known; a way of another sender is no way for this one unless the labels are the same */
  find(source, target, { who = '' } = {}) {
    const key = targetKey(target), labels = new Set(labelled(source)), mine = this.all.filter((w) => w.to.key === key);
    const fits = mine.map((w) => {
      const there = w.from.labels.filter((l) => labels.has(l)).length, share = w.from.labels.length ? there / w.from.labels.length : 0, same = !!who && !!w.from.who && vendorKey(who) === vendorKey(w.from.who);
      return { w, share, same, ok: share >= SHARE && (same || !w.from.who || !who || share === 1) };
    }).filter((x) => x.ok).sort((a, b) => Number(b.same) - Number(a.same) || b.share - a.share || b.w.used - a.w.used);
    const [best] = fits;
    if (!best) return null;
    // Of another sender he takes over which goes where, and nothing that is this one's alone.
    const way = structuredClone(best.w);
    if (!best.same && best.w.from.who) Object.assign(way, { fixed: {}, order: '' });
    // What was learned belongs to a heading: a column that has moved keeps it, and one that is gone or has another heading loses it.
    const head = (f) => core(fold(f.label)), now = {};
    for (const [k, h] of Object.entries(way.heads || {})) now[k] = (target.fields.find((f) => f.key === k && head(f) === h) || target.fields.find((f) => head(f) === h))?.key;
    for (const part of ['pairs', 'fixed', 'heads']) way[part] = Object.fromEntries(Object.entries(way[part] || {}).filter(([k]) => now[k]).map(([k, v]) => [now[k], v]));
    return Object.keys(way.pairs).length || Object.keys(way.fixed).length ? way : null;
  }

  learn(plan) {
    const p = Plan.inner(plan), row = plan.rows.find((r) => r.on), own = row && p?.rows.get(row.id);
    if (!own || !plan.result?.rows.some((r) => r.ok)) return null;
    const key = targetKey(p.target), who = this.whoOf(plan), labels = labelled(p.source);
    const aside = this.unsaid();
    let way = this.all.find((w) => w.to.key === key && w.from.what === plan.source.what && (vendorKey(w.from.who || '') === vendorKey(who)) && (!w.from.labels.length || !labels.length || w.from.labels.filter((l) => labels.includes(l)).length / w.from.labels.length >= SHARE));
    if (way && aside && !this.loose.has(way.id)) this.loose.set(way.id, structuredClone(way));
    if (!way) {
      way = { id: randomUUID(), name: '', from: { what: plan.source.what, labels: [], who }, to: { kind: p.target.kind, key, name: plainly(p.target.name).slice(0, 80) }, pairs: {}, fixed: {}, order: '', used: 0, at: 0, heads: {}, titles: {}, says: {}, votes: {}, once: {} };
      way.name = `${who || plan.source.what || 'This kind'} → ${way.to.name}`.replace(/^\p{Ll}/u, (c) => c.toUpperCase()).slice(0, 80);
      this.all.unshift(way);
      if (aside) this.loose.set(way.id, null);
    }
    way.from.labels = labels.slice(0, 60);
    for (const cell of row.cells) {
      const field = p.target.fields.find((f) => f.key === cell.key), { label } = cell;
      if (!field || cell.state === 'yours' || field.formula) continue;
      way.heads[cell.key] = core(fold(label));
      way.titles[cell.key] = plainly(label).slice(0, 60);
      if (cell.by === 'you' && !cell.from && FREE.has(cell.type) && cell.value && !['person', 'vendor', 'customer', 'address', 'title', 'item', 'note'].includes(infoOf(label).role) && !/\d{3}/.test(cell.value) && cell.value.length <= 60 && !isPrivate(cell.value)) {
        // The first time only a mark of it is kept, by which the second time is known.
        const m = mark(cell.value);
        if (way.once[cell.key] === m || way.fixed[cell.key]) way.fixed[cell.key] = cell.value;
        way.once[cell.key] = m;
        continue;
      }
      if (way.fixed[cell.key] && cell.by === 'you') delete way.fixed[cell.key];
      const v = cell.from && own.values.find((x) => (x.value === cell.value || x.options.includes(cell.value)) && x.from.quote === cell.from.quote), said = v && (core(fold(v.label)) || (v.role ? `@${v.role}` : ''));
      if (!said || /\d{3}/.test(said)) continue;
      const votes = (way.votes[cell.key] ||= {});
      votes[said] = Math.min(20, (votes[said] || 0) + (cell.by === 'you' ? 2 : 1));
      const was = way.pairs[cell.key];
      [way.pairs[cell.key]] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
      if (way.pairs[cell.key] !== was || !way.says[cell.key]) way.says[cell.key] = said.startsWith('@') || way.pairs[cell.key] !== said ? '' : plainly(v.label).slice(0, 60);
    }
    if (p.order) way.order = p.order;
    if (!Object.keys(way.pairs).length && !Object.keys(way.fixed).length) {
      this.all = this.all.filter((w) => w !== way);
      return null;
    }
    way.used += 1;
    way.at = this.now();
    this.all.sort((a, b) => b.at - a.at);
    this.all.splice(MOST);
    if (!aside) this.save();
    return structuredClone(way);
  }

  list() {
    const plain = (l) => (l.startsWith('@') ? { vendor: 'the sender', date: 'its date', customer: 'the customer', number: 'its number', mail: 'the mail address', phone: 'the phone number' }[l.slice(1)] || l.slice(1) : l);
    return this.all.map((w) => ({ id: w.id, name: w.name, from: [w.from.what, w.from.who].filter(Boolean).join(' from ') || 'any source', to: w.to.name, used: w.used, at: w.at, order: w.order, fields: [...Object.entries(w.pairs).map(([k, l]) => [w.says?.[k] || plain(l), w.titles?.[k] || k]), ...Object.entries(w.fixed).map(([k, v]) => [`always “${v}”`, w.titles?.[k] || k])] }));
  }
  get(id) { return this.all.find((w) => w.id === id) || null; }
  rename(id, name) {
    const w = this.get(id), text = plainly(name).slice(0, 80);
    if (!w || !text || isPrivate(text)) return false;
    w.name = text;
    this.save();
    return true;
  }
  drop(id) {
    const w = this.get(id);
    if (!w) return null;
    this.all = this.all.filter((x) => x !== w);
    this.save();
    return w;
  }
  back(way) {
    if (!way || this.get(way.id)) return false;
    this.all = [way, ...this.all].sort((a, b) => b.at - a.at).slice(0, MOST);
    this.save();
    return true;
  }
  clear() { this.all = []; this.save(); }
}

module.exports = { Ways, targetKey };
