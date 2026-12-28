'use strict';
// node test/deck-bench.js: how smoothly the strip under the bar and the full view move, and what they cost while nothing
// moves. The made-up minute of deck-minute.js is played in Chromium without a graphics card, so the work for each picture
// is what counts here (a sixtieth of a second has 16.7 ms), and not only how often there was one. The time of the page's
// own thread is measured as the processor counts it, so another program on the computer does not add to it.
require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

const MINUTE = fs.readFileSync(path.join(__dirname, 'deck-minute.js'), 'utf8').replace(/if \(typeof module[\s\S]*$/, '');

/** Counts the pictures, the work in each, and every timer that is set. */
function preload({ ease }) {
  const heard = {}, raf = window.requestAnimationFrame.bind(window), every = window.setInterval.bind(window), once = window.setTimeout.bind(window);
  window.work = [];
  window.asked = 0;
  window.timers = 0;
  let sum = 0, now = -1;
  window.requestAnimationFrame = (fn) => (window.asked++, raf((t) => {
    if (t !== now) {
      if (now >= 0) window.work.push([now, sum]);
      now = t;
      sum = 0;
    }
    const from = performance.now();
    fn(t);
    sum += performance.now() - from;
  }));
  window.setInterval = (fn, ms, ...a) => (window.timers++, every(fn, ms, ...a));
  window.setTimeout = (fn, ms, ...a) => (window.timers++, once(fn, ms, ...a));
  window.play = { raf, every, once };
  window.sent = [];
  window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
  window.bobApi = { ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send: (channel, data) => (/:ready$/.test(channel) && (window.ready = true), window.sent.push([channel, data])), invoke: async () => ({ ok: true }) };
}

const at = (list, p) => list.length ? list.slice().sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] : 0;

async function play(p, page, seconds, bare = false) {
  const cdp = p.context().newCDPSession(), used = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value;
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  const before = await used();
  await p.evaluate(({ page, seconds, bare }) => void (async () => {
    const base = Date.now(), t0 = performance.now(), gaps = [];
    let last = 0, was = '', over = false;
    const beat = (t) => { if (last) gaps.push(t - last); last = t; if (!over) play.raf(beat); };
    play.raf(beat);
    work.length = 0;
    // As in the app: only told when something is different, at most twenty times a second.
    const cost = [];
    await new Promise((done) => {
      const id = play.every(() => {
        const s = (performance.now() - t0) / 1000, m = minute(s, { at0: base }), key = JSON.stringify([m.threads, m.plan]);
        if (s > seconds) return clearInterval(id), done();
        if (key === was) return;
        was = key;
        const from = performance.now();
        if (page === 'island') {
          tell('threads', { list: bare ? [] : m.threads });
          tell('plan', m.plan);
          tell('state', { state: m.plan ? 'acting' : 'ready', detail: m.plan?.steps[m.plan.at - 1] || '' });
        } else tell('deck:state', { ...m, main: 'job-1', plan: m.plan, began: m.stages.map((x) => x.at).slice(0, m.plan?.at || 7), asks: {} });
        cost.push(performance.now() - from);
      }, 50);
    });
    over = true;
    window.result = { gaps, work: work.map((w) => w[1]), cost };
  })(), { page, seconds, bare });
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    const got = await p.evaluate(() => window.result || null);
    if (got) return { ...got, cpu: (await used()) - before };
  }
}

/** What still runs a while after the last thing has happened. */
const rest = (p, ms) => p.evaluate(async (ms) => {
  await new Promise((r) => play.once(r, 1000));
  const a = window.asked, t = window.timers;
  await new Promise((r) => play.once(r, ms));
  return { pictures: window.asked - a, timers: window.timers - t };
}, ms);

async function open(browser, name, width, height, bare = false) {
  const p = await browser.page();
  await p.open(name, width, height, preload, { ease: easeOf({}) });
  await p.evaluate(`() => { ${MINUTE}\nwindow.minute = minute; }`);
  await p.evaluate(() => (tell('settings', { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: 'dark' }), document.fonts.ready.then(() => 0)));
  if (name === 'island') await p.evaluate(() => (tell('mode', { typing: false, voice: true, muted: false }), tell('state', { state: 'ready' })));
  else if (!bare) await p.evaluate(() => { const m = minute(0.2, { at0: Date.now() }); tell('deck:show', { focus: '', state: { ...m, main: 'job-1', began: [m.stages[0].at], asks: {} } }); });
  return p;
}

const say = (name, { gaps, work, cost, cpu }) => console.log(`${name.padEnd(26)} the page's thread is busy ${((cpu * 1e5) / gaps.reduce((a, b) => a + b, 0)).toFixed(1)} % of the time  pictures a second ${(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)).toFixed(1)}  later than 1/40 s ${((gaps.filter((g) => g > 25).length / gaps.length) * 100).toFixed(1)} %  work for one: middle ${at(work, 0.5).toFixed(2)} ms, 99 of 100 below ${at(work, 0.99).toFixed(2)} ms  a change: middle ${at(cost, 0.5).toFixed(2)} ms, 95 of 100 below ${at(cost, 0.95).toFixed(2)} ms`);

async function main(seconds) {
  const browser = launch();
  try {
    for (const [name, page, w, h, bare] of [['The bar without the strip', 'island', 620, 560, true], ['The bar with the strip', 'island', 620, 560], ['The full view', 'deck-view', 1536, 816]]) {
      const p = await open(browser, page, w, h);
      say(name, await play(p, page, seconds, bare));
      if (p.errors.length) console.log(p.errors.slice(0, 3));
    }
    const bar = await open(browser, 'island', 620, 560), view = await open(browser, 'deck-view', 1536, 816, true);
    console.log('Nothing goes on, in 5 s:   the bar', await rest(bar, 5000), ' the closed view', await rest(view, 5000));
  } finally {
    await browser.close();
  }
}

if (require.main === module) main(Number(process.argv[2]) || 62).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
module.exports = { MINUTE, preload, open, play, rest };
