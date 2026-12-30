'use strict';
// The critic: he is asked for points and not for praise, reads what models really write, stops when it is good enough or no
// longer gets better, and always hands over the best. Two dozen made-up things in ./critic-cases.js go all the way through.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const critic = require('../src/main/critic');
const { make } = require('../src/main/craft/maker');
const verdict = require('../src/main/critic/verdict');
const { KINDS, pointsOf, kindOf } = require('../src/main/critic/rubrics');
const { Course, LEVELS } = require('../src/main/critic/course');
const { invented, worthwhile } = require('../src/main/critic/writing');
const { CASES, play, say, BOX } = require('./critic-cases');

const about = pointsOf('model');

test('each kind has four to six points that say what a 3, a 6 and a 9 look like', () => {
  for (const [kind, points] of Object.entries(KINDS)) {
    assert.ok(points.length >= 4 && points.length <= 6, kind);
    for (const p of pointsOf(kind)) for (const k of ['key', 'is', 'three', 'six', 'nine']) assert.ok(typeof p[k] === 'string' && p[k].length > 1, `${kind}: ${p.key} has no ${k}`);
    assert.equal(new Set(points.map((p) => p[0])).size, points.length);
    assert.ok(pointsOf(kind).every((p) => /^[a-z]+$/.test(p.key) && p.weight >= 1 && p.weight <= 3));
  }
  assert.deepEqual([kindOf('essay'), kindOf('beat'), kindOf('deck'), kindOf('nobody')], ['text', 'music', 'slides', 'any']);
});

test('a verdict is read as models write it', () => {
  for (const form of [0, 1, 2]) {
    const v = verdict.read(say('model', [8, 6, 5, 7, 7], ['ears: too small > a third longer', 'fur: one flat color > white chest'], { form, than: 'better', best: 'the look in its eyes' }), { about });
    assert.deepEqual(v.points.map((p) => p.score), [8, 6, 5, 7, 7], `form ${form}`);
    assert.deepEqual(v.findings.map((f) => [f.place, f.what, f.fix]), [['ears', 'too small', 'a third longer'], ['fur', 'one flat color', 'white chest']]);
    assert.deepEqual([v.better, v.lost.length], ['now', 0]);
    assert.ok(v.score > 6 && v.score < 7, String(v.score));
  }
  assert.equal(verdict.read('score: 7.5\nwrong: nothing', { about }).score, 7.5, 'one number is enough');
  assert.deepEqual(verdict.read('score: 7\nwrong: hand: a bare ball > fingers\nchange\n<<<<\nball(1)\n====\nball(2)\n>>>>', { about }).findings.map((f) => f.place), ['hand'], 'a change without its fence is no finding');
  assert.equal(verdict.read('points: wish 9, shape 3, detail 9, surface 9, light 9', { about }).score, 6, 'a point that fails holds down the whole');
  assert.equal(verdict.read('Lovely! I would not change a thing.', { about }), null);
  assert.equal(verdict.read('', { about }), null);
  assert.equal(verdict.read(say('model', [9, 9, 9, 9, 9], []), { about, local: { findings: [{ grave: true }] } }).score, 7, 'nobody gets a 9 with a measured fault');
  assert.deepEqual(verdict.read('points: wish 6, shape 6, detail 6\nwrong: nothing', { about }).findings, []);
});

test('whatever form it takes, a verdict is a verdict', () => {
  const poster = pointsOf('picture'), is = [7, 6, 5, 8, 7];
  for (const [form, reply] of Object.entries({
    table: '| Point | Score | Why |\n|---|---|---|\n| wish | 7 | all there |\n| layout | 6 | left heavy |\n| type | 5 | too thin |\n| color | 8 | calm |\n| craft | 7 | clean |\n\nWrong:\n- date: too small > twice the size',
    'line by line': 'wish: 7 (all there)\nlayout: 6\ntype: 5 – thin\ncolor: 8\ncraft: 7\n\nwrong: date: too small > twice the size',
    list: 'points:\nwish 7 (all there)\nlayout 6 (the eye finds 3 things)\ntype 5 (thin)\ncolor 8\ncraft 7\nwrong:\n1. The date: too small. Make it twice the size.',
    json: '{"points":{"wish":7,"layout":{"score":6,"why":"left heavy"},"type":5,"color":8,"craft":7},"wrong":[{"place":"date","what":"too small","fix":"twice the size"}]}',
    names: '**Points**: As asked 7/10 (ok), Layout 6/10 (ok), Lettering 5/10, Colour 8/10, Finish 7/10\n**Wrong**: Date: too small → twice the size',
    block: '```\npoints: wish 7 (a), layout 6 (b), type 5 (c), color 8 (d), craft 7 (e)\nwrong: date: too small > twice the size\n```',
    'a hundred': 'points: wish 70, layout 60, type 50, color 80, craft 70\nwrong: date: too small > twice the size',
    ranges: 'points: wish 7-8 (a), layout 6 (b), type 5–6 (c), color 8 (d), craft 7 (e)\nwrong: date: too small > twice the size',
    'a kind word first': 'What a night this must be! points: wish 7 (a), layout 6 (b), type 5 (c), color 8 (d), craft 7 (e)\nwrong: date: too small > twice the size',
  })) {
    const v = verdict.read(reply, { about: poster });
    assert.deepEqual(v?.points.map((p) => p.score), is, form);
    assert.equal(v.findings.length, 1, form);
    assert.match(`${v.findings[0].place} / ${v.findings[0].what} / ${v.findings[0].fix}`, /^(?:the )?date \/ too small \/ (?:make it )?twice the size$/i, form);
  }
  assert.deepEqual(verdict.read('points: wish 12, layout 6, type 5, color 8, craft 7\nwrong: none', { about: poster }).points[0].score, 10);
  // Numbers in a talk about it, or in the source, are no verdict.
  for (const reply of ['I made the layout 6 columns wide and the type 12 points.', '```\nlayout: 6\ntype: 5\nwish: 7\ncolor: 8\n```', 'The layout 7 of 10 people like has a wish 3 times.', '```json\n{"score": 3, "points": \n```', '```\nconst game = {\n  score: 3,\n  wrong: 0,\n};\n```']) assert.equal(verdict.read(reply, { about: poster }), null, reply);
});

test('the judge sees the wish, the picture and the figures, and not who made it', () => {
  const { input } = verdict.question({ kind: 'model', request: 'a fox', v: { pictures: ['data:image/png;base64,AA=='], facts: { triangles: 1200 }, local: { findings: [{ what: 'two parts float', fix: 'join them', grave: true }] } }, before: { pictures: ['data:image/png;base64,BB=='], points: [{ key: 'shape', score: 5 }] }, taste: '- “too dark”' });
  const all = JSON.stringify(input);
  for (const re of [/a fox/, /triangles 1200/, /two parts float/, /too dark/, /shape 5/, /than before/]) assert.match(all, re);
  assert.doesNotMatch(all, /\bBob\b|specialist|assistant/i);
  assert.deepEqual(input[1].content.filter((c) => c.type === 'input_image').map((c) => c.detail), ['high', 'low'], 'the one before is only there to be compared with');
  assert.equal(verdict.question({ kind: 'model', request: 'a fox', v: { pictures: [] } }), null);
});

test('how far he goes is up to them', () => {
  assert.deepEqual([['auto', 'saver'], ['auto', 'smart'], ['auto', 'best'], ['strict', 'smart'], ['off', 'best']].map(([setting, pace]) => critic.plan({ setting, pace }).rounds), [0, 1, 3, 4, 0]);
  assert.equal(critic.plan({ setting: 'strict', pace: 'best', fast: true }).rounds, 0, '“just quick” is for this one, whatever the setting');
  assert.deepEqual([critic.plan({ pace: 'smart' }).own, critic.plan({ pace: 'best' }).own], [false, true]);
  assert.deepEqual(critic.ROUNDS, { cheapest: 0, balanced: 1, best: 3 });
});

test('it ends when it is good, when it is stuck, and when they want it now', () => {
  const v = (score, more = {}) => ({ local: { findings: [], score: 10 }, score: null, ...more, give: { score, points: [], findings: [] } });
  const run = (scores, plan = LEVELS.strict, o) => { const c = new Course(plan, o); for (const s of scores) { const x = c.add(v(s)); c.judged(x, x.give); if (c.over()) break; c.sent++; } return c; };
  assert.deepEqual([run([9.2]).why, run([5, 6, 7, 8, 8.4, 8.8]).why, run([6, 6.1, 6.2, 6]).why], ['enough', 'rounds', 'stuck']);
  assert.equal(run([6, 6.1, 6.2, 6]).versions.length, 3);
  assert.equal(run([6, 5, 4]).best.n, 1);
  assert.equal(run([3], LEVELS.best, { hurry: () => true }).why, 'hurry');
});

for (const c of CASES) test(`${c.kind}, ${c.level}: ${c.name}`, async () => {
  const { got, calls, usd } = await play(c), n = got.versions.length, plan = LEVELS[c.level];
  assert.ok(n <= c.versions, `${n} versions`);
  assert.ok(n <= plan.rounds + 2 && calls.length <= (plan.rounds + 2) * 2 + 1, `${calls.length} requests`);
  assert.ok(usd <= plan.usd * 1.05 + (c.dear || 0), `$${usd.toFixed(4)}`);
  if (c.best) assert.ok(got.n === c.best || (c.orLater && got.n > c.best) || (c.orEarlier && got.n < c.best), `version ${got.n} was kept`);
  if (c.why) assert.equal(got.why, c.why);
  if (c.back) assert.notEqual(got.n, c.back);
  for (const [i, most] of Object.entries(c.most || {})) assert.ok(got.versions[i - 1].score <= most, `${got.versions[i - 1].score}`);
  for (const [i, least] of Object.entries(c.least || {})) assert.ok(got.versions[i - 1].score >= least, `${got.versions[i - 1].score}`);
  if (c.same) assert.equal(got.text, c.text);
  if (c.has) assert.match(got.text, c.has);
  if (c.hasNot) assert.doesNotMatch(got.text, c.hasNot);
  if (c.refused) assert.match(got.refused.join(), c.refused);
  // Whatever happened, no version that was seen was better than the one that they get.
  const seen = got.versions.filter((v) => v.score !== null && !v.local.findings.some((f) => f.grave));
  if (got.score !== null && got.score !== undefined) assert.ok(got.score >= Math.max(...seen.map((v) => v.score)) - 0.4, 'the best one stays');
  assert.equal((got.looks || got.rounds).length, n);
});

test('a version that is worse is said to be, and the next one goes on from the better', async () => {
  const c = CASES.find((x) => /low end/.test(x.name)), { calls } = await play(c), maker = calls.filter((x) => x.who === 'maker');
  const told = JSON.stringify(maker[2].input);
  assert.match(told, /made it worse/);
  assert.match(told, /mix from 8 to 3/);
  assert.match(told, /beat 1/);
  assert.doesNotMatch(told, /with a sub/, 'what spoiled it is not in the source any more');
});

test('the maker who judges itself has to give points before it may say done', () => {
  const words = critic.rubric('slides', 'six slides on tides');
  assert.ok(words.indexOf('First write “points:') < words.indexOf('`done` only when'));
  assert.match(words, /3: .* 6: .* 9: /);
  assert.ok(words.length < 2600, `${words.length} letters go along with each round`);
});

test('what a thing is judged by stands with the brief, word for word the same each time, and is not sent again with each look', async (t) => {
  const seen = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-judged-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const tool = { key: 'x', name: 'X', brief: 'Write.', critic: 'music', words: true, async make({ dir: d, source }) { const f = path.join(d, 'a.txt'); fs.writeFileSync(f, 'x'); return { files: [{ path: f }], pictures: [], words: `it says ${source}`, facts: {} }; } };
  const run = (request, plan, more = {}) => { let n = 0; const of = []; seen.push(of); return make({ tool: { ...tool, ...more }, request, dir: fs.mkdtempSync(path.join(dir, 'r')), plan, critic, craft: {}, think: async (input) => { of.push(JSON.parse(JSON.stringify(input))); return n++ ? 'score: 9\nwrong: nothing\ndone Ready.' : '```\none\n```'; }, examine: async () => 'score: 9\nwrong: nothing' }); };
  await run('a waltz', critic.LEVELS.balanced);
  await run('a march in C', critic.LEVELS.balanced);
  await run('a tango', critic.LEVELS.cheapest);
  await run('a polka', critic.LEVELS.balanced, { words: 'judge' });
  const head = (i) => seen[i][0][0].content[0].text, look = (i) => JSON.stringify(seen[i][1]?.at(-1) || '');
  assert.equal(head(0), head(1));
  assert.ok(head(0).includes(critic.scaleOf('music')) && !head(2).includes('The points:'), 'only who judges itself needs it');
  assert.match(look(0), /given at the start.*First write/s);
  assert.doesNotMatch(look(0), /The points:/);
  assert.match(look(0), /it says one/);
  assert.doesNotMatch(look(3), /it says one/);
});

test('nobody is asked to judge a sound by its picture: what is measured of the change decides', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-heard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const go = async (glance) => {
    let asked = 0, n = 0;
    const tool = { key: 'x', name: 'X', brief: 'Write.', critic: 'nothing', glance, async make({ dir: d }) { const f = path.join(d, 'a.png'); fs.writeFileSync(f, PNG); return { files: [{ path: f }], pictures: [f], facts: {} }; } };
    const got = await make({ tool, request: 'a beat', dir: fs.mkdtempSync(path.join(dir, 'g')), plan: critic.LEVELS.balanced, critic, craft: {}, think: async () => (n++ ? 'score: 6\nwrong: the start: too thin > double it\n```change\n<<<<\none\n====\ntwo\n>>>>\n```' : '```\none\n```'), examine: async () => (asked++, 'score: 7\nwrong: nothing\nthan before: better') });
    return [asked, got.source, got.looks.map((l) => l.score)];
  };
  assert.deepEqual(await go(false), [0, 'two', [6, null]]);
  assert.deepEqual((await go(undefined)).slice(0, 2), [1, 'two']);
});

test('the last look at two versions side by side is a short one', () => {
  const v = { words: 'a', facts: {}, local: { findings: [] } }, whole = 'Listen from a stranger’s seat. '.repeat(20), ask = (o) => JSON.stringify(verdict.question({ kind: 'music', request: 'x', v, own: { rubric: whole }, ...o }).input);
  const short = ask({ small: true, before: { ...v, points: [] } });
  assert.match(short, /than before.*lost/s);
  assert.doesNotMatch(short, /Also look at/);
  assert.match(ask({ small: true }), /Also look at/, 'one that is looked at alone is looked at thoroughly');
  assert.ok(short.length < ask({}).length * 0.85);
});

test('what a text did not say before does not come in', () => {
  assert.equal(invented('He came at 9.', BOX, ''), '');
  assert.match(invented('It fell by 14 percent.', BOX), /14/);
  assert.equal(invented('It fell by 14 percent.', BOX, 'say that it fell by 14 percent'), '');
  assert.match(invented('See https://example.com/a', BOX), /link/);
  assert.match(invented('“We have never seen this before,” she said.', BOX), /quotation/);
  assert.match(invented('This is known (Miller & Hope).', BOX), /source/);
});

test('only longer writing gets a second look', () => {
  assert.ok(worthwhile('write an essay about phones', BOX));
  assert.ok(!worthwhile('write an essay about phones', BOX.slice(0, 900)), 'too short');
  assert.ok(!worthwhile('find out which phone is best', BOX), 'no writing');
  assert.ok(!worthwhile('translate this letter', BOX), 'the words of somebody else');
  assert.ok(!worthwhile('write an essay about phones', `${BOX}\n\n\`\`\`\ncode\n\`\`\``));
});
