'use strict';
// When to go on and when to stop, for everything that is bettered in rounds, see ../craft/maker.js and ./writing.js. It keeps
// all versions, knows the best one, and stops when it is good enough, when it no longer gets better, or at a limit of
// rounds, money or time. Somebody who is never satisfied can not keep it going, and somebody who praises everything can not
// get a measured fault past it.

/** How far it goes, by what they are willing to spend. `own`: a judge on a page of its own looks at every version. */
const LEVELS = {
  cheapest: { rounds: 0, own: false, glance: false, enough: 7, least: 0, usd: 0.005, ms: 60e3 },
  balanced: { rounds: 1, own: false, glance: true, enough: 8, least: 5, usd: 0.03, ms: 4 * 60e3 },
  best: { rounds: 3, own: true, glance: true, enough: 8.5, least: 6, usd: 0.1, ms: 10 * 60e3 },
  strict: { rounds: 4, own: true, glance: true, enough: 9, least: 7, usd: 0.16, ms: 15 * 60e3 },
};
const GAIN = 0.3; // less than this is noise: the same judge gives the same thing half a point more or less
const STUCK = 2; // rounds without a gain
const DROP = 2; // a point that falls by so much has got worse, whatever the total says

/** What a version is worth to them: the verdict, less what was measured. One that nobody has looked at has to be measurably as good as the one before. */
function worth(versions) {
  const out = [];
  versions.forEach((v, i) => {
    const seen = v.score !== null && v.score !== undefined, than = v.than ? versions.findIndex((x) => x.n === v.than) : i - 1, before = than >= 0 ? out[than] : undefined, prev = versions[than];
    let w = seen ? v.score - (10 - v.local.score) * 0.5 : before !== undefined && prev.score !== null && prev.score !== undefined ? before + (v.local.score >= prev.local.score ? 0.5 : -1) : v.local.score * 0.7;
    // Two pictures side by side say more than two numbers from two looks.
    if (before !== undefined && v.better === 'before') w = Math.min(w, before - 0.5);
    if (before !== undefined && v.better === 'now' && v.local.score >= prev.local.score - 1) w = Math.max(w, before + 0.1);
    // A gap that was measured, such as a conclusion that is still to be written, is not outweighed by a judge who is in a stricter mood.
    const open = (x) => (x.local.findings || []).filter((f) => f.grave).length;
    if (before !== undefined && open(v) < open(prev) && !(seen && prev.score - v.score >= DROP)) w = Math.max(w, before + 0.1);
    out.push(w);
  });
  return out;
}
/** The one to keep. Of two that are alike it is the later one, as that has what was asked for last. */
function best(versions) {
  const w = worth(versions);
  return versions.map((v, i) => ({ v, w: w[i], i })).sort((a, b) => b.w - a.w || b.i - a.i)[0]?.v;
}

class Course {
  /** @param plan one of LEVELS, or as much of it as is known  @param spent () => dollars so far  @param hurry () => they want it now */
  constructor(plan = {}, { spent = () => 0, now = Date.now, hurry = () => false } = {}) {
    Object.assign(this, { plan: { rounds: 1, own: false, glance: false, enough: 11, least: 0, usd: 0, ms: 0, ...plan }, spent, now, hurry });
    this.versions = [];
    this.sent = 0; // how often it was given back to be bettered
    this.stuck = 0;
    this.top = null;
    this.why = '';
    this.begun = now();
  }

  add(v) {
    const usd = this.spent(), at = this.now();
    v.n = this.versions.length + 1;
    v.score ??= null;
    v.findings ||= [];
    v.local ||= { findings: [], score: 10 };
    if (this.versions.length) this.round = { usd: usd - this.from.usd, ms: at - this.from.at };
    else {
      this.start = { usd, at }; // the limits are for bettering it, not for the first version
      this.round = { usd: 0, ms: at - this.begun };
    }
    this.from = { usd, at };
    this.versions.push(v);
    this.top ||= v;
    return v;
  }

  /** Writes a verdict on a version. @returns { worse: it is to be taken back, lost: [{ key, from, to }] } */
  judged(v, verdict, than = null) {
    if (!verdict) return { worse: false, lost: [] };
    Object.assign(v, { score: verdict.score, points: verdict.points, marks: verdict.findings, findings: verdict.findings.map((f) => f.text), better: than ? verdict.better || '' : '', than: than?.n || 0, strongest: verdict.strongest || v.strongest || '' });
    const before = than?.points || [], lost = before.map((p) => ({ key: p.key, from: p.score, to: v.points?.find((x) => x.key === p.key)?.score ?? p.score })).filter((p) => p.from - p.to >= DROP || verdict.lost?.includes(p.key));
    v.lost = lost;
    const was = this.top, now = best(this.versions), gain = was !== v && was.score !== null ? (v.score ?? 0) - was.score : 1;
    this.top = now;
    if (v === was) return { worse: false, lost };
    this.stuck = now === v && (gain >= GAIN || (verdict.better === 'now' && gain > 0)) ? 0 : this.stuck + 1;
    return { worse: now !== v, lost };
  }

  get best() { return best(this.versions); }
  fine(v) {
    return v?.score !== null && v?.score !== undefined && v.score >= this.plan.enough && !v.local.findings.some((f) => f.grave) && !(v.points || []).some((p) => p.score < this.plan.least);
  }

  /** Whether another round is worth it. @returns '' to go on, or why not: 'enough' | 'stuck' | 'rounds' | 'cost' | 'time' | 'hurry' */
  over(v = this.top) {
    const { plan, round, start } = this, grave = v?.local.findings.some((f) => f.grave);
    if (this.hurry()) return (this.why = 'hurry');
    if (this.fine(v)) return (this.why = 'enough');
    if (this.stuck >= STUCK) return (this.why = 'stuck');
    // What the PC itself has found wrong gets one more turn than the plan has.
    if (this.sent >= plan.rounds + (grave ? 1 : 0)) return (this.why = 'rounds');
    // The next round costs about as much as the last one. One is begun only if it can be ended.
    if (plan.usd && this.spent() - start.usd + round.usd > plan.usd) return (this.why = 'cost');
    if (plan.ms && this.now() - start.at + round.ms > plan.ms) return (this.why = 'time');
    return '';
  }

  /** For whoever shows it: each version with its verdict and its picture. */
  get rounds() { return this.versions.map((v) => ({ n: v.n, score: v.score ?? null, points: v.points || [], picture: (v.pictures || [])[0] || '' })); }
}

module.exports = { Course, LEVELS, best, worth };
