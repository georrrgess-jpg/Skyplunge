'use strict';
// How well Bob gets through longer tasks: twenty of them, 8 to 40 steps each, on a pretend desktop on which things go wrong, with
// the real agent and a stand-in for the model (steady-world.js, steady-tasks.js, steady-model.js). Nothing is sent anywhere.
//
//   node test/steady-bench.js                 the table
//   node test/steady-bench.js --turns NAME    every reply and report of the tasks with that in their name, on one day (--day N)
//   node test/steady-bench.js --json FILE     the numbers as a file, to compare two versions (--against FILE)
//   node test/steady-bench.js --days 1        only the first day; there are four, and on the later ones more goes wrong
//   node test/steady-bench.js --old           the stand-in doesn't use commands that came later, so that only Bob is compared
//
// What it takes for granted: tokens and prices as in cost-bench.js. A reply takes 0.7 s to begin, 0.25 s more with a picture and
// 1 s more for each 20,000 tokens that aren't in the cache, and then comes at 90 tokens a second. Pages take 0.5 to 1.5 s, slow
// ones up to 9.5 s. The stand-in for the model knows only what it has been shown and has the habits written down in
// steady-model.js, always at the same places; a real one will differ, so these numbers compare two versions of Bob, and do not
// foretell a bill. The clock is a pretend one (steady-clock.js): the seconds are the same on every machine.
process.env.BOB_TEST = 'whole';
const fs = require('node:fs');
const path = require('node:path');
const { whole } = require('./whole');
const { Server, textTokens } = require('./cost-bench');
const { clock } = require('./steady-clock');
const { desktop } = require('./steady-world');
const { helper, said, images } = require('./steady-model');
const { tasks } = require('./steady-tasks');
const { OPS } = require('../src/main/ops');
const { PACES } = require('../src/main/settings');

const THINKS = 700, SEES = 250, READS = 20, WRITES = 11; // ms to begin, ms for a picture, tokens a ms, ms a token
const SIGNS_IN = 14e3, ANSWERS = 2500, CATCHES = 0.8; // what the person takes to sign in and to answer, and how often a second look finds a fault
const LONGEST = 15 * 60e3;

/** What this reply was needed for. */
function reason(report, n, before) {
  if (!n) return 'the request itself';
  if (/Not said to the user yet/.test(report)) return 'his “done” did not hold';
  if (/failed: |Expected “|A box has come up/.test(report)) return 'something went wrong';
  if (/later commands? (?:was|were) not run/.test(report)) return 'stopped for another reason';
  if (/(?:^|\n)read\b[^\n]*$/.test(before)) return 'he had read something';
  if (/(?:^|\n)look$/.test(before)) return 'he only looked';
  return 'to see what came of it';
}

/** Lets Bob do one of the tasks. @returns what it took */
async function run(task, time, { can = {}, verbose = false, habits, day = 0 } = {}) {
  const after = [], values = { approval: 'risky', budget: 1e6, instructions: '', mouse: 'fast', inkSize: 21, check: 'long' };
  const r = await whole({ after: (f) => after.push(f) }, { asleep: true, budget: 1e6 }), { agent } = r, begun = time.now();
  Object.assign(agent.settings, { get: (k) => values[k], pace: () => PACES.smart });
  const d = desktop(r, task, { day }), why = {}, m = { calls: 0, asides: 0, pictures: 0, parts: 0, words: 0, same: 0, usd: 0, in: 0, cached: 0, fresh: 0, out: 0, asked: 0, text: 0, shown: 0 };
  await d.ready;
  r.ctx.parts.notice = require('../src/main/parts/notice')(r.ctx, { make: null });
  const model = helper(task, d, { can, day, ...(habits && { habits }) }), said1 = [];
  const log = (...x) => verbose && console.log(`${((time.now() - begun) / 1000).toFixed(1)}s`, ...x);
  // --- the server ---
  const server = new Server();
  agent.socket.prewarm = async (body) => server.answer(body, '');
  agent.socket.create = async (body, { onDelta, signal, aside }) => {
    const check = /You check the work/.test(body.instructions || ''), own = !aside && !body.instructions, good = task.good(d);
    if (own) log(`-> ${images(body).map((u) => u.replace(/^img:/, '')).join(' ') || 'no picture'}\n${said(body).replace(/\nThese names[^]*?(?=\n\n|$)/, (x) => `${x.slice(0, 200)}…`).slice(-1500)}`);
    const text = own ? model.reply(body) : check ? (good || (m.asides * 0.37 + task.name.length * 0.13) % 1 > CATCHES ? 'OK' : 'FIX: something that they asked for is not there yet.') : 'OK';
    log(own ? `<- ${text.replace(/\n/g, '\n     ')}` : `aside: ${text}`);
    // He has been used before today, so his instructions are in the cache.
    if (own && !m.calls) server.answer({ ...body, input: body.input.slice(0, 1), prompt_cache_options: { mode: 'explicit', prewarm: true } }, '');
    const { usage, ...reply } = server.answer(body, text), bill = server.bills.at(-1);
    if (own) {
      const w = reason(said(body), m.calls, model.memory.before);
      (why[w] ||= [0, 0])[0]++;
      why[w][1] += bill.usd;
      model.memory.before = text;
    }
    m.shown += bill.pictures;
    m.text += bill.fresh + bill.written - bill.pictures;
    m[own ? 'calls' : 'asides']++;
    m.usd += bill.usd;
    m.in += bill.total;
    m.cached += bill.cached;
    m.fresh += bill.fresh + bill.written;
    m.out += bill.out;
    for (const u of images(body)) m[/^img:1280:720/.test(u) ? 'pictures' : 'parts']++;
    if (own && !images(body).length) m[/exactly as in the last/.test(said(body)) ? 'same' : 'words']++;
    const wait = (ms) => new Promise((resolve, reject) => {
      const over = () => (clearTimeout(timer), reject(Object.assign(new Error('aborted'), { code: 'aborted' }))), timer = setTimeout(() => (signal?.removeEventListener('abort', over), resolve()), ms);
      if (signal?.aborted) return over();
      signal?.addEventListener('abort', over, { once: true });
    });
    await wait(THINKS + (images(body).length ? SEES : 0) + (bill.fresh + bill.written) / READS + 120 * WRITES * 0.5); // it thinks a little first
    for (const line of own ? text.split('\n') : [text]) {
      await wait(textTokens(line) * WRITES);
      onDelta(own ? 'tool' : 'text', own ? `${line}\n` : line);
    }
    return { ...reply, usage, output: own ? [{ type: 'custom_tool_call', call_id: `c${reply.id}` }] : [{ type: 'message', content: [{ text }] }] };
  };
  // --- the person ---
  r.talk.on('approval', (a) => a && (m.asked++, setTimeout(() => agent.answer(true), ANSWERS)));
  const askedFor = () => said1.some((x) => /sign in|log in/i.test(x));
  const eyes = setInterval(() => {
    if (d.at !== 'login' || !askedFor() || d.signing) return;
    d.signing = true;
    setTimeout(() => {
      r.input.emit('user', { x: 700, y: 400, pressed: true, button: true });
      setTimeout(() => ((d.signing = false), task.signedIn(d)), 900);
    }, SIGNS_IN);
  }, 500);
  r.talk.on('caption', (c) => c.text && c.kind !== 'stream' && (said1.push(c.text), log(`"${c.text}"`)));
  const errors = [];
  agent.on('error', (e) => errors.push(e.message));
  if (verbose) agent.on('error', (e) => log('error', e.stack));
  let stopped = '';
  try {
    r.talk.work(task.ask);
    do await new Promise((x) => setTimeout(x, 100)); while (agent.running && time.now() - begun < LONGEST);
    if (agent.running) stopped = 'it took too long';
  } catch (e) {
    stopped = e.message;
  }
  const seconds = (time.now() - begun) / 1000, last = said1.at(-1) || '', good = task.good(d), ends = agent.history?.at?.(-1);
  clearInterval(eyes);
  const claims = !stopped && !errors.length && !/could ?n.t|could not|can.t|didn.t|not finish|stuck|in the way|give up/i.test(last);
  r.talk.end();
  await Promise.race([Promise.all(after.map((f) => f())).catch(() => {}), new Promise((x) => setTimeout(x, 60e3))]);
  return { name: task.name, day, ...m, why, seconds, twice: d.twice.length, acts: d.acts.length, good, wrong: claims && !good, honest: !claims && !good, last, error: stopped || errors.join('; '), did: d.twice, ends, report: verbose };
}

const cents = (usd) => (usd * 100).toFixed(2), sum = (list, k) => list.reduce((n, x) => n + (+x[k] || 0), 0), pad = (s, n) => String(s).padStart(n);
const less = (a, b) => (a ? `${b <= a ? '-' : '+'}${Math.abs((1 - b / a) * 100).toFixed(0)}%` : '');
const COLUMNS = [['calls', 6], ['pictures', 9], ['parts', 6], ['words', 6], ['in', 8], ['cached', 8], ['out', 6], ['twice', 6], ['seconds', 8]];

function table(results) {
  console.log(`${'task'.padEnd(48)}${COLUMNS.map(([c, n]) => pad(c, n)).join('')}   cents  end`);
  for (const x of [...results, { name: 'All of them', ...Object.fromEntries([...COLUMNS.map(([c]) => c), 'usd'].map((c) => [c, sum(results, c)])), all: true }]) {
    const end = x.all ? `${results.filter((q) => q.good).length} of ${results.length} done, ${results.filter((q) => q.wrong).length} wrong "done", ${results.filter((q) => q.honest).length} given up` : x.good ? 'done' : x.wrong ? 'WRONG "done"' : `given up${x.error ? ` (${x.error.slice(0, 60)})` : ''}`;
    console.log(`${x.name.padEnd(48)}${COLUMNS.map(([c, n]) => pad(Math.round(x[c]), n)).join('')}${pad(cents(x.usd), 8)}  ${end}`);
  }
  const why = {}, paid = { 'pictures': sum(results, 'shown'), 'words to him': sum(results, 'text'), 'his replies': sum(results, 'out') };
  results.forEach((x) => Object.entries(x.why).forEach(([k, n]) => ((why[k] ||= [0, 0]), (why[k][0] += n[0]), (why[k][1] += n[1]))));
  console.log(`Replies: ${Object.entries(why).sort((a, b) => b[1][0] - a[1][0]).map(([k, [n, usd]]) => `${n} ${k} (${cents(usd)}¢)`).join(', ')}.`);
  console.log(`Tokens that were new: ${Object.entries(paid).map(([k, n]) => `${n.toLocaleString('en-US')} ${k}`).join(', ')}.`);
  console.log(`Of what went in, ${((sum(results, 'cached') / sum(results, 'in')) * 100).toFixed(1)}% came from the cache. Second looks: ${sum(results, 'asides')}. Questions to the person: ${sum(results, 'asked')}.`);
}

function compare(before, now) {
  const same = (a, b) => a.name === b.name && a.day === b.day, both = before.filter((b) => now.some((n) => same(n, b))), of = (list) => both.map((b) => list.find((x) => same(x, b)));
  const [a, b] = [of(before), of(now)];
  console.log(`\nAgainst the earlier numbers (${both.length} tasks):`);
  for (const [k, what] of [['calls', 'calls'], ['in', 'tokens in'], ['out', 'tokens out'], ['pictures', 'full pictures'], ['parts', 'parts of a picture'], ['seconds', 'seconds'], ['twice', 'steps done twice'], ['usd', 'cost']]) {
    const [x, y] = [sum(a, k), sum(b, k)], show = (n) => (k === 'usd' ? `${cents(n)}¢` : Math.round(n).toLocaleString('en-US'));
    console.log(`  ${what.padEnd(20)}${pad(show(x), 11)} -> ${pad(show(y), 11)}  ${less(x, y)}`);
  }
  console.log(`  ${'really done'.padEnd(20)}${pad(a.filter((x) => x.good).length, 11)} -> ${pad(b.filter((x) => x.good).length, 11)}\n  ${'wrong "done"'.padEnd(20)}${pad(a.filter((x) => x.wrong).length, 11)} -> ${pad(b.filter((x) => x.wrong).length, 11)}`);
}

/** @param only words of the names of the tasks that are wanted  @returns the numbers of each */
async function bench({ only = '', old = false, verbose = false, days = 4, from = 0 } = {}) {
  const time = clock(), results = [], can = { rest: !old && OPS.has('rest') };
  try {
    for (let day = from; day < from + days; day++) {
      for (const task of tasks.filter((t) => t.name.toLowerCase().includes(only.toLowerCase()))) {
        time.clean();
        results.push(await time.run(run(task, time, { can, verbose, day })));
      }
    }
  } finally {
    time.off();
  }
  return results;
}

if (require.main === module) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? '' : process.argv[i + 1] || ' '; };
  const quiet = console.error;
  if (!process.argv.includes('--errors')) console.error = () => {};
  bench({ only: arg('--turns') || arg('--only'), verbose: process.argv.includes('--turns'), old: process.argv.includes('--old'), from: +arg('--day') || 0, days: +arg('--days') || (process.argv.includes('--turns') ? 1 : 4) }).then((results) => {
    console.error = quiet;
    table(results);
    if (arg('--json')) fs.writeFileSync(path.resolve(arg('--json')), JSON.stringify(results));
    if (arg('--against')) compare(JSON.parse(fs.readFileSync(path.resolve(arg('--against')))), results);
    process.exit(0);
  });
}

module.exports = { bench, run };
