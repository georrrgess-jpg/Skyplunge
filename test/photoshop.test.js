'use strict';
// Photoshop from the inside. There is none here: the real script runs in the stand-in of ./photoshop-pretend.js, which holds
// what is documented and what others have recorded of the rest. Whether the real one takes each descriptor is seen on a PC.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig } = require('./rig');
const { photoshop, PretendCom } = require('./photoshop-pretend');
const { perform } = require('../src/main/photoshop/jobs');
const { codeFor, literal, FILES } = require('../src/main/photoshop/script');
const { Photoshop, PhotoshopHelper } = require('../src/main/photoshop');
const { ComError } = require('../src/main/office/com-error');
const { read, OPS: STEPS, names } = require('../src/main/craft/picture/ops');
const { parseLine } = require('../src/main/parser');
const { notesFor } = require('../src/main/prompt');
const { Journal } = require('../src/main/undo/journal');
const { Back } = require('../src/main/undo/back');
const { gist } = require('../src/main/undo/tell');
const pack = require('../src/main/packs/photoshop');
const part = require('../src/main/parts/photoshop');

// --- the old language ----------------------------------------------------------------------------
/** The pieces of a script, without comments. Strict on purpose: what it can't read is a mistake as well. */
function tokens(source) {
  const out = [], re = /\s+|\/\/[^\n]*|\/\*[^]*?\*\/|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(0x[\da-f]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)|([A-Za-z_$][\w$]*)|(\/(?![*/])(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*)|(>>>=|===|!==|>>>|<<=|>>=|&&|\|\||[=!<>+\-*/%&|^]=|\+\+|--|<<|>>|[{}()[\];,<>+\-*/%&|^!~?:=.])/giy;
  while (re.lastIndex < source.length) {
    const from = re.lastIndex;
    let m = re.exec(source);
    const last = out.at(-1);
    // A slash after a value divides; only elsewhere it begins a pattern.
    if (m?.[4] && last && (last.kind === 'number' || last.kind === 'string' || (last.kind === 'word' && !/^(?:return|typeof|case|in)$/.test(last.text)) || /^[)\]]$/.test(last.text))) { re.lastIndex = from + 1; m = [source[from], , , , , source[from]]; }
    assert.ok(m, `cannot read: ${source.slice(from, from + 50)}`);
    const kind = m[1] ? 'string' : m[2] ? 'number' : m[3] ? 'word' : m[4] ? 'pattern' : m[5] ? 'sign' : '';
    if (kind) out.push({ kind, text: m[0], line: source.slice(0, from).split('\n').length });
  }
  return out;
}
const RESERVED = new Set('break case catch continue default delete do else finally for function if in instanceof new return switch this throw try typeof var void while with abstract boolean byte char class const debugger double enum export extends final float goto implements import int interface long native package private protected public short static super synchronized throws transient volatile null true false'.split(' '));
const NEWER = new Set('let const async await yield Promise Map Set Symbol JSON Proxy Reflect'.split(' '));
const NEW_METHODS = new Set('map forEach filter reduce some every includes trim startsWith endsWith padStart padEnd repeat find findIndex bind keys values entries assign isArray'.split(' '));
function complaints(source) {
  const t = tokens(source), bad = [];
  t.forEach((x, i) => {
    const before = t[i - 1]?.text, after = t[i + 1]?.text;
    if (x.kind === 'word' && NEWER.has(x.text) && before !== '.') bad.push(`${x.line}: ${x.text}`);
    if (x.kind === 'word' && before === '.' && RESERVED.has(x.text)) bad.push(`${x.line}: .${x.text}`);
    if (x.kind === 'word' && RESERVED.has(x.text) && after === ':' && /^[{,]$/.test(before) ) bad.push(`${x.line}: ${x.text}:`);
    if (x.kind === 'word' && before === '.' && after === '(' && NEW_METHODS.has(x.text) && !/^(?:B|doc)$/.test(t[i - 2]?.text)) bad.push(`${x.line}: .${x.text}()`);
    if (x.text === ',' && /^[}\])]$/.test(after || '')) bad.push(`${x.line}: a comma before ${after}`);
    if (x.kind === 'pattern' && /\\u|\(\?<|\(\?=.*\(\?<|[^a-z/][a-z]*[suy][a-z]*$/.test(x.text)) bad.push(`${x.line}: ${x.text}`);
    if (x.kind === 'string' && /[^\x20-\x7e]/.test(x.text)) bad.push(`${x.line}: a letter that is no ASCII`);
    if (x.text === '=' && after === '>') bad.push(`${x.line}: an arrow`);
    // a ? b : c ? d : e is read from the left there
    if (x.text === '?') {
      let depth = 0, colon = false;
      for (let j = i + 1; j < t.length; j++) {
        const s = t[j].text;
        if (/^[([{]$/.test(s)) depth++;
        else if (/^[)\]}]$/.test(s)) { if (!depth--) break; } else if (!depth && (s === ';' || s === ',')) break;
        else if (!depth && s === ':') { if (colon) break; colon = true; } else if (!depth && s === '?') { bad.push(`${x.line}: a choice within a choice without brackets`); break; }
      }
    }
  });
  return bad;
}
const script = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'photoshop', 'script', f), 'utf8');

test('the script keeps to the old JavaScript that Photoshop speaks', () => {
  for (const f of FILES) assert.deepEqual(complaints(script(f)), [], f);
  for (const wrong of ['let a = 1;', 'x = [1, 2,];', 'f({ a: 1, });', 'a.long', '({ class: 1 })', 'a.trim()', 'all.map(f)', 'JSON.parse(s)', 'x = () => 1;', 'a ? b : c ? d : e;', "'ö'", 'a = /[\\u2028]/;']) assert.ok(complaints(wrong).length, wrong);
  assert.throws(() => tokens('a = `x`;'));
  // indexOf is there for texts alone, so it stands in one place
  assert.equal(FILES.map(script).join('').match(/\.indexOf\(/g).length, 1);
});

test('what comes in is data, whatever it says', () => {
  const hostile = ['"; app.quit(); "', "'; app.quit(); '", '\u2028\u2029', '</script>', '\\', '\\"', '\u0000', 'ä😀', '${app}', '*/ app.quit() /*'];
  for (const s of hostile) {
    const code = literal(s);
    assert.match(code, /^"(?:[A-Za-z0-9 _.,:;=+()-]|\\u[0-9a-f]{4})*"$/);
    assert.equal(new Function(`return ${code}`)(), s);
  }
  assert.deepEqual(new Function(`return ${literal({ a: [1, -2.5, null, true], long: { x: 'y' }, no: undefined })}`)(), { a: [1, -2.5, null, true], long: { x: 'y' } });
  assert.throws(() => literal(NaN));
  assert.throws(() => literal(() => 1));
});

// --- the steps -----------------------------------------------------------------------------------
/** A Photoshop with one picture of 1000 x 800, and a way to run steps on it. */
function studio(options = {}, doc = {}) {
  const shop = photoshop(options), com = new PretendCom(shop, options.com), d = shop.open({ name: 'cat.psd', ...doc });
  const ask = (job) => perform(com, { code: codeFor({ doc: null, ...job }) });
  const go = (...lines) => { const { steps, wrong } = read(lines.join('\n'), { by: 'ps' }); assert.deepEqual(wrong, []); return ask({ do: 'run', steps: steps.map(({ op, args }) => ({ op, args })) }); };
  const well = (...lines) => { const r = go(...lines); assert.equal(r.failed, undefined, JSON.stringify(r.failed)); return r; };
  return { ...shop, com, d, ask, go, well, layer: (n) => d.everything().find((l) => l.name === n), names: () => shop.layers(d), acts: (event) => shop.app.acts.filter(([n]) => n === event).map(([, a]) => a) };
}
const box = (l) => l.bounds.map((u) => Math.round(u.value));

test('several steps are one entry in the history, and everything of the user’s is put back', () => {
  const s = studio();
  const r = s.well('crop ratio=4:5', 'levels black=12 white=240 gamma=1.1', 'text "Summer sale" font=Georgia size=60 color=#ffffff at=top layer=Title');
  assert.deepEqual(s.d.past.map((p) => p.name), ['Open', 'Bob: crop, levels, text']);
  assert.deepEqual([r.doc.w, r.doc.h, r.done, r.undo.length], [640, 800, 3, 1]);
  assert.deepEqual([s.app.displayDialogs, s.app.preferences.rulerUnits, s.app.preferences.typeUnits], [s.E.DialogModes.ERROR, s.E.Units.CM, s.E.TypeUnits.MM]);
  assert.deepEqual(s.names(), ['Title', 'levels 1', 'Background']);
  assert.deepEqual(s.layer('levels 1').f.spec.adjustment[0], { is: 'levelsAdjustment', channel: 'channel.composite', input: [12, 240], gamma: 1.1, output: [0, 255] });
  const t = s.layer('Title').f.text;
  assert.deepEqual([t.font, t.size, t.color, t.contents], ['Georgia', 60, 'ffffff', 'Summer sale']);
  assert.deepEqual(box(s.layer('Title')), [155, 32, 485, 104]); // in the middle, five parts in a hundred from the top
});

test('one undo takes all of it back, and redo brings it again', () => {
  const s = studio(), r = s.well('crop ratio=1:1', 'layer Red color=#f00', 'show layer=Background on=no');
  assert.equal(s.d.layers.at(-1).visible, false);
  const [undo] = r.undo;
  assert.equal(s.ask({ do: 'undo', doc: undo.doc, undo }).failed, undefined);
  assert.deepEqual([s.names(), s.d.s.w, s.d.layers[0].visible], [['Background'], 1000, true]); // the history itself knows nothing of what is hidden
  assert.equal(s.ask({ do: 'undo', doc: undo.doc, undo, redo: true }).failed, undefined);
  assert.deepEqual([s.names(), s.d.s.w, s.d.layers.at(-1).visible], [['Red', 'Background'], 800, false]);
  s.d.layers[0].opacity = 20; // the user goes on
  assert.match(s.ask({ do: 'undo', doc: undo.doc, undo }).failed.why, /changed since/);
  assert.match(s.ask({ do: 'undo' }).failed.why, /not by me/);
  assert.equal(s.d.layers[0].opacity, 20);
});

test('undo without a record takes back the last entry when it is Bob’s', () => {
  const s = studio();
  s.well('crop ratio=1:1');
  assert.equal(s.ask({ do: 'undo' }).failed, undefined);
  assert.equal(s.d.s.w, 1000);
});

test('a step that fails says which and why; what was done before it stays in one entry, and the rest is not done', () => {
  const s = studio(), r = s.go('crop ratio=1:1', 'mono', 'look layer=Sky opacity=20', 'resize long=200');
  assert.equal(r.done, 2);
  assert.match(r.failed.why, /no layer “Sky”; there is Black and white, Background/);
  assert.deepEqual(s.d.past.map((p) => p.name), ['Open', 'Bob: crop, mono, look, resize']);
  assert.equal(s.d.s.w, 800);
  assert.equal(s.app.displayDialogs, s.E.DialogModes.ERROR);
});

test('a layer that Photoshop makes but will not take values for does not stay behind', () => {
  const s = studio({ fails: { set: 'General Photoshop error' } }), r = s.go('levels black=10');
  assert.match(r.failed.why, /General Photoshop error/);
  assert.deepEqual(s.names(), ['Background']);
});

test('words: font, box, fit, editing and what goes wrong', () => {
  const s = studio({}, { dpi: 300 });
  s.well('text "Big words here" width=500 height=300 fit=yes layer=A at=top-left margin=10');
  let b = box(s.layer('A'));
  assert.ok(b[2] - b[0] <= 501 && b[3] - b[1] <= 300, b.join()); // within its box, at 300 dpi as well
  assert.ok(b[3] - b[1] > 200, `it uses the room: ${b.join()}`);
  assert.equal(s.d.resolution, 300);
  s.well('text "one\\ntwo" size=50 font="arial bold" layer=B x=100 y=200 align=left');
  b = box(s.layer('B'));
  assert.deepEqual(b, [100, 200, 175, 320]);
  assert.equal(s.layer('B').f.text.font, 'Arial-BoldMT');
  s.well('text "changed" edit=yes layer=B color=#00ff00');
  assert.deepEqual([s.layer('B').f.text.contents, s.layer('B').f.text.font, s.layer('B').f.text.color], ['changed', 'Arial-BoldMT', '00ff00']);
  const n = s.names().length, r = s.go('text "x" font=Georga');
  assert.match(r.failed.why, /no font “Georga” on this PC; the nearest are Georgia/);
  assert.equal(s.names().length, n);
  assert.match(s.go('text "x" edit=yes layer=Background').failed.why, /has no words in it/);
  assert.match(s.well('text "far too many words for so small a box" size=80 width=200 height=50').notes[0], /taller than their box/);
  assert.match(s.well('text "much too wide a line for this" size=200').notes[0], /reach out of the picture/);
});

test('hostile words end up as words, in the layer and in its name', () => {
  const s = studio(), words = '; app.quit(); \u2028 </script> \\ \' + x';
  s.app.quit = () => assert.fail('it ran');
  const r = s.ask({ do: 'run', steps: [{ op: 'text', args: { text: `"${words}"`, layer: words, size: 20 } }] });
  assert.equal(r.failed, undefined);
  assert.equal(s.d.layers[0].f.text.contents, `"${words}"`);
  assert.equal(s.d.layers[0].name, words);
});

test('light for the whole picture stays below the words, for one layer it is clipped to that', () => {
  const s = studio();
  s.well('text "Hi" layer=Title', 'curves points="0,0 64,52 255,255" channel=green layer=Title', 'exposure stops=0.5', 'temperature warm=30', 'curves points="0,0 255,240" layer=Title');
  assert.deepEqual(s.names(), ['curves 1', 'curves 1', 'Title', 'Temperature', 'exposure 1', 'Background']);
  assert.deepEqual(s.d.layers.map((l) => l.grouped), [true, true, false, false, false, false]);
  assert.deepEqual(s.d.layers[1].f.spec.adjustment[0].channel, 'channel.grain');
  assert.deepEqual(s.layer('Temperature').f.spec.midtoneLevels.map((n) => n + 0), [9, 0, -12]);
  s.well('group Words layers=Title', 'mono layer=Words');
  assert.deepEqual(s.names(), ['Words', 'Temperature', 'exposure 1', 'Background']);
  assert.deepEqual(s.d.layers[0].layers.map((l) => [l.name, l.grouped]), [['Black and white', false], ['curves 1', true], ['curves 1', true], ['Title', false]]);
  assert.equal(s.d.layers[0].blendMode, s.E.BlendMode.NORMAL);
});

test('levels auto=yes goes by the tones of the picture', () => {
  const s = studio();
  assert.match(s.well('levels auto=yes').notes[0], /black is at 20 and white at 220/);
  assert.deepEqual(s.d.layers[0].f.spec.adjustment[0].input, [20, 220]);
});

test('every kind of adjustment and fill gets the values it was given', () => {
  const s = studio();
  s.well('hue hue=-20 saturation=10 lightness=5', 'vibrance vibrance=30', 'brightness brightness=20 contrast=-80', 'mono red=60 tint=#ffeecc', 'gradient from=#000000 to=#ff8800 as=map', 'gradient from=#000000 to=#ffffff opacity=30 blend=soft-light', 'tint color=#ff0000', 'levels channel=red black=5');
  const of = (n) => s.layer(n).f;
  assert.deepEqual(of('hueSaturation 1').spec.adjustment[0], { is: 'hueSatAdjustmentV2', hue: -20, saturation: 10, lightness: 5 });
  assert.deepEqual(of('vibrance 1').spec, { is: 'vibrance', vibrance: 30, saturation: 0 });
  assert.equal(of('brightnessEvent 1').spec.center, -50);
  assert.deepEqual([of('Black and white').spec.red, of('Black and white').spec.useTint, of('Black and white').spec.tintColor.grain], [60, true, 238]);
  assert.deepEqual(of('Gradient map').spec.gradient.colors.map((c) => [c.location, c.color.red]), [[0, 0], [4096, 255]]);
  assert.deepEqual([of('Gradient').opacity, of('Gradient').blendMode], [30, s.E.BlendMode.SOFTLIGHT]);
  assert.deepEqual([of('Tint').opacity, of('Tint').blendMode], [40, s.E.BlendMode.COLORBLEND]);
  assert.match(s.go('levels black=200 white=100').failed.why, /black has to be lower/);
});

test('each blend mode of the language has its counterpart', () => {
  const s = studio();
  s.well('layer L color=#fff');
  for (const b of STEPS.look.args.blend.say.replace('one of ', '').split(', ')) s.well(`look layer=L blend=${b}`);
});

test('filters go onto a smart object, are never put on words, and spots are healed on a layer of their own', () => {
  const s = studio();
  s.well('text "Hi" layer=Title', 'raw exposure=0.5 shadows=30', 'sharpen', 'blur radius=4', 'tones shadows=20 highlights=-30', 'noise amount=3', 'heal x=100 y=10% size=40', 'vignette');
  assert.deepEqual(s.names(), ['Title', 'Vignette', 'Retouch', 'Background']);
  const photo = s.layer('Background').f;
  assert.equal(photo.kind, s.E.LayerKind.SMARTOBJECT);
  assert.deepEqual(photo.filters.map((x) => x[0]), ['Camera Raw', 'Unsharp Mask', 'Gaussian Blur', 'Shadows/Highlights', 'Add Noise']);
  assert.deepEqual([photo.filters[0][1]['%Ex12'], photo.filters[0][1]['%Sh12'], photo.filters[0][1]['%Cr12']], [0.5, 30, 0]);
  assert.equal(photo.filters[3][1].highlightMode.amount, '30 percentUnit');
  assert.deepEqual(s.layer('Retouch').f.healed, [80, 60, 120, 100]);
  assert.equal(s.layer('Retouch').f.cleared, true);
  assert.equal(s.d.sel, null);
  const photoOf = () => s.layer('Background').f;
  s.well('blur radius=2');
  assert.equal(photoOf().filters.length, 6); // and not the dark edges, which came last
  assert.match(s.go('blur radius=5 kind=lens').failed.why, /plain layer of pixels/);
});

test('a layer keeps the effects it has when it gets one more', () => {
  const s = studio();
  s.well('text "Hi" layer=Title', 'shadow distance=5 size=9 angle=45', 'stroke color=#ffffff size=4', 'glow', 'fillstyle from=#000 to=#fff');
  const fx = s.layer('Title').f.effects;
  assert.deepEqual(Object.keys(fx).filter((k) => !['is', 'scale'].includes(k)), ['dropShadow', 'frameFX', 'outerGlow', 'gradientFill']);
  assert.deepEqual([fx.dropShadow.blur, fx.dropShadow.localLightingAngle, fx.frameFX.style, fx.scale], ['9 pixelsUnit', '45 angleUnit', 'outsetFrame', '100 percentUnit']);
});

test('the background goes away behind a mask, one way or the other', () => {
  const s = studio();
  s.well('cutout');
  assert.deepEqual([s.layer('Background').f.mask, s.layer('Background').f.bg], ['removeBackground', false]);
  assert.match(s.go('cutout').failed.why, /has a mask already/);
  s.well('mask layer=Background from=none');
  assert.equal(s.layer('Background').f.mask, '');
  const old = studio({ version: '20.0.4' });
  old.well('cutout');
  assert.equal(old.layer('Background').f.mask, 'revealSelection');
  assert.equal(old.acts('removeBackground').length, 0);
  const second = studio({ fails: { removeBackground: 'no network' } });
  second.well('cutout');
  assert.equal(second.layer('Background').f.mask, 'revealSelection');
  const none = studio({ fails: { removeBackground: 'no network' }, subject: false }).go('cutout');
  assert.match(none.failed.why, /did not find a main thing.*Remove Background did not work either.*color=#rrggbb/);
  const plain = studio();
  plain.well('cutout color=#ffffff tolerance=30');
  assert.equal(plain.acts('colorRange')[0].fuzziness, 30);
});

test('what a version is too old for is said', () => {
  const old = studio({ version: '18.1' });
  assert.match(old.go('subject').failed.why, /needs Photoshop 19 or newer; this is 18\.1/);
  assert.match(old.go('select what=box width=50 height=50', 'generate "clouds"').failed.why, /Generative Fill needs Photoshop 25/);
});

test('generative fill needs a selection and sends the words as they are', () => {
  const s = studio();
  assert.match(s.go('generate "clouds"').failed.why, /select something first/);
  s.well('select what=box x=0 y=0 width=100 height=100', 'generate "soft clouds"');
  const [a] = s.acts('syntheticFill');
  assert.deepEqual([a.prompt, a.serviceID, a.workflowType, a.serviceOptionsList.clio.gi_PROMPT], ['soft clouds', 'clio', 'in_painting', 'soft clouds']);
  s.well('expand width=1200 height=1000');
  assert.deepEqual([s.d.s.w, s.d.s.h, s.acts('syntheticFill')[1].workflowType], [1200, 1000, 'out_painting']);
  assert.match(s.go('expand width=500 height=500').failed.why, /larger than the picture/);
  assert.match(studio({ fails: { syntheticFill: 'You are offline' } }).go('select what=all', 'generate "x"').failed.why, /offline.*signed in/);
});

test('crop, canvas, straighten, resize and what they refuse', () => {
  const s = studio();
  s.well('straighten angle=2');
  assert.ok(s.d.s.w < 1000 && s.d.s.h < 800 && Math.abs(s.d.s.w / s.d.s.h - 1.25) < 0.01);
  s.well('resize long=500', 'canvas width=600 height=600 color=#112233');
  assert.deepEqual([s.d.s.w, s.d.s.h, s.d.s.edge], [600, 600, '112233']);
  assert.equal(s.app.backgroundColor.rgb.hexValue, '000000');
  assert.match(s.go('crop width=2000 height=100').failed.why, /larger than the picture/);
  assert.match(s.go('crop width=100 height=100 x=550 y=0').failed.why, /reaches out/);
  assert.match(s.go('crop').failed.why, /crop needs/);
  assert.match(s.go('resize percent=1000', 'resize percent=1000').failed.why, /30000 a side/);
  s.well('crop width=100 height=50 at=bottom-right');
  assert.deepEqual([s.d.s.w, s.d.s.h], [100, 50]);
});

test('layers: order with what is clipped to them, copies, groups, hidden ones, the last one', () => {
  const s = studio();
  s.well('layer A color=#f00', 'layer B color=#0f0', 'pick A', 'mono', 'order to=top');
  assert.deepEqual(s.names(), ['Black and white', 'A', 'B', 'Background']);
  s.well('order to=down layer=A');
  assert.deepEqual([s.names(), s.d.layers[1].grouped], [['B', 'Black and white', 'A', 'Background'], true]);
  s.well('order to=up layer=A');
  assert.deepEqual(s.names(), ['Black and white', 'A', 'B', 'Background']);
  s.well('order to=bottom layer=A');
  assert.deepEqual(s.names(), ['B', 'Black and white', 'A', 'Background']); // never below the background
  s.well('show layer=B on=no', 'look layer=B opacity=40', 'copy layer=B to=C');
  assert.equal(s.layer('B').visible, false); // picking it would have shown it
  s.well('group G layers="Background | C"', 'group H layers="G | B"');
  assert.deepEqual([s.names(), s.layer('H').layers.map((l) => l.name)], [['H', 'Black and white', 'A'], ['G', 'B']]);
  s.well('delete H', 'delete "Black and white"');
  assert.match(s.go('delete A').failed.why, /only layer/);
  const l = studio();
  l.d.layers[0].f.allLocked = true;
  assert.match(l.go('move at=top').failed.why, /is locked/);
});

test('a layer can be meant by a part of its name or its number', () => {
  const s = studio();
  s.well('layer "Red box" color=#f00', 'layer "Red ball" color=#f00', 'look layer=ball opacity=10', 'look layer=2 opacity=20');
  assert.deepEqual([s.layer('Red ball').opacity, s.layer('Red box').opacity], [10, 20]);
  assert.match(s.go('look layer=red opacity=5').failed.why, /several layers fit/);
});

const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-craft-ps-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };

test('pictures are placed, replaced and opened, an open one only once', (t) => {
  const dir = temp(t), logo = path.join(dir, 'my 100%20 logo.png'), s = studio();
  fs.writeFileSync(logo, 'x');
  s.well(`place "${logo}" at=bottom-right width=100 layer=Logo`);
  assert.deepEqual(box(s.layer('Logo')), [900, 725, 1000, 800]);
  s.well(`place "${logo}" width=200 height=200 fit=cover x=10 y=10 layer=Tile`);
  assert.equal(s.layer('Tile').f.mask, 'revealSelection');
  s.well(`replace "${logo}" layer=Logo`);
  assert.equal(s.layer('Logo').name, 'Logo');
  const b = box(s.layer('Logo'));
  assert.ok(Math.abs((b[0] + b[2]) / 2 - 950) <= 1 && b[2] - b[0] >= 99, b.join());
  assert.match(s.go(`replace "${logo}" layer=Background`).failed.why, /no smart object/);
  const r = s.well(`open "${logo}"`, 'mono');
  assert.equal(r.doc.full, logo);
  assert.equal(s.app.activeDocument.name, 'my 100%20 logo.png'); // what was to be opened is to be seen
  assert.equal(s.d.past.length, 4);
  assert.match(s.well(`open "${logo}"`).notes[0], /open already/);
  assert.equal(s.app.documents.length, 2);
  assert.match(s.go(`open "${path.join(dir, 'none.png')}"`).failed.why, /no file/);
});

test('whoever looks at another picture meanwhile gets it back, and the job stays with its own', () => {
  const s = studio(), other = s.open({ name: 'other.psd' });
  const r = s.ask({ do: 'run', doc: { id: s.d.id, name: 'cat.psd' }, steps: [{ op: 'mono', args: {} }] });
  assert.equal(r.failed, undefined);
  assert.deepEqual([s.names(), s.layers(other), s.app.activeDocument], [['Black and white', 'Background'], ['Background'], other]);
  assert.match(s.ask({ do: 'state', doc: { id: 7, name: 'gone.psd' } }).failed.why, /“gone\.psd” is not open any more/);
});

test('it stops between two steps when it is told to', (t) => {
  const stop = path.join(temp(t), 'stop'), s = studio({ onStep: (name) => name === 'Crop' && fs.writeFileSync(stop, '') });
  const r = s.ask({ do: 'run', stop, steps: read('crop ratio=1:1\nmono\nmono', { by: 'ps' }).steps });
  assert.deepEqual([r.stopped, r.done, r.undo.length, s.names()], [true, 1, 1, ['Background']]);
});

test('an action that is not there', () => {
  const s = studio();
  s.well('action Vintage set="My set"');
  assert.match(s.go('action Old set="My set"').failed.why, /just as in the Actions panel/);
});

test('all steps of the language that name Photoshop are there', () => {
  const s = photoshop();
  s.run(FILES.map(script).join('\n'));
  const there = s.run('var all = []; for (var k in BobPs.step) all.push(k); all.join(" ")').split(' ');
  assert.deepEqual(names('ps').filter((n) => !there.includes(n) && !['undo', 'export', 'save', 'batch'].includes(n)), []);
});

// --- finding the program ---------------------------------------------------------------------------
test('without Photoshop, with a closed one and with a busy one', () => {
  const s = photoshop(), code = codeFor({ do: 'state' }), failing = (how, job = {}) => { try { perform(new PretendCom(s, how), { code, ...job }); } catch (e) { return e; } return null; };
  assert.equal(failing({ installed: false }).code, 'missing');
  assert.equal(failing({ runs: false }).code, 'closed');
  assert.equal(failing({ busy: true }).code, 'busy');
  assert.match(failing({ busy: true }).message, /open dialog/);
  const com = new PretendCom(s, { runs: false });
  assert.match(perform(com, { code, start: true }).failed.why, /no picture is open/);
  assert.equal(com.started, 1);
});

// --- around it -------------------------------------------------------------------------------------
/** Bob with the part, a pretend Photoshop in front and a folder for pictures. */
function bob(t, options = {}) {
  const s = studio(options, options.doc), dir = temp(t), r = rig(t, options.rig), journal = new Journal(path.join(dir, 'journal'));
  let job = null;
  r.input.windows = options.windows || [{ id: 1, title: 'cat.psd', exe: 'Photoshop', front: true }];
  r.agent.on('begin', ({ text }) => (job = journal.begin({ text, how: 'job' })));
  r.agent.on('finished', () => (job = null));
  const helper = { missing: new Set(), asked: [], async ask(j, { signal } = {}) {
    helper.asked.push(j);
    if (signal?.aborted) throw new ComError('stopped', 'it was stopped');
    try { return perform(s.com, structuredClone(j)); } catch (e) { if (e.code === 'missing') helper.missing.add(j.app); throw e; }
  } };
  const ctx = { app: { getPath: () => dir }, agent: r.agent, talk: r.talk, input: r.input, parts: { undo: { inside: { journal, current: () => job } } } };
  const { shop } = part(ctx, { helper, on: true, there: () => true }).inside, back = new Back(journal, { office: async (x, how) => shop.way(x, how) });
  t.after(() => { pack.shop = null; });
  const go = async (...lines) => { r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' }); r.agent.send('do it in Photoshop'); await r.idle(); return r.lastText(); };
  return { ...s, ...r, r, s, dir, shop, helper, journal, back, go };
}

test('the model works in one line, reads what came of it and undo takes it back', async (t) => {
  const b = bob(t);
  assert.match(await b.go('photoshop crop ratio=1:1; text "Hello; you" layer=Title; shadow'), /Done in “cat\.psd”, now 800x800: crop, text, shadow\./);
  assert.equal(b.layer('Title').f.text.contents, 'Hello; you');
  const [job] = b.journal.jobs;
  assert.deepEqual(gist(job.steps), ['Changed “cat.psd”']);
  assert.equal((await b.back.run(job)).does.length, 1);
  assert.deepEqual([b.names(), b.d.s.w], [['Background'], 1000]);
  assert.equal((await b.back.run(job, { redo: true })).does.length, 1);
  b.d.layers[0].opacity = 50;
  assert.match((await b.back.run(job)).left[0].why, /changed since/);
});

test('the model gets the layers as a list, and the picture itself', async (t) => {
  const b = bob(t);
  b.s.well('text "Hello" layer=Title size=40', 'group Top layers=Title', 'layer Shade color=#000 opacity=30 blend=multiply', 'show layer=Shade on=no');
  const text = await b.go('photoshop state');
  assert.match(text, /“cat\.psd”, 1000x800, 72 dpi, RGB, not saved\. Nothing is selected\./);
  assert.match(text, /1 “Shade” pixels at 0,0 1000x800, active, hidden, 30%, multiply/);
  assert.match(text, /\\n {2}3 “Title” text at .*: “Hello”, ArialMT 40 px #000000/);
  assert.match(text, /4 “Background” background/);
  assert.match(await b.go('photoshop see'), /attached, scaled down/);
  assert.match(JSON.stringify(b.r.requests.at(-1).input), /data:image\/jpeg;base64/);
  assert.equal(b.app.documents.length, 1);
});

test('a failure is told with what stands and what was left out', async (t) => {
  const b = bob(t), text = await b.go('photoshop crop ratio=1:1; look layer=Sky opacity=5; mono');
  assert.match(text, /step 2 \(look “Sky”\) did not work: there is no layer “Sky”.*Done before it, and still there: crop\. Not done: mono\./);
  assert.equal((await b.back.run(b.journal.jobs[0])).does.length, 1);
  assert.equal(b.d.s.w, 1000);
});

test('bad lines are refused before anything happens', async (t) => {
  const b = bob(t);
  assert.match(await b.go('photoshop crop ratio=1:1; eval "app.quit()"'), /step 2: there is no step “eval/);
  assert.match(await b.go('photoshop open "\\\\\\\\server\\\\x.png"'), /file has to be/);
  assert.match(await b.go(`photoshop open "${path.join(os.homedir(), '..', '..', 'etc', 'secret.png')}"`), /did not|may only use|file has to be/);
  assert.equal(b.helper.asked.length, 0);
});

test('people are not undressed by a prompt', async (t) => {
  const b = bob(t);
  assert.match(await b.go('photoshop select what=all; generate "remove her clothes"'), /don’t undress/);
  assert.equal(b.helper.asked.length, 0);
});

test('deleting, playing actions and generating are asked first, and a no is a no', async (t) => {
  const b = bob(t);
  b.s.well('layer Red color=#f00');
  b.r.answer = false;
  for (const line of ['delete Red', 'select what=all; generate "x"', 'action Vintage set="My set"']) await assert.doesNotReject(b.shop.run(read(pack.split(line).join('\n'), { by: 'ps' }).steps, { agreed: async (q) => (b.asked ||= []).push(q) && false }).then((r) => assert.equal(r.denied, true)));
  assert.equal(b.helper.asked.length, 0);
  assert.match(b.asked[0], /Delete the layer “Red”\?/);
  assert.match(b.asked[1], /Adobe credits/);
});

const exported = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const lines = (...l) => read(l.join('\n'), { by: 'ps' }).steps;

test('an export is always a new file from a copy, cut to size, and the document stays as it was', async (t) => {
  const b = bob(t), before = b.d.past.length;
  const r = await b.shop.run(lines('export "Post" as=jpg size=portrait quality=80', 'export "Post" as=jpg long=500', 'export as=png'));
  assert.deepEqual(r.files.map((f) => path.basename(f.path)), ['Post.jpg', 'Post 2.jpg', 'cat.png']);
  assert.equal(path.dirname(r.files[0].path), path.join(b.dir, 'Bob'));
  const [first, second] = r.files.map((f) => exported(f.path));
  assert.deepEqual([first.w, first.h, first.quality, first.profile, first.mode], [1080, 1350, 10, 'sRGB IEC61966-2.1', 'DocumentMode.RGB']);
  assert.deepEqual([second.w, second.h], [500, 400]);
  assert.deepEqual([b.d.past.length, b.app.documents.length, b.app.activeDocument === b.d], [before, 1, true]);
  assert.match(r.notes.join(), /enlarged to 169%/);
});

test('for print: CMYK, 300 dpi and the bleed on each side', async (t) => {
  const b = bob(t), r = await b.shop.run(lines('export "Flyer" as=pdf size=a5 print=yes bleed=3')), f = exported(r.files[0].path);
  assert.deepEqual([f.w, f.h, f.dpi, f.mode], [1748 + 70, 2480 + 70, 300, 'DocumentMode.CMYK']);
  await assert.rejects(b.shop.run(lines('export as=png print=yes')), /CMYK, which png can’t hold/);
  const w = await b.shop.run(lines('export as=webp'));
  assert.equal(exported(w.files[0].path).as, 'WebPFormat');
  await assert.rejects(bob(t, { version: '22.0' }).shop.run(lines('export as=webp')), /needs Photoshop 23/);
});

test('a picture from the disk gets its export beside it, and saving over it is asked', async (t) => {
  const dir = temp(t), file = path.join(dir, 'cat.psd');
  fs.writeFileSync(file, 'original');
  const b = bob(t, { doc: { file } });
  const r = await b.shop.run(lines('mono', 'export as=jpg'));
  assert.equal(r.files[0].path, path.join(dir, 'cat.jpg'));
  assert.equal((await b.shop.run(lines('save'), { agreed: async () => false })).denied, true);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  let q = '';
  assert.equal((await b.shop.run(lines('save'), { agreed: async (x) => { q = x; return true; } })).saved, file);
  assert.match(q, /Save over the file “cat\.psd”\?/);
  await assert.rejects(bob(t).shop.run(lines('mono', 'save')), /never saved/);
});

test('only pictures from the usual folders or that were named may be used', async (t) => {
  const b = bob(t), far = fs.mkdtempSync(path.join(os.tmpdir(), 'elsewhere-')), file = path.join(far, 'a.png');
  t.after(() => fs.rmSync(far, { recursive: true, force: true }));
  fs.writeFileSync(file, 'x');
  await assert.rejects(b.shop.run(lines(`place "${file}"`)), /only use pictures that you name/);
  assert.equal((await b.shop.run(lines(`place "${file}"`), { known: `put ${file} on it` })).done[0], 'place');
});

test('a whole folder: results in a new one, originals untouched, failures counted', async (t) => {
  const b = bob(t), dir = path.join(b.dir, 'shots');
  fs.mkdirSync(dir);
  for (const n of ['b.png', 'a10.jpg', 'a2.jpg', 'broken.jpg', 'notes.txt']) fs.writeFileSync(path.join(dir, n), n);
  const steps = [];
  const r = await b.shop.run(lines(`batch "${dir}"`, 'crop ratio=1:1', 'mono'), { known: `all in ${dir}`, step: (x) => steps.push(x) });
  assert.deepEqual(r.files.map((f) => path.basename(f.path)), ['a2.jpg', 'a10.jpg', 'b.png']);
  assert.match(path.basename(r.folder), /^Bob \d{4}-\d\d-\d\d$/);
  assert.deepEqual([r.failed.length, r.failed[0].name, r.total], [1, 'broken.jpg', 4]);
  assert.equal(fs.readFileSync(path.join(dir, 'b.png'), 'utf8'), 'b.png');
  assert.equal(b.app.documents.length, 1);
  assert.equal(steps.at(-1), 'Picture 4 of 4');
  assert.match(pack.report(r), /3 of 4 pictures are done, in .*originals are untouched\. 1 failed: broken\.jpg/);
  const again = await b.shop.run(lines(`batch "${dir}"`, 'export as=webp long=300'), { known: dir });
  assert.match(again.folder, / 2$/);
  assert.deepEqual([exported(again.files[0].path).w, again.files.length], [300, 3]);
  await assert.rejects(b.shop.run(lines(`batch "${dir}"`, 'save'), { known: dir }), /not for a whole folder/);
  await assert.rejects(b.shop.run(lines(`batch "${path.join(b.dir, 'none')}"`, 'mono'), { known: path.join(b.dir, 'none') }), /there is no folder/);
  await assert.rejects(b.shop.run(lines(`batch "${dir}"`, 'mono')), /only use folders that you name/);
});

test('a folder is stopped between two pictures', async (t) => {
  const b = bob(t), dir = path.join(b.dir, 'shots'), stop = new AbortController();
  fs.mkdirSync(dir);
  for (const n of ['1.jpg', '2.jpg', '3.jpg']) fs.writeFileSync(path.join(dir, n), n);
  const r = await b.shop.run(lines(`batch "${dir}"`, 'mono'), { known: dir, signal: stop.signal, step: (x) => /3 of 3/.test(x) && stop.abort() });
  assert.deepEqual([r.stopped, r.files.length, b.app.documents.length], [true, 2, 1]);
  assert.match(pack.report(r), /2 of 3 .*It was stopped before the rest/);
});

test('Bob’s own undo line, twice', async (t) => {
  const b = bob(t);
  await b.shop.run(lines('crop ratio=1:1'));
  await b.shop.run(lines('mono'));
  await b.shop.run(lines('undo'));
  assert.deepEqual([b.names(), b.d.s.w], [['Background'], 800]);
  await b.shop.run(lines('undo'));
  assert.equal(b.d.s.w, 1000);
  await assert.rejects(b.shop.run(lines('undo')), /not by me/);
});

test('the lines are told when Photoshop is meant and there', (t) => {
  const b = bob(t), has = (o) => notesFor(o).some((n) => n.key === 'photoshop-inside');
  assert.ok(has({ text: 'make the title in Photoshop bigger' }) && has({ app: 'photoshop' }) && has({ text: 'open poster.psd' }));
  assert.ok(!has({ text: 'was this photoshopped?' }) && !has({ text: 'crop my photo' }));
  b.helper.missing.add('photoshop');
  assert.ok(!has({ text: 'make the title in Photoshop bigger' }) && !has({ app: 'photoshop' }));
  assert.equal(pack.manual('in Photoshop'), '');
});

test('what the model reads fits the language, and holds all of it', () => {
  assert.ok(pack.lines.length < 3100, String(pack.lines.length));
  for (const n of names('ps')) {
    assert.match(pack.lines, new RegExp(`(?:^|[\\s;(])${n}(?= |;|$|\\n)`, 'm'), n);
    for (const a of Object.keys(STEPS[n].args)) if (a !== STEPS[n].main && a !== 'layer' && STEPS[n].args[a]) assert.match(pack.lines, new RegExp(`\\b${a}=`), `${n} ${a}=`);
  }
  for (const line of ['crop ratio=4:5 at=top', 'text "a\\nb; c" font=Georgia size=120', 'curves points="0,0 64,54 192,204 255,255"', 'batch "C:\\Users\\me\\Pictures\\new"; mono; export as=jpg long=2000', 'export "N" as=pdf size=a4 print=yes bleed=3']) assert.equal(parseLine(`photoshop ${line}`).do, 'run', line);
  assert.deepEqual(parseLine('photoshop text "a; b"; mono').steps.map((x) => x.op), ['text', 'mono']);
  assert.equal(parseLine('photoshop open "C:\\new\\table.png"').steps[0].args.file, 'C:\\new\\table.png');
  assert.equal(parseLine('photoshop: state').do, 'state');
  assert.throws(() => parseLine('photoshop dance'), /there is no step “dance”/);
});

test('a few sentences are done on the spot', async (t) => {
  const of = part.wishOf;
  for (const [said, line] of Object.entries({ 'remove the background': 'cutout', 'Please remove the background from this photo.': 'cutout', 'export this as png': 'export as=png', 'save this picture as a JPEG please': 'export as=jpg', 'hide this layer': 'show on=no', 'make this layer invisible': 'show on=no', 'make this layer visible': 'show on=yes', 'make it black and white': 'mono', 'crop this to a square': 'crop ratio=1:1', 'crop it to 4 by 5': 'crop ratio=4:5', 'flip the picture vertically': 'flip way=vertical' })) assert.equal(of(said)?.line, line, said);
  assert.ok(of('what layers are there?').layers);
  for (const no of ['remove the background music', 'remove the background and add a sky', 'export this as png to my desktop', 'how do I remove the background', 'save this', 'hide this window', 'make the title black and white', 'crop it', 'save the document as pdf in word']) assert.equal(of(no), null, no);
  const b = bob(t);
  await b.talk.start();
  b.talk.submit('remove the background');
  await b.r.idle();
  assert.equal(b.layer('Background').f.mask, 'removeBackground');
  assert.equal(b.r.requests.length, 0);
});

test('a second one beside the first has a picture of its own', async (t) => {
  const b = bob(t);
  await b.shop.run(lines('mono'));
  const mine = b.shop.apart();
  assert.equal(mine.pin, null);
  mine.pin = { id: 1 };
  assert.equal(b.shop.pin.name, 'cat.psd');
});

test('the helper waits as long as the job says, and its words are about Photoshop', async () => {
  const worker = () => ({ on(n, f) { if (n === 'error') this.err = f; }, once() {}, unref() {}, terminate() {}, postMessage() { setTimeout(() => this.err(new Error('no koffi')), 5); } });
  const helper = new PhotoshopHelper({ make: worker }), quiet = console.error;
  console.error = () => {};
  try { await assert.rejects(helper.ask({ do: 'state', limit: 500 }), /can’t reach Photoshop/); } finally { console.error = quiet; }
  assert.equal(helper.limit, 500);
  const silent = new PhotoshopHelper({ make: () => ({ on() {}, once() {}, unref() {}, terminate() {}, postMessage() {} }) });
  await assert.rejects(silent.ask({ do: 'state', limit: 20 }), (e) => e.code === 'slow');
});
