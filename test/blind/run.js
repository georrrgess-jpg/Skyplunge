'use strict';
// The blind test: a small model that knows nothing of Bob gets exactly what Bob would send, and its answers go through the real
// maker. No key and no network: the letters lie in a folder, and whoever plays the model answers them there.
//
//   xvfb-run -a npx electron --no-sandbox test/blind/run.js <folder> <id>
//
// <folder>/<id>/wish.json is { tool, wish, then: a follow-up, files: { clips, voice, … } }. Bob's letters are 1.ask.md, 2.ask.md, …
// with the pictures beside them, the answers 1.answer.md, …; what came of it is in over.json. `next.js` hands them over.
// What was learned lies in the folders beside this file and is played again by test/blind.test.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app } = require('electron');

const [root, id] = process.argv.slice(-2), at = path.resolve(root, id), home = path.resolve(root, 'home');
const { Craft } = require('../../src/main/craft');
const { make } = require('../../src/main/craft/maker');
const { laid } = require('../../src/main/craft/ask');
const critic = require('../../src/main/critic');
const { textTokens } = require('../../src/main/sight');

const HOURS = 3 * 3600e3, wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const { tool: key, wish, then, options } = JSON.parse(fs.readFileSync(path.join(at, 'wish.json'), 'utf8'));
const log = { tool: key, wish, then, jobs: [] };
const all = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(path.join(dir, f.name)) : [path.join(dir, f.name)]));
/** As much of ../../src/main/toolkit/found.js as the tools ask for. */
const files = { files: { find: async (name) => all(home).filter((f) => path.basename(f).toLowerCase().includes(String(name).toLowerCase().trim())).map((file) => ({ file, score: 3 })) }, folderFor: async (n) => path.join(home, n), where: { known: () => ({ videos: path.join(home, 'videos'), music: path.join(home, 'music'), documents: path.join(home, 'documents'), downloads: path.join(home, 'downloads'), desktop: path.join(home, 'desktop'), pictures: path.join(home, 'pictures') }) }, find: async () => ({ files: [] }) };
const ctx = { app: { getPath: (n) => (n === 'home' ? home : path.join(home, n)) }, settings: { get: () => undefined }, fetch: async () => { throw new Error('no network'); }, parts: { toolkit: { inside: { found: files } } } };

let n = 0;
async function send(input, job, { judge = false } = {}) {
  n++;
  const from = input.at(-1), pics = [], text = (m) => m.content.map((b) => {
    if (b.type !== 'input_image') return b.text;
    const [, ext, data] = /^data:image\/(\w+);base64,(.*)$/s.exec(b.image_url), file = path.join(at, `${n}-${pics.length + 1}.${ext}`);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    pics.push(file);
    return `[picture: ${file}]`;
  }).join('\n\n');
  // Whoever answers has read the brief and written a whole source itself, so only what is new is handed over; the count is of everything.
  const later = !judge && job.turns.length, changed = /^```change/m.test(job.turns.filter((t) => !t.judge).at(-1)?.answer || '') && input.at(-2)?.role === 'assistant';
  const news = !later ? input.map((m) => `## ${m.role}\n\n${text(m)}`).join('\n\n') : [changed && `## The source as it is now\n\n${text(input.at(-2))}`, `## user\n\n${text(from)}`].filter(Boolean).join('\n\n');
  const tokens = input.reduce((s, m) => s + m.content.reduce((k, b) => k + (b.type === 'input_image' ? 700 : textTokens(b.text || '')), 0), 0);
  fs.writeFileSync(path.join(at, `${n}.ask.tmp`), judge ? `(This one is a question of its own. Forget what you made: judge what you see as a stranger.)\n\n${news}` : news);
  fs.renameSync(path.join(at, `${n}.ask.tmp`), path.join(at, `${n}.ask.md`));
  const file = path.join(at, `${n}.answer.md`), end = Date.now() + HOURS;
  while (!fs.existsSync(file)) { if (Date.now() > end) throw new Error('nobody answered'); await wait(300); }
  await wait(200);
  const answer = fs.readFileSync(file, 'utf8');
  job.turns.push({ judge, in: tokens, out: textTokens(answer), told: judge ? '' : input.at(-1).content.map((b) => b.text || '').join('\n').slice(0, 1200), answer });
  return answer;
}

async function one(craft, tool, request, project) {
  const job = { request, turns: [] }, dir = path.join(at, `job${log.jobs.length + 1}`), signal = new AbortController().signal;
  log.jobs.push(job);
  fs.mkdirSync(dir, { recursive: true });
  try {
    const program = await craft.program(tool), look = { ctx, request, project, given: '', after: [], inputs: [], dir, program, signal, step: () => {}, ask: async () => true, files, hear: null, run: (file, args, how) => craft.run(file, args, { cwd: dir, signal, ...how }) };
    const ready = (await tool.prepare?.(look)) || {}, more = (tool.more || []).filter((m) => m.when.test(request)).map((m) => m.text);
    const made = await make({ tool, request, given: '', ready, project, dir, plan: critic.plan({ pace: 'smart' }), critic, craft, program, signal, ask: async () => true, files, think: (input) => send(laid(input, { more, marks: false }), job), examine: (input) => send(input, job, { judge: true }) });
    Object.assign(job, { ok: true, title: made.title, facts: made.facts, notes: made.notes, tells: made.tells, score: made.score, findings: made.findings, versions: made.versions.length, files: made.files.map((f) => f.path), pictures: made.pictures, source: made.source, options: made.options, said: made.said });
    return { id: '1', title: made.title, source: made.source, options: made.options, brief: request, files: made.files };
  } catch (e) {
    Object.assign(job, { ok: false, why: e.message, ...(e.mend || e.cannot ? {} : { stack: e.stack }) });
    return null;
  } finally { fs.writeFileSync(path.join(at, 'log.json'), JSON.stringify(log, null, 1)); }
}

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const craft = new Craft(), tool = craft.tools.get(key), first = await one(craft, tool, wish, null);
  if (first && then) await one(craft, tool, then, { ...first, options: { ...first.options, ...options } });
  fs.writeFileSync(path.join(at, 'over.json'), JSON.stringify(log.jobs.map(({ ok, why, versions, score, findings }) => ({ ok, why, versions, score, findings }))));
  app.exit(0);
}).catch((e) => { fs.writeFileSync(path.join(at, 'over.json'), JSON.stringify({ broke: e.stack })); app.exit(1); });
