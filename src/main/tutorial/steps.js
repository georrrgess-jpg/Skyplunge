'use strict';
// From what was done to the steps somebody else can follow, in plain words that are made here.
const { tidy, lasting } = require('../teach/distil');
const { explain } = require('../teach/lines');
const { part } = require('./camera');

const T = { check: 50002, drop: 50003, edit: 50004, link: 50005, item: 50007, menu: 50011, radio: 50013, tab: 50019, words: 50020, tree: 50024, cell: 50029, doc: 50030 };
const BOX = new Set([T.edit, T.drop, 50016, T.doc]), VAGUE = new Set([T.doc, 50032, 50033, 50025, 50026]);
const PASSING = /^(?:tab|shift\+tab|alt|shift|ctrl|win|esc)$/;
const MOST = 80;

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const q = (s, n = 60) => `“${cut(flat(s).replace(/[“”]/g, '"'), n)}”`;
const nameOf = (a) => flat(a.name).replace(/\s+-\s+\d+ running windows?.*$/i, '').replace(/[.…:]+$/, '');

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
  const into = a.field?.name && a.field.type !== T.doc ? ` into ${q(a.field.name, 40)}` : '';
  if (a.secret && !a.unsure) return into && !/pass(?:word|code|phrase)/i.test(a.field.name) ? `Type your own${into}` : 'Type your password';
  if (!flat(a.text)) return `Type your text${into}`;
  return `${a.k === 'paste' ? 'Paste' : 'Type'} ${q(a.text, 70)}${into}`;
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
      return { title: /^press/i.test(text) ? text : `${text} with ${a.combo.map((k) => k[0].toUpperCase() + k.slice(1)).join('+')}`, keys: a.combo };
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
  let place = '', start = null;
  for (const a of acts) {
    if (a.k === 'screen') {
      if (!a.shell) place = lasting(a.title) || a.title;
      continue;
    }
    const said = [...(a.hints || []), ...(a.after || [])], words = worded(a), before = out.at(-1), was = before?.act;
    if (!words) {
      if (said.length && before) before.said.push(...said);
      continue;
    }
    const step = { ...words, act: a, said, place, pic: a.pic || null, point: a.point || null, box: a.box || null };
    const writes = ['text', 'paste'].includes(a.k);
    // A click into a box and what is then written there are one thing to do.
    const into = writes && was?.k === 'click' && was.how !== 'right' && (BOX.has(was.type) || !was.name) && (was.name === a.field?.name || !was.name || VAGUE.has(was.type) || was.type === a.field?.type);
    // So are writing and Enter.
    const sends = a.k === 'key' && a.combo.join('+') === 'enter' && ['text', 'paste'].includes(was?.k);
    if (into) out[out.length - 1] = { ...step, point: before.point, box: step.box || before.box, pic: step.pic || before.pic, said: [...before.said, ...said] };
    else if (sends) Object.assign(before, { title: `${before.title} and press Enter`, pic: a.pic || before.pic, said: [...before.said, ...said] });
    else out.push(step);
    start ||= place;
  }
  return out.slice(0, MOST).map(({ act, said, point, box, pic, title, ...s }) => {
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
