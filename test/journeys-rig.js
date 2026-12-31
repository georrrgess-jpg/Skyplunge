'use strict';
// A whole user's way through 9.0: all of Bob's parts, his real session, jobs, tools, critic and shelf. Only the model is a
// stand-in, one that is good but not perfect: its first source has a slip, its first picture could be better. For
// test/journeys-90.test.js, which also tells what is written down here: every word he says, every card, question, file and cent.
const { everyone, sleep } = require('./all-parts');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Server } = require('./cost-bench');
const { pointsOf } = require('../src/main/critic/rubrics');
const { Craft, TOOLS } = require('../src/main/craft');
const planner = require('../src/main/crew/plan');
const stages = require('../src/main/craft/picture/stage'), stage = require('./design-stage');
const { Desk } = require('./pretend-windows');

if (stage.there) stages.start = stage.start; // pictures and slides are drawn by a real Chromium

const until = async (ok, what, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end && !ok(); ) await sleep(10);
  assert.ok(ok(), what || String(ok));
};
const texts = (body) => (body.input || []).map((m) => (Array.isArray(m.content) ? m.content : Array.isArray(m.output) ? m.output : []).map((c) => c.text || '').join('\n') || (typeof m.output === 'string' ? m.output : ''));
const change = (from, to) => `\`\`\`change\n<<<<\n${from}\n====\n${to}\n>>>>\n\`\`\``;

/**
 * How the stand-in works at one thing: a source with a slip, the slip mended, one thing made better, done.
 * @param o { first: [old, new], when it goes on with a thing whose source is `source`; title, options, source, slip: [right, wrong], better: [old, new, 'place: what is wrong > what to do'], done, scores: [first, last] }
 */
function maker({ title, options = '', source, slip, better, done = 'It is ready.', scores = [6.5, 8.6], ms, first = null }) {
  let rounds = 0, mended = 0, now = slip ? source.replace(slip[0], slip[1]) : source;
  /** Whole lines, as they stand in the source now. */
  const mend = (from, to) => {
    const at = now.indexOf(from), a = now.lastIndexOf('\n', at - 1) + 1, z = (now.indexOf('\n', at + from.length) + 1 || now.length + 1) - 1, old = now.slice(a, z), fresh = old.replace(from, to);
    assert.ok(at >= 0, `the stand-in looks for “${from}”`);
    now = now.slice(0, a) + fresh + now.slice(z);
    return change(old, fresh);
  };
  const say = (n, wrong) => (kind) => `points: ${pointsOf(kind).map((p) => `${p.key} ${n} (seen in the picture)`).join(', ')}\nwrong: ${wrong}\n`;
  const all = [better, now];
  return { ms, reply(last, kind, turns) {
    if (turns <= 2 || /^```/.test(last)) [rounds, mended, better, now] = [0, 0, ...all]; // begun anew
    if (!rounds++) return first ? mend(...first) : `title: ${title}\n${options && `options: ${options}\n`}\`\`\`\n${now}\n\`\`\``;
    if (/did not work/.test(last)) return assert.ok(slip && !mended++, `the stand-in has mended it, and yet: ${last}`), mend(slip[1], slip[0]);
    if (better) { const [a, b, wrong] = better; better = null; return `${say(scores[0], wrong)(kind)}${mend(a, b)}`; }
    return `${say(scores[1], 'nothing')(kind)}done ${done}`;
  } };
}

/**
 * He tells of each job that ends here (`ends: 'all'`), as what he says of them is looked at; his own way is quieter, see test/endings.test.js.
 * @param o { settings, tools: Map to take the place of Bob's own, fake: { key: tool }, folders, ms: how long a reply takes, examiner: what the one who looks at the last version says }
 * `b.answers`: [{ re, make: maker(…) } or { re, reply: text or (body) => text, ms }], tried in turn on what was asked last
 */
async function journey(t, { settings: set = {}, code = null, examiner = '', fake = {}, finder, ms = 30, ...options } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-journey-')), docs = path.join(dir, 'Documents'), pages = new Map(), log = [], asked = [], answers = [];
  fs.mkdirSync(docs);
  const b = await everyone(t, { real: true, bare: true, pages, dir, folders: { documents: docs, temp: path.join(dir, 'temp') }, without: ['craft', 'critic', ...(code ? ['projects'] : [])], ...options }), { ctx, talk } = b, values = { approval: 'risky', budget: 100, pace: 'smart', crewDelay: 0, ends: 'all', ...set }, { settings } = ctx, { get } = settings, server = new Server();
  const from = Date.now(), note = (who, text, more = {}) => log.push({ at: Date.now() - from, who, text, ...more });
  Object.assign(settings, { get: (k) => (k in values ? values[k] : get.call(settings, k)), set: (p) => (Object.assign(values, p), b.settled.forEach((fn) => fn(p))) });
  Object.assign(ctx.electron, { safeStorage: { isEncryptionAvailable: () => true, encryptString: (x) => Buffer.from(x), decryptString: (x) => x.toString() } });
  Object.assign(ctx.shell, { openPath: async (f) => (note('opened', path.basename(f)), '') });
  ctx.files = { ...b.files, roots: () => [], open: async (f) => (note('opened', path.basename(f)), '') };
  ctx.desk = new Desk(); // another desk, where documents are written while the user has this one
  ctx.craft = new Craft({ tools: new Map([...TOOLS, ...Object.entries(fake)]), ...(finder && { finder }) });
  ctx.parts.craft = require('../src/main/parts/craft')(ctx);
  ctx.parts.critic = require('../src/main/parts/critic')(ctx);
  if (code) (ctx.code = code), (ctx.parts.projects = require('../src/main/parts/projects')(ctx));
  await ctx.craft.look();
  t.after(() => (planner.maker = null));
  b.voice.speak = (line) => { b.voice.noteSaid(line, 1); b.voice.heardPlaying(true); setTimeout(() => b.voice.heardPlaying(false), 60); }; // he is quick to say it
  b.input.userIdleFor = () => 5000; // somebody is there, and does not type
  const { create } = b.agent.socket;
  b.agent.socket.create = async (body, how) => {
    if (!how.aside) return create.call(b.agent.socket, body, how);
    how.beforeSend?.();
    const all = texts(body), last = all.at(-1) || '', head = all[0] || '', expert = /You are Bob's expert for ([^\n]+?)\. You make/.exec(head)?.[1], judge = /You are an outside examiner/.test(head);
    const tool = expert && [...ctx.craft.tools.values()].find((x) => x.name === expert), wish = expert ? /Asked for: ([^\n]*)/.exec(all[1])?.[1] || '' : last.slice(0, 4000);
    const rule = !judge && answers.find((a) => (!a.once || !a.used) && (a.tool ? a.tool === tool?.key : !expert) && (!a.re || a.re.test(wish)));
    let text = judge ? examiner || `points: ${[...head.matchAll(/^- ?(\w+)/gm), ...last.matchAll(/^- (\w+) /gm)].map((m) => `${m[1]} 8 (good work)`).join(', ')}\nscore: 8\nwrong: nothing\nthan before: better\nlost: none` : !rule ? 'done Nothing.' : rule.make ? rule.make.reply(last, tool.critic, all.length) : typeof rule.reply === 'function' ? rule.reply(body, all) : rule.reply;
    if (rule) rule.used = true;
    const priced = { ...body, input: body.input.map((i) => ({ ...i, ...(Array.isArray(i.content) && { content: i.content.map((c) => (/^data:/.test(c.image_url || '') ? { ...c, image_url: `img:${c.detail === 'low' ? '640:480' : '1024:768'}:${asked.length}` } : c)) }) })) };
    const bill = server.answer(priced, text), wait = rule?.make?.ms ?? rule?.ms ?? ms, mine = { at: Date.now() - from, what: judge ? 'examiner' : tool?.key || (rule ? 'text' : 'NOBODY'), wish: wish.slice(0, 200), head: head.slice(0, 120), all, body, text, usd: server.bills.at(-1).usd };
    asked.push(mine);
    for (const end = Date.now() + wait; Date.now() < end; ) { if (how.signal?.aborted) break; await sleep(Math.min(20, wait)); }
    if (how.signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    if (rule?.fails) throw rule.fails;
    how.onDelta('text', text);
    mine.to = Date.now() - from;
    return { ...bill, output: [{ type: 'message', content: [{ text }] }] };
  };
  talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && note(c.maybe ? 'bob, perhaps' : 'bob', c.text, { kind: c.kind, card: c.card }));
  talk.on('approval', (a) => a && note('question', a.question || a.text || a));
  const { jobs } = talk, idle = () => !b.agent.running && !talk.busy && !jobs.asides.length && !jobs.queue.length && !jobs.held.length && !jobs.saying && !jobs.planning.size;
  /** All files below Documents, with their sizes. */
  const files = (at = docs) => fs.readdirSync(at, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(at, e.name)) : [`${path.relative(docs, path.join(at, e.name))} ${fs.statSync(path.join(at, e.name)).size}`]));
  return {
    ...b, dir, docs, values, answers, asked, note, story: log, jobs, craft: ctx.parts.craft, pages, until, handlers: Object.fromEntries(pages), files,
    async tell(text) { note('user', text); await talk.submit(text, { during: b.agent.approval }); await sleep(30); return log.findLast((x) => x.who === 'bob')?.text || ''; },
    async over(what = 'the jobs should have come to an end', most = 60000) { let still = 0; try { await until(() => (still = idle() ? still + 1 : 0) > 12, what, most); } catch (e) { throw new Error(`${e.message}: ${JSON.stringify({ running: b.agent.running, busy: talk.busy, asides: jobs.asides.map((j) => [j.title, j.state, j.detail]), queue: jobs.queue.map((j) => j.text), held: jobs.held.map((j) => j.title), saying: !!jobs.saying, planning: jobs.planning.size, asks: b.agent.approval?.question, now: jobs.current?.title, quiet: [talk.speaking, talk.spoken.length, !!talk.held, talk.voice?.talking?.()] })}`); } },
    said: () => log.filter((x) => x.who === 'bob').map((x) => x.text),
    usd: () => asked.reduce((n, a) => n + a.usd, 0),
    print() {
      for (const x of log) console.log(`${String((x.at / 1000).toFixed(1)).padStart(6)} ${x.who}${x.kind ? ` (${x.kind})` : ''}: ${String(x.text).slice(0, 700)}${x.card ? `\n         card ${JSON.stringify(x.card).replace(/data:image[^"]+/g, 'data:…').slice(0, 420)}` : ''}`);
      console.log('asked:', asked.map((a) => `${a.what} ${(a.usd * 100).toFixed(2)}¢`).join(', '), '| in all', `${(this.usd() * 100).toFixed(1)}¢`);
      for (const a of asked.filter((x) => x.what === 'NOBODY')) console.log('  nobody answers:', a.head.replace(/\n/g, ' '), '||', a.wish.slice(-160).replace(/\n/g, ' '));
      console.log(`files:\n  ${files().join('\n  ')}`);
    },
  };
}

module.exports = { journey, stage, maker, change, until, sleep, texts };
