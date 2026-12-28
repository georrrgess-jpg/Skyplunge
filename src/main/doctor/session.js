'use strict';
// One workbook under examination: findings, a map, what it does in a few words, where a number comes from, and the steps
// towards a repaired copy. It keeps nothing on the disk, and it lives in a thread of its own (./worker.js).
const path = require('node:path');
const { read } = require('./book');
const { Model } = require('./model');
const { Labels } = require('./labels');
const { Checks, KINDS, isSum, many, asNumber } = require('./checks');
const { weigh, plan, ends, rowsShown } = require('./weigh');
const { effect, fill, UNKNOWN, isErr } = require('./calc');
const { write } = require('./formula');
const { show, day } = require('./styles');
const { name, spans } = require('./refs');
const { copy, said } = require('./copy');
const story = require('./story');
const trace = require('./trace');
const { map } = require('./map');

const flat = (v, look, late) => (v === UNKNOWN ? 'not known' : show(v, look, { late }));

/** The number that somebody types: “$1,200”, “12,5”, “10%”, “(5)”. @returns [], or one number, or two where a mark can be either */
function readings(s) {
  if (/^[-+]?\d+(?:[.,]\d+)?e[-+]?\d{1,3}$/i.test(s)) return [Number(s.replace(',', '.'))].filter(Number.isFinite);
  const money = /[$€£¥]|\b(?:usd|eur|gbp|chf|euros?|dollars?|pounds?)\b/i.test(s), bare = s.replace(/\b(?:usd|eur|gbp|chf|euros?|dollars?|pounds?)\b/gi, '').trim().replace(/^([-+(]?)\s*([.,]\d)/, '$10$2').replace(/^\+/, ''), got = asNumber(bare);
  if (!got) return [];
  const three = /^[-(]?\s*(\d{1,3})[.,](\d{3})\s*[)%]?$/.exec(bare.replace(/[$€£¥\s]/g, ''));
  if (!three || three[1] === '0') return [got.v];
  // Money has no thousandths, so there it is a thousand.
  const sign = Math.sign(got.v) || 1, part = /%/.test(bare) ? 100 : 1, whole = (sign * Number(three[1] + three[2])) / part;
  return money ? [whole] : [whole, (sign * Number(`${three[1]}.${three[2]}`)) / part];
}

class Session {
  constructor(bytes, kind, { links = null, file = '' } = {}) {
    Object.assign(this, { bytes, kind, file, accepted: [], model: new Model(read(bytes, kind)) });
    fill(this.model);
    this.labels = new Labels(this.model);
    if (links) this.examine(links);
  }
  /** The other files that this one takes numbers from; the caller looks whether they are there. */
  links() { return this.model.links.map((l) => l.target); }
  /** @param links [{ state: 'here' | 'gone' | 'unknown', name }] in the order of links() */
  examine(links = []) {
    const checks = new Checks(this.model, { links });
    this.linkStates = links;
    this.labels = checks.labels;
    this.found = weigh(this.model, this.labels, checks.run().filter((f) => f.cells.length));
    for (const f of this.found) f.options = f.options.filter((o) => o.edits.every((e) => !e.cell.array && !e.cell.spills && !e.cell.fixed)); // a formula that fills several cells is not taken apart
    this.notes = checks.notes;
    return this.report();
  }
  get late() { return this.model.late; }
  shown(cell) { return flat(cell.v, cell.look, this.late); }

  view(f) {
    const model = this.model, top = f.top, at = (c) => this.labels.at(c, f.n);
    const effect1 = top ? `${this.labels.of(top.c) || 'The result'} (${at(top.c)}) ${isErr(top.was) || top.was === null ? 'shows' : 'is'} ${flat(top.was ?? 0, top.c.look, this.late)} and would be ${flat(top.now, top.c.look, this.late)}.`
      : f.share && f.change ? `They make up ${flat(f.change, f.share.look, this.late)} in ${at(f.share)}${this.labels.of(f.share) ? ` (${this.labels.of(f.share)})` : ''}.` : f.change === 0 && f.options.some((o) => o.edits.length) ? 'It makes no difference to the results right now.' : '';
    return {
      id: f.id, kind: f.kind, n: f.n, sheet: model.sheets[f.n].name, title: f.title, label: f.label || '', where: spans(f.cells.map((c) => [c.r, c.c])), first: [f.cells[0].r, f.cells[0].c], what: f.what, effect: effect1, level: f.level, count: f.count, more: f.more,
      hangs: f.count ? `${many(f.count, 'cell')}${f.more ? ' or more' : ''} build${f.count === 1 ? 's' : ''} on ${f.cells.length > 1 ? 'them' : 'it'}` : '', change: f.change ? { by: f.change, words: flat(f.change, (top?.c || f.share || f.near?.[0] || f.cells[0]).look, this.late), money: !!f.money } : null,
      has: f.shows?.has || '', neighbor: f.shows?.neighbor || '', options: f.options.map(({ id, label }) => ({ id, label })), why: f.why || '', done: this.accepted.some((a) => a.id === f.id),
    };
  }
  report() {
    const { model } = this, formulas = model.formulaCells.length, cells = model.sheets.reduce((n, s) => n + s.cells.size, 0);
    return {
      file: path.basename(this.file), kind: this.kind, canFix: this.kind !== 'csv' && this.kind !== 'tsv',
      sheets: model.sheets.map((s, n) => ({ n, name: s.name, hidden: s.hidden, rows: s.h, columns: s.w, formulas: model.formulaCells.filter((c) => c.n === n).length, findings: this.found.filter((f) => f.n === n).length, chart: s.kind !== 'worksheet' })),
      counts: { cells, formulas, sheets: model.sheets.length, names: model.names.size }, findings: this.found.slice(0, 200).map((f) => this.view(f)), rest: Math.max(0, this.found.length - 200), ...this.checked(),
    };
  }
  /** What was looked at and what was not. That it is all right is never said. */
  checked() {
    const { model } = this, n = (k) => this.found.filter((f) => f.kind === k).length, not = [...this.notes], links = this.linkStates || [], csv = !model.formulaCells.length && this.kind !== 'xlsx' && this.kind !== 'xlsm';
    const rows = Object.keys(KINDS).filter((k) => !csv || ['text', 'units', 'dates'].includes(k)).map((k) => ({ kind: k, name: KINDS[k], found: n(k) }));
    if (csv) not.push('A list as text has no formulas and no formats, so I only looked at the entries.');
    if (model.unread) not.push(`${many(model.unread, 'formula')} ${model.unread > 1 ? 'are' : 'is'} written in a way that I can’t read.`);
    const loose = model.formulaCells.filter((c) => model.reads(c).some((p) => p.loose)).length, unknown = model.formulaCells.filter((c) => model.reads(c).some((p) => p.unknown)).length;
    if (loose) not.push(`${many(loose, 'formula')} ${loose > 1 ? 'pick their' : 'picks its'} cells only while calculating (INDIRECT, OFFSET). I can’t follow those.`);
    if (unknown) not.push(`${many(unknown, 'formula')} ${unknown > 1 ? 'use names' : 'uses a name'} that I can’t resolve.`);
    const away = links.filter((l) => l.state === 'unknown');
    if (away.length) not.push(`I did not look for ${many(away.length, 'linked file')} on the network or the web.`);
    if (model.manual) not.push('The file is set to calculate only when asked, so its results may be older than its numbers.');
    if (model.made || model.empty) not.push(`${many(model.empty, 'formula')} ${model.empty > 1 ? 'were' : 'was'} saved without a result. I worked out what I could.`);
    const charts = model.sheets.filter((s) => s.kind !== 'worksheet').length;
    if (charts) not.push(`${many(charts, 'chart sheet')} ${charts > 1 ? 'were' : 'was'} left out.`);
    not.push('Whether the numbers that were typed in are right, and whether the plan behind the sheet makes sense, only you can tell.');
    return { checked: rows, not };
  }
  finding(id) { const f = this.found.find((x) => x.id === Number(id)); if (!f) throw said('That finding is not there any more.'); return f; }

  map(n, id) { return map(this, Number(n), id ? this.finding(id) : null); }
  explain(n) { return story.explain(this, n === undefined || n === null ? null : Number(n)); }
  why(n, where) { return trace.why(this, Number(n), where); }
  find(words) { return trace.find(this, words); }

  // --- repairing ---------------------------------------------------------------------------------------
  /** The totals that somebody looks at first: those with a name, and those that this change reaches. */
  totals(reached = []) {
    const { model } = this, all = this.keys ||= ends(model, this.labels, model.formulaCells).slice(0, 6), more = ends(model, this.labels, reached).filter((c) => !all.includes(c)).slice(0, 4);
    return [...reached.length ? all.filter((c) => reached.includes(c)) : all, ...more, ...(reached.length ? all.filter((c) => !reached.includes(c)) : [])].slice(0, 6);
  }
  state(list) {
    const edits = new Map(), shows = [], shown = new Set();
    for (const { option } of list) {
      for (const e of option.edits) edits.set(e.cell, { ...(e.tree ? { tree: e.tree } : { v: e.v ?? null }), ...(e.day && { day: true, s: this.dateLook(e.cell) }) });
      if (option.show) { shows.push(option.show); for (const k of rowsShown(option) || []) shown.add(k); }
    }
    const more = shown.size ? this.model.formulaCells.filter((c) => c.tree?.k === 'fn' && ['SUBTOTAL', 'AGGREGATE'].includes(c.tree.name)) : [];
    return { edits, shows, values: effect(this.model, edits, { shown, more }) };
  }
  dateLook(cell) { for (let i = 1; i < 60; i++) for (const s of [-1, 1]) { const c = this.model.cell(cell.n, cell.r + s * i, cell.c); if (c?.look.kind === 'date' && typeof c.v === 'number') return c.s; } return undefined; }
  /** One finding, before and after. @param own { v } what the user types himself */
  step(id, option, own) {
    const f = this.finding(id), list = this.accepted.filter((a) => a.id !== f.id), pick = own ? this.typed(f, own) : f.options.find((o) => o.id === option) || f.options[0];
    if (!pick) return { finding: this.view(f), options: [], totals: [], cells: [], clash: false };
    const clash = pick.edits.some((e) => list.some((a) => a.option.edits.some((x) => x.cell === e.cell)));
    const was = this.state(list), now = this.state([...list, { id: f.id, option: pick }]), before = (c) => (was.values.has(c) ? was.values.get(c).now : c.v), after = (c) => (now.values.has(c) ? now.values.get(c).now : c.v);
    const reached = [...now.values.keys()].filter((c) => c.f !== undefined || f.cells.includes(c));
    const row = (c) => { const a = before(c), b = after(c); return { at: this.labels.at(c, f.n), n: c.n, name: this.labels.of(c) || this.labels.at(c), before: flat(a, c.look, this.late), after: flat(b, c.look, this.late), same: a !== UNKNOWN && b !== UNKNOWN && (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a)) : flat(a, c.look) === flat(b, c.look)), by: typeof a === 'number' && typeof b === 'number' ? flat(b - a, c.look, this.late) : '' }; };
    return {
      finding: this.view(f), option: pick.id, ...(pick.readings && { readings: pick.readings, as: pick.as }), options: f.options.map(({ id: i, label }) => ({ id: i, label })), clash,
      totals: this.totals(reached).map(row),
      cells: pick.edits.slice(0, 40).map((e) => ({ at: this.labels.at(e.cell, f.n), before: this.content(e.cell), after: e.tree ? `=${write(e.tree)}` : e.day ? day(e.v, this.late) : flat(e.v, e.cell.look, this.late), value: flat(after(e.cell), e.day ? { kind: 'date' } : e.cell.look, this.late) })), rest: Math.max(0, pick.edits.length - 40), show: pick.show ? pick.label : '',
      reached: reached.filter((c) => !pick.edits.some((e) => e.cell === c)).length, unknown: [...now.values.values()].filter((v) => v.now === UNKNOWN).length,
    };
  }
  /** @param own { v, as } `as` which of the two readings is meant, when “1.234” has two */
  typed(f, own) {
    const s = String(own.v ?? '').trim();
    if (!s) throw said('Type a value first.');
    if (s.startsWith('=')) { let tree; try { tree = require('./formula').parse(s); } catch { throw said('I can’t read that formula.'); } return { id: 'own', label: 'Your own', edits: [{ cell: f.cells[0], tree }] }; }
    const ways = readings(s), as = ways[own.as] ? Number(own.as) : 0;
    return { id: 'own', label: 'Your own', edits: [{ cell: f.cells[0], v: ways.length ? ways[as] : s }], ...(ways.length > 1 && { as, readings: ways.map((v) => `Read “${s}” as ${v}${Number.isInteger(v) ? '' : `, which is between ${Math.floor(v)} and ${Math.ceil(v)}`}`) }) };
  }
  content(cell) { return cell.f !== undefined ? `=${cell.f}` : typeof cell.v === 'string' ? `“${cell.v}”` : this.shown(cell); }
  accept(id, option, own) {
    const f = this.finding(id), pick = own ? this.typed(f, own) : f.options.find((o) => o.id === option) || f.options[0];
    if (!this.report().canFix) throw said('A list as text has no place for marks. Save it as .xlsx first.');
    if (!pick) throw said('There is nothing to put in for this one. It needs your own value.');
    const rest = this.accepted.filter((a) => a.id !== f.id);
    if (pick.edits.some((e) => rest.some((a) => a.option.edits.some((x) => x.cell === e.cell)))) throw said('Another change already touches this cell. Save the copy, then check the copy again.');
    // A change that would bite its own tail is not made.
    this.accepted = [...rest, { id: f.id, option: pick }];
    return this.progress();
  }
  undo(id) { this.accepted = this.accepted.filter((a) => a.id !== Number(id)); return this.progress(); }
  progress() {
    const s = this.state(this.accepted), cells = this.totals([...s.values.keys()].filter((c) => c.f !== undefined));
    return { done: this.accepted.map((a) => a.id), cells: s.edits.size, totals: cells.map((c) => ({ at: this.labels.at(c, -1), name: this.labels.of(c) || this.labels.at(c), before: this.shown(c), after: flat(s.values.has(c) ? s.values.get(c).now : c.v, c.look, this.late), same: !s.values.has(c) || s.values.get(c).now === c.v })) };
  }
  /** The changed copy. Nothing is written here; the caller asks where it should go. */
  save() {
    if (!this.accepted.length) throw said('There are no changes to save yet.');
    const s = this.state(this.accepted), log = [], values = new Map([...s.values].filter(([c]) => c.f !== undefined && !(s.edits.has(c) && !s.edits.get(c).tree)));
    // A result that stays the same keeps its text in the file.
    for (const [c, v] of [...values]) if (!s.edits.has(c) && v.now !== UNKNOWN && v.now === c.v) values.delete(c);
    for (const { id, option } of this.accepted) {
      const f = this.finding(id), why = `${f.title}. ${option.label}.`;
      for (const e of option.edits) log.push([this.model.sheets[e.cell.n].name, name(e.cell.r, e.cell.c), this.content(e.cell), e.tree ? `=${write(e.tree)}` : e.day ? day(e.v, this.late) : flat(e.v, e.cell.look, this.late), why]);
      if (option.show) log.push([this.model.sheets[option.show.n].name, option.show.lines ? '' : 'the sheet', 'hidden', 'shown', why]);
    }
    const { bytes, title } = copy(this.bytes, this.model, { edits: s.edits, values, shows: s.shows, log });
    return { bytes, title, cells: s.edits.size, findings: this.accepted.length, left: this.found.length - this.accepted.length };
  }
}
module.exports = { Session, isSum, readings };
