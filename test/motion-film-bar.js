// What the bar does in a day, for motion-film.js: what stood there before, and what then happens.
'use strict';
const { easeOf } = require('../src/main/ease');
const { filmed, shoot } = require('./motion-film');

const steps = (list, at) => `tell('plan', { steps: ${JSON.stringify(list)}, at: ${at} });`;
const jobs = (...list) => `tell('jobs', { items: ${JSON.stringify(list.map(([id, title, state, detail]) => ({ id, title, state, kind: 'web', detail })))} });`;
const say = (text, more = {}) => `tell('caption', ${JSON.stringify({ kind: 'say', text, ...more })});`;
const NEAR = "tell('hover', true);", AWAY = "tell('hover', false);", STATE = (state, detail) => `tell('state', ${JSON.stringify({ state, detail })});`;
const WORK = (what, detail) => `tell('asked', ${JSON.stringify(what)}); ${STATE('acting', detail)}`;
const TYPE = (on) => `tell('mode', { typing: ${on}, voice: true, muted: false });`;
const HALL = ['Open the site', 'Pick a Friday', 'Fill in the form', 'Show you the price'], MORE = ['Open the site', 'Sign in as you', 'Pick a Friday', 'Compare two halls', 'Fill in the form', 'Show you the price'];
const LONG = 'The museum on King Street is open until eight tonight, and the last tickets are sold at seven fifteen.';
const ASK = "tell('approval', { id: 1, question: 'Send “Minutes of Monday” to Dana and Lee?', risk: 'out' });";
const A = [1, 'Compare two phones', 'running'], B = [2, 'Find a dentist', 'background', 'Reading'], C = [3, 'Read the lease', 'background', 'Opening'];

/** name: [before, change, { again: [picture, change] }] */
const CASES = {
  hover: ['', NEAR],
  unhover: [NEAR, AWAY],
  typing: ['', TYPE(true)],
  'typing-ends': [TYPE(true), TYPE(false)],
  answer: ['', say(LONG)],
  'answer-replaces': [say('It opens at nine.'), say(`${LONG} Parking is free after six. The café inside closes one hour earlier.`)],
  'answer-goes': [say('It opens at nine, and the café inside at ten.'), STATE('off')],
  'answer-done': [WORK('Rename the holiday pictures', 'Renaming'), `${STATE('ready')} ${say('Renamed 42 pictures.', { kind: 'done' })}`],
  works: ['', WORK('Rename the holiday pictures', 'Renaming')],
  'plan-appears': [`${NEAR} ${WORK('Book the hall', 'Looking')}`, steps(HALL, 1)],
  'plan-step': [`${NEAR} ${WORK('Book the hall', 'Looking')} ${steps(HALL, 1)}`, steps(HALL, 2)],
  'plan-changes': [`${NEAR} ${WORK('Book the hall', 'Looking')} ${steps(HALL, 2)}`, steps(MORE, 2)],
  ask: [WORK('Send the minutes', 'Writing'), `${STATE('asking')} ${ASK}`],
  'ask-answered': [`${WORK('Send the minutes', 'Writing')} ${STATE('asking')} ${ASK}`, `tell('approval', null); ${STATE('acting', 'Sending')}`],
  'job-added': [NEAR + jobs(A, B), jobs(A, C, B)],
  'job-reorder': [NEAR + jobs(A, B, C), jobs([3, 'Read the lease', 'running'], [1, 'Compare two phones', 'background'], B)],
  'job-leaves': [NEAR + jobs(A, B, C), jobs(A, C)],
  notice: ['', say('Your timer for the laundry is over.', { news: true })],
  off: ['', STATE('off')],
  wakes: [STATE('off'), STATE('ready')],
  'goes-off': [NEAR + jobs(A, B), `${AWAY} ${STATE('off')}`, { again: [6, `${STATE('ready')} ${NEAR}`] }],
  'ask-later': [`${NEAR} ${WORK('Book the hall', 'Looking')} ${steps(HALL, 2)}`, STATE('asking'), { again: [9, ASK] }],
  'job-leaves-early': ['', NEAR + jobs(A, B, C), { again: [18, jobs(A, C)] }], // while the drawer is still opening
  'job-last': [NEAR + jobs(A), jobs()],
  interrupted: ['', NEAR, { again: [6, AWAY] }],
  // While the list of jobs is open, and when several things go at once
  'jobs-answer': [NEAR + jobs(A, B, C), say('The second phone is better and forty euros cheaper.')],
  'jobs-ask': [NEAR + jobs(A, B, C), `${STATE('asking')} ${ASK}`],
  'jobs-type': [NEAR + jobs(A, B), TYPE(true)],
  'jobs-type-ends': [NEAR + jobs(A, B) + TYPE(true), TYPE(false)],
  'two-leave': [NEAR + jobs(A, B, C), jobs(B)],
  'answer-away': [NEAR + say('It opens at nine, and the café inside at ten.'), AWAY],
  'long-to-short': [say(LONG), say('Yes.')],
};

function preload(ease) {
  const heard = {};
  window.tell = (channel, data) => (heard[channel] || []).forEach((f) => f(data));
  window.bobApi = { ease, on: (channel, f) => (heard[channel] ||= []).push(f), send: (channel) => { if (channel === 'island:ready') window.ready = true; } };
}
/** The bar, awake, with nothing on it. @param motion as in the settings: 'auto' or 'less' */
async function bar(browser, t, { motion = 'auto', textSize = 100, look = 'dark' } = {}) {
  const p = await filmed(browser, t, 'island', 620, 520, preload, easeOf({ motion, textSize }));
  await p.evaluate(async (look) => {
    document.documentElement.style.background = look === 'dark' ? '#2b3d58' : '#c9d4e2';
    window.tell('settings', { look, accent: '#FFB020', shortcut: 'Control+Shift+Space' });
    window.tell('mode', { typing: false, voice: true, muted: false });
    window.tell('state', { state: 'ready' });
    await document.fonts.ready;
  }, look);
  await wait(700);
  await atRest(p);
  return p;
}
/** Until nothing is on its way any more: on a busy computer the first bar may still be coming up after that time, and would be filmed along with the change. */
const atRest = (p) => p.evaluate(async () => {
  const moving = () => document.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)), until = performance.now() + 5000;
  for (let still = 0; still < 6 && performance.now() < until; still = moving() ? 0 : still + 1) await new Promise((r) => setTimeout(r, 30));
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** @param what the name of a case, or [before, change, { again }] */
async function film(browser, t, what, o = {}) {
  const [before, change, more = {}] = Array.isArray(what) ? what : CASES[what], p = await bar(browser, t, o), run = (code) => `() => { ${code} }`;
  if (before) await p.evaluate(run(before)), await wait(900);
  const again = more.again && [].concat(Array.isArray(more.again[0]) ? more.again : [more.again]).map(([i, code]) => [i, run(code)]);
  return { ...await shoot(p, run(change), { over: 'div#glass', ignore: '#thread, .spill, .sheen, .glint-in, #foot', clip: { x: 0, y: 0, width: 620, height: 460 }, ...more, again, ...o }), errors: p.errors };
}
module.exports = { CASES, film, bar, wait, says: { NEAR, AWAY, STATE, WORK, TYPE, HALL, MORE, ASK, steps, jobs, say } };
