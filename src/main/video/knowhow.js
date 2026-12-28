'use strict';
// What Bob knows about a job that he has learned from a video, kept inside the skill: for each step what it is for, what
// it is called in the program of this user, what it changes and how to see that it went well. Each run adds to it. After
// two clean runs in a row he has it by heart and needs neither the video nor the model.
const { label, clean, combo, sentence, KINDS } = require('./steps');
const { isSecret } = require('../memory/secrets');

const CLEAN = 2;
const list = (raw, most, one) => (Array.isArray(raw) ? raw : []).map(one).filter(Boolean).slice(0, most);
const way = (raw) => { const p = list(raw, 6, label); return p.length ? p : null; };

/** A step made only of what is known and allowed, or null. */
function properStep(raw) {
  if (!raw || !/^s\d{1,3}$/.test(raw.id) || !KINDS.includes(raw.does)) return null;
  const s = { id: raw.id, does: raw.does, at: Math.max(0, Number(raw.at) || 0), words: clean(raw.words, 120), meaning: clean(raw.meaning, 90), changes: clean(raw.changes, 120), see: list(raw.see, 3, label), taste: raw.taste === true, why: clean(raw.why, 110) };
  if (raw.does === 'key') { s.keys = combo(raw.keys); if (!s.keys) return null; }
  if (['menu', 'press', 'set', 'hand'].includes(raw.does)) s.label = label(raw.label);
  if (raw.does === 'menu') { s.path = way(raw.path); if (!s.path) return null; }
  if (['press', 'set'].includes(raw.does) && !s.label) return null;
  if (['set', 'type'].includes(raw.does)) { s.value = clean(raw.value, 400); if (isSecret(s.value)) s.value = ''; }
  if (raw.does === 'type' && !s.value && !s.taste) return null;
  // What was learned here
  const ways = list(raw.ways, 3, way), ok = list(raw.ok, 3, label), not = list(raw.not, 4, way);
  return { ...s, ...(raw.unsure ? { unsure: true } : {}), ...(ways.length ? { ways } : {}), ...(ok.length ? { ok } : {}), ...(not.length ? { not } : {}), ...(raw.loose ? { loose: true } : {}), ...(raw.by ? { by: clean(raw.by, 12) } : {}) };
}
/** @returns { title, program, exe, version, web, file, clean, runs, video: { title, site, url }, steps } or null */
function proper(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const steps = list(raw.steps, 80, properStep).filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i);
  if (!steps.length) return null;
  let url = '';
  try { const u = new URL(raw.video?.url); if (/^https?:$/.test(u.protocol) && !u.username) url = u.href.slice(0, 500); } catch {}
  return { title: clean(raw.title, 60), program: clean(raw.program, 40), exe: clean(raw.exe, 40).toLowerCase(), version: clean(raw.version, 24), web: raw.web === true, file: clean(raw.file, 30),
    clean: Math.min(99, Math.max(0, Math.floor(Number(raw.clean) || 0))), runs: Math.max(0, Math.floor(Number(raw.runs) || 0)), video: { title: clean(raw.video?.title, 160), site: clean(raw.video?.site, 40), url }, steps };
}

/** Whether he can do it without the video and without asking the model anything. */
const byHeart = (how) => !!how && how.clean >= CLEAN;

/** The line that does one step in a skill. The words after the number are only for whoever reads it. */
const lineOf = (s, gap = '') => `learned ${s.id} ${sentence({ ...s, value: gap ? '' : s.value }).replace(/[{}|\n]/g, ' ')}${gap ? ` | {${gap}}` : ''}`.trim();

/** Everything a skill needs, from a job that has gone through. @param values what the user has chosen: { s4: '30' } */
function skillOf(how, values = {}) {
  const params = [], lines = how.steps.map((s) => {
    const v = values[s.id] ?? s.value;
    if (!s.taste || !v || !['set', 'type'].includes(s.does)) return lineOf(s);
    const key = `v_${s.id}`;
    params.push({ key, label: s.label || 'Text', kind: 'text', value: String(v), ask: false });
    return lineOf(s, key);
  });
  return { name: how.title || 'What the video shows', about: `Learned from a video${how.video.title ? `: ${how.video.title}` : ''}`.slice(0, 160), wordings: [], lines, params, how };
}

/** The same in ordinary lines, for somebody else: their program may have other names for things, and they get no secrets of this one. */
function plainLine(s, value = s.value) {
  const quoted = (n) => n.replace(/"/g, '');
  const p = s.ways?.[0] || s.path || [s.label];
  switch (s.does) {
    case 'menu': case 'press': return p.map((n) => `press ${n}`);
    case 'set': return value ? [`set "${quoted(s.label)}": ${value}`] : [`yours Set ${s.label}`];
    case 'key': return [`key ${s.keys}`];
    case 'type': return [`type ${value}`];
    default: return [`yours ${s.words}`];
  }
}

/** One line of a skill for a file: a step from the video becomes the plain lines that anybody's Bob can do. */
function shared(line, how) {
  const m = /^learned\s+(s\d+)(?:[^|]*)(?:\|\s*(.*))?$/i.exec(line), s = m && how.steps.find((x) => x.id === m[1]);
  return s ? plainLine(s, m[2] || s.value) : [line];
}

/** What a run has taught him about a step. Nothing of it needs the model the next time. */
function learn(step, { way: went, by = '', ok = [], missed = [], loose }) {
  if (went?.length) {
    const key = (p) => p.join('>').toLowerCase();
    step.ways = [went, ...(step.ways || []).filter((p) => key(p) !== key(went))].slice(0, 3);
    if (by) step.by = by;
    const gone = [...(missed || []), ...(step.not || [])].filter((p, i, all) => key(p) !== key(went) && all.findIndex((x) => key(x) === key(p)) === i).slice(0, 4);
    if (gone.length) step.not = gone;
  }
  if (ok.length) step.ok = ok.slice(0, 3);
  if (loose !== undefined) { if (loose) { step.loose = true; delete step.ok; } else delete step.loose; }
  return step;
}
/** After a whole run. Only one in which nothing had to be put right counts as clean. */
function ranOnce(how, fixed) {
  how.runs++;
  how.clean = fixed ? 0 : how.clean + 1;
  return how;
}

module.exports = { proper, properStep, byHeart, skillOf, lineOf, plainLine, shared, learn, ranOnce, CLEAN };
