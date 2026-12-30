'use strict';
// From the source of a deck to its slides, laid out: what the file, the PDF, the pictures and the critic all start from.
const fs = require('fs');
const path = require('path');
const { parse, number, plain, runs } = require('./source');
const { THEMES, LOOKS, theme } = require('./themes');
const { LAYOUTS, NEEDS, clean, settle } = require('./layouts');
const { Slide } = require('./slide');
const { KINDS } = require('./chart');
const { find } = require('./icons');
const { ART } = require('./art');

const SIZES = { '16:9': [960, 540], '4:3': [960, 720], 'a1': [2384, 1684], 'a1 upright': [1684, 2384], 'a0': [3370, 2384], 'a0 upright': [2384, 3370] };
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const FILE = /^(?:[a-z]:[\\/]|\\\\|\/).*\.(?:png|jpe?g)$/i;
const MOST = 60;

/** The colour that they said: "#1a73e8" or "1a73e8", or ''. */
const colour = (c) => /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim())?.[1].toUpperCase() || '';
const [between, near] = [(n, [a, b]) => n >= a && n <= b, (a, b) => (a === b ? `${a}` : `${a} to ${b}`)];

/** What is wrong with a source, in words that help to put it right. */
function check(source) {
  const { deck, slides, faults } = parse(source), out = [...faults];
  if (!slides.length) return [...out, 'There are no slides. Each begins with a line such as "== points".'];
  if (slides.length > MOST) out.push(`That are ${slides.length} slides; at most ${MOST} go into one deck.`);
  if (deck.theme && !THEMES[deck.theme] && !LOOKS[deck.theme]) out.push(`There is no theme "${deck.theme}"; there are ${Object.keys(THEMES).join(', ')}.`);
  for (const k of ['accent', 'second']) if (deck[k] && !colour(deck[k])) out.push(`${k}: "${deck[k]}" is no colour; write it as six digits, such as 1F6F5C.`);
  if (deck.size && !SIZES[deck.size.toLowerCase()]) out.push(`size: "${deck.size}" is not known; there are ${Object.keys(SIZES).join(', ')}.`);
  slides.forEach((s, i) => {
    const say = (t) => out.push(`Slide ${i + 1} (${s.layout}, line ${s.line}): ${t}`), need = NEEDS[s.layout], groups = s.groups.length, items = clean(s.items).length;
    if (!need) return void say(`there is no such layout; there are ${Object.keys(NEEDS).join(', ')}.`);
    for (const f of need.fields || []) if (!s[f] && !(s.layout === 'quote' && s.title)) say(`it needs "${f}: …".`);
    if (need.items && !between(items, need.items)) say(`it takes ${near(...need.items)} lines that begin with "- "; there are ${items}.${items > need.items[1] ? ' Say less, or split it in two slides.' : ''}`);
    if (need.groups && !between(groups, need.groups)) say(`it takes ${near(...need.groups)} parts that begin with "# Heading"; there are ${groups}.`);
    if (need.parts && !between(groups || items, need.parts)) say(`it takes ${near(...need.parts)} parts ("# Heading | icon" with text under it, or "- " lines); there are ${groups || items}.`);
    if (need.rows && s.rows.length < need.rows) say(`it needs a table of at least ${need.rows} rows, each as "| a | b |", the first one with the names of the columns.`);
    if (s.rows.length && ['table', 'chart'].includes(s.layout)) {
      const wide = s.rows[0].length, odd = s.rows.find((r) => r.length !== wide);
      if (odd) say(`the rows have different numbers of cells: "${odd.join(' | ').slice(0, 60)}" has ${odd.length}, the head has ${wide}.`);
      if (s.rows.length > (s.layout === 'table' ? 13 : 41)) say(`${s.rows.length - 1} rows are too many to be read; keep the ones that matter.`);
    }
    for (const c of s.layout === 'chart' ? [s] : s.layout === 'poster' ? s.groups.filter((g) => g.rows.length) : []) {
      if (c.kind && !KINDS.includes(c.kind.toLowerCase().replace(/^stacked$/, 'stacked column'))) say(`kind: "${c.kind}" is not known; there are ${KINDS.join(', ')}.`);
      const bad = c.rows.slice(1).flatMap((r) => r.slice(1)).find((v) => v && !/^(?:-|–|—|n\/?a)$/i.test(v) && number(v) === null);
      if (bad) say(`"${bad}" in the chart is no number.`);
      if (/scatter/.test(c.kind || '') && c.rows.slice(1).some((r) => number(r[0]) === null)) say('the first column of a scatter chart holds the numbers for x.');
      if (/pie|doughnut/.test(c.kind || '') && c.rows.length > 7) say('a pie has at most 6 pieces; take a bar chart.');
    }
    for (const g of s.groups) if (g.icon && !find(g.icon)) say(`there is no icon "${g.icon}"; take a plain word such as clock, people, money, leaf, or leave it out.`);
    if (s.art && !ART[s.art]) say(`there is no art "${s.art}"; there are ${Object.keys(ART).join(', ')}.`);
    if (s.look && !['dark', 'accent', 'light'].includes(s.look)) say('look: is dark, accent or light.');
  });
  return out;
}

/** The size of a PNG or JPEG, without decoding it. */
function measured(data) {
  if (data.readUInt32BE(0) === 0x89504e47) return [data.readUInt32BE(16), data.readUInt32BE(20)];
  for (let i = 2; i + 9 < data.length; ) {
    if (data[i] !== 0xff) return null;
    if (data[i + 1] >= 0xc0 && data[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(data[i + 1])) return [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)];
    i += 2 + data.readUInt16BE(i + 2);
  }
  return null;
}

/** The user's own pictures, and only those that were spoken of. @param allowed text in which the path has to stand */
function pictures(allowed) {
  const seen = new Map();
  return (what) => {
    const [file, alt = ''] = String(what || '').split(/\s*\|\s*/);
    if (!FILE.test(file)) return null;
    // Only looking at a folder of another computer would already tell it who is asking.
    if (/^(?:[\\/]{2}|[a-z][\w+.-]+:)/i.test(file) || !allowed.toLowerCase().includes(file.toLowerCase())) throw Object.assign(new Error(`The picture ${path.basename(file)} was not given to you. Describe what the photograph should show instead.`), { mend: true });
    if (!seen.has(file)) {
      let data, size;
      try { data = fs.readFileSync(file); size = measured(data); } catch { size = null; }
      if (!size) throw Object.assign(new Error(`The picture ${path.basename(file)} can’t be read. Describe what the photograph should show instead.`), { mend: true });
      seen.set(file, { file, data, mime: MIME[path.extname(file).toLowerCase()], pw: size[0], ph: size[1], alt: alt || path.parse(file).name });
    }
    return seen.get(file);
  };
}

/** @param o { title, allowed }  @returns { title, lang, theme, deck, source: the slides as they were read, slides: [Slide] } */
function build(source, { title = '', allowed = '' } = {}) {
  const { deck, slides: read } = parse(source), lang = deck.lang || 'en', look = theme(deck.theme || 'harbour', { accent: colour(deck.accent), second: colour(deck.second), dark: { dark: true, light: false }[deck.mode] ?? null });
  const [W, H] = SIZES[(deck.size || (read[0]?.layout === 'poster' ? 'a1' : '16:9')).toLowerCase()], files = pictures(allowed);
  let part = 0;
  const slides = read.map((d, n) => {
    const s = new Slide({ W, H, theme: look, lang, n: n + 1, layout: d.layout, ground: { dark: 'deep', accent: 'accent' }[d.look] || 'bg' });
    s.files = files;
    if (d.layout === 'cover') d = { ...d, by: d.by || deck.by, date: d.date || deck.date };
    if (d.layout === 'section' && !d.number && read.filter((x) => x.layout === 'section').length > 1) d = { ...d, number: String(++part) };
    LAYOUTS[d.layout](s, d);
    settle(s, d);
    s.c0 = s.c;
    s.notes = plain(d.notes) && d.notes.split('\n').map((l) => plain(l)).join('\n');
    if (!['cover', 'section', 'close', 'picture', 'poster', 'quote'].includes(d.layout)) {
      const right = s.all.some((e) => (e.role === 'art' || e.role === 'place' || e.t === 'picture') && e.x + e.w > W - 60 && e.y + e.h > H - 30) ? null : { x: W - 116, y: H - 36, w: 60, h: 18 };
      s.foot = { text: deck.footer || '', color: s.c.soft, left: { x: 56, y: H - 36, w: W * 0.55, h: 18 }, right: right || { x: 0, y: 0, w: 0, h: 0 } };
      if (s.foot.text && !d.source) s.add({ t: 'text', role: 'foot', foot: true, x: 56, y: H - 36, w: W * 0.55, h: 18, paras: [{ runs: runs(s.foot.text, lang) }], size: 11, face: look.body, color: s.c.soft, valign: 'm', lead: 1, b: false });
      else s.foot.text = '';
      if (right) s.add({ t: 'text', role: 'foot', foot: true, ...right, paras: [{ runs: [{ text: String(n + 1) }] }], size: 11, face: look.body, color: s.c.soft, valign: 'm', align: 'r', lead: 1, b: false });
      else s.foot.none = true;
    }
    return s;
  });
  return { title: deck.title || title || plain(read[0]?.title) || 'Presentation', lang, theme: look, deck, source: read, slides };
}

module.exports = { build, check, measured, SIZES };
