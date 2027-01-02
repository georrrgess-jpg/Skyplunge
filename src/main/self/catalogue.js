'use strict';
// Everything a person can set about Bob, in one list: what it is called, what else people call it, which choices it has and
// what they are called, what it does, where it stands in his window, and what needs a yes first. It is read from the
// definitions, so that a new setting on the page is one that he knows: the defaults from ../settings.js, the rows from
// renderer/settings.html, their words from settings-parts.js, the look from appearance.js and themes.js. What none of them
// say, how people speak of it, comes from ./words.js.
//
// Read once, shortly after the start (see ../parts/self.js) or when somebody asks before that.
const { Opened } = require('../opening');
const fs = require('fs');
const path = require('path');
const { SETTINGS, KIT, MORE, INSIDE, DOES, dollars } = require('./words');

const VIEW = path.join(__dirname, '../../renderer');
const plain = (html = '') => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (s) => !/^\w+ing\b/.test(s) && /(?:[^s]s|sounds)$/.test(s.replace(/ (?:on|at|in|for|by|as|to|while|when|from|of|with|above|instead)\b.*$/, ''));

/** The rows of the settings page. @returns Map of id => { name, help, find, section, title, values, options, min, max, step } */
function rows(html) {
  const out = new Map(), titles = new Map();
  for (const part of html.split(/(?=<section id=")/).slice(1)) {
    const section = /^<section id="([\w-]+)"/.exec(part)[1], title = plain(/<h2>(.*?)<\/h2>/.exec(part)?.[1]);
    titles.set(section, title);
    const about = plain(/<p class="lead">(.*?)<\/p>/.exec(part)?.[1]);
    for (const row of part.split(/(?=<(?:label|div) class="(?:line|stack|inks)\b)/).slice(1)) {
      const name = plain(/<span>(?:<b[^>]*>)?([^<]+)/.exec(row)?.[1]), help = plain(/<small[^>]*>(.*?)<\/small>/s.exec(row)?.[1]), find = /data-find="([^"]*)"/.exec(row)?.[1] || '';
      const values = [...row.matchAll(/<button data-v="([^"]*)">([^<]+)/g)].map((m) => [m[1], plain(m[2])]), options = [...row.matchAll(/<option value="([^"]*)">([^<]+)/g)].map((m) => [m[1], plain(m[2])]);
      const number = (what) => (new RegExp(`\\b${what}="([\\d.]+)"`).exec(row) || [])[1];
      for (const [, id] of row.matchAll(/\bid="(\w+)"/g)) if (!out.has(id)) out.set(id, { name, help, find, section, title, about, values: values.length ? values : options, ...(number('min') !== undefined && { min: Number(number('min')), max: Number(number('max')), step: Number(number('step')) }) });
    }
  }
  return { rows: out, titles };
}

const whole = (pattern) => new Opened(`^(?:${pattern})$`, 'i');
const literal = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What a value is called that the page shows as a number or a switch. */
function plainly(e, v) {
  if (typeof v === 'boolean') return v ? 'On' : 'Off';
  if (e.money) return dollars(v);
  if (e.unit === 'pixels') return `${v} px`;
  if (e.key === 'textSize') return v ? `${v}%` : 'As Windows';
  if (e.max <= 2) return `${Math.round((v / e.usualIs) * 100)}%`; // his voice, of its usual speed or volume
  if (e.key === 'barAt') return v < 0.34 ? 'Left' : v > 0.66 ? 'Right' : 'Middle';
  if (Array.isArray(v)) return `${v.length} chosen`;
  return v === '' ? 'None' : String(v);
}

/** “I’m dark now.” is said after a change; how it is, without one, is “I’m dark.” @returns '' where that makes no sense */
function asIs(said = '') {
  if (!said || /^This is how|\bno longer\b|\bany ?more\b|\bagain\b|^No more|\bas before\b/.test(said)) return '';
  return cap(said.replace(/^(?:Okay[.,] )?(?:From now on,? )?/i, '').replace(/ (?:from now on|now)\b(?! and then)/g, ''));
}

let built = null;
function build() {
  const { DEFAULTS } = require('../settings');
  const { PARTS, HELP, BROWSERS, INKS } = require('../../renderer/settings-parts.js');
  const { THEMES } = require('../../renderer/themes.js');
  const { choices, switches, LABELS } = require('../../renderer/appearance.js');
  const { rows: page, titles } = rows(fs.readFileSync(path.join(VIEW, 'settings.html'), 'utf8'));
  const list = [];

  /** @param had { name, help, find, values: [[value, name, more words]], min, max, step, place, group } from the pages */
  const add = (key, w, usual, had) => {
    const kind = w.hand ? 'hand' : typeof usual === 'boolean' ? 'switch' : had.values?.length && !w.steps && !w.money ? 'one' : typeof usual === 'number' ? 'number' : 'hand';
    const typed = (v) => (typeof usual === 'number' ? Number(v) : v);
    const values = (had.values || []).map(([v, name, more]) => ({ v: typed(v), name, say: whole([literal(name), literal(String(v) || name), w.values?.[v], more].filter(Boolean).join('|')) }));
    // Other words for on and off may have been given to a switch.
    const e = {
      key, kind, usual, name: had.name || cap(w.is), is: w.is, help: had.help || DOES[key] || '', find: had.find || '', values, group: had.group || '', place: w.at ?? had.place ?? '',
      ...(had.max !== undefined || w.max !== undefined ? { min: w.min ?? had.min, max: w.max ?? had.max } : {}), ...(w.steps && { steps: w.steps }), step: w.step ?? had.step, bit: w.bit, much: w.much, unit: w.unit || '', money: !!w.money,
      say: w.say, own: w.own === true || !w.own ? !!w.own : whole(w.own), named: !!w.named, task: !!w.task, bare: w.bare && whole(w.bare), wants: (w.wants || []).map(([re, v]) => [whole(re), v]), up: w.up, down: w.down, verbs: w.verbs, more: w.values || {}, on: w.on, off: w.off,
      asks: w.asks && whole(w.asks), elsewhere: w.elsewhere && whole(w.elsewhere), plainly: w.plainly && whole(w.plainly), plain: w.plain !== false, order: w.order, near: w.near, usualIs: w.usualIs, hand: w.hand || '', kit: !!had.kit, keys: w.keys, part: w.part, already: w.already,
      risk: w.risk || (() => ''),
    };
    e.nameOf = (v) => (w.name ? w.name(v) : e.values.find((x) => x.v === v)?.name ?? plainly(e, v));
    e.color = (v) => (/^#/.test(v) ? v : '');
    /** What a choice of it means, in the words of the page. */
    e.helpOf = (v) => had.means?.[v] || e.help;
    /** Said after it has been changed. */
    e.now = (v) => (w.now ? w.now(v, e.nameOf(v)) : `${cap(w.is)}: ${e.nameOf(v)}.`);
    /** In a few words, for a list of several. */
    e.brief = (v) => (typeof v === 'boolean' ? (w.brief ? w.brief(v) : `${w.is} ${v ? 'on' : 'off'}`) : w.brief ? w.brief(v, e.nameOf(v)) : `${w.is}: ${e.nameOf(v)}`);
    /** The answer when somebody asks how it is. */
    e.answers = !!w.tells || !w.hand; // can be told, though it may only be entered by hand
    e.yes = w.yes || ((v) => (typeof v === 'boolean' ? v : null));
    e.tells = (v) => {
      // A voice or a look may be gone since it was chosen, and a setting may never have been made.
      const unset = `${cap(w.is)}: that isn’t set to anything I know.`;
      if (v === undefined || v === null) return unset;
      const known = (s) => (/\bundefined\b/.test(s) ? unset : s);
      if (w.tells) return known(w.tells(v) || unset);
      const said = asIs(w.now?.(v, e.nameOf(v)));
      if (said) return known(said);
      if (typeof v === 'boolean') return `${cap(w.is)} ${plural(w.is) ? 'are' : 'is'} ${v ? 'on' : 'off'}.`;
      const brief = e.brief(v);
      return brief ? `${cap(brief)}.` : unset;
    };
    list.push(e);
  };

  // What the page shows in a way of its own: colours, and a list that depends on the PC.
  const special = {
    accent: { name: 'My colors', values: THEMES.map((t) => [t.a, t.name, t.say.split(',').map((s) => literal(s.trim())).join('|')]) },
    inkColour: { name: 'Color of my writing', values: Object.entries(INKS).map(([name, v]) => [v, name, v ? '' : "bob(?:'s)? colou?rs?|your(?: own)? colou?rs?|match(?:ing)?|(?:the )?same"]) },
    browser: { values: [['', 'The one Windows uses'], ...Object.entries(BROWSERS)] },
  };
  const parts = new Map(PARTS.flatMap(([group, , , rs]) => rs.filter((r) => r.k).map((r) => [r.k, { ...r, group }])));
  for (const [key, w] of Object.entries(SETTINGS)) {
    const r = page.get({ secret: 'key', keys: 'allKeys' }[key] || key), p = parts.get(key), usual = w.usual ?? DEFAULTS[key] ?? '';
    const words = p ? { name: p.t, help: typeof p.help === 'string' ? p.help : '', find: p.find, values: (p.order || Object.keys(p.of3 || {})).map((v) => [v, p.of3[v]]), min: p.min, max: p.max, step: p.step, place: `settings#${key}`, group: titles.get('s-easier') }
      : r ? { ...r, place: `settings#${key}`, group: r.title } : {};
    if (words.values?.length === 0) delete words.values;
    // Choices that only ./words.js knows: those of what stands on another page, or nowhere.
    if (!words.values && w.values && !w.money && typeof usual !== 'boolean') words.values = Object.keys(w.values).map((v) => [v, cap(w.brief ? w.brief(typeof usual === 'number' ? Number(v) : v, '') : v)]);
    words.means = HELP[key] || (p && typeof p.help === 'object' ? p.help : null);
    if (words.means) words.help ||= words.means[usual] || '';
    add(key, w, usual, { ...words, ...special[key], ...(key === 'barAt' && { values: [[0, 'Left'], [0.5, 'Middle'], [1, 'Right']] }) });
  }
  for (const [key, w] of Object.entries(KIT)) {
    const l = LABELS[key];
    add(key, w, key in switches ? switches[key] : choices[key]?.[0] ?? '', {
      kit: true, name: l?.name, group: 'Personalize', place: `start#personalize-${l?.tab || 'Start'}${l ? `-${key}` : ''}`,
      values: choices[key]?.map((v, i) => [v, l.values[i], key === 'windowColor' && i ? THEMES[i - 1].say.split(',').map((s) => literal(s.trim())).join('|') : '']),
    });
  }
  for (const [key, w] of Object.entries(MORE)) add(key, w, key === 'guard', { name: cap(w.is) });
  const by = new Map(list.map((e) => [e.key, e]));
  return { list, by, titles };
}
/** @returns { list, by: Map of key => entry, titles: Map of a section's id => its title } */
const catalogue = () => (built ||= build());

/**
 * What it is at, and what a change of it means for the settings file: the look and the way of working lie together in
 * `styleKit`, and “the little sounds” are two at once.
 */
function reader(settings, parts = {}) {
  const { styleOf } = require('../../renderer/appearance.js');
  const of = (key, from = settings.get('styleKit')) => styleOf(from)[key];
  return {
    get(e) {
      if (e.part === 'guard') return parts.guard?.enabled?.() ?? true;
      if (e.keys) return e.keys.some((k) => settings.get(k));
      if (e.kit) return of(e.key);
      if (e.key === 'secret') return '';
      if (e.key === 'liveStyle') return settings.get(e.key) || require('../pen/styles').styleOf(settings).key; // as long as none was chosen it goes by how it was set before there were styles
      return settings.get(e.key);
    },
    /** @param patch what has been gathered so far, for several at once */
    put(e, v, patch = {}) {
      if (e.keys) return { ...patch, ...Object.fromEntries(e.keys.map((k) => [k, v])) };
      if (e.kit) return { ...patch, styleKit: { ...(patch.styleKit || settings.get('styleKit')), [e.key]: v } };
      return { ...patch, [e.key]: v };
    },
    /** What is different between two states of the settings, as entries with their old and new value. */
    changes(before, after) {
      const out = [];
      for (const e of catalogue().list) {
        if (e.keys || e.part || e.kind === 'hand') continue;
        if (e.kit) {
          if (!('styleKit' in after)) continue;
          const was = of(e.key, before.styleKit), now = of(e.key, after.styleKit);
          if (was !== now) out.push({ e, was, now });
        } else if (e.key in after && before[e.key] !== after[e.key]) out.push({ e, was: before[e.key], now: after[e.key] });
      }
      return out;
    },
  };
}

module.exports = { catalogue, reader, rows, INSIDE };
