'use strict';
// What one job in each of the making tools costs, at the three levels. The real part of Bob leads the conversation (parts/craft.js,
// craft/maker.js, critic/): only the program behind a tool and the model are pretended, and every request that would go out is
// priced by the stand-in server of cost-bench.js, cache included. Nothing is sent anywhere.
//
//   node test/cost-crafts.js              this folder
//   node test/cost-crafts.js FOLDER       another version of Bob, such as a worktree, with the same script
//   … --turns                             every request, --json for other programs
//
// What it takes for granted: how long a source is (LONG, counted from the examples in this project for designs and circuits, guessed for the others), how
// large the pictures of a tool are, that the maker mends once what it finds wrong itself with a change of 220 tokens, that a judge
// is content at the second look, and 120 tokens of thinking at “low”. Two jobs with the same tool run after each other, as the
// first one pays for putting the brief into the cache, and the table has both. What a real model does may be more or less.
const path = require('node:path');
const ROOT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
require(path.join(ROOT, 'test/own-home'));
const fs = require('node:fs');
const { Server, textTokens } = require('./cost-bench');
const { bob } = require(path.join(ROOT, 'test/crew-rig'));
const { Craft, TOOLS } = require(path.join(ROOT, 'src/main/craft'));

/** key: [two wishes, tokens of the source, pictures, letters of `words`, tokens of `given`] */
const JOBS = {
  picture: [['make a poster for our jazz night on friday the 13th at the blue door', 'design a logo for my bakery called crumb'], 500, [[990, 1400]]],
  photo: [['brighten my photo beach.jpg and crop it square', 'make sunset.jpg warmer and sharper'], 260, [[1600, 800]]],
  blender: [['make a low poly fox in blender', 'model a wooden stool in blender'], 1800, [[1200, 1200]]],
  shape: [['design a phone stand i can 3d print', 'make a box with a lid for my dice to print'], 500, [[1400, 900]]],
  circuit: [['make a circuit with an arduino that blinks an led', 'wire up a temperature sensor with an lcd on an arduino'], 350, [[1500, 1000], [1400, 900]]],
  program: [['make me a website for my dog walking business', 'write a snake game'], 3500, [[1280, 1000]], 900],
  slides: [['make a presentation about volcanoes for school', 'make slides about our sales in march'], 1500, [[1400, 1100]], 3500],
  document: [['write my cv', 'make a two page report about cycling in our town'], 1100, [[1240, 1754], [1240, 1754]], 1800],
  music: [['make me a lo-fi beat', 'compose a calm piano piece'], 900, [[1400, 800]]],
  audio: [['clean up my recording interview.wav', 'cut the pauses out of podcast.mp3'], 260, [[1400, 700]], 0, 700],
  film: [['cut my holiday clips to a one minute film', 'make a short trailer out of my clips'], 900, [[1400, 1000]], 0, 1500],
  cards: [['make flashcards about the french revolution', 'make anki cards for the periodic table'], 1500, [], 5000],
  latex: [['write a latex paper about pendulums', 'make a latex handout on quadratic equations'], 2600, [[1000, 1400], [1000, 1400]]],
  notebook: [['make a notebook that plots my sales.csv', 'write a jupyter notebook that fits a line to data.csv'], 1300, [[1300, 1000]], 1500, 400],
};
// What is measured is not the pretended thing's fault.
const { MEASURES } = require(path.join(ROOT, 'src/main/critic'));
for (const t of TOOLS.values()) if (MEASURES.get(t.critic)) MEASURES.set(t.critic, { ...MEASURES.get(t.critic), measure: () => [] });
const LEVEL = { Cheapest: 'saver', Balanced: 'smart', Best: 'best' };
const CHANGE = 220; // tokens
const SMART = 'gpt-6.1-terra';
const FIRST = 0.9, EACH = 1 / 110; // seconds until a reply begins, and for each token of it: as in made-world.js, not measured
const seconds = (bills) => bills.reduce((n, x) => n + FIRST + x.out * EACH, 0);
const WORDS = 'the box sits on a wide base with round corners and three even steps so that light falls along its left side while'.split(' ');
const prose = (n, at = 0) => { let s = ''; for (let i = at; textTokens(s) < n; i += 20) s += `${Array.from({ length: 20 }, (_, k) => WORDS[(i + k * 7) % WORDS.length]).join(' ')} ${i}\n`; return s; };

/** Enough of a PNG for whoever only asks how large it is. */
const png = (w, h, n) => { const b = Buffer.alloc(64); b.write('\x89PNG\r\n\x1a\n', 'latin1'); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b.writeUInt32BE(n, 40); return b; };
const sizeOf = (url) => { const b = Buffer.from(url.split(',')[1], 'base64'); return [b.readUInt32BE(16), b.readUInt32BE(20), b.readUInt32BE(40)]; };
const image = (b) => ({ getSize: () => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) }), resize({ width, height }) { const s = this.getSize(), k = (width || height) / (width ? s.width : s.height); return image(png(Math.round(s.width * k), Math.round(s.height * k), b.readUInt32BE(40))); }, toJPEG: () => b });
const nativeImage = { createFromDataURL: (u) => image(Buffer.from(u.split(',')[1], 'base64')), createFromPath: (f) => image(fs.readFileSync(f)) };

/** What the model would write. */
function writes(body, long, seen) {
  const all = body.input.map((m) => (m.content || []).map((c) => c.text || '').join('\n')), last = all.at(-1);
  const names = [...(/“points: ([^”]+)”/.exec(last)?.[1] || /^points: (.+)$/m.exec(all[0])?.[1] || '').matchAll(/([A-Za-z][\w -]*?) (?:N|\d)/g)].map((m) => m[1].trim());
  const points = (n) => (names.length ? `points: ${names.map((x) => `${x} ${n}`).join(', ')}` : `score: ${n}`), wrong = 'wrong: the left edge: the corners are too hard for the soft look > round them more | the base: a little thin for its height > one third thicker';
  const change = () => `\`\`\`change\n<<<<\nfirst line ${seen.n}\n====\nfirst line ${++seen.n}\n${prose(CHANGE, seen.n)}>>>>\n\`\`\``;
  // A judge gives a reason with each number, or only with the low ones where that is all it is asked for.
  const why = (line, n) => (/only|under 8, in brackets/.test(/^points: .+$/m.exec(all[0])?.[0] || '') && n >= 8 ? line : line.replace(/ (\d[\d.]*)/g, ' $1 (too plain where it matters most)'));
  if (!/You are Bob's expert for/.test(all[0])) return `${why(points(++seen.judged > 1 || /than before:/.test(all[0]) ? 8.5 : 6.5), seen.judged > 1 || /than before:/.test(all[0]) ? 8.5 : 6.5)}\n${seen.judged > 1 ? 'wrong: nothing' : wrong}\nthan before: now\nlost: none\nstrongest: the calm outline`;
  if (/The examiner gives it/.test(last)) return change();
  if (/It ran\./.test(last)) return `${points(6.5)}\n${wrong}\n${change()}`;
  seen.n = 1;
  return `title: The first try\n\`\`\`\nfirst line 1\n${prose(long, 3)}\`\`\``;
}

async function job(key, level) {
  const after = [], b = await bob({ after: (f) => after.push(f) }), { ctx } = b, [wishes, long, sizes, words = 0, given = 0] = JOBS[key], real = TOOLS.get(key);
  const values = { pace: LEVEL[level], approval: 'never', budget: 100 }, { get } = ctx.settings;
  Object.assign(ctx.settings, { get: (k) => (k in values ? values[k] : get(k)), set: (p) => Object.assign(values, p) });
  ctx.electron = { ...ctx.electron, nativeImage };
  const tool = Object.assign(Object.create(real), {
    find: null, asks: '', check: () => [], finish: null, wants: () => true, prepare: async () => (given ? { given: prose(given, 9) } : {}), warm: null,
    async make({ dir }) {
      const file = path.join(dir, 'thing.txt');
      fs.writeFileSync(file, 'x');
      return { files: [{ path: file, what: 'the thing' }], pictures: sizes.map(([w, h], i) => { const f = path.join(dir, `look-${i}.png`); fs.writeFileSync(f, png(w, h, Math.random() * 1e9)); return f; }), facts: { parts: 12, size: '40 x 30' }, notes: [], ...(words && { words: prose(words / 5, 2) }) };
    },
  });
  ctx.craft = new Craft({ tools: new Map([[key, tool]]), finder: { where: async () => ({ file: 'x' }) } });
  await ctx.craft.look();
  ctx.parts.critic = require(path.join(ROOT, 'src/main/parts/critic'))(ctx);
  ctx.parts.craft = require(path.join(ROOT, 'src/main/parts/craft'))(ctx);
  const server = new Server(), seen = { n: 0, judged: 0 }, out = [];
  b.agent.socket.create = async (body, { onDelta }) => {
    if (process.argv.includes(`--show=${key}`)) console.log(`\n######## ${level}\n${body.input.map((i) => `[${i.role || i.type}] ${(i.content || []).map((c) => c.text || `<picture ${sizeOf(c.image_url)}>`).join('\n~~\n')}`).join('\n')}`);
    const text = writes(body, long, seen);
    const input = body.input.map((i) => ({ ...i, ...(Array.isArray(i.content) && { content: i.content.map((c) => (c.image_url ? { ...c, image_url: `img:${sizeOf(c.image_url).join(':')}` } : c)) }) }));
    const r = server.answer({ ...body, model: body.model || SMART, input }, text);
    server.bills.at(-1).images = input.flatMap((i) => i.content || []).filter((c) => c.image_url).length;
    server.bills.at(-1).what = /You are Bob's expert/.test(input[0].content[0].text) ? 'maker' : 'judge';
    onDelta('text', text);
    return { ...r, output: [{ type: 'message', content: [{ text }] }] };
  };
  for (const wish of wishes) {
    seen.n = seen.judged = 0;
    const from = server.bills.length, j = ctx.parts.craft.start(key, wish);
    await Promise.race([j.over, new Promise((_, no) => { setTimeout(() => no(new Error(`${key}: it did not come to an end`)), 15e3).unref(); })]);
    out.push(server.bills.slice(from));
  }
  after.reverse().forEach((f) => { try { f(); } catch { /* its folder is a temporary one */ } });
  return out;
}

const sum = (bills, k) => bills.reduce((n, x) => n + (x[k] || 0), 0);
async function main() {
  const rows = [], { error, log } = console;
  if (!process.argv.includes('--errors')) console.error = () => {};
  for (const key of Object.keys(JOBS)) for (const level of Object.keys(LEVEL)) {
    const [first, next] = await job(key, level).catch((e) => { error(key, level, e.stack); return [[], []]; });
    rows.push({ key, level, requests: first.length, in: sum(first, 'total'), cached: sum(first, 'cached'), out: sum(first, 'out'), pictures: sum(first, 'images'), pixels: sum(first, 'pictures'), usd: sum(first, 'usd'), next: sum(next, 'usd'), seconds: seconds(first), nextRequests: next.length, bills: first });
  }
  if (process.argv.includes('--json')) return log(JSON.stringify(rows.map(({ bills, ...r }) => r)));
  const cents = (x) => (x * 100).toFixed(2);
  log('tool       level     requests   tokens in  of these cached    out  pictures (tokens)   first job ¢   next job ¢   model seconds');
  for (const r of rows) {
    log(`${r.key.padEnd(10)} ${r.level.padEnd(9)} ${String(r.requests).padStart(7)} ${String(r.in).padStart(11)} ${String(r.cached).padStart(16)} ${String(r.out).padStart(6)} ${String(r.pictures).padStart(5)} (${String(r.pixels).padStart(5)}) ${cents(r.usd).padStart(16)} ${cents(r.next).padStart(12)} ${r.seconds.toFixed(0).padStart(13)}`);
    if (process.argv.includes('--turns')) for (const x of r.bills) log(`     ${x.what} ${x.model} in ${x.total} (read ${x.cached}, kept ${x.written}, plain ${x.fresh}, pictures ${x.pictures}) out ${x.out}  ${cents(x.usd)}¢`);
  }
  for (const level of Object.keys(LEVEL)) { const of = rows.filter((r) => r.level === level); log(`${level}: all 13 ${cents(sum(of, 'usd'))}¢, the next time ${cents(sum(of, 'next'))}¢, ${sum(of, 'in')} tokens in, ${sum(of, 'out')} out`); }
}
if (require.main === module) main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
