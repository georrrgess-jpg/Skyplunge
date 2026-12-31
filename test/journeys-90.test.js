'use strict';
// Eight ways of a user through 9.0, from the first word to the finished thing: what Bob says and how often, what it costs, what
// lies in the folder afterwards. His session, jobs, tools, critic and shelf are the real ones, see ./journeys-rig.js. The
// model is a stand-in whose first source has a slip and whose first picture could be better.
const { journey, stage, maker, sleep } = require('./journeys-rig');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { TOOLS } = require('../src/main/craft');
const { encode } = require('../src/main/craft/picture/png');
const { GOOD } = require('./circuit-examples');

test.after(() => stage.close());
const at = (...p) => path.join(__dirname, ...p), read = (...p) => fs.readFileSync(at(...p), 'utf8').trim();
const PICTURE = encode({ w: 320, h: 240, data: Buffer.alloc(320 * 240 * 4, 200) });

/** A tool that needs a program which is not here, or half a minute: all of it is real but the making. */
function quick(key, files) {
  const real = TOOLS.get(key), tool = Object.create(real), own = ['key', 'name', 'brief', 'critic', 'makes', 'wants', 'follows'];
  for (const k of own) if (real[k] !== undefined) tool[k] = typeof real[k] === 'function' ? real[k].bind(real) : real[k];
  return Object.assign(tool, { find: null, prepare: null, finish: null, placed: null, warm: null, check: () => [], async make({ source, dir }) {
    if (/broken/.test(source)) throw Object.assign(new Error('line 3: name "broken" is not defined'), { mend: true });
    await sleep(100);
    const put = (n, d) => (fs.writeFileSync(path.join(dir, n), d), path.join(dir, n));
    return { files: files.map((n) => ({ path: put(n, `${n}\n${source}`), what: 'the thing itself' })), pictures: [put('look.png', PICTURE)], facts: {}, notes: [] };
  } });
}
const blender = () => quick('blender', ['Fox.blend', 'Fox.glb']), beat = () => quick('music', ['Beat.wav', 'Beat.mid']);
const FOX = { title: 'Low-poly fox', source: 'a = 1\nmesh = fox1\nb = 2', slip: ['fox1', 'broken fox1'], better: ['fox1', 'fox2', 'ears: too small > larger'], done: 'A small fox on a stump.' };
const BOX = 'w = 80;\nd = 50;\nh = 30;\nwall = 2;\npart("box") shell([w, d, h], r = 4, wall = wall);\npart("lid") translate([w + 20, 0, 0]) lid([w, d, h], r = 4, on = false);';
const box = (more) => ({ tool: 'shape', make: maker({ title: 'Small box', source: BOX, better: ['wall = 2;', 'wall = 2.4;', 'walls: thin > 2.4 mm'], done: 'A small box with a lid.', ...more }) });
const essay = (about, ms) => ({ re: /essay/i, ms, reply: `The essay about ${about} is ready.\n\n# About ${about}\n\n${`There is more to say about ${about} than most people think, and it begins early.\n\n`.repeat(8)}` });
const yes = (b) => b.talk.on('approval', (a) => a && setTimeout(() => (b.note('user', '(presses yes)'), b.agent.answer(true)), 50));
const count = (b, re) => b.said().filter((s) => re.test(s)).length;
/** What he was asked for as this tool, the first time or the last. */
const given = (b, tool, n = 0) => b.asked.filter((a) => a.what === tool).at(n).all.join('\n');

test('a student: slides about the essay that is being written, and cards from both', { timeout: 90000, skip: !stage.there && 'no browser' }, async (t) => {
  const b = await journey(t);
  b.answers.push({ tool: 'slides', make: maker({ title: 'Why do volcanoes erupt?', source: read('decks', 'volcanoes.deck'), done: 'Slides on volcanoes.' }) });
  b.script.push({ text: 'done The essay is in your Google Doc, with three sources.', ms: 3000 });
  const wish = 'write an essay about why volcanoes erupt with three sources, in Google Docs', run = b.talk.submit(wish);
  await b.until(() => b.agent.running);
  assert.equal(await b.tell('meanwhile make slides about it'), 'Sure, I’ll do that alongside.');
  await run;
  await b.over();
  assert.match(given(b, 'slides'), /Asked for: Make slides about it[^]*He is doing this meanwhile[^]*why volcanoes erupt with three sources/, 'the slides know what “it” is');
  assert.equal(count(b, /The essay is in your Google Doc/), 1);
  assert.equal(count(b, /is ready/), 1, 'the slides are told once');
  assert.ok(b.files().some((f) => /Why do volcanoes erupt\.pptx/.test(f)));
  await b.tell('make flash cards from both');
  assert.match(JSON.stringify(b.requests.at(-1).input), /make flash cards from both/, 'one lies in the browser: that is for the one who sees the screen');
});

test('an essay, a fox in Blender and a beat at the same time, with a change by voice, and the render in the essay', { timeout: 90000 }, async (t) => {
  const b = await journey(t, { fake: { blender: blender(), music: beat() }, settings: { craftOk: ['blender'] } });
  b.answers.push({ tool: 'blender', make: maker({ ...FOX, ms: 700 }) }, { tool: 'music', make: maker({ title: 'Calm beat', source: 'tempo 80\nkeys', done: 'A calm beat.' }) }, essay('foxes', 2500));
  assert.match(await b.tell('write an essay about foxes, build a low-poly fox in Blender and make a lo-fi beat'), /^All three at once, with Blender/);
  await sleep(300);
  assert.equal(await b.tell('make the fox’s tail bigger'), 'Okay, I’ll work that into “Low-poly fox”.', 'the fox’s tail is a part of the fox');
  const far = await b.tell('how far are you?');
  for (const name of ['Essay about foxes', 'Low-poly fox']) assert.equal(far.split(name).length, 2, `${name} once: ${far}`);
  assert.match(await b.tell('put the render into the essay when it’s ready'), /^Sure, I’ll do that/);
  const before = b.said().length;
  await b.over();
  const told = b.said().slice(before);
  assert.equal(told.length, 1, `one summary, no chatter: ${told}`);
  assert.match(told[0], /ready.*“Low-poly fox” is there, too\.$/);
  assert.match(b.asked.filter((a) => a.what === 'blender').map((a) => a.last || a.all.at(-1)).join('\n'), /tail bigger/i);
  assert.ok(b.files().some((f) => /\.docx /.test(f)) && b.files().some((f) => /Fox\.blend /.test(f)) && b.files().some((f) => /Beat\.wav /.test(f)), b.files().join());
  assert.ok(b.usd() < 0.04, b.usd());
});

test('the usual way: the essay is an answer and is told with its question, the fox and the beat end without a word, and he knows of them', { timeout: 90000 }, async (t) => {
  const b = await journey(t, { fake: { blender: blender(), music: beat() }, settings: { craftOk: ['blender'], ends: 'answers' } });
  b.answers.push({ tool: 'blender', make: maker(FOX) }, { tool: 'music', make: maker({ title: 'Calm beat', source: 'tempo 80\nkeys', done: 'A calm beat.' }) }, essay('foxes', 300));
  assert.match(await b.tell('write an essay about foxes, build a low-poly fox in Blender and make a lo-fi beat'), /^All three at once, with Blender/);
  const before = b.said().length;
  await b.over();
  assert.deepEqual(b.said().slice(before), ['The essay about foxes is ready. Should I save it as a Word document?']);
  assert.ok(b.files().some((f) => /Fox\.blend /.test(f)) && b.files().some((f) => /Beat\.wav /.test(f)), b.files().join());
  assert.match(b.agent.history.map((m) => m.text).join('\n'), /Not said aloud[^]*Low-poly fox/);
});

test('a box with a lid, a circuit for it, a taller box, and both into Tinkercad', { timeout: 90000 }, async (t) => {
  const b = await journey(t);
  b.answers.push({ tool: 'shape', re: /taller/i, make: maker({ first: ['h = 30;', 'h = 35;'], source: BOX.replace('wall = 2;', 'wall = 2.4;') }) });
  b.answers.push(box({ slip: ['part("lid")', 'prt("lid")'] }));
  b.answers.push({ tool: 'circuit', make: maker({ title: 'Blinking light', source: GOOD['Blinking LED'], slip: ['r1.2 led1.A', 'r1.2 led1.X'], done: 'A blinking light.' }) });
  await b.tell('Make a box with a lid for the 3D printer, 80 by 50 by 30 mm, for an Arduino Uno');
  await b.over();
  const [thing] = b.craft.list();
  assert.equal(thing.score, 8, 'the last version was looked at by somebody else, and that is its score');
  assert.equal(b.asked.at(-1).what, 'examiner');
  await b.tell('Now make a circuit with sketch for it: an LED that blinks');
  await b.over();
  const asked = b.asked.length;
  assert.equal(await b.tell('make the box 5 mm taller'), 'I’ll change “Small box”.');
  await b.over();
  assert.ok(b.asked.length - asked <= 2, `“5 mm taller” is no size that has to stand in the source: ${b.asked.length - asked} questions`);
  const things = b.craft.list().map((x) => x.version), paid = b.asked.length;
  for (const s of ['put the box into Tinkercad', 'put the circuit into Tinkercad', 'put both into Tinkercad']) {
    const n = b.requests.length;
    await b.tell(s);
    await b.over();
    assert.ok(b.requests.length > n, `${s}: that is for the hands`);
  }
  assert.deepEqual([b.craft.list().map((x) => x.version), b.asked.length], [things, paid], 'and nothing is made anew for it');
});

test('a paper gets the chart and the numbers of the notebook, and no score for pages that nobody has seen', { timeout: 90000 }, async (t) => {
  const book = quick('notebook', ['Weights.ipynb']), { make } = book;
  book.make = async (job) => {
    const made = await make(job), file = path.join(job.dir, '.charts', 'Chart 1.png');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, PICTURE);
    return { ...made, words: '[cell 4]\nF(2, 27) = 4.85, p = 0.016', files: [...made.files, { path: file, folder: 'Charts', what: 'chart 1 as a picture', kind: 'picture' }] };
  };
  const b = await journey(t, { fake: { notebook: book } });
  fs.copyFileSync(at('fixtures', 'study', 'plants.csv'), path.join(b.docs, 'plants.csv'));
  b.answers.push({ tool: 'notebook', make: maker({ title: 'Weights', source: 'import math', done: 'Treatment 2 weighs more.' }) });
  b.answers.push({ tool: 'latex', make: maker({ title: 'Plants', source: '\\documentclass{article}\n\\usepackage{graphicx}\n\\begin{document}\n\\title{Plants}\\maketitle\nTreatment 2 gave heavier plants.\n\\begin{figure}[h]\\includegraphics{chart-1.png}\\caption{Dry weight.}\\end{figure}\n\\end{document}' }) });
  yes(b);
  await b.tell('analyse plants.csv in a Jupyter notebook: do the treatments change the dry weight?');
  await b.over();
  await b.tell('write a short paper in LaTeX about it, with the figure');
  await b.over();
  const told = given(b, 'latex');
  assert.match(told, /F\(2, 27\) = 4\.85, p = 0\.016/, 'the numbers go along');
  assert.match(told, /- chart-1\.png: picture/);
  assert.doesNotMatch(told, /Chart-1\.png/, 'one picture has one name');
  const paper = b.craft.list().find((x) => x.tool === 'latex');
  assert.ok(paper, b.said().join(' | '));
  if (/There’s no LaTeX on this PC, so I haven’t seen the pages\.$/.test(b.said().at(-1))) assert.equal(paper.score ?? null, null, 'nobody has seen it');
  else assert.ok(b.files().some((f) => /\.pdf /.test(f)), b.said().at(-1));
  assert.ok(b.files().some((f) => /for Overleaf\.zip/.test(f)) && b.files().some((f) => /chart-1\.png/.test(f)));
});

test('a bug is found and mended, a page is made for that project, and it is committed and taken back', { timeout: 90000 }, async (t) => {
  const c = require('./projects/builder').build();
  t.after(c.gone);
  const b = await journey(t, { code: { home: c.home, places: c.places, editors: [] } });
  b.input.windows = [{ id: 5, front: true, exe: 'Code', title: 'total.js - corner-shop - Visual Studio Code' }];
  b.answers.push({ re: /total\.js/, once: true, reply: 'file: src/cart/total.js\n```change\n<<<<\n  return Math.round(sum * coupon.percent / 10);\n====\n  return Math.round(sum * coupon.percent / 100);\n>>>>\n```\ntell The coupon was taken off ten times too much.' });
  b.answers.push({ tool: 'program', make: maker({ title: 'Corner Shop', options: 'kind=web, main=index.html', source: read('programs-written', '02-bakery.good.txt').split('```')[1].trim() }) });
  b.answers.push({ reply: 'Take the right share off for a coupon' });
  yes(b);
  await b.tell('why does this test fail?');
  await b.over();
  assert.match(b.said().at(-1), /^The coupon was taken off ten times too much\. All tests pass/);
  await b.tell('make a small landing page for it');
  await b.over();
  assert.match(given(b, 'program'), /The project they were working at: corner-shop, “A small web shop/);
  await b.tell('commit this');
  await b.over();
  assert.equal(b.said().at(-1), 'Committed one file as “Take the right share off for a coupon”.');
  await b.tell('undo that');
  await b.over();
  assert.match(b.said().at(-1), /^The commit is undone\. The changes are still there/);
  assert.equal(b.story.filter((x) => x.who === 'question').length, 4, 'running, changing, committing, undoing: each once');
});

test('a beat, darker and slower, into FL Studio, and a cover that knows its name', { timeout: 90000, skip: !stage.there && 'no browser' }, async (t) => {
  const b = await journey(t, { fake: { music: beat() } });
  b.answers.push({ tool: 'music', re: /darker|slower/i, make: maker({ first: ['tempo 80', 'tempo 70'], source: 'tempo 80\nkeys', done: 'Slower and darker.' }) });
  b.answers.push({ tool: 'music', make: maker({ title: 'Rain on glass', source: 'tempo 80\nkeys', done: 'A calm lo-fi beat.' }) });
  b.answers.push({ tool: 'picture', make: maker({ title: 'Rain cover', options: 'size=cover', source: read('picture-designs', '08-album-cover.txt').replace(/^[^<]*/, ''), done: 'A cover for your beat.' }) });
  await b.tell('make a lo-fi beat');
  await b.over();
  assert.equal(await b.tell('darker, and slower'), 'I’ll change “Rain on glass”.');
  await b.over();
  assert.equal(b.craft.list().find((x) => x.tool === 'music').version, 2);
  assert.match(await b.tell('put the stems into FL Studio'), /FL Studio/);
  await b.over();
  assert.equal(b.craft.list().find((x) => x.tool === 'music').version, 2, 'that makes no new version');
  await b.tell('and make a cover picture for it');
  await b.over();
  assert.match(given(b, 'picture'), /Rain on glass/);
});

test('somebody new without Blender and LaTeX hears what is missing, and what there is', { timeout: 90000 }, async (t) => {
  const b = await journey(t, { finder: { where: async () => null }, settings: { approval: 'risky', budget: 1, pace: 'smart', version: '8.3.0' } });
  b.answers.push({ tool: 'latex', make: maker({ title: 'Free fall', source: '\\documentclass{article}\n\\begin{document}\n\\title{Free fall}\\maketitle\nA stone falls.\n\\end{document}' }) }, essay('foxes', 100));
  assert.equal(await b.tell('build a low-poly fox in Blender'), 'Blender isn’t on this PC. It’s free at blender.org. Shall I show it as a hologram?');
  assert.deepEqual([b.asked.length, b.requests.length], [0, 0], 'and that costs nothing');
  for (const s of ['which programs can you use?', 'what can you make?']) assert.match(await b.tell(s), /^I can make .*With Blender.* on this PC I could make more/, s);
  assert.match(await b.tell('what can you make?'), /, animated videos and GIFs/);
  assert.match(await b.tell('what programs do you work with?'), /^I can make .*With Blender.* on this PC I could make more/);
  assert.equal(b.asked.length + b.requests.length, 0);
  await b.tell('write a lab report in LaTeX about free fall');
  await b.over();
  assert.match(b.said().at(-1), /There’s no LaTeX on this PC, so I haven’t seen the pages\.$/, 'what he could not try is said, not only written down');
  // No Python either: a notebook that never ran has no results, and nobody can say how good they are.
  const programs = require('../src/main/craft/notebook/programs'), { python } = programs;
  t.after(() => (programs.python = python));
  programs.python = () => null;
  b.answers.push({ tool: 'notebook', make: maker({ title: 'Pendulum', source: '# %% [markdown]\n# # Pendulum\n# How it swings.\n# %% shows: the time of one swing\nimport math\nprint(2 * math.pi * math.sqrt(1 / 9.81))' }) });
  await b.tell('make a jupyter notebook that plots a pendulum');
  await b.over();
  assert.match(b.said().at(-1), /There’s no Python here, so I couldn’t run it: the results aren’t in it yet\.$/);
  assert.equal(b.craft.list()[0].score ?? null, null);
  const listed = new Set();
  b.ctx.talk.on('jobs', ({ items }) => items.forEach((j) => listed.add(j.id)));
  // The one thing is asked, the other goes on.
  assert.equal(await b.tell('write an essay about foxes and build a fox in Blender'), 'Blender isn’t on this PC. It’s free at blender.org. I’ll do the rest: “Essay about foxes”. Shall I show a fox as a hologram?');
  await b.over();
  assert.match(b.said().at(-1), /essay about foxes is ready\./i);
  b.answers.push(box(), essay('foxes', 100));
  await b.tell('write an essay about foxes and make a box with a lid, 80 by 50 by 30 mm');
  await b.over();
  const both = b.story.findLast((x) => x.card?.type === 'jobs').card.items;
  assert.equal(both.length, 2);
  assert.ok(both.every((i) => listed.has(i.id)), 'the card says which jobs it shows, so that the bar need not list them again');
  assert.equal(count(b, /\.\./), 0);
  await b.tell('make a poster in Photoshop for my bake sale');
  assert.match(JSON.stringify(b.requests), /# Making things out of sight|TOOL: [^n]/, 'at the screen he knows his own tools');
  assert.doesNotMatch(JSON.stringify(b.requests), /TOOL: none here/);
});

test('somebody impatient: stop, again, how far, faster, round instead, closed in the middle of it', { timeout: 90000 }, async (t) => {
  const b = await journey(t);
  b.answers.push(box({ ms: 400 }));
  await b.tell('Make a box with a lid, 80 by 50 by 30 mm');
  await sleep(200);
  assert.match(await b.tell('how far are you?'), /just begun/);
  assert.equal(await b.tell('stop'), 'Stopped.');
  assert.match(await b.tell('actually no, keep it'), /goes on after all\.$/);
  assert.match(await b.tell('make it round instead'), /^Okay, I’ll work that into/);
  await b.over();
  assert.equal(count(b, /is ready/), 1);
  assert.match(b.asked.filter((a) => a.what === 'shape').map((a) => a.all.join('\n')).join('\n'), /round instead/i);
  await b.tell('make another box with a lid, 60 by 60 by 60 mm');
  await sleep(200);
  b.talk.end();
  await sleep(600);
  const paid = b.asked.length;
  await b.talk.start();
  assert.match(await b.tell('how far are you?'), /^Nothing is running\. “Another box.*” was stopped a moment ago\. Say “go on” and I start again\.$/);
  assert.deepEqual([b.asked.length, b.requests.length], [paid, 0], 'he knows that himself');
  assert.match(await b.tell('go on'), /goes on after all\.$/);
  await b.over();
  assert.equal(count(b, /is ready/), 2);
  assert.equal(b.craft.list().length, 2);
});

test('a score is only claimed for the version that is handed over, and by one who has seen it', { timeout: 60000 }, async (t) => {
  const points = (n) => ['fit', 'asked', 'printable', 'strength', 'looks'].map((k) => `${k} ${n} (seen)`).join(', ');
  for (const [how, wall, score, looks] of [
    [{}, 2.4, 8, 1], // looked at last, and that is the score
    [{ settings: { pace: 'saver' } }, 2, null, 0], // the cheapest: nobody looks, so there is no number
    [{ settings: { critic: 'off' } }, 2, null, 0],
    [{ examiner: `points: ${points(3)}\nscore: 3\nwrong: walls: gone > bring them back\nthan before: worse\nlost: fit` }, 2, 6.5, 1], // worse: the one before stays, with its own
    [{ examiner: 'I cannot see a picture.' }, 2.4, null, 1], // no verdict
  ]) {
    const b = await journey(t, how);
    b.answers.push(box());
    await b.tell('Make a box with a lid, 80 by 50 by 30 mm');
    await b.over();
    const [thing] = b.craft.list(), of = JSON.stringify(how).slice(0, 60);
    assert.deepEqual([+/wall = ([\d.]+)/.exec(thing.source)[1], thing.score, b.asked.filter((a) => a.what === 'examiner').length], [wall, score, looks], of);
    assert.equal(b.said().at(-1), '“Small box” is ready. It’s in Documents, in Bob\\Small box.', of);
    if (score === null) assert.doesNotMatch(JSON.stringify(b.story), /out of 10|\d\/10/, `${of}: no number anywhere`);
  }
});
