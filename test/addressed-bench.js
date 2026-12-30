'use strict';
// Does he know when he is spoken to? Several hundred moments of a day (corpus/addressed.jsonl): a sentence, who said it
// to whom, what he was doing, what was said before, which window was in front, what the PC played, how loud it came in.
// Each goes through the real session with every part of him, on a pretend computer. The models are stand-ins that are
// always right: what a request would cost is counted, and what he does without asking anybody is his own fault.
//   node test/addressed-bench.js [folder of another version of Bob] [--unseen | --all | --final] [--each] [--json=file]
const fs = require('node:fs');
const path = require('node:path');
require('node:events').defaultMaxListeners = 0;
const args = process.argv.slice(2), has = (f) => args.includes(f);
const ROOT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
const TILL_MS = 4500; // the longest that he waits for the rest of a sentence, and a little
const THANKS = /^(?:[^,.!?]{0,12}[,.!] ?){0,3}(?:(?:that's )?(?:great|got it|perfect|lovely|fine)|no|yeah)?[\s,]*(?:bob[\s,.]*)?(?:thanks|thank you)[\s.!]*(?:bob)?[\s.!]*$/i;
const AT_ONCE = 24; // Bobs

const read = (name) => fs.readFileSync(path.join(__dirname, 'corpus', name), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const cases = () => has('--final') ? read('addressed-final.jsonl') : [...(has('--unseen') ? [] : read('addressed.jsonl')), ...(has('--unseen') || has('--all') ? read('addressed-held.jsonl') : [])];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** @returns { did: 'acts' | 'model' | 'shows' | 'leaves', small, big: requests, what, ms } */
async function moment(x, { everyone, how = {} }) {
  const after = [], b = await everyone({ after: (f) => after.push(f) }, { real: true, budget: 1e6 }), { talk, agent, input, voice } = b;
  const ago = (s) => Date.now() - s * 1000, seen = [];
  let small = 0, big = 0, live = false;
  const { create } = agent.socket;
  agent.socket.create = (body, o = {}) => {
    if (!live) return new Promise(() => {}); // the job that he is at
    if (!o.aside) return big++, new Promise(() => {});
    small++;
    const says = String(body.instructions), text = x.forHim ? (/may be meant for Bob|meant for Bob/.test(says) ? 'YES' : /ADD:/.test(says) ? 'ADD' : 'Sure, here it is.') : /ADD:/.test(says) ? 'NOTHING' : /IGNORE/.test(says) ? 'IGNORE' : 'NO';
    b.chats.unshift(text);
    return create.call(agent.socket, body, o);
  };
  input.windows = [{ id: 7, title: x.front.title, exe: x.front.exe, front: true }, { id: 8, title: 'Documents', exe: 'explorer', front: false }];
  input.title = x.front.title;
  talk.lastTalk = x.quiet === null ? ago(3600) : ago(x.quiet);
  agent.repliedAt = 0;
  if (x.bob === 'works' || x.bob === 'yes') {
    talk.submit(x.job || 'Write a letter to Ana about the trip in March and save it as Trip');
    for (let i = 0; i < 60 && !agent.running; i++) await wait(5);
    talk.lastTalk = ago(x.quiet ?? 60);
  }
  if (x.bob === 'yes') agent.askApproval(x.question || 'Shall I send it?').then((r) => live && seen.push(`answered ${r.yes}`)), (agent.approval.at = ago(x.quiet ?? 5));
  for (const l of x.before || []) if (l.by !== 'room') agent.remember(l.by === 'bob' ? 'bob' : 'user', l.text);
  const his = (x.before || []).filter((l) => l.by === 'bob').at(-1);
  if (his) talk.lastLine = his.text;
  if (x.bob === 'asked') (talk.asked = true), (talk.lastLine = x.question || his?.text || 'Which one?');
  if (x.bob === 'talks') voice.speak(x.saying || his?.text || 'Here is what I found.');
  how.scene?.(b, x);
  await wait(5);
  for (const e of ['stopped', 'taken', 'prefer', 'jobs', 'maybe', 'overheard', 'approval']) talk.on(e, (v) => live && seen.push(e === 'maybe' && !v ? 'maybe over' : e));
  talk.on('caption', (c) => live && c.maybe && c.kind === 'ask' && seen.push('maybe'));
  talk.on('caption', (c) => live && c.text && !c.maybe && !/^\W*(?:I|IG|IGN|IGNO|IGNOR|IGNORE|N|NO|NOT|NOTH|NOTHI|NOTHIN|NOTHING)\W*$/.test(c.text) && !(c.acts && /dozing/.test(c.text)) && seen.push(`says ${c.text.slice(0, 60)}`));
  const { dispatch } = talk;
  talk.dispatch = function (text, about, route) {
    if (live && route) seen.push('taken'); // by a part that has its own way with it, see protectedSpeech()
    return dispatch.apply(this, arguments);
  };
  talk.on('local-caption', (c) => live && seen.push(`says ${String(c.text).slice(0, 60)}`));
  talk.on('state', ({ state }) => live && state !== 'ready' && seen.push(`state ${state}`));
  const lines = b.log.length, goal = agent.goal?.words(), inbox = agent.inbox?.length || 0;
  live = true;
  const began = performance.now();
  talk.speechStart();
  how.voice?.(b, x);
  talk.speechEnd(true);
  const words = x.text.split(' ');
  for (let i = 2; i < words.length; i += 3) talk.onPartial(words.slice(0, i).join(' '), false); // as the words come in
  let acted = 0;
  const watch = setInterval(() => (acted ||= b.log.length > lines || big || seen.some((s) => /^(?:says|taken|answered|stopped)/.test(s)) ? performance.now() - began : 0), 4);
  try {
    await talk.onFinal(x.text, { voiced: Math.max(400, words.length * 300) });
  } catch (e) {
    seen.push(`threw ${e.message}`);
  }
  await wait(TILL_MS);
  clearInterval(watch);
  const does = b.log.slice(lines).filter((l) => !/^prepare/.test(l)), acts = does.length || seen.some((s) => /^(?:says|stopped|taken|answered|approval|prefer|threw)/.test(s)) || (x.bob !== 'awake' && (agent.goal?.words() !== goal || (agent.inbox?.length || 0) > inbox));
  live = false;
  const at = x.bob === 'awake' && talk.state === 'thinking'; // he has begun on it, and what he asks never answers here
  talk.end();
  after.forEach((f) => f());
  // "Got it, thanks": he falls silent, and that is all they want.
  const enough = x.forHim && !acts && !big && THANKS.test(x.text);
  return { did: acts || enough ? 'acts' : big || at ? 'model' : seen.includes('maybe') ? 'shows' : 'leaves', small, big, what: [...does, ...seen].join(' | ').slice(0, 160), ms: Math.round(acted) };
}

async function run(list, root = ROOT) {
  const { everyone } = require(path.join(root, 'test/all-parts'));
  let how = {};
  try {
    how = require(path.join(root, 'test/addressed-scene'));
  } catch {} // an older Bob knows nothing of the room
  const out = [], left = list.map((x, i) => [x, i]);
  const error = console.error;
  console.error = () => {};
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next; (next = left.shift()); ) out[next[1]] = { ...(await moment(next[0], { everyone, how })), x: next[0] };
  }));
  console.error = error;
  return out;
}

const share = (a, n) => (n ? `${String(a).padStart(4)} ${`(${Math.round((a / n) * 100)}%)`.padEnd(6)}` : '   –       ');
function table(out) {
  const yes = out.filter((r) => r.x.forHim), no = out.filter((r) => !r.x.forHim), n = (list, ...did) => list.filter((r) => did.includes(r.did)).length;
  const line = (name, y, o) => console.log(`${name.padEnd(12)}${share(n(o, 'acts'), o.length)}${share(n(o, 'model'), o.length)}${share(n(o, 'shows'), o.length)} ${String(o.length).padStart(4)}   |${share(n(y, 'leaves'), y.length)}${share(n(y, 'shows'), y.length)} ${String(y.length).padStart(4)}`);
  console.log(`\n${''.padEnd(12)}not for him: ACTS   big model   shows it   of     |  for him: SILENT   shows it   of`);
  for (const kind of [...new Set(out.map((r) => r.x.kind))]) line(kind, yes.filter((r) => r.x.kind === kind), no.filter((r) => r.x.kind === kind));
  line('ALL', yes, no);
  const bad = (list, ...did) => list.filter((r) => did.includes(r.did)).reduce((s, r) => s + r.x.harm, 0);
  const cost = (list) => list.reduce((s, r) => s + r.small * 0.02 + r.big * 0.6, 0); // cents, see cost-bench.js and meant.test.js
  console.log(`harm of wrong deeds ${bad(no, 'acts', 'model')}, of wrong silence ${bad(yes, 'leaves')}; small requests ${out.reduce((s, r) => s + r.small, 0)}, for others ${no.reduce((s, r) => s + r.small, 0)} and ${no.reduce((s, r) => s + r.big, 0)} big ones, about ${cost(no).toFixed(1)} cents`);
}

/** All of them, shared out among the processors: each Bob waits for real seconds. */
async function shared(list) {
  const { fork } = require('node:child_process'), os = require('node:os'), n = Math.max(1, Math.min(4, os.cpus().length));
  const parts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((done, fail) => {
    const child = fork(__filename, [ROOT, '--part'], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    child.once('message', done).once('error', fail).once('exit', () => fail(new Error('a part of the bench ended early')));
    child.send(list.filter((_, i) => i % n === k));
  })));
  return list.map((_, i) => parts[i % n][Math.floor(i / n)]);
}

if (require.main === module && has('--part')) {
  process.once('message', (list) => run(list).then((out) => process.send(out, () => process.exit(0))));
} else if (require.main === module) {
  shared(cases()).then((out) => {
    console.log(ROOT);
    if (has('--each')) for (const r of out) if (r.x.forHim ? ['leaves', 'shows'].includes(r.did) : r.did !== 'leaves') console.log(`${r.x.forHim ? 'HIM ' : 'not '} ${r.did.padEnd(6)} ${r.x.kind.padEnd(10)} ${JSON.stringify(r.x.text)} [${r.x.bob} ${r.x.quiet}s ${r.x.front.exe}${r.x.sound ? ` ${r.x.sound}` : ''}${r.x.call ? ' call' : ''} ${r.x.level}/${r.x.tone}] ${r.what}`);
    table(out);
    const file = args.find((a) => a.startsWith('--json='))?.slice(7);
    if (file) fs.writeFileSync(file, JSON.stringify(out));
    process.exit(0);
  }, (e) => (console.error(e), process.exit(1)));
}
module.exports = { run, shared, table, read };
