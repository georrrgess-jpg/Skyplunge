'use strict';
// What Bob costs, against version 1.3.0. The same scripted jobs go through the
// real agent of both versions; every request they really build is counted and
// priced by the published rules, on a stand-in for the server that keeps a
// cache the way OpenAI documents it. Nothing is sent anywhere.
//
//   node test/cost-bench.js            the tables
//   node test/cost-bench.js --jobs     only the jobs of everyday life, against version 2.0.0
//   node test/cost-bench.js --paces    the three steps on this version, offline and without Git history
//   node test/cost-bench.js --turns    and every request of the jobs
//   node test/cost-bench.js --pages    what a long job costs, by when it goes on with a fresh page
//
// What it takes for granted:
// - Tokens of text are estimated (`textTokens`), within 5% of the real count for
//   these instructions, guides and commands. Pictures are counted exactly:
//   ceil(squares of 32 pixels * 1.2).
// - The cache: writes at the end of the latest message (or, in explicit mode, only at
//   marks), finds a prefix at marks, at up to 20 earlier message endings and at the end
//   of the opening developer messages, keeps it 30 minutes or 12 hours, never less than
//   1,024 tokens. The real one may also miss, which costs both versions more.
// - The model says the same in both versions, and thinks 120 tokens at "low" and 400 at "medium".
// - The screen is 1920x1080 unless it says otherwise. How much of it changes at each step is a guess, written down with each job.
// - The jobs of everyday life (test/everyday.js) are done by a pretend computer that reacts, in version 2.0.0 and in
//   this one, and have to end in the same state. How the model words its replies is written by hand, for 2.0.0 as well as
//   its commands allowed. The middle column has the very same replies in both; the last one also uses `else`, `read for`
//   and `list` at the end of a call. That a real model does so each time is an assumption, not a measurement.
// - Both speeds share one cache. OpenAI does not say so; one table shows what it costs if they don't.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const ROOT = path.join(__dirname, '..');
const OLD = 'a6aecfd'; // 1.3.0
const LAST = '82a5187'; // 2.0.0
const EVERY_TURN = process.argv.includes('--turns');
const MINUTE = 60e3;

// --- counting ------------------------------------------------------------------
/** A word is a token, or more when it is long; so are three digits; signs share one. */
function textTokens(s) {
  let n = 0;
  for (const [m] of s.matchAll(/ ?\p{L}+|\p{N}{1,3}|[^\s\p{L}\p{N}]+|\s*\n\s*/gu)) {
    const w = m.trim();
    if (/^\p{L}/u.test(w)) n += (w.length <= 9 ? 1 : Math.ceil(w.length / 9)) + (/[a-z][A-Z]/.test(w) ? 1 : 0);
    else n += /^\p{N}/u.test(w) || !w ? 1 : Math.ceil(w.length / 2.5);
  }
  return n;
}
const imageTokens = (w, h) => Math.ceil(Math.ceil(w / 32) * Math.ceil(h / 32) * 1.2);
const PER_MESSAGE = 4; // the wrapping of each message

// --- the server --------------------------------------------------------------------
// USD per million tokens; written out here again so that a slip in openai.js shows up.
const RATES = { 'gpt-6.1-terra': { in: 1, cached: 0.05, '30m': 1.25, '12h': 2.5, out: 5 }, 'gpt-6-luna': { in: 0.1, cached: 0.01, '30m': 0.125, '12h': 0.25, out: 0.5 } };
const LIFE = { '30m': 30 * MINUTE, '12h': 720 * MINUTE };
const THINKING = { none: 0, low: 120, medium: 400 };

class Server {
  /** @param apart true when each speed has a cache of its own */
  constructor({ apart = false } = {}) {
    this.apart = apart;
    this.kept = new Map(); // prefix -> { until, tokens }
    this.talks = new Map(); // response id -> the conversation up to there
    this.bills = [];
    this.next = 1;
  }

  blocks(item, defaults) {
    const parts = item.content || item.output || [];
    const list = (typeof parts === 'string' ? [{ text: parts }] : parts).map((c) => {
      const size = c.image_url && /^img:(\d+):(\d+)/.exec(c.image_url);
      const mark = c.prompt_cache_breakpoint;
      return { key: c.image_url || c.text || '', tokens: size ? imageTokens(+size[1], +size[2]) : textTokens(c.text || ''), mark: mark && (mark.ttl || defaults.ttl || '30m'), picture: !!size };
    });
    if (!list.length) list.push({ key: JSON.stringify(item), tokens: 8 });
    list[0].tokens += PER_MESSAGE;
    list.at(-1).ends = true; // a message ends here
    list.forEach((b) => (b.role = item.role || item.type));
    return list;
  }

  answer(body, text) {
    const options = body.prompt_cache_options || {}, now = Date.now();
    const earlier = body.previous_response_id ? this.talks.get(body.previous_response_id) : [];
    if (!earlier) throw Object.assign(new Error('previous response not found'), { code: 'previous_response_not_found' });
    const fixed = [{ key: `${this.apart ? body.service_tier : ''}|${body.model}|${body.reasoning?.effort}|${JSON.stringify(body.tools || [])}|${body.instructions || ''}`, tokens: textTokens(JSON.stringify(body.tools || [])) + textTokens(body.instructions || '') }];
    const said = [...earlier, ...body.input.flatMap((i) => this.blocks(i, options))];
    const all = [...fixed, ...said];
    let key = '', total = 0;
    for (const b of all) {
      key = require('node:crypto').createHash('sha1').update(key + b.key).digest('hex');
      Object.assign(b, { at: key, upTo: (total += b.tokens) });
    }
    // Where a stored beginning may be found, and what is stored.
    const marks = all.filter((b) => b.mark), endings = all.filter((b) => b.ends);
    let places = [...marks.slice(0, 2), ...marks.slice(-50)];
    const block = said.findIndex((b) => b.role !== 'developer');
    if (options.mode !== 'explicit') places.push(...endings.slice(-21), ...(block > 0 ? [said[block - 1]] : []));
    places = places.filter((b) => b.upTo >= 1024 && this.kept.get(b.at)?.until > now).sort((a, b) => b.upTo - a.upTo);
    const cached = places[0]?.upTo || 0;
    if (places[0]) this.kept.get(places[0].at).until = Math.max(this.kept.get(places[0].at).until, now + LIFE['30m']);
    const writes = marks.map((b) => ({ b, ttl: b.mark }));
    if (options.mode !== 'explicit') writes.push({ b: endings.at(-1), ttl: options.ttl || '30m' });
    const written = { '30m': 0, '12h': 0 };
    let from = cached;
    for (const { b, ttl } of writes.sort((x, y) => x.b.upTo - y.b.upTo)) {
      if (b.upTo <= from || b.upTo < 1024) continue;
      written[ttl] += b.upTo - from;
      from = b.upTo;
      this.kept.set(b.at, { until: now + LIFE[ttl] });
    }
    // The latest update holds for the rest of a conversation; without one, each request has its own say.
    const update = body.input.findLast((i) => i.type === 'configuration_update')?.reasoning.effort || earlier.update;
    const effort = update || body.reasoning?.effort || 'none';
    const out = options.prewarm ? 0 : textTokens(text) + PER_MESSAGE + THINKING[effort];
    const id = `r${this.next++}`;
    this.talks.set(id, Object.assign([...said, { key: text, tokens: textTokens(text) + PER_MESSAGE, ends: true, role: 'assistant' }], { update }));
    const p = RATES[body.model], fresh = total - cached - written['30m'] - written['12h'], fast = body.service_tier === 'fast';
    const searches = (body.tools || []).some((x) => x.type === 'web_search') && this.searching ? 1 : 0;
    const usd = ((fresh * p.in + cached * p.cached + written['30m'] * p['30m'] + written['12h'] * p['12h'] + out * p.out) / 1e6) * (fast ? 2 : 1) + searches * 0.01;
    const pictures = said.slice(earlier.length).filter((b) => b.picture).reduce((n, b) => n + b.tokens, 0);
    this.bills.push({ usd, total, cached, written: written['30m'] + written['12h'], fresh, out, fast, pictures, prewarm: !!options.prewarm, model: body.model });
    return {
      id,
      service_tier: fast ? 'priority' : 'default',
      usage: { input_tokens: total, output_tokens: out, input_tokens_details: { cached_tokens: cached, cache_write_tokens: written['30m'] + written['12h'], cache_write_tokens_details: { ttl_30m_tokens: written['30m'], ttl_12h_tokens: written['12h'] } } },
      searches,
    };
  }
}

// --- the jobs ----------------------------------------------------------------------------
// [what the model writes, the parts of the screen that change after it, as x y w h of 1]
const ALL = [[0, 0, 1, 1]];
const PAGE = [[0.18, 0.2, 0.62, 0.7]]; // the page of a document
const line = 'The committee met on Thursday and agreed on the plan for the coming year, with two changes to the budget.';
const JOBS = {
  open: { ask: 'open the settings of this program', steps: [['key ctrl+,\ndone The settings are open.']] },
  click: { ask: 'click the blue button', steps: [['click 612 340 | Blue button', [[0.4, 0.4, 0.2, 0.1]]], ['done Clicked it.']] },
  form: {
    ask: 'fill in the form with the name Sam Reed, the town Ottawa and the date 14 March, and go to the next page',
    steps: [
      ['say Filling in the form.\nclick 520 260 | Name\ntype Sam Reed\nkey tab\ntype Ottawa', [[0.3, 0.3, 0.35, 0.2]]],
      ['click 520 420 | Date\ntype 14 March\nkey enter', [[0.3, 0.55, 0.25, 0.25]]],
      ['click 860 610 | Next', ALL],
      ['done The form is filled in, and you are on the next page.'],
    ],
  },
  document: {
    ask: 'write a report about the committee meeting in a new document, with a heading, two paragraphs and a table of the costs',
    steps: [
      ['say Starting the report.\nplan New document | Text | Table | Save\nkey ctrl+n', ALL],
      [`type Committee report\nkey enter\ntype ${line} ${line}`, PAGE],
      ['key ctrl+home\nkey shift+end\nkey ctrl+alt+1', [[0.18, 0.2, 0.62, 0.12], [0.1, 0.06, 0.12, 0.04]]],
      [`step 2\nkey ctrl+end\nkey enter\ntype ${line}`, [[0.18, 0.55, 0.62, 0.15]]],
      ['step 3\nclick 212 48 | Insert', [[0, 0.04, 1, 0.12]]],
      ['click 250 96 | Table', [[0.15, 0.1, 0.2, 0.35]]],
      ['click 300 210 | 3 by 4 table', [[0.18, 0.6, 0.62, 0.2], [0.15, 0.1, 0.2, 0.35]]],
      ['type Item\nkey tab\ntype Cost\nkey tab\ntype Date\nkey tab\ntype Hall\nkey tab\ntype 1,200\nkey tab\ntype March', [[0.18, 0.6, 0.62, 0.2]]],
      ['step 4\nkey ctrl+s', [[0.3, 0.25, 0.4, 0.45]]],
      ['type Committee report\nkey enter\ndone The report is written and saved.'],
    ],
  },
  repeated: {
    ask: 'go through the orders in this list and mark each of the open ones as checked',
    steps: [
      ['say Going through the orders.\nclick 300 200 | First order', [[0.3, 0.1, 0.7, 0.85]]],
      ...Array.from({ length: 23 }, (_, i) => [
        [`click ${900 + i} 180 | Checked`, [[0.65, 0.2, 0.2, 0.06]]], // the box
        ['key ctrl+s', [[0.8, 0.88, 0.18, 0.07]]], // "Saved"
        [`click 300 ${220 + i * 8} | Next order`, [[0.3, 0.1, 0.7, 0.85], [0.02, 0.1 + i * 0.02, 0.26, 0.04]]], // another order opens
      ][i % 3]),
      ['done All eight orders are checked.'],
    ],
  },
  question: { ask: 'why is the sky blue', chat: true, steps: [['Sunlight is scattered by the air, and blue light far more than red. So blue reaches your eyes from every side of the sky.']] },
  news: { ask: 'what is the latest news about the election', chat: true, search: true, steps: [['The count ended last night and the governing party has kept its majority, with two seats fewer than before.']] },
};
// The same jobs by someone who does more in each reply.
const together = (job, sizes) => {
  const steps = [];
  let i = 0;
  for (const n of sizes) {
    const some = job.steps.slice(i, (i += n));
    steps.push([some.map((s) => s[0]).join('\n'), some.flatMap((s) => s[1] || [])]);
  }
  return { ...job, steps };
};

// --- both versions -------------------------------------------------------------------------
let skew = 0;
const clock = Date.now.bind(Date);
Date.now = () => clock() + skew;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Loads a version's own pretend computer and lets it work out its own picture size. */
function load(root, name) {
  const { rig } = require(path.join(root, 'test/rig.js'));
  const real = Module._load;
  Module._load = (id, ...rest) => (id === 'electron' ? { screen: { dipToScreenRect: (_w, r) => r }, ipcMain: { on() {} }, desktopCapturer: {} } : real(id, ...rest));
  const { Screen } = require(path.join(root, 'src/main/screen.js'));
  Module._load = real;
  let sight = null;
  try {
    sight = require(path.join(root, 'src/main/sight.js'));
  } catch {
    // 1.3.0 has none
  }
  return { rig, Screen, sight, name, root };
}

/**
 * One evening, day or year with Bob: `ask` can be called again and again.
 * @param make gives another pretend computer than rig.js, such as one with all his parts  @param defaults what the settings are besides
 * @param reply (body, aside) => [text, changes] when the replies are not in a script  @param onBody hears of every request before it is priced
 */
async function bob(version, { pace, everything = false, apart = false, display = [1920, 1080], make = version.rig, defaults = {}, reply: replies, onBody } = {}) {
  const after = [];
  const r = await make({ after: (f) => after.push(f) }, { approval: 'never', budget: 1e6 });
  const server = new Server({ apart });
  const values = { ...defaults, approval: 'never', budget: 1e6, instructions: '', mouse: 'instant', inkSize: 21 };
  Object.assign(r.agent.settings, { get: (k) => values[k], pace: () => pace });
  const [width, height] = display;
  const size = Object.create(version.Screen.prototype).target({ bounds: { x: 0, y: 0, width, height }, scaleFactor: 1 });
  const dots = new Uint8Array(384 * 216).fill(20);
  let shade = 0, script = [], due = null;
  const paint = ([x, y, w, h]) => {
    shade = (shade + 47) % 200;
    for (let j = Math.floor(y * 216); j < Math.min(216, (y + h) * 216); j++) for (let i = Math.floor(x * 384); i < Math.min(384, (x + w) * 384); i++) dots[j * 384 + i] = 20 + ((shade + i * 7 + j * 13) % 210);
  };
  r.screen.grab = async () => {
    due?.forEach(paint);
    due = null;
    return { w: size.w, h: size.h, bounds: size.bounds, screens: 1, index: 1, displayId: 1, frame: 1, look: dots.slice(), dataUrl: `img:${size.w}:${size.h}:${Math.random()}` };
  };
  r.screen.look = async () => (await r.screen.grab()).look;
  r.screen.toPhysical = (_s, x, y) => ({ x, y });
  if (version.sight) r.screen.part = async (_s, p) => `img:${p.w + version.sight.RULER.left}:${p.h + version.sight.RULER.top}:${Math.random()}`;
  r.input.windows = [
    { id: 1, title: 'Orders - Office - Google Chrome', exe: 'chrome', front: true },
    { id: 2, title: 'Budget 2026.xlsx - Excel', exe: 'excel' },
    { id: 3, title: 'Spotify Premium', exe: 'spotify' },
  ];
  r.uia.strip = ['Orders - Office', 'Inbox (12) - Gmail', 'Calendar', 'Weather in Ottawa'].map((name, i) => ({ name, x: 100 + i, y: 10 }));
  const socket = r.agent.socket;
  socket.create = async (body, { onDelta, aside }) => {
    onBody?.(body, aside);
    const [text, changes] = replies?.(body, aside) || script.shift() || ['done ok'];
    const reply = server.answer(body, text);
    due = everything && changes ? ALL : changes;
    onDelta(aside ? 'text' : 'tool', aside ? text : `${text}\n`);
    await wait(2);
    return { ...reply, output: aside ? [{ type: 'message', content: [{ text }] }, ...Array(reply.searches).fill({ type: 'web_search_call' })] : [{ type: 'custom_tool_call', call_id: `c${reply.id}` }] };
  };
  if (version.sight) socket.prewarm = async (body) => (onBody?.(body, false, true), server.answer(body, ''));
  let shown = 0, last = 0;
  r.talk.on('cost', (total) => {
    if (total > last) shown += total - last;
    last = total;
  });
  await r.talk.start();
  return {
    r, server, paint,
    /** What he says it cost, against what the server charged. */
    shown: () => shown,
    async ask(job, meanwhile = ALL) {
      const from = server.bills.length;
      meanwhile.forEach(paint); // they have been working themselves since the last request
      script = job.steps.map((s) => [...s]);
      server.searching = !!job.search;
      if (job.chat) {
        r.say(job.ask);
        await r.answered();
      } else {
        r.agent.prepare(); // they begin to speak
        await wait(30);
        r.agent.send(job.ask);
        for (let i = 0; i < 8000 && r.agent.running; i++) await wait(5);
      }
      if (script.length || r.agent.running) throw new Error(`"${job.ask}" did not run to the end: ${script.length} steps left`);
      const bills = server.bills.slice(from);
      return { bills, usd: bills.reduce((n, b) => n + b.usd, 0), turns: bills.filter((b) => !b.prewarm).length };
    },
    /** One of the jobs in everyday.js. @param texts what the model writes @returns { bills, usd, turns, left } */
    async work(job, texts) {
      const { setUp } = require('./everyday');
      const from = server.bills.length;
      const d = setUp(r, job, (rects) => rects.forEach(paint));
      script = texts.map((text) => [text]);
      r.agent.prepare();
      await wait(30);
      r.agent.send(job.ask);
      for (let i = 0; i < 9000 && r.agent.running; i++) await wait(5);
      for (let i = 0; i < 20 && !job.good(d); i++) await wait(10); // the last key may still be at work
      if (r.agent.running || !job.good(d)) throw new Error(`"${job.title}" went wrong in ${version.name}: at ${d.at}, ${d.did.join()} ${JSON.stringify(d.values)} ${r.agent.lastReport}`);
      const bills = server.bills.slice(from);
      return { bills, usd: bills.reduce((n, b) => n + b.usd, 0), turns: bills.filter((b) => !b.prewarm).length, left: script.length };
    },
    /** He goes to sleep, and is woken up again after a while. */
    async pause(minutes) {
      r.talk.end();
      skew += minutes * MINUTE;
      await r.talk.start();
    },
    stay: (minutes) => (skew += minutes * MINUTE),
    end: () => after.forEach((f) => f()),
  };
}

// --- tables ----------------------------------------------------------------------------------
const cents = (usd) => `${(usd * 100).toFixed(3)}¢`;
const less = (a, b) => `${b <= a ? '-' : '+'}${Math.abs((1 - b / a) * 100).toFixed(0)}%`;
function table(title, head, rows) {
  const all = [head, ...rows], widths = head.map((_, i) => Math.max(...all.map((r) => String(r[i]).length)));
  console.log(`\n${title}\n`);
  all.forEach((r, n) => {
    console.log(`  ${r.map((c, i) => (i ? String(c).padStart(widths[i]) : String(c).padEnd(widths[i]))).join('   ')}`);
    if (!n) console.log(`  ${widths.map((w) => '-'.repeat(w)).join('   ')}`);
  });
}

/** The prices behind REFRESH_AT in thrift.js: 60 steps on a screen that changes altogether, and one of which parts change. */
async function pages(now) {
  const { Thrift } = require('../src/main/thrift');
  const { worn } = Thrift.prototype, long = JOBS.repeated.steps.slice(1, 24);
  const job = { ...JOBS.repeated, steps: Array.from({ length: 60 }, (_, i) => (i < 59 ? long[i % 23] : ['done All done.'])) };
  const rows = [];
  for (const at of [8000, 16000, 24000, 32000, 48000]) {
    Thrift.prototype.worn = function (o) {
      return o.busy ? (o.tokens > at ? 'long' : '') : worn.call(this, o);
    };
    const row = [at];
    for (const everything of [true, false]) {
      const b = await bob(now, { pace: SMART, everything });
      await b.ask(JOBS.click);
      await b.pause(12);
      row.push(cents((await b.ask(job)).usd));
      b.end();
    }
    rows.push(row);
  }
  Thrift.prototype.worn = worn;
  table('60 steps, by the number of tokens at which a job goes on with a fresh page', ['', 'all of the screen changes', 'parts change'], rows);
}

const SMART = { effort: 'none', tier: 'default', adapts: true }; // the default pace, as in settings.js

/** An earlier version of Bob, taken from the history. */
function earlier(commit, name, dir) {
  fs.mkdirSync(dir);
  const tar = execFileSync('git', ['-C', ROOT, 'archive', commit, 'src', 'test', 'package.json'], { maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });
  fs.symlinkSync(fs.realpathSync(path.join(ROOT, 'node_modules')), path.join(dir, 'node_modules'));
  return load(dir, name);
}

/** The jobs of everyday life, in 2.0.0 and now, each on a PC where Bob has been woken up after a break. */
async function everyday(last, now) {
  const { jobs } = require('./everyday');
  const was = { effort: 'none', tier: 'fast', later: 'default' }; // Smart as it was in 2.0.0
  for (const [v, root] of [[last, last.root], [now, ROOT]]) if (v) require(path.join(root, 'src/main/packs/look-ahead')).times.expect = 700; // nobody has to wait for that here
  const rows = [], sums = [0, 0, 0], replies = [0, 0, 0];
  for (const job of Object.values(jobs)) {
    const results = [];
    for (const [version, texts] of [[last, job.before], [now, job.before], [now, job.now]]) {
      const b = await bob(version, { pace: version === last ? was : SMART });
      await b.ask(JOBS.click);
      await b.pause(12);
      results.push(await b.work(job, texts));
      b.end();
      if (EVERY_TURN) console.log(job.title, version.name, results.at(-1).bills.map((x) => `\n   ${x.prewarm ? 'ready ' : ''}${x.fast ? 'fast' : 'std '} in ${x.total} (read ${x.cached}, kept ${x.written}, plain ${x.fresh}, pictures ${x.pictures}) out ${x.out}  ${cents(x.usd)}`).join(''));
    }
    results.forEach((r, i) => ((sums[i] += r.usd), (replies[i] += r.turns)));
    const [a, b, c] = results;
    rows.push([job.title, a.turns, cents(a.usd), b.turns, cents(b.usd), less(a.usd, b.usd), c.turns, cents(c.usd), less(a.usd, c.usd)]);
  }
  rows.push(['All of them', replies[0], cents(sums[0]), replies[1], cents(sums[1]), less(sums[0], sums[1]), replies[2], cents(sums[2]), less(sums[0], sums[2])]);
  table('Jobs of everyday life, Smart, just woken up: 2.0.0, now with the same replies, and now with what he can write', ['', 'replies', '2.0.0', 'replies', 'same words', 'change', 'replies', 'now', 'change'], rows);
  return rows;
}

/** Each job starts on its own desktop after one click and a 12-minute break.
 * The first request can warm a different model at each pace. Include that
 * request in the pair total so its cost cannot disappear from the comparison. */
async function comparePaces() {
  const version = load(ROOT, 'current');
  const { PACES } = require('../src/main/settings');
  const { jobs } = require('./everyday');
  const modes = [['Balanced', PACES.smart], ['Best', PACES.best], ['Cheapest', PACES.saver]];
  const costs = modes.map(() => 0), pairs = modes.map(() => 0), rows = [];
  for (const [name, job] of Object.entries(jobs)) {
    const row = [name];
    for (const [i, [called, pace]] of modes.entries()) {
      const b = await bob(version, { pace });
      try {
        await b.ask(JOBS.click);
        await b.pause(12);
        const result = await b.work(job, job.now);
        const pair = b.server.bills.reduce((sum, bill) => sum + bill.usd, 0);
        if (result.left || !result.turns || !Number.isFinite(pair) || !(pair > result.usd && result.usd > 0)) throw new Error(`Incomplete simulation for ${name} at ${called}`);
        costs[i] += result.usd;
        pairs[i] += pair;
        row.push(cents(result.usd), cents(pair));
      } finally {
        b.end();
      }
    }
    rows.push(row);
  }
  rows.push(['Total', ...modes.flatMap((_, i) => [cents(costs[i]), cents(pairs[i])])]);
  table('Estimated costs with identical scripted replies', ['Job', ...modes.flatMap(([n]) => [`${n} job`, `${n} pair`])], rows);
  console.log(`\nAgainst Balanced, by pairs: ${modes.map(([n], i) => `${n} ${(pairs[i] / pairs[0]).toFixed(2)}`).join(', ')}. THINK in src/main/cost-level.js is rounded from this.`);
  console.log('A pair includes a setup click, a 12-minute break and the job.');
  console.log('The first click can warm a different model. Compare pair totals to include that cost.');
  console.log('Offline estimate using the rates in this script. Speech and retries outside the script are excluded.');
  console.log('A live model may choose different actions or need more turns. Check actual charges with your provider.');
}

async function main() {
  if (process.argv.includes('--paces')) return comparePaces();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-before-'));
  try {
    const now = load(ROOT, 'now');
    await everyday(earlier(LAST, '2.0.0', path.join(dir, 'last')), now);
    if (process.argv.includes('--jobs')) return;
    const old = earlier(OLD, '1.3.0', path.join(dir, 'old'));
    if (process.argv.includes('--pages')) return await pages(now);
    const FAST = { effort: 'none', tier: 'fast' }, SAVER = { effort: 'none', tier: 'default', model: 'gpt-6-luna' };

    /** Runs a job in a given situation and says what that job alone cost. */
    const run = async (version, { meanwhile, ...options }, job, before) => {
      const b = await bob(version, options);
      await before?.(b);
      const result = await b.ask(job, meanwhile);
      b.end();
      return result;
    };
    const cold = null;
    const woken = async (b) => (await b.ask(JOBS.click), await b.pause(12));
    const amid = async (b) => (await b.ask(JOBS.click), await b.ask(JOBS.form));
    const later = async (b) => (await b.ask(JOBS.form), b.stay(40));
    const compare = async (label, job, before, options) => {
      const a = await run(old, { pace: FAST, ...options }, job, before), b = await run(now, { pace: SMART, ...options }, job, before);
      if (EVERY_TURN) for (const [name, r] of [['1.3.0', a], ['now', b]]) console.log(label, name, r.bills.map((x) => `\n   ${x.prewarm ? 'ready ' : ''}${x.fast ? 'fast' : 'std '} in ${x.total} (read ${x.cached}, kept ${x.written}, plain ${x.fresh}, pictures ${x.pictures}) out ${x.out}  ${cents(x.usd)}`).join(''));
      return [label, b.turns, cents(a.usd), cents(b.usd), less(a.usd, b.usd)];
    };
    const HEAD = ['', 'replies', '1.3.0', 'now', 'change'];

    table('One request, same number of replies', HEAD, [
      await compare('One step, just woken up, used within the half hour', JOBS.open, woken),
      await compare('One step, in the middle of a session, all of the screen is new', JOBS.open, amid),
      await compare('  the same, a quarter of the screen is new', JOBS.open, amid, { meanwhile: [[0.3, 0.2, 0.5, 0.5]] }),
      await compare('  the same, the screen is as he left it', JOBS.open, amid, { meanwhile: [] }),
      await compare('One step, first of the day', JOBS.open, cold),
      await compare('One step, session left alone for 40 minutes', JOBS.open, later),
      await compare('One click and a look, just woken up', JOBS.click, woken),
      await compare('One click and a look, in the middle of a session', JOBS.click, amid),
      await compare('Form, 4 steps, just woken up', JOBS.form, woken),
      await compare('Document, 10 steps, just woken up', JOBS.document, woken),
      await compare('Document, 10 steps, first of the day', JOBS.document, cold),
      await compare('Orders, 25 steps, just woken up', JOBS.repeated, woken),
      await compare('Question', JOBS.question, woken),
      await compare('Question about the news, with a search', JOBS.news, woken),
    ]);

    table('The same, if the whole screen changed at every step (no parts to save on)', HEAD, [
      await compare('Form, 4 steps', JOBS.form, woken, { everything: true }),
      await compare('Document, 10 steps', JOBS.document, woken, { everything: true }),
      await compare('Orders, 25 steps', JOBS.repeated, woken, { everything: true }),
    ]);

    const screens = [];
    for (const display of [[1366, 768], [2560, 1440], [2880, 1800], [3440, 1440]]) {
      const at = display.join('x');
      screens.push(await compare(`One step, ${at}`, JOBS.open, woken, { display }), await compare(`Document, 10 steps, ${at}`, JOBS.document, woken, { display }));
    }
    table('Other screens, just woken up', HEAD, screens);

    const wiser = async (b) => (await b.ask(JOBS.click), await b.ask(JOBS.click), await b.ask(JOBS.click), await b.pause(12)); // he has noticed by now
    table('If each speed had a cache of its own', HEAD, [
      await compare('One step, first of the day', JOBS.open, cold, { apart: true }),
      await compare('Form, 4 steps, first of the day', JOBS.form, cold, { apart: true }),
      await compare('One step, once he has noticed', JOBS.open, wiser, { apart: true }),
      await compare('Form, 4 steps, once he has noticed', JOBS.form, wiser, { apart: true }),
      await compare('Document, 10 steps, once he has noticed', JOBS.document, wiser, { apart: true }),
    ]);

    const rows = [];
    for (const [name, pace] of [['1.3.0', null], ['Smart', SMART], ['Fast', FAST], ['Careful', { effort: 'low', tier: 'default' }], ['Saver', SAVER], ['Smart, where the standard speed is slow', { effort: 'none', tier: 'fast', later: 'default' }]]) {
      const row = [name], [who, how] = pace ? [now, pace] : [old, FAST];
      for (const before of [cold, amid]) row.push(cents((await run(who, { pace: how }, JOBS.open, before)).usd));
      for (const job of [JOBS.open, JOBS.click, JOBS.form, JOBS.document, JOBS.repeated]) row.push(cents((await run(who, { pace: how }, job, woken)).usd));
      rows.push(row);
    }
    table('The paces, just woken up unless it says otherwise', ['', 'one step, first of the day', 'mid-session', 'one step', 'one click', 'form', 'document', 'orders'], rows);

    const fewer = [];
    for (const [label, job, few] of [
      ['Form, 4 steps in 2', JOBS.form, together(JOBS.form, [3, 1])],
      ['Document, 10 steps in 6', JOBS.document, together(JOBS.document, [2, 2, 1, 2, 2, 1])],
      ['Orders, 25 steps in 9', JOBS.repeated, together(JOBS.repeated, [3, 3, 3, 3, 3, 3, 3, 3, 1])],
    ]) {
      const [a, b, c] = [await run(old, { pace: FAST }, job, woken), await run(now, { pace: SMART }, job, woken), await run(now, { pace: SMART }, few, woken)];
      fewer.push([label, cents(a.usd), cents(b.usd), cents(c.usd), less(b.usd, c.usd), less(a.usd, c.usd)]);
    }
    table('What fewer replies for the same work would add to that', ['', '1.3.0', 'now', 'fewer', 'from fewer', 'in all'], fewer);

    // A working day: 15 one-step requests, 5 questions, 3 forms, 2 documents and a long job, in 6 sittings.
    const day = [['open', 'click', 'question'], ['form', 'open', 'click', 'open'], ['document', 'click', 'news'], ['open', 'question', 'click', 'form'], ['repeated', 'open', 'click', 'question'], ['open', 'click', 'form', 'document', 'open', 'click', 'question', 'open']];
    const days = [];
    for (const [version, pace, apart] of [[old, FAST], [now, SMART], [now, SAVER], [old, FAST, true], [now, SMART, true]]) {
      const b = await bob(version, { pace, apart });
      let usd = 0;
      for (const [n, sitting] of day.entries()) {
        if (n) await b.pause([0, 50, 90, 20, 150, 45][n]);
        for (const name of sitting) usd += (await b.ask(JOBS[name])).usd;
      }
      const charged = b.server.bills.reduce((n, x) => n + x.usd, 0);
      days.push([`${version.name}${pace === SAVER ? ', saver' : ''}${apart ? ', a cache for each speed' : ''}`, cents(usd), version === now ? less(days.findLast((d) => d.old).usd, usd) : '', `${((b.shown() / charged) * 100).toFixed(1)}%`]);
      Object.assign(days.at(-1), { usd, old: version === old });
      b.end();
    }
    table('A working day in 6 sittings: 15 one-step requests, 5 questions, 3 forms, 2 documents, a long job', ['', 'cost', 'change', 'shown to the user, of what was charged'], days);
    console.log('');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
module.exports = { Server, textTokens, imageTokens, JOBS, ALL, load, bob, earlier, table, cents, less, SMART, everyday };
