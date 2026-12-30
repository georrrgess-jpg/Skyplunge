'use strict';
// The design desk: what a source may hold, what comes out of it, and what the critic finds. The pages are rendered in a plain
// Chromium here; test/design-electron.js does the same in Electron.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { read, html, cssFaults } = require('../src/main/craft/picture/page');
const { PALETTES, SHAPES, FONTS } = require('../src/main/craft/picture/kit');
const { sizeOf, SIZES } = require('../src/main/craft/picture/sizes');
const { allowed } = require('../src/main/craft/picture/files');
const png = require('../src/main/craft/picture/png');
const psd = require('../src/main/craft/picture/psd');
const qr = require('../src/main/craft/picture/qr');
const tool = require('../src/main/craft/tools/picture');
const stages = require('../src/main/craft/picture/stage');
const critic = require('../src/main/critic');
const { facts } = require('../src/main/critic/measures/picture');
const { Craft } = require('../src/main/craft');
const { make: converse } = require('../src/main/craft/maker');
const stage = require('./design-stage');
const { design, names } = require('./designs-run');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-picture-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const skip = stage.there ? false : 'no Chromium here';
stages.start = stage.start;
test.after(() => stage.close());
const photo = path.join(os.tmpdir(), 'bob-craft', `miso-${process.pid}.png`);
test.before(() => {
  const w = 1200, h = 900, data = Buffer.alloc(w * h * 4, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; data[i] = 120 + (x / w) * 90; data[i + 1] = 90 + (y / h) * 80; data[i + 2] = 60; }
  fs.mkdirSync(path.dirname(photo), { recursive: true });
  fs.writeFileSync(photo, png.encode({ w, h, data }));
});
test.after(() => fs.rmSync(photo, { force: true }));

test('nothing in a design can run, load or look something up', () => {
  const bad = {
    '<page><script>alert(1)</script></page>': /script.*nothing runs/, '<page><p onclick="x()">a</p></page>': /onclick/, '<page><iframe src="http://x"></iframe>a</page>': /iframe/,
    '<page><svg><foreignObject><p>a</p></foreignObject></svg></page>': /foreignobject/, '<page><svg><image href="http://x/y.png"/></svg>a</page>': /image/, '<page><a href="http://x">a</a></page>': /<a>/,
    '<page><svg><use href="http://x/y.svg#a"/></svg></page>': /#id/, '<page><p style="background:url(http://x/y.png)">a</p></page>': /url\(\)/, '<style>@import "http://x";</style><page>a</page>': /@import/,
    '<style>@font-face{font-family:x;src:url(http://x)}</style><page>a</page>': /@font-face/, '<style>p{background:u\\72l(http://x)}</style><page>a</page>': /backslash/, '<style>p{background:image-set("http://x/a.png" 1x)}</style><page>a</page>': /image-set/,
    '<style>p{background:url("http://x/y.png")}</style><page>a</page>': /url\(\)/, '<page><svg><animate attributeName="x"/></svg>a</page>': /animate/, '<page><svg><rect fill="url(http://x/#a)"/></svg></page>': /url\(\)/, '<page><link rel="stylesheet" href="x">a</page>': /link/,
    '<page size="huge">a</page>': /no size/, '<page palette="sunny">a</page>': /no palette/, '<page><shape name="unicorn"/>a</page>': /no shape/, '<page><img alt="x">a</page>': /needs src/, '<page></page>': /nothing on the page/, '<page><div>a</page>': /not closed/, 'words <page>a</page>': /outside/,
  };
  for (const [source, why] of Object.entries(bad)) assert.match(read(source).wrong.join('\n'), why, source);
  assert.deepEqual(cssFaults('.a{color:rgb(1 2 3/.5);mask:url(#m);content:"url(http://x)";width:calc(3cqw + min(1px,2px))}', 'x'), []);
  // What does come through is written anew, with every word escaped.
  const d = read('<page><p title="a&quot;><b>">1 < 2 &amp; &lt;script&gt;</p></page>');
  assert.match(d.pages[0].html, /title="a&quot;&gt;&lt;b&gt;"/);
  assert.match(d.pages[0].html, /1 &lt; 2 &amp; &lt;script&gt;/);
  assert.ok(html(read('<page ground="red;}</style><script>">a</page>'), read('<page ground="red;}</style><script>">a</page>').pages[0], sizeOf('square')).split('<script>').length === 1);
});

test('a design may only read pictures that were named or lie where pictures lie', () => {
  const home = path.join(os.homedir(), 'Pictures', 'a.jpg');
  assert.ok(allowed(home));
  assert.ok(!allowed('/etc/passwd') && !allowed(path.join(os.homedir(), '.ssh', 'id.png')) && !allowed(`${os.homedir()}/Pictures/../.ssh/a.png`) && !allowed('//server/share/a.png') && !allowed('http://x/a.png'));
  const shot = process.platform === 'win32' ? 'D:\\shots\\cat.png' : '/mnt/shots/cat.png';
  assert.ok(allowed(shot, { known: `use ${shot} for it` }));
});

test('sizes are understood by name, in pixels and on paper, and turned', () => {
  assert.deepEqual([sizeOf('a3').w, sizeOf('a3').h, sizeOf('A3 landscape').mm], [3508, 4961, [420, 297]]);
  assert.deepEqual([sizeOf('Instagram').name, sizeOf('youtube').w, sizeOf('1200x800').w, sizeOf('210x297mm').h, sizeOf('business card').name], ['portrait', 1280, 1200, 3508, 'card']);
  for (const s of ['', 'nonsense', '9x9', '99999x10', '5000x5000mm']) assert.equal(sizeOf(s), null, s);
  for (const k of Object.keys(SIZES)) assert.equal(sizeOf(k).name, k);
});

test('the palettes of the kit can be read, and all its files are there', () => {
  const lin = (c) => { const v = parseInt(c, 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, l = (c) => 0.2126 * lin(c.slice(1, 3)) + 0.7152 * lin(c.slice(3, 5)) + 0.0722 * lin(c.slice(5, 7)), ratio = (a, b) => (Math.max(l(a), l(b)) + 0.05) / (Math.min(l(a), l(b)) + 0.05);
  for (const [k, [ground, ink, accent, , , on]] of Object.entries(PALETTES)) { assert.ok(ratio(ground, ink) >= 7, `${k}: ink ${ratio(ground, ink).toFixed(1)}`); assert.ok(ratio(accent, on) >= 3, `${k}: on accent ${ratio(accent, on).toFixed(1)}`); }
  for (const f of Object.values(FONTS).flatMap((x) => x.files)) assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', `${f[0]}.woff2`)), f[0]);
  assert.ok(Object.keys(SHAPES).length >= 40);
  for (const s of Object.values(SHAPES)) assert.doesNotMatch(s, /NaN|undefined/);
});

test('PNG and PSD are written as they should be', () => {
  const data = Buffer.from(Array.from({ length: 5 * 4 * 4 }, (_, i) => (i * 37) % 256)), back = png.decode(png.encode({ w: 5, h: 4, data }, { dpi: 300 }));
  assert.deepEqual([back.w, back.h, back.data.equals(data)], [5, 4, true]);
  const part = png.cut(back, 1, 1, 2, 2, { flipX: true });
  assert.ok(part.data.subarray(0, 4).equals(data.subarray((1 * 5 + 2) * 4, (1 * 5 + 2) * 4 + 4)));
  const file = psd.write({ w: 5, h: 4, dpi: 300, whole: back, layers: [{ name: 'Título ✓', x: 1, y: 2, image: part, opacity: 0.5, blend: 'multiply' }] });
  assert.equal(file.toString('latin1', 0, 4), '8BPS');
  assert.deepEqual([file.readUInt32BE(14), file.readUInt32BE(18), file.readUInt16BE(22), file.readUInt16BE(24)], [4, 5, 8, 3]);
  assert.ok(file.includes('8BIMmul ') && file.includes(Buffer.from('Título ✓', 'utf16le').swap16()));
});

test('a QR code has its marks, and what is too long for one is said', () => {
  const m = qr.matrix('https://example.com/tickets');
  assert.equal(m.length, 29);
  for (const [x, y] of [[0, 0], [22, 0], [0, 22]]) assert.equal(m.slice(y, y + 7).map((r) => r.slice(x, x + 7).join('')).join('|'), '1111111|1000001|1011101|1011101|1011101|1000001|1111111');
  assert.throws(() => qr.matrix('x'.repeat(400)), (e) => e.mend);
});

test('the installed Bob has every file that the design desk needs', () => {
  const { files } = require('../package.json').build, code = fs.readdirSync(path.join(__dirname, '../src/main/craft/picture')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(__dirname, '../src/main/craft/picture', f), 'utf8')).join('\n');
  // Of the packages only single files are packed, so that is the file to ask for.
  for (const [, name] of code.matchAll(/require\('([^.'][^']*)'\)/g)) if (!require('module').isBuiltin(name) && name !== 'electron') assert.ok(files.includes(`node_modules/${name}`), name);
});

test('facts are found in a wish', () => {
  assert.deepEqual(facts('call 555 0199 204 or mail a@b.example, tickets $15, see shop.example.com/x'), ['555 0199 204', 'a@b.example', '$15', 'shop.example.com/x']);
});

const kinds = names();
for (let k = 0; k < 3; k++) test(`designs as a good model writes them have nothing grave (${k + 1} of 3)`, { skip, timeout: 90000 }, async (t) => {
  for (const n of kinds.filter((_, i) => i % 3 === k)) {
    const d = design(n);
    for (const s of ['request', 'source']) d[s] = d[s].replace(/[^\s"]*miso\.jpg/g, photo);
    assert.deepEqual(tool.check(d.source, { options: d.options }), [], n);
    const made = await tool.make({ ...d, dir: folder(t), step() {} }), { findings } = critic.measure({ kind: 'picture', request: d.request, made });
    assert.deepEqual(findings.filter((f) => f.grave), [], n);
    assert.ok(fs.statSync(made.pictures[0]).size > 5000, n);
  }
});

const POOR = `<page size="a5" ground="#ffffff" ink="#222222" fonts="Pacifico + Caveat">
<div style="position:absolute;left:1cqw;top:3cqh;font-size:9cqmin;color:#ffe9a8">Bake sale</div>
<div style="position:absolute;left:30cqw;top:10cqh;font-size:8cqmin;white-space:nowrap">The most wonderful cakes of the whole big town</div>
<div style="position:absolute;left:31cqw;top:12cqh;font-size:8cqmin;font-family:Pacifico">Everybody is welcome</div>
<div style="position:absolute;left:8cqw;top:30cqh;font-size:1.4cqmin;font-family:'Special Elite'">please bring your own box if you have one at home</div>
<div style="position:absolute;left:8cqw;top:36cqh;font-size:5cqmin;font-family:Anton">Call 555 0100 999 now, only $5</div>
<div style="position:absolute;left:8cqw;top:42cqh;font-size:5cqmin;z-index:1">Hidden words</div><div style="position:absolute;left:0;top:41cqh;width:60cqw;height:9cqh;background:#eee;z-index:2"></div>
</page>`;
test('what a poor model writes is found out', { skip, timeout: 60000 }, async (t) => {
  const made = await tool.make({ source: POOR, request: 'a flyer for our bake sale on 14 March', title: 'Bake sale', options: {}, dir: folder(t), step() {} }), { findings } = critic.measure({ kind: 'picture', request: 'a flyer for our bake sale on 14 March', made }), all = findings.map((f) => f.what).join('\n');
  for (const re of [/contrast of only/, /cut off by the edge/, /run into each other/, /too small, down to 5\.9 pt/, /typefaces are too many/, /“14”, and it is not on/, /Made up.*555 0100 999.*\$5|Made up.*\$5.*555/, /“Hidden words” can’t be seen/, /lower part of the page is empty/, /too near the edge/]) assert.match(all, re, all);
  assert.ok(critic.measure({ kind: 'picture', request: '', made }).score < 3);
});

test('letters that grow together and lines that run into each other are found', { skip, timeout: 30000 }, async (t) => {
  const say = async (style, words) => { const made = await tool.make({ source: `<page size="square" fonts="Anton + Archivo"><h1 style="font-size:18cqmin;margin:10cqmin;font-weight:400;${style}">${words}</h1></page>`, request: '', title: 'x', options: {}, dir: folder(t), step() {} }); return critic.measure({ kind: 'picture', request: '', made }).findings.map((f) => f.what).join('\n'); };
  const [tight, loose, wide] = await Promise.all([say('letter-spacing:-.04em;line-height:.8', 'Friday<br>12 June'), say('letter-spacing:0;line-height:1.1', 'Friday<br>12 June'), say('line-height:.9;text-transform:uppercase', 'Friday<br>12 June')]);
  assert.match(tight, /grow together/); assert.match(tight, /the y of one line runs into the \w below/);
  for (const x of [loose, wide]) assert.doesNotMatch(x, /grow together|runs into the/);
});

test('a design has exactly the pixels it should have, right up to every edge', { skip, timeout: 60000 }, async (t) => {
  const mark = '<i style="position:absolute;left:0;top:0;width:30%;height:100%;background:#000"></i><i style="position:absolute;right:-1px;top:0;width:30%;height:100%;background:#00f"></i>';
  await Promise.all([['a6', 1240, 1748], ['card', 1004, 650], ['letter', 2550, 3300], ['dl', 1169, 2480], ['landscape', 1200, 630]].map(async ([size, w, h]) => {
    const made = await tool.finish({ source: `<page size="${size}" ground="#ff0000">${mark}</page>`, request: '', title: 'Edge', options: { files: 'nopsd' }, dir: folder(t), step() {} });
    const p = png.decode(fs.readFileSync(made.files.find((f) => f.path.endsWith('Edge.png')).path)), at = (x, y) => [...p.data.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 3)];
    assert.deepEqual([p.w, p.h], [w, h], size);
    for (const y of [0, h - 1]) { assert.deepEqual(at(0, y), [0, 0, 0], size); assert.deepEqual(at(w - 1, y), [0, 0, 255], size); assert.deepEqual(at(w >> 1, y), [255, 0, 0], size); }
    if (made.files.some((f) => f.path.endsWith('.pdf'))) assert.equal((await require('pdf-lib/dist/pdf-lib.min.js').PDFDocument.load(fs.readFileSync(made.files.find((f) => f.path.endsWith('.pdf')).path))).getPageCount(), 1, size);
  }));
});

test('the version that stays is written as PNG, print PDF and PSD, and only that one', { skip, timeout: 60000 }, async (t) => {
  const d = design('11-wedding.txt'), craft = new Craft({ tools: new Map([['picture', tool]]) }), dir = folder(t), asked = [];
  const answers = [`title: ${d.title}\noptions: size=a5\n\`\`\`html\n${d.source}\n\`\`\``, 'score: 6\nwrong: too pale\n```change\n<<<<\nh1{font-weight:400;font-size:24cqmin\n====\nh1{font-weight:400;font-size:27cqmin\n>>>>\n```', 'score: 9\nwrong: nothing\ndone Your invitation is ready.'];
  const made = await converse({ tool, request: d.request, dir, rounds: 2, critic, craft, think: async (i) => { asked.push(i); return answers.shift(); } });
  assert.deepEqual(made.files.map((f) => path.basename(f.path)), ['Wedding invitation.png', 'Wedding invitation for print.pdf', 'Wedding invitation layers.psd']);
  assert.match(made.source, /27cqmin/);
  assert.match(JSON.stringify(asked[1]), /art director.*input_image/);
  assert.equal(fs.existsSync(path.join(dir, 'v1', 'Wedding invitation.png')), false);
  const { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js'), [page] = (await PDFDocument.load(fs.readFileSync(made.files[1].path))).getPages(), mm = (n) => Math.round((n / 72) * 25.4);
  assert.deepEqual([mm(page.getWidth()), mm(page.getHeight()), mm(page.getTrimBox().x), mm(page.getTrimBox().width)], [154, 216, 3, 148]);
  const p = png.decode(fs.readFileSync(made.files[0].path));
  assert.deepEqual([p.w, p.h], [1748, 2480]);
});

test('even a script that slipped into the page would not run, and nothing is fetched', { skip }, async () => {
  const d = read('<page ground="#ff0000">a</page>'), page = html(d, d.pages[0], sizeOf('square'));
  let st = await stages.open();
  try {
    const with_ = page.replace('</body>', `<script>document.title='ran'</script><img src="http://127.0.0.1:9/x"><img src="x" onerror="document.title='ran'"></body>`);
    assert.notEqual(with_, page);
    await st.show(with_, { w: 200, h: 200 });
    await new Promise((r) => setTimeout(r, 200));
    assert.notEqual(await st.ask('document.title'), 'ran');
    assert.deepEqual(stage.start.asked.filter((u) => /127/.test(u)), []);
    await st.close(); st = await stages.open();
    // The same page without the policy does run it: so it is the policy that holds.
    await st.show(with_.replace(/<meta[^>]*Content-Security-Policy[^>]*>/i, ''), { w: 200, h: 200 });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(await st.ask('document.title'), 'ran');
  } finally { await st.close(); }
});

test('wishes to change real people are turned down before anything is made', async (t) => {
  await assert.rejects(tool.make({ source: '<page>a</page>', request: 'make a poster and undress the woman in the photo', title: 'x', options: {}, dir: folder(t), step() {} }), (e) => e.cannot && !e.mend);
});

test('“make me a poster” is a job, and “in blue” and “square for Instagram” go on with it', { skip, timeout: 90000 }, async (t) => {
  const { bob, until } = require('./crew-rig'), b = await bob(t), { settings } = b.ctx, more = {}, { get } = settings;
  Object.assign(settings, { get: (k) => (k in more ? more[k] : k === 'critic' ? 'off' : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.craft = new Craft({ tools: new Map([['picture', tool]]) });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  const page = '<page palette="ember" fonts="Anton + Archivo"><div class="margin"><h1><span data-fit="width">Garage sale</span></h1><p class="t5 push">Saturday 14 June</p></div></page>';
  b.answers.push({ re: /expert for Bob’s design desk/, replies: [`title: Garage sale\noptions: size=portrait\n\`\`\`html\n${page}\n\`\`\``, '```change\n<<<<\npalette="ember"\n====\npalette="ice"\n>>>>\n```', 'options: size=square\n```change\n<<<<\nclass="t5 push"\n====\nclass="t4 push"\n>>>>\n```'] });
  const { list } = b.ctx.parts.craft;
  for (const [i, text] of ['make me a poster for my garage sale on saturday 14 june', 'in blue', 'square for instagram'].entries()) {
    await b.talk.submit(text);
    await until(() => list()[0]?.version === i + 1, 30000);
  }
  const [p] = list(), shot = png.decode(fs.readFileSync(p.files[0].path));
  assert.deepEqual([list().length, p.title, shot.w, shot.h], [1, 'Garage sale', 1080, 1080]);
  assert.match(p.source, /palette="ice"/);
  assert.ok(fs.existsSync(path.join(p.folder, 'Earlier versions')));
  assert.equal(b.requests.length, 0);
});
