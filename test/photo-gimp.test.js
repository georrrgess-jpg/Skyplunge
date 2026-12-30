'use strict';
// Photo edits in GIMP. Without GIMP only the language, the data and the measures are tried; where it is there (also a second
// one, named in BOB_TEST_GIMP), every step runs on small pictures made here and the pixels are looked at.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Finder } = require('../src/main/craft/find');
const { run } = require('../src/main/craft/run');
const { decode, encode } = require('../src/main/craft/picture/png');
const ops = require('../src/main/craft/picture/ops');
const files = require('../src/main/craft/picture/files');
const gimp = require('../src/main/craft/picture/gimp');
const tones = require('../src/main/craft/picture/gimp/tones');
const photo = require('../src/main/craft/tools/photo');
const measure = require('../src/main/critic/measures/photo');

const paint = (w, h, f) => { const data = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y); data[(y * w + x) * 4] = c[0]; data[(y * w + x) * 4 + 1] = c[1]; data[(y * w + x) * 4 + 2] = c[2]; data[(y * w + x) * 4 + 3] = c[3] ?? 255; } return { w, h, data }; };
const at = (p, x, y) => [...p.data.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 4)];
const near = (a, b, by = 6, why = '') => assert.ok(b.every((v, i) => Math.abs(a[i] - v) <= by), `${why} ${a} is not near ${b}`);

test('only a photo edit that names GIMP is taken without asking a model', () => {
  for (const s of ['Brighten the photo cat.jpg in GIMP', 'crop my picture with gimp', 'Use GIMP to resize all pictures in my Trip folder', 'gimp: sharpen the last photo']) assert.ok(photo.wants(s), s);
  for (const s of ['make the photo brighter', 'open gimp', 'how do I crop a photo in GIMP?', 'I like the pictures', 'edit mug.png in Photoshop, not in GIMP', 'install GIMP to edit photos', 'write an email with gimp']) assert.ok(!photo.wants(s), s);
  for (const s of ['brighter', 'crop it tighter', 'more contrast', 'make it a bit warmer']) assert.ok(photo.follows(s), s);
  for (const s of ['what is the contrast', 'send it to Anna']) assert.ok(!photo.follows(s), s);
  assert.ok(photo.brief.length < 9000, `${photo.brief.length} letters`);
});

test('a source is checked before GIMP is started, with words that help', () => {
  const bad = (s) => photo.check(s).join(' | ');
  assert.equal(bad('open "C:\\a\\b.jpg"\ncrop ratio=1:1'), '');
  assert.match(bad('crop ratio=1:1'), /begin with open/);
  assert.match(bad('open "C:\\a\\b.jpg"'), /no edit/);
  assert.match(bad('open "C:\\a\\b.jpg"\ncrop at=top'), /ratio=/);
  assert.match(bad('open "C:\\a\\b.jpg"\nselect what=sky'), /sky/);
  assert.match(bad('open "C:\\a\\b.jpg"\nmask from=subject'), /cutout/);
  assert.match(bad('open "C:\\a\\b.jpg"\nsubject'), /not possible in GIMP/);
  assert.match(bad('batch "C:\\a"\nopen "C:\\a\\b.jpg"'), /after batch/);
  assert.match(bad('open "C:\\a\\b.jpg"\n(gimp-quit 0)'), /no step/);
});

test('what a source says is data in the job, never code', () => {
  assert.equal(gimp.data('a"b\\c\n(gimp-quit 0)'), '"a\\"b\\\\c\\n(gimp-quit 0)"');
  assert.equal(gimp.data({ part: 0.5 }), '(part . 0.5)');
  assert.equal(gimp.data(1e-9), '0');
  assert.equal(gimp.data('#ff8000', true), '(255 128 0)');
  assert.throws(() => gimp.data(NaN));
  const { steps } = ops.read('new size=100x100\ntext "x\\") (gimp-quit 0) (\\"y" font="A\\")(b"\nexport as=png');
  const { text } = gimp.job({ steps: steps.length ? steps : [], dir: '/tmp/x', title: 'T', major3: '/x' });
  const rest = text.replace(/"(?:\\.|[^"\\])*"/g, '""');
  assert.ok(!/gimp-quit/.test(rest));
  let open = 0;
  for (const c of rest) { if (c === '(') open++; else if (c === ')') open--; assert.ok(open >= 0); }
  assert.equal(open, 0);
});

test('a photo that is made smaller anyway is made smaller before its light is changed', () => {
  const order = (s) => gimp.sooner(ops.read(s).steps).map((x) => x.op).join(' ');
  assert.equal(order('open "C:\\a.jpg"\ncrop ratio=1:1\nlevels black=9\ncurves points="0,0 255,255"\nresize long=900\nsharpen'), 'open crop resize levels curves sharpen');
  assert.equal(order('open "C:\\a.jpg"\nblur radius=4\nresize long=900'), 'open blur resize');
  assert.equal(order('open "C:\\a.jpg"\nselect what=all\nlevels black=9\nresize percent=200'), 'open select levels resize');
});

test('tone curves keep black black and white white and never fold back', () => {
  for (const [name, t] of Object.entries({ exposure: tones.exposure({ stops: 2 }), less: tones.exposure({ stops: -1 }), curve: tones.curve([[0, 0], [64, 54], [192, 204], [255, 255]]), contrast: tones.brightness({ contrast: 60 }), warm: tones.temperature({ warm: 60 }).red })) {
    assert.equal(t.length, 256);
    assert.ok(t.every((v, i) => !i || v >= t[i - 1] - 1e-9), name);
    assert.ok(t[0] < 0.01, name);
    if (name !== 'less') assert.ok(t[255] > 0.98, `${name} ${t[255]}`);
  }
  const same = tones.levels({});
  assert.ok(same.every((v, i) => Math.abs(v - i / 255) < 1e-6));
});

test('a file named in a wish does not open up the folder it lies in', () => {
  const at = (p) => (process.platform === 'win32' ? `C:${p.replaceAll('/', '\\')}` : p), known = `crop ${at('/srv/trip/cat.jpg')} in GIMP`;
  assert.ok(files.allowed(at('/srv/trip/cat.jpg'), { known, dirs: [] }));
  assert.ok(!files.allowed(at('/srv/trip'), { known, dirs: [] }));
  assert.ok(files.allowed(at('/srv/trip'), { known: `all in ${at('/srv/trip')}, please`, dirs: [] }));
  assert.ok(files.allowed(at('/srv/trip'), { known: `all in “${at('/srv/trip/')}”.`, dirs: [] }));
  assert.ok(!files.allowed(at('/srv/trip/cat.jp'), { known, dirs: [] }));
});

test('the measure finds what is wrong with an edit and leaves a good one alone', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-photo-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const save = (name, p) => { fs.writeFileSync(path.join(dir, name), encode(p)); return path.join(dir, name); };
  const wave = (x, y, k = 1, more = 0) => [60 + (x % 160) * k + more, 70 + (y % 120) * k + more, 80 + ((x + y) % 100) * k + more].map((v) => Math.min(255, Math.max(0, Math.round(v))));
  const before = save('b.png', paint(400, 300, (x, y) => wave(x, y)));
  const found = (after, request = 'better', source = 'open "x.jpg"\nlevels black=5') => measure.measure({ request, source, made: { before, after: save('a.png', after), facts: { width: 1600, height: 1200 } } }).map((f) => f.what).join(' | ');
  assert.equal(found(paint(400, 300, (x, y) => wave(x, y, 1.08, 4))), '');
  assert.match(found(paint(400, 300, (x, y) => wave(x, y))), /same as before/);
  assert.match(found(paint(400, 300, (x, y) => wave(x, y, 1.6, 90))), /pure white/);
  assert.match(found(paint(400, 300, (x, y) => wave(x, y, 0.2, -60))), /dark/);
  assert.match(found(paint(400, 300, (x, y) => (y < 6 ? [255, 255, 255] : wave(x, y, 1.08)))), /empty strip at the top/);
  assert.match(found(paint(400, 300, (x, y) => (x + y < 60 ? [0, 0, 0, 0] : wave(x, y, 1.08)))), /see-through/);
  assert.match(found(paint(400, 300, (x, y) => (x % 9 < 4 ? [255, 0, 0] : [0, 60, 255]))), /loud/);
  assert.match(found(paint(400, 300, (x, y) => wave(x, y, 1.08)), 'make it 1080x1350'), /1080x1350 was asked for/);
});

const places = [...(process.env.BOB_TEST_GIMP || '').split(path.delimiter).filter(Boolean)];
test('GIMP does every step', async (t) => {
  const here = await new Finder().where(photo);
  const all = [...new Set([here?.file, ...places].filter(Boolean))];
  if (!all.length) return t.skip('GIMP is not here');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-gimp-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const pics = path.join(root, 'My pictures “ü”'); fs.mkdirSync(pics);
  const save = (name, p) => { const f = path.join(pics, name); fs.writeFileSync(f, encode(p)); return f; };
  const grey = save('grey.png', paint(300, 200, () => [128, 128, 128])), halves = save('halves.png', paint(300, 200, (x) => (x < 150 ? [200, 60, 60] : [60, 60, 200])));
  const spot = save('spot.png', paint(300, 200, (x, y) => (Math.hypot(x - 200, y - 80) < 7 ? [10, 10, 10] : [150, 140, 130].map((v) => v + ((x * 7 + y * 13) % 5)))));
  const thing = save('thing.png', paint(300, 200, (x, y) => (Math.hypot(x - 150, y - 100) < 50 ? [180, 40, 40] : [240, 240, 240])));
  const originals = new Map(fs.readdirSync(pics).map((f) => [f, fs.readFileSync(path.join(pics, f)).toString('base64')]));
  const made = new Map();
  // Each: a source, and what has to be true of the pictures that come out.
  const TRIES = {
    light: [`open "${grey}"\nexposure stops=1\nexport "a" as=png\nopen "${grey}"\nlevels black=28 white=228 gamma=1\nexport "b" as=png\nopen "${grey}"\nlevels channel=red gamma=2\nexport "c" as=png\nopen "${grey}"\ncurves points="0,0 128,180 255,255"\nexport "d" as=png\nopen "${grey}"\nbrightness brightness=40\nexport "e" as=png\nopen "${grey}"\ntemperature warm=30\nexport "f" as=png`, (p) => {
      assert.ok(at(p('a'), 50, 50)[0] > 160); near(at(p('b'), 50, 50), [128, 128, 128]); near(at(p('c'), 9, 9), [181, 128, 128]); near(at(p('d'), 9, 9), [180, 180, 180]); assert.ok(at(p('e'), 9, 9)[0] > 145);
      const f = at(p('f'), 9, 9); assert.ok(f[0] > 133 && f[2] < 115, String(f));
    }],
    colour: [`open "${halves}"\nhue saturation=-100\nexport "a" as=png\nopen "${halves}"\nmono red=100 green=0 blue=0\nexport "b" as=png\nopen "${halves}"\nmono tint=#806040\nexport "c" as=png\nopen "${halves}"\ngradient from=#000040 to=#ffff80 as=map\nexport "d" as=png\nopen "${halves}"\nvibrance vibrance=60\nexport "e" as=png\nopen "${halves}"\nhue hue=120\nexport "f" as=png`, (p) => {
      const a = at(p('a'), 50, 50); assert.ok(Math.abs(a[0] - a[2]) < 3); near(at(p('b'), 50, 50), [200, 200, 200]); near(at(p('b'), 250, 50), [60, 60, 60]);
      const c = at(p('c'), 50, 50); assert.ok(c[0] > c[1] && c[1] > c[2]); const d = at(p('d'), 50, 50); assert.ok(d[0] > 60 && d[2] > 60);
      const e = [at(p('e'), 50, 50), at(p('e'), 250, 50)]; assert.ok(e[1][2] - e[1][0] > e[0][0] - e[0][2], 'blue gets more than red'); const f = at(p('f'), 50, 50); assert.ok(f[1] > f[0], String(f));
    }],
    shape: [`open "${halves}"\ncrop ratio=1:1 at=left\nexport "a" as=png\nopen "${halves}"\nrotate angle=90\nexport "b" as=png\nopen "${halves}"\nflip way=horizontal\nexport "c" as=png\nopen "${halves}"\nresize long=150\nexport "d" as=png\nopen "${halves}"\ncanvas width=400 height=300 color=#00ff00\nexport "e" as=png\nopen "${halves}"\nstraighten angle=5\nexport "f" as=png\nopen "${halves}"\ncrop x=100 y=50 width=100 height=50\nexport "g" as=png size=square\nopen "${halves}"\ncrop width=50% height=50%\nexport "h" as=jpg long=100`, (p, m) => {
      assert.deepEqual([p('a').w, p('a').h], [200, 200]); near(at(p('a'), 5, 5), [200, 60, 60]); assert.deepEqual([p('b').w, p('b').h], [200, 300]); near(at(p('b'), 100, 20), [200, 60, 60]); near(at(p('c'), 5, 5), [60, 60, 200]);
      assert.deepEqual([p('d').w, p('d').h], [150, 100]); near(at(p('e'), 5, 5), [0, 255, 0]); near(at(p('e'), 60, 100), [200, 60, 60]);
      const f = p('f'); assert.ok(f.w < 285 && Math.abs(f.w / f.h - 1.5) < 0.03); for (const [x, y] of [[0, 0], [f.w - 1, 0], [0, f.h - 1], [f.w - 1, f.h - 1]]) assert.ok(at(f, x, y)[3] > 250, 'a corner is empty');
      assert.deepEqual([p('g').w, p('g').h], [1080, 1080]); assert.match(m.notes.join(' '), /enlarged/);
    }],
    layers: [`new "Card" size=300x200 color=#ffffff\nplace "${halves}" layer=Pic width=100 at=left\nstroke layer=Pic color=#00ff00 size=6\nlayer "Sun" color=#ffee00\nselect what=ellipse x=200 y=50 width=80 height=80\nmask\nlayer "Clip" color=#0000ff\nselect what=none\nlook layer=Clip opacity=50 blend=multiply\nshow layer=Clip on=no\ncopy layer=Pic to=Twin\nmove layer=Twin x=150 y=150\nscale layer=Twin percent=50\norder layer=Twin to=top\nrename layer=Twin "Small"\nflip layer=Small way=horizontal\npick "Small"\nmove by=yes x=1 y=1\nlayer "Gone" color=#000000\ndelete "Gone"\nexport as=png`, (p, m) => {
      const q = p('layers'); near(at(q, 5, 100), [200, 60, 60]); near(at(q, 103, 100), [0, 255, 0], 12); near(at(q, 240, 90), [255, 238, 0]); near(at(q, 295, 10), [255, 255, 255]); assert.ok(m.facts.layers >= 5); assert.ok(m.files.some((f) => f.path.endsWith('.xcf')));
    }],
    cutout: [`open "${thing}"\ncutout\nshadow color=#000000 size=10 distance=20 angle=90 opacity=100\nexport "a" as=png\nopen "${thing}"\ncutout color=#f0f0f0 tolerance=5\nglow color=#ffff00 size=20\nexport "b" as=png\nopen "${thing}"\ncutout\nlayer "Back" color=#0000ff\nmask clip=yes\nexport "c" as=png`, (p) => {
      assert.ok(at(p('a'), 5, 5)[3] < 5); near(at(p('a'), 150, 100), [180, 40, 40]); const under = at(p('a'), 150, 163); assert.ok(under[3] > 120 && under[0] < 60, `shadow ${under}`); assert.ok(at(p('a'), 150, 38)[3] < 30);
      assert.ok(at(p('b'), 205, 100)[3] > 60, 'glow'); near(at(p('c'), 150, 100), [0, 0, 255], 12); assert.ok(at(p('c'), 5, 5)[3] < 5);
    }],
    local: [`open "${spot}"\nheal x=200 y=80 size=24\nexport "a" as=png\nopen "${grey}"\nselect what=box x=0 y=0 width=50% height=100%\ntint color=#ff0000 opacity=100\nexport "b" as=png\nopen "${grey}"\nvignette amount=80 size=40\nexport "c" as=png\nopen "${halves}"\nblur radius=8\nexport "d" as=png\nopen "${halves}"\nselect what=color x=250 y=100 tolerance=20\nexposure stops=1\nselect what=inverse\nlevels outblack=255\nselect what=none\nexport "e" as=png`, (p) => {
      near(at(p('a'), 200, 80), [152, 142, 132], 10, 'healed'); near(at(p('a'), 100, 150), [152, 142, 132], 6); near(at(p('b'), 290, 100), [128, 128, 128]); near(at(p('b'), 20, 100), [255, 0, 0]);
      assert.ok(at(p('c'), 1, 1)[0] < 70 && at(p('c'), 150, 100)[0] > 120); const d = at(p('d'), 150, 100); assert.ok(d[0] > 100 && d[0] < 160); assert.ok(at(p('e'), 250, 50)[2] > 225); near(at(p('e'), 50, 50), [255, 255, 255]);
    }],
    filters: [`open "${spot}"\nsharpen amount=200 radius=3 threshold=0\nexport "a" as=png\nopen "${spot}"\nblur radius=10 kind=motion angle=0\nexport "b" as=png\nopen "${spot}"\nblur radius=6 kind=lens\nexport "c" as=png\nopen "${grey}"\nnoise amount=60\nexport "d" as=png\nopen "${spot}"\nnoise reduce=60\nexport "e" as=png\nopen "${spot}"\ntones shadows=80\nexport "f" as=png\nopen "${spot}"\nlevels auto=yes\nexport "g" as=png\nopen "${spot}"\ncrop trim=yes width=100 height=100\nmerge what=all\nexport "h" as=png`, (p) => {
      assert.ok(at(p('a'), 200, 72)[0] > 180); const b = at(p('b'), 212, 80), c = at(p('b'), 200, 95); assert.ok(b[0] < 142 && c[0] > 146, `${b} ${c}`); assert.ok(at(p('c'), 204, 80)[0] > 30); const d = measure.numbers(p('d')); assert.ok(d.high - d.low > 20 && Math.abs(d.mean - 128) < 14, JSON.stringify(d));
      const g = at(p('g'), 20, 20); assert.ok(g[0] > 180 && g[0] >= g[2], String(g)); assert.equal(p('h').w, 100);
    }],
    words: [`new size=600x400 color=#102030\ntext "Hello (gimp-quit 0) \\"there\\"" size=40 color=#ffffff at=top layer=Title\ntext "A longer line that has to be broken somewhere" size=30 width=200 at=left color=#ffff00\ntext "Fits" x=400 y=200 width=180 height=100 fit=yes color=#ff0000 layer=Box\ntext "Fitted" layer=Box edit=yes\ntext "No such letters" font="Nobody Has This 77" size=20 at=bottom\ngradient from=#ffffff to=#000000 as=fill opacity=10 blend=soft-light angle=90\nexport "w" as=png\nexport "w" as=webp\nexport "w" as=pdf size=a6 print=yes bleed=3\nexport "w" as=tif\nexport "w" as=psd`, (p, m) => {
      const q = p('w'); let red = 0, yellow = 0, white = 0;
      for (let i = 0; i < q.w * q.h; i++) { const [r, g, b] = q.data.subarray(i * 4, i * 4 + 3), x = i % q.w; if (r > 200 && g < 60 && x > 390) red++; if (r > 200 && g > 200 && b < 80 && x < 260) yellow++; if (r > 220 && b > 220) white++; }
      assert.ok(red > 300 && yellow > 200 && white > 300, `${red} ${yellow} ${white}`); assert.match(m.notes.join(' '), /Nobody Has This 77/); assert.match(m.notes.join(' '), /RGB, not CMYK/); assert.equal(m.files.length, 6);
    }],
  };
  delete TRIES.words[2];
  TRIES.words[0] = TRIES.words[0].replace(/\\"/g, "'");
  for (const program of all) for (const [name, [source, right]] of Object.entries(TRIES)) await t.test(`${path.basename(program)}: ${name}`, async () => {
    const dir = path.join(root, `${made.size}-${name}`); fs.mkdirSync(dir);
    assert.deepEqual(photo.check(source), []);
    const m = await photo.make({ source, title: name, dir, program: { file: program }, request: `edit ${[grey, halves, spot, thing].map((f) => `"${f}"`).join(' ')}`, step() {}, run: (f, a, o) => run(f, a, { cwd: dir, ...o }) });
    made.set(`${program} ${name}`, m);
    for (const f of m.files) assert.equal(path.dirname(f.path), dir);
    right((n) => decode(fs.readFileSync(path.join(dir, `${n}.png`))), m);
  });
  await t.test('a whole folder in one start, mistakes with the line, and originals untouched', async () => {
    const dir = path.join(root, 'folder'); fs.mkdirSync(dir);
    const go = (source, request = `"${pics}"`) => photo.make({ source, title: 'All', dir, program: { file: all[0] }, request, step() {}, run: (f, a, o) => run(f, a, { cwd: dir, ...o }) });
    fs.writeFileSync(path.join(pics, 'zbroken.png'), 'this is no picture');
    const m = await go(`batch "${pics}"\nresize long=100\nexport as=jpg`);
    assert.deepEqual(m.files.map((f) => path.basename(f.path)), ['grey.jpg', 'halves.jpg', 'spot.jpg', 'thing.jpg']);
    assert.match(m.notes.join(' '), /1 of 5 pictures could not be done: zbroken\.png/);
    assert.equal(m.pictures.length, 1);
    fs.rmSync(path.join(pics, 'zbroken.png'));
    const own = `edit "${grey}"`;
    await assert.rejects(go(`open "${grey}"\npick "Nobody"\nexport as=png`, own), (e) => e.mend && /pick "Nobody".*there is no layer Nobody; there are: Photo/.test(e.message));
    await assert.rejects(go(`open "${grey}"\ncrop x=900 y=0 width=10 height=10`, own), (e) => e.mend && /outside the picture, which is 300x200/.test(e.message));
    await assert.rejects(go(`open "${pics}/missing.png"\nflip way=vertical`, own), (e) => e.mend && /isn’t there/.test(e.message));
    await assert.rejects(go(`open "${halves}"\nflip way=vertical`, own), (e) => e.mend && /may not be read/.test(e.message));
    await assert.rejects(go(`open "${grey}"\nflip way=vertical`, 'swap her face with mine in GIMP'), (e) => !e.mend && /faces/.test(e.message));
    for (const [f, was] of originals) assert.equal(fs.readFileSync(path.join(pics, f)).toString('base64'), was, f);
  });
});
