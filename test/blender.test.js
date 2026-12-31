'use strict';
// Bob's tool for Blender. What needs no Blender is always tested; with BOB_BPY (a Python that has the bpy module) the whole way
// runs for real, only small: wish, source, picture, going on, files for other programs, a file of theirs, a film, named figures, the live window.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { source, temp, dressed, wish, direct, tool } = require('./programs/blender-rig');
const { Live } = require('../src/main/craft/blender/live');
const model = require('../src/main/critic/measures/model');

const folder = (t) => { const d = temp(); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const real = { skip: process.env.BOB_BPY ? false : 'BOB_BPY is not set: it names a Python with the bpy module' };
const FACTS = { objects: 3, faces: 900, size: [1, 1, 1], unit: 1, materials: 2, frames: 1, holes: 0, flipped: [], bare: [], floating: [], stretched: [], empty: [], twins: [], view: { fill: 0.8, cut: 0 }, picture: { mean: 0.5, spread: 0.1, dark: 0, burnt: 0 } };

test('what is asked for decides on files, size and background', () => {
  const w = (text, options) => tool.wanted(text, options, null);
  assert.deepEqual(w('make a 3D fox', {}).formats, []);
  assert.deepEqual(w('make a phone stand I can 3D print', {}).formats, ['stl', '3mf']);
  assert.ok(w('make a crate as a glb with at most 2000 faces', {}).formats.includes('glb'));
  assert.equal(w('make a crate as a glb with at most 2000 faces', {}).faces, 2000);
  assert.deepEqual(w('make a 3D fox', { size: '1920x1080', format: 'obj; rm', background: 'clear' }).size, [1920, 1080]);
  assert.deepEqual(w('make a 3D fox', { format: 'obj, exe' }).formats, ['obj']);
  assert.ok(Math.max(...w('make a 3D fox', { size: '9999x9999' }).size) <= 4096);
});

test('a source is looked at before Blender starts', () => {
  assert.deepEqual(tool.check('import bob\nimport math\nbob.box(1)'), []);
  assert.match(tool.check('import bob, os')[0], /import os/);
  assert.match(tool.check('import bob\nfrom subprocess import run')[0], /subprocess/);
  assert.equal(tool.check('import bob\nopen("x")').length, 1);
  assert.equal(tool.check('import bob\nbpy.ops.wm.save_mainfile()').length, 1);
  assert.match(tool.check('x = 1')[0], /bob/);
});

test('the words of the kit that the model is told are really there', () => {
  const names = new Set(fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'craft', 'blender', 'bob', '__init__.py'), 'utf8').match(/\b[a-z_]+\b/g));
  const told = [tool.brief.slice(tool.brief.indexOf('WHAT SOLIDS TAKE'), tool.brief.indexOf('OPTIONS,')), ...tool.more.map((m) => m.text)].join('\n');
  for (const [, name] of told.matchAll(/(?:^|[\s;:])([a-z_]+)\(/g)) if (!['lambda', 'mat'].includes(name)) assert.ok(names.has(name), `${name} is not in the kit`);
});

test('the kit is put down as real files, and only the kit', async (t) => {
  const d = folder(t), kit = await tool.kitTo(d);
  assert.ok(fs.existsSync(path.join(kit, 'runner.py')) && fs.existsSync(path.join(kit, 'bob', 'solids.py')));
  assert.ok(fs.readdirSync(kit).every((f) => f === 'bob' || f.endsWith('.py')));
});

test('a file of theirs is found by its name, the newest first', (t) => {
  const at = path.join(os.homedir(), 'Documents', 'Models');
  fs.mkdirSync(at, { recursive: true });
  fs.writeFileSync(path.join(at, 'My Ship.blend'), 'x');
  t.after(() => fs.rmSync(at, { recursive: true, force: true }));
  assert.equal(tool.theirs('my ship.blend'), path.join(at, 'My Ship.blend'));
  assert.equal(tool.theirs('nobody.blend'), '');
  assert.equal(tool.theirs('My Ship.exe'), '');
});

test('the critic finds what is wrong with a model, and nothing in a good one', () => {
  const m = (more, request = 'a fox') => model.measure({ request, made: { facts: tool.told({ ...FACTS, ...more }) } });
  assert.deepEqual(m({}), []);
  assert.equal(tool.told({ ...FACTS, size: [72, 90, 107], unit: 0.0010000000474974513 }).size, '72 × 90 × 107 mm');
  assert.match(m({ floating: [{ name: 'Hat', pieces: 1, above: 0.3, size: 0.4 }] })[0].what, /“Hat” hangs in the air/);
  assert.ok(m({ flipped: ['Box'] })[0].grave);
  assert.ok(m({ picture: { mean: 0.02, spread: 0.02, dark: 0.99, burnt: 0 } })[0].grave);
  assert.deepEqual(m({ picture: { mean: 0.05, spread: 0.05, dark: 0.7, burnt: 0 } }, 'a dark cave at night'), []);
  assert.ok(m({ print: { mm: [50, 50, 50], open: 12, overhang: 0, volume: 3, faces: 90 } })[0].grave);
  assert.match(m({ faces: 200000 }, 'a sword for my game')[0].what, /a lot for a game/);
  assert.ok(m({ view: { fill: 0.1, cut: 0 } })[0].grave);
  assert.deepEqual(m({ picture: { mean: 0.5, spread: 0.002, dark: 0, burnt: 0 } }).map((f) => f.grave), [true]);
  // A place that was asked for has to be seen: its land, and where it ends.
  const beach = 'a camper van on the beach at sunset', land = { outside: true, place: 'beach', time: 'sunset', horizon: 0.63 };
  assert.match(m({ outside: false, place: null, horizon: 0.7 }, beach)[0].fix, /outdoor\('sunset', place='beach'\)/);
  assert.match(m({ ...land, place: null, horizon: 1.4 }, beach)[0].what, /only ground/);
  assert.deepEqual(m(land, beach), []);
  assert.match(m({ outside: false }, 'a fox at dawn')[0].fix, /outdoor\('morning'/);
  for (const other of ['a beach ball', 'a street lamp', 'a mountain bike', 'a submarine in the sea', 'an isometric house on a hill', 'a figure on a mountain to 3D print']) assert.ok(!m({ outside: false, horizon: 2 }, other).some((f) => /asked for|only ground/.test(f.what)), other);
});

test('the live window takes only jobs with its word, and a window that they work in is left to them', async (t) => {
  const started = [], start = (file, args) => {
    const dir = args.at(-1), word = fs.readFileSync(path.join(dir, 'word'), 'utf8'), n = started.length, seen = [];
    started.push({ dir, args, seen });
    const timer = setInterval(() => {
      if (!fs.existsSync(dir)) return clearInterval(timer);
      fs.writeFileSync(path.join(dir, 'alive'), '1');
      for (const f of fs.readdirSync(path.join(dir, 'jobs'))) if (/^\d+\.json$/.test(f) && !seen.includes(f)) {
        seen.push(f);
        assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'jobs', f), 'utf8')).word, word);
        fs.writeFileSync(path.join(dir, 'jobs', f.replace('json', 'done')), JSON.stringify(n === 0 && f === '2.json' ? { theirs: true } : { ok: true }));
      }
    }, 20);
    t.after(() => clearInterval(timer));
    return { exitCode: null, on() {}, unref() {} };
  };
  const live = new Live({ kit: tool.kitTo, start });
  t.after(() => live.leave());
  await live.open('blender.exe');
  assert.ok(live.on && !started[0].args.includes('--background'));
  assert.deepEqual(await live.show({ source: 'a', name: 'a' }), { ok: true });
  assert.deepEqual(await live.show({ source: 'b', name: 'b' }), { ok: true });
  assert.equal(started.length, 2);
  assert.ok(!fs.existsSync(started[0].dir));
});

test('with a real Blender: made, sent back, bettered, gone on with, and ready for other programs', real, async (t) => {
  const d = folder(t), file = dressed(process.env.BOB_BPY, d);
  Object.assign(tool.QUICK, { size: [200, 150], samples: 4 });
  Object.assign(tool.FINE, { size: [320, 240], samples: 8 });
  const stool = 'import bob\nbob.cylinder(0.18, 0.04, at=(0, 0, 0.44), mat="oak", name="Seat")\nfor x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):\n    bob.capsule((x * 0.13, y * 0.13, 0.015), (x * 0.09, y * 0.09, 0.43), 0.015, mat="oak", name="Leg")\nbob.studio("soft")\nbob.camera()';
  const r = await wish({ file, dir: folder(t), request: 'make a 3D wooden stool as a glb', rounds: 1, replies: ['title: Stool\n```python\nimport bob\nbob.boxx(1)\n```', `\`\`\`python\n${stool}\n\`\`\``, 'score: 9\nwrong: nothing\ndone Your stool is ready.'] });
  assert.match(JSON.stringify(r.asked[1].at(-1)), /boxx/);
  assert.match(JSON.stringify(r.asked[2].at(-1)), /input_image/);
  assert.deepEqual(r.files.map((f) => path.extname(f.path)).sort(), ['.blend', '.glb', '.png']);
  assert.equal(r.title, 'Stool');
  assert.match(tool.open(r), /Stool\.blend$/);
  const on = await wish({ file, dir: folder(t), request: 'make the seat red', project: r, replies: ['```change\n<<<<\nat=(0, 0, 0.44), mat="oak"\n====\nat=(0, 0, 0.44), mat="red"\n>>>>\n```'] });
  assert.match(on.source, /mat="red"/);
  assert.ok(on.files.some((f) => /\.blend$/.test(f.path)));

  // Their own file is only ever worked on as a copy.
  const home = path.join(os.homedir(), 'Downloads'), own = path.join(home, 'old stool.blend');
  fs.mkdirSync(home, { recursive: true });
  fs.copyFileSync(tool.open(r), own);
  t.after(() => fs.rmSync(own, { force: true }));
  const was = fs.readFileSync(own), mended = await wish({ file, dir: folder(t), request: 'make the seat blue in old stool.blend', replies: ['title: Stool\n```python\nimport bob\nbob.paint(bob.got("Seat"), "blue")\nbob.studio("soft")\n```'] });
  assert.match(JSON.stringify(mended.asked[0]), /Seat/);
  assert.ok(fs.readFileSync(own).equals(was));
  assert.equal(mended.facts.objects, 5);
});

test('with a real Blender: a film, things to print, and a source that wants out', real, async (t) => {
  const file = dressed(process.env.BOB_BPY, folder(t)), spin = 'import bob\na = bob.box(1, mat="red")\nbob.spin(a, 0.5)\nbob.camera()';
  const film = await direct(file, { mode: 'film', engine: 'cycles', source: spin }, folder(t));
  assert.equal(film.crashed, undefined);
  assert.ok(film.files[0].path.endsWith('.mp4') && fs.statSync(film.files[0].path).size > 1000);
  const print = await direct(file, { for: 'print', formats: ['stl', '3mf'], source: source('stand'), sheet: false }, folder(t));
  assert.equal(print.facts.print.open, 0);
  assert.deepEqual(print.facts.print.mm, [72, 90, 107]);
  const hero = await direct(file, { for: 'game', formats: ['glb'], sheet: false, source: 'import bob\np = bob.person(1.7)\nbob.act(p, "walk", 1)' }, folder(t));
  assert.ok(hero.files.some((f) => f.path.endsWith('.glb')) && hero.facts.export_faces <= 41000, JSON.stringify(hero).slice(0, 600));
  const out = await direct(file, { source: 'import bob\nimport os\nos.remove("x")' }, folder(t));
  assert.ok(out.mend && /os/.test(out.error));
});

test('with a real Blender: figures with a name of their own can still be dressed, turned and moved', real, async (t) => {
  const dir = folder(t), r = await direct(dressed(process.env.BOB_BPY, dir), { mode: 'quick', size: [120, 90], samples: 1, source: source('named') }, dir);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.facts.floating, []);
});

test('with a real Blender: the live window builds what carries the word, and refuses the rest', real, async (t) => {
  const d = folder(t), kit = await tool.kitTo(d), jobs = path.join(d, 'jobs'), file = dressed(process.env.BOB_BPY, folder(t));
  fs.mkdirSync(jobs);
  fs.writeFileSync(path.join(d, 'word'), 'right');
  const job = (n, more) => fs.writeFileSync(path.join(jobs, `${n}.json`), JSON.stringify({ name: 'x', word: 'right', source: 'import bob\nbob.box(1)', ...more }));
  job(1); job(2, { word: 'wrong' }); job(3, { source: 'import bob\nimport os' }); job(4, { source: 'import bob\nbob.sphere(1)' });
  await require('../src/main/craft/run').run(file, ['--python', path.join(kit, 'live.py'), '--', d], { ms: 120000 });
  const said = [1, 2, 3, 4].map((n) => JSON.parse(fs.readFileSync(path.join(jobs, `${n}.done`), 'utf8')));
  assert.deepEqual([said[0].ok, said[3].ok], [true, true], JSON.stringify(said));
  assert.match(said[1].error, /not from Bob/);
  assert.match(said[2].error, /os/);
});

test('with a real Blender: the whole things of the kit stand right, and what hangs a little off is put against it', real, async (t) => {
  const file = dressed(process.env.BOB_BPY, folder(t)), all = "import bob\nx = 0\nfor f in (bob.donut, bob.burger, bob.fries, bob.sneakers, bob.sword, bob.skateboard, bob.snowman, bob.desk, bob.house, bob.boat, bob.treehouse, bob.building):\n  f(at=(x, 0, 0))\n  x += 12\nbob.robot(1, pose='wave', at=(-3, 0, 0))\nbob.monster(1, at=(-6, 0, 0))\nbob.animal('dragon', 2, at=(-10, 0, 0))\nbob.bike(at=(-13, 0, 0))\nbob.studio()";
  const a = await direct(file, { mode: 'quick', source: all, samples: 1, sheet: false }, folder(t));
  assert.equal(a.error, undefined);
  assert.deepEqual([a.facts.floating, a.facts.flipped, a.facts.empty], [[], [], []]);
  const off = await direct(file, { source: "import bob\nbob.box((1, 1, 1), at=(0, 0, 1.55), name='Body')\nfor x in (-.4, .4):\n  bob.box((.1, .1, 1), at=(x, 0, .5), name='Leg')\nbob.sphere(.1, at=(0, 0, 2.15), name='Knob')\nbob.studio()", samples: 1, film: false, sheet: false }, folder(t));
  assert.match(off.notes.join(' '), /did not touch/);
  assert.deepEqual(off.facts.floating, []);
});

test('with a real Blender: a name that the kit does not know is no reason to lose the picture', real, async (t) => {
  const file = dressed(process.env.BOB_BPY, folder(t));
  const source = `import bob
post = bob.box(0.3, on=0, mat='stainless', name='Post')
bob.box(0.3, at=(1, 0, 0.15), mat='hemp', name='Rope')
bob.box(0.3, at=(2, 0, 0.15), mat='unobtainium', name='Thing')
bob.ring(bob.sphere(0.1, at=(0, -0.4, 0.1), mat='red'), 4, about=post)
bob.studio('outdoor', ground='grass')`;
  const r = await direct(file, { source, samples: 1, film: false, sheet: false }, folder(t));
  assert.equal(r.error, undefined);
  const told = r.notes.filter((n) => /no material/.test(n));
  assert.equal(told.length, 1);
  assert.match(told[0], /unobtainium.*plain grey/);
});

test('with a real Blender: a long thing is seen from its side, and a point is no reason to stop', real, async (t) => {
  const file = dressed(process.env.BOB_BPY, folder(t)), source = (size) => `import bob\nbob.box(${size}, name='Hull')\nbob.studio()\nbob.camera('three quarter', focus=[(0, 0, 0)])`;
  const long = await direct(file, { source: source('(1, 8, 1)'), samples: 1, film: false, sheet: false }, folder(t));
  assert.equal(long.error, undefined);
  assert.ok(long.facts.view.cut < 0.03);
});

test('with a real Blender: a campfire that is moved takes its flames and its light along', real, async (t) => {
  const file = dressed(process.env.BOB_BPY, folder(t));
  const r = await direct(file, { source: "import bob\nf = bob.campfire(1)\nbob.move(f, to=(5, 0))\nb = bob.bounds(f)\nif b.centre.x < 4.5 or b.size.x > 2:\n  raise ValueError('something stayed behind')\nbob.studio()", samples: 1, film: false, sheet: false }, folder(t));
  assert.equal(r.error, undefined);
});

test('with a real Blender: a place brings its land and horizon and is no part of the thing, and a window lies in the skin of a bent body', real, async (t) => {
  const file = dressed(process.env.BOB_BPY, folder(t));
  for (const place of ['beach', 'meadow', 'street', 'mountains', 'desert']) {
    const source = `import bob\nbody = bob.box((2, 1, 1), bevel=0.3, mat='car paint', name='Body')\nbob.inlay(body, 0.8, 0.5, at=(0, 0.6), side='front')\nbob.outdoor('noon', place='${place}')\nbob.camera()`;
    const r = await direct(file, { mode: 'quick', size: [120, 90], samples: 1, source }, folder(t)), f = r.facts;
    assert.equal(f.place, place); assert.ok(f.outside && f.horizon > 0.4 && f.horizon < 0.9, `${place}: ${f.horizon}`);
    assert.ok(f.objects <= 3 && f.size[0] < 2.1 && f.size[1] < 1.1, `${place}: ${f.objects} ${f.size}`); assert.deepEqual(f.floating, []);
  }
});
