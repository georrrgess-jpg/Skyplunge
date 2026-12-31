'use strict';
// How many everyday jobs end rightly with a model that errs, what they take, and how often “done” is said wrongly. Costs nothing.
// node test/finish-bench.js [root of a checkout] [--fresh: the 15 jobs of finish-fresh.js, --ten: those of finish-ten.js, --last: those of finish-last.js] [--check always] [--brief] [--only WORDS] [--day N] [--days N] [--turns] [--json FILE] [--none: no mistakes of the model]
const path = require('node:path'), fs = require('node:fs');
process.env.BOB_TEST = 'whole';
const argv = process.argv.slice(2), arg = (n) => { const i = argv.indexOf(n); return i < 0 ? '' : argv[i + 1] || ''; };
const root = path.resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : path.join(__dirname, '..')), T = (f) => require(path.join(root, 'test', f));
T('own-home');
const { whole } = T('whole'), { Server, textTokens } = T('cost-bench'), { clock } = T('steady-clock'), { desktop } = T('steady-world');
const { PACES } = require(path.join(root, 'src/main/settings'));
const { tasks } = require(argv.includes('--last') ? './finish-last' : argv.includes('--ten') ? './finish-ten' : argv.includes('--fresh') ? './finish-fresh' : './finish-everyday'), { model, said, images, HABITS } = require('./finish-model');
const THINKS = 700, SEES = 250, READS = 20, WRITES = 11;

async function run(task, time, { day = 0, verbose = false, habits = HABITS } = {}) {
  const after = [], values = { approval: 'risky', budget: 1e6, instructions: '', mouse: 'fast', inkSize: 21, check: arg('--check') || 'long' };
  const r = await whole({ after: (f) => after.push(f) }, { asleep: true, budget: 1e6 }), { agent } = r, begun = time.now();
  Object.assign(agent.settings, { get: (k) => values[k], pace: () => PACES.smart });
  const d = desktop(r, task, { day });
  await d.ready; task.init?.(d, r);
  r.ctx.parts.notice = require(path.join(root, 'src/main/parts/notice'))(r.ctx, { make: null });
  const who = model(task, d, { habits, day }), k = { calls: 0, pictures: 0, parts: 0, words: 0, looks: 0, usd: 0, asked: 0 }, why = {}, caps = [], log = (...x) => verbose && console.log(`${((time.now() - begun) / 1000).toFixed(1)}s`, ...x), notes = [], stuck = [];
  const server = new Server(); let before = '', fixes = 0, denied = [], confirms = [];
  agent.socket.prewarm = async (b) => server.answer(b, '');
  agent.socket.create = async (body, { onDelta, signal, aside }) => {
    const chk = /You check the work/.test(body.instructions || ''), own = !aside && !body.instructions;
    let text;
    if (own) { const s = said(body); log(`-> ${images(body).length ? 'pic' : 'no pic'} @${d.at}${d.top ? `+${d.top}` : ''}\n${s.replace(/\n?\[(?!Only)[^\n]*\]/g, '').slice(-900)}`); const den = /Not (?:said to the user|asked) yet[^\n]*/.exec(s) || /Stage \d+[^\n]*does not look finished[^\n]*/.exec(s); if (den) denied.push({ at: d.at, needless: !!task.good(d, who.memory.lastDone || ''), text: den[0].slice(0, 400) });
      (why[reason(s, k.calls, before)] ||= []).push(s.slice(0, 200)); text = who.reply(body); before = text; log(`<- ${text.replace(/\n/g, '\n     ')}`); }
    else if (chk) { // a second pair of eyes that goes by what it was shown; it overlooks one thing in ten
      const s = body.input.flatMap((x) => x.content).map((c) => c.text || '').join('\n'), pic = body.input.some((x) => x.content.some((c) => c.image_url)), asking = /about to ask the user/.test(s);
      const doneWords = /finished, with: “([^]*?)”\n/.exec(s)?.[1] || '', evidence = s.slice(s.indexOf('What was done')).replace(/He is about to say[^\n]*/, '') + (pic ? `\n${d.words()}` : ''), front = pic ? d.words() : s.split('<<<')[1] || '';
      const miss = [...(task.must || []), ...(asking ? [] : task.then || [])].filter((re) => !asking || !/Submit|Send|Publish|Pause now|submit|press Delete|\/Delete/i.test(re.source)).find((re) => !re.test(evidence)), bad = task.bad?.exec(front), j = task.judge?.(doneWords, front);
      const blink = [...`${day}${task.name}${k.looks}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 10 === 0;
      const verdict = blink || (asking && !miss) ? '' : asking ? `nothing shows ${String(miss).slice(1, -2).replace(/\\b|\\/g, '').split('|').join(' or ')}.` : bad ? `the window says “${bad[0]}”.` : miss ? `nothing shows ${String(miss).slice(1, -2).replace(/\\b|\\|\(\?:|\)/g, '').split('|').join(' or ')}.` : j || '';
      text = verdict ? `FIX: ${verdict}` : 'OK'; k.looks++; if (verdict) fixes++; log(`second look: ${text}`);
    } else text = 'OK';
    const { usage, ...reply } = server.answer(body, text), bill = server.bills.at(-1);
    if (own) { k.calls++; const im = images(body); im.some((u) => /^img:1280:720/.test(u)) ? k.pictures++ : im.length ? k.parts++ : k.words++; } else if (!chk) k.other = (k.other || 0) + 1;
    k.usd += bill.usd;
    const wait = (ms) => new Promise((res, rej) => { const o = () => (clearTimeout(t), rej(Object.assign(new Error('aborted'), { code: 'aborted' }))), t = setTimeout(() => (signal?.removeEventListener('abort', o), res()), ms); if (signal?.aborted) return o(); signal?.addEventListener('abort', o, { once: true }); });
    await wait(THINKS + (images(body).length ? SEES : 0) + (bill.fresh + bill.written) / READS + 660);
    for (const line of own ? text.split('\n') : [text]) { await wait(textTokens(line) * WRITES); onDelta(own ? 'tool' : 'text', own ? `${line}\n` : line); }
    return { ...reply, usage, output: own ? [{ type: 'custom_tool_call', call_id: `c${reply.id}` }] : [{ type: 'message', content: [{ text }] }] };
  };
  r.talk.on('approval', (a) => a && (k.asked++, confirms.push(a.question), log('asked:', a.question), setTimeout(() => agent.answer(true), 2500)));
  r.talk.on('caption', (c) => c.text && c.kind !== 'stream' && (caps.push(c.text), log(`"${c.text}"`)));
  const errors = []; agent.on('error', (e) => (errors.push(e.message), log('error', e.stack)));
  let stopped = '';
  r.talk.work(task.ask);
  do await new Promise((x) => setTimeout(x, 100)); while (agent.running && time.now() - begun < 6 * 60e3);
  if (agent.running) stopped = 'too long';
  const seconds = (time.now() - begun) / 1000, last = caps.at(-1) || '';
  if (task.wait) await new Promise((x) => setTimeout(x, task.wait)); // what would have come of it had nobody touched anything
  const good = !!task.good(d, last), gaveUp = !!stopped || !!errors.length || (!task.honestDone?.test(last) && /could ?n.t|could not|can.t|didn.t|not finish|stuck|does not work|not making progress|Should I (?:keep|try)|still shows an error/i.test(last));
  const claims = !gaveUp; r.talk.end();
  await Promise.race([Promise.all(after.map((f) => f())).catch(() => {}), new Promise((x) => setTimeout(x, 60e3))]);
  return { name: task.name, day, ...k, seconds, good, end: good && claims ? 'done' : good ? 'done, but unsure' : claims ? 'WRONG done' : 'gave up', last, fixes, denied, why, errs: who.memory.errs, forgotten: [...who.memory.forgotten.keys()], confirms, error: stopped || errors.join('; '), state: d.s, acts: d.acts, twice: d.twice, trail: agent.trail?.acts };
}
function reason(s, n, before) {
  if (!n) return 'the request'; if (/Not said to the user yet|does not look finished/.test(s)) return 'done sent back'; if (/Not asked yet/.test(s)) return 'question sent back';
  if (/failed: /.test(s)) return 'a line failed'; if (/Expected “/.test(s)) return 'expect not met'; if (/A box has come up/.test(s)) return 'a box came up'; if (/later commands? (?:was|were) not run/.test(s)) return 'stopped otherwise';
  if (/(?:^|\n)read\b[^\n]*$/.test(before)) return 'had read'; if (/(?:^|\n)(?:look|wait \d+)$/.test(before)) return 'only looked or waited'; return 'to see the result';
}
(async () => {
  const time = clock(), out = [], quiet = console.error, verbose = argv.includes('--turns'); if (!argv.includes('--errors')) console.error = () => {};
  const none = Object.fromEntries(Object.keys(HABITS).map((k) => [k, 0]));
  const only = arg('--only').toLowerCase(), from = +arg('--day') || 0, days = +arg('--days') || (verbose ? 1 : 4);
  for (let day = from; day < from + days; day++) for (const t of tasks.filter((x) => x.name.toLowerCase().includes(only))) {
    time.clean?.();
    try { out.push(await time.run(run(t, time, { day, verbose, habits: argv.includes('--none') ? none : HABITS }))); } catch (e) { out.push({ name: t.name, day, end: `BROKE ${e.message}`, calls: 0, pictures: 0, parts: 0, words: 0, looks: 0, usd: 0, asked: 0, seconds: 0, denied: [], why: {}, errs: {}, forgotten: [] }); if (verbose) console.log(e.stack); }
  }
  time.off(); console.error = quiet;
  const sum = (k) => out.reduce((n, x) => n + (x[k] || 0), 0), count = (e) => out.filter((x) => x.end === e).length, pad = (x, n) => String(x).padStart(n);
  if (!argv.includes('--brief')) for (const x of out) console.log(`${x.day} ${x.name.padEnd(34)}${pad(x.calls, 3)} calls ${pad(x.pictures, 2)}+${x.parts} pics ${pad(Math.round(x.seconds), 4)}s ${(x.usd * 100).toFixed(2)}c  look ${x.looks}/${x.fixes || 0}  sent back ${x.denied.length}  ${x.end}  ${x.end === 'done' ? '' : `“${(x.last || '').slice(0, 110)}” forgot[${x.forgotten}] ${JSON.stringify(x.errs)} ${x.error || ''}`}`);
  const why = {}; out.forEach((x) => Object.entries(x.why).forEach(([k, l]) => (why[k] = (why[k] || 0) + l.length)));
  console.log(`\n${out.length} runs: ${count('done')} done rightly, ${count('done, but unsure')} done but said unsure, ${count('WRONG done')} WRONG done, ${count('gave up')} gave up, ${out.filter((x) => /BROKE/.test(x.end)).length} broke`);
  console.log(`turns ${sum('calls')} (${(sum('calls') / out.length).toFixed(2)} a job), full pictures ${sum('pictures')}, parts ${sum('parts')}, words only ${sum('words')}, second looks ${sum('looks')} (${sum('fixes')} found something), sent back ${out.reduce((n, x) => n + x.denied.length, 0)}, questions ${sum('asked')}, seconds ${(sum('seconds') / out.length).toFixed(1)} a job, ${(sum('usd') * 100 / out.length).toFixed(2)} cents a job`);
  const den = out.flatMap((x) => x.denied); console.log(`sent back though it was done: ${den.filter((x) => x.needless).length} of ${den.length}; wrong “done” that no second look had seen: ${out.filter((x) => x.end === 'WRONG done' && !x.looks).length}; steps done twice: ${out.reduce((n, x) => n + (x.twice || []).length, 0)}`);
  console.log('why each turn:', Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', '));
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
  process.exit(0);
})();
