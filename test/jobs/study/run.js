'use strict';
// Real jobs for the study tools: each .txt here is a wish and what a good model (or a poor one) would answer, one answer
// after the other between lines of =====. They go through the real maker, the real programs and the real critic.
//   node test/jobs/study/run.js [name …]     writes everything into out/study and says what was measured
const fs = require('node:fs');
const path = require('node:path');
const { make } = require('../../../src/main/craft/maker');
const { Craft } = require('../../../src/main/craft');
const critic = require('../../../src/main/critic');

const HERE = __dirname, DATA = path.join(HERE, '..', '..', 'fixtures', 'study');
function read(name) {
  const [head, ...replies] = fs.readFileSync(path.join(HERE, `${name}.txt`), 'utf8').split(/^=====$/m).map((s) => s.trim()), of = (k) => new RegExp(`^${k}: (.*)$`, 'm').exec(head)?.[1] || '';
  return { tool: of('tool'), request: of('wish'), rounds: Number(of('rounds') || 1), works: of('works'), replies };
}
const names = () => fs.readdirSync(HERE).filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4));

async function job(name, { dir, asked = [], python = process.env.BOB_TEST_PYTHON || '' }) {
  const { tool: key, request, rounds, works, replies } = read(name), craft = new Craft(), tool = craft.tools.get(key), signal = new AbortController().signal;
  if (works) { const list = require(path.join(DATA, works)); tool.use?.({ forWriting: async () => list }); }
  const ctx = { app: { getPath: (n) => (n === 'documents' ? DATA : path.join(dir, `no-${n}`)) }, settings: { get: (k) => (k === 'craftPlaces' ? { python } : undefined) }, parts: {} };
  fs.mkdirSync(dir, { recursive: true });
  try {
    const ready = (await tool.prepare?.({ ctx, request, project: null, after: [], signal, step() {} })) || {};
    let i = 0;
    const made = await make({ tool, craft, critic, request, dir, rounds, ready, given: ready.given, think: async (input) => { asked.push(input); return replies[i++] ?? 'score: 9\nwrong: nothing\ndone It’s ready.'; } });
    return { made, ready, asked, tool, left: replies.length - i, sure: tool.wants(request) };
  } finally { tool.use?.(null); }
}
module.exports = { job, names, read };

if (require.main === module) (async () => {
  const out = path.join(HERE, '..', '..', '..', 'out', 'study');
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : names()) {
    const dir = path.join(out, name);
    fs.rmSync(dir, { recursive: true, force: true });
    const asked = [], back = () => asked.map((a) => a.at(-1).content[0].text).filter((t) => /^That did not work/.test(t)).forEach((f) => console.log(`  given back: ${f.slice(33, 700).replace(/\n/g, '\n    ')}`));
    try {
      const { made, left, sure } = await job(name, { dir, asked });
      const words = asked.map((a) => JSON.stringify(a.map((m) => m.content.map((c) => c.text || ''))).length);
      console.log(`\n${name}: ${sure ? '' : 'NOT KNOWN AS A WISH; '}${asked.length} turns (${words.join(', ')} letters)${left > 0 ? `, ${left} answers not needed` : ''}, facts ${JSON.stringify(made.facts)}`);
      back();
      made.versions.forEach((v, i) => console.log(`  v${i + 1}: ${v.local.findings.map((f) => `${f.grave ? '!' : '-'} ${f.what}`).join('\n      ') || 'nothing found'}`));
      console.log(`  ${made.files.map((f) => path.relative(out, f.path)).join('\n  ')}${made.tells?.length ? `\n  says: ${made.tells.join(' ')}` : ''}`);
    } catch (e) { console.log(`\n${name}: FAILED ${e.message.slice(0, 1500)}`); back(); }
  }
})();
