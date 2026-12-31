'use strict';
// Decides which value goes into which field of the target, and whether that is certain.
//   match(values, target, { way, row }) -> [Cell]       one for each field, in the order of the target
//   typeOf(field, known) -> Field                       the column itself says what it holds
//   fieldsOf({ heads, rows: [{ n, cells }], formats, formulas, keys }) -> { fields, known }
//       the fields of a sheet from its headings and cells, as `to/` needs them; a cell is a text, a number or { date }
//   infoOf(label) -> { role, type, weak, of }           what a field asks for, and whose: "Supplier address"
//   A cell is `sure` only when every condition of section 5 of the design holds; each that fails gives its own reason.
const { shape, back, same, formOf, spelled, plain } = require('./shape');
const { fold, core, roleOf, vendorKey } = require('./labels');
const { splitName, isPrivate } = require('./values');
const { codeColumn } = require('../evidence/sensitive');
const { LIMITS } = require('./types');

const LOOK = 30, HABIT = 3; // cells that tell how a column is filled; rows that make a habit
const WHOSE = [['customer', /^(?:customer|client|buyer|guest|recipient|kunden?|empfanger|empfaenger|client|cliente|klant)(?: s)? /], ['vendor', /^(?:supplier|vendor|seller|merchant|sender|lieferanten?|absender|verkaufer|verkaeufer|fournisseur|proveedor|fornitore|leverancier)(?: s)? /]];
function infoOf(label) {
  const info = roleOf(label);
  if (info.role) return { ...info, of: '' };
  const f = fold(label);
  for (const [of, re] of WHOSE) if (re.test(f)) { const rest = roleOf(f.replace(re, '')); if (rest.role) return { ...rest, of }; }
  return { ...info, of: '' };
}

const FIGURE = new Set(['amount', 'number']);
/** Whether a value of one kind can stand in a field of another at all. */
function fits(want, have) {
  if (!want || want === have || want === 'text') return true;
  if (FIGURE.has(want) && FIGURE.has(have)) return true;
  if (want === 'code') return have === 'number' || have === 'code' || have === 'text';
  if (want === 'name') return have === 'text' || have === 'name';
  if (want === 'address') return ['text', 'address', 'code'].includes(have);
  return false;
}
// What says nearly the same. It is offered, and always as a doubt.
const ALIKE = { person: ['customer'], customer: ['person', 'company'], vendor: ['company', 'person'], company: ['vendor', 'customer'], net: ['sub'], title: ['item'], item: ['title'], note: ['reference'], address: [], total: ['open'], from: ['date'], reference: ['order'], order: ['reference'] };
const PRICE = /^(?:price|preis|prix|precio|prezzo|prijs)$/;
const BY_KIND = new Set(['date', 'time', 'amount', 'mail', 'phone', 'link']);
const NO_LABEL = '@';
/** What a way remembers of a value: its label, or its meaning where it has none. No figure of a rate, or next year's would not fit. */
const nameOf = (v) => core(fold(v.label)) || (v.role ? NO_LABEL + v.role : '');

/** First and last name, and an address in one piece, where the target wants them so and the source does not have them so. */
function derived(values, infos) {
  const out = [...values], has = (r) => values.some((v) => v.role === r), wants = (r) => infos.some((i) => i.role === r);
  if ((wants('first') || wants('last')) && !has('first') && !has('last')) for (const v of values.filter((x) => (x.role === 'person' || x.role === 'customer') && x.value)) {
    const { first, last, why } = splitName(v.value);
    if (first && last) out.push({ ...v, id: `${v.id}:first`, role: 'first', value: first, weak: v.weak || v.role === 'customer' }, { ...v, id: `${v.id}:last`, role: 'last', value: last, weak: v.weak || v.role === 'customer' });
    else out.push({ ...v, id: `${v.id}:last`, role: 'last', doubt: v.doubt || why });
  }
  if (wants('person') && !has('person')) {
    const [first, last] = ['first', 'last'].map((r) => values.find((v) => v.role === r && v.value));
    if (first && last) out.push({ ...last, id: `${last.id}:whole`, role: 'person', label: '', raw: last.raw, value: `${first.value} ${last.value}`, from: { where: last.from.where, quote: `${first.from.quote} · ${last.from.quote}`.slice(0, 200) }, doubt: first.doubt || last.doubt });
  }
  // A column for the currency: the paper names it only beside its amounts. A bare $ belongs to several countries, and says which one to nobody.
  if (wants('currency') && !has('currency')) {
    const paid = values.filter((v) => v.type === 'amount' && v.currency), [v] = paid;
    if (v && /^[A-Z]{3}$/.test(v.currency) && paid.every((x) => x.currency === v.currency)) out.push({ ...v, id: `${v.id}:currency`, role: 'currency', type: 'text', label: '', raw: v.currency, value: v.currency, options: [], proof: ['one-reading'], doubt: '', weak: false });
  }
  if (wants('address') && !has('address')) for (const of of ['', 'vendor', 'customer']) {
    const [street, zip, town] = ['street', 'zip', 'town'].map((r) => values.find((v) => v.role === r && v.value && v.of === of));
    if (street && zip && town) out.push({ ...street, id: `${street.id}:whole`, role: 'address', type: 'address', label: '', value: `${street.value}, ${zip.value} ${town.value}`, from: { where: street.from.where, quote: `${street.from.quote} · ${town.from.quote}`.slice(0, 200) } });
  }
  return out;
}

function strength(field, info, v, way) {
  const said = way?.pairs?.[field.key];
  if (!fits(field.type, v.type)) return 0;
  if (said) return nameOf(v) === said ? 100 + (info.role && info.role === v.role ? 5 : 0) : 0; // it was confirmed once, and nothing else is meant
  if (info.of && v.of && info.of !== v.of) return 0;
  const a = core(fold(field.label)), b = core(fold(v.label));
  if (a && a === b && (!info.role || !v.role || info.role === v.role || info.weak || v.weak)) return 90 - (info.weak ? 5 : 0);
  // The subtotal of a paper is its net amount as well, and a column of that name still takes it.
  if (info.role === 'sub' && v.role === 'net' && roleOf(v.label).role === 'sub') return 80;
  if (info.role && info.role === v.role) return 80 - (info.weak ? 5 : 0) - (v.weak ? 10 : 0) + (info.of && info.of === v.of ? 3 : 0);
  if (info.role && ALIKE[info.role]?.includes(v.role)) return 40;
  // Only the kind fits. Where both sides say what they are and it is not the same, they are not the same.
  if (BY_KIND.has(field.type) && (field.type === v.type) && !['sum', 'paid', 'unit'].includes(v.role) && (!info.role || !v.role || (info.weak && info.type === 'amount'))) return 20;
  return 0;
}

/** The best assignment as a whole: the strongest first, and then an exchange wherever a field would else stay empty. */
function assign(fields, infos, values, way) {
  const all = [];
  fields.forEach((f, i) => {
    if (f.yours || f.formula) return;
    values.forEach((v, j) => { const s = strength(f, infos[i], v, way); if (s) all.push({ i, j, s }); });
  });
  all.sort((a, b) => b.s - a.s || a.i - b.i || a.j - b.j);
  const byField = new Map(), byValue = new Map(), base = (j) => values[j].id.split(':')[0];
  const put = (x) => { byField.set(x.i, x); byValue.set(x.j, x); };
  // By kind alone only when one field and one value are left for one another.
  for (const x of all) if (x.s > 20 && !byField.has(x.i) && !byValue.has(x.j)) put(x);
  for (const x of all) if (x.s > 20 && !byField.has(x.i)) {
    const holder = byValue.get(x.j), other = holder && all.find((y) => y.i === holder.i && y.s > 20 && y.j !== x.j && !byValue.has(y.j));
    if (other && x.s + other.s > holder.s + 20) { byValue.delete(x.j); put(x); put(other); }
  }
  const usedParts = new Set([...byField.values()].map((x) => base(x.j))), loose = all.filter((x) => x.s === 20 && !byField.has(x.i) && !byValue.has(x.j) && !usedParts.has(base(x.j)));
  for (const x of loose) if (loose.filter((y) => y.i === x.i).length === 1 && loose.filter((y) => y.j === x.j).length === 1) put(x);
  return { byField, byValue, all };
}

const figures = (s) => s.replace(/\p{L}+/gu, 'A').replace(/\d/g, '9');
/** Why a value looks wrong beside what the column holds, or '' */
function outOfPlace(field, v, target, vendor) {
  if (v.currency && field.form?.currency && v.currency !== field.form.currency && FIGURE.has(field.type)) {
    const one = (c) => (c === '$' ? 'dollars' : c === 'kr' ? 'crowns' : c);
    if (!(v.currency === '$' && /^(?:USD|AUD|CAD|NZD|SGD|HKD)$/.test(field.form.currency)) && !(field.form.currency === '$' && /D$/.test(v.currency)) && !(v.currency === 'kr' && /^(?:SEK|NOK|DKK)$/.test(field.form.currency))) return `The source says ${one(v.currency)}, this column holds ${one(field.form.currency)}.`;
  }
  if (field.type !== 'code' && field.type !== 'number') return '';
  if (field.type === 'number') return FIGURE.has(v.type) ? '' : 'It is no number.';
  // The numbers of one sender look alike. Those of another say nothing.
  const { key } = vendor || {}, rows = (target.known || []).filter((r) => r.cells[field.key] && (!key || (vendor.value && vendorKey(r.cells[key]) === vendorKey(vendor.value)))).slice(-LOOK);
  if (rows.length < 3) return '';
  const forms = new Set(rows.map((r) => figures(String(r.cells[field.key]))));
  return forms.size === 1 && !forms.has(figures(v.value)) ? 'It looks different from the ones above it.' : '';
}

/** Of two firms on the paper, and of one that only stands at its top: whoever has rows in the sheet already is the one who sends papers. */
function met(v, field, target) {
  if (!v || (v.value && !v.doubt)) return v;
  const known = new Set((target.known || []).slice(-1000).map((r) => vendorKey(r.cells[field.key] || '')).filter(Boolean)), some = (v.value ? [v.value] : v.options).filter((n) => known.has(vendorKey(n)));
  return some.length === 1 ? { ...v, value: some[0], options: [], doubt: '', proof: [...v.proof, 'known'] } : v;
}
/** A column "Where" with the shop of this slip in it is the column of the shops, whatever its heading says. */
function shopColumn(fields, infos, values, target) {
  const vendor = values.find((v) => v.role === 'vendor' && (v.value || v.options.length));
  if (!vendor || infos.some((x) => x.role === 'vendor')) return;
  const mine = new Set((vendor.value ? [vendor.value] : vendor.options).map(vendorKey)), free = (i) => ['text', 'name'].includes(fields[i].type) && !fields[i].yours && !fields[i].formula && !values.some((v) => v.role && v.role === infos[i].role && v.role !== 'vendor');
  const at = fields.findIndex((f, i) => free(i) && (target.known || []).slice(-1000).some((r) => mine.has(vendorKey(r.cells[f.key] || ''))));
  if (at < 0) return;
  infos[at] = { role: 'vendor', type: 'name', weak: false, of: '' };
  fields[at] = { ...fields[at], type: 'name' };
}
const show = (v, field) => shape({ ...v, type: v.type }, field);
function empty(field, more = {}) {
  return { key: field.key, label: field.label, type: field.type || 'text', state: 'empty', value: '', show: '', put: '', options: [], from: null, by: 'pc', why: '', was: field.was || '', ...more };
}
// Whoever made the target, a box for a password or a bank number is never his to fill in.
const YOURS = 'This one is yours to fill in.', secretLabel = (label) => isPrivate(`${label}: `) || codeColumn(label);
const TWICE = new Set(['birth', 'person', 'first', 'last', 'mail', 'phone', 'company', 'address', 'street', 'zip', 'town']);
const PROVEN = new Set(['amount', 'date', 'number', 'code']);

function match(values, target, { way = null, row = 0 } = {}) {
  const fields = target.fields.slice(0, LIMITS.fields).map((f) => ({ form: {}, choices: [], was: '', ...f, type: f.type || infoOf(f.label).type || 'text', yours: f.yours || (f.label && secretLabel(f.label) ? YOURS : '') })), infos = fields.map((f) => infoOf(f.label));
  const all = derived(values.slice(0, LIMITS.fields * 5), infos), names = new Set(all.map(nameOf));
  // A label that was confirmed once and is not on this paper says nothing about it, and must not keep another one out.
  if (way) way = { ...way, pairs: Object.fromEntries(Object.entries(way.pairs || {}).filter(([, l]) => names.has(l))) };
  shopColumn(fields, infos, all, target);
  // Beside the price of one piece, "Price" means that one, and "Sum" what the whole line comes to.
  if (all.some((v) => v.role === 'unit')) infos.forEach((x, i) => {
    if (x.role === 'total' && x.weak && PRICE.test(fold(fields[i].label))) infos[i] = { ...x, role: 'unit' };
    else if (x.role === 'sum' && !all.some((v) => v.role === 'sum')) infos[i] = { ...x, role: 'total' };
  });
  const { byField, byValue, all: could } = assign(fields, infos, all, way), proven = all.some((v) => v.role === 'total' && v.value && v.proof.includes('sum') && !v.doubt);
  const vendorAt = infos.findIndex((x) => x.role === 'vendor'), seller = vendorAt < 0 ? null : met(all[byField.get(vendorAt)?.j], fields[vendorAt], target), vendor = vendorAt < 0 ? null : { key: fields[vendorAt].key, value: seller?.value || '' };
  /** A form can ask for the same thing twice: "Date of birth" on its first page, and "DOB" on the next. */
  const again = (i) => {
    const first = ['form', 'document'].includes(target.kind) && TWICE.has(infos[i].role) && fields.findIndex((f, k) => k !== i && byField.has(k) && infos[k].role === infos[i].role && infos[k].of === infos[i].of && byField.get(k).s > 40), v = first >= 0 && first !== false && all[byField.get(first).j];
    if (!v || !v.value || v.doubt) return null;
    const { show: seen, put } = show(v, fields[i]);
    return empty(fields[i], { state: 'doubt', value: v.value, show: seen, put, from: { ...v.from }, why: `The same as in “${fields[first].label}”.`.slice(0, 90) });
  };
  return fields.map((field, i) => {
    if (field.yours) return empty(field, { state: 'yours', why: field.yours });
    if (field.formula) return empty(field, { why: 'The sheet works this out by itself.' });
    const hit = byField.get(i);
    if (!hit) return fixed(field, way) || habit(field, target, vendor) || again(i) || empty(field);
    let v = i === vendorAt ? seller : all[hit.j];
    const there = field.type === 'name' ? (target.known || []).slice(-1000).map((r) => r.cells[field.key]) : [], known = v.value && field.type === 'name' && spelled(v.value, there);
    if (known) v = { ...v, value: known };
    const rivals = could.filter((x) => x.i === i && x.j !== hit.j && x.s === hit.s && !byValue.has(x.j) && all[x.j].value !== v.value).map((x) => all[x.j]);
    const also = could.find((x) => x.j === hit.j && x.i !== i && x.s === hit.s && !byField.has(x.i) && !fields[x.i].yours);
    const { form } = field, cell = empty(field, { from: { ...v.from }, by: hit.s >= 100 ? 'way' : 'pc' });
    const options = [...(v.value ? [v] : v.options.map((value) => ({ ...v, value }))), ...rivals.flatMap((r) => (r.value ? [r] : r.options.map((value) => ({ ...r, value }))))];
    if (options.length > 1) {
      const why = rivals.length ? 'More than one value could go here.' : v.doubt || 'It can be read in more than one way.';
      return { ...cell, state: 'doubt', why, options: options.slice(0, 4).map((o) => ({ value: o.value, show: show(o, { ...field, form }).show, from: o.from })) };
    }
    const { show: seen, put } = show(v, field);
    const why = v.doubt ||
      (hit.s === 20 ? 'Only its kind fits. Its label says something else.' : hit.s === 40 ? `It is the nearest to “${field.label}” that I found.` : '') ||
      (!v.proof.length ? 'Nothing proves this one.' : '') ||
      outOfPlace(field, v, target, vendor) ||
      (also ? `It could also belong in “${fields[also.i].label}”.` : '') ||
      // Where the sum of a slip adds up, the picture was sharp enough for its one date too.
      (v.scan && PROVEN.has(v.type) && !v.proof.some((p) => p === 'sum' || p === 'twice') && !(proven && v.type === 'date' && v.role === 'date') ? 'I read it off a picture, and nothing else confirms it.' : '');
    const over = field.was && !same(back(field.was, field), v.value, field.type);
    return { ...cell, ...(v.turned && { turned: true }), state: why || over ? 'doubt' : 'sure', value: v.value, show: seen, put, why: (why || (over ? 'Something else stands in it already.' : '')).slice(0, 90) };
  });
}

const FREE = new Set(['text', '']);
/** Only a word that they have set by hand twice, such as a category. */
function fixed(field, way) {
  const value = way?.fixed?.[field.key];
  if (!value || !FREE.has(field.type)) return null;
  const { show: seen, put } = shape({ type: 'text', value }, field);
  return empty(field, { state: 'sure', value, show: seen, put, by: 'way' });
}
/** What the last rows of the same sender hold in a column that repeats itself. Never an amount, a date or a number. */
function habit(field, target, vendor) {
  if (!vendor?.value || !FREE.has(field.type) || field.key === vendor.key) return null;
  const mine = vendorKey(vendor.value), rows = (target.known || []).filter((r) => vendorKey(r.cells[vendor.key] || '') === mine).slice(-HABIT);
  if (rows.length < HABIT) return null;
  const value = rows.at(-1).cells[field.key], filled = target.known.map((r) => r.cells[field.key]).filter(Boolean);
  if (!value || /^[\d.,\s]+$/.test(value) || !rows.every((r) => plain(r.cells[field.key] || '') === plain(value)) || new Set(filled.map(plain)).size * 2 > filled.length) return null;
  const { show: seen, put } = shape({ type: 'text', value }, field);
  return empty(field, { state: 'doubt', value, show: seen, put, by: 'habit', why: 'As in the last three rows of this supplier.' });
}

// --- the columns of a sheet ----------------------------------------------------------------------
const KIND = [
  ['date', (s) => /^\d{4}-\d\d-\d\d$/.test(s)], ['time', (s) => /^\d{1,2}:\d\d(?:\s?[ap]m)?$/i.test(s)], ['amount', (s) => /^-?\d{1,12}[.,]\d\d$/.test(s)], ['number', (s) => /^-?\d{1,14}(?:[.,]\d+)?$/.test(s) && !/^-?0\d/.test(s)],
  ['mail', (s) => /^[^\s@]+@[^\s@]+\.\p{L}{2,}$/u.test(s)], ['link', (s) => /^(?:https?:\/\/|www\.)\S+$/i.test(s)], ['phone', (s) => /^(?:\+|0|\()[\d ()/.-]{6,}$/.test(s)], ['code', (s) => /^(?=.*\d)[\p{Lu}\d./_-]{3,}$/u.test(s)],
];
function typeOf(field, known = []) {
  const cells = known.map((r) => r.cells[field.key]).filter((c) => c !== undefined && c !== '').slice(-LOOK).map(String), said = infoOf(field.label).type || field.type || '';
  const out = { form: {}, choices: [], was: '', need: false, yours: '', formula: false, ...field, type: said || 'text' };
  // "Date of birth (MM/DD/YYYY)": the box says itself how it wants the day.
  if (out.type === 'date' && !out.form.order) out.form = { ...out.form, ...formOf(/[([\s]([dmytj]{1,4}[./ -]+[dmtj]{1,4}[./ ,-]+[dmytja]{1,4})[\])]?\s*[:*]?\s*$/i.exec(field.label || '')?.[1] || '', 'date') };
  if (cells.length < 2) return out;
  const most = Math.ceil(cells.length * 0.8), of = (t) => cells.filter(KIND.find(([k]) => k === t)[1]).length, amounts = of('amount'), numbers = cells.filter((s) => KIND[2][1](s) || KIND[3][1](s)).length;
  if (of('date') >= most) out.type = 'date';
  else if (of('time') >= most) out.type = 'time';
  else if (numbers >= most) out.type = said === 'code' ? 'code' : said === 'amount' || (amounts && said !== 'number') ? 'amount' : said === 'phone' ? 'phone' : 'number';
  else if (of('mail') >= most) out.type = 'mail';
  else if (of('phone') >= most) out.type = 'phone';
  else if (['date', 'time', 'amount', 'number', 'mail', 'phone', 'link'].includes(said)) out.type = 'text'; // the heading says one thing and the cells another
  else if (said) out.type = said;
  else if (of('code') >= most) out.type = 'code';
  else out.type = 'text';
  if (out.type === 'code' && numbers >= most && !('number' in (field.form || {}))) out.form = { ...out.form, number: false };
  if (out.type === 'text') {
    const all = known.map((r) => r.cells[field.key]).filter(Boolean), different = new Map(all.map((c) => [plain(c), c]));
    if (all.length >= 4 && different.size <= 12 && different.size * 2 <= all.length) out.choices = [...different.values()];
  }
  return out;
}

const isDay = (c) => c && typeof c === 'object';
const textOf = (c) => (isDay(c) ? String(c.text ?? c.date ?? '') : c === null || c === undefined ? '' : String(c)).trim();
function fieldsOf({ heads, rows = [], formats = [], formulas = [], keys = [] }) {
  const list = rows.slice(-LIMITS.known), known = list.map((r) => ({ at: r.n, cells: {} })), fields = [];
  heads.slice(0, LIMITS.fields).forEach((label, i) => {
    const key = keys[i] || `c${i + 1}`, cells = list.map((r) => r.cells[i]), filled = cells.filter((c) => textOf(c)), last = filled.slice(-LOOK), said = infoOf(label).type;
    if (!textOf(label) && !filled.length) return;
    const days = last.filter(isDay).length, numbers = last.filter((c) => typeof c === 'number').length, texts = last.map(textOf), most = Math.max(1, Math.ceil(last.length * 0.8));
    const asDate = days >= most ? null : formOf(texts, 'date'), dates = last.filter((c) => isDay(c) || back(textOf(c), { type: 'date', form: { order: asDate?.order || 'dmy' } })).length;
    const money = texts.filter((t) => /\d/.test(t) && back(t, { type: 'amount', form: {} }) !== '').length, first = days >= most || (dates >= most && last.length) ? 'date' : (numbers >= most || (money >= most && last.length)) && said !== 'code' && said !== 'phone' ? (said === 'number' ? 'number' : said === 'amount' || texts.some((t) => /[.,]\d\d(?!\d)|[$€£]/.test(t)) || /0[.,]00/.test(formats[i] || '') ? 'amount' : 'number') : said || '';
    let form = formOf(first === 'date' && days >= most ? [] : texts, first);
    if (formats[i] && !/^(?:general|standard|@)?$/i.test(formats[i])) {
      const told = formOf(formats[i], first);
      form = first === 'date' ? { ...form, ...told } : { ...form, ...(told.currency && { currency: told.currency }), ...(told.places !== undefined && { places: told.places }) };
    }
    if (first === 'code' && numbers >= most) form.number = true;
    const field = { key, label: textOf(label), type: first, form, choices: [], was: '', need: false, yours: '', formula: !!formulas[i] };
    cells.forEach((c, k) => { const v = textOf(c) || isDay(c) ? back(c, { ...field, type: first || 'text' }) || textOf(c) : ''; if (v) known[k].cells[key] = v; });
    const out = typeOf(field, known);
    if (first && !filled.length) out.type = first;
    fields.push(out);
  });
  return { fields, known: known.filter((r) => Object.keys(r.cells).length) };
}

/** Columns that are filled in most rows: what is missing there is worth a question. */
const usual = (field, target) => {
  const rows = (target.known || []).slice(-LOOK);
  return field.need || (rows.length ? rows.filter((r) => r.cells[field.key]).length * 2 >= rows.length : target.kind === 'form' || target.kind === 'document' || !!infoOf(field.label).role);
};

module.exports = { match, typeOf, fieldsOf, infoOf, usual, nameOf, fits, empty };
