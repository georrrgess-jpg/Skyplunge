'use strict';
// What is in a window, as a person would list it: the buttons, links, boxes
// and choices in view, with their names and state. Windows reports far more
// than that, so most of the work here is leaving things out. Also decides which
// of them someone means by a name.

const { meaning, alike } = require('./looks');
const { nameOf } = require('./icons');
const { labelRisk } = require('./risk');
const { createHash } = require('node:crypto');

const BUTTON = 50000, EDIT = 50004, LINK = 50005, WORDS = 50020, PAGE = 50030, WINDOW = 50032;
const KINDS = {
  50002: 'checkbox', 50003: 'dropdown', [EDIT]: 'field', [LINK]: 'link', 50007: 'item', 50011: 'menu', 50013: 'radio', 50015: 'slider',
  50016: 'number', 50019: 'tab', 50024: 'tree item', 50029: 'row', [PAGE]: 'text area', 50035: 'column',
};
const kindOf = (type) => KINDS[type] || 'button';
const FIELDS = new Set([EDIT, 50003, 50016, PAGE]);
const PLAIN = new Set([50006, WORDS, 50025, 50026, 50033]); // pictures, text and unnamed kinds: the least telling
const LISTED = new Set([50007, 50024, 50029, 50035]);
const TREE = 50024, ICONS = new Set([BUTTON, 50031, 50011, 50019, 50007]);

// Chrome and Office put invisible marks and icon letters into names.
const tidyName = (s) => (s || '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufffc\ue000-\uf8ff\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();

const area = (r) => r.w * r.h;
const holds = (a, b, slack = 3) => Math.abs(a.x - b.x) <= (a.w - b.w) / 2 + slack && Math.abs(a.y - b.y) <= (a.h - b.h) / 2 + slack;
const CAPTION = /^(?:minimi[sz]e|maximi[sz]e|restore(?: down)?|close)$/i;
const EDGE = 14; // how far at most a window's own X is from its edge. An X that a page or program has drawn in there keeps more distance

/** Whether this is one of the window's own buttons in its top right corner. */
function isCaption(r, box, scale) {
  if (r.front || !box || r.type !== BUTTON || !CAPTION.test(r.name) || r.y - box.y >= 48 * scale) return false;
  const room = box.x + box.width - r.x;
  return /^close$/i.test(r.name) ? room - r.w / 2 <= EDGE * scale : room < 160 * scale;
}

/** The part of `r` that lies within `box`, or null. */
function clip(r, box) {
  if (!box) return r;
  const left = Math.max(r.x - r.w / 2, box.x), right = Math.min(r.x + r.w / 2, box.x + box.width);
  const top = Math.max(r.y - r.h / 2, box.y), bottom = Math.min(r.y + r.h / 2, box.y + box.height);
  if (right - left < 5 || bottom - top < 5) return null;
  return { ...r, x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2), w: Math.round(right - left), h: Math.round(bottom - top) };
}

/** One button told of more than once: a box over a box is a child of both, so its "Yes" comes with each of the layers. */
const sameButton = (a, b) => a.type === b.type && PRESSABLE.has(a.type) && !!a.name && a.name === b.name && (a.automationId || '') === (b.automationId || '') &&
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && (a.url || '') === (b.url || '');

/** Two entries for one thing: which of them to drop, or null when they are different things. `inner` lies within `outer`. */
function twin(outer, inner) {
  // The layer on top is told of first, and that is the one the press is checked against.
  if (sameButton(outer, inner)) return inner.front && !outer.front ? outer : inner;
  // A search flyout can put an identically named field directly over its opener.
  // Neither is a child of the other, even when their rectangles coincide.
  if (!!outer.front !== !!inner.front || outer.layer !== inner.layer) return null;
  const a = outer.name.toLowerCase(), b = inner.name.toLowerCase();
  if (a === b) {
    // Editable combo boxes (including Run's Open box) also expose a nested edit.
    // Only that child is taking the keys. Pressing the parent toggles the list.
    if (outer.type === 50003 && inner.type === EDIT && inner.focused) return outer;
    if (PLAIN.has(outer.type) !== PLAIN.has(inner.type)) return PLAIN.has(outer.type) ? outer : inner;
    if (LISTED.has(outer.type) !== LISTED.has(inner.type)) return LISTED.has(outer.type) ? outer : inner;
    return area(inner) * 2 > area(outer) ? outer : inner;
  }
  // The words and pictures inside a button.
  return PLAIN.has(inner.type) && !PLAIN.has(outer.type) && !FIELDS.has(outer.type) && b && a.includes(b) ? inner : null;
}

/** Top to bottom and left to right, the way it is read. */
function inOrder(list) {
  const rows = [];
  for (const r of [...list].sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    if (row && r.y - row.y <= Math.max(6, Math.min(r.h, row.h, 40) / 2)) row.items.push(r);
    else rows.push({ y: r.y, h: r.h, items: [r] });
  }
  return rows.flatMap((row) => row.items.sort((a, b) => a.x - b.x));
}

/** The kind of entry that the biggest list in a window is made of, such as the emails of an inbox or the files of a folder, or null. */
function mainList(list, whole) {
  const lists = new Map();
  for (const r of list) if (LISTED.has(r.type) && !r.front && !r.frame) lists.set(r.type, [...(lists.get(r.type) || []), r]);
  const size = (rows) => rows.reduce((n, r) => n + area(r), 0);
  const [type, rows] = [...lists].sort((a, b) => size(b[1]) - size(a[1]))[0] || [];
  return rows?.length > 3 && size(rows) > whole * 0.12 ? type : null;
}

/** The state of a found thing: what is in it, and whether it is on or open. */
function stateOf(r) {
  const state = {};
  if (r.value && !r.password) state.value = tidyName(r.value);
  if ([0, 1].includes(r.toggle)) state.on = r.toggle === 1;
  else if (r.selected || (r.type === 50013 && 'selected' in r)) state.on = !!r.selected;
  if (r.open === 1) state.open = true;
  else if (r.open === 0 && (r.type === TREE || r.type === BUTTON)) state.open = false; // more comes out of it; of a drop-down or a menu that goes without saying
  return state;
}

// Compare all identifying columns without retaining their text or sending
// another column to the model. Sorting can move a whole record. A direct
// pointer action also pins each label to its original location.
function rowKey(labels, fixed = false) {
  const parts = labels.map((r) => JSON.stringify(fixed ? [r.type, r.name, r.x, r.y, r.w, r.h, r.automationId] : [r.type, r.name]));
  return parts.length ? createHash('sha256').update(JSON.stringify(parts.sort())).digest('hex') : '';
}

/**
 * Turns what the worker found into a list of things to press or type in.
 * @param box the window: { x, y, width, height, scale }, x and y being its corner
 * @param docs also what can be written in though the keyboard is elsewhere: for work in a window behind the others
 * @returns { items, headings, notes } where an item's x and y are its middle, in physical pixels
 */
function sort(raw, { box = null, browser = false, max = 120, docs = false } = {}) {
  const scale = box?.scale || 1;
  const all = raw.map((r) => (r.front ? r : clip(r, box))).filter(Boolean).map((r) => ({ ...r, name: tidyName(r.name) }));
  const page = browser && all.filter((r) => r.type === PAGE && !r.front).sort((a, b) => area(b) - area(a))[0];
  const top = page ? page.y - page.h / 2 : -Infinity;
  const strip = browser ? all.filter((r) => r.type === 50019 && !r.front && r.y < top) : [];
  const headings = [], notes = [], spots = [];
  let list = [], shutter = null, grey = []; // what is there but greyed out
  const written = all.filter((r) => r.type === WORDS);
  for (const r of all) {
    if (!r.name && ICONS.has(r.type) && !r.dialog && (r.name = tidyName(nameOf(r, written)))) r.sign = true;
    if (r.type === WORDS && !r.presses) {
      if (r.name) (r.heading ? headings : notes).push(r);
      continue;
    }
    if (r.off && r.name && !r.dialog && r.type !== WINDOW && r.type !== PAGE) grey.push(r);
    if (r.off || r.dialog || r.type === WINDOW) continue;
    if (r.type === PAGE && (browser || !(r.focused || docs))) continue;
    if (r.type === PAGE && !docs) delete r.value;
    if (r.type !== PAGE && (!PLAIN.has(r.type) || r.presses)) spots.push(r); // with or without a name, for aiming
    if (!r.name && !FIELDS.has(r.type)) continue;
    if (isCaption(r, box, scale)) {
      if (/^close$/i.test(r.name)) shutter = r;
      continue;
    }
    if (!r.front && r.y < top) r.frame = true; // the browser's own buttons, not the page's
    if (r.frame && r.type === 50019) continue; // `tab` is for those
    if (r.frame && r.type === BUTTON && isCloser(r.name) && strip.some((s) => holds(s, r))) continue; // and for the X on each
    list.push(r);
  }

  const dropped = new Set();
  const large = [...list].sort((a, b) => area(b) - area(a));
  for (let i = 0; i < large.length; i++) {
    for (let k = i + 1; k < large.length && !dropped.has(large[i]); k++) {
      if (dropped.has(large[k]) || !holds(large[i], large[k])) continue;
      const gone = twin(large[i], large[k]);
      if (gone) dropped.add(gone);
    }
  }
  list = list.filter((r) => !dropped.has(r));
  // The picture next to a link of the same name leads to the same place.
  const real = new Map(list.filter((r) => !PLAIN.has(r.type)).map((r) => [r.name, r]));
  list = list.filter((r) => !PLAIN.has(r.type) || !real.has(r.name) || Math.hypot(real.get(r.name).x - r.x, real.get(r.name).y - r.y) > 250 * scale);

  let chosen = [...inOrder(list.filter((r) => r.front)), ...inOrder(list.filter((r) => !r.front))];
  // Of a button on every row the first few will do, and a long list should not crowd out the rest.
  const seen = {}, main = box && mainList(chosen, box.width * box.height);
  const count = (k) => (seen[k] = (seen[k] || 0) + 1);
  for (const r of chosen) {
    const alike = count(`${r.type} ${r.name}`), kind = count(r.type);
    r.worth = weight(r) - (alike > 2 ? 35 : 0) - Math.min(18, kind * 0.4);
    if (r.type === main) r.main = true;
  }
  const cut = {};
  if (chosen.length > max) {
    const best = new Set([...chosen].sort((a, b) => b.worth - a.worth).slice(0, max));
    for (const r of chosen) if (!best.has(r) && !r.frame) cut[kindOf(r.type)] = (cut[kindOf(r.type)] || 0) + 1;
    chosen = chosen.filter((r) => best.has(r));
  }

  const worth = new Map(chosen.map((r, i) => [i + 1, r.worth]));
  const items = chosen.map((r, i) => {
    const item = { id: i + 1, name: r.name, type: r.type, x: r.x, y: r.y, w: r.w, h: r.h, ...stateOf(r) };
    for (const k of ['focused', 'front', 'frame', 'main', 'password']) if (r[k]) item[k] = true;
    for (const k of ['url', 'layer', 'automationId']) if (r[k]) item[k] = r[k];
    if (r.sign) item.own = ''; // what it calls itself, for finding it again
    if (r.sign && r.help) item.help = r.help;
    return item;
  });
  // A record name is often plain text instead of a link. Keep the unique
  // label beside a repeated control even after the rows are sorted.
  const words = new Map();
  for (const r of [...items, ...notes]) words.set(r.name, words.has(r.name) ? null : r);
  const labels = [...words.values()].filter((r) => r && !r.password && r.name && r.name.length <= 100);
  for (const item of items) {
    if (words.get(item.name) || (!PRESSABLE.has(item.type) && !FIELDS.has(item.type) && ![50002, 50013].includes(item.type)) || item.frame) continue;
    const by = labels.filter((r) => !!r.front === !!item.front && r.layer === item.layer && !r.frame && r.x !== item.x && Math.abs(r.y - item.y) <= Math.max(5, Math.min(r.h, item.h) / 2));
    if (by.length === 1) item.rowLabel = by[0].name;
    else if (by.length > 1) {
      const columns = by.filter((r) => (r.type === WORDS || r.type === LINK || LISTED.has(r.type)) && !holds(item, r));
      if (columns.length) item.rowKey = rowKey(columns);
    }
  }
  return { items, headings, notes, worth, cut, spots, shutter, scale, grey };
}

const WEIGHTS = { [BUTTON]: 40, 50031: 40, 50002: 42, 50003: 45, [EDIT]: 60, [LINK]: 22, 50007: 20, 50011: 40, 50013: 42, 50015: 40, 50016: 45, 50019: 34, 50024: 20, 50029: 18, 50035: 8 };
/** How likely it is to be needed. */
const weight = (r) => (WEIGHTS[r.type] ?? 15) + (r.front ? 60 : 0) + (r.focused ? 60 : 0) + (r.frame ? (r.type === EDIT ? -20 : -45) : 0) - (r.name.length > 60 ? 6 : 0);

const ROWS_TOLD = 12; // of things that are on every row, how many are told with their row
const MAIN_SHARE = 0.5; // of the room, for the entries of the main list

const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
/** Roughly how many tokens a line costs. */
const cost = (s) => (s.match(/[A-Za-z]{1,7}|\d{1,3}|[^\sA-Za-z\d]/g) || []).length;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : /x$/.test(word) ? 'es' : 's'}`;

class Outline {
  /** @param onShown called when the numbers have been handed out */
  constructor(raw, { hwnd = 0, at = Date.now(), onShown, ...options } = {}) {
    Object.assign(this, sort(raw, options), { hwnd, at, onShown });
  }

  /**
   * The list for the model, one thing a line: number, name, kind, state, place.
   * @param shot the screenshot, { w, h, bounds }  @param toShot turns physical pixels into its pixels
   * @param most tokens for the items, roughly  @param only which items to tell about
   */
  text(shot, toShot = (x, y) => ({ x: ((x - shot.bounds.x) / shot.bounds.width) * shot.w, y: ((y - shot.bounds.y) / shot.bounds.height) * shot.h }), { most = 400, only = null } = {}) {
    const lines = [], twice = new Map();
    let told = 0;
    for (const it of this.items) if (it.name && !it.frame) twice.set(it.name, (twice.get(it.name) || 0) + 1);
    for (const it of this.items) {
      if (only && !only(it)) continue;
      const p = toShot(it.x, it.y);
      if (p.x < 0 || p.y < 0 || p.x > shot.w || p.y > shot.h) continue; // on another monitor
      const kind = kindOf(it.type);
      const state = [
        it.password ? 'password field' : kind === 'button' ? '' : kind,
        it.value ? `"${short(it.value, 40)}"` : '',
        it.on === undefined ? '' : it.type === 50019 || LISTED.has(it.type) ? 'selected' : it.on ? 'on' : 'off',
        it.open ? 'open' : it.open === false ? 'closed' : '',
        it.focused ? 'has cursor' : '',
      ].filter(Boolean).join(' ');
      // "Delete" on every row: the row is told as well.
      const [mate] = twice.get(it.name) > 1 && told < ROWS_TOLD && !LISTED.has(it.type) ? beside(this.items, it) : [];
      if (mate) told++;
      const line = `${it.id} ${short(it.name, 50) || '(no name)'}${mate ? ` (beside "${short(mate, 24)}")` : ''}${state ? ` [${state}]` : ''} ${Math.round(p.x)},${Math.round(p.y)}`;
      lines.push({ it, kind, line, worth: this.worth.get(it.id) });
    }
    if (!lines.length) return '';
    let left = most;
    const kept = new Set();
    const keep = (some, floor = 0) => {
      for (const l of some) {
        const c = cost(l.line) + 1;
        if (!kept.has(l) && left - c >= floor) kept.add(l) && (left -= c);
      }
    };
    // The control taking the keys in a search flyout must survive a long list behind it.
    keep(lines.filter((l) => l.it.focused && (!l.it.frame || l.it.type === EDIT)));
    // What a window is there for, its emails or files, gets its share before the menus around it, from the top down.
    keep(lines.filter((l) => l.it.main), most * (1 - MAIN_SHARE));
    // Back, Reload and the like have their own keys.
    keep(lines.filter((l) => !l.it.frame || l.it.type === EDIT).sort((a, b) => b.worth - a.worth));
    this.onShown?.(this);

    const out = ['On screen now. "press #N" presses one; the pair is its middle; no kind means a button.'];
    const front = lines.some((l) => l.it.front);
    const words = short(this.notes.filter((n) => n.front).slice(0, 4).map((n) => n.name).join(' '), 160);
    if (front) out.push(`In front${words ? `, "${words}"` : ''}:`);
    const titles = this.headings.filter((h) => !h.front);
    let behind = false, budget = 60;
    for (const l of lines) {
      if (!kept.has(l)) continue;
      if (front && !l.it.front && !behind) (behind = true), out.push('Behind it:');
      // The heading nearest above it, once.
      if (!l.it.front && !l.it.frame) {
        const above = titles.filter((h) => !h.used && h.y < l.it.y).at(-1);
        titles.forEach((h) => h.y < l.it.y && (h.used = true));
        const c = above ? cost(above.name) + 2 : 0;
        if (above && c <= budget) out.push(`# ${short(above.name, 60)}`), (budget -= c);
      }
      out.push(l.line);
    }
    titles.forEach((h) => delete h.used);
    const kinds = { ...this.cut };
    for (const l of lines) if (!kept.has(l) && !l.it.frame) kinds[l.kind] = (kinds[l.kind] || 0) + 1;
    if (Object.keys(kinds).length) {
      out.push(`Not listed: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => plural(n, k)).join(', ')}.`);
    }
    const grey = [...new Set(this.grey.filter((r) => !r.frame && r.type !== WORDS && (!only || only(r)) && (!front || r.front)).map((r) => short(r.name, 30)))];
    if (grey.length) out.push(`Greyed out: ${grey.slice(0, 6).join(', ')}${grey.length > 6 ? ` and ${grey.length - 6} more` : ''}.`);
    return out.join('\n');
  }

  /**
   * What was in the list before keeps its number, as long as it is there: "#14" means the same thing for the whole job.
   * A number that has become free is not given to something else at once.
   * @param last the list that the model has been given
   */
  adopt(last) {
    if (!last || last.wide || this.wide || String(last.hwnd) !== String(this.hwnd)) return this;
    const groups = (items) => items.reduce((m, r) => m.set(`${r.type}|${r.front ? 1 : 0}|${r.name}`, [...(m.get(`${r.type}|${r.front ? 1 : 0}|${r.name}`) || []), r]), new Map());
    const old = groups(last.items), was = new Map(), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    for (const [k, now] of groups(this.items)) {
      const before = old.get(k) || [];
      // A stationary button can belong to another record after a sort.
      for (const b of before) {
        const same = now.filter((r) => !was.has(r) && sameControl(b, r));
        const exact = b.rowLabel ? same.filter((r) => b.rowLabel === r.rowLabel) : same;
        const one = exact.length === 1 && (b.rowLabel || b.rowKey || ((b.url || b.automationId) && before.filter((r) => sameControl(b, r)).length === 1) || (b.name && before.length === 1 && now.length === 1));
        const next = one ? exact[0] : exact.find((r) => far(r, b) <= 6);
        if (next) was.set(next, b.id);
      }
    }
    const taken = new Set([...last.items.map((r) => r.id)]), worth = new Map();
    this.retired = new Set(taken);
    for (const id of was.values()) this.retired.delete(id);
    let free = 1;
    for (const r of this.items) {
      const id = was.get(r) ?? (() => {
        while (taken.has(free)) free++;
        return free++;
      })();
      worth.set(id, this.worth.get(r.id));
      r.id = id;
    }
    this.worth = worth;
    return this;
  }

  /** The thing with this number. */
  byId(id) {
    return this.items.find((r) => r.id === Number(id));
  }
}

// --- which one is meant ----------------------------------------------------------
const SPELLINGS = [[/\bokay\b/g, 'ok'], [/\be mail(s?)\b/g, 'email$1'], [/\blog ?(in|out|on|off)\b/g, 'log$1'], [/\bsign ?(in|out|up)\b/g, 'sign$1'], [/\bset ?up\b/g, 'setup'], [/\bcolour/g, 'color'], [/\bfavourite/g, 'favorite'], [/\bcentre\b/g, 'center'], [/(\w)ise\b/g, '$1ize']];

// Names of what closes something: a dialog, a banner, a message, a window.
const WAY_OUT = '(?:the|this|esc|escape|button|icon|cross|dialog(?:ue)?|modal|window|pop ?up|banner|box|panel|message|notification|notice|overlay|sidebar|drawer|ad|alert|card|sheet|tour|tip|tooltip|hint|x)';
const CLOSER = new RegExp(`^(?:(?:close|dismiss|x|×)(?: ${WAY_OUT})*|(?:cross|close) (?:button|icon))$`), CROSS = /^[×✕✖⨯✗✘╳🗙❌]\ufe0f?$/u;
const isCloser = (name) => CROSS.test(tidyName(name)) || CLOSER.test(plain(name).replace(/^(?:the|a) /, ''));

const DIGITS = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' }; // what Calculator calls its keys

/** A name without the differences that nobody means: case, accents, dots, shortcuts, "Okay" for "OK". */
function plain(name) {
  const s = tidyName(name).normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[‘’]/g, "'")
    .replace(/\((?:(?:ctrl|alt|shift|win|cmd)\b[^)]*|f\d+|\d+\+?)\)|\b(?:ctrl|alt|shift)\+\S+$/g, ' ').replace(/&/g, ' and ').replace(/n't\b/g, 'nt');
  if (Object.hasOwn(DIGITS, s.trim())) return DIGITS[s.trim()];
  const bare = s.replace(/[^\p{L}\p{N}+#%@$€£]+/gu, ' ').trim();
  return SPELLINGS.reduce((t, [re, to]) => t.replace(re, to), bare) || s.trim();
}

// "the Search box": which kinds a word like that at the end stands for.
const HINTS = [
  [/ radio button$/, [50013]], [/ menu item$/, [50011]], [/ tree item$/, [TREE]], [/ slider$/, [50015]],
  [/ (?:button|icon)$/, [BUTTON, 50031, 50011, LINK, 50019]], [/ link$/, [LINK]], [/ (?:tab)$/, [50019]], [/ (?:check ?box|tick ?box|toggle|switch)$/, [50002, BUTTON]],
  [/ option$/, [50013, 50007, 50011]], [/ (?:field|box|input|text ?box|search ?bar|bar)$/, [EDIT, 50003, 50016]], [/ (?:drop ?down|list|menu|picker)$/, [50003, 50011, BUTTON, 50031]],
  [/ (?:item|row|entry)$/, [50007, 50024, 50029]],
];
const TURNS = new Set(['not', 'no', 'dont', 'never', 'without', 'except', 'skip', 'cancel', 'stop', 'undo', 'cant', 'wont']); // words that change what a button does

/** Whether `phrase` is in `name` as whole words, in one piece, with nothing beside it that turns the meaning round. */
function within(phrase, name) {
  const at = ` ${name} `.indexOf(` ${phrase} `);
  if (at < 0) return false;
  const others = `${name.slice(0, at)} ${name.slice(at + phrase.length)}`.split(' ');
  // A noun alone never asks to do something irreversible to it ("Invoice" vs "Delete invoice").
  if (others.some((w) => TURNS.has(w))) return false;
  if (!labelRisk(name)) return true;
  return !!labelRisk(phrase) && !others.some((w) => /^(all|everything|permanently|forever)$/.test(w) || labelRisk(w));
}

const PRESSABLE = new Set([BUTTON, LINK, 50011, 50031]);

/** Of several that fit, those that a person would mean: in front, of the kind they said, real buttons, not the browser's own. */
function likeliest(hits, kinds) {
  for (const better of [(r) => r.front, (r) => kinds?.includes(r.type), (r) => kinds?.[0] === r.type, (r) => !r.frame, (r) => PRESSABLE.has(r.type) || FIELDS.has(r.type) || r.type === 50002 || r.type === 50013]) {
    const some = hits.filter(better);
    if (some.length) hits = some;
  }
  return hits.filter((r, i) => !hits.slice(0, i).some((o) => o.layer === r.layer && (holds(o, r) || holds(r, o))));
}

const COUNT = /\s*(?:[([]\s*\d[\d.,]*\+?(?:\s+\p{L}+){0,2}\s*[)\]]|,\s*\d[\d.,]*\+?\s+(?:unread|new|ungelesen\p{L}*|neue?|non lus?|sin leer|items?|messages?))\s*$/iu;
/** "Inbox (1.204 unread)" is the Inbox, as a name that is only followed by a count is that name. '' when there is none */
const uncounted = (name) => (COUNT.test(name) ? plain(name.replace(COUNT, '')) : '');

// The long box at the top of a browser. It is called after searching too, and whoever wants the search of the page does not mean it.
const ADDRESS = /^(?:(?:address|location)(?: and search)?(?: bar| field)?|search or (?:enter|type) (?:an? )?(?:web )?(?:address|url)|search (?:with )?.{2,24} or (?:type|enter) (?:an? )?(?:web )?(?:address|url)|(?:adress|adres)-? ?(?:und |en )?(?:such|zoek)?(?:leiste|balk)|barre d.adresse.*|barra (?:de direcciones|degli indirizzi|de endereços?).*)$/iu;
const SEARCHES = /^(?:the )?(?:search|find|suche?|buscar|cerca|recherche[r]?|zoeken?|procurar|pesquisar)(?: (?:box|field|bar|input|for|products?|here|term|words?|the (?:page|site|shop)))*$/iu;
// What such a box is called where it is not called Search.
const SEEKING = /\b(?:search|find|look(?:ing)? for|keywords?|query|what (?:are|do) you|such(?:e|en|begriff\p{L}*)|stichwort|cherche[rz]?|recherche[rz]?|busca[rs]?|búsqueda|cerca|trova|zoek\p{L}*|trefwoord|procura[r]?|pesquis\p{L}*|szukaj|поиск|найти)(?!\p{L})|検索|搜索/iu;
const BOXES = new Set([EDIT, 50003]);

/** What is left without the address bar, for somebody who wants to search the page in front: it has a box of its own. */
function pageOwn(pool, wanted) {
  if (!wanted.some((w) => SEARCHES.test(w.name)) || wanted.some((w) => /\b(?:address|url|location)\b/.test(w.name))) return pool;
  const own = pool.filter((r) => !ADDRESS.test((r.name || '').trim()));
  return own.length < pool.length && own.some((r) => BOXES.has(r.type)) ? own : pool;
}

/** The box to search in by what it is called, or as the only one that there is to write in. */
function searchBox(pool, wanted) {
  const w = wanted.find((x) => SEARCHES.test(x.name));
  if (!w) return null;
  const boxes = pool.filter((r) => BOXES.has(r.type) && !r.password && !ADDRESS.test((r.name || '').trim())), some = boxes.filter((r) => SEEKING.test(r.name || ''));
  const hits = some.length ? some : boxes.length === 1 && boxes[0].type === EDIT && !/\b(?:name|e-?mail|phone|password|message|comment|date|address|amount|quantity|price)\b/i.test(boxes[0].name || '') ? boxes : [];
  return hits.length ? { ...(hits.length === 1 ? { item: hits[0] } : { many: hits }), wanted: w.n, near: true } : null;
}

const ENDING = /(?<=\S)\.(?=\w*[a-z])\w{2,5}$/i;

/**
 * The item that goes by one of these names, in order of preference.
 * @param exact only the whole name counts
 * @param types only things of these kinds
 * @returns { item }, { many: [...] } when it isn't clear which, or null
 */
function pick(items, names, { exact = false, types = null } = {}) {
  const wanted = names.map((n) => {
    const name = plain(n).replace(/^(?:the|a|my) (?=.)/, '');
    const hint = HINTS.find(([re]) => re.test(name));
    return { n, name, whole: plain(n), bare: hint ? name.replace(hint[0], '') : null, kinds: hint?.[1] };
  });
  const pool = pageOwn(types ? items.filter((r) => types.has(r.type)) : items, wanted);
  const named = pool.map((item) => ({ item, name: plain(item.name) }));
  const ways = [
    ({ whole }, r) => r.name === whole,
    ({ name }, r) => r.name === name,
    ({ bare, kinds }, r) => bare && r.name === bare && kinds.includes(r.item.type),
    ({ name }, r) => r.item.name && uncounted(r.item.name) === name,
    ({ name }, r) => ENDING.test(r.item.name || '') && plain(r.item.name.replace(ENDING, '')) === name, // a file, said without its ending
    ({ name }, r) => name.length > 1 && r.name.length < 60 && within(name, r.name),
    ({ bare, kinds }, r) => bare?.length > 1 && r.name.length < 60 && kinds.includes(r.item.type) && within(bare, r.name),
  ];
  for (const [i, way] of (exact ? ways.slice(0, 2) : ways).entries()) {
    for (const w of wanted) {
      const hits = likeliest(named.filter((r) => way(w, r)).map((r) => r.item), w.kinds);
      if (hits.length) return { ...(hits.length === 1 ? { item: hits[0] } : { many: hits }), wanted: w.n, near: i > 4 };
    }
  }
  return exact ? null : searchBox(pool, wanted) || inOtherWords(named, wanted) || bySign(named, wanted);
}

/** "Sign in" for what is called Log in here. */
function inOtherWords(named, wanted) {
  for (const w of wanted) {
    for (const [said, kinds] of [[w.name], [w.bare, w.kinds]]) {
      const others = said ? alike(said) : [], hits = others.length ? likeliest(named.filter((r) => others.includes(r.name) && (!kinds || kinds.includes(r.item.type))).map((r) => r.item), w.kinds) : [];
      if (hits.length) return { ...(hits.length === 1 ? { item: hits[0] } : { many: hits }), wanted: w.n, near: true };
    }
  }
  return null;
}

/** "the gear" for what is called Settings: only a thing that can be pressed, and of several the one with the shortest name. */
function bySign(named, wanted) {
  for (const w of wanted) {
    const like = meaning(w.name);
    if (!like) continue;
    const some = named.filter((r) => like.test(r.name) && r.name.length < 40 && (PRESSABLE.has(r.item.type) || r.item.type === 50002 || r.item.type === 50019));
    const hits = likeliest(some.map((r) => r.item)), small = hits.filter((r) => r.w <= 80 && r.h <= 80), best = small.length ? small : hits;
    if (best.length) return { ...(best.length === 1 ? { item: best[0] } : { many: best }), wanted: w.n, near: true };
  }
  return null;
}

/** What stands on the same line as an item and is there only once: the name on a row tells its buttons from those of the next. */
function beside(items, it) {
  if (it.rowLabel) return [it.rowLabel];
  const once = (n) => items.filter((r) => r.name === n).length === 1;
  return items.filter((r) => r !== it && r.name && !r.password && !!r.front === !!it.front && !!r.frame === !!it.frame && r.layer === it.layer && r.name !== it.name && Math.abs(r.y - it.y) <= Math.max(6, Math.min(r.h, it.h) / 2) && once(r.name)).map((r) => r.name);
}

/** Coordinates and state may change. A different destination, window, or application-supplied control ID is a different target. */
function sameControl(was, now) {
  return was.type === now.type && was.name === now.name && !!was.front === !!now.front && !!was.frame === !!now.frame &&
    !!was.password === !!now.password && was.layer === now.layer && (!was.url || was.url === now.url) && (!was.automationId || was.automationId === now.automationId) &&
    (!was.help || was.help === now.help) && (!was.rowKey || was.rowKey === now.rowKey);
}

/** Where something from an older list is in a newer one, or null when that can't be told for certain. */
function follow(it, older, newer) {
  const alike = (r) => sameControl(it, r);
  const before = older.filter(alike), now = newer.filter(alike);
  const near = (r) => Math.hypot(r.x - it.x, r.y - it.y) <= 6;
  if (!it.rowLabel && before.length === 1 && now.length === 1) return it.name || near(now[0]) ? now[0] : null;
  const mates = beside(older, it);
  if (mates.length) {
    const hits = now.filter((r) => beside(newer, r).some((n) => mates.includes(n)));
    return hits.length === 1 ? hits[0] : null;
  }
  return before.length === now.length ? now.find(near) || null : null;
}

/** Names on the screen that come closest to one that was not found, for telling the model. */
function nearby(items, names, most = 6) {
  const words = new Set(names.flatMap((n) => plain(n).split(' ')).filter((w) => w.length > 2));
  const shared = (r) => plain(r.name).split(' ').filter((w) => words.has(w)).length;
  const some = items.filter((r) => r.name).map((r) => ({ r, s: shared(r) * 100 + weight(r) })).sort((a, b) => b.s - a.s);
  const close = some.filter((x) => x.s >= 100);
  return (close.length ? close : some.filter((x) => !x.r.frame)).slice(0, most).map((x) => x.r);
}

module.exports = { ADDRESS, SEARCHES, isCloser, Outline, sort, stateOf, pick, plain, nearby, beside, follow, sameControl, holds, tidyName, kindOf, FIELDS, PRESSABLE, short, rowKey };
