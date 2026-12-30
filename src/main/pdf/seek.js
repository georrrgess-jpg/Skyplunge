'use strict';
// What shall go: "my address and all account numbers". First what was asked for, then every place where it stands. Only
// patterns, on this PC. A number without a sign of what it is counts once the same number was seen with one.
const { isIban, isCard } = require('../memory/secrets');
const { fold } = require('./lines');

const plain = (s) => [...String(s)].map(fold).join('');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|januar|februar|marz|mai|juni|juli|august|september|oktober|november|dezember|january|february|march|april|june|july|october|december)';
const ROAD = '(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|court|ct|boulevard|blvd|way|place|pl|terrace|ter|circle|cir|square|sq|parkway|pkwy|highway|hwy|crescent|close|grove|hill|row|walk|mews)';
const AMOUNT = '\\d{1,3}(?:[.,\' ]?\\d{3})*(?:[.,]\\d{2})?';
const LABEL = '(?:account|acct|a/c|konto|kontonummer|kto|iban|routing|aba|sort code|bankleitzahl|blz|bic|swift|customer|kunden|contract|vertrags|policy|policen|member(?:ship)?|mandate|creditor id|card)';

/** The patterns. Each gives { from, to } in the text; `whole` says that the number shall also be found where it stands alone. */
const KINDS = {
  account: { one: 'account number', many: 'account numbers', whole: true, find(t) {
    const out = [];
    for (const m of t.matchAll(/(?<![A-Z0-9])[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{2,4}){3,8}(?![A-Z0-9])/gi)) {
      // A word behind it may look like its end.
      for (let s = m[0]; s.replace(/[ -]/g, '').length >= 15; s = s.replace(/[ -]?[A-Z0-9]+$/i, '')) if (isIban(s.replace(/-/g, ' ').toUpperCase())) { out.push([m.index, m.index + s.length]); break; }
    }
    for (const m of t.matchAll(/(?<![\d.,])\d(?:[ -]?\d){12,18}(?![\d])/g)) if (isCard(m[0])) out.push([m.index, m.index + m[0].length]);
    const label = new RegExp(`\\b${LABEL}(?:[ -]?(?:account|konto))?[ .-]*(?:no|nos|nr|num|number|numbers|nummer|#|id|code)?(?:\\b|(?=[ .:#]))[ .:#)=-]{0,4}(?:\\s{0,3})((?:[A-Z]{0,4}[ -]?)?[\\dXx*•][\\dXx*•A-Z]*(?:[ /.-]{1,2}[\\dXx*•]{2,})*)`, 'gi');
    for (const m of t.matchAll(label)) {
      const s = m[1].replace(/[ /.-]+$/, ''), n = s.replace(/[^\dXx*•]/g, '').length;
      if (n < 5 || n > 26 || !/\d{2}/.test(s) || (/^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/.test(s))) continue;
      const from = m.index + m[0].length - m[1].length;
      out.push([from, from + s.length]);
    }
    return out;
  } },
  card: { one: 'card number', many: 'card numbers', whole: true, find: (t) => [...t.matchAll(/(?<![\d.,])\d(?:[ -]?\d){12,18}(?!\d)/g)].filter((m) => isCard(m[0])).map((m) => [m.index, m.index + m[0].length]) },
  mail: { one: 'e-mail address', many: 'e-mail addresses', find: (t) => [...t.matchAll(/[\p{L}\p{N}_.+-]+\s?@\s?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu)].map((m) => [m.index, m.index + m[0].length]) },
  phone: { one: 'phone number', many: 'phone numbers', find(t) {
    const out = [];
    for (const m of t.matchAll(/(?<![\p{L}\p{N}.,/-])(?:\+\d{1,3}|\(\+?\d{1,5}\)|0\d|\d{3})[\d ()./-]{5,18}\d(?![\p{L}\p{N}]|[.,]\d)/gu)) {
      const s = m[0], n = s.replace(/\D/g, '').length, before = t.slice(Math.max(0, m.index - 24), m.index);
      if (n < 7 || n > 15 || isCard(s) || /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(s) || new RegExp(`\\b${LABEL}\\W*(?:no|nr|number|nummer)?\\W*$`, 'i').test(before)) continue;
      const called = /\b(?:tel(?:efon|ephone)?|phone|mobile?|mobil|cell|fax|call|handy|hotline|t|m|f)\b\.?\s*:?\s*$/i.test(before);
      if (called || s.startsWith('+') || /^\(\d{3}\) ?\d{3}[ -]?\d{4}$/.test(s) || /^\d{3}[-. ]\d{3}[-. ]\d{4}$/.test(s) || /^0\d{2,4}[ /-]\d/.test(s)) out.push([m.index, m.index + s.length]);
    }
    return out;
  } },
  ssn: { one: 'social security number', many: 'social security numbers', whole: true, find: (t) => [
    ...[...t.matchAll(/(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g)].map((m) => [m.index, m.index + m[0].length]),
    ...[...t.matchAll(/\b(?:ssn|social security(?: number| no\.?)?|tax id|steuer-?id\w*|national insurance(?: number)?|ni number)[ .:#]{0,4}\s{0,2}([A-Z\d][A-Z\d -]{6,14}\d[A-Z]?)/gi)].map((m) => [m.index + m[0].length - m[1].length, m.index + m[0].length])] },
  date: { one: 'date', many: 'dates', find: (t) => [...t.matchAll(new RegExp(`(?<![\\d.,/-])(?:\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th|\\.)?\\s${MONTH}\\.?(?:,?\\s\\d{4})?|${MONTH}\\.?\\s\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s\\d{4})?)(?![\\d/-])`, 'gi'))].map((m) => [m.index, m.index + m[0].length]) },
  birth: { one: 'date of birth', many: 'dates of birth', whole: true, find: (t) => [...t.matchAll(new RegExp(`\\b(?:date of birth|birth ?date|born(?: on)?|d\\.?o\\.?b\\.?|geburtsdatum|geboren am|geb\\.)[ .:]{0,4}\\s{0,2}(\\d{1,4}[./-]\\d{1,2}[./-]\\d{1,4}|\\d{1,2}\\.? ${MONTH}\\.?,? \\d{4}|${MONTH}\\.? \\d{1,2},? \\d{4})`, 'gi'))].map((m) => [m.index + m[0].length - m[1].length, m.index + m[0].length]) },
  amount: { one: 'amount', many: 'amounts', find: (t) => [...t.matchAll(new RegExp(`(?:[$€£¥]|\\b(?:EUR|USD|GBP|CHF)) ?-?${AMOUNT}|(?<![\\d.,])-?${AMOUNT} ?(?:[€£$¥]|(?:EUR|USD|GBP|CHF)\\b)|(?<![\\d.,/])-?\\d{1,3}(?:[.,' ]\\d{3})*[.,]\\d{2}(?![\\d.,/%])`, 'g'))].map((m) => [m.index, m.index + m[0].length]) },
  link: { one: 'link', many: 'links', find: (t) => [...t.matchAll(/(?:https?:\/\/|www\.)[^\s<>"]+/gi)].map((m) => [m.index, m.index + m[0].replace(/[.,;:!?)\]]+$/, '').length]) },
  address: { one: 'address', many: 'addresses', find(t) {
    const out = [], s = '[ \\t]?[,\\n]?[ \\t]*';
    const put = (r) => { for (const m of t.matchAll(new RegExp(r, 'gi'))) out.push([m.index, m.index + m[0].trimEnd().length]); };
    // 12 Example Road, Apt 4 / Springfield, IL 62704
    put(`(?<![\\d.,])\\d{1,6}[a-z]?(?: [a-z][\\w.'-]*){1,4} ${ROAD}\\b\\.?(?:,? (?:apt|apartment|suite|ste|unit|floor|fl|#)\\.? ?\\w+)?(?:${s}[a-z][\\w.' -]{2,30}${s}(?:[A-Z]{2} \\d{5}(?:-\\d{4})?|[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}))?`);
    put('(?<![\\w])[a-z][\\w.\' -]{2,28}, [A-Z]{2} \\d{5}(?:-\\d{4})?\\b');
    // Beispielweg 12 / 10115 Berlin
    put(`(?<![\\w])[a-z][\\w.-]*(?: [a-z][\\w.-]*){0,2}(?:strasse|straße|str\\.|weg|platz|allee|gasse|ring|ufer|damm) ?\\d{1,4} ?[a-z]?(?![\\w])(?:${s}(?:[A-Z]-)?\\d{5} [a-z][\\w.-]+(?: [a-z][\\w-]+)?)?`);
    put('\\bP\\.? ?O\\.? box \\d+\\b');
    return out;
  } },
};

const NUMBERS = /\d/;
/** 23.4.1990 or 2026-04-23, which is read as it stands. 123-45-6789 and 12-34-5678 only look like that: they are numbers of something. */
function dated(s) {
  const m = /^(\d{1,2}|\d{4})([./-])(\d{1,2})[./-](\d{1,2}|\d{4})$/.exec(s);
  if (!m || (m[1].length > 2 && m[4].length > 2)) return false;
  const [a, b, c] = [m[1], m[3], m[4]].map(Number), day = (n) => n > 0 && n < 32, month = (n) => n > 0 && n < 13, year = (n, t) => t.length < 3 || (n > 1799 && n < 2200);
  return m[1].length > 2 ? year(a, m[1]) && month(b) && day(c) : year(c, m[4]) && ((day(a) && month(b)) || (month(a) && day(b)));
}
/** Something they have written themselves, found however it is broken, spaced or accented. */
function literal(said) {
  const s = plain(said).trim().replace(/\s+/g, ' ');
  if (!/[\p{L}\p{N}]/u.test(s)) return null;
  const digits = s.replace(/[\s./-]/g, '');
  // A number may be written in other groups.
  if (/^[A-Z]{0,4}\d[\dA-Z]{3,}$/i.test(digits) && (digits.match(/\d/g) || []).length >= digits.length * 0.6 && !dated(s) && !/[.,]\d{2}$/.test(s)) return new RegExp(`(?<![A-Z0-9])${[...digits].map(esc).join('[\\s./-]{0,3}')}(?![A-Z0-9])`, 'gi');
  const parts = s.split(' ').map((w) => [...w].map(esc).join('(?:-\\n)?'));
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join('[\\s,]{1,4}')}(?![\\p{L}\\p{N}])`, 'giu');
}

const ROADS = [['street', 'st'], ['avenue', 'ave'], ['road', 'rd'], ['drive', 'dr'], ['lane', 'ln'], ['boulevard', 'blvd'], ['court', 'ct'], ['place', 'pl'], ['strasse', 'str'], ['straße', 'str']];
/** A street is written in several ways: "12 Example St", "12 Example Street". */
function ways(value) {
  const s = value.trim(), out = new Set([s]);
  for (const [long, short] of ROADS) {
    const l = new RegExp(`${long}\\b\\.?`, 'i'), k = new RegExp(`(?<=[\\s\\p{L}])${short}\\b\\.?`, 'iu');
    if (l.test(s)) out.add(s.replace(l, short)), out.add(s.replace(l, `${short}.`));
    else if (k.test(s)) out.add(s.replace(k, long));
  }
  if (/ß/.test(s)) out.add(s.replace(/ß/g, 'ss'));
  return [...out];
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 1990-04-23 as people write it. */
function days(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso);
  if (!m) return [iso];
  const [, y, mm, dd] = m, d = String(+dd), k = String(+mm), name = MONTHS[+mm - 1], short = name.slice(0, 3);
  return [iso, ...['.', '/', '-'].flatMap((c) => [`${dd}${c}${mm}${c}${y}`, `${d}${c}${k}${c}${y}`, `${mm}${c}${dd}${c}${y}`, `${k}${c}${d}${c}${y}`]), ...[name, short].flatMap((n) => [`${n} ${d} ${y}`, `${d} ${n} ${y}`, `${d}. ${n} ${y}`])];
}
const MINE = new Set(['address', 'name', 'phone', 'mail', 'birth']);
/** @param known what stands in "About me", see ../paperwork/labels.js  @returns the texts to look for, or [] when that is not known */
function mine(what, known = {}) {
  const val = (k) => (typeof known[k] === 'string' ? known[k].trim() : ''), out = [];
  if (what === 'phone') out.push(val('phone'), val('mobile'));
  if (what === 'mail') out.push(val('email'));
  if (what === 'birth' && val('birthDate')) out.push(...days(val('birthDate')));
  if (what === 'name') {
    const full = val('fullName'), words = full.split(/\s+/), first = val('firstName') || (words.length > 1 ? words[0] : ''), last = val('lastName') || (words.length > 1 ? words.at(-1) : '');
    out.push(full, ...(first && last ? [[first, val('middleName'), last].filter(Boolean).join(' '), `${first} ${last}`, `${last}, ${first}`, last] : []));
  }
  if (what === 'address') {
    const street = val('street'), unit = val('unit'), city = val('city'), zip = val('postalCode'), region = val('region');
    for (const s of street ? ways(street) : []) out.push(...(unit ? [`${s} ${unit}`] : []), s);
    if (city && zip) out.push(`${zip} ${city}`, `${city} ${zip}`, ...(region ? [`${city} ${region} ${zip}`] : []));
    if (zip.replace(/\D/g, '').length > 4) out.push(zip);
  }
  return [...new Set(out.filter((s) => s.length > 2))];
}

const SAID = [
  ['account', /^(?:(?:bank|customer|savings|checking|my) )*(?:account|acct|iban|routing|bank)(?: (?:and (?:routing|card)))?(?: ?(?:numbers?|nos?|details?|codes?|data|information|info))?s?$|^ibans?$|^(?:bank|sort codes?)$/],
  ['card', /^(?:(?:credit|debit|bank) )?cards?(?: (?:numbers?|details?))?$/],
  ['ssn', /^(?:ssns?|social security(?: numbers?)?|tax (?:ids?|numbers?)|national insurance(?: numbers?)?)$/],
  ['mail', /^(?:e-?mails?(?: address(?:es)?)?|mail address(?:es)?)$/],
  ['phone', /^(?:(?:tele)?phones?|mobiles?|cell|fax|contact)(?: (?:numbers?|nos?))?$|^numbers? to call$/],
  ['birth', /^(?:(?:dates?|day) of birth|birth ?da(?:tes?|ys?)|dobs?)$/],
  ['date', /^dates?$/], ['amount', /^(?:(?:money )?amounts?|prices?|sums?|totals?|money|figures)$/], ['link', /^(?:links?|web ?(?:sites?|addresses)|urls?)$/],
  ['address', /^(?:(?:home|street|postal|mailing|living|post) )?address(?:es)?$|^where i live$/], ['name', /^(?:(?:full|last|first|sur) ?)?names?$/],
];
/**
 * "my address and all account numbers and Miller" to what is meant.
 * @returns [{ kind } | { mine } | { text }]
 */
function wanted(said) {
  const s = said.trim().replace(/[‘’]/g, "'").replace(/[“”„]/g, '"').replace(/[.!?]+$/, ''), out = [], quotes = [];
  const list = s.replace(/"([^"]+)"/g, (_, q) => `\u0001${quotes.push(q) - 1}\u0001`).split(/\s*(?:,|;|&|\band\b|\bplus\b|\bas well as\b|\n)\s*/i).filter(Boolean);
  for (let part of list) {
    const q = /^\D*\u0001(\d+)\u0001\W*$/.exec(part);
    if (q) { out.push({ text: quotes[q[1]] }); continue; }
    part = part.replace(/\u0001(\d+)\u0001/g, (_, i) => quotes[i]).trim();
    const own = /^(?:(?:all|every|any) (?:of )?)?(?:my|our)\b|^where i live/i.test(part);
    const bare = part.toLowerCase().replace(/^(?:also |all |every |any |each |of |the |my |our |his |her |their |its |other |places? (?:with|where) )+/, '').trim(), hit = SAID.find(([, r]) => r.test(bare));
    if (hit) {
      const [kind] = hit, own_ = own && MINE.has(kind);
      if (kind === 'name' && !own) out.push({ ask: 'name' });
      else out.push(own_ ? { mine: kind } : { kind });
    } else {
      const text = part.replace(/^(?:also )?(?:the |all )?(?:(?:words?|names?|text|numbers?|phrase|line|places? with) )(?=\S)/i, '').trim();
      if (text) out.push({ text });
    }
  }
  return out.filter((x, i) => out.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === i);
}

/**
 * Every place in one text.
 * @param want { kinds: [], texts: [] }  @returns [{ from, to, kind, text }]
 */
function places(t, want) {
  const out = [];
  for (const kind of want.kinds) for (const [from, to] of KINDS[kind].find(t)) out.push({ from, to, kind, text: t.slice(from, to) });
  for (const { text, kind = 'text' } of want.texts) {
    const r = literal(text);
    if (r) for (const m of t.matchAll(r)) out.push({ from: m.index, to: m.index + m[0].length, kind, text: m[0] });
  }
  if (want.town) out.push(...around(t, out, want.town));
  return out;
}
/** The town beside a postal code or a street that goes: “, Portsend, ME” before “04111”. @param town as it stands in “About me” */
function around(t, found, town) {
  const name = town && literal(town);
  if (!name) return [];
  const spans = found.filter((f) => f.kind === 'address');
  return [...t.matchAll(name)].flatMap((m) => {
    const from = m.index, to = from + m[0].length, near = spans.some((f) => (f.from >= to && f.from - to < 24 && !/[.;:!?]\s|\n\s*\n/.test(t.slice(to, f.from))) || (f.to <= from && from - f.to < 6));
    if (!near || spans.some((f) => f.from <= from && f.to >= to)) return [];
    const state = /^[\s,]{1,3}[A-Z]{2}\b/.exec(t.slice(to)); // "ME", which says as much as the town
    return [{ from, to: to + (state ? state[0].length : 0), kind: 'address', text: t.slice(from, to + (state ? state[0].length : 0)) }];
  });
}
/** The numbers that were found with a sign of what they are, to look for once more wherever they stand. */
const repeats = (found) => [...new Map(found.filter((f) => KINDS[f.kind]?.whole && NUMBERS.test(f.text)).map((f) => [f.text.replace(/[^\p{L}\p{N}]/gu, ''), { text: f.text, kind: f.kind }])).values()].filter((f) => f.text.replace(/\D/g, '').length >= 5);

module.exports = { KINDS, wanted, mine, places, repeats, literal, plain, ways };
