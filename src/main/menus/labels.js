'use strict';
// Windows uses a single ampersand for a mnemonic and two for a printed one.
// Consent and menu matching need to see the same verb.
const mnemonic = (s) => s.replace(/&&|&(?=\S)/g, (m) => m === '&&' ? '&' : '');

// These are labels only. A shortcut displayed by an app never becomes input.
const MODS = { control: 'ctrl', strg: 'ctrl', umschalt: 'shift', maj: 'shift', mayús: 'shift', windows: 'win' };
const KEY = /^(?:[a-z0-9]|f(?:[1-9]|1\d|2[0-4])|plus|minus|tab|enter|return|esc(?:ape)?|space|backspace|del(?:ete)?|ins(?:ert)?|home|end|(?:page|pg) ?(?:up|down|dn)|up|down|left|right|[+.,\-/])$/i;
function chord(s) {
  const text = s.trim().toLowerCase().replace(/\s*\+\s*/g, '+').replace(/\+\+$/, '+plus');
  const parts = text.split('+'), key = parts.pop();
  if (!parts.length) return /^f(?:[1-9]|1\d|2[0-4])$/.test(key) ? key : '';
  if (!KEY.test(key) || parts.length > 4) return '';
  const mods = parts.map((p) => Object.hasOwn(MODS, p) ? MODS[p] : p);
  if (mods.some((m) => !/^(?:ctrl|shift|alt|win|cmd)$/.test(m)) || new Set(mods).size !== mods.length) return '';
  return [...mods.sort(), key.replace(/^del$/, 'delete').replace(/^ins$/, 'insert').replace(/^-$/, 'minus').replace(/ /g, '')].join('+');
}

/** "Save As… (Ctrl + Shift + S)" or "Save As…\tCtrl+Shift+S". Keep ordinary parentheses, including file names. */
function label(s) {
  const text = s.trim().replace(/\s*[▸►▶›❯>»▹⏵▾▼]+$/, '').trimEnd();
  const hint = /^(.*?)\s*[(（[]([^()[\]（）]{1,42})[)）\]]$/.exec(text) ||
    /^(.+?)\s+((?:(?:ctrl|control|strg|shift|umschalt|maj|mayús|win|windows|alt|cmd)\s*\+\s*){1,4}(?:(?:page|pg) )?\S+|f\d{1,2})$/i.exec(text);
  if (hint && hint[1] && chord(hint[2])) return { text: hint[1].trimEnd(), keys: hint[2] };
  const [name, keys] = text.split('\t');
  return { text: name.trimEnd(), keys: keys?.trim() || '' };
}

module.exports = { mnemonic, chord, label };
