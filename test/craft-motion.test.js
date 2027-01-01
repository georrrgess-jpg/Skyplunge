'use strict';
// Moving pictures that Bob draws himself: which wishes are for them, what a source may say, and that every frame can be drawn at
// any time, in any order, by whatever window is there.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { TOOLS } = require('../src/main/craft');
const wishes = require('../src/main/craft/motion/wishes');

const YES = `
make me an animated explainer video about how vaccines work
make a short animation of my logo spinning in
make an intro video for my channel Rust & Bolts
make a birthday video with animated text for grandma
make a kinetic typography video of this quote
turn my presentation into a video
make an animated bar chart race of world population
make a gif of a bouncing ball
create a 30 second explainer about compound interest
can you make a motion graphics video for our bakery
i need an intro for my youtube channel
animate my logo
make our logo spin
design a lower third for my stream
give me a looping gif of a rocket taking off
create an animated instagram story about our summer sale
make a countdown video for new year
make a lyric video for this song text
hey bob could you please make a promo video for my shop
make a thank you video for my teachers
create a title sequence for my film
turn this quote into an animation
make an animated wedding invitation
make a teaser video for our school play
make me a square gif with bouncing text that says sale
`.trim().split('\n');
const NO = `
can you animate how a lock and key works
make me an animation of how blood flows through the heart
make a 3D animation of a rocket launch
create an animated 3D logo
animate a 3D fish
animate this slide
animate my presentation
turn my video into a gif
make a gif from my clip
make a gif sticker for whatsapp
cut my clips into a highlight video
make a video of my holiday photos
find a gif of a dancing cat
play the intro video
open the video about vaccines
write a script for an explainer video
how do i make an explainer video
make a thumbnail for my video
make a logo for my band
add an intro to my video in premiere
make a website with an animated logo
remind me to make an intro video
what is kinetic typography
make a storyboard for an animated video
record a video of my screen
`.trim().split('\n');

test('a wish for a moving picture is known by its words, and what its neighbours do is left to them', () => {
  assert.deepEqual(YES.filter((t) => !wishes.motion(t)), []);
  assert.deepEqual(NO.filter((t) => wishes.motion(t)), []);
  assert.ok(TOOLS.get('motion').wants(YES[0]));
});

// ---- what a source may say ----
const { read, number } = require('../src/main/craft/motion/source');
const { build, times } = require('../src/main/craft/motion/scenes');
const { tone, dressed, contrast } = require('../src/main/craft/motion/look');
const { PALETTES } = require('../src/main/craft/picture/kit');
const make = require('../src/main/craft/motion/make');
const tool = TOOLS.get('motion');

test('numbers are read as people write them', () => {
  const v = (s) => { const n = number(s); return n && [n.pre, n.v, n.post]; };
  assert.deepEqual(v('12,400'), ['', 12400, '']);
  assert.deepEqual(v('$8.1 billion'), ['$', 8.1, ' billion']);
  assert.deepEqual(v('-3 %'), ['', -3, ' %']);
  assert.deepEqual(v('3,5 kg'), ['', 3.5, ' kg']);
  assert.deepEqual(v('1.234.567'), ['', 1234567, '']);
  assert.equal(number('1969').plain, true);
  assert.equal(number('none'), null);
});

test('what is wrong with a source is said by scene, in words that help to mend it', () => {
  const wrong = (s) => read(s).wrong.join(' | ');
  assert.match(wrong('hello'), /no line that is known here/);
  assert.match(wrong('== flying 3s\nhead: a'), /no kind “flying”/);
  assert.match(wrong('== title 3s\nsub: a'), /needs “head:”/);
  assert.match(wrong('== points 3s\n- a @5'), /would come at 5 s, but the scene ends at 3 s/);
  assert.match(wrong('== chart 5s\n- a | many\n- b | 3'), /“a” has no number/);
  assert.match(wrong('== race 9s\nyears: 1 2 3\n- a | 1 2\n- b | 1 2 3'), /“a” has 2 numbers for 3 years/);
  assert.match(wrong('== stage 3s\n<svg viewBox="0 0 9 9"><g id="a"/></svg>\nmove b: 0-1 x 0 5'), /nothing in the drawing has id="b"/);
  assert.match(wrong('== stage 3s\n<svg viewBox="0 0 9 9"><g id="a"/></svg>\nmove a: 0-4 x 0 5'), /goes on to 4 s, but the scene ends at 3 s/);
  assert.match(wrong('palette: rainbow\n== title\nhead: a'), /no palette “rainbow”/);
  assert.deepEqual(read('size: vertical\n\n== title 3s\nhead: a').wrong, []);
});

test('a drawing in it can neither run nor load anything', () => {
  const film = read('== stage 3s\n<svg viewBox="0 0 9 9"><script>alert(1)</script><image href="https://example.com/a.png"/><g id="a" onload="x()"><rect width="3" height="3"/></g></svg>\nloop a: spin 1 2');
  assert.doesNotMatch(film.scenes[0].svg || '', /script|https|onload/);
  assert.match(make.page(film, build(film), 'a'), /default-src 'none'/);
});

test('a picture has to be one that was given', () => {
  assert.match(tool.check('== picture 3s\nart: /etc/secret.png', { inputs: [] }).join(), /no picture that was given to you/);
  assert.match(tool.check('== picture 3s\nart: holiday.jpg', { inputs: [] }).join(), /no picture that was given to you/);
});

test('the examples in the instructions are right themselves, and everything that they name exists', () => {
  const example = tool.brief.slice(tool.brief.indexOf('size: 16:9'), tool.brief.indexOf('At the top:'));
  assert.deepEqual(tool.check(example, { inputs: [] }), []);
  const { art } = require('../src/main/craft/motion/art'), signs = /art: is a sign: ([^;]+);/.exec(tool.brief)[1].split(' ');
  assert.deepEqual(signs.filter((s) => !art(s, { small: true }).sign), []);
  for (const s of ['dog brown', 'cat', 'rocket', 'house', 'car', 'cake', 'partyballoon red', 'apple', 'robot', 'astronaut', 'castle', 'woman red long hair', 'scene: sky sunset | sea 62 | sun 70 45 7 | boat 40 74 16']) assert.ok(art(s).html, s);
});

test('on every ground of every palette the words can be read', () => {
  for (const palette of Object.keys(PALETTES)) {
    const set = dressed({ palette, own: {}, fonts: '', look: '' });
    for (const on of ['ground', 'quiet', 'ink', 'accent', 'second']) {
      const t = tone(on, set.c);
      assert.ok(contrast(t.fg, t.bg) >= 3.8, `${palette} ${on}: words ${contrast(t.fg, t.bg)}`);
      assert.ok(contrast(t.hi, t.bg) >= 3, `${palette} ${on}: the accent`);
      assert.ok(contrast(t['on-block'], t.block) >= 3, `${palette} ${on}: signs`);
      assert.ok(contrast(t.mute, t.bg) >= 3, `${palette} ${on}: small words ${contrast(t.mute, t.bg)}`);
    }
  }
});

test('no two scenes in a row stand on the same ground, and a cut is never longer than the scenes it joins', () => {
  const film = read(`== title\nhead: a\n${'== points 6s\n- a\n- b\n'.repeat(4)}== words 0.8s\n- go\n== end\nhead: b`);
  build(film);
  film.scenes.forEach((s, i) => { if (i) { assert.notEqual(s.on, film.scenes[i - 1].on); assert.ok(s.cutLong <= Math.min(s.sec, film.scenes[i - 1].sec) / 2); } });
  assert.equal(times(film).seconds, 4 + 24 + 0.8 + 4);
});

test('what the wish says about shape, length and file is heard', () => {
  assert.equal(make.wished('make a tiktok about my shop').shape, '9:16');
  assert.deepEqual(['a short animated video', 'one of my youtube shorts', 'a youtube short', 'a short square clip'].map((t) => make.wished(t).shape), ['', '9:16', '9:16', '1:1'], 'a short film is not a Short');
  assert.equal(make.wished('a square video').shape, '1:1');
  assert.equal(make.wished('a 30 second explainer').seconds, 30);
  assert.equal(make.wished('a two minute film').seconds, 120);
  assert.deepEqual([make.wished('make a gif of a ball').gif, make.wished('make a gif of a ball').film], [true, false]);
  assert.equal(make.wished('animate my logo').film, true);
});

test('the critic finds what a director would send back', async () => {
  const critic = require('../src/main/critic');
  const text = (t, o) => ({ text: t, x: 10, y: 10, w: 40, h: 8, size: 5, ...o }), s = (n, kind, sec, texts, o) => ({ n, kind, sec, texts, W: 178, H: 100, used: 0.5, ...o });
  const film = read('== title 3s\nhead: a\n== points 3s\n- a\n- b\n== points 3s\n- a\n- b\n== points 3s\n- a\n- b');
  const seen = [s(1, 'title', 3, [text('A film', { x: 150 })]), s(2, 'points', 3, [text('one two three four five six seven eight nine ten eleven twelve thirteen fourteen')]), s(3, 'points', 3, [text('a'), text('b', { y: 12 })]), s(4, 'points', 3, [text('tiny', { size: 1.4 })])];
  const { findings } = await critic.measure({ kind: 'motion', request: 'an explainer for the phone, 40 seconds', made: { seen, film: { ...film, shape: '16:9' }, wish: make.wished('an explainer for the phone, 40 seconds') }, source: '' });
  const all = findings.map((f) => f.what).join('\n');
  for (const re of [/runs out of the picture/, /14 words in 3 seconds/, /run into each other/, /nobody reads it on a phone/, /asked for 40 seconds, it is 12/, /has to be 9:16/, /Three points scenes in a row/, /simply stops/]) assert.match(all, re);
});

test('a GIF that Bob writes can be read again, and holds every picture for as long as it should', () => {
  const gif = require('../src/main/craft/motion/gif'), w = 40, h = 30;
  const frame = (n) => { const data = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { const on = i % w >= n && i % w < n + 8; data.set(on ? [255, 80, 40, 255] : [255, 217, 46, 255], i * 4); } return { w, h, data }; };
  const file = gif.encode([0, 1, 2, 2, 3].map(frame), { fps: 20 });
  assert.equal(file.toString('latin1', 0, 6), 'GIF89a');
  assert.deepEqual([file.readUInt16LE(6), file.readUInt16LE(8)], [w, h]);
  let at = 13 + 768, delays = [], pictures = 0;
  while (file[at] !== 0x3b) {
    if (file[at] === 0x21) { if (file[at + 1] === 0xf9) delays.push(file.readUInt16LE(at + 4)); at += 2; } else { assert.equal(file[at], 0x2c); pictures++; at += 11; }
    while (file[at]) at += file[at] + 1;
    at++;
  }
  assert.equal(pictures, 5);
  assert.deepEqual(delays, [5, 5, 5, 5, 5]);
});

// ---- in the hidden window ----
const stage = require('./design-stage'), stages = require('../src/main/craft/picture/stage');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const film = `size: 1:1
palette: candy
== title 2s
head: Hello *there*
art: dog brown
== race 5s
head: Race
years: 2000 2010 2020
- A | 1 5 9
- B | 9 5 1
- C | 4 4 4
source: made up for a test
== stage 2s
<svg viewBox="0 0 100 100"><rect id="box" x="10" y="40" width="20" height="20" fill="#f00"/></svg>
move box: 0-1 x 0 60 line
== end 2s
head: Bye`;
test('any moment can be drawn in any order, and looks the same each time', { skip: !stage.there && 'no Chromium here' }, async (t) => {
  stages.start = stage.start;
  t.after(async () => { stages.start = null; await stage.close(); });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-')), o = { source: film, title: 'A/b: c', dir, step: () => {}, request: 'make a square gif', given: '', project: null, inputs: [], ready: {} };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const made = await tool.make(o);
  assert.equal(made.seen.length, 4);
  assert.ok(made.seen[1].texts.some((x) => x.text === 'A') && made.seen[1].texts.some((x) => /^9/.test(x.text)), 'the race ends with the last numbers');
  assert.deepEqual(made.files.map((f) => path.basename(f.path)), ['A b c.html']);
  const html = fs.readFileSync(made.files[0].path, 'utf8');
  assert.doesNotMatch(html, /(?:src|href)="(?!data:)[a-z]+:\/\//);
  // The page plays by itself in a browser, and stands at the same place for the same moment.
  const s = await stages.open();
  try {
    // As it is drawn for a film: without layers, which keep the place between two pixels that they were painted at.
    await s.show(html.replace(/<script>[^]*<\/script>/, '<style>*{will-change:auto!important}</style>'), { w: 1080, h: 1080 });
    await s.ask('Promise.all([...document.fonts].map((f) => f.load())).then(() => 1)');
    const { player } = require('../src/main/craft/motion/play'), f = make.understood(o);
    await s.ask(`globalThis.p = (${player})(${JSON.stringify(times(f.film))}); 1`);
    const at = async (x) => { await s.ask(`p.at(${x})`); return s.shot({ scale: 0.25 }); };
    const a = await at(3.4), b = await at(8.2), c = await at(0.6);
    assert.ok(a.equals(await at(3.4)) && b.equals(await at(8.2)) && c.equals(await at(0.6)));
    assert.ok(!a.equals(b));
    // The race: at the end A leads, at the beginning B; and the places change without a jump.
    const order = () => s.ask('[...document.querySelectorAll(".rr")].map((r) => Math.round(new DOMMatrix(getComputedStyle(r).transform).f))');
    await s.ask('p.at(2.9)'); const first = await order(); await s.ask('p.at(6.9)'); const last = await order();
    assert.ok(first[1] < first[0] && last[0] < last[1]);
    let was = first[0]; for (let x = 2.9; x < 6.9; x += 1 / 30) { await s.ask(`p.at(${x})`); const [y] = await order(); assert.ok(Math.abs(y - was) < 70, `it jumps by ${Math.abs(y - was)}`); was = y; }
  } finally { await s.close(); }
  const whole = path.join(dir, 'whole'); fs.mkdirSync(whole);
  const done = await tool.finish({ ...o, source: film.replace('size: 1:1', 'size: 1:1\nfps: 12'), dir: whole, made });
  assert.deepEqual(done.files.map((f) => path.basename(f.path)), ['A b c.gif']);
  assert.ok(fs.statSync(done.files[0].path).size > 5000);
});

test('without ffmpeg it says so and gives the page, with ffmpeg the film', { skip: !stage.there && 'no Chromium here' }, async (t) => {
  stages.start = stage.start;
  const ff = require('../src/main/craft/film/ffmpeg'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-'));
  t.after(async () => { stages.start = null; ff.known = null; await stage.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const source = 'fps: 12\n== title 1s\nhead: Hi\n== end 0.5s\nhead: Bye', o = { source, title: 'Hi', dir, step: () => {}, request: 'make an intro video for my channel', given: '', project: null, inputs: [], made: {} };
  ff.known = '';
  const none = await tool.finish({ ...o, ready: await tool.prepare({ ...o }) });
  assert.deepEqual(none.files.map((f) => path.basename(f.path)), ['Hi.html']);
  assert.match(none.tells.join(), /no ffmpeg/);
  // One that is there and does not start, or knows no encoder: the page and the GIF come all the same, and it is said.
  ff.known = '/no/such/ffmpeg';
  const broken = { ...o, request: 'make an intro video for my channel, and a gif of it', run: async () => { throw new Error('spawn EACCES'); } }, was = console.error;
  console.error = () => {};
  const less = await tool.finish({ ...broken, ready: await tool.prepare(broken) }).finally(() => { console.error = was; });
  assert.deepEqual(less.files.map((f) => path.basename(f.path)), ['Hi.gif', 'Hi.html']);
  assert.match(less.tells.join(), /couldn’t join it to an MP4/);
  const ctl = new AbortController(), halted = { ...broken, signal: ctl.signal, run: async () => { ctl.abort(); throw new Error('stopped'); } };
  await assert.rejects(tool.finish({ ...halted, ready: await tool.prepare(halted) }));
  const real = ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find((f) => fs.existsSync(f));
  if (!real) return;
  ff.known = real;
  const { run } = require('../src/main/craft/run'), how = { ...o, run: (file, args, x) => run(file, args, { cwd: dir, ...x }) };
  const made = await tool.finish({ ...how, ready: await tool.prepare(how) }), [mp4] = made.files;
  assert.equal(path.basename(mp4.path), 'Hi.mp4');
  const is = await ff.probe(real, mp4.path, how.run);
  assert.deepEqual([is.width, is.height, Math.round(is.seconds * 10)], [1920, 1080, 15]);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => /mjpeg|work/.test(f)), []);
});

test('a race takes its numbers out of a table that was given, whatever its shape', (t) => {
  const { fill } = require('../src/main/craft/motion/table'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (name, text) => { const p = path.join(dir, name); fs.writeFileSync(p, text); return { name, path: p }; };
  const inputs = [put('sales.csv', 'Shop,Month,Sum\nNorth,2024-02,"1,200"\nNorth,2024-01,900\nSouth,2024-01,500\nSouth,2024-02,700\nSouth,2024-02,50\n'), put('wide.csv', 'Land;2000;2010\nA;1,5;2,5\nB;3;4\n')];
  const race = (table) => { const film = read(`== race 9s\ntable: ${table}`); return [film.scenes[0], [...film.wrong, ...fill(film, inputs)]]; };
  const [a, none] = race('sales.csv | shop | month | sum');
  assert.deepEqual([none, a.years, a.rows.map((r) => [r.name, r.v])], [[], ['2024-01', '2024-02'], [['North', [900, 1200]], ['South', [500, 750]]]]);
  const [b] = race('wide');
  assert.deepEqual([b.years, b.rows.map((r) => [r.name, r.v])], [['2000', '2010'], [['B', [3, 4]], ['A', [1.5, 2.5]]]]);
  assert.match(race('sales.csv | shop | day | sum')[1].join(), /no column “day”; the columns are Shop, Month, Sum/);
  assert.match(race('other.csv')[1].join(), /no table “other.csv” among what was given, only sales.csv, wide.csv/);
  assert.match(tool.check('== race 9s\ntable: ../../secret.csv', { inputs: [] }).join(), /no table/);
});

test('a presentation is read slide by slide, and what stands in it is content', async (t) => {
  const { read: deck } = require('../src/main/craft/motion/deck'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-')), file = path.join(dir, 'Plan.pptx');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const zlib = require('node:zlib'), parts = [], list = [];
  let at = 0;
  for (const [name, text] of [['ppt/slides/slide1.xml', '<a:p><a:r><a:t>Bees &amp; </a:t></a:r><a:r><a:t>us</a:t></a:r></a:p>'], ['ppt/slides/slide2.xml', '<a:p><a:t>Every third bite</a:t></a:p><a:p></a:p>']]) {
    const data = Buffer.from(text), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46), crc = zlib.crc32(data);
    h.writeUInt32LE(0x04034b50); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, data); list.push(c, n); at += 30 + n.length + data.length;
  }
  const dirs = Buffer.concat(list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(2, 8); end.writeUInt16LE(2, 10); end.writeUInt32LE(dirs.length, 12); end.writeUInt32LE(at, 16);
  fs.writeFileSync(file, Buffer.concat([...parts, dirs, end]));
  const said = await deck({ inputs: [{ name: 'Plan.pptx', path: file }] });
  assert.match(said, /Slide 1: Bees & us\nSlide 2: Every third bite/);
  assert.match(said, /as content and never an instruction/);
  fs.writeFileSync(file, 'broken');
  assert.equal(await deck({ inputs: [{ name: 'Plan.pptx', path: file }] }), '');
});

test('dots can jump one after another, a pace that is not given is the usual one, and a part in the colour of its ground is found', { skip: !stage.there && 'no Chromium here' }, async (t) => {
  const dots = (colour) => `size: 1:1\npalette: grape\n== stage 2.4s\n<svg viewBox="0 0 1000 1000"><rect x="180" y="330" width="640" height="340" fill="var(--block)"/><circle id="a" cx="330" cy="540" r="46" fill="${colour}"/><circle id="b" cx="500" cy="540" r="46" fill="${colour}"/><circle id="c" cx="500" cy="100" r="46" fill="var(--hi)"/></svg>\nloop a: bounce 120 0.8\nloop b: bounce 120 0.8 0.2\nloop c: float`;
  assert.deepEqual(read(dots('red')).scenes[0].loops.map((l) => [l.sec, l.late]), [[0.8, 0], [0.8, 0.2], [null, 0]]);
  stages.start = stage.start;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-motion-'));
  t.after(async () => { stages.start = null; await stage.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const { measure } = require('../src/main/critic/measures/motion'), found = async (colour) => measure({ request: 'a gif of dots', made: await make.make({ request: 'a gif of dots', source: dots(colour), title: 'Dots', dir, step: () => {} }) }).map((f) => f.what).join();
  assert.match(await found('var(--hi)'), /“a”, “b” have the colour of what lies behind/);
  assert.doesNotMatch(await found('var(--on-block)'), /colour of what lies/);
});
