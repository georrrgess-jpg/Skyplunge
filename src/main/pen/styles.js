'use strict';
// The ways he can type, by name, and one's own. Each is a handful of numbers, so that every one of them
// can be turned in the panel, and what is kept says nothing about anybody's text.
const { SPEEDS } = require('./slips');

const KINDS = { near: true, swap: true, twice: true, missed: true, word: true };
const STYLES = {
  calm: { name: 'Calm', about: 'Unhurried and even, with time to think. Hardly any slips.', speed: SPEEDS.steady, steady: 62, slips: 2, thinks: 45, rephrase: 0 },
  natural: { name: 'Natural', about: 'The way most people type: bursts, breaths, and a slip now and then.', speed: SPEEDS.natural, steady: 48, slips: 6, thinks: 25, rephrase: 10 },
  quick: { name: 'Quick', about: 'Somebody who types all day. Fast, with a slip here and there.', speed: SPEEDS.quick, steady: 55, slips: 5, thinks: 5, rephrase: 0 },
  careful: { name: 'Careful', about: 'No slips. Weighs a word now and then before it stays.', speed: 52, steady: 60, slips: 0, thinks: 40, rephrase: 45 },
  demo: { name: 'Demo', about: 'Even, clean and without waiting. Made for recordings.', speed: 110, steady: 88, slips: 0, thinks: 0, rephrase: 0 },
};
const LIMITS = { speed: [15, 240], steady: [0, 100], slips: [0, 20], thinks: [0, 100], rephrase: [0, 100] };
const OLD = { speed: { steady: 'calm', natural: 'natural', quick: 'quick' }, slips: { few: 2, none: 0 } }; // how it was kept before there were styles

/** Only what is one of these numbers, within its limits. */
function sound(o = {}) {
  const out = {};
  for (const [k, [low, high]] of Object.entries(LIMITS)) if (Number.isFinite(o?.[k])) out[k] = Math.round(Math.max(low, Math.min(high, o[k])));
  if (o?.kinds && typeof o.kinds === 'object') out.kinds = Object.fromEntries(Object.keys(KINDS).map((k) => [k, o.kinds[k] !== false]));
  if (['along', 'end'].includes(o?.format)) out.format = o.format;
  return out;
}

/** @returns { key, name, speed, steady, slips, thinks, rephrase, kinds, format } for what is set */
function styleOf(settings) {
  const get = (k) => settings.get(k), chosen = get('liveStyle'), own = sound(get('liveOwn') || {});
  const plain = { kinds: { ...KINDS }, format: own.format || 'along' };
  if (chosen === 'own' && Number.isFinite(own.speed)) return { ...plain, ...bareStyle('natural'), ...own, key: 'own', name: 'Mine' };
  if (STYLES[chosen]) return { ...plain, ...bareStyle(chosen) };
  const key = OLD.speed[get('liveSpeed')] || 'natural', slips = OLD.slips[get('liveSlips')];
  return { ...plain, ...bareStyle(key), ...(slips !== undefined && { slips: Math.min(slips, STYLES[key].slips) }) };
}
const bareStyle = (key) => {
  const { about: _, ...rest } = STYLES[key];
  return { key, ...rest };
};

module.exports = { STYLES, KINDS, LIMITS, styleOf, sound };
