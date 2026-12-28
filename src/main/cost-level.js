'use strict';
// One choice for what Bob costs: Best, Balanced or Cheapest. Everything that saves money is part of these three steps,
// and what Cheapest changes besides the model comes back when they leave it. Kept apart from settings.js so that the
// cost page, the settings and what he understands by voice all mean the same.

const LEVELS = ['best', 'balanced', 'cheapest'];
const PACE = { best: 'best', balanced: 'smart', cheapest: 'saver' };
/** What else goes the cheap way: the setting, what it was, and what it becomes. A voice that is off stays off. */
const CHEAP = [['voice', 'natural', 'windows'], ['conversation', 'natural', 'quick'], ['listening', 'live', 'thrifty']];

const dayKey = (d = new Date()) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const levelOf = (pace) => (pace === 'saver' ? 'cheapest' : ['best', 'careful', 'fast'].includes(pace) ? 'best' : 'balanced');
/** What is not as cheap as it could be although they chose the cheapest: they set it so themselves. */
const kept = (get) => (levelOf(get('pace')) === 'cheapest' ? CHEAP.filter(([k, from]) => get(k) === from).map(([k]) => k) : []);

/** What goes along when the pace changes. @param values as they are now @returns more to set, or null */
function along(patch, values) {
  const was = values.pace === 'saver', now = 'pace' in patch ? patch.pace === 'saver' : was, more = {};
  if (now && !was) {
    const before = {};
    for (const [k, from, to] of CHEAP) if (!(k in patch) && values[k] === from) { more[k] = to; before[k] = from; }
    return { ...more, costWas: before };
  }
  if (!now && was) {
    for (const [k, from, to] of CHEAP) if (!(k in patch) && values.costWas?.[k] === from && values[k] === to) more[k] = from;
    return { ...more, costWas: {} };
  }
  // What they set themselves meanwhile is theirs, and stays when they leave Cheapest.
  if (was && CHEAP.some(([k]) => k in patch && k in (values.costWas || {}))) return { costWas: Object.fromEntries(Object.entries(values.costWas).filter(([k]) => !(k in patch))) };
  return null;
}
/** The same for one day only: laid over the settings, which stay as they are. */
function dayPatch(level, values) {
  const pace = PACE[level], out = { pace };
  if (level === 'cheapest') for (const [k, from, to] of CHEAP) if (values[k] === from) out[k] = to;
  if (level !== 'cheapest' && values.pace === 'saver') for (const [k, from, to] of CHEAP) if (values.costWas?.[k] === from && values[k] === to) out[k] = from;
  return out;
}

// What thinking costs at each pace against Balanced: from `node test/cost-bench.js --paces`, not from a bill.
const THINK = { best: 1.8, careful: 1.35, smart: 1, saver: 0.65 };
const THRIFTY = 0.0045 / 0.017; // a minute of speech written down at the pauses, against word by word

/**
 * What the last seven days would have cost at each step.
 * @param days [{ rows: [{ kind, usd }], at }] what each went on, and the pace it was spent at, where that is known
 * @param get the settings, for the days of which it is not
 * @returns { best, balanced, cheapest, plain: the step at which all of it was really spent, mute: there was no voice to pay for }
 */
function estimate(days, get) {
  const out = { best: 0, balanced: 0, cheapest: 0 }, seen = new Set(), live = get('listening') === 'live';
  let spoke = false;
  for (const { rows, at } of days) {
    if (!rows.length) continue;
    const pace = THINK[at] ? at : THINK[get('pace')] ? get('pace') : 'smart', level = levelOf(pace);
    seen.add(level);
    for (const { kind, usd } of rows) {
      if (kind === 'speak' || kind === 'call') spoke = true;
      for (const to of LEVELS) {
        if (to === level) out[to] += usd;
        else if (kind === 'think') out[to] += (usd / THINK[pace]) * THINK[PACE[to]];
        else if (to !== 'cheapest') out[to] += usd;
        else if (kind === 'listen') out[to] += live ? usd * THRIFTY : usd;
        else if (kind !== 'speak' && kind !== 'call') out[to] += usd;
      }
    }
  }
  return { ...out, plain: seen.size === 1 ? [...seen][0] : '', mute: !spoke };
}
module.exports = { LEVELS, PACE, CHEAP, THINK, dayKey, levelOf, kept, along, dayPatch, estimate };
