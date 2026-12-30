'use strict';
// Reads the lists that a model writes for a film or a recording: JSON, forgiving about commas and remarks and strict about everything
// else. Each field is known by name, kind and range; what is not known is refused with words that say what there is.
const path = require('path');

/** @returns the object. Throws { mend: true } */
function parse(source) {
  const no = (why) => { throw Object.assign(new Error(why), { mend: true }); };
  let text = '', quoted = false;
  const s = String(source).trim();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { text += c === '\n' ? '\\n' : c; if (c === '\\') text += s[++i] ?? ''; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; text += '\n'; continue; }
    if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i); if (i < 0) break; i++; continue; }
    if (c === ',' && /^\s*(?:\/\/[^\n]*\s*)*[\]}]/.test(s.slice(i + 1, i + 300))) continue;
    text += c;
  }
  let o;
  try { o = JSON.parse(text); } catch (e) {
    const at = Number(/position (\d+)/.exec(e.message)?.[1] ?? -1);
    no(`That is no valid JSON${at >= 0 ? ` in line ${text.slice(0, at).split('\n').length}, near: ${text.slice(Math.max(0, at - 30), at + 20).replace(/\s+/g, ' ')}` : `: ${e.message}`}`);
  }
  return o && typeof o === 'object' && !Array.isArray(o) ? o : no('The source has to be one JSON object.');
}

/** Seconds, also from "1:23.5" or "01:02:03". */
const time = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*(?:\d+:){0,2}\d+(?:\.\d+)?\s*s?\s*$/.test(v) ? v.replace(/s\s*$/, '').split(':').reduce((a, x) => a * 60 + Number(x), 0) : NaN);

/** What is meant is plain, so it isn't worth another turn: one entry without its [ ], a file or a text alone, [from, to], and start and end. */
const easy = (v, plan) => (typeof v === 'string' || (v && typeof v === 'object' && !Array.isArray(v)) ? [v] : v)?.map?.((x) => {
  if (typeof x === 'string') return plan.file ? { file: x } : plan.text ? { text: x } : x;
  if (Array.isArray(x)) return plan.from && x.length === 2 ? { from: x[0], to: x[1] } : x;
  if (!x || typeof x !== 'object') return x;
  const y = { ...x };
  for (const [a, b] of [['start', 'from'], ['end', 'to']]) if (a in y && !(b in y) && plan[b] && !plan[a]) { y[b] = y[a]; delete y[a]; }
  return y;
}) ?? v;
/** The files by their names, where the model has not written their short ones. */
function byName(lists, media) {
  const ids = Object.fromEntries(Object.values(media).map((m) => [m.name, m.id]));
  for (const list of lists) for (const x of list || []) for (const k of ['file', 'sound']) if (typeof x?.[k] === 'string' && !Object.hasOwn(media, x[k])) x[k] = ids[path.basename(x[k])] || ids[x[k]] || x[k];
}

/**
 * Goes through an object by a plan of its fields and gives back a clean copy.
 * Kinds: ['num', from, to, default], ['time', default], ['text', letters, default], ['yes', default], ['one', [values], default], ['many', plan, most], ['some', plan] an object or
 * nothing, ['pair', from, to, default], ['colour', default]. A default of undefined means that it has to be there. num and one take further words: ['num', 0, 24, 'auto', ['auto']]
 */
function clean(o, plan, bad, at = '') {
  const out = {}, where = (k) => (at ? `${at}.${k}` : k);
  if (!o || typeof o !== 'object' || Array.isArray(o)) { bad.push(`${at || 'The source'} has to be an object in { }`); return out; }
  for (const k of Object.keys(o)) if (!Object.hasOwn(plan, k)) bad.push(`“${where(k)}” is not known. There is ${Object.keys(plan).join(', ')}`);
  for (const [k, [kind, ...p]] of Object.entries(plan)) {
    let v = Object.hasOwn(o, k) ? o[k] : undefined; const none = v === undefined || v === null;
    const def = (d) => { if (none && d === undefined) bad.push(`${where(k)} is missing`); return d; };
    if (kind === 'many') { if (!none) v = easy(v, p[0]); if (!none && !Array.isArray(v)) bad.push(`${where(k)} has to be a list in [ ]`); else if (v?.length > (p[1] || 400)) bad.push(`${where(k)} has more than ${p[1] || 400} entries`); out[k] = Array.isArray(v) ? v.slice(0, p[1] || 400).map((x, i) => clean(x, p[0], bad, `${where(k)}[${i}]`)) : []; }
    else if (kind === 'some') out[k] = none || v === false ? null : clean(v === true ? {} : v, p[0], bad, where(k));
    else if (none) out[k] = kind === 'num' ? def(p[2]) : kind === 'text' ? def(p[1]) : kind === 'one' ? def(p[1]) : kind === 'pair' ? def(p[2]) : def(p[0]);
    else if (kind === 'num') { const n = typeof v === 'string' && !p[3]?.includes(v) && v.trim() ? Number(v.replace(/\s*(?:db|lufs|hz|%|s|x)$/i, '')) : v; if (p[3]?.includes(n)) out[k] = n; else if (Number.isFinite(n) && p[0] !== undefined && Math.max(p[0] - n, n - p[1]) <= (p[1] - p[0]) * 0.1) out[k] = Math.min(p[1], Math.max(p[0], n)); // a little too much is as much as there is
    else if (typeof n !== 'number' || !Number.isFinite(n) || n < p[0] || n > p[1]) { bad.push(`${where(k)} has to be a number from ${p[0]} to ${p[1]}${p[3] ? ` or ${p[3].map((x) => JSON.stringify(x)).join(', ')}` : ''}`); out[k] = p[2] ?? p[0]; } else out[k] = n; }
    else if (kind === 'time') { const n = time(v); if (!(n >= 0 && n < 86400)) { bad.push(`${where(k)} has to be seconds, such as 12.5`); out[k] = p[0] ?? 0; } else out[k] = n; }
    else if (kind === 'text') { if (typeof v !== 'string' || v.length > p[0]) { bad.push(`${where(k)} has to be a text of at most ${p[0]} letters`); out[k] = String(v).slice(0, p[0]); } else out[k] = v.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ''); }
    else if (kind === 'yes') { if (typeof v !== 'boolean') bad.push(`${where(k)} is true or false`); out[k] = !!v; }
    else if (kind === 'one') { const hit = p[0].find((x) => String(x).toLowerCase() === String(v).toLowerCase()); if (hit === undefined) bad.push(`${where(k)} is one of ${p[0].join(', ')}`); out[k] = hit ?? p[1] ?? p[0][0]; }
    else if (kind === 'pair') { if (!Array.isArray(v) || v.length !== 2 || v.some((x) => typeof x !== 'number' || x < p[0] || x > p[1])) { bad.push(`${where(k)} is two numbers from ${p[0]} to ${p[1]} in [ ]`); out[k] = p[2] ?? [p[0], p[0]]; } else out[k] = [...v]; }
    else if (kind === 'colour') { if (!/^#[0-9a-f]{6}$/i.test(v)) { bad.push(`${where(k)} is a colour such as #ffcc00`); out[k] = p[0] ?? '#ffffff'; } else out[k] = v.toLowerCase(); }
  }
  return out;
}

const stamp = (t, dec = 0) => { const x = Math.max(0, t), h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = (dec ? (x % 60).toFixed(dec) : String(Math.floor(x % 60))).padStart(dec ? 3 + dec : 2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };

module.exports = { parse, clean, byName, time, stamp };
