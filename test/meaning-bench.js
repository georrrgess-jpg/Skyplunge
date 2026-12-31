'use strict';
// Does he do what was meant, all of it and nothing else? Requests as people really speak them (meaning/*.js, format in
// meaning/format.md) go through the real session with all its parts on the pretend PC of all-parts.js. No model is asked:
// what would go to it is only noted down.
//
//   node test/meaning-bench.js known|later|held|all  the table
//   node test/meaning-bench.js known --each [WORDS]  what happened to every one that was not wholly right (never use it with held)
//   node test/meaning-bench.js known --json FILE     the numbers, to compare two versions
//   BOB_SRC=/other/copy node test/meaning-bench.js   the same for another version of Bob, which lies there with this file
//
// How it is judged. What he does by himself is right when every part shows in what he did or said, what was to be kept as well,
// and nothing that was taken back. What goes to the model is there in full, as it hears every word; so there it counts whether
// the outline that goes along (or, without one, nothing) says the same as the person did, and whether he would notice at the
// end that a part is missing. The model itself is not tried here.
const path = require('node:path');
const fs = require('node:fs');
const { everyone } = require('./all-parts');
const { Apps } = require('../src/main/apps');
const { textTokens } = require('../src/main/sight');
const optional = (name) => { try { return require(name); } catch (e) { if (e.code === 'MODULE_NOT_FOUND' && e.message.includes(name.split('/').at(-1))) return null; throw e; } };

const APPS = ['Google Chrome', 'Microsoft Edge', 'Word', 'Excel', 'PowerPoint', 'Outlook', 'Spotify', 'Notepad', 'Paint', 'Calculator', 'Discord', 'Slack', 'Steam', 'File Explorer', 'Visual Studio Code', 'Settings', 'Zoom', 'OneNote', 'Blender', 'FL Studio', 'Ableton Live 12 Suite', 'Audacity', 'DaVinci Resolve', 'CapCut', 'Adobe Premiere Pro', 'Adobe Photoshop', 'GIMP', 'Figma', 'Arduino IDE', 'KiCad', 'Autodesk Fusion', 'PrusaSlicer', 'Zotero', 'Anki', 'Obsidian', 'Notion', 'Docker Desktop', 'Postman', 'MATLAB', 'Microsoft Teams', 'WhatsApp', 'VLC media player'];
const EXES = [[/chrome$/i, 'chrome'], [/edge$/i, 'msedge'], [/firefox$/i, 'firefox'], [/word$/i, 'winword'], [/excel$/i, 'excel'], [/powerpoint$/i, 'powerpnt'], [/outlook$/i, 'outlook'], [/spotify/i, 'spotify'], [/visual studio code$/i, 'code'], [/file explorer$/i, 'explorer'], [/teams$/i, 'ms-teams']];
const windowOf = (title, i) => ({ id: 10 + i, title: title.replace(/ - (?:Chrome)$/, ' - Google Chrome'), exe: EXES.find(([re]) => re.test(title))?.[1] || title.split(' - ').at(-1).toLowerCase().replace(/\W/g, ''), front: !i, minimized: false });

const flat = (s) => String(s || '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}'.%:+#-]+/gu, ' ');
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, 'twenty five': 25, 'twenty-five': 25, thirty: 30, forty: 40, 'forty five': 45, 'forty-five': 45, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NAMES = Object.fromEntries(Object.entries(NUMBERS).filter(([w]) => !/[ -]/.test(w)).map(([w, n]) => [n, w]));
/** Whether one of "a|b" is in it. "mailed" is a sign of "mail", "20" of "twenty". */
const has = (text, any) => any.split('|').some((w) => {
  const x = flat(w).trim();
  return text.includes(x) || (NUMBERS[x] && new RegExp(`(?<!\\d)${NUMBERS[x]}(?!\\d)`).test(text)) || (x.length > 4 && !x.includes(' ') && text.includes(x.replace(/(?:ing|ed|es|s|e)$/, '')));
});
// How his own shortcuts call it: a judge has to know that "next track" is a skipped song.
const ALSO = [[/key nexttrack|next track/, 'skip song next track'], [/key prevtrack/, 'previous back song'], [/key playpause/, 'pause stop play resume the music song'], [/key volumedown/, 'volume quieter down lower sound'], [/key volumeup/, 'volume louder up sound'], [/volumemute/, 'mute sound'], [/key win\+left/, 'left half'], [/key win\+right/, 'right half'], [/key f11|win\+up/, 'full screen maximize big'], [/key ctrl\+w|close \d/, 'close shut'], [/close \d/, 'tab window']];
const signs = (did) => `${did} ${ALSO.filter(([re]) => re.test(did)).map(([, w]) => w).join(' ')}${[...did.matchAll(/(?<![\d:])(\d{1,2}):(\d\d)/g)].map(([, h, m]) => ` ${{ '00': `at ${NAMES[h]}`, 15: `quarter past ${NAMES[h]}`, 30: `half past ${NAMES[h]} ${NAMES[h]} thirty`, 45: `quarter to ${NAMES[+h % 12 + 1]}` }[m] || ''}`).join('')}`;
// What he says when it did not work, or when he took words along that were only thinking aloud.
const FAILED = /\b(?:i (?:can.t|couldn.t|found no|don.t (?:know|have|see))|there(?:.s| is) no|isn.t (?:open|here|connected))\b/i, ALOUD = /\b(?:or no|no wait|wait no|not those|not that one|um|uh|i mean|scratch that)\b/i;
// What a deed is called once it is done by him: "close" may be in the log only as "close 11".
const VERBS = /^(?:open|start|launch|put on|bring|go to|switch|show|set|make|turn|play|pause|stop|close|shut|quit|add|put|remind|tell|give|find|search|look|check|do|get|run|pull|create|throw|want|need|kill)\b/;

/** Lets him hear one. @returns what came of it */
async function hear(entry) {
  const ends = [], said = [], b = await everyone({ after: (f) => ends.push(f) }), { talk, agent } = b;
  const apps = new Apps({});
  apps.list = APPS.map((name) => ({ name, id: name }));
  Object.assign(b.apps, { list: apps.list, find: (n, least) => apps.find(n, least) });
  if (entry.windows?.length) b.input.windows = entry.windows.map(windowOf), (b.input.title = entry.windows[0]);
  const handed = [], wrap = (o, k, to) => { const was = o[k].bind(o); o[k] = (...a) => (handed.push({ to, text: String(typeof a[0] === 'string' ? a[0] : a[0]?.text || ''), how: a[1]?.how || '', before: a[1]?.before || '', work: a[1]?.kind || '' }), was(...a)); };
  wrap(agent, 'send', 'model');
  wrap(talk.jobs, 'enqueue', 'line');
  wrap(talk.jobs, 'aside', 'beside');
  wrap(talk, 'answer', 'chat');
  wrap(agent, 'follow', 'route');
  talk.on('caption', (c) => c.text && c.kind !== 'stream' && said.push({ kind: c.kind, text: c.text }));
  const lists = () => JSON.stringify(b.list?.tasks || b.list?.all || b.list?.items || '').toLowerCase();
  const cards = () => b.sent.filter((s) => /widget|board|task/.test(s.channel)).map((s) => JSON.stringify(s.data)).join(' ').toLowerCase();
  const all = [];
  try {
    for (const t of entry.before || []) {
      await b.route(t);
      if (handed.length) agent.remember('user', t), agent.remember('bob', 'Done.');
      if (handed.length && talk.jobs.finished) talk.jobs.finished?.(t);
      handed.length = 0;
    }
    const was = { log: b.log.length, list: lists(), notes: agent.sideNotes.length };
    said.length = b.sent.length = 0;
    const from = process.hrtime.bigint(), heard = talk.heardAs(entry.say).text;
    const how = await b.route(heard, { spoken: true });
    const ms = Number(process.hrtime.bigint() - from) / 1e6;
    // What the helpers have put in line for the mouse goes past `enqueue`.
    for (const j of talk.jobs.queue || []) if (j.text && !handed.some((h) => h.text === j.text)) handed.push({ to: 'line', text: j.text, how: '', before: '', work: j.kind || '' });
    all.push(...how.all);
    const now = lists(), log = b.log.slice(was.log), notes = agent.sideNotes.slice(was.notes);
    const line = agent.outlineFor ? agent.outlineFor(handed.filter((h) => h.to === 'model').at(-1)?.text || '') : lineOf83(handed);
    return { how, ms, handed, log, notes, said, all, line, asks: said.find((c) => c.kind === 'ask')?.text || how.asks || '', did: flat([...log, ...said.map((c) => c.text), how.said, now === was.list ? '' : now, cards(), ...(how.all.length ? notes : [])].join(' ; ')) };
  } finally {
    for (const f of ends) await f();
  }
}
/** What 8.3 told the model of the parts of a request. */
function lineOf83(handed) {
  const { partsOf } = require('../src/main/pace'), text = handed.filter((h) => h.to === 'model').at(-1)?.text || '', parts = partsOf(text);
  return parts.length ? { text: `[Parts of this request: ${parts.map((p, i) => `${i + 1}. ${p}`).join('  ')}. Make them your plan. What needs no screen goes into \`aside\` first and is done meanwhile.]`, parts: parts.map((text) => ({ text })) } : { text: '', parts: [] };
}

const isQuestion = (e) => e.kinds?.includes('question');
/** @returns { verdict: 'right' | 'partly' | 'wrong', why, where: 'here' | 'model' | 'chat' | 'asks' | 'nobody', needless, missed } */
function judge(e, r) {
  const { handed } = r, did = signs(r.did), given = flat(handed.map((h) => `${h.text} ${h.before}`).join(' ; ')), means = Object.values(e.means || {});
  const model = handed.filter((h) => h.to !== 'chat'), chat = handed.filter((h) => h.to === 'chat');
  const where = model.length ? 'model' : chat.length ? 'chat' : r.asks ? 'asks' : r.how.who === 'nobody' ? 'nobody' : 'here';
  const out = (verdict, why = '') => ({ verdict, why, where, needless: !!r.asks && !e.ask && where !== 'model', missed: !!e.ask && !r.asks && where === 'here' });
  if (r.asks && where !== 'model') return e.ask ? out('right') : out('wrong', `asks: ${r.asks}`);
  if (where === 'nobody') return out('wrong', 'nobody took it');
  // A thing that is done shows by what it was done to; the verb hardly ever comes back in the same word.
  const shows = (p) => {
    const inGiven = p.words.every((w) => has(given, w) || means.some((m) => has(flat(m), w)));
    if (inGiven && model.length) return true;
    if (chat.length && inGiven) return isQuestion(e) || /^(?:tell|explain|say|answer|what|who|why|how|when|where|is|are|give|recommend|suggest)/.test(p.what);
    const things = p.words.filter((w) => !VERBS.test(w)), list = things.length ? things : p.words;
    return list.filter((w) => has(did, w)).length >= Math.max(1, Math.ceil(list.length / 2));
  };
  const done = e.parts.filter(shows), kept = (e.keep || []).filter((k) => has(`${given} ${did}`, k));
  // What was taken back is only wrong when he does it. The model hears "no wait" itself.
  const wrongly = where === 'here' ? (e.off || []).filter((o) => has(flat([...r.log, ...r.notes, r.how.said].join(' ')), o)) : [];
  const told = r.said.map((c) => c.text).join(' ');
  if (where === 'here' && e.parts.length + (e.keep || []).length > 1 && FAILED.test(told)) return out('wrong', `could not: ${told.slice(0, 80)}`);
  if (where === 'here' && ALOUD.test(told)) return out('wrong', 'took words along that were only a change of mind');
  // One plain thing, and somebody here did something about it that names none of it: "will it rain tonight".
  if (where === 'here' && e.kinds?.includes('simple') && !(e.off || []).length) return out('right');
  if (e.ask && where === 'here') return out('wrong', 'should have asked');
  if (wrongly.length) return out('wrong', `did what was not wanted: ${wrongly.join(', ')}`);
  if (!done.length) return out('wrong', 'none of it');
  if (done.length < e.parts.length) return out('partly', `left out: ${e.parts.filter((p) => !done.includes(p)).map((p) => p.what).join('; ')}`);
  if (kept.length < (e.keep || []).length) return out('partly', `lost: ${e.keep.filter((k) => !kept.includes(k)).join('; ')}`);
  return out('right');
}

/** Whether the outline that goes to the model says the same: its parts one to one, what to keep, and what was taken back left out. */
function outlined(e, r) {
  const parts = (r.line?.parts || []).map((p) => flat(typeof p === 'string' ? p : p.text)), text = flat(r.line?.text), means = Object.values(e.means || {}).map(flat).join(' ');
  if (!parts.length) return { none: true, right: false };
  const free = new Set(parts.keys());
  let found = 0;
  for (const p of e.parts) {
    const i = [...free].find((n) => p.words.every((w) => has(`${parts[n]} ${/\b(?:it|them|that|this|those|these|one|ones|there)\b/.test(parts[n]) ? means : ''}`, w)));
    if (i === undefined) continue;
    free.delete(i);
    found++;
  }
  const kept = (e.keep || []).filter((k) => has(text, k)).length, off = (e.off || []).filter((o) => parts.some((p) => has(p.replace(/\b(?:not|no|without|never|don't|except|but not)\b.*$/, ''), o)));
  return { none: false, found, extra: free.size, kept, off: off.length, right: found === e.parts.length && !free.size && kept === (e.keep || []).length && !off.length };
}

/**
 * The end of a job: a stand-in leaves one part out and says "All done". Is it brought up, and is he left alone when nothing is missing?
 * What was done is put together from the words of the parts, so this says how well the parts are told apart, and nothing about a real model.
 */
function finishing(e) {
  const { Goal } = require('../src/main/goal');
  const doing = (parts) => ({ text: () => parts.map((p) => { const [first, ...rest] = p.words.map((w) => w.split('|')[0]); return `${/^(?:open|go to|start|launch)/.test(first) ? 'open' : /^(?:write|type|draft|add)/.test(first) ? 'write' : 'press'} ${[first, ...rest].join(' ')}`; }).join('\n') });
  const says = 'All done.';
  const alarm = (g, trail) => { const { parts, values } = g.open(trail, says, e.parts.length); return [...parts, ...values]; };
  const whole = alarm(new Goal(e.say), doing(e.parts));
  if (e.parts.length < 2) return { falsely: whole.length > 0, whole };
  let caught = 0;
  for (const [i, p] of e.parts.entries()) {
    const back = alarm(new Goal(e.say), doing(e.parts.filter((_, n) => n !== i)));
    if (back.some((s) => p.words.some((w) => !e.parts.some((q) => q !== p && q.words.some((x) => x === w)) && has(flat(s), w)))) caught++;
  }
  return { falsely: whole.length > 0, whole, caught, of: e.parts.length };
}

async function bench(entries, { each = false } = {}) {
  const rows = [];
  for (const e of entries) {
    const quiet = console.error;
    console.error = () => {};
    const r = await hear(e).catch((err) => ({ failed: err }));
    console.error = quiet;
    if (r.failed) { rows.push({ e, v: { verdict: 'wrong', why: `broke: ${r.failed.stack.slice(0, 300)}`, where: 'nobody' }, o: null, f: finishing(e), ms: 0, tokens: 0, r: { handed: [] } }); continue; }
    const v = judge(e, r);
    rows.push({ e, r, v, o: v.where === 'model' ? outlined(e, r) : null, f: finishing(e), ms: r.ms, tokens: v.where === 'model' ? textTokens(r.line?.text || '') : 0 });
  }
  return rows;
}

const pc = (n, of) => `${n} (${of ? ((n / of) * 100).toFixed(1) : 0}%)`;
function table(name, rows) {
  const n = rows.length, count = (f) => rows.filter(f).length, v = (x) => count((r) => r.v.verdict === x), sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const model = rows.filter((r) => r.v.where === 'model'), long = model.filter((r) => r.e.parts.length > 1), short = model.filter((r) => r.e.parts.length === 1 && !(r.e.keep || []).length), told = model.filter((r) => r.o && !r.o.none), many = rows.filter((r) => r.f.of);
  const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
  const numbers = {
    requests: n, right: v('right'), partly: v('partly'), wrong: v('wrong'), needless: count((r) => r.v.needless), missed: count((r) => r.v.missed),
    model: model.length, here: count((r) => r.v.where === 'here'), chat: count((r) => r.v.where === 'chat'),
    outlined: told.length, outlineRight: count((r) => r.o?.right), severalToModel: long.length, severalOutlined: long.filter((r) => r.o?.right).length,
    caught: sum(many, (r) => r.f.caught), parts: sum(many, (r) => r.f.of), falsely: count((r) => r.f.falsely),
    tokensLong: long.length ? sum(long, (r) => r.tokens) / long.length : 0, tokensShort: short.length ? sum(short, (r) => r.tokens) / short.length : 0, tokensMost: Math.max(0, ...rows.map((r) => r.tokens)),
    msMiddle: ms[ms.length >> 1] || 0, ms95: ms[Math.floor(ms.length * 0.95)] || 0,
  };
  console.log(`\n${name}: ${n} requests
  wholly right                    ${pc(numbers.right, n)}
  partly right                    ${pc(numbers.partly, n)}
  wrong                           ${pc(numbers.wrong, n)}
  not wholly right, by place      ${['here', 'model', 'chat', 'asks', 'nobody'].map((w) => `${w} ${count((r) => r.v.where === w && r.v.verdict !== 'right')} of ${count((r) => r.v.where === w)}`).join(', ')}
  questions that were not needed  ${numbers.needless}      wrong guesses that needed one  ${numbers.missed}
  done on this PC                 ${numbers.here}      to the model  ${numbers.model}      to the quick chat  ${numbers.chat}
  outline for the model           ${numbers.outlined} times, ${pc(numbers.outlineRight, model.length)} of all to the model wholly right; of ${long.length} with several parts ${pc(numbers.severalOutlined, long.length)}
  a part left out is noticed      ${pc(numbers.caught, numbers.parts)}      false alarms  ${pc(numbers.falsely, n)}
  tokens on top                   ${numbers.tokensLong.toFixed(0)} for several parts, ${numbers.tokensShort.toFixed(1)} for one, at most ${numbers.tokensMost}
  milliseconds                    ${numbers.msMiddle.toFixed(1)} in the middle, ${numbers.ms95.toFixed(1)} for the slowest twentieth`);
  return numbers;
}

function show({ e, r, v, o, f }) {
  console.log(`\n#${e.id} ${v.verdict.toUpperCase()} (${v.where}, ${r.how?.who || ''}) ${v.why}\n   “${e.say}”${e.before ? `   after: ${e.before.join(' / ')}` : ''}\n   said: ${(r.said || []).map((c) => c.text).join(' | ').slice(0, 200)}${r.log?.length ? `   did: ${r.log.join(', ').slice(0, 200)}` : ''}${r.handed?.length ? `   handed: ${r.handed.map((h) => `${h.to}${h.text === e.say ? '' : ` “${h.text}”`}`).join(' / ')}` : ''}`);
  if (o && !o.right) console.log(`   outline: ${r.line?.text || 'none'}`);
}

/** Several at a time, each in a process of its own. */
async function shared(list) {
  const { fork } = require('node:child_process'), os = require('node:os'), n = Math.min(os.cpus().length, Math.ceil(list.length / 8)) || 1;
  const some = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((resolve, reject) => {
    const child = fork(__filename, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    child.on('message', (rows) => (resolve(rows), child.kill()));
    child.on('exit', () => reject(new Error('a worker stopped')));
    child.send(list.filter((_, k) => k % n === i));
  })));
  const order = new Map(list.map((e, i) => [e.id, i]));
  return some.flat().sort((a, b) => order.get(a.e.id) - order.get(b.e.id));
}

if (require.main === module && process.argv[2] === '--worker') process.on('message', async (list) => {
  const rows = await bench(list);
  process.send(rows.map(({ r, ...x }) => ({ ...x, r: { handed: r.handed, line: r.line, log: r.log, said: r.said, how: { who: r.how?.who } } })));
});
else if (require.main === module) (async () => {
  const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? '' : process.argv[i + 1] || ' '; }, which = process.argv[2] || 'known';
  const files = { known: ['known-a', 'known-b'], later: ['known-c', 'known-d'], held: ['held'], all: ['known-a', 'known-b', 'held'] }[which] || [which], out = {};
  const part = (names) => names.flatMap((f) => { const m = optional(`./meaning/${f}.js`) || []; return m.map((e, i) => ({ ...e, id: `${f.at(-1)}${i}` })); });
  const sets = which === 'all' ? [['Known', part(['known-a', 'known-b'])], ['Unseen', part(['held'])]] : [[which === 'held' ? 'Unseen' : 'Known', part(files)]];
  const only = process.argv.includes('--each') && !/^-/.test(arg('--each').trim()) ? arg('--each').trim() : '';
  for (const [name, list] of sets) {
    const chosen = only ? list.filter((e) => only.split(',').includes(e.id) || e.say.toLowerCase().includes(only.toLowerCase())) : list, rows = await shared(chosen);
    if (process.argv.includes('--each') && name === 'Known') rows.filter((r) => only || r.v.verdict !== 'right').forEach(show);
    if (process.argv.includes('--here') && name === 'Known') rows.filter((r) => (r.v.where !== 'model' && r.v.verdict === 'right') || (r.e.here && r.v.where === 'model')).forEach(show);
    if (process.argv.includes('--outlines') && name === 'Known') rows.filter((r) => r.o && !r.o.right).forEach((r) => console.log(`#${r.e.id} “${r.e.say}”\n   = ${r.e.parts.map((p) => p.what).join(' | ')}${r.e.keep?.length ? `  keep ${r.e.keep.join(' / ')}` : ''}${r.e.off?.length ? `  off ${r.e.off.join(' / ')}` : ''}\n   > ${(r.r.line?.text || 'none').slice(0, 700)}   ${JSON.stringify(r.o)}`));
    if (process.argv.includes('--ends') && name === 'Known') rows.filter((r) => r.f.falsely || r.f.caught < r.f.of).forEach((r) => console.log(`#${r.e.id} “${r.e.say}” ${r.f.falsely ? `FALSELY ${r.f.whole.join(' | ')}` : ''} ${r.f.caught ?? ''}/${r.f.of ?? ''}`));
    out[name] = table(name, rows);
  }
  if (arg('--json')) fs.writeFileSync(path.resolve(arg('--json')), JSON.stringify(out, null, 1));
  process.exit(0);
})();

module.exports = { bench, table, judge, outlined, finishing, hear };
