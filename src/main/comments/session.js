'use strict';
// One document and what has been decided about its comments so far. Comments on the same sentence, and such as contradict
// each other, are one decision. Nothing is written before the copy.
const { local, clash } = require('./rules');
const { checked, packet, proposal, reply } = require('./sort');
const { apply } = require('./write');
const { fail } = require('./docx');

const ORDER = { question: 0, opinion: 1, large: 2, small: 3, done: 4, praise: 5 };
const meet = (a, b) => a.p === b.p && a.from < b.to && b.from < a.to;
/** Spans of one paragraph that touch become one. */
function merge(spans) {
  const out = [];
  for (const s of [...spans].sort((a, b) => a.p - b.p || a.from - b.from)) { const last = out.at(-1); if (last && last.p === s.p && s.from <= last.to) last.to = Math.max(last.to, s.to); else out.push({ ...s }); }
  return out;
}
const one = (list) => list.filter((x, i) => list.indexOf(x) === i);

class Session {
  /** @param doc { rows: [{ text }], threads, fixed } as ./docx.js and ./pdf.js give it  @param bytes only for Word, where a copy can be made */
  constructor(doc, { bytes = null, kind = 'docx' } = {}) {
    Object.assign(this, { doc, bytes, kind, style: '', sorted: false });
    this.settled = doc.threads.filter((t) => t.done);
    this.build([]);
  }
  build(opposed) {
    const open = this.doc.threads.filter((t) => !t.done), up = open.map((_, i) => i), top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
    for (let i = 0; i < open.length; i++) for (let k = i + 1; k < open.length; k++) if (open[i].spans.some((a) => open[k].spans.some((b) => meet(a, b)))) up[top(k)] = top(i);
    for (const [a, b] of opposed) { const [i, k] = [a, b].map((id) => open.findIndex((t) => t.id === id)); if (i >= 0 && k >= 0) up[top(Math.max(top(i), top(k)))] = Math.min(top(i), top(k)); }
    const groups = new Map();
    open.forEach((t, i) => { const g = top(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); });
    this.list = [...groups.values()].map((threads) => this.decision(threads));
  }
  decision(threads) {
    const spans = merge(threads.flatMap((t) => t.spans)), { rows } = this.doc, before = spans.map((s) => rows[s.p].text.slice(s.from, s.to));
    const d = { id: 'c' + threads[0].id, threads, spans, before, wide: threads.some((t) => t.wide) || before.join('').length > 2400, state: 'open', after: null, replies: {}, resolve: true, ask: '', clash: '', by: 'pc', versions: [] };
    const first = spans[0], row = first && rows[first.p];
    d.around = row ? [row.text.slice(Math.max(0, first.from - 160), first.from).replace(/^\S*\s/, first.from > 160 ? '…' : '$&'), row.text.slice(spans.at(-1).to, spans.at(-1).to + 120)].map((s) => s.trim()).filter(Boolean).join(' … ') : '';
    // What the words of a comment say by themselves needs no model.
    const read = threads.map((t) => {
      const near = t.place && first && spans.length === 1 && t.place[0].p === first.p && t.place[1].p === first.p ? { from: Math.max(0, t.place[0].at - first.from), to: Math.max(0, t.place[1].at - first.from) } : null;
      return { who: t.who, ...local(t, spans.length === 1 && !d.wide ? { text: before[0], near } : null) };
    });
    const afters = read.filter((r) => r.after !== undefined), kinds = read.map((r) => r.kind || 'large');
    d.clash = clash(threads, read);
    d.kind = d.clash ? 'opinion' : kinds.sort((a, b) => ORDER[a] - ORDER[b])[0];
    if (!read.every((r) => r.kind) && !d.clash) d.kind = threads.some((t) => /\?\s*$/.test(t.text) && !t.replies.length) ? 'question' : 'large';
    d.sure = read.every((r) => r.kind) && !d.clash;
    if (d.sure && afters.length) {
      // Two corrections to different words of one sentence go in together.
      let text = before[0];
      const all = one(afters.map((a) => a.after));
      if (all.length === 1) text = all[0]; else text = null;
      if (text === null) d.sure = false, d.kind = 'large'; else d.after = [text];
    }
    if (d.kind === 'question') d.ask = this.question(threads);
    this.words(d, d.sure ? this.short(d) : '');
    if (['question', 'opinion'].includes(d.kind)) d.resolve = false;
    if (d.after) d.versions = [d.after];
    return d;
  }
  question(threads) { const t = threads.find((x) => /\?\s*$/.test(x.text)) || threads[0]; return t.text.length > 160 ? 'What do you want to answer?' : t.text; }
  short(d) { return d.kind === 'small' || d.kind === 'large' ? (d.after?.join('') ? 'Changed, thanks.' : 'Taken out, thanks.') : ''; }
  words(d, text) { for (const t of d.threads) d.replies[t.id] = text; }

  packet(only, extra) { return packet(this.list, { style: this.style, only, extra }); }
  /** Takes in how the model sorted them. @returns how many it had something to say about */
  sort(answer) {
    const got = checked(answer, this.list);
    if (!got) return 0;
    const before = new Map(this.list.map((d) => [d.id, d]));
    for (const [id, g] of got.groups) {
      const d = before.get(id);
      if (d.state !== 'open' || d.by === 'me') continue;
      if (g.clash) d.clash = d.clash || g.clash;
      if (d.sure && d.kind === 'small' && !g.clash) { this.words(d, g.reply || d.replies[d.threads[0].id]); continue; }
      Object.assign(d, { kind: d.clash && g.kind !== 'done' ? 'opinion' : g.kind, ask: d.clash ? '' : g.ask, by: 'model' });
      if (d.sure && d.after) d.kind = g.kind === 'small' ? 'large' : d.kind; else { d.after = g.after; if (g.after) d.versions = [g.after]; }
      this.words(d, g.reply);
      d.resolve = !['question', 'opinion'].includes(d.kind);
    }
    // Two passages that cannot both have their way are one decision.
    const untouched = got.opposed.filter((p) => p.every((id) => before.get(id).state === 'open'));
    for (const [a, b] of untouched) {
      const x = this.list.find((d) => d.ids?.includes(a) || d.id === a), y = this.list.find((d) => d.ids?.includes(b) || d.id === b);
      if (!x || !y || x === y) continue;
      const d = this.decision([...x.threads, ...y.threads]);
      Object.assign(d, { kind: 'opinion', sure: false, by: 'model', clash: d.clash || `${one(d.threads.map((t) => t.who)).slice(0, 2).join(' and ')} want opposite things in two places.`, after: null, versions: [], resolve: false, ids: [...(x.ids || [x.id]), ...(y.ids || [y.id])], ask: '' });
      if (!x.wide && !y.wide && (x.after || y.after)) {
        const at = (s) => { for (const o of [x, y]) { const i = o.after ? o.spans.findIndex((v) => v.p === s.p && v.from === s.from && v.to === s.to) : -1; if (i >= 0) return o.after[i]; } return null; };
        d.after = d.spans.map((s, i) => at(s) ?? d.before[i]);
        d.versions = [d.after];
      }
      for (const o of [x, y]) for (const t of o.threads) d.replies[t.id] = o.replies[t.id];
      this.list = this.list.flatMap((o) => (o === x ? [d] : o === y ? [] : [o]));
    }
    this.sorted = true;
    return got.groups.size;
  }
  get(id) { return this.list.find((d) => d.id === id) || fail('That comment is no longer there. Open the document again.'); }
  /** Another version, or one that follows from an answer. */
  version(id, answer, said = '') {
    const d = this.get(id), p = proposal(d, answer?.after, said), text = reply({ ...d, after: p.after }, answer?.reply, said);
    if (!p.after && !text) return null;
    if (p.after) { d.after = p.after; d.versions.push(p.after); }
    if (text) this.words(d, text);
    d.by = 'model';
    return d;
  }
  /** @param how { after, replies, resolve, state } what is on the card */
  decide(id, { after, replies, resolve, state }) {
    const d = this.get(id);
    if (state === 'yes' && this.doc.fixed) fail(this.doc.fixed);
    if (after !== undefined) {
      if (after && (d.wide || after.length !== d.before.length)) fail('This passage is too long to be changed here. Change it in the document.');
      const now = after?.map((s) => String(s).slice(0, 6000).replace(/\s*\n\s*/g, ' ').trim()) || null;
      d.after = now && now.some((s, i) => s !== d.before[i]) ? now : null;
      d.by = 'me';
    }
    if (replies) for (const t of d.threads) if (typeof replies[t.id] === 'string') d.replies[t.id] = replies[t.id].trim().slice(0, 2000);
    if (resolve !== undefined) d.resolve = !!resolve;
    if (state) d.state = state;
    return d;
  }
  small() { return this.list.filter((d) => d.kind === 'small' && d.after && d.state === 'open' && !d.clash); }
  /** Says yes to the clear and small ones. @returns their ids, so that all of them can be taken back in one go */
  all(ids) { const list = this.small().filter((d) => !ids || ids.includes(d.id)); for (const d of list) d.state = 'yes'; return list.map((d) => d.id); }

  changes() {
    const yes = this.list.filter((d) => d.state === 'yes');
    return { edits: yes.flatMap((d) => (d.after || []).flatMap((text, i) => (text === d.before[i] ? [] : [{ ...d.spans[i], text }]))), replies: yes.flatMap((d) => d.threads.flatMap((t) => (d.replies[t.id] ? [{ id: t.id, text: d.replies[t.id] }] : []))), resolve: yes.flatMap((d) => (d.resolve ? d.threads.map((t) => t.id) : [])), count: yes.length };
  }
  /** @returns { bytes, changes, replies, resolved, open } */
  save({ author }) {
    if (!this.bytes) fail('I can’t write into this kind of file. The list and the answers stay on this page.');
    const { count, ...all } = this.changes();
    if (!count) fail('Nothing is decided yet. Say yes to a comment first.');
    return { ...apply(this.bytes, { ...all, author }), open: this.open() };
  }
  /** What is still open, in the order of the document. */
  open() { return this.list.filter((d) => d.state !== 'yes' && !['praise'].includes(d.kind)).map((d) => this.short1(d)); }
  short1(d) { const t = d.threads[0]; return { id: d.id, who: one(d.threads.map((x) => x.who)).join(' and '), text: t.text, kind: d.kind, skipped: d.state === 'skip' }; }
  view() {
    return { kind: this.kind, fixed: this.doc.fixed || '', sorted: this.sorted, title: this.doc.title || '', pages: this.doc.pages || 0,
      list: this.list.map((d) => ({ id: d.id, kind: d.kind, state: d.state, before: d.before, after: d.after, around: this.near(d), wide: d.wide, ask: d.ask, clash: d.clash, resolve: d.resolve, replies: d.replies, sure: d.sure, page: d.spans[0] ? this.doc.rows[d.spans[0].p].page : d.threads[0].page, versions: d.versions.length,
        threads: d.threads.map((t) => ({ id: t.id, who: t.who, date: t.date, text: t.text, words: t.words, gone: t.gone, replies: t.replies })) })),
      settled: this.settled.map((t) => ({ who: t.who, text: t.text })), small: this.small().map((d) => d.id) };
  }
  /** The text right before and after, for the eye. */
  near(d) {
    const a = d.spans[0], b = d.spans.at(-1), { rows } = this.doc;
    if (!a) return ['', ''];
    const lead = rows[a.p].text.slice(0, a.from).trim() || rows.slice(Math.max(0, a.p - 3), a.p).findLast((r) => r.text.trim())?.text || '', tail = rows[b.p].text.slice(b.to).trim() || rows.slice(b.p + 1, b.p + 4).find((r) => r.text.trim())?.text || '';
    return [lead.length > 220 ? '…' + lead.slice(-220).replace(/^\S*\s/, '') : lead, tail.length > 220 ? tail.slice(0, 220).replace(/\s\S*$/, '') + '…' : tail];
  }
}
module.exports = { Session, ORDER };
