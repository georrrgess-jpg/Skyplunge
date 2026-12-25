'use strict';
// From what was done to the steps somebody else can follow, in plain words that are made here.
const { tidy, lasting } = require('../teach/distil');
const { explain } = require('../teach/lines');
const { part } = require('./camera');
const { toUrl } = require('../apps');

const T = { check: 50002, drop: 50003, edit: 50004, link: 50005, item: 50007, menu: 50011, radio: 50013, tab: 50019, words: 50020, tree: 50024, cell: 50029, doc: 50030 };
const BOX = new Set([T.edit, T.drop, 50016, T.doc]), VAGUE = new Set([T.doc, 50032, 50033, 50025, 50026]);
const ADDRESS = /\b(?:address and search|search or enter address|enter address|address bar|adress- und suchleiste|barre d.adresse|barra de direcciones)\b/i, FILE_NAME = /^(?:file ?name|dateiname|nom du fichier|nombre(?: de archivo)?)\b/i;
const PASSING = /^(?:tab|shift\+tab|alt|shift|ctrl|win|esc)$/;
const MOST = 80;

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const q = (s, n = 60) => `“${cut(flat(s).replace(/[“”]/g, '"'), n)}”`;
// Without the keys that stand beside it, "&File" as old programs write it, and signs of an icon font, which nobody can read.
const nameOf = (a) => flat(String(a.name || '').replace(/\t.*$/s, '').replace(/[\uE000-\uF8FF]/g, ' ')).replace(/\s+-\s+\d+ running windows?.*$/i, '').replace(/&(?=\p{L})/gu, (m, i, all) => (/\s$|^$/.test(all.slice(0, i)) ? '' : m))
  .replace(/\s*\((?:(?:ctrl|alt|shift|win|strg|f\d{1,2})\b[^)]*)\)$/i, '').replace(/\s+(?:(?:ctrl|alt|shift|win|strg)\+)+\S+$/i, '').replace(/[.…:]+$/, '');

function clicked(a) {
  const name = nameOf(a), how = a.how === 'right' ? 'Right-click' : a.double ? 'Double-click' : 'Click', mods = (a.mods || []).length ? `Hold ${a.mods.map((m) => m[0].toUpperCase() + m.slice(1)).join(' and ')} and ${how.toLowerCase()}` : how;
  if (!name || VAGUE.has(a.type)) return `${mods} here${a.where ? `, ${a.where}` : ''}`;
  if (a.how === 'right' || a.double || mods !== how) return `${mods} ${q(name)}`;
  if (a.shell) return `${how} ${q(name)}${/^start$/i.test(name) ? '' : ' on the taskbar'}`;
  if (a.type === T.check) return a.on === undefined ? `Click the box ${q(name)}` : `${a.on ? 'Untick' : 'Tick'} ${q(name)}`; // it was looked at before the press
  if ([T.item, T.menu, T.radio, T.tree].includes(a.type)) return `Choose ${q(name)}`;
  if (a.type === T.tab) return `Open the tab ${q(name)}`;
  if (a.type === T.link) return `Click the link ${q(name)}`;
  if (BOX.has(a.type)) return `Click into ${q(name)}`;
  return `${how} ${q(name)}`;
}

function typed(a) {
  const box = a.field ? nameOf(a.field) : '', into = box && a.field.type !== T.doc ? ` into ${q(box, 40)}` : '';
  if (!a.secret && ADDRESS.test(box) && flat(a.text)) {
    const url = toUrl(flat(a.text)), at = /^https?:/i.test(url || '') && new URL(url);
    return at ? `Go to ${cut(at.host.replace(/^www\./, '') + decoded(at.pathname).replace(/\/$/, ''), 60)}` : `Search for ${q(a.text, 70)}`;
  }
  if (a.secret && !a.unsure) return into && !/pass(?:word|code|phrase)/i.test(a.field.name) ? `Type your own${into}` : 'Type your password';
  if (!flat(a.text)) return `Type your text${into}`;
  return `${a.k === 'paste' ? 'Paste' : 'Type'} ${q(a.text, 70)}${into}`;
}

const decoded = (s) => { try { return decodeURI(s); } catch { return s; } };
const TIMES = ['', '', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times', 'ten times'];
const ONCE = /^(?:ok|save|send|submit|apply|done|close|cancel|open|yes|no|next|finish|sign in|log in|continue|accept|start)$/i; // pressed twice in impatience
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Whether it is one thing to do with the step before, such as a menu and what stands in it.
 * @returns the title of both, or ''
 */
function together(before, { act: a, title }) {
  const was = before.act, name = nameOf(a), had = nameOf(was), single = a.k === 'click' && a.how !== 'right' && !a.double && !(a.mods || []).length;
  if (was.k === 'click' && single && a.type === T.menu || (single && [T.item, T.radio].includes(a.type) && was.k === 'click' && was.how === 'right')) {
    if (!name || !had) return '';
    if (was.how === 'right') return `${before.title} and choose ${q(name)}`;
    if (was.type === T.menu && before.menus !== false && (before.menus || 1) < 4) return `${before.title}, then ${q(name)}`;
    return '';
  }
  if (single && was.k === 'click' && was.how !== 'right' && was.type === T.drop && [T.item, T.menu, T.radio].includes(a.type) && name && had) return `Choose ${q(name)} under ${q(had)}`;
  if (a.k === 'key' && a.combo.join('+') === 'ctrl+c') return '';
  if (a.k === 'copy' && was.k === 'key' && was.combo.join('+') === 'ctrl+a' && !before.times) return `Select everything and ${lower(title)}`;
  // The name of a file and the button of that dialog.
  if (single && was.k === 'text' && !was.secret && FILE_NAME.test(nameOf(was.field || {})) && /^(?:save|open|ok|export|select|insert)$/i.test(name) && !/ and /.test(before.title.slice(-14))) return `${before.title} and click ${q(name)}`;
  return '';
}

/** The same thing once more: the title, how many times, or null. */
function oftener(before, { act: a }) {
  const was = before.act, n = (before.times || 1) + 1;
  if (a.k === 'key' && was.k === 'key' && a.combo.join() === was.combo.join()) return { n, title: `${before.once || before.title} ${TIMES[n] || 'a few times'}` };
  if (a.k !== 'click' || was.k !== 'click' || a.name !== was.name || a.type !== was.type || a.how !== was.how || a.double || was.double || !nameOf(a) || a.type === T.check || VAGUE.has(a.type)) return null;
  // An impatient second press of Save after a joined step is no step of its own.
  if (before.joined) return ONCE.test(nameOf(a)) ? { n: 1, title: before.title } : null;
  if (BOX.has(a.type) || ONCE.test(nameOf(a)) || [T.item, T.tab, T.radio, T.tree, T.cell].includes(a.type)) return { n: 1, title: before.title };
  return { n, title: `${before.once || before.title} ${TIMES[n] || 'a few times'}` };
}

/** @returns { title, typed, keys } or null for what nobody has to be told */
function worded(a) {
  switch (a.k) {
    case 'click': return { title: clicked(a) };
    case 'drag': return { title: a.name && !VAGUE.has(a.type) ? `Drag ${q(nameOf(a))} with the mouse` : 'Drag with the mouse' };
    case 'text': case 'paste': return { title: typed(a), typed: a.secret ? '' : cut(flat(a.text), 160) };
    case 'copy': return { title: `Copy it with Ctrl+${a.cut ? 'X' : 'C'}`, keys: ['ctrl', a.cut ? 'x' : 'c'] };
    case 'key': {
      if (PASSING.test(a.combo.join('+'))) return null;
      const { text } = explain(`key ${a.combo.join('+')}`);
      return { title: /^press/i.test(text) ? text.replace(/\b[A-Z]{3,}\b/g, (w) => w[0] + w.slice(1).toLowerCase()) : `${text} with ${a.combo.map((k) => k[0].toUpperCase() + k.slice(1)).join('+')}`, keys: a.combo };
    }
    default: return null;
  }
}

const sentence = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
const spoken = (s) => { const t = flat(s); return sentence(t.charAt(0).toUpperCase() + t.slice(1)); };

/**
 * @param acts of the filmer
 * @returns [{ title, say, typed, keys, place, pic, spot, box }], spot and box as parts of the picture
 */
function stepsOf(all) {
  const acts = tidy(all), out = [];
  let place = '', start = null, win = false;
  for (const a of acts) {
    if (a.k === 'screen') {
      if (!a.shell) place = lasting(a.title) || a.title;
      continue;
    }
    const said = [...(a.hints || []), ...(a.after || [])], words = worded(a), before = out.at(-1), was = before?.act;
    if (!words) {
      win = a.k === 'key' && a.combo.join('+') === 'win';
      if (said.length && before) before.said.push(...said);
      continue;
    }
    const step = { ...words, act: a, said, place, pic: a.pic || null, point: a.point || null, box: a.box || null };
    const writes = ['text', 'paste'].includes(a.k);
    // A click into a box and what is then written there are one thing to do.
    const into = writes && was?.k === 'click' && was.how !== 'right' && (BOX.has(was.type) || !was.name) && (was.name === a.field?.name || !was.name || VAGUE.has(was.type) || was.type === a.field?.type);
    // So are writing and Enter.
    const sends = a.k === 'key' && a.combo.join('+') === 'enter' && ['text', 'paste'].includes(was?.k);
    if (win && a.k === 'text' && !a.secret) step.title = `Press the Windows key, type ${q(a.text, 70)}`;
    win = false;
    const goes = writes && ADDRESS.test(a.field?.name || ''), reached = goes && ((was?.k === 'key' && /^(?:ctrl\+l|alt\+d|f6)$/.test(was.combo.join('+'))) || (was?.k === 'click' && ADDRESS.test(was.name || '')));
    // A box that was only clicked on the way to another one, in the same place.
    const passed = was?.k === 'click' && was.type === T.edit && was.how !== 'right' && !before.said.length && !before.joined && before.place === place && ((a.k === 'click' && a.type === T.edit && a.name !== was.name) || (writes && a.field?.name && a.field.name !== was.name && !into && !goes));
    const near = before && (was.gap || 0) === (a.gap || 0); // nothing was left out between the two
    const once = near && !writes && (before.place === place || a.k === 'key') && oftener(before, step), both = near && !once && !passed && together(before, step);
    if (passed) out.pop();
    if (reached) out[out.length - 1] = { ...step, point: before.point, box: step.box || before.box, pic: step.pic || before.pic, said: [...before.said, ...said] };
    else if (once) Object.assign(before, { once: before.once || before.title, times: once.n, title: once.title, said: [...before.said, ...said] });
    // Of two that are one, the picture is of the second: there the menu stands open.
    else if (both) out[out.length - 1] = { ...step, title: both, typed: before.typed, menus: (before.menus || 1) + 1, joined: true, pic: step.pic || before.pic, ...(!step.pic && { point: before.point, box: before.box }), said: [...before.said, ...said] };
    else if (into) out[out.length - 1] = { ...step, point: before.point, box: step.box || before.box, pic: step.pic || before.pic, said: [...before.said, ...said] };
    else if (sends) Object.assign(before, { title: /^(?:Go to|Search for) /.test(before.title) ? before.title : `${before.title} and press Enter`, pic: a.pic || before.pic, said: [...before.said, ...said] });
    else out.push(step);
    start ||= place;
  }
  return out.slice(0, MOST).map(({ act, said, point, box, pic, title, once, times, menus, joined, ...s }) => {
    const on = (r) => pic && r && part(r, pic.bounds), b = on(box);
    const p = point && on({ ...point, w: 1, h: 1 });
    return { ...s, title, say: said.length ? said.map(spoken).join(' ') : sentence(title), pic, box: b && b.w * b.h < 0.35 ? b : null, spot: p ? { x: p.x, y: p.y } : b ? { x: b.x + Math.min(b.w / 2, 0.08), y: b.y + Math.min(b.h / 2, 0.05) } : null };
  });
}

/** "how to export a PDF" as a title. */
function titled(name, steps = []) {
  const s = flat(name).replace(/^(?:on|about|for|of|called)\s+/i, '').replace(/[.!?]+$/, '');
  if (s) return cut(s.charAt(0).toUpperCase() + s.slice(1), 90);
  const place = steps.find((x) => x.place)?.place;
  return place ? `A short guide to ${cut(place, 50)}` : 'A short guide';
}

module.exports = { stepsOf, titled, sentence, MOST };
