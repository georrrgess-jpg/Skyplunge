'use strict';
// Finds the values of a source on this PC, without the model: each with its label, its kind, the line it stands in and
// what proves its reading. Rather no value than a wrong one: what can be read in two ways keeps both readings.
//   find(source, { want, near, skip }) -> { rows: [[Value]], what, held, all, sort, parts }
//     want: 'one' one record, 'people' a row for each person, 'dates' one for each date with its title, 'rows' the lines of its table
//     near: today (YYYY-MM-DD), for dates without a year; held: lines left out because they hold a private number
//     all: how many rows there are in it, where that is more than fits into one go; skip: so many have been taken already
//     sort: 'credit', 'offer'… (see paper.js); parts: how many invoices stand in this one file
//   labelsOf(source) -> [text]     the labels that this source has, folded (see labels.js), for recognising its like
//   linesOf(source) -> [{ n, text, where }]     its lines without the private ones; ask.js sends some of them
//   splitName(name) -> { first, last, why }     "Fox, Dana" and "Dr. Dana Fox"; why: '' or the reason why it stays whole
// A Value has, beyond the design: scan (it was read off a picture), weak (its label can mean something else as well) and
// of ('vendor' | 'customer' | 'sender' | '', whose address or phone it is). The parse of a source is kept as long as the source is.
const papers = require('../rules/papers');
const Paper = require('./paper');
const { codeColumn } = require('../evidence/sensitive');
const { isPrivate, follows, FIRM_TAX } = require('./private');
const { blot } = require('../memory/secrets');
const { amountsIn, decOf, currencyOf, cents } = require('./numbers');
const dates = require('./dates');
const { roleOf, leading, fold, typeOfRole, vendorKey, TITLES } = require('./labels');
const { LIMITS } = require('./types');

const flat = (s) => String(s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const clean = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u00ad\u200b-\u200f\u2028-\u202e\u2060\ufeff]/g, '').replace(/[\u00a0\u202f\u2009]/g, ' ');
const pieces = (line) => line.split(/\t+|\s{3,}| {2,}|\s[|¦]\s/).map((s) => s.trim()).filter(Boolean);

// --- what stays private --------------------------------------------------------------------------
// Told in ./private: what of it is left out here is neither carried nor sent to anybody.
const onlyLabel = (text) => /:\s*$/.test(text) ? !/\d{4}/.test(text) : !/[\d:]/.test(text) && pieces(text).every((p) => p.length < 30);

// --- lines ---------------------------------------------------------------------------------------
const parsed = new WeakMap();
function linesIn(source) {
  const kept = parsed.get(source);
  if (kept) return kept;
  const out = [], inTables = new Set();
  let held = 0, left = LIMITS.letters;
  const add = (text, where, more) => {
    const t = clean(text).replace(/\s+$/, '');
    if (!t.trim() || left <= 0) return;
    left -= t.length;
    out.push({ text: t.slice(0, 1000), where: where || '', ...more });
  };
  (source.tables || []).forEach((t, k) => {
    if (t.heads?.some((h) => flat(h))) add(t.heads.map(flat).join('\t'), t.where, { table: k, head: true });
    for (const r of t.rows || []) add(r.cells.map(flat).join('\t'), r.where || t.where, { table: k, row: r });
  });
  for (const l of out) inTables.add(flat(l.text));
  // What stands in a table and in the text of the same page is one line, or it would seem to prove itself.
  const fromTables = out.splice(0);
  for (const p of source.passages || []) for (const l of clean(p.text).split('\n')) if (!inTables.has(flat(l))) add(l, p.where);
  out.push(...fromTables);
  let next = false, above = '';
  const open = out.filter((l) => {
    const secret = next || isPrivate(l.text) || (!!above && follows(above, l.text));
    above = secret && !l.table ? l.text : '';
    // "IBAN:" alone, and the number on the next line.
    next = !next && secret && onlyLabel(l.text) && !l.table;
    if (secret) held++;
    return !secret;
  });
  open.forEach((l, i) => (l.n = i));
  const result = { lines: open, held, text: open.map((l) => l.text).join('\n') };
  parsed.set(source, result);
  return result;
}
const linesOf = (source) => linesIn(source).lines.map(({ n, text, where }) => ({ n, text: flat(text), where }));

function quoteOf(line, raw = '') {
  const s = flat(line), at = Math.max(0, s.indexOf(flat(raw))), from = s.length <= 200 ? 0 : Math.max(0, Math.min(at - 60, s.length - 200));
  return blot(s.slice(from, from + 200));
}

// --- one piece of text and what it holds ----------------------------------------------------------
const MAIL = /(?<![\w.+-])[\p{L}\d][\p{L}\d._+-]*@(?:[\p{L}\d-]+\.)+\p{L}{2,}(?![\w@])/giu;
const LINK = /(?<![\w@.])(?:https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)(?<![.,;)])/gi;
const PHONE = /(?<![\d\p{L}.,/-])(?:\+\d{1,3}[ ./-]?)?(?:\(\d{1,5}\)[ ./-]?)?\d{1,5}(?:[ ./-]\d{2,8}){1,4}(?![\d\p{L}])|(?<![\d\p{L}.,/-])(?:\+\d{8,14}|0\d{8,11})(?!\d)/gu;
const CODE = /^#?\s?((?=[\p{Lu}\d./_-]*\d)[\p{Lu}\d][\p{Lu}\d./_-]{0,24}?)(?=[.,;)]*(?:\s|$))/iu;
const phoneOf = (s) => [...s.matchAll(PHONE)].map((m) => m[0]).find((x) => { const n = x.replace(/\D/g, '').length; return n >= 7 && n <= 14 && !dates.all(x).length; }) || '';

let count = 0;
const make = (line, type, role, label, raw, value, more = {}) => ({ id: `v${++count}`, type, role, label: flat(label), raw: flat(raw), value, options: [], currency: '', from: { where: line.where, quote: quoteOf(line.text, raw) }, proof: [], doubt: '', scan: false, weak: false, of: '', n: line.n, ...more });

/** The one that was meant among several amounts behind a label. "VAT 19% on 1,000.00 190.00" proves itself. */
function amountBehind(rest, how, rate) {
  let list = amountsIn(rest, how);
  // "21% VAT on 150.00   31.50": the first one is what it was reckoned from.
  if (list.length === 2 && /^\s*(?:on|of|over|auf|von|aus|sur|de|sobre|su|di)\s*$/i.test(rest.slice(0, list[0].at).replace(/[$€£]|\b(?:EUR|USD|GBP|CHF)\b/g, ''))) return { one: list[1], base: list[0] };
  const said = list.filter((a) => !a.whole || a.currency);
  if (said.length) list = said; // "3 items 129.00"
  if (list.length < 2) return { one: list[0], base: null };
  if (rate && list.length === 2 && list.every((a) => a.value)) {
    const [a, b] = list.map((x) => cents(x.value)), of = (n, t) => Math.abs(n * rate / 100 - t) <= 2;
    if (of(a, b)) return { one: list[1], base: list[0], proven: true };
    if (of(b, a)) return { one: list[0], base: list[1], proven: true };
  }
  const values = [...new Set(list.flatMap((a) => (a.value ? [a.value] : a.options)))];
  if (values.length === 1) return { one: list[0], base: null };
  return { one: { ...list[0], value: '', options: values.slice(0, 4), why: 'Several amounts stand behind this label.' }, base: null };
}

/** What stands behind a label, as the values that it holds. @param strict without a colon the value has to follow at once */
function behind(line, label, info, rest, { how, near, strict }) {
  const r = rest.replace(info.type === 'text' ? /^[\s.:#–|]+(?=[\p{L}\d+=@($€£"“-])/u : /^[\s.:#–=>|-]+(?=[\p{L}\d+($€£"“])/u, (x) => (/[-–]\s?$/.test(x) && /^\s*[-–]$/.test(x) ? x : '')).trim(), out = [], { role, weak } = info, type = info.type;
  const add = (t, ro, raw, value, more) => out.push(make(line, t, ro, label, raw, value, { weak, ...more }));
  if (!r) return out;
  if (type === 'date' || (!type && dates.all(r)[0]?.at === 0)) {
    const [d] = dates.all(r, { near }), before = d && r.slice(0, d.at);
    if (!d || (strict ? !/^(?:\p{L}{2,12}\.?,? )?$/u.test(before) : before.length > 24)) return out;
    add('date', role, d.raw, d.value, { options: d.options, proof: d.proof, doubt: d.why });
    const [t] = dates.times(r.slice(d.end));
    if (t && r.slice(d.end).indexOf(t.raw) < 8) add('time', 'start', t.raw, t.value, { proof: ['one-reading'] });
    return out;
  }
  if (type === 'time') {
    const t = dates.times(r), [d] = dates.all(r, { near });
    if (t[0]) add('time', role, t[0].raw, t[0].value, { proof: ['one-reading'] });
    else if (d && d.at < 4) add('date', '', d.raw, d.value, { options: d.options, proof: d.proof, doubt: d.why });
    return out;
  }
  if (type === 'amount' || (!type && amountsIn(r, how)[0]?.at === 0 && /^(?:\S+\s){0,2}\S+$/.test(r) && /[.,]\d\d(?!\d)|[$€£]|\b(?:EUR|USD|GBP|CHF)\b/.test(r))) {
    const rate = Number((/(\d{1,2}(?:[.,]\d{1,2})?)\s?%/.exec(`${label} ${r}`)?.[1] || '').replace(',', '.')), { one, base, proven } = amountBehind(r, how, role === 'tax' && rate);
    if (role === 'tax' && rate) add('number', 'rate', /\d{1,2}(?:[.,]\d{1,2})?(?=\s?%)/.exec(`${label} ${r}`)[0], String(rate), { proof: ['one-reading'] });
    if (!one || (strict && !/^[^\p{L}\d]*(?:(?:EUR|USD|GBP|CHF|\p{Sc}|\(?\d{1,2}(?:[.,]\d+)?\s?%\)?|\(?\d{1,3} (?:items?|articles?|artikel|positionen|art[íi]culos|articoli|pcs)\)?|incl\.?|inkl\.?|due|of|on|von|auf|sur|de)[\s:]*)*[^\p{L}\d]*$/iu.test(r.slice(0, one.at)))) return out.filter((v) => v.role === 'rate');
    const next = r.slice(one.end), fine = one.value || one.options.length;
    if (fine) add('amount', role, one.raw, one.value, { options: one.options, currency: one.currency || currencyOf(label), proof: one.value ? ['one-reading', ...(proven ? ['sum'] : [])] : [], doubt: one.why || '' });
    if (base) add('amount', 'net', base.raw, base.value, { currency: base.currency, proof: ['one-reading', 'sum'] });
    // A word with letters right behind it says what kind of figure it is: "Total 12.00 kg".
    if (/^\s?(?:kg|g|km|m²|m2|cm|mm|l|ml|pcs|stk|hours?|hrs?|std|points?|punkte?|miles?|nights?)\b/i.test(next)) return out.filter((v) => v.type !== 'amount');
    return out;
  }
  const mails = r.match(MAIL);
  if (type === 'mail' || (!type && mails)) {
    if (mails) mails.slice(0, 3).forEach((m) => add('mail', 'mail', m, m.toLowerCase(), { proof: ['one-reading'] }));
    return out;
  }
  if (type === 'phone') {
    const p = phoneOf(r) || /^\+?[\d ()/.-]{5,20}$/.exec(r)?.[0].trim();
    if (p) add('phone', role, p, p, { proof: ['one-reading'] });
    return out;
  }
  if (type === 'link') {
    const l = r.match(LINK)?.[0] || /^[\p{L}\d-]+(?:\.[\p{L}\d-]+)+(?:\/\S*)?$/u.exec(r)?.[0];
    if (l) add('link', role, l, l, { proof: ['one-reading'] });
    return out;
  }
  if (type === 'number') {
    const m = /^\d{1,6}(?:[.,]\d{1,3})?(?=\s?%|\s|$)/.exec(r);
    if (m) add('number', role, m[0], m[0].replace(',', '.').replace(/^0+(?=\d)/, ''), { proof: ['one-reading'] });
    return out;
  }
  if (type === 'code') {
    const whole = role === 'zip' ? /^(?:\d{4} ?[A-Z]{2}|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}|\d{3} \d{2})(?=\s|$)/.exec(r)?.[0] : '', m = CODE.exec(r), code = whole || m?.[1].replace(/[./_-]+$/, '');
    if (!code || !/\d/.test(code) || dates.all(code).length) return out;
    // "Invoice 2026" is a heading more often than a number.
    if (strict && /^(?:19|20)\d\d$/.test(code) && !/\b(?:n|no|nr|number|nummer|numero|id)$/.test(fold(label))) return out;
    if (role === 'zip' || whole) add('code', role, code, code, { proof: ['one-reading'] });
    else {
      // "RE 2026 0314": the number can go on behind the space, and nobody can tell whether it does.
      const more = /^((?:[\p{Lu}\d./_-]*\d[\p{Lu}\d./_-]*|\p{Lu}{1,4})(?: [\p{Lu}\d./_-]*\d[\p{Lu}\d./_-]*)+)$/u.exec(r)?.[1];
      if (more && !dates.all(more).length && more !== code) add('code', role, more, '', { options: [more, code], doubt: 'I can’t tell where this number ends.' });
      else add('code', role, code, code, { proof: ['one-reading'] });
    }
    const [d] = dates.all(r.slice(code.length), { near: '' });
    if (d && d.at < 20 && role === 'number') add('date', 'date', d.raw, d.value, { options: d.options, proof: d.proof, doubt: d.why, label: '' });
    return out;
  }
  if (strict) return out;
  const text = flat(r).slice(0, 300);
  if (!/[\p{L}\d]/u.test(text)) return out;
  if (!type) {
    const link = text.match(LINK)?.[0], tel = /^[+\d(][\d ()/.-]{7,}$/.test(text) && phoneOf(text), code = /^[\p{Lu}\d./_-]*\d[\p{Lu}\d./_-]*$/u.test(text);
    if (link === text) add('link', '', text, text);
    else if (tel) add('phone', '', tel, tel);
    else if (/^\d{1,6}(?:[.,]\d{1,3})?$/.test(text)) add('number', '', text, text.replace(',', '.').replace(/^0+(?=\d)/, ''));
    else add(code ? 'code' : 'text', '', text, text);
  } else if (role === 'vendor' || role === 'customer') {
    const name = firmIn(text);
    if (/\p{L}/u.test(name)) add('name', role, name, name);
  } else if (role === 'address') out.push(...addressIn(line, text, label));
  else add(type, role, text, text);
  for (const v of out) if (!v.proof.length) v.proof.push('one-reading');
  return out;
}

/** The name of a firm with its legal form, in the letters of the paper, without the address or slogan behind it. */
function firmIn(text) {
  const bits = text.split(/(\s*[;\t|·]\s*|\s{2,}|,\s+)/), [first] = bits, short = papers.shortName(first);
  // "Harbour Print, Ltd": what stands behind the comma still belongs to it when it is a legal form.
  const whole = /^,/.test(bits[1] || '') && bits[2] && papers.shortName(`${first}, ${bits[2]}`) === short ? `${first}, ${bits[2]}` : first;
  return flat(whole).replace(/[,;:!-]+$/, '').trim();
}
// --- addresses -----------------------------------------------------------------------------------
const TOWN = "\\p{Lu}[\\p{L}.'’/ -]{1,40}?";
const PLACES = [
  [new RegExp(`^(?:[A-Z]{1,2}-)?(\\d{4} ?[A-Z]{2}|\\d{4,5})\\s+(${TOWN})(?:,? (?:\\(?[A-Z]{2}\\)?))?$`, 'u'), 1, 2],
  [new RegExp(`^(${TOWN}),? ([A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2})$`, 'u'), 2, 1],
  [new RegExp(`^(${TOWN}),? [A-Z]{2},? (\\d{5}(?:-\\d{4})?)$`, 'u'), 2, 1],
];
const STREETS = [/^\d{1,5}[a-z]?(?:[-/]\d{1,4})?,? (?:bis |ter )?\p{L}[\p{L}.'’ -]{2,40}$/iu, /^\p{L}[\p{L}.'’ -]{2,40}\.?,? (?:n[°º]?\.? ?)?\d{1,4} ?[a-z]?(?:[-/]\d{1,4} ?[a-z]?)?$/iu];
const COUNTRY = /^(?:germany|deutschland|france|frankreich|spain|espa[nñ]a|italy|italia|netherlands|nederland|the netherlands|austria|[öo]sterreich|switzerland|schweiz|suisse|belgium|belgi[ëe]|belgique|united kingdom|uk|great britain|ireland|usa|united states(?: of america)?|canada|poland|polska|portugal|denmark|danmark|sweden|sverige|luxembourg)$/i;
/** "12 Harbour Street, 10115 Berlin" in its pieces. Without a town it stays whole. */
function addressIn(line, text, label = '', of = '') {
  const parts = text.split(/\s*[,;•·|]\s*|\s[–-]\s/).filter(Boolean), out = [], more = { of, proof: ['one-reading'] };
  // US addresses have a comma between the town and its state.
  const lines = parts.flatMap((p, i) => (/^[A-Z]{2} \d{5}/.test(parts[i + 1] || '') ? [`${p}, ${parts[i + 1]}`] : /^[A-Z]{2} \d{5}/.test(p) && i ? [] : [p]));
  const at = lines.findIndex((p) => PLACES.some(([re]) => re.test(p)));
  if (at >= 0) {
    const [re, zip, town] = PLACES.find(([x]) => x.test(lines[at])), m = re.exec(lines[at]), street = lines[at - 1];
    if (street && STREETS.some((s) => s.test(street))) out.push(make(line, 'address', 'street', label, street, street, more));
    out.push(make(line, 'code', 'zip', label, m[zip], m[zip], more), make(line, 'address', 'town', label, m[town].trim(), m[town].trim(), more));
    if (COUNTRY.test(lines[at + 1] || '')) out.push(make(line, 'address', 'country', label, lines[at + 1], lines[at + 1], more));
  }
  if (label || at > 0) out.unshift(make(line, 'address', 'address', label, text, text, more));
  return out;
}

// --- labels and what stands beside or below them ----------------------------------------------------
const COLON = /^([\p{L}(#][^:：]{0,48}?)\s*[:：](?!\/\/)\s*(.*)$/u;
const ITEMS = new Set(['item', 'quantity', 'unit', 'sum']);
const OWN_TAX = /^(?:city|tourist|tourism|occupancy|local|road|eco|environmental|property|income|import|excise|fuel|airport|departure|luxury|stay|visitor|hotel|energy|carbon)$/i;
/** The known words at the end of a longer label: "Harbour Print Invoice no" */
function lastLabel(label) {
  const all = label.split(/\s+/);
  for (let i = 0; i < all.length && i < 5; i++) {
    const text = all.slice(i).join(' '), info = roleOf(text);
    // "City tax" and "import tax" are charges of their own and not the tax on the sum.
    if (i && info.role === 'tax' && OWN_TAX.test(all[i - 1])) return { text: label, info: { role: '', type: 'amount', weak: false } };
    if (info.role && (!i || !info.weak)) return { text, info };
  }
  return { text: label, info: roleOf(label) };
}
const isLabel = (s) => !/\d{3}|@/.test(s) && s.length <= 48 && (/[:：]$/.test(s) || !!roleOf(s).role);

function pairsIn(lines, how, near) {
  const out = [], items = [], done = new Set();
  let list = null; // inside a table of articles: its headings
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (done.has(i)) continue;
    const segs = pieces(line.text), roles = segs.map((s) => roleOf(s));
    // The head of a list of articles. What follows is no pair of label and value, up to the sums below it.
    if (segs.length >= 2 && !segs.some((s) => /\d{2}/.test(s)) && roles.filter((r) => ITEMS.has(r.role)).length >= 1 && roles.filter((r) => r.role).length >= 2) {
      list = segs;
      continue;
    }
    const start = leading(segs[0] || '');
    if (list && segs.length > 1 && !(start && ['total', 'net', 'sub', 'tax', 'shipping', 'discount', 'paid', 'open', 'tip', 'due'].includes(start.role))) {
      const sums = amountsIn(segs.at(-1), how);
      if (sums.length === 1 && sums[0].value && !COLON.test(line.text)) { items.push({ line, text: segs.find((s) => /\p{L}{2}/u.test(s)) || '', amount: sums[0] }); continue; }
    }
    if (list && start) list = null;
    const queue = [...segs];
    // A row of labels, and the values in the next line in the same order.
    const below = () => {
      const j = lines.findIndex((l, k) => k > i && !done.has(k)), next = lines[j];
      if (!next || j > i + 1 || (line.table !== undefined && next.table !== line.table)) return null;
      const under = pieces(next.text);
      return under.length === segs.length && !under.some((s) => isLabel(s) || COLON.test(s)) && under.some((s) => /\d|\p{L}{2}/u.test(s)) ? { j, under, next } : null;
    };
    const bare = segs.every((s) => !/\d{2}/.test(s) && !(/\s\d$/.test(s) && !/(?:line|address|zeile|ligne)\s\d$/i.test(s)) && (isLabel(s) || (segs.length > 1 && s.length <= 30))) && segs.some((s) => isLabel(s)), under = bare && (segs.length === 1 || roles.filter((r) => r.role).length * 2 >= segs.length) && !(line.table !== undefined && !line.head && segs.length === 2) && below();
    if (under && (segs.length > 1 || /[:：]$/.test(segs[0]) || (!roles[0].weak && under.next.text.trim().length < 60))) {
      segs.forEach((s, k) => {
        const label = s.replace(/\s*[:：]$/, ''), info = lastLabel(label).info;
        if (segs.length === 1 && ['customer', 'vendor'].includes(info.role)) return; // a block with an address, see below
        out.push(...behind(under.next, label, info, under.under[k], { how, near }).map((v) => ({ ...v, from: { ...v.from, quote: quoteOf(`${label}: ${under.under[k]}`).length < 4 ? v.from.quote : v.from.quote } })));
      });
      if (segs.length > 1 || !['customer', 'vendor'].includes(roles[0].role)) { done.add(under.j); continue; }
    }
    while (queue.length) {
      const seg = queue.shift();
      if (FIRM_TAX.test(seg)) { if (!/\d{3}/.test(seg)) queue.shift(); continue; }
      const m = COLON.exec(seg);
      let label = '', info = null, rest = '', strict = false;
      if (m && !/\d$/.test(m[1]) || (m && roleOf(m[1]).role)) {
        ({ text: label, info } = lastLabel(m[1]));
        rest = m[2];
        // The next label on the same line: "Date: 14/03/2026 Due: 14/04/2026"
        for (const x of rest.matchAll(/(?<=\s)((?:\S+ ){0,3}\S+?)\s*[:：](?!\/\/)(?=\s|$)/gu)) {
          const words = x[1].split(' ');
          let k = words.findIndex((_, a) => roleOf(words.slice(a).join(' ')).role);
          if (k < 0) k = words.length - 1;
          const at = x.index + words.slice(0, k).join(' ').length + (k ? 1 : 0);
          if (at > 0 && !/\d$/.test(x[1])) { queue.unshift(rest.slice(at)); rest = rest.slice(0, at); break; }
        }
        if (!rest.trim()) {
          rest = queue.length && !isLabel(queue[0]) && !COLON.test(queue[0]) ? queue.shift() : '';
          // Figures in several cells behind one label belong to it, such as rate, base and tax.
          while (info.type === 'amount' && queue.length && /^[^\p{L}]*(?:EUR|USD|GBP|CHF)?[^\p{L}]*$/u.test(queue[0])) rest += `  ${queue.shift()}`;
        }
      } else {
        const own = OWN_TAX.test(seg.split(/\s/)[0]) && /^\S+\s+tax(?:es)?(?!\p{L})/iu.exec(seg), lead = own ? { label: own[0], end: own[0].length, role: '', type: 'amount', weak: false } : leading(seg);
        if (!lead) {
          // A label that he does not know, and its value in the next cell: two cells in all, or a table of pairs.
          if (queue.length === 1 && segs.length === 2 && /\p{L}{2}/u.test(seg) && !/\d{3}/.test(seg) && seg.length < 48 && (line.table !== undefined || amountsIn(queue[0], how).length)) {
            // "Milk    1.20": an article of a receipt as well. It counts in its sum, and stays a pair for whoever asks for it by name.
            const [a] = amountsIn(queue[0], how);
            if (line.table === undefined && a?.value && !a.whole && a.end >= queue[0].trimEnd().length - 2) items.push({ line, text: '', amount: a });
            out.push(...behind(line, seg, roleOf(seg), queue.shift(), { how, near }));
          }
          else if (segs.length === 1) {
            // "Lamp 12.00" on a receipt: an article, or something that has no label that he knows.
            const sums = amountsIn(seg, how), last = sums.at(-1);
            if (last?.value && !last.whole && last.end >= seg.length - 2 && /\p{L}{2}/u.test(seg.slice(0, last.at))) items.push({ line, text: flat(seg.slice(0, sums.length > 1 ? sums[0].at : last.at)), amount: last });
          }
          continue;
        }
        label = lead.label;
        info = lead;
        rest = seg.slice(lead.end);
        strict = true;
        if (info.type === 'amount' && queue.length && /^\s*(?:on|over|auf|von|aus|sur|sobre|su)\s+[^\p{L}]*(?:EUR|USD|GBP|CHF)?[^\p{L}]*$/iu.test(rest)) rest = '';
        if (!rest.trim()) {
          const right = queue.length && !isLabel(queue[0]) && !COLON.test(queue[0]);
          if (!right) continue;
          rest = queue.shift();
          strict = false;
          while (info.type === 'amount' && queue.length && /^[^\p{L}]*(?:EUR|USD|GBP|CHF)?[^\p{L}]*$/u.test(queue[0])) rest += `  ${queue.shift()}`;
        }
      }
      if (!rest.trim()) continue;
      const got = behind(line, label, info, rest, { how, near, strict });
      if (strict && !got.length) {
        // "Total 19% MwSt 12": the first word was not its label. The next one may be.
        const tail = rest.replace(/^\W+/, '');
        if (/\p{L}/u.test(tail)) queue.unshift(tail);
        continue;
      }
      out.push(...got);
      // What is left behind a value that ends by itself can begin with the next label.
      const last = got.filter((v) => v.type !== 'text' && v.type !== 'name' && v.role !== 'rate').at(-1), at = last ? rest.indexOf(last.raw) : -1, tail = at >= 0 ? rest.slice(at + last.raw.length).replace(/^[\s,;.|)]+/, '') : '';
      if (tail && leading(tail) && !leading(tail).weak) queue.unshift(tail);
    }
  }
  return { pairs: out, items };
}

// --- names ---------------------------------------------------------------------------------------
const LINKED = "(?:van|von|der|den|de|del|della|di|da|la|le|du|dos|ter|ten|bin|al|zu|y)";
const NAME = `\\p{Lu}[\\p{L}'’-]+(?: (?:${LINKED}|\\p{Lu}\\.|\\p{Lu}[\\p{L}'’-]+)){1,4}(?![\\p{L}])`;
const WHOLE = new RegExp(`^(?:(?:[Mm]rs?|[Mm]s|[Mm]iss|[Dd]r|[Pp]rof|[Hh]errn?|[Ff]rau|[Mm]me|M|[Ss]r|[Ss]ra|[Ss]ig|[Dd]ott)\\.? )*${NAME}$`, 'u');
function splitName(name) {
  const s = flat(name).replace(/\s*\(.*\)$/, ''), whole = (why) => ({ first: '', last: '', why });
  if (!s) return whole('');
  const said = (x) => x.split(' ').filter((w) => !TITLES.test(w.replace(/\./g, '').toLowerCase()));
  if (/,/.test(s)) {
    const [last, first, more] = s.split(/\s*,\s*/).map((x) => said(x).join(' '));
    if (last && first && !more && first.split(' ').length <= 2) return { first, last, why: '' };
    if (last && !first) return splitName(last); // "Dana Fox, Dr."
    return whole('I can’t tell the first name from the last.');
  }
  const all = said(s);
  if (all.length < 2) return whole('Only one name stands there.');
  if (all.length === 2) return { first: all[0], last: all[1], why: '' };
  const link = all.findIndex((w, i) => i > 0 && new RegExp(`^${LINKED}$`).test(w));
  if (link > 0 && link <= 2 && all.length - link <= 4) return { first: all.slice(0, link).join(' '), last: all.slice(link).join(' '), why: '' };
  if (all.length === 3 && /^\p{Lu}\.$/u.test(all[1])) return { first: `${all[0]} ${all[1]}`, last: all[2], why: '' };
  return whole('I can’t tell where the last name begins.');
}

// --- one record: an invoice, a receipt, a form, a letter ---------------------------------------------
const abs = (v) => Math.abs(cents(v)), money = (n) => (n / 100).toFixed(2);
const near2 = (a, b) => Math.abs(a - b) <= 2;
const TWO_TOTALS = 'More than one line could be the total.';

/** What may come on top of net and tax: the discount is often in the net amount already. */
const extras = (shipping, tip, discount) => new Set([shipping, tip, discount, shipping + tip, shipping + discount, shipping + tip + discount]);
const CHANGE = /^(?:change|change due|ruckgeld|rueckgeld|wechselgeld|zuruck|zurueck|rendu|monnaie rendue|cambio|vuelto|resto|wisselgeld|terug)$/, GIVEN = /^(?:cash|cash tendered|tendered|amount tendered|bar|gegeben|bar gegeben|especes|efectivo|entregado|contanti|contant|ontvangen)$/;
/** Which amount is the total, and what adds up with what. */
function settleSums(pairs, items, how) {
  const of = (role) => pairs.filter((v) => v.role === role && v.type === 'amount'), out = pairs.filter((v) => !['total', 'net', 'tax', 'sub'].includes(v.role) || v.type !== 'amount');
  let totals = of('total');
  if (totals.some((v) => !v.weak)) out.push(...totals.filter((v) => v.weak).map((v) => ({ ...v, role: '' }))), totals = totals.filter((v) => !v.weak);
  const nets = of('net'), subs = of('sub'), taxes = of('tax'), paid = of('paid').filter((v) => v.value), extra = [...of('shipping'), ...of('tip'), ...of('discount')].filter((v) => v.value);
  const list = (vs) => [...new Set(vs.flatMap((v) => (v.value ? [v.value] : v.options)))];
  const net = list([...nets, ...subs]), tax = list(taxes.filter((v) => v.value)), single = tax.map(cents), all = single.reduce((a, b) => a + b, 0);
  const taxSums = [...new Set([...single, all])].filter(() => single.length);
  // "Net 7%" and "Net 19%", each with its tax: only all of them together make the total.
  const parts = nets.every((v) => v.value) ? list(nets) : [], netAll = parts.length > 1 && single.length > 1 ? parts.reduce((a, v) => a + cents(v), 0) : 0;
  const part = (r) => extra.reduce((a, v) => a + (v.role !== r ? 0 : r === 'discount' ? -abs(v.value) : cents(v.value)), 0), adds = [...extras(part('shipping'), part('tip'), part('discount'))], lines = items.reduce((a, x) => a + cents(x.amount.value), 0);
  /** Which net and tax make this total, or null */
  const made = (total) => {
    const t = cents(total), bases = [...net, ...list(totals).filter((v) => v !== total)];
    for (const n of bases) for (const x of taxSums) for (const e of [0, ...adds]) if (x && near2(cents(n) + x + e, t)) return { net: n, tax: x };
    if (netAll && [0, ...adds].some((e) => near2(netAll + all + e, t))) return { net: money(netAll), tax: all };
    // A paper without tax: its articles, or its subtotal and the postage.
    if (!single.length && extra.length) for (const n of net) if (adds.some((e) => near2(cents(n) + e, t))) return { net: n, tax: 0 };
    return null;
  };
  let some = list(totals);
  if (some.some((v) => cents(v))) some = some.filter((v) => cents(v)); // nothing is left to pay, and it still has its total
  // What is left after a deposit is no second total.
  if (some.length > 1) some = some.filter((v) => !some.some((w) => w !== v && paid.some((p) => near2(cents(w) - abs(p.value), cents(v)))));
  let mine = some.length === 1 ? some[0] : '', proof = null;
  if (some.length > 1) {
    const fits = some.filter((v) => made(v));
    if (fits.length === 1) [mine] = fits;
  }
  // What was given less the change is what it cost.
  const given = paid.filter((v) => GIVEN.test(fold(v.label))), change = paid.filter((v) => CHANGE.test(fold(v.label)));
  const handed = (total) => given.some((g) => change.some((c) => near2(abs(g.value) - abs(c.value), cents(total))));
  if (mine) proof = made(mine) || (handed(mine) ? { net: '', tax: 0 } : null) || (items.length && [0, ...adds].some((e) => near2(lines + e, cents(mine))) ? { net: '', tax: 0 } : null);
  if (totals.length) {
    const own = mine ? totals.filter((v) => v.value === mine || v.options.includes(mine)) : totals, [best] = [...own].sort((a, b) => (b.value ? 1 : 0) - (a.value ? 1 : 0));
    if (mine) {
      // It had two readings, and only one of them adds up.
      const settled = !!best.value || !!proof;
      out.push({ ...best, value: settled ? mine : '', options: settled ? [] : best.options, doubt: settled ? '' : best.doubt, proof: settled ? [...new Set([...best.proof, 'one-reading', ...(proof ? ['sum'] : []), ...(own.length > 1 ? ['twice'] : [])])] : [] });
    } else out.push({ ...best, raw: best.raw, value: '', options: some.slice(0, 4), proof: [], doubt: totals.length > 1 ? TWO_TOTALS : best.doubt || TWO_TOTALS });
  }
  const itemsAre = (v) => items.length > 1 && near2(lines, cents(v));
  const put = (vs, role, fits) => {
    for (const v of merged(vs)) {
      const pick = v.value || (fits && v.options.find(fits)) || '', sum = pick && fits?.(pick);
      out.push({ ...v, role, value: pick, options: pick ? [] : v.options, doubt: pick ? '' : v.doubt, proof: pick ? [...new Set([...v.proof, 'one-reading', ...(sum ? ['sum'] : [])])] : v.proof });
    }
  };
  const good = (n) => (!!proof?.net && near2(cents(n), cents(proof.net))) || itemsAre(n);
  // "Total 100, GST 10, Total incl GST 110": the first one is the net amount.
  const under = proof?.tax && !nets.length && !subs.some((v) => v.value === proof.net) && totals.find((v) => v.value === proof.net && v.value !== mine);
  if (under) put([under], 'net', good);
  /** Several lines that only together are the net amount or the tax. */
  const together = (vs) => { const [first] = vs, lines = merged(vs); return { ...first, raw: lines.map((v) => v.raw).join(' + '), value: money(lines.reduce((a, v) => a + cents(v.value), 0)), from: { ...first.from, quote: lines.map((v) => v.from.quote).join(' · ').slice(0, 200) } }; };
  put(proof && netAll && proof.net === money(netAll) ? [together(nets)] : nets, 'net', good);
  // A subtotal is the net amount only when the tax on top of it makes the total.
  const plainNet = subs.filter((v) => !nets.length && v.value && proof?.net === v.value && proof.tax);
  put(plainNet, 'net', good);
  put(subs.filter((v) => !plainNet.includes(v)), 'sub', good);
  // With several rates and a line for all of them, that line is the tax of this paper.
  const whole = single.length > 2 ? tax.find((v) => near2(2 * cents(v), all)) : '', proven = (v) => !!proof?.tax && (near2(cents(v), proof.tax) || near2(all, proof.tax));
  const mineTax = whole ? taxes.filter((v) => v.value === whole) : taxes;
  const added = !whole && single.length > 1 && taxes.every((v) => v.value) && proof?.tax === all;
  put(added ? [together(taxes)] : mineTax, 'tax', proven);
  if (whole) put(taxes.filter((v) => v.value !== whole), '', null);
  // A rate that makes the tax out of the net amount.
  const n = out.find((v) => v.role === 'net' && v.value), t = out.filter((v) => v.role === 'tax' && v.value);
  for (const v of out) if (v.role === 'rate' && n && t.length === 1 && near2(cents(n.value) * Number(v.value) / 100, cents(t[0].value))) {
    v.proof = [...new Set([...v.proof, 'sum'])];
    if (!n.proof.includes('sum')) n.proof = [...n.proof, 'sum'];
    if (!t[0].proof.includes('sum')) t[0].proof = [...t[0].proof, 'sum'];
  }
  return out;
}

const keyOf = (v) => (v.value ? `${v.type}|${v.value.toLowerCase()}` : `${v.type}|${v.options.join()}`);
/** The same value under the same meaning is one, and standing there twice speaks for it. */
function merged(values) {
  const out = [];
  for (const v of values) {
    const same = out.find((o) => o.role === v.role && keyOf(o) === keyOf(v) && (o.role || fold(o.label) === fold(v.label)));
    if (!same) out.push({ ...v });
    else {
      if (same.n !== v.n && !same.proof.includes('twice')) same.proof = [...same.proof, 'twice'];
      if (same.weak && !v.weak) Object.assign(same, { label: v.label, weak: false });
      if (!same.currency) same.currency = v.currency;
    }
  }
  return out;
}

const MADE_OUT = /\b(?:invoice|receipt|issue[ds]?|bill|rechnung\w*|beleg\w*|ausstellung\w*|facture|facturation|emission|factura|emision|expedicion|fattura|emissione|documento|factuur\w*|bon\w*)\b/;
const GREETING = /^(?:dear|hello|hi|sehr geehrte|liebe[r]?|hallo|guten tag|cher|chère|madame|monsieur|bonjour|estimad[oa]s?|querid[oa]s?|hola|gentile|caro|cara|egregio|geachte|beste)\b/i;
function whatIs(source, text) {
  if (source.what) return source.what;
  const t = text.slice(0, 6000);
  if (/\b(?:receipt|quittung|kassenbon|kassenzettel|ticket de caisse|re[çc]u|scontrino|ricevuta|kassabon|kwitantie|recibo)\b/i.test(t)) return 'receipt';
  if (/\b(?:invoice|rechnung|facture|factura|fattura|factuur|faktura|rechnungs-?(?:nr|nummer|datum)|factuur-?(?:nr|nummer|datum))\b/i.test(t)) return 'invoice';
  if (source.kind === 'mail') return 'mail';
  if (t.split('\n').some((l) => GREETING.test(l.trim()))) return 'letter';
  if (source.fields?.length > 2) return 'form';
  return source.tables?.length ? 'table' : '';
}

const PAY_BY = /(?:(?:pay|transfer|payable|payment|settle)\b.{0,40}\b(?:by|before|until)|(?:zahl|[üu]berweis|begleich|betrag)\p{L}*\b.{0,40}\bbis(?: zum| sp[äa]testens(?: zum)?)?|(?:pay|r[ée]gl)\p{L}*\b.{0,40}\bavant le|(?:pag|abon)\p{L}*\b.{0,40}\bantes del?|(?:pag|vers)\p{L}*\b.{0,40}\bentro il|beta\p{L}*\b.{0,40}\bv[óo]{1,2}r)\s*$/iu;
function one(source, near, { lines, text } = linesIn(source)) {
  const how = { dec: decOf(text) }, { pairs, items } = pairsIn(lines, how, near), title = pairs.some((v) => v.role === 'total' || v.role === 'net') ? Paper.sortOf(lines) : '', told = whatIs(source, text), what = title && !['invoice', 'receipt'].includes(told) ? 'invoice' : told;
  // "To: Dana Fox" is the end of something in a calendar, and the customer on an invoice.
  if (what === 'invoice' || what === 'receipt') for (const l of lines) {
    const name = /^\s*to\s*:\s*(\p{Lu}[^\d:]{2,50})$/iu.exec(l.text)?.[1];
    const under = /^\s*to\s*:?\s*$/i.test(l.text) && lines[lines.indexOf(l) + 1]?.text.trim();
    if (under && /^\p{Lu}[^\d:]{2,50}$/u.test(under) && !pairs.some((v) => v.role === 'customer')) pairs.push(...behind(lines[lines.indexOf(l) + 1], 'To', { role: 'customer', type: 'name', weak: false }, under, { how, near }));
    if (name && !pairs.some((v) => v.role === 'customer')) pairs.push(...behind(l, 'To', { role: 'customer', type: 'name', weak: false }, name, { how, near }));
  }
  // What the source states itself, such as the boxes of a form. Their names are labels like any other.
  (source.fields || []).forEach((f) => {
    const value = clean(f.value), label = clean(f.label), line = { text: `${label}: ${value}`, where: f.where || '', n: -1 };
    if (!value.trim() || isPrivate(line.text) || codeColumn(label)) return;
    if (source.kind === 'mail' && /^(?:from|to|cc|sender|von|an|de|à|da|para|van|aan)$/i.test(label.trim())) {
      const [p] = peopleIn(line, value);
      if (p && /^(?:from|sender|von|de|da|van)$/i.test(label.trim())) pairs.push(...p.map((v) => ({ ...v, of: 'sender', label })));
      return;
    }
    pairs.push(...behind(line, label, lastLabel(label).info, value, { how, near }));
  });
  let values = settleSums(pairs, items, how);
  values = [...merged(values.filter((v) => !(v.type === 'amount' && ['total', 'net', 'tax', 'sub'].includes(v.role)))), ...values.filter((v) => v.type === 'amount' && ['total', 'net', 'tax', 'sub'].includes(v.role))];

  // The day of the paper: the label that names the paper beats a bare "Date".
  const issued = values.filter((v) => v.role === 'date'), named = issued.filter((v) => MADE_OUT.test(fold(v.label)));
  if (issued.length > 1 && named.length === 1) issued.forEach((v) => v !== named[0] && (v.role = ''));
  const read = papers.read(text), free = [];
  const taken = new Set(values.filter((v) => v.type === 'date').map((v) => `${v.n}|${v.raw}`));
  for (const l of lines) for (const d of dates.all(l.text)) if (!taken.has(`${l.n}|${flat(d.raw)}`)) free.push(make(l, 'date', '', '', d.raw, d.value, { options: d.options, proof: d.proof, doubt: d.why }));
  // "Please transfer it by 5 May": the day to pay by, in a sentence.
  if (what === 'invoice' && !values.some((v) => v.role === 'due')) for (const v of free) { const l = lines.find((x) => x.n === v.n); if (l && PAY_BY.test(l.text.slice(0, l.text.indexOf(v.raw)))) { v.role = 'due'; values.push(v); break; } }
  const seen = new Set(values.filter((v) => v.type === 'date').map(keyOf)), loose = merged(free).filter((v) => !seen.has(keyOf(v)));
  if (!values.some((v) => v.role === 'date') && loose.length) {
    const mine = (read.date && loose.find((v) => v.value === read.date)) || (loose.length === 1 && !values.some((v) => v.type === 'date') ? loose[0] : null);
    if (mine) {
      mine.role = 'date';
      if (loose.length > 1 || values.some((v) => v.type === 'date')) mine.doubt ||= 'The paper has more than one date, and none is marked as its own.';
    }
  }
  // One that stands on its own line as well as behind its label was read twice.
  for (const v of values) if (v.type === 'date' && v.value && free.some((f) => f.value === v.value && f.n !== v.n) && !v.proof.includes('twice')) v.proof = [...v.proof, 'twice'];
  values.push(...loose.slice(0, 20));

  // Who made it out.
  const places = blocks(lines, values);
  if (!values.some((v) => v.role === 'vendor' && !v.weak) && ['invoice', 'receipt', ''].includes(what)) {
    const paper = what === 'invoice' || what === 'receipt' || values.some((v) => v.role === 'total' && !v.weak), name = paper && (read.vendor || papers.vendorOf(text)), at = name && lines.find((l) => l.text.toLowerCase().includes(name.toLowerCase()));
    if (name) {
      const full = at ? firmIn(at.text.slice(at.text.toLowerCase().indexOf(name.toLowerCase()))) : name, own = papers.shortName(full).toLowerCase() === name.toLowerCase() ? full : at.text.substr(at.text.toLowerCase().indexOf(name.toLowerCase()), name.length);
      values.push(make(at || lines[0], 'name', 'vendor', '', own, own, { proof: ['paper'] }));
    }
    else if (paper) {
      const head = lines.slice(0, 4).find((l) => /^\p{Lu}/u.test(l.text.trim()) && !/\d|[:@]/.test(l.text) && l.text.trim().length < 45 && !leading(l.text) && !/\b(?:invoice|receipt|rechnung|quittung|facture|factura|fattura|factuur|bon|ticket|copy|page|note|gutschrift|avoir|nota|scontrino|ricevuta|re[çc]u|recibo|beleg|thank you|danke|merci)\b/i.test(l.text));
      if (head) { const n = firmIn(head.text.trim()); values.push(make(head, 'name', 'vendor', '', n, n, { doubt: 'It stands at the top, but nothing says that it is the sender.' })); }
    }
  }
  whose(values, places, lines);
  values.push(...places);
  // Addresses for mail and phones that stand alone.
  const loner = (type, find) => {
    const have = new Set(values.filter((v) => v.type === type).map((v) => v.value.replace(/[^\p{L}\d@.]/gu, '')));
    for (const l of lines) for (const x of find(l.text)) if (!have.has(x.toLowerCase().replace(/[^\p{L}\d@.]/gu, ''))) {
      have.add(x.toLowerCase().replace(/[^\p{L}\d@.]/gu, ''));
      values.push(make(l, type, type, '', x, type === 'mail' ? x.toLowerCase() : x, { proof: ['one-reading'] }));
    }
  };
  loner('mail', (s) => s.match(MAIL) || []);
  if (!values.some((v) => v.type === 'phone')) loner('phone', (s) => (/\+\d|\b(?:tel|phone|mob)/i.test(s) ? [phoneOf(s)].filter(Boolean) : []));
  // "Dana Fox" right above her address is whose it is.
  if (!['invoice', 'receipt'].includes(what) && !values.some((v) => ['person', 'first', 'last'].includes(v.role))) {
    const mails = values.filter((v) => v.type === 'mail'), above = mails.length === 1 && lines[lines.findIndex((l) => l.n === mails[0].n) - 1], name = above ? above.text.trim().replace(/[,;.]$/, '') : '';
    // On a business card the name is at the top, and the address for mail says that it is hers.
    const card = !isName(name) && mails.length === 1 && lines.length <= 14 && lines.find((l) => isName(l.text.trim()) && fold(l.text).split(' ').some((w) => w.length > 2 && mails[0].value.split('@')[0].split(/[._+-]/).includes(w))), firm = card && papers.vendorOf(text);
    if (name && isName(name)) values.push(make(above, 'name', 'person', '', name, name, { proof: ['one-reading', 'mail'] }));
    else if (card) values.push(make(card, 'name', 'person', '', card.text, flat(card.text), { proof: ['one-reading', 'mail'] }));
    const at = firm && lines.find((l) => l.text.includes(firm));
    if (at && !values.some((v) => ['company', 'vendor'].includes(v.role))) values.push(make(at, 'name', 'company', '', firmIn(at.text.trim()), firmIn(at.text.trim()), { proof: ['paper'] }));
  }
  if (!['invoice', 'receipt'].includes(what) && !values.some((v) => ['person', 'first', 'last', 'customer'].includes(v.role))) {
    const [home, other] = places.filter((v) => v.role === 'street'), above = home && !other && lines[home.n - 1], name = above?.text.trim() || '';
    if (isName(name)) values.push(make(above, 'name', 'person', '', name, name, { doubt: 'It stands above the address, and nothing says that it is a person.' }));
  }
  for (const x of items.filter((i) => i.text).slice(0, 60)) values.push(make(x.line, 'amount', 'sum', x.text, x.amount.raw, x.amount.value, { currency: x.amount.currency, proof: ['one-reading'] }));
  if (items.length === 1 && items[0].text) values.push(make(items[0].line, 'text', 'item', '', items[0].text, items[0].text, { proof: ['one-reading'] }));

  values = dates.settle(values);
  if (values.filter((v) => v.currency).length) {
    const coins = new Set(values.map((v) => v.currency).filter(Boolean)), [coin] = coins;
    // One currency on the whole paper is the currency of all its amounts.
    if (coins.size === 1) for (const v of values) if (v.type === 'amount') v.currency = coin;
  }
  return { rows: values.length ? [seenTwice(values, source, lines).slice(0, 200)] : [], what, sort: title };
}

const TWO_FIRMS = 'More than one firm stands on it, and nothing says which one sent it.';
/** Two firms on one paper: one has sent it, and the other is the one who reads it, perhaps the user. */
function whose(values, places, lines) {
  const at = values.findIndex((v) => v.role === 'vendor' && !v.label), old = values[at];
  if (!old) return;
  const customers = [...values, ...places].filter((v) => v.role === 'customer' && v.value).map((v) => v.value), { names, sure } = Paper.senderOf(lines, customers), [best] = names;
  const same = (a, b) => vendorKey(a) === vendorKey(b);
  // The one it is billed to stands at the top, and the firm below its sums.
  if (old.doubt && customers.some((c) => same(c, old.value))) return void values.splice(at, 1, ...(best ? [make(best.line, 'name', 'vendor', '', best.name, best.name, { doubt: sure ? '' : 'Nothing says for certain that it is the sender.', proof: sure ? ['paper'] : [] })] : []));
  if (!best) return;
  if (names.length < 2) {
    // It stands at the top, and its own numbers or its site speak for it.
    if (same(best.name, old.value) && best.points && old.doubt) Object.assign(old, { doubt: '', proof: ['paper'] });
    return;
  }
  const others = names.some((n) => same(n.name, old.value)) || old.doubt ? names : [{ name: old.value, line: lines.find((l) => l.n === old.n) || lines[0], points: 0 }, ...names];
  // What was told by "Receipt from" stays, unless another one has more to say for itself.
  if (sure) values[at] = make(best.line, 'name', 'vendor', '', best.name, best.name, { proof: ['paper'] });
  else values[at] = make(others[0].line, 'name', 'vendor', '', others[0].name, '', { options: others.slice(0, 4).map((n) => n.name), doubt: TWO_FIRMS });
  // The address at the top belongs to whoever stands above it.
  const head = names.reduce((a, b) => (b.at < a.at ? b : a));
  if (!sure || !same(head.name, best.name)) for (const v of places) if (v.of === 'vendor') v.of = '';
}

/** For a scan: what stands there more than once, and what the recognition was not sure of. */
function seenTwice(values, source, lines) {
  const unsure = new Set((source.unsure || []).map((w) => w.toLowerCase().replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')).filter(Boolean));
  const times = new Map();
  if (source.scanned) for (const l of lines) {
    const here = new Set([...amountsIn(l.text).filter((a) => a.value && !a.whole).map((a) => `amount|${a.value}`), ...dates.all(l.text).filter((d) => d.value).map((d) => `date|${d.value}`), ...(l.text.match(/[\p{Lu}\d][\p{Lu}\d./_-]*\d[\p{Lu}\d./_-]*/giu) || []).map((c) => `code|${c.replace(/[./_-]+$/, '').toLowerCase()}`)]);
    for (const k of here) times.set(k, (times.get(k) || 0) + 1);
  }
  return values.map(({ n, ...v }) => {
    if (!source.scanned) return v;
    const out = { ...v, scan: true }, twice = v.value && times.get(`${v.type}|${v.value.toLowerCase()}`) > 1;
    if (twice && !v.proof.includes('twice')) out.proof = [...v.proof, 'twice'];
    if (unsure.size && v.raw.toLowerCase().split(/\s+/).some((w) => unsure.has(w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')))) out.doubt = 'This is hard to read on the scan.';
    return out;
  });
}

/** Blocks of an address: whose they are is told by the label above them, or by standing on top with the sender. */
function blocks(lines, values) {
  const out = [], taken = new Set(values.filter((v) => ['street', 'zip', 'town'].includes(v.role)).map((v) => v.value));
  let whose = '', since = 9, named = values.some((v) => v.role === 'customer');
  lines.forEach((l, i) => {
    if (l.table !== undefined) return;
    const t = l.text.trim(), lead = leading(t), m = COLON.exec(t), role = (m ? roleOf(m[1]) : lead?.end === t.length ? lead : null)?.role;
    since++;
    if (role === 'customer' || role === 'vendor') {
      [whose, since] = [role, 0];
      const next = lines[i + 1]?.text.trim() || '';
      // The name stands below its label.
      if (role === 'customer' && !named && !(m && m[2]) && /^\p{Lu}/u.test(next) && !/\d|:/.test(next) && next.length < 60) {
        named = true;
        const name = firmIn(next);
        out.push(make(lines[i + 1], 'name', 'customer', m ? m[1] : t, name, name, { proof: ['one-reading'] }));
      }
      return;
    }
    if (since > 6) whose = '';
    const got = addressIn(l, t, '', whose || (i < 8 && !named ? 'vendor' : ''));
    if (!got.some((v) => v.role === 'town')) return;
    const [zip, town] = ['zip', 'town'].map((r) => got.find((v) => v.role === r));
    if (/^\d{4}$/.test(zip.value) && !got.some((v) => v.role === 'street') && !STREETS.some((s) => s.test(lines[i - 1]?.text.trim() || ''))) return; // "2026 March" is no town
    const before = lines[i - 1]?.text.trim() || '', street = !got.some((v) => v.role === 'street') && STREETS.some((s) => s.test(before)) ? make(lines[i - 1], 'address', 'street', '', before, before, { proof: ['one-reading'], of: got[0].of }) : null;
    if (taken.has(zip.value) && taken.has(town.value)) return;
    taken.add(zip.value).add(town.value);
    out.push(...(street ? [street] : []), ...got.filter((v) => v.role !== 'address'));
    const land = lines[i + 1]?.text.trim() || '';
    if (COUNTRY.test(land) && !got.some((v) => v.role === 'country')) out.push(make(lines[i + 1], 'address', 'country', '', land, land, { proof: ['one-reading'], of: got[0].of }));
    if (street) out.push(make(l, 'address', 'address', '', `${before}, ${t}`, `${before}, ${t}`, { proof: ['one-reading'], of: got[0].of }));
  });
  return out;
}

// --- people --------------------------------------------------------------------------------------
/** All people in a line that also has their addresses: "Dana Fox <dana@example.com>; Marco Bell, marco@example.com" */
function peopleIn(line, text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(MAIL)) {
    const before = text.slice(from, m.index), name = new RegExp(`(${NAME}|\\p{Lu}[\\p{L}'’-]+, \\p{Lu}[\\p{L}'’-]+)["”']?(?: ?\\([^()]{1,40}\\))?[\\s,;:(<\\[–-]*(?:mailto:)?$`, 'u').exec(before)?.[1];
    from = m.index + m[0].length;
    const row = [], mail = m[0].toLowerCase();
    if (name) row.push(make(line, 'name', 'person', '', name, name, { proof: ['one-reading', 'mail'] }));
    row.push(make(line, 'mail', 'mail', '', m[0], mail, { proof: ['one-reading'] }));
    const rest = text.slice(from).split(MAIL)[0], tel = phoneOf(rest) || phoneOf(before);
    if (tel) row.push(make(line, 'phone', 'phone', '', tel, tel, { proof: ['one-reading'] }));
    out.push(row);
  }
  return out;
}
const CLOSING = /^(?:(?:kind |best |warm )?regards|best wishes|yours (?:sincerely|faithfully)|sincerely|thanks|many thanks|cheers|mit freundlichen gr[üu][ßs]en|viele gr[üu][ßs]e|liebe gr[üu][ßs]e|cordialement|bien [àa] vous|saludos|un saludo|cordiali saluti|met vriendelijke groet)\b/i;
const NOT_NAMES = /\b(?:street|road|avenue|stra[ßs]e|platz|city|school|hall|room|party|dinner|meeting|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december|gmbh|ltd|inc|llc|dear|hello|please|thank|the|guest|list|new|project|team|company|office|centre|center|invoice|sheet)\b/i;
const OPENER = /^(?:also|and|with|as well as|then|plus|both|auch|sowie|mit|aussi|avec|tambi[ée]n|con|anche|ook|met|hi|hello|dear|invite|add|please)\s+/iu;
const isName = (s) => WHOLE.test(s) && !NOT_NAMES.test(s);
function people(source) {
  const { lines } = linesIn(source), rows = [];
  const table = tableOf(source, (heads) => heads.some((h) => ['person', 'first', 'last', 'mail', 'customer'].includes(roleOf(h).role)));
  if (table) return asRows(source, table);
  let closed = false;
  const body = lines.filter((l) => l.table === undefined);
  const names = body.map((l) => /^\s*(?:[-*•·–]|\d{1,3}[.)])?\s*(.+?)[,;.]?\s*$/.exec(l.text)?.[1] || '');
  body.forEach((l, i) => {
    if (CLOSING.test(l.text.trim())) closed = true;
    const withMail = peopleIn(l, l.text);
    if (withMail.length) {
      if (closed && rows.length) return;
      const [first] = withMail, before = rows.at(-1);
      // The name stands in the line above its address.
      if (withMail.length === 1 && first[0].role !== 'person' && isName(names[i - 1] || '')) {
        if (before?.length === 1 && before[0].value === names[i - 1]) rows.pop();
        first.unshift(make(body[i - 1], 'name', 'person', '', names[i - 1], names[i - 1], { proof: ['one-reading', 'mail'] }));
      }
      return void rows.push(...withMail);
    }
    if (closed || GREETING.test(l.text.trim())) return;
    const bullet = /^\s*(?:[-*•·–]|\d{1,3}[.)])\s/.test(l.text), [head, ...rest] = names[i].split(/\s*(?:\t| {2,}|\s[–-]\s|[,;(])\s*/), alone = isName(names[i]) ? names[i] : bullet && isName(head) ? head : '';
    if (alone && (bullet || isName(names[i - 1] || '') || isName(names[i + 1] || ''))) {
      const tel = phoneOf(rest.join(' '));
      return void rows.push([make(l, 'name', 'person', '', alone, alone, { proof: ['one-reading'] }), ...(tel ? [make(l, 'phone', 'phone', '', tel, tel, { proof: ['one-reading'] })] : [])]);
    }
    for (const m of l.text.matchAll(new RegExp(`(?:${NAME})(?:(?:,| and| und| et| y| e| en| &|, and) (?:${NAME}))+`, 'gu'))) {
      for (const n of m[0].replace(OPENER, '').split(/,? (?:and|und|et|y|e|en|&) |, /)) if (isName(n)) rows.push([make(l, 'name', 'person', '', n, n, { proof: ['one-reading'], doubt: 'I picked this name out of a sentence.' })]);
    }
  });
  if (!rows.length) for (const f of source.fields || []) {
    const line = { text: `${f.label}: ${f.value}`, where: f.where || '', n: -1 };
    if (!isPrivate(line.text)) rows.push(...peopleIn(line, clean(f.value)));
  }
  const seen = new Set();
  return rows.filter((r) => { const k = (r.find((v) => v.type === 'mail') || r[0]).value.toLowerCase(); return !seen.has(k) && seen.add(k); });
}

/** The end of a line that goes on with a date in the next one. A line of a list begins with its date. */
const AWAITS = /(?<!\p{L})(?:on|the|by|until|till|from|and|to|am|den|der|dem|bis|ab|vom|und|le|du|au|et|jusqu['’]au|el|del|al|hasta|y|il|dal|entro|e|op|tot|van|en)$/iu;
// --- dates with what happens on them ---------------------------------------------------------------
/** Sentences, also where the lines of a letter break in the middle of them. */
function sentences(lines) {
  const out = [];
  let open = null;
  for (const l of lines) {
    if (l.table !== undefined) { out.push(l); continue; }
    const t = l.text.trim(), goesOn = open && !GREETING.test(open.text) && !/[.!?:;]$/.test(open.text) && (/^[\p{Ll}\d(]/u.test(t) || open.text.length > 55) && !(open.dated && STREETS.some((s) => s.test(t.split(/\s*[,;]/)[0]))) && (dates.all(t)[0]?.at !== 0 || AWAITS.test(open.text)) && !/^(?:[-*•·–]|\d{1,2}[.)])\s/.test(t) && pieces(l.text).length === 1 && open.where === l.where && open.plain;
    if (goesOn) open.text += ` ${t}`;
    else out.push((open = { text: t, where: l.where, n: l.n, plain: pieces(l.text).length === 1, dated: dates.all(t).length > 0 }));
  }
  return out.flatMap((l) => (l.table !== undefined ? [l] : l.text.split(/(?<=\p{L}{3}[.!?]|\d{4}[.!?]|\d\d:\d\d[.!?])\s+(?=\p{Lu})/u).map((text) => ({ ...l, text }))));
}
const PREP = /(?:[\s,:;–-]|(?<!\p{L})(?:on|at|is|are|was|be|will|takes?|taking|place|held|happens?|starts?|begins?|by|until|till|from|for|the|am|um|den|der|dem|bis|ab|vom|ist|sind|findet|finden|beginnt|statt|wird|werden|le|du|au|est|sont|aura|auront|lieu|se|commence|el|la|los|es|son|ser[áa]|tendr[áa]|lugar|il|è|sono|si|terr[àa]|svolge|op|vindt|plaats|wordt|gehouden|de|het|mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo|luned[ìi]|marted[ìi]|mercoled[ìi]|gioved[ìi]|venerd[ìi]|sabato|domenica|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag))+$/iu;
const LEAD = /^(?:(?:please note(?: that)?|note(?: that)?|we (?:would like to )?invite you to|you are invited to|join us for|and|the|our|your|a|an|der|die|das|ein|eine|unser(?:e|en)?|wir laden sie (?:herzlich )?(?:zu[mr]?|ein)|le|la|les|l['’]|notre|nous vous invitons (?:à|au)|el|los|las|nuestr[oa]|il|lo|gli|nostr[oa]|de|het|een|onze)\s+)+/iu;
const HALL = /\b(?:hall|room|school|office|street|road|centre|center|building|library|theat(?:re|er)|church|caf[ée]|restaurant|hotel|house|floor|gym|garden|park|stadium|clinic|raum|saal|aula|schule|b[üu]ro|halle|bibliothek|kirche|haus|turnhalle|salle|[ée]cole|bureau|mairie|biblioth[èe]que|sala|escuela|oficina|biblioteca|scuola|ufficio|palestra|zaal|school|kantoor|bibliotheek)\b/i;
const IN = /(?<!\p{L})(?:in|at|im|beim?|zur?|zum|dans|à|au|aux|en|a|al|nella?|nell['’]|presso|te|op)\s+((?:the|der|dem|den|la|le|l['’]|el|il|de|het)\s+)?([\p{L}\d][\p{L}\d'’&. -]{2,50}?)(?=[.,;!?)]|\s(?:at|on|from|um|am|ab|à|le|el|il|om|op|and|und|et|y|e|en)\s|$)/giu;
const OFF = /^(?:latest|least|noon|night|midnight|all|once|advance|writing|person|time|case|order|spring|summer|autumn|winter|total|general|fact|particular|addition|spätestens|voraus|pers[oö]n\w*)\b/i;

const AND = /^\s*(?:[,/&]|and|und|et|y|e|en)\s*(?:the |den |on |am )?$/i;
const UPTO = /^\s*(?:[-–—]|to|until|till|through|bis(?: zum)?|au|jusqu['’]au|al|hasta el|tot(?: en met)?)\s*(?:the |den |dem )?(?:\p{L}{2,10},? )?$/iu;
/** Words before a date that say that something is done then: that line is not the head of a letter. */
const HAPPENS = /\b(?:by|due|on|until|till|before|from|deadline|exam|test|closed|open|start|starts|begins?|ends?|frist|bis|am|ab|avant|antes|entro|v[óo][óo]r)\b/i;
function withDates(source, near) {
  const { lines } = linesIn(source), rows = [];
  const table = tableOf(source, (heads) => heads.some((h) => ['date', 'start', 'birth', 'due', 'delivery'].includes(roleOf(h).role) || roleOf(h).type === 'date') && heads.length > 1);
  if (table) return dates.settle(asRows(source, table).flat()).reduce((all, v) => { (all[v.row] ||= []).push(v); return all; }, []).filter(Boolean).filter((r) => r.some((v) => v.type === 'date'));
  const every = sentences(lines).map((l) => ({ ...l, found: dates.all(l.text, { spans: true }) }));
  // The day of the letter itself: alone in its line, or behind a town.
  // "Hand it in by 5 June" is no such line, and what is still to come is what happens and not when it was written.
  const top = every.slice(0, 15), hello = top.findIndex((l) => GREETING.test(l.text));
  const head = top.find((l, i) => l.found.length === 1 && (i < hello || !(l.found[0].value > near)) && /^(?:\p{Lu}[\p{L}.-]*(?: \p{L}[\p{L}.-]*){0,2}(?:, ?| (?=(?:den|le) )))?(?:(?:[Dd]en|[Ll]e|[Tt]he|[Dd]ate|[Dd]atum|[Ff]echa|[Dd]ata)[: ]+)?(?:\p{L}{2,12},? )?$/u.test(l.text.slice(0, l.found[0].at)) && !HAPPENS.test(l.text.slice(0, l.found[0].at)) && l.text.slice(l.found[0].end).trim().length < 3);
  const written = head?.found[0].value || '', base = written || near;
  every.forEach((l, at) => {
    if (l === head) return;
    const found = dates.all(l.text, { near: base, spans: true }), clocks = dates.times(l.text);
    // "From 20 July to 31 July 2026" is one thing with two ends, and the year behind the second counts for both.
    const ends = (i) => found[i + 1] && UPTO.test(l.text.slice(found[i].end, found[i + 1].at));
    found.forEach((d, i) => {
      if (i && ends(i - 1)) return;
      const last = ends(i) ? found[i + 1] : null;
      if (last?.value && d.value && d.why === dates.NO_YEAR) { const y = Number(last.value.slice(0, 4)), day = d.value.slice(4); d = { ...d, value: `${`${y}${day}` > last.value ? y - 1 : y}${day}`, proof: ['one-reading'], why: '' }; }
      if (written && d.value && d.value < written) return; // "your letter of 3 March"
      const from = i ? found[i - 1].end : 0, stop = last || d, to = found[i + (last ? 2 : 1)]?.at ?? l.text.length, own = clocks.filter((t) => t.at >= stop.end && t.at < to), some = own.length ? own : found.length === 1 ? clocks.slice(0, 2) : [];
      let also = null;
      const row = [], day = dates.weekdayBeside(l.text, d.raw), fits = d.why === dates.NO_YEAR && day && dates.weekdayOf(d.value) === day;
      row.push(make(l, 'date', 'date', '', d.raw, d.value, { options: d.options, proof: fits ? ['weekday'] : d.proof, doubt: fits ? '' : d.why }));
      const [a, b] = some, range = b && /^\s*(?:[-–—]|to|until|till|bis|à|a|alle|tot|h)\s*(?:die )?$/i.test(l.text.slice(a.end, b.at));
      if (a) row.push(make(l, 'time', 'start', '', a.raw, a.value, { proof: ['one-reading'] }));
      if (range) row.push(make(l, 'time', 'end', '', b.raw, b.value, { proof: ['one-reading'] }));
      if (last) {
        const both = l.text.slice(d.at, last.end);
        row.push(make(l, 'date', 'until', '', last.raw, last.value, { options: last.options, proof: last.proof, doubt: last.why }), make(l, 'text', 'note', '', both, both, { proof: ['one-reading'] }));
      }
      // Alone in its line, a date belongs to the heading above it.
      const over = found.length === 1 && !/\p{L}{2}/u.test(clocks.reduceRight((s, c) => s.slice(0, c.at) + s.slice(c.end), l.text).replace(d.raw, '').replace(PREP, '')) && every[at - 1];
      if (over && !over.found.length && over.text.length <= 60 && !GREETING.test(over.text) && over.table === undefined) row.unshift(make(over, 'text', 'title', '', over.text, flat(over.text), { doubt: 'It stands in the line above the date.' }));
      else if (i && rows.at(-1)?.[0].n === l.n && AND.test(l.text.slice(from, d.at))) row.unshift({ ...rows.at(-1)[0] }), (also = rows.at(-1)); // "on 5 and 12 June at 6 pm"
      else row.unshift(titleOf(l, l.text.slice(from, d.at), l.text.slice(stop.end, to)));
      // "At 2 pm in the main hall": the time is no part of the place.
      const tail = clocks.reduce((s, c) => (c.at >= stop.end && c.at < to ? s.slice(0, c.at) + ','.repeat(c.end - c.at) + s.slice(c.end) : s), l.text).slice(stop.end, to), place = [...tail.matchAll(IN)].find((m) => !OFF.test(m[2]) && !/^\d+(?:[:.]\d\d)?\s*(?:am|pm|uhr|h)?$/i.test(m[2]) && !dates.all(m[2]).length);
      // "18:00, Town Library": behind a comma it needs no "in".
      const named = place && (HALL.test(place[2]) || /^\p{Lu}/u.test(place[2])) ? place[2] : tail.split(/\s*[,;|]\s*/).slice(1).find((x) => HALL.test(x) && /^\p{Lu}/u.test(x) && x.length < 50 && !/\d{3}/.test(x))?.replace(/[.!]+$/, '');
      if (named) row.push(make(l, 'text', 'place', '', named, named.trim(), { proof: ['one-reading'] }));
      // The time and the place behind the second day are those of the first too.
      if (also) also.push(...row.filter((v) => ['start', 'end', 'place'].includes(v.role) && !also.some((o) => o.role === v.role)));
      rows.push(row);
    });
  });
  const flatRows = dates.settle(rows.flatMap((r, i) => r.map((v) => ({ ...v, row: i })))), out = rows.map((_, i) => flatRows.filter((v) => v.row === i).map(({ row, ...v }) => v)), seen = new Set();
  return out.filter((r) => { const k = r.map((v) => v.value || v.options.join()).join('|').toLowerCase(); return !seen.has(k) && seen.add(k); });
}
/** What it is about: the words before the date, else those behind it. They are taken from the line as they stand. */
function titleOf(line, before, after) {
  const tidy = (s) => flat(s).replace(/^(?:[-*•·–]|\d{1,2}[.)])\s+/, '').replace(/^[\s,:;.–-]+/, '');
  let title = tidy(before);
  for (let was = ''; was !== title;) (was = title), (title = title.replace(PREP, ''));
  title = title.replace(LEAD, '');
  let sure = !!title && title.split(' ').length <= 8 && !/[.!?,;]/.test(title);
  if (!title) {
    // "24 June: Summer concert, 18:00" and "24 June, 18:00 – Summer concert"
    // "14.05.2026 19:30 Uhr Rehearsal": a time in between is none of it.
    const rest = dates.times(after).reverse().reduce((t, c) => `${t.slice(0, c.at)} | ${t.slice(c.end).replace(/^\s*(?:uhr|h|hrs|o['’]clock|heures?|horas?|ore|uur)(?!\p{L})/iu, '')}`, after);
    const parts = rest.split(/[.;,|]|\s[–-]\s|:\s/).map((x) => flat(x).replace(/^[-–:]\s*/, '')).filter((x) => /\p{L}{3}/u.test(x) && !(HALL.test(x) && x.split(' ').length < 4));
    title = (parts[0] || '').replace(IN, '').trim().replace(LEAD, '');
    sure = !!title && title.split(' ').length <= 8 && /^\s*[-–:,|]/.test(rest);
  }
  const text = (title || flat(line.text)).slice(0, 90).trim(), raw = flat(line.text).includes(text) ? text : flat(line.text).slice(0, 90);
  return make(line, 'text', 'title', '', raw, /^\p{Ll}/u.test(text) ? text.charAt(0).toUpperCase() + text.slice(1) : text, { proof: sure ? ['one-reading'] : [], doubt: sure ? '' : 'I made this title out of the sentence.' });
}

// --- the lines of a table ----------------------------------------------------------------------------
/** The largest table whose headings fit: those of the source, or lines of text with the same number of columns. */
function tableOf(source, fits = () => true) {
  const all = (source.tables || []).map((t) => {
    if (t.heads?.some((h) => flat(h))) return { heads: t.heads.map(flat), rows: t.rows.map((r) => ({ where: r.where || t.where, cells: r.cells.map(flat) })) };
    // Without headings, the first line is one when it has words only and the next has not.
    const [first, ...rest] = t.rows || [];
    return first && rest.length && first.cells.every((c) => !/\d/.test(c)) && first.cells.filter((c) => flat(c)).length > 1 ? { heads: first.cells.map(flat), rows: rest.map((r) => ({ where: r.where || t.where, cells: r.cells.map(flat) })) } : null;
  });
  let run = null;
  for (const l of linesIn(source).lines) {
    if (l.table !== undefined) continue;
    const cells = pieces(l.text.replace(/;/g, '\t'));
    if (run && cells.length === run.heads.length) run.rows.push({ where: l.where, cells });
    else run = cells.length > 1 && !cells.some((c) => /\d{2}/.test(c)) ? { heads: cells, rows: [] } : null, run && all.push(run);
  }
  return all.filter((t) => t && t.rows.length && fits(t.heads)).sort((a, b) => b.rows.length * b.heads.length - a.rows.length * a.heads.length)[0] || null;
}
function asRows(source, table) {
  const how = { dec: decOf(table.rows.map((r) => r.cells.join(' ; ')).join('\n')) }, heads = table.heads.map((h) => ({ h, info: roleOf(h), hidden: isPrivate(`${h}: `) || codeColumn(h) })), out = [];
  for (const r of table.rows.slice(0, LIMITS.known)) {
    const filled = r.cells.filter(Boolean);
    if (!filled.length || (['total', 'sub', 'net', 'tax'].includes(leading(filled[0])?.role) && filled.length < table.heads.length)) continue; // the sums at its foot
    const line = { text: r.cells.join('  '), where: r.where, n: out.length };
    if (isPrivate(line.text)) line.text = r.cells.filter((c, i) => c && !heads[i]?.hidden && !isPrivate(c)).join('  ');
    const row = [];
    heads.forEach(({ h, info, hidden }, i) => {
      const cell = r.cells[i];
      if (!cell || hidden || isPrivate(cell)) return;
      const got = behind(line, h, info, cell, { how, near: '' });
      // A column says what it is by its heading, and a cell that does not fit it is told as it stands.
      row.push(...(got.length ? got : [make(line, 'text', '', h, cell, cell, { proof: ['one-reading'] })]).map((v) => ({ ...v, label: h, row: out.length })));
    });
    if (row.length) out.push(source.scanned ? row.map((v) => ({ ...v, scan: true })) : row);
  }
  return out;
}

/** Several invoices in one file, each with its number and its total: a row for each. */
function several(source, near) {
  const { lines, text } = linesIn(source), heads = pairsIn(lines, { dec: decOf(text) }, near).pairs.filter((v) => v.role === 'number' && !v.weak && v.value && lines[v.n]?.table === undefined), cut = Paper.parts(lines, heads);
  if (!cut.length) return null;
  const all = cut.slice(0, LIMITS.rows).map((part) => one({ ...source, fields: [] }, near, { lines: part, text: part.map((l) => l.text).join('\n') }));
  return { rows: all.flatMap((x) => x.rows), what: all[0].what, sort: all.every((x) => x.sort === all[0].sort) ? all[0].sort : '', parts: cut.length };
}

function find(source, { want = 'one', near = '', skip = 0 } = {}) {
  const today = near || new Date().toISOString().slice(0, 10), { held, text } = linesIn(source), strip = (rows) => rows.map((r) => r.map(({ n, row, ...v }) => v));
  // More than fits is not dropped in silence: how many there are goes along.
  const some = (rows, what) => ({ rows: strip(rows.slice(skip, skip + LIMITS.rows)), what, held, ...(rows.length > LIMITS.rows && { all: rows.length, skip }) });
  if (want === 'people') return some(people(source), whatIs(source, text));
  if (want === 'dates') return some(withDates(source, today), whatIs(source, text));
  if (want === 'rows') {
    const table = tableOf(source), rows = table ? asRows(source, table) : [];
    return some(dates.settle(rows.flat()).reduce((all, v) => { (all[v.row] ||= []).push(v); return all; }, []).filter(Boolean), whatIs(source, text) || 'table');
  }
  const { rows, ...more } = several(source, today) || one(source, today);
  return { rows: strip(rows), held, ...more };
}

const labelled = new WeakMap();
function labelsOf(source) {
  if (!labelled.has(source)) {
    const { lines, text } = linesIn(source), { pairs } = pairsIn(lines, { dec: decOf(text) }, '');
    labelled.set(source, [...new Set([...pairs.map((v) => fold(v.label)), ...(source.fields || []).map((f) => fold(f.label)), ...(source.tables || []).flatMap((t) => (t.heads || []).map(fold))].map((l) => l.replace(/\b\d+(?: \d+)*\b/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 80));
  }
  return labelled.get(source);
}

module.exports = { find, extras, labelsOf, linesOf, splitName, isPrivate, quoteOf };
