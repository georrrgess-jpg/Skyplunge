'use strict';
// The text that a deck is written in: short to write, easy to change line by line, and read here into slides.
//
//   theme: harbour          lines about the whole deck
//   == chart                a slide and its layout
//   title: What it says     a field
//   # Heading | icon        a group (a column, a side), with what follows
//   - lead | detail         an item, with two spaces before it one that belongs to the item above
//   | a | b                 a row of a table or of a chart, the first one is the head
//   notes: …                what is said, up to the next slide

const DECK = ['title', 'theme', 'mode', 'accent', 'second', 'size', 'lang', 'footer', 'by', 'date', 'minutes', 'motion'];
const FIELDS = ['title', 'sub', 'kicker', 'by', 'date', 'text', 'say', 'figure', 'source', 'notes', 'picture', 'art', 'kind', 'unit', 'mark', 'x', 'y', 'center', 'answer', 'look', 'number', 'caption'];

const cells = (s) => s.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());

/** @returns { deck: { … }, slides: [{ layout, line, title, …, groups: [{ head, icon, text, items }], items: [{ parts, under }], rows: [[…]], notes }], faults: ['…'] } */
function parse(source) {
  const deck = {}, slides = [], faults = [];
  let slide = null, group = null, last = null, noting = false;
  String(source).replace(/\r\n?/g, '\n').split('\n').forEach((raw, n) => {
    const line = raw.replace(/\t/g, '  ').trimEnd(), at = `line ${n + 1}`;
    const head = /^={2,}\s*([\w-]+)\s*=*$/.exec(line);
    if (head) {
      slide = { layout: ({ closing: 'close', end: 'close', thanks: 'close', title: 'cover', section_title: 'section' })[head[1].toLowerCase()] || head[1].toLowerCase(), line: n + 1, groups: [], items: [], rows: [], notes: '' };
      slides.push(slide);
      group = last = null;
      noting = false;
      return;
    }
    if (noting) { slide.notes += `\n${line}`; return; }
    if (!line.trim() || /^\s*\/\//.test(line)) { last = null; return; }
    const field = /^([a-z]{1,8}):(?:\s+(.*))?$/.exec(line);
    if (!slide) {
      if (field && DECK.includes(field[1])) deck[field[1]] = (field[2] || '').trim();
      else if (!/^`{3}/.test(line)) faults.push(`${at}: before the first slide stand only ${DECK.join(', ')}; a slide begins with "== layout"`);
      return;
    }
    if (field && FIELDS.includes(field[1])) {
      const [, key, value = ''] = field;
      if (key === 'notes') { slide.notes = value; noting = true; return; }
      if (group && key === 'text') { group.text = [group.text, value].filter(Boolean).join('\n'); last = null; return; }
      if (group && slide.layout === 'poster' && !['title', 'by', 'sub'].includes(key)) { group[key] = value.trim(); last = null; return; }
      if (slide[key]) faults.push(`${at}: this slide already has "${key}"`);
      slide[key] = value.trim();
      last = { add: (t) => { slide[key] += ` ${t}`; } };
      return;
    }
    let m;
    if ((m = /^#+\s+(.+)$/.exec(line))) {
      const [name, icon = ''] = cells(m[1]);
      slide.groups.push((group = { head: name, icon, text: '', items: [], rows: [] }));
      last = null;
    } else if ((m = /^(\s*)(?:[-•]|\d{1,2}[.)])\s+(.+)$/.exec(line))) {
      const item = { parts: cells(m[2]), under: [], deep: m[1].length }, all = group ? group.items : slide.items;
      let into = all; // below the last one that stands further left
      while (into.at(-1) && into.at(-1).deep < item.deep) into = into.at(-1).under;
      into.push(item);
      last = { add: (t) => { item.parts[item.parts.length - 1] += ` ${t}`; } };
    } else if (/^\s*\|/.test(line)) {
      const row = cells(line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, ''));
      if (!row.every((c) => /^:?-{2,}:?$/.test(c))) (group && slide.layout === 'poster' ? group : slide).rows.push(row); // the line under a head of Markdown says nothing here
      last = null;
    } else if ((m = /^>\s?(.*)$/.exec(line))) (slide.code ||= []).push(m[1]);
    else if (field) faults.push(`${at}: there is no field "${field[1]}"; there are ${FIELDS.join(', ')}`);
    else if (last) last.add(line.trim());
    else if (group) group.text = [group.text, line.trim()].filter(Boolean).join('\n');
    else slide.text = [slide.text, line.trim()].filter(Boolean).join('\n');
  });
  for (const s of slides) s.notes = s.notes.trim();
  return { deck, slides, faults };
}

const UNITS = 'km|m|cm|mm|kg|g|mg|t|l|ml|h|min|s|ms|°C|°F|K|W|kW|MW|GW|kWh|V|A|Hz|kHz|MHz|GHz|Pa|kPa|J|kJ|N|mol|GB|MB|TB|million|billion|Mio\\.|Mrd\\.|€|%';
const QUOTES = { en: '“”', de: '„“', fr: '«»', es: '«»', it: '«»', pl: '„”', nl: '“”', sv: '””' };
/** What a printer would set: real quotation marks and dashes, and no figure that is torn from its unit. */
function proper(text, lang = 'en') {
  const [open, close] = QUOTES[lang.slice(0, 2).toLowerCase()] || QUOTES.en, fr = lang.startsWith('fr');
  return text.replace(/(^|[\s([{–—-])"(?=\S)/g, `$1${open}${fr ? '\u00a0' : ''}`).replace(/"/g, `${fr ? '\u00a0' : ''}${close}`).replace(/(^|[\s([{])'(?=\S)/g, '$1‘').replace(/'/g, '’')
    .replace(/\.{3}/g, '…').replace(/(\d)\s?--?\s?(?=\d)(?![\d-]*-\d)/g, (all, d) => (all.includes('--') ? `${d}–` : all)).replace(/ -{1,2} /g, ' – ')
    .replace(new RegExp(`(\\d) (?=(?:${UNITS})(?![\\p{L}\\d]))`, 'gu'), '$1\u00a0');
}

/** "**bold**, *leaning*, H~2~O, m^2^, [name](https://…)" as pieces [{ text, b, i, sub, sup, href }] */
function runs(text, lang) {
  const out = [], re = /\*\*(\S(?:[^*]*\S)?)\*\*|\*(\S(?:[^*]*\S)?)\*|~([^\s~]{1,12})~|\^([^\s^]{1,12})\^|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, put = (t, look = {}) => { if (t) out.push({ text: proper(t, lang), ...look }); };
  let at = 0;
  for (const m of text.matchAll(re)) {
    put(text.slice(at, m.index));
    if (m[1]) out.push(...runs(m[1], lang).map((r) => ({ ...r, b: true }))); else if (m[2]) out.push(...runs(m[2], lang).map((r) => ({ ...r, i: true }))); else if (m[3]) put(m[3], { sub: true }); else if (m[4]) put(m[4], { sup: true }); else put(m[5], { href: m[6] });
    at = m.index + m[0].length;
  }
  put(text.slice(at));
  return out.length ? out : [{ text: '' }];
}
const plain = (text) => runs(String(text || '')).map((r) => r.text).join('');

/** What a cell means as a number: "1,250", "12 %", "€3.4". Null when it is none. */
function number(cell) {
  const t = String(cell ?? '').trim().replace(/[\s\u00a0]/g, '').replace(/−/g, '-');
  if (!/^[^\d\p{L}]{0,2}-?[\d.,]*\d[^\d\p{L}]{0,2}$|^[^\d\p{L}]{0,2}-?[\d.,]*\d(?:%|°C|\p{L}{1,4})$/u.test(t)) return null;
  let d = t.replace(/[^\d.,-]/g, '').replace(/^[.,]+(?=\d*[.,])/, '');
  const comma = d.lastIndexOf(','), dot = d.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) d = comma > dot ? d.replace(/\./g, '').replace(',', '.') : d.replace(/,/g, '');
  else if (comma >= 0) d = /^-?\d{1,3}(?:,\d{3})+$/.test(d) ? d.replace(/,/g, '') : d.replace(',', '.');
  else if ((d.match(/\./g) || []).length > 1) d = d.replace(/\./g, '');
  const n = Number(d);
  return d && Number.isFinite(n) ? n : null;
}

module.exports = { parse, runs, plain, proper, number, cells, FIELDS, DECK };
