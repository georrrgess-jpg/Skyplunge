'use strict';
// What the critic costs: tokens and money for each round, by the steps of the pace, against the version before the critic
// (the core of 9.0, where the one who makes a thing judges it as well). Every request that is really built is counted; the
// replies are written by hand and as long as a model's. Nothing is sent anywhere.
//
//   node test/critic-bench.js              the tables
//   node test/critic-bench.js --rounds     and every request
//
// What it takes for granted:
// - $1 for a million tokens in, $0.05 out of the cache, $5 out. Tokens of text by `textTokens`, pictures exactly by their size.
// - The cache holds what stands at the beginning and was there before: brief, wish and earlier rounds of the same page.
// - The model thinks 120 tokens at “low” and none at “none”.
// - Brief and source are as long as those of the picture tool: 2,200 and 1,500 tokens. A change is 220 tokens long.
// - The first version is a 5.5, and each change brings what BETTER says. How good a real model is at it is not known.
require('./own-home');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { textTokens, imageTokens } = require('../src/main/sight');
const { DULL, BOX } = require('./critic-cases');

const ROOT = path.join(__dirname, '..'), BEFORE = '2c679feb', EVERY = process.argv.includes('--rounds');
const BETTER = [5.5, 7, 7.8, 8.4, 8.7, 8.9];
const words = (n, seed = 1) => Array.from({ length: n }, (_, i) => ['box', 'move', 'round', 'light', 'text', 'line', 'fill', 'scale'][(i * 7 + seed) % 8]).join(' ');
const PIXELS = { high: [1280, 960], low: [640, 480] };

/** Counts like the server: whatever opens a request and has been sent before comes out of the cache. */
class Meter {
  constructor() { this.seen = new Set(); this.rows = []; }
  count(input, reply, thinks) {
    let prefix = '', fresh = 0, cached = 0, hit = true, pictures = 0;
    for (const m of input) {
      let n = 4;
      for (const b of m.content) {
        if (b.type === 'input_image') { const [w, h] = PIXELS[b.detail === 'low' ? 'low' : 'high']; n += imageTokens(w, h); pictures += imageTokens(w, h); prefix += `[${b.detail}]`; } else { n += textTokens(b.text || ''); prefix += b.text; }
      }
      hit &&= this.seen.has(prefix);
      this.seen.add(prefix);
      if (hit) cached += n; else fresh += n;
    }
    if (cached < 1024) { fresh += cached; cached = 0; } // it keeps nothing shorter
    const out = textTokens(reply) + (thinks ? 120 : 0), row = { fresh, cached, out, pictures, usd: (fresh + cached * 0.05 + out * 5) / 1e6 };
    this.rows.push(row);
    return row;
  }
  get usd() { return this.rows.reduce((n, r) => n + r.usd, 0); }
}

const KEYS = { picture: ['wish', 'layout', 'type', 'color', 'craft'], text: ['wish', 'thread', 'substance', 'style', 'voice'] };
const verdict = (kind, score) => `points: ${KEYS[kind].map((k, i) => `${k} ${Math.min(10, score + (i % 2 ? -0.5 : 0.5))} (the date sinks into the picture)`).join(', ')}\nscore: ${score}\nwrong: the date: too small to be read from afar > twice as large and white | the band name: lies on the face > move it into the dark at the top | the margins: 12 px left and 40 right > 40 on both sides`;

/** One poster, from the wish to the last version. */
async function poster({ root, plan, rounds }) {
  const critic = require(path.join(root, 'src/main/critic')), { make } = require(path.join(root, 'src/main/craft/maker')), meter = new Meter(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-bench-'));
  const shot = path.join(dir, 'shot.png');
  fs.writeFileSync(shot, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  const source = (n) => `version ${n}\n${words(1500)}`;
  let made = 0, asked = 0, looked = 0;
  const change = () => `\`\`\`change\n<<<<\nversion ${made}\n====\nversion ${made + 1} ${words(200)}\n>>>>\n\`\`\``;
  const reply = (input) => {
    const all = input.map((m) => m.content.map((b) => b.text || '').join(' ')).join(' ');
    if (/outside examiner/.test(all)) { looked++; return `${verdict('picture', BETTER[made - 1])}\nthan before: better\nlost: none\nstrongest: the light on the saxophone`; }
    if (!asked++) return `title: Jazz night\n\`\`\`\n${source(1)}\n\`\`\``;
    const own = plan?.own ? '' : `${verdict('picture', BETTER[made - 1])}\n`;
    return BETTER[made - 1] >= 8.4 && !plan?.own ? `${own}done Your poster for the jazz night is ready.` : `${own}${change()}`;
  };
  const think = async (input, how = {}) => {
    const text = reply(input), row = meter.count(input, text, how.judge || how.first || how.stuck);
    row.who = how.judge || /outside examiner/.test(JSON.stringify(input[0])) ? 'judge' : asked === 1 ? 'maker, first' : 'maker';
    return text;
  };
  const tool = { key: 'poster', name: 'Poster', makes: 'posters', critic: 'picture', brief: words(2200, 3), async make({ source: s, dir: into }) {
    made = Number(/version (\d+)/.exec(s)[1]);
    fs.copyFileSync(shot, path.join(into, 'shot.png'));
    return { files: [{ path: path.join(into, 'shot.png'), what: 'the poster' }], pictures: [path.join(into, 'shot.png')], facts: { size: '1240 x 1754', fonts: 2, contrast: 5.1 }, notes: [] };
  } };
  const got = await make({ tool, request: 'make a poster for a jazz night on Friday at nine in the old harbor hall', dir, rounds, plan, think, critic, craft: { run: async () => {} }, spent: () => meter.usd });
  fs.rmSync(dir, { recursive: true, force: true });
  return { meter, versions: got.versions?.length || got.rounds || made, score: BETTER[made - 1] };
}

/** An essay of 300 words that is read once more. */
async function essay(plan) {
  const { polish } = require('../src/main/critic/writing'), meter = new Meter(), texts = [DULL, BOX, `${BOX} `];
  let n = 0;
  const got = await polish({ request: 'write an essay of 300 words on social media and teenagers', text: DULL, plan, spent: () => meter.usd, think: async (input, how = {}) => {
    const judge = /outside examiner/.test(JSON.stringify(input[0]));
    if (!judge) n++;
    const text = judge ? verdict('text', BETTER[n * 2]) : `${plan.own ? '' : `${verdict('text', 5.5)}\n`}${n === 1 ? `\`\`\`\n${texts[1]}\n\`\`\`` : `\`\`\`change\n<<<<\nIt costs nothing. It can be tried on a Monday and dropped by Friday.\n====\nIt costs a shoebox. It can be tried on a Monday.\n>>>>\n\`\`\``}`;
    meter.count(input, text, how.judge).who = judge ? 'judge' : 'writer';
    return text;
  } });
  return { meter, versions: got.rounds.length };
}

/** A strict verdict on what is in front of them. */
async function opinion() {
  const { judge } = require('../src/main/critic'), meter = new Meter();
  await judge({ kind: 'text', request: 'Social media. What it is for shows in the thing itself.', v: { words: DULL, pictures: [] }, praise: true, most: 6, think: async (input) => { const text = `${verdict('text', 4.5)}\nstrongest: the order is clear`; meter.count(input, text, true).who = 'judge'; return text; } });
  return { meter, versions: 0 };
}

const money = (x) => `$${x.toFixed(4)}`;
function table(title, rows) {
  console.log(`\n${title}\n`);
  console.log('| | requests | versions | in | from the cache | of it pictures | out | cost |\n|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const [name, { meter, versions }] of rows) {
    const sum = (k) => meter.rows.reduce((n, r) => n + r[k], 0);
    console.log(`| ${name} | ${meter.rows.length} | ${versions || '–'} | ${sum('fresh') + sum('cached')} | ${sum('cached')} | ${sum('pictures')} | ${sum('out')} | ${money(meter.usd)} |`);
    if (EVERY) for (const r of meter.rows) console.log(`|   ${r.who} | | | ${r.fresh + r.cached} | ${r.cached} | ${r.pictures} | ${r.out} | ${money(r.usd)} |`);
  }
}

async function main() {
  const { LEVELS } = require('../src/main/critic');
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-before-'));
  let before = false;
  try {
    fs.writeFileSync(path.join(old, 'src.tar'), execFileSync('git', ['archive', BEFORE, 'src/main'], { cwd: ROOT, maxBuffer: 1 << 29 }));
    execFileSync('tar', ['-xf', path.join(old, 'src.tar'), '-C', old]);
    before = true;
  } catch { console.log('(The version before is not in this copy of the repository, so its rows are left out.)'); }
  const rows = [];
  for (const level of ['cheapest', 'balanced', 'best', 'strict']) {
    if (before && level !== 'strict') rows.push([`${level}, before`, await poster({ root: old, rounds: { cheapest: 0, balanced: 1, best: 3 }[level] })]);
    rows.push([`${level}${before ? ', now' : ''}`, await poster({ root: ROOT, plan: LEVELS[level] })]);
  }
  table('A poster', rows);
  table('What is written and judged', [['an essay of 300 words, balanced', await essay(LEVELS.balanced)], ['the same, best', await essay(LEVELS.best)], ['“be a strict critic of this essay”', await opinion()]]);
  fs.rmSync(old, { recursive: true, force: true });
}
if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { poster, essay, opinion };
