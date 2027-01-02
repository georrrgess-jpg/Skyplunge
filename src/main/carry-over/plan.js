'use strict';
// The plan of one carry: which value goes where, row by row, and what they change about it before the yes. Every function
// gives back a new plan and leaves the old one as it was.
//   make(source, found, target, { way, now, only, blank }) -> Plan      found: what values.find gave; blank: with a row even if nothing fits
//   bare(plan) -> whether nothing at all fits
//   change(plan, change) -> { plan, changed, said }              change as follow.js gives it. `id` names the row where there are several;
//                                                                `n` of a pick counts from 1, as on the card. said: what came of it; only a usual word of its column is named
//   card(plan, { stage }) -> Card                                the only thing that leaves the main process
//   open(plan) -> the cells that a yes would leave empty, though the paper has something for them
//   counts(plan) -> { rows, cells, sure, doubt, empty, yours, twins }      of the rows that are on
//   rowsToWrite(plan) -> [{ id, how, at, cells: [{ key, typed, put, value }] }]
//   again(plan, target) -> Plan                                  the same source against a target that has changed; what they had set by hand stays set
//   moves(fields, fields) -> null | Map                          which column is where now; carriedOn, keyed, wayOn: what was said about them goes along
//   written(plan, result) -> Plan                                after writing: where the rows went and what did not arrive
//   moved(result, taken) -> result              the row numbers after some were taken out again
//   inner(plan) -> { source, found, target, way, changes }       what stays private; put(plan, id, cells, asked) for ask.js
const { match, empty, infoOf, usual } = require('./match');
const { check } = require('./check');
const { shape, back, same, showDate } = require('./shape');
const { fold, roleOf } = require('./labels');
const { readAmount } = require('./numbers');
const { isPrivate } = require('./values');
const dates = require('./dates');
const { LIMITS } = require('./types');
const { shortName } = require('../rules/papers');
const Paper = require('./paper');

const hidden = new WeakMap(); // plan -> { source, found, target, way, now, only, rows: Map(id -> { base, values, how }), changes }
const inner = (plan) => hidden.get(plan) || null;
let count = 0;
const NOTHING = { form: {}, choices: [] };
const fieldOf = (p, key) => p.target.fields.find((f) => f.key === key) || NOTHING;

/** What the checks say against a cell takes its certainty away; what the user has set himself stays his. */
const judged = (base, against) => base.map((c) => (against[c.key] && c.state === 'sure' && c.by !== 'you' ? { ...c, state: 'doubt', why: against[c.key].slice(0, 90) } : c));

function nameOfRow(cells, values, source) {
  const pick = (...roles) => { for (const r of roles) { const c = cells.find((x) => x.value && infoOf(x.label).role === r); if (c) return c.show; const v = values.find((x) => x.role === r && x.value); if (v) return v.value; } return ''; };
  const who = shortName(pick('vendor')) || pick('title', 'person', 'customer') || [pick('first'), pick('last')].filter(Boolean).join(' ') || pick('mail', 'item'), what = pick('vendor') ? pick('total') : pick('title') ? cells.find((c) => c.type === 'date' && c.value)?.show || '' : '';
  return ([who, what].filter(Boolean).join(', ') || cells.find((c) => c.value)?.show || source.name || '').slice(0, 80);
}

const rowed = (at) => (/^\d+$/.test(String(at)) ? `row ${at}` : '');
/** What kind of paper it is, where the target is made for others: a quotation among invoices is said, and never goes in unseen. */
const oddly = (p) => (p.found.sort && !Paper.wantedAs(p.found.sort, p.target) ? Paper.says(p.found.sort) : null);
const TURNED = new Set(['total', 'net', 'tax', 'sub', 'sum', 'open', 'paid', 'shipping', 'tip']);
/** Money back is written with a minus, as it lowers what was spent. The paper itself prints it without one. */
const turn = (v) => (v.type !== 'amount' || !TURNED.has(v.role) ? v : { ...v, turned: true, value: v.value && Number(v.value) > 0 ? `-${v.value}` : v.value, options: v.options.map((o) => (Number(o) > 0 ? `-${o}` : o)), doubt: v.doubt || (Number(v.value) > 0 ? Paper.says('credit').why : '') });
/** The rows as they are shown, out of what is known and what they have changed. */
function build(p, more = {}) {
  const odd = oddly(p), rows = [...p.rows].map(([id, r]) => {
    const { notes, twin, against } = check({ cells: r.base }, r.values, p.target, { now: p.now }), sum = odd && p.found.sort !== 'credit' && (r.base.find((c) => infoOf(c.label).role === 'total' && c.value) || r.base.find((c) => infoOf(c.label).role === 'number' && c.value) || r.base.find((c) => c.value)), known = twin && p.target.known.find((k) => k.at === twin.at), update = r.how === 'update' && twin;
    if (sum) against[sum.key] ||= odd.why;
    if (odd) notes.push({ kind: 'paper', text: r.plus ? 'This is money back, and you wanted it without a minus.' : odd.note });
    let cells = judged(r.base, against);
    if (update) cells = cells.map((c) => { const was = known?.cells[c.key] || ''; return c.value && was && !same(was, c.value, c.type) ? { ...c, was } : c; });
    if (p.held && cells.some((c) => c.state === 'yours')) notes.push({ kind: 'held', text: 'Private numbers stay in the document. Those boxes are yours.' });
    if (twin) notes.unshift({ kind: 'twin', text: twin.text || (twin.same ? `It is there already${rowed(twin.at) && `, in ${rowed(twin.at)}`}.` : `${rowed(twin.at) ? `Row ${twin.at}` : 'One there'} looks like the same entry, with other values.`) });
    return { id, name: nameOfRow(cells, r.values, p.source), on: r.on ?? !(twin && !r.how), cells, notes, twin, how: update ? 'update' : 'add', at: update ? twin.at : r.at || '' };
  });
  const s = p.source, plan = {
    id: p.id, at: p.now, state: 'ready',
    source: { kind: s.kind, name: s.name || '', what: p.found.what || s.what || '', scanned: !!s.scanned, cut: s.cut || '', held: p.held, sort: p.found.sort || '', parts: p.found.parts || 0 },
    target: { kind: p.target.kind, name: p.target.name || '', place: p.target.place || '', note: p.target.note || '', many: !!p.target.many },
    rows, way: p.way ? { id: p.way.id, name: p.way.name } : null, asked: p.asked, result: null, ...more,
  };
  if (!more.state) plan.state = rows.some((r) => r.on && r.cells.some((c) => c.state === 'doubt')) || rows.some((r) => r.twin && !p.rows.get(r.id).how) ? 'look' : 'ready';
  hidden.set(plan, p);
  return plan;
}

const wanted = (label, only) => { const f = fold(label), role = roleOf(label).role; return only.some((o) => { const g = fold(o); return g === f || (role && roleOf(o).role === role) || (g.length > 3 && ` ${f} `.includes(` ${g} `)); }); };

function make(source, found, target, { way = null, now = Date.now(), only = [], id = '', blank = false } = {}) {
  const back = found.sort === 'credit' && !Paper.wantedAs('credit', target), rows = new Map(), one = target.many === false ? 1 : LIMITS.rows;
  // `blank`: a paper without any label that he knows still gets its row, so that the one small question can be asked about it.
  for (const values of (blank && !found.rows.length ? [[]] : found.rows).slice(0, one)) {
    let read = back ? values.map(turn) : values;
    // The order of the dates was settled for this sender once.
    if (way?.order) read = read.map((v) => { const got = v.type === 'date' && v.options.length ? dates.readings(v.raw, { order: way.order }) : null; return got?.value ? { ...v, value: got.value, options: [], proof: [...v.proof, 'order'], doubt: v.doubt === dates.TWO ? '' : v.doubt } : v; });
    let base = match(read, target, { way, row: rows.size });
    if (only.length && base.some((c) => wanted(c.label, only))) base = base.map((c) => (c.state === 'yours' || wanted(c.label, only) ? c : empty(fieldOf({ target }, c.key), { label: c.label, type: c.type, by: 'you' })));
    if ((blank && found.rows.length <= 1) || base.some((c) => c.value || c.options.length)) rows.set(`r${rows.size + 1}`, { base, values: read });
  }
  return build({ id: id || `carry-${now.toString(36)}-${++count}`, source, found, target, way, now, only, blank, rows, changes: [], held: Math.max(source.held || 0, found.held || 0), asked: { lines: 0, fields: 0, usd: 0 } });
}

const copy = (p) => ({ ...p, rows: new Map([...p.rows].map(([id, r]) => [id, { ...r, base: r.base.map((c) => ({ ...c })) }])), changes: [...p.changes] });

/** Reads what they said or typed as what the box holds. @returns { value, options, why } or { no: the reason } */
function readAs(text, field, cell, now) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 500), type = field.type || 'text', { form = {} } = field;
  if (!s) return { value: '' };
  if (isPrivate(s) && !/^\d+$/.test(s)) return { no: 'Private numbers are yours to fill in.' };
  if (type === 'date') {
    const got = dates.spoken(s, { near: cell.value || cell.options[0]?.value || new Date(now).toISOString().slice(0, 10), order: form.order || '', today: new Date(now).toISOString().slice(0, 10) });
    return got.value || got.options.length ? got : { no: 'That is no date that I can read.' };
  }
  if (type === 'time') {
    const [t] = dates.times(s), hour = /^(\d\d?)$/.exec(s);
    return t ? { value: t.value } : hour && Number(hour[1]) < 24 ? { value: `${hour[1].padStart(2, '0')}:00` } : { no: 'That is no time that I can read.' };
  }
  if (type === 'amount' || type === 'number') {
    const got = readAmount(s, { dec: form.dec || '', plain: type === 'number' });
    // Typed into a box whose sign is known, there is one reading.
    return got.value || got.options.length ? { value: got.value || got.options[0], currency: got.currency } : { no: 'That is no number.' };
  }
  if (type === 'mail') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? { value: s.toLowerCase() } : { no: 'That is no mail address.' };
  return { value: s };
}

/** So they hear which box it went into: a word that was misheard is noticed before the yes. Figures, dates and names are
 *  not said aloud, as others may listen; a word that stands in the column all the time tells nobody anything. */
const now = (c, f) => (c.type === 'text' && c.show && f?.choices?.includes(c.show) ? `${c.label} is ${c.show} now.` : `${c.label} is changed.`);
function change(plan, what) {
  const old = inner(plan), none = (said = '') => ({ plan, changed: false, said });
  if (!old || !what || !['look', 'ready'].includes(plan.state)) return none();
  const p = copy(old), ids = [...p.rows.keys()], id = what.id && p.rows.has(what.id) ? what.id : ids.length === 1 || !what.key ? ids[0] : ids.find((i) => plan.rows.find((r) => r.id === i)?.on && p.rows.get(i).base.some((c) => c.key === what.key)) || ids[0], row = p.rows.get(id);
  if (!row || (what.id && !p.rows.has(what.id))) return none();
  const at = (key) => row.base.findIndex((c) => c.key === key), i = what.key ? at(what.key) : -1, cell = row.base[i], field = cell && fieldOf(p, cell.key);
  const done = (said) => { p.changes.push(what); return { plan: build(p), changed: true, said }; };
  const set = (k, value, more = {}) => {
    const c = row.base[k], f = { form: {}, choices: [], ...fieldOf(p, c.key), type: c.type }, type = c.type;
    if (type === 'text') value = f.choices.find((x) => x.toLowerCase() === value.toLowerCase()) || value; // in the spelling of the column
    const { show, put } = shape({ type, value, currency: more.currency || '' }, f);
    row.base[k] = { ...c, state: value ? 'sure' : 'empty', value, show, put, options: [], why: '', by: 'you', from: more.from === undefined ? null : more.from, was: c.was, ...(more.over !== undefined && { over: more.over }) };
  };
  const his = () => (cell.state === 'yours' ? none(cell.why) : field.formula ? none('The sheet works this out by itself.') : null);
  switch (what.act) {
    case 'set': {
      if (!cell) return none();
      const no = his();
      if (no) return no;
      const got = readAs(what.text, { ...field, type: cell.type }, cell, p.now);
      if (got.no) return none(got.no);
      if (got.options?.length > 1) {
        row.base[i] = { ...cell, state: 'doubt', value: '', show: '', put: '', by: 'you', from: null, why: got.why || 'It can be read in more than one way.', options: got.options.map((value) => ({ value, show: shape({ type: cell.type, value }, field).show, from: null })) };
        return done('That can be read in two ways.');
      }
      set(i, got.value, { currency: got.currency, over: cell.was ? true : undefined });
      return done(got.value ? now(row.base[i], field) : `“${cell.label}” stays empty.`);
    }
    case 'pick': {
      const option = cell?.options[what.n - 1];
      if (!option) return none();
      const other = cell.options.length === 2 && cell.type === 'date' && orderOf(cell, option.value);
      set(i, option.value, { from: option.from });
      // One paper writes all of its dates in one order.
      if (other) order(p, other);
      return done(now(row.base[i], field));
    }
    case 'order': return order(p, what.order) ? done(what.order === 'dmy' ? 'Day first.' : 'Month first.') : none('No date here can be read in two ways.');
    // "Without the minus", and back again: all of the amounts of a paper that gives money back, as they belong together.
    case 'sign': {
      let n = 0;
      for (const r of p.rows.values()) {
        if (what.id && r !== row) continue;
        r.base = r.base.map((c) => {
          if (!c.turned || !c.value) return c;
          n++;
          const value = c.value.replace(/^-/, ''), now = what.how === 'plus' || !Number(value) ? value : `-${value}`, { show, put } = shape({ type: c.type, value: now, currency: r.values.find((v) => v.value === c.value && v.currency)?.currency || '' }, { form: {}, choices: [], ...fieldOf(p, c.key), type: c.type });
          return { ...c, value: now, show, put, state: 'sure', why: '', by: 'you' };
        });
        r.plus = what.how === 'plus';
      }
      return n ? done(what.how === 'plus' ? 'Without the minus.' : 'With a minus.') : none();
    }
    // "The total is right": a doubt is settled by that, and nothing else is changed.
    case 'fine': {
      if (!cell) return none();
      if (cell.options.length) return none('It can be read in more than one way. Which one is right?');
      const seen = plan.rows.find((r) => r.id === id)?.cells.find((x) => x.key === what.key);
      if (!cell.value || seen?.state !== 'doubt') return none('Good.');
      row.base[i] = { ...cell, state: 'sure', why: '', by: 'you' };
      return done('Good.');
    }
    // "Change it back": the last thing they changed, or all that they changed in one box.
    case 'back': {
      const all = p.changes, gone = what.key ? all.filter((c) => [c.key, c.a, c.b].includes(what.key)) : all.slice(-1);
      return gone.length ? { plan: again(plan, p.target, all.filter((c) => !gone.includes(c))), changed: true, said: 'It’s as it was.' } : none('You haven’t changed anything there yet.');
    }
    case 'tell': return none(String(what.text || ''));
    case 'clear': {
      if (!cell) return none();
      const no = his();
      if (no) return no;
      set(i, '');
      return done(`“${cell.label}” stays empty.`);
    }
    case 'swap': {
      const [a, b] = [at(what.a), at(what.b)], [x, y] = [row.base[a], row.base[b]];
      if (!x || !y || a === b || [x, y].some((c) => c.state === 'yours' || fieldOf(p, c.key).formula)) return none();
      if (x.type !== y.type && [x, y].some((c) => ['date', 'time', 'amount', 'number', 'mail'].includes(c.type))) return none(`“${x.label}” and “${y.label}” hold different kinds of things.`);
      set(a, y.value, { from: y.from });
      set(b, x.value, { from: x.from });
      return done('Swapped.');
    }
    case 'row': row.on = !!what.on; return done(what.on ? 'It goes along.' : 'Left out.');
    case 'twin': {
      const twin = plan.rows.find((r) => r.id === id)?.twin;
      if (!twin || !['leave', 'add', 'update'].includes(what.how)) return none();
      row.how = what.how === 'leave' ? '' : what.how;
      row.on = what.how !== 'leave';
      return done(what.how === 'leave' ? 'Left out.' : what.how === 'add' ? 'I add it once more.' : `I change ${rowed(twin.at) || 'the one there'}.`);
    }
    case 'over': {
      // Without a key it is for all boxes that hold something, as the button says.
      const some = cell ? [i] : row.base.map((c, k) => (c.was && c.value ? k : -1)).filter((k) => k >= 0);
      if (!some.length || !some.every((k) => row.base[k].was)) return none();
      for (const k of some) row.base[k] = { ...row.base[k], over: !!what.yes, state: what.yes && /^Something else stands/.test(row.base[k].why) ? 'sure' : row.base[k].state, why: what.yes && /^Something else stands/.test(row.base[k].why) ? '' : row.base[k].why, ...(what.yes && { by: 'you' }) };
      return done(what.yes ? 'I replace it.' : 'It stays as it is.');
    }
    case 'look':
    case 'why': {
      const c = plan.rows.find((r) => r.id === id)?.cells.find((x) => x.key === what.key);
      return !c ? none() : none([what.act === 'look' && (c.value || c.options.length) ? `“${c.label}” is marked on the card.` : '', c.from ? `It comes from ${c.from.where || 'the source'}.` : c.by === 'you' ? 'You set it.' : c.by === 'habit' ? 'It is as in the last three rows of this supplier.' : c.by === 'way' ? 'It is as last time.' : 'I found nothing for it.', c.state === 'doubt' && c.by !== 'habit' ? c.why : ''].filter(Boolean).join(' '));
    }
    default: return none();
  }
}

/** Which order gives this reading, by the date as it stands in its line. */
function orderOf(cell, value) {
  const text = cell.options.find((o) => o.value === value)?.from?.quote || cell.from?.quote || '';
  return ['dmy', 'mdy'].find((o) => dates.all(text, { order: o }).some((d) => d.value === value && !dates.all(text, { order: o === 'dmy' ? 'mdy' : 'dmy' }).some((x) => x.at === d.at && x.value === value))) || '';
}
/** Settles every date that is still open. @returns how many */
function order(p, which) {
  let n = 0;
  if (!['dmy', 'mdy'].includes(which)) return 0;
  for (const row of p.rows.values()) {
    row.base = row.base.map((c) => {
      if (c.type !== 'date' || c.options.length !== 2) return c;
      const option = c.options.find((o) => orderOf(c, o.value) === which);
      if (!option) return c;
      n++;
      const { show, put } = shape({ type: 'date', value: option.value }, { form: {}, ...fieldOf(p, c.key), type: 'date' });
      return { ...c, state: 'sure', value: option.value, show, put, options: [], why: '', by: 'you', from: option.from || c.from };
    });
    row.values = row.values.map((v) => { const got = v.type === 'date' && v.options.length ? dates.readings(v.raw, { order: which }) : null; return got?.value ? { ...v, value: got.value, options: [], proof: [...v.proof, 'order'], doubt: '' } : v; });
  }
  p.order = which;
  return n;
}

/** For ask.js: cells that were found by their meaning. */
function put(plan, id, cells, asked) {
  const p = copy(inner(plan)), row = p.rows.get(id);
  if (row) row.base = row.base.map((c) => (cells[c.key] ? { ...c, ...cells[c.key] } : c));
  if (asked) p.asked = { lines: p.asked.lines + asked.lines, fields: p.asked.fields + asked.fields, usd: p.asked.usd + asked.usd };
  return build(p);
}

/**
 * Keys of a sheet are places. When a column was put in or taken out meanwhile, the same place is another column.
 * @returns null when every heading is where it was, else a Map(old key -> its key now, or '' when it is gone)
 */
function moves(was, now) {
  if (was.every((f) => now.some((n) => n.key === f.key && n.label === f.label))) return null;
  const nth = (list, f) => list.filter((x) => x.label === f.label).indexOf(f);
  // Without a heading nobody can say which one it was.
  return new Map(was.map((f) => [f.key, (f.label && now.filter((n) => n.label === f.label)[nth(was, f)]?.key) || '']));
}
/** What was said about a box, for the place where it is now; null when the box is gone. */
function carriedOn(what, map) {
  if (!map) return what;
  const out = { ...what };
  for (const k of ['key', 'a', 'b']) if (what[k] && map.has(what[k]) && !(out[k] = map.get(what[k]))) return null;
  return out;
}
/** The same for { [key]: anything }, as the ways have it. */
const keyed = (o, map) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [map.has(k) ? map.get(k) : k, v]).filter(([k]) => k));
const wayOn = (way, map) => (way && map ? { ...way, pairs: keyed(way.pairs, map), fixed: keyed(way.fixed, map) } : way);

function again(plan, target, changes = null) {
  const p = inner(plan), map = moves(p.target.fields, target.fields), at = (key) => (map ? map.get(key) : key);
  let next = make(p.source, p.found, target, { way: wayOn(p.way, map), now: p.now, only: p.only, id: p.id, blank: p.blank });
  // What a small model found has been paid for already.
  for (const [id, r] of p.rows) {
    const found = Object.fromEntries(r.base.filter((c) => c.by === 'model' && next.rows.find((x) => x.id === id)?.cells.some((y) => y.key === at(c.key) && y.label === c.label && y.state === 'empty')).map((c) => [at(c.key), { ...c, key: at(c.key) }]));
    if (Object.keys(found).length) next = put(next, id, found);
  }
  for (const c of changes || p.changes) { const now = carriedOn(c, map); if (now) next = change(next, now).plan; }
  inner(next).asked = p.asked;
  next.asked = p.asked;
  return next;
}

/** What is different to the eye between two plans: a card that is the same needs no second yes. */
const alike = (a, b) => {
  const seen = (plan) => JSON.stringify(plan.rows.map((r) => [r.on, r.how, r.how === 'update' ? r.at : '', r.twin?.at || '', r.cells.map((c) => [c.key, c.label, c.state, c.value, c.put, c.was, c.options.map((o) => o.value)])]));
  return seen(a) === seen(b);
};

/** The boxes that a yes would leave empty, though the paper has something for them: what counts most is asked about twice. */
const open = (plan) => plan.rows.filter((r) => r.on).flatMap((r) => r.cells.filter((c) => c.options.length));
/** What such an entry is told apart by, where the target usually has it and the paper gave nothing. */
const MATTERS = new Set(['person', 'first', 'last', 'vendor', 'customer', 'number', 'date', 'total', 'mail', 'title']);
function missing(plan) {
  const p = inner(plan), [row] = plan.rows;
  if (!p || plan.rows.length !== 1 || p.only.length) return [];
  return row.cells.filter((c) => c.state === 'empty' && c.by !== 'you' && !c.why && MATTERS.has(infoOf(c.label).role) && !fieldOf(p, c.key).formula && usual(fieldOf(p, c.key), p.target)).map((c) => c.label);
}

/** Nothing was found in it, or nothing that fits. */
const bare = (plan) => !plan.rows.some((r) => r.cells.some((c) => c.value || c.options.length));

const writes = (c, how) => (c.state === 'sure' || c.state === 'doubt') && c.value !== '' && !c.options.length && (!c.was || how === 'update' || c.over);
function rowsToWrite(plan) {
  const p = inner(plan);
  return plan.rows.filter((r) => r.on).map((r) => ({ id: r.id, how: r.how, at: r.how === 'update' ? r.at : '', cells: r.cells.filter((c) => writes(c, r.how) && !(r.how === 'update' && (c.by === 'habit' || same(p?.target.known.find((k) => k.at === r.at)?.cells[c.key] || '', c.value, c.type)))).map((c) => {
    const field = { form: {}, choices: [], ...(p ? fieldOf(p, c.key) : {}), type: c.type }, currency = p?.rows.get(r.id)?.values.find((v) => v.value === c.value && v.currency)?.currency || '';
    return { key: c.key, typed: shape({ type: c.type, value: c.value, currency }, field).typed, put: c.put, value: c.value };
  }) })).filter((r) => r.cells.length);
}

function counts(plan) {
  const on = plan.rows.filter((r) => r.on), cells = on.flatMap((r) => r.cells), n = (s) => cells.filter((c) => c.state === s).length;
  return { rows: on.length, cells: cells.filter((c) => c.value || c.options.length).length, sure: n('sure'), doubt: n('doubt'), empty: n('empty'), yours: n('yours'), twins: plan.rows.filter((r) => r.twin).length };
}

function written(plan, result) {
  const p = copy(inner(plan)), all = result.rows.every((r) => r.ok), some = result.rows.some((r) => r.ok);
  for (const r of result.rows) if (p.rows.has(r.id) && r.ok) p.rows.get(r.id).at = r.at;
  const next = { ...plan, state: all ? 'done' : some ? 'done' : 'failed', result, rows: plan.rows.map((r) => { const w = result.rows.find((x) => x.id === r.id); return w?.ok ? { ...r, at: w.at } : r; }) };
  hidden.set(next, p);
  return next;
}
/** Rows below one that was taken out again have moved up: the numbers that are told have to be the ones of now. */
function moved(result, out) {
  const gone = out.filter((r) => r.how !== 'update' && typeof r.at === 'number').map((r) => r.at);
  return gone.length ? { ...result, rows: result.rows.map((r) => (r.ok && typeof r.at === 'number' ? { ...r, at: r.at - gone.filter((n) => n < r.at).length } : r)) } : result;
}
/** The same plan in another state, such as 'writing' or 'undone'. */
function as(plan, state) { const next = { ...plan, state }; hidden.set(next, inner(plan)); return next; }

/** Why not everything is on the card, or '' */
function short(p) {
  if (!p?.found.all) return '';
  const from = p.found.skip || 0, n = p.found.rows.length, rest = p.found.all - from - n;
  return rest > 0 ? `${from ? `Rows ${from + 1} to ${from + n}` : `Only the first ${n}`} of ${p.found.all} fit into one go.` : `These are the last ${n} of ${p.found.all}.`;
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const STAGE = { look: 'ready', ready: 'ready', writing: 'writing', done: 'done', undone: 'done', failed: 'trouble' };
const place = (at) => (typeof at === 'number' || /^\d+$/.test(at) ? `row ${at}` : String(at || ''));
function card(plan, { stage = '' } = {}) {
  const on = plan.rows.filter((r) => r.on), twins = plan.rows.filter((r) => r.twin), [one] = plan.rows, single = plan.rows.length === 1, all = counts(plan), ended = ['done', 'undone', 'failed'].includes(plan.state);
  const who = single ? one.name.split(', ')[0] : '', others = [], wrong = new Map((plan.result?.rows || []).flatMap((r) => (r.wrong || []).map((w) => [`${r.id}|${w.key}`, w])));
  if (!ended) {
    for (const r of twins.slice(0, 1)) {
      if (r.on) others.push({ act: 'twin:leave', id: r.id, text: 'Leave it out' });
      // The one that is asked about is the button beside the question: "Add it", or "Leave it out".
      if (r.how === 'update' || (!r.on && !single)) others.push({ act: 'twin:add', id: r.id, text: 'Add it as well' });
      if (r.how !== 'update' && !r.twin.same && rowed(r.twin.at)) others.push({ act: 'twin:update', id: r.id, text: `Update row ${r.twin.at}` });
      others.push({ act: 'show', at: r.twin.at, text: rowed(r.twin.at) ? `Show row ${r.twin.at}` : 'Show it' });
    }
    const filled = on.flatMap((r) => (r.how === 'update' ? [] : r.cells.filter((c) => c.was && c.value && !c.over && !same(back(c.was, { type: c.type, form: {} }), c.value, c.type))));
    const money = on.find((r) => r.cells.some((c) => c.turned && c.value));
    if (money) others.push(inner(plan)?.rows.get(money.id)?.plus ? { act: 'sign:minus', text: 'With a minus' } : { act: 'sign:plus', text: 'Without the minus' });
    if (filled.length) others.push({ act: 'over', text: filled.length === 1 ? 'Replace 1 box' : `Replace ${filled.length} boxes` });
  }
  const rows = plan.rows.map((r) => ({ id: r.id, name: r.name, on: r.on, how: r.how, at: r.at, twin: r.twin, notes: r.notes.map((n) => ({ ...n })), cells: r.cells.map((c) => {
    const w = wrong.get(`${r.id}|${c.key}`);
    return { key: c.key, label: c.label, show: c.show, state: w ? 'doubt' : c.state, why: w ? 'It did not arrive as it should.' : c.why, where: c.from?.where || '', quote: c.from?.quote || '', by: c.by, was: c.was, type: c.type, options: c.options.map((o, n) => ({ n: n + 1, show: o.show })) };
  }) }));
  return {
    id: plan.id, stage: stage || STAGE[plan.state] || 'ready', title: `${capital(who || plan.source.name || 'This')} → ${plan.target.name}`, from: plan.source.name, to: plan.target.name,
    place: plan.state === 'undone' ? `Not in ${plan.target.name || 'it'} any more` : ended && single && one.at !== '' ? place(one.at) : single && one?.how === 'update' ? place(one.at) : plan.target.place, note: [plan.target.note, plan.source.cut && `I read ${plan.source.cut.replace(/^i read /i, '')}.`.replace(/\.\.$/, '.')].filter(Boolean).join(' '),
    rows, counts: { sure: all.sure, doubt: all.doubt, empty: all.empty, yours: all.yours }, asked: { lines: plan.asked.lines },
    yes: !on.length && twins.length ? (twins.length > 1 ? 'Add them' : 'Add it') : single && one?.how === 'update' ? `Update row ${one.at}` : 'Put them in', no: !on.length && twins.length ? (twins.length > 1 ? 'Leave them out' : 'Leave it out') : '', others,
    what: plan.source.what, sort: plan.source.sort, parts: plan.source.parts, short: ended ? '' : short(inner(plan)), kind: plan.target.kind, missing: ended ? [] : missing(plan), gone: plan.state === 'undone',
  };
}

module.exports = { odd: (plan) => { const p = inner(plan); return !!p && !!oddly(p); }, open, make, change, card, counts, rowsToWrite, bare, again, alike, written, moved, as, put, inner, showDate, wanted, moves, carriedOn, keyed, wayOn };
