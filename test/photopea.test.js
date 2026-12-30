'use strict';
// Photopea: the address that opens it, and the script in it, which is run here against a pretend Photoshop. The real page is
// not contacted.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const zlib = require('node:zlib');
const photopea = require('../src/main/craft/picture/photopea');
const pack = require('../src/main/packs/photopea');

const inside = (url) => JSON.parse(decodeURIComponent(url.slice(url.indexOf('#') + 1)));
/** Runs a script with a document that writes down what is done to it. */
function played(code, width = 1000, height = 800) {
  const did = [], words = [];
  const doc = { width, height, artLayers: { add: () => { const l = { textItem: {} }; words.push(l); return l; } } };
  for (const f of ['resizeImage', 'resizeCanvas', 'rotateCanvas', 'flipCanvas', 'crop']) doc[f] = (...a) => did.push([f, ...a]);
  vm.runInNewContext(code, { app: { activeDocument: doc }, AnchorPosition: { MIDDLECENTER: 'mid' }, Direction: { VERTICAL: 'v', HORIZONTAL: 'h' }, LayerKind: { TEXT: 'text' }, Justification: { CENTER: 'c' }, SolidColor: function SolidColor() { this.rgb = {}; } });
  return { did: JSON.parse(JSON.stringify(did)), words };
}

test('an empty picture has the size and colour that was asked for, in a short address', () => {
  const url = photopea.address(photopea.read('new 1080x1350 color=#cc2200'));
  assert.ok(url.startsWith('https://www.photopea.com#%7B%22files%22:'));
  assert.ok(url.length < 800, String(url.length));
  const png = Buffer.from(inside(url).files[0].split(',')[1], 'base64');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350]);
  assert.ok(png.includes(Buffer.from('cc2200', 'hex')));
  const from = png.indexOf('IDAT') + 4;
  assert.equal(zlib.inflateSync(png.subarray(from, from + png.readUInt32BE(from - 8))).length, (135 + 1) * 1350);
  assert.equal(inside(photopea.address({ size: 'story' })).script, undefined);
  assert.ok(photopea.address({ size: [3840, 2160] }).length < photopea.LONGEST);
  assert.equal(photopea.address(), 'https://www.photopea.com');
});

test('steps become calls that Photoshop knows, and words stay words', () => {
  const evil = '"];app.quit();//';
  const url = photopea.address({ ...photopea.read('open https://example.com/a.png\ncrop ratio=1:1\nresize long=500\ncanvas width=120% height=100%\nrotate angle=90\nflip way=vertical'), });
  const { files, script } = inside(url);
  assert.deepEqual(files, ['https://example.com/a.png']);
  assert.deepEqual(played(script).did, [['crop', [100, 0, 900, 800]], ['resizeImage', 500, 400], ['resizeCanvas', 1200, 800, 'mid'], ['rotateCanvas', 90], ['flipCanvas', 'v']]);
  const { words: [w] } = played(photopea.script([{ op: 'text', args: { text: evil, color: '#cc2200', size: 50, at: 'top' } }]));
  assert.equal(w.textItem.contents, evil);
  assert.equal(w.textItem.color.rgb.hexValue, 'cc2200');
  assert.deepEqual([...w.textItem.position], [500, 80]);
});

test('what does not belong into an address is refused', () => {
  for (const u of ['http://example.com/a.png', 'https://localhost/a.png', 'https://192.168.1.2/a.png', 'file:///C:/a.png', 'data:image/png;base64,AAAA', 'https://me:pw@example.com/a.png', 'https://nas.local/a.png']) assert.throws(() => photopea.address({ files: [u] }), /public https/, u);
  assert.throws(() => photopea.address({ files: ['https://example.com/a.png?X-Signature=abc'] }), /private key/);
  assert.throws(() => photopea.address(photopea.read('new 100x100\nlevels black=10')), /can’t be given to Photopea/);
  assert.throws(() => photopea.address(photopea.read('new 100x100\ntext "x" font=Arial')), /not font/);
  assert.throws(() => photopea.address(photopea.read(`new 100x100\ntext "${'x'.repeat(1900)}"`)), /too much/);
  assert.throws(() => photopea.read('new 100x100\nmake it nice'), /there is no step/);
});

test('the command opens it; a file of their own only after a yes, and never within the address', async () => {
  const op = pack.ops.photopea, went = [];
  const go = async (rest, yes = true) => {
    const asked = [], batch = { notes: [], signal: new AbortController().signal, deny: (q) => { batch.denied = q; } };
    await op.run({ consent: async (q) => { asked.push(q); return { yes }; }, openUrl: async (u) => went.push(u) }, op.parse(rest), { batch });
    return { asked, batch };
  };
  const a = await go('new 300x200 | text "A | B" size=20');
  assert.equal(a.asked.length, 0);
  assert.equal(played(inside(went[0]).script).words[0].textItem.contents, 'A | B');
  const b = await go('file "C:\\Users\\me\\Pictures\\cat.jpg"');
  assert.match(b.asked[0], /cat\.jpg.*Photopea/);
  assert.equal(went[1], 'https://www.photopea.com');
  assert.match(b.batch.notes[0], /ctrl\+o/);
  const c = await go('file "C:\\Users\\me\\Pictures\\cat.jpg"', false);
  assert.ok(c.batch.denied);
  assert.equal(went.length, 2);
  assert.throws(() => op.parse('file cat.jpg'), /whole path/);
  assert.ok(pack.when.test('open it in Photopea') && !pack.when.test('open the photo in Paint'));
});
