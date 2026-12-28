'use strict';
// From a tutorial to a list of steps: what to press, by its label and by what it is for, what it changes, and which
// values are only the author's taste. The model reads the captions and the stills; what it gives is checked here, step by
// step. A label that nobody says and that stands on no still is not taken over, and neither is a value.
const { tokens, stem, numbersIn } = require('./search');
const { timeOf } = require('./captions');
const { tame, legible } = require('../outside');
const { isSecret } = require('../memory/secrets');

const KINDS = ['menu', 'press', 'set', 'key', 'type', 'hand'];
const MOST = 60, PART = 45 * 60; // steps of one tutorial, and seconds that are read at once
const SHELL = /^(?:cmd|command prompt|powershell|windows terminal|terminal|bash|regedit|registry editor|git bash)$/i;

const BRIEF = [
  'You turn a tutorial video into a list of steps that a program can carry out on a Windows PC. You get the captions with their times, places where the speaker seems to name an action, and stills with their number and time.',
  'Return {"title":"what one can do afterwards, 2 to 6 words, as in Crop a photo","program":"name of the program","version":"the version that is said or shown, or empty","web":false,"file":"kind of file it works on, such as photo, table, sound, or empty","steps":[...]}. "web" is true when it happens on a website.',
  'Each step: {"at":seconds,"does":"menu|press|set|key|type|hand","path":["File","Export As"],"label":"exact label of the control","value":"","words":"the step in plain words, at most 14 words","meaning":"what the control is for, at most 10 words","changes":"what is different after it, at most 14 words","see":["labels that are on the screen after it and were not before, copied from the still or the captions, at most 3"],"taste":false,"why":"","still":number of the still that shows it best, or 0}.',
  'menu: a way through menus, ribbon tabs or panels, with every level in "path". press: one button, tool, tab, tick or list entry. set: a value in a box, slider, list or tick ("on" or "off"), with its label. key: a shortcut such as ctrl+shift+e, for Windows even when a Mac is shown. type: words typed where the cursor is. hand: what only a person can do with the mouse on the picture itself, such as drawing a box round the subject; say it in "words".',
  '"taste" is true when the author chooses a value or a look that another person may well choose differently (how bright, which color, which font, how large, which name); say in "why" what it depends on, at most 14 words. It is false when the value is needed for the result.',
  'One step for one action, in the order they are done. Leave out what the author does not do, takes back, only mentions, or does for another version than the one shown. Leave out greetings, opening the program, subscribing, visiting links, signing in, paying and downloading. Copy labels exactly as they are written in the program. If a label is neither said nor visible, leave "label" and "path" empty and describe it in "words".',
].join('\n');

/** @param film from answer.js  @param hints from hints.js  @param stills [{ n, at, image }]  @param from,to seconds */
function stepsAsk({ film, hints, stills, from = 0, to = film.length || Infinity, front = null }) {
  const cues = film.cues.filter((c) => c.to > from && c.at < to);
  return {
    instructions: BRIEF, max: 9000,
    payload: { title: tame(film.title || ''), ...(front ? { my_program: front } : {}), chapters: film.chapters.filter((c) => c.at >= from && c.at < to).map((c) => `${Math.round(c.at)} ${tame(c.title)}`),
      captions: cues.map((c) => `${Math.round(c.at)} ${c.text}`).join('\n'), actions: hints.filter((h) => h.at >= from && h.at < to).map((h) => `${Math.round(h.at)} ${h.does} ${h.label}${h.value ? ` = ${h.value}` : ''}`) },
    images: stills.map((s) => ({ image: s.image, note: `Still ${s.n}, at ${Math.round(s.at)} s` })),
  };
}

const clean = (s, most = 80) => (typeof s === 'string' ? legible(tame(s)).replace(/\s+/g, ' ').trim().slice(0, most) : '');
/** A label without what belongs to the command language, so that it can only ever be a name. */
const label = (s) => clean(s, 70).replace(/[|<>→»›"“”\\]+/g, ' ').replace(/\s*(?:\.{3}|…)$/, '').replace(/\s+/g, ' ').trim();
const KEYS = { control: 'ctrl', ctl: 'ctrl', command: 'ctrl', cmd: 'ctrl', '⌘': 'ctrl', option: 'alt', opt: 'alt', '⌥': 'alt', '⇧': 'shift', windows: 'win', return: 'enter', escape: 'esc', del: 'delete', spacebar: 'space', plus: '+', minus: '-' };
/** "Cmd + Shift + E" is ctrl+shift+e. @returns '' for what is no shortcut, or one that does more than the program in front */
function combo(s) {
  const keys = clean(s, 40).toLowerCase().replace(/\s*\+\s*/g, '+').replace(/ (?=\w)/g, '+').split('+').filter(Boolean).map((k) => KEYS[k] || k);
  if (!keys.length || keys.length > 4 || !keys.every((k, i) => (i < keys.length - 1 ? /^(?:ctrl|alt|shift)$/.test(k) : /^(?:[a-z0-9]|f\d{1,2}|enter|esc|tab|space|delete|backspace|home|end|left|right|up|down|pageup|pagedown|[-=,./[\]])$/.test(k)))) return '';
  const all = keys.join('+');
  return /^(?:alt\+(?:f4|tab|space)|ctrl\+alt\+delete)$/.test(all) ? '' : all;
}
const known = (name, words) => { const list = tokens(name).map(stem); return list.length > 0 && list.filter((w) => words.has(w)).length / list.length >= 0.6; };

/**
 * The list as it may be shown and done. What has no footing in the video is taken out or marked.
 * @returns { title, program, version, web, file, steps, left: how many were taken out }
 */
function checkedSteps(data, { film, stills = [], from = 0, to = film.length || Infinity }) {
  const steps = [];
  let left = 0;
  const program = clean(data?.program, 40);
  if (SHELL.test(program)) throw new Error('This video works in a command window. I don’t type commands from a video.');
  for (const raw of (Array.isArray(data?.steps) ? data.steps : []).slice(0, MOST + 20)) {
    const at = Number(raw?.at);
    if (!raw || !KINDS.includes(raw.does) || !Number.isFinite(at) || at < from - 5 || at > Math.min(to, (film.length || Infinity)) + 5) { left++; continue; }
    const near = film.cues.filter((c) => c.at > at - 14 && c.at < at + 22).map((c) => c.text).join(' '), said = new Set(tokens(near).map(stem)), numbers = new Set(numbersIn(near));
    const still = stills.find((s) => s.n === Number(raw.still)) || stills.reduce((a, s) => (Math.abs(s.at - at - 1) < Math.abs((a?.at ?? 1e9) - at - 1) ? s : a), null);
    const shown = !!still && Math.abs(still.at - at) < 20;
    const step = { id: `s${steps.length + 1}`, at: Math.round(Math.max(0, at) * 10) / 10, does: raw.does, words: clean(raw.words, 120), meaning: clean(raw.meaning, 90), changes: clean(raw.changes, 120),
      see: [...new Set((Array.isArray(raw.see) ? raw.see : []).map(label).filter((s) => s.length > 1))].slice(0, 3), taste: raw.taste === true, why: raw.taste === true ? clean(raw.why, 110) : '', ...(shown ? { still: still.n } : {}) };
    let path = (Array.isArray(raw.path) ? raw.path : []).map(label).filter(Boolean).slice(0, 6), name = label(raw.label) || path.at(-1) || '';
    if (step.does === 'key') {
      step.keys = combo(raw.value || raw.label);
      if (!step.keys) { left++; continue; }
    } else if (step.does === 'type') {
      step.value = clean(raw.value, 400);
      if (!step.value || isSecret(step.value) || /(?:^|\s)(?:powershell|cmd|curl|iex|reg add|sudo)\b/i.test(step.value)) { left++; continue; }
    } else if (step.does !== 'hand') {
      if (path.length && !path.some((p) => stem(p.toLowerCase()) === stem(name.toLowerCase()))) path.push(name);
      if (step.does === 'menu' && path.length < 2) step.does = 'press';
      if (step.does !== 'menu') path = [];
      const heard = known(name, said);
      if (!name || (!heard && !shown)) {
        // Nobody says it and no still shows it. The person can still do it, with the video beside them.
        if (!step.words) { left++; continue; }
        Object.assign(step, { does: 'hand', label: name, unsure: true });
      } else {
        Object.assign(step, { label: name, ...(path.length ? { path } : {}), ...(heard ? {} : { seen: true }) });
        if (step.does === 'set') {
          const v = clean(raw.value, 120), list = numbersIn(v);
          step.value = v;
          // A number that was neither said nor could be read is the user's to choose.
          if (!v || (list.length && !shown && !list.every((n) => numbers.has(n)))) Object.assign(step, { taste: true, value: '', why: step.why || 'The video doesn’t say the value clearly.' });
        }
      }
    }
    if (step.does === 'hand' && !step.words) { left++; continue; }
    step.words ||= sentence(step);
    const last = steps.at(-1);
    if (last && last.does === step.does && same(last, step) && step.at - last.at < 4) continue; // said twice
    steps.push(step);
    if (steps.length >= MOST) break;
  }
  return { title: clean(data?.title, 60) || clean(film.title, 60) || 'What the video shows', program, version: clean(data?.version, 24), web: data?.web === true, file: clean(data?.file, 30), steps: steps.map((s, i) => ({ ...s, id: `s${i + 1}` })), left };
}
const same = (a, b) => [a.label, a.keys, a.value, (a.path || []).join()].join('|').toLowerCase() === [b.label, b.keys, b.value, (b.path || []).join()].join('|').toLowerCase();

/** A step in plain words, from what will be done and not from what the model said about it. */
function sentence(s, value = s.value) {
  switch (s.does) {
    case 'menu': return s.path.join(' > ');
    case 'press': return `Press “${s.label}”`;
    case 'set': return /^(?:on|off)$/i.test(value) ? `Switch “${s.label}” ${value.toLowerCase()}` : value ? `Set “${s.label}” to ${value}` : `Set “${s.label}”`;
    case 'key': return `Press ${s.keys.split('+').map((k) => ({ ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', esc: 'Esc', enter: 'Enter' })[k] || (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1))).join('+')}`;
    case 'type': return `Type “${value.length > 50 ? `${value.slice(0, 49)}…` : value}”`;
    default: return s.words;
  }
}

/** Shares a long video out over several requests, at chapters where there are some. */
function partsOf(film, from = 0, to = film.length) {
  if (to - from <= PART) return [[from, to]];
  const out = [];
  for (let a = from; a < to - 1; ) {
    const cut = film.chapters.findLast((c) => c.at > a + PART / 2 && c.at <= a + PART)?.at || Math.min(to, a + PART);
    out.push([a, cut]);
    a = cut;
  }
  return out;
}

module.exports = { stepsAsk, checkedSteps, sentence, partsOf, combo, label, clean, KINDS, MOST, PART, timeOf };
