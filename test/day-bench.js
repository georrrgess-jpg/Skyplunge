'use strict';
// A whole ordinary day with Bob in cents, before and now: hearing, speaking, thinking, looking things up.
// It puts together the three benches that measure these: cost-bench.js, talk-bench.js and ears-bench.js, whose
// assumptions hold here as well. Every request is really built, and priced by OpenAI's list. Nothing is sent.
//
//   node test/day-bench.js [commit]     against that version, b99a041 unless it says otherwise: that is 3.2.0 with books
//
// The day: 48 things said to him (talk-bench.js), and in between 23 jobs in six sittings: 17 of one step, 3 forms,
// 2 documents and a list of 25 steps. For the evening an hour of television in the same room is added apart. There the
// version before is billed as if each sentence had become a request of its own, which is the most it can cost.
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HERE = path.join(__dirname, '..');
const SITTINGS = [['open', 'click', 'open'], ['form', 'open', 'click', 'open'], ['document', 'click', 'open'], ['open', 'click', 'form'], ['repeated', 'open', 'click'], ['open', 'click', 'form', 'document', 'open', 'click', 'open']];
const BREAKS = [0, 50, 90, 20, 150, 45];

const PARTS = {
  async jobs(root) {
    const { load, bob, JOBS } = require('./cost-bench');
    const { PACES } = require(path.join(root, 'src/main/settings'));
    const b = await bob(load(root, 'x'), { pace: PACES?.smart || { effort: 'none', tier: 'fast', later: 'default' } });
    let usd = 0;
    for (const [n, sitting] of SITTINGS.entries()) {
      if (n) await b.pause(BREAKS[n]);
      for (const name of sitting) usd += (await b.ask(JOBS[name])).usd;
    }
    return { jobs: usd };
  },
  async talk(root) {
    const { day } = require(path.join(root, 'test/talk-bench.js'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-day-'));
    await day({ after() {} }, dir); // the first day, on which everyday lines are bought once
    const { books } = await day({ after() {} }, dir);
    return { speak: books.speak || 0, answers: books.think || 0, search: books.search || 0 };
  },
  async ears(root) {
    process.argv[2] = root; // ears-bench.js reads it there
    const { day, DAYS } = require('./ears-bench');
    const { DAY } = require('./talk-bench');
    const { JOBS } = require('./cost-bench');
    const said = [...DAY.map((x) => x.q || x), ...SITTINGS.flat().map((name) => JOBS[name].ask)].map((text) => ({ text, forHim: true }));
    const quiet = await day(said, { ignoring: 0 });
    const tv = await day(DAYS['an hour of TV, 600 sentences'], { ignoring: 0.0036 });
    return { listen: quiet.listen, tv: tv.listen + tv.chatter };
  },
};

const NAMES = { listen: 'Hearing you', speak: 'Talking to you', answers: 'Answering questions', search: 'Searching the web', jobs: 'Doing the jobs' };

async function main() {
  const commit = process.argv[2] || 'b99a041', old = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-before-')), 'bob');
  fs.mkdirSync(old);
  execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['-C', HERE, 'archive', commit, 'src', 'test', 'package.json'], { maxBuffer: 1 << 28 }) });
  for (const f of ['talk-bench.js', 'fake-openai.js']) fs.copyFileSync(path.join(__dirname, f), path.join(old, 'test', f));
  fs.symlinkSync(fs.realpathSync(path.join(HERE, 'node_modules')), path.join(old, 'node_modules'), 'junction');
  const run = (part, root) => new Promise((resolve, reject) => {
    let out = '';
    const p = spawn(process.execPath, [__filename, '--part', part, root], { stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const line = out.split('\n').findLast((l) => l.startsWith('{'));
      line ? resolve(JSON.parse(line)) : reject(new Error(`${part} in ${root} ended with ${code}`));
    });
  });
  const [before, now] = (await Promise.all([old, HERE].map((root) => Promise.all(Object.keys(PARTS).map((p) => run(p, root)))))).map((list) => Object.assign({}, ...list));
  const row = (name, a, b) => console.log(`${name.padEnd(34)}${[`${(a * 100).toFixed(1)}¢`, `${(b * 100).toFixed(1)}¢`, `${Math.round((b / a - 1) * 100)}%`].map((x) => x.padStart(10)).join('')}`);
  console.log(`${''.padEnd(34)}${['before', 'now', 'change'].map((x) => x.padStart(10)).join('')}`);
  const sum = (x) => Object.keys(NAMES).reduce((n, k) => n + x[k], 0);
  for (const [k, name] of Object.entries(NAMES)) row(name, before[k], now[k]);
  row('The day', sum(before), sum(now));
  row('An hour of television on top', before.tv, now.tv);
}

const at = process.argv.indexOf('--part');
if (require.main === module) {
  if (at < 0) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
  else {
    const [part, root] = process.argv.slice(at + 1);
    PARTS[part](root).then((r) => (console.log(JSON.stringify(r)), process.exit(0)), (e) => (console.error(e), process.exit(1)));
  }
}
