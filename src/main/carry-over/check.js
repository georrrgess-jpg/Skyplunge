'use strict';
// Looks at a row as a whole: do its sums add up, can its dates be true, and is it in the target already? He says what
// he finds and mends nothing: the paper is carried as it is printed.
//   check(row, values, target, { now }) -> { notes: [{ kind, text }], twin: null | { at, same }, against: { [key]: why } }
//   notes hold amounts, so they are for the card and never spoken
const { cents } = require('./numbers');
const { weekdayBeside, weekdayOf } = require('./dates');
const { same, plain } = require('./shape');
const { infoOf } = require('./match');
const { vendorKey } = require('./labels');
const { extras } = require('./values');

const OFF = 2, FAR = 13 * 30.5 * 864e5; // hundredths; about 13 months
const show = (n) => (n / 100).toFixed(2);

function sums(cells, values, against, notes) {
  const cell = (role) => cells.find((c) => infoOf(c.label).role === role && c.type === 'amount' && c.value && !(infoOf(c.label).weak && role !== 'total'));
  // What stands on the card counts, as they may have corrected it; the rest comes from the paper.
  const read = (role) => { const c = cell(role), v = values.filter((x) => x.role === role && x.value && (x.type === 'amount' || x.type === 'number')); return c ? [cents(c.value)] : v.map((x) => cents(x.value)); };
  const total = read('total'), net = read('net'), tax = values.filter((v) => v.role === 'tax' && v.value).length > 1 && cell('tax')?.by !== 'you' ? values.filter((v) => v.role === 'tax' && v.value).map((v) => cents(v.value)) : read('tax'), rates = values.filter((v) => v.role === 'rate' && v.value).map((v) => Number(v.value));
  const blame = (why, ...roles) => roles.forEach((r) => { const c = cell(r); if (c && c.by !== 'you') against[c.key] = why; });
  if (total.length === 1 && net.length === 1 && tax.length) {
    const all = tax.reduce((a, b) => a + b, 0), sumOf = (r) => read(r).reduce((a, b) => a + b, 0), more = [0, ...extras(sumOf('shipping'), sumOf('tip'), -read('discount').reduce((a, b) => a + Math.abs(b), 0))], good = [all, ...tax].some((t) => more.some((e) => Math.abs(net[0] + t + e - total[0]) <= OFF));
    if (!good) {
      notes.push({ kind: 'sum', text: `Net and tax make ${show(net[0] + all)}, and the total says ${show(total[0])}.` });
      blame('The sums don’t add up.', 'total', 'net', 'tax');
      return;
    }
  }
  if (net.length === 1 && tax.length === 1 && rates.length === 1 && rates[0] > 0 && Math.abs(net[0] * rates[0] / 100 - tax[0]) > OFF) {
    notes.push({ kind: 'sum', text: `${rates[0]} % of ${show(net[0])} is ${show(net[0] * rates[0] / 100)}, and the tax says ${show(tax[0])}.` });
    blame('The tax doesn’t fit its rate.', 'tax', 'net');
  }
  const lines = values.filter((v) => v.role === 'sum' && v.value).map((v) => cents(v.value)), of = lines.reduce((a, b) => a + b, 0);
  const all = [...net, ...total, ...values.filter((v) => v.role === 'sub' && v.value).map((v) => cents(v.value))];
  if (lines.length > 1 && total.length && !all.some((x) => Math.abs(x - of) <= OFF) && !['shipping', 'tip', 'discount', 'tax'].some((r) => values.some((v) => v.role === r))) notes.push({ kind: 'sum', text: `The lines make ${show(of)}, and the total says ${show(total[0])}.` });
}

function days(cells, values, against, notes, now, ahead = false) {
  const role = (r) => cells.find((c) => c.type === 'date' && infoOf(c.label).role === r && c.value), date = role('date'), due = role('due') || null, on = date?.value || values.find((v) => v.role === 'date' && v.value)?.value;
  if (due && on && due.value < on) {
    notes.push({ kind: 'due', text: 'It would be due before it was made out.' });
    if (due.by !== 'you') against[due.key] = 'This is before the day of the paper.';
  }
  for (const c of cells) {
    if (c.type !== 'date' || !c.value || c.by === 'you') continue;
    const v = values.find((x) => x.type === 'date' && x.value === c.value), day = v ? weekdayBeside(v.from.quote, v.raw) : 0;
    if (day && weekdayOf(c.value) !== day) against[c.key] ||= 'The weekday beside it is another one.';
    else if (ahead && Date.parse(`${c.value}T23:59:59Z`) < now) against[c.key] ||= 'That day is over already.';
    else if (Math.abs(new Date(`${c.value}T12:00:00Z`) - now) > FAR && !['birth', 'from', 'until'].includes(infoOf(c.label).role)) against[c.key] ||= 'That is more than a year away.';
  }
}

/** The entry that is there already, the newest first. */
function twinOf(cells, target) {
  const known = target.known || [];
  if (!known.length) return null;
  const mine = (roles, type) => cells.find((c) => c.value && roles.includes(infoOf(c.label).role) && (!type || c.type === type)), number = mine(['number']), vendor = mine(['vendor']), date = mine(['date']), total = mine(['total']), mail = mine(['mail'], 'mail'), person = mine(['person', 'customer']), title = mine(['title', 'item']), start = mine(['start']);
  const [first, last] = [mine(['first']), mine(['last'])];
  const is = (r, c) => same(r.cells[c.key], c.value, c.type), who = (r) => vendorKey(r.cells[vendor.key] || '') === vendorKey(vendor.value);
  let hit = null, text = '';
  const find = (fn) => { for (let i = known.length - 1; i >= 0 && !hit; i--) if (fn(known[i])) hit = known[i]; };
  if (number && number.type !== 'amount') {
    if (vendor) find((r) => is(r, number) && who(r));
    // Without a column for the sender, two of them can use the same number. Then the day or the sum has to agree too.
    else if (date || total) find((r) => is(r, number) && ((date && is(r, date)) || (total && is(r, total))));
  } else if (date && total && vendor) find((r) => is(r, date) && is(r, total) && who(r));
  else if (mail) find((r) => is(r, mail));
  else if (date && title) {
    const alike = (r) => is(r, date) && plain(r.cells[title.key] || '') === plain(title.value);
    find((r) => alike(r) && (!start || !r.cells[start.key] || is(r, start)));
    // The same on the same day at another time: it was moved, or somebody has typed it in wrong. Only they know.
    if (!hit && start) { find(alike); if (hit) text = `The same is there that day already, at ${hit.cells[start.key]}.`; }
  }
  else if (person && !total) find((r) => plain(r.cells[person.key] || '') === plain(person.value));
  else if (first && last && !total) find((r) => is(r, first) && is(r, last));
  if (!hit) return null;
  const carried = cells.filter((c) => c.value && c.by !== 'habit' && c.state !== 'yours');
  return { at: hit.at, ...(text && { text }), same: carried.every((c) => (vendor && c.key === vendor.key ? who(hit) : is(hit, c))) };
}

function check(row, values, target, { now = Date.now() } = {}) {
  const against = {}, notes = [], cells = row.cells.filter((c) => c.state !== 'yours');
  sums(cells, values, against, notes);
  days(cells, values, against, notes, now, target.kind === 'calendar');
  return { notes, twin: target.many === false && target.kind !== 'sheet-file' && target.kind !== 'excel' ? null : twinOf(cells, target), against };
}

module.exports = { check };
