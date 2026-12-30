'use strict';
// What is kept beside the steps of a skill: its stages, the straight ways, what shows that they worked, how the buttons
// looked, and how it went. Whatever comes in goes through here, also from the user's own file, and more strictly from
// somebody else's: nothing that was not made for it gets into a run.
const { late } = require('../late');
const { check, visible, opOf, gaps } = require('../teach/lines');
const { labelRisk } = require('../risk');
const { ACTS } = require('./straight');
const { RUNS, NAMES } = require('./places');
const { presses, boxOf, cut } = late(() => require('./understand'));

const BY = new Set(['disk', 'kit', 'office', 'settings']), IS = new Set(['any', 'file', 'nofile', 'changed', 'word', 'title']);
const PIC = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i;
const text = (s, most) => visible(String(s ?? '')).replace(/\s+/g, ' ').trim().slice(0, most);
const num = (n) => (Number.isFinite(n) ? n : 0);
const inPlaces = (t) => NAMES.some((n) => t.toLowerCase().startsWith(n.toLowerCase())) && !/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(t);

function lineOk(l, from) {
  if (typeof l !== 'string' || l.length > 4000 || /[\r\n]/.test(l) || visible(l) !== l) return false;
  if (!ACTS.test(l)) { try { check(l, { from }); return true; } catch { return false; } }
  if (from === 'file' && !/^(?:disk (?:rename|move|copy|zip|folder) |make |settings )/.test(l)) return false;
  if (/^(?:disk|make) /.test(l)) {
    const files = l.replace(/^(?:disk \w+|make) /, '').replace(/^([^:]*): [^]*$/, /^disk text /.test(l) ? '$1' : '$&').replace(/ \| .*$/, '').split(' => ');
    if (!inPlaces(files[0]) || (files[1] && !/^disk rename /.test(l) && !inPlaces(files[1])) || files.some((f) => RUNS.test(f))) return false;
  }
  return true;
}

/** @param lines the steps of the skill, checked already  @returns the checked data, or null when there is none that fits */
function proper(raw, lines, { from = '' } = {}) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.stages) || !raw.stages.length || raw.stages.length > 80) return null;
  let at = 0;
  const stages = [], foreign = from === 'file';
  for (const [n, s] of raw.stages.entries()) {
    if (!s || s.from !== at || !Number.isInteger(s.to) || s.to <= s.from || s.to > lines.length) return null;
    at = s.to;
    const mine = lines.slice(s.from, s.to), risky = !!s.risky || mine.some((l) => presses(l).some((x) => !!labelRisk(x)));
    const ways = (Array.isArray(s.ways) ? s.ways : []).slice(0, 3).filter((w) => w && BY.has(w.by) && Array.isArray(w.lines) && w.lines.length && w.lines.length <= 40 && w.lines.every((l) => lineOk(l, from))).map((w) => ({ by: w.by, lines: [...w.lines] }));
    const proof = (Array.isArray(s.proof) ? s.proof : []).slice(0, 8).filter((p) => p && IS.has(p.is) && typeof p.text === 'string' && (['word', 'title'].includes(p.is) || inPlaces(p.text))).map((p) => ({ is: p.is, text: text(p.text, 300) }));
    // Where somebody else's stage sends or buys something, a straight way beside it could only hide that.
    if (foreign && risky) ways.length = 0;
    stages.push({ id: `s${n + 1}`, name: text(s.name, 160) || `Stage ${n + 1}`, from: s.from, to: s.to, ways, proof, risky, ...(typeof s.below === 'string' && inPlaces(s.below) ? { below: text(s.below, 300) } : {}), ...(s.only ? { only: true } : {}), ...(s.skip ? { skip: true } : {}), ...(s.ask ? { ask: true } : {}), ...(!foreign && typeof s.pic === 'string' && s.pic.length < 60000 && PIC.test(s.pic) ? { pic: s.pic } : {}) });
  }
  if (at !== lines.length) return null;
  const whole = raw.whole && ['disk', 'kit'].includes(raw.whole.by) && Array.isArray(raw.whole.lines) && raw.whole.lines.length && raw.whole.lines.length <= 40 && raw.whole.lines.every((l) => /^(?:disk|make) /.test(l) && lineOk(l, from)) ? { by: raw.whole.by, lines: [...raw.whole.lines] } : null;
  const out = { stages, ...(whole ? { whole } : {}), said: (Array.isArray(raw.said) ? raw.said : []).slice(0, 2).map((t) => text(t, 500)), marks: {}, known: [], left: [], runs: [] };
  if (foreign) return out;
  for (const [k, m] of Object.entries(raw.marks || {}).slice(0, 80)) {
    if (!m || typeof m !== 'object' || k === '__proto__' || k.length > 80) continue;
    out.marks[k] = { type: num(m.type), rx: num(m.rx), ry: num(m.ry), near: (Array.isArray(m.near) ? m.near : []).slice(0, 5).map((n) => text(n, 40)), ...(m.now && (!labelRisk(m.now) || labelRisk(k)) ? { now: text(m.now, 60).replace(/\|/g, ' ') } : {}) };
  }
  out.known = (Array.isArray(raw.known) ? raw.known : []).slice(0, 160).map((n) => text(n, 40)).filter(Boolean);
  out.left = (Array.isArray(raw.left) ? raw.left : []).slice(0, 6).map((n) => text(n, 200)).filter(Boolean);
  out.runs = (Array.isArray(raw.runs) ? raw.runs : []).slice(0, 20).filter((r) => r && typeof r === 'object').map((r) => ({ at: num(r.at), ok: !!r.ok, ms: num(r.ms), count: num(r.count) || 1, what: text(r.what, 80), helped: text(r.helped, 240), why: text(r.why, 240), ...(r.trial ? { trial: true } : {}), ...(r.model ? { model: true } : {}) }));
  return out;
}

const all = (m) => (m ? [...m.stages.flatMap((s) => [...s.ways.flatMap((w) => w.lines), ...s.proof.map((p) => p.text)]), ...(m.whole?.lines || [])] : []);
/** The gaps that only the straight ways and the proofs have. */
const gapsIn = (m) => all(m).flatMap(gaps);

/** After steps were changed by hand: stages stay where they were, and what was known of a changed one is known no longer. */
function refit(master, was, now) {
  if (!master) return null;
  const left = was.map((l, i) => ({ l, s: master.stages.findIndex((x) => i >= x.from && i < x.to), used: false }));
  let cur = 0;
  const of = now.map((l) => { const hit = left.find((x) => !x.used && x.l === l && x.s >= cur) || left.find((x) => !x.used && x.l === l); if (hit) { hit.used = true; cur = Math.max(cur, hit.s); } return cur; });
  const stages = [];
  let same = true;
  for (const [i, s] of of.entries()) {
    const old = master.stages[s];
    if (stages.at(-1)?.n === s) { stages.at(-1).to = i + 1; continue; }
    stages.push({ ...old, n: s, from: i, to: i + 1 });
  }
  for (const s of stages) {
    const old = master.stages[s.n], before = was.slice(old.from, old.to).join('\n'), after = now.slice(s.from, s.to).join('\n');
    delete s.n;
    if (before === after) continue;
    same = false;
    Object.assign(s, { ways: [], proof: s.proof.filter((p) => !['any', 'file', 'nofile', 'changed'].includes(p.is)) });
    delete s.pic;
    delete s.only;
    if (!now.slice(s.from, s.to).some((l) => /^cell A\d+$/i.test(l))) delete s.below;
  }
  if (stages.length !== master.stages.length) same = false;
  const next = { ...master, stages: stages.map((s, i) => ({ ...s, id: `s${i + 1}` })) };
  if (!same) delete next.whole;
  return next;
}

/** For somebody else: what it does, but not what was on the screen here, nor how often it was done. */
const shared = (m) => (m ? { said: [], stages: m.stages.map(({ pic, skip, ...s }) => ({ ...s, ways: s.ways.filter((w) => w.lines.every((l) => lineOk(l, 'file'))) })), ...(m.whole && m.whole.lines.every((l) => lineOk(l, 'file')) ? { whole: m.whole } : {}) } : undefined);

module.exports = { proper, gapsIn, refit, shared, opOf, boxOf, cut };
