'use strict';
// The one small language in which photo work is written, whoever does it: Photoshop from the inside (./photoshop) or GIMP
// without a window (./gimp). One step per line, `name "words" key=value key=value`:
//
//   open "C:\Users\me\Pictures\cat.jpg"
//   crop ratio=4:5
//   levels black=12 white=240 gamma=1.1
//   text "Summer sale" font=Georgia size=120 color=#ffffff at=top layer=Title
//
// It is no code: each name and each value is looked up in the table below, and what is not in it is refused with a word on
// how to put it right. So nothing that a model writes ever becomes a part of a script.
const { FILE } = require('./files');

const BLENDS = ['normal', 'dissolve', 'darken', 'multiply', 'color-burn', 'linear-burn', 'lighten', 'screen', 'color-dodge', 'linear-dodge', 'overlay', 'soft-light', 'hard-light', 'vivid-light', 'linear-light', 'pin-light', 'hard-mix', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
const PLACES = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
const FORMATS = ['png', 'jpg', 'webp', 'tif', 'pdf', 'psd'];
/** Sizes by name, in pixels; the printed ones at 300 dpi. ./sizes.js has more of them, for designs. */
const { SIZES } = require('./sizes');

// The kinds of value. Each gives the value back in its plain form or throws in words that help.
const num = (min, max) => ({ say: `a number from ${min} to ${max}`, read: (w) => { const v = w.replace(max === 100 ? /\s*(?:px|%)$/ : /\s*px$/, '').replace(/^\+/, ''), n = Number(v); if (!/^-?\d+(?:\.\d+)?$/.test(v) || n < min || n > max) throw 0; return n; } });
const one = (list) => ({ say: `one of ${list.join(', ')}`, read: (v) => { const s = v.toLowerCase().replace(/[ _]/g, '-'); if (!list.includes(s)) throw 0; return s; } });
const yes = { say: 'yes or no', read: (v) => { if (!/^(?:yes|no|on|off|true|false)$/i.test(v)) throw 0; return /^(?:yes|on|true)$/i.test(v); } };
const words = (most = 2000) => ({ say: 'words in quotes', read: (v) => { if (!v.trim() || v.length > most) throw 0; return v; } });
const colour = { say: 'a colour as #rrggbb', read: (v) => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v); if (!m) throw 0; return `#${m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]}`.toLowerCase(); } };
/** A length: 120 is pixels, 12% a share of the picture. Kept as { px } or { part }. */
const len = (min = 0) => ({ say: 'pixels such as 120, or a share such as 12%', read: (v) => { const m = /^(-?\d+(?:\.\d+)?)(px|%)?$/.exec(v); if (!m || Number(m[1]) < min) throw 0; return m[2] === '%' ? { part: Number(m[1]) / 100 } : { px: Number(m[1]) }; } });
const pair = (min, max, say) => ({ say, read: (v) => { const m = /^(\d+(?:\.\d+)?)\s*[x:×]\s*(\d+(?:\.\d+)?)$/i.exec(v), p = m && [Number(m[1]), Number(m[2])]; if (!p || p.some((n) => n < min || n > max)) throw 0; return p; } });
// Only a name, as the user has said it, will do where GIMP is at work: ../tools/photo.js looks for it in their folders.
const BARE = /^[^<>"|?*:\\/\x00-\x1f]+$/;
const file = (ends, say) => ({ say, read: (v, { by } = {}) => { if (!(FILE.test(v) || (by === 'gimp' && BARE.test(v))) || !ends.test(v)) throw 0; return v; } });
const IMAGE = /\.(?:png|jpe?g|webp|tiff?|bmp|gif|psd|psb|xcf|heic|dng|cr[23]|nef|arw|raf|orf|rw2|avif)$/i;
const point = { say: '0 to 255 pairs such as 0,0 64,50 192,210 255,255', read: (v) => { const p = v.trim().split(/\s+/).map((s) => /^(\d{1,3}),(\d{1,3})$/.exec(s)?.slice(1).map(Number)); if (p.length < 2 || p.length > 14 || p.some((q, i) => !q || q.some((n) => n > 255) || (i && q[0] <= p[i - 1][0]))) throw 0; return p; } };

const layer = words(120), pct = num(-100, 100), opacity = num(0, 100), at = one(PLACES), rgb = one(['rgb', 'red', 'green', 'blue']), channel = { ...rgb, read: (v) => rgb.read(/^(?:value|all|master|composite|luminosity)$/i.test(v) ? 'rgb' : v) };
// `!` in front of the kind: has to be there. `main` is what stands in quotes without a name.
const need = (kind) => ({ ...kind, need: true });
const M = 'ps gimp', PS = 'ps', G = 'gimp';

/** name: { by: who can do it, main: the name of the value in quotes, args, says: a few words for the model, asks: what is asked before it } */
const OPS = {
  // --- files and the canvas
  open: { by: M, main: 'file', args: { file: need(file(IMAGE, 'the whole path of a picture')) }, says: 'opens a picture' },
  new: { by: M, main: 'name', args: { name: words(80), size: need(pair(1, 30000, 'width x height such as 1080x1350')), color: colour, dpi: num(36, 1200) }, says: 'an empty one' },
  place: { by: M, main: 'file', args: { file: need(file(IMAGE, 'the whole path of a picture')), layer, at, width: len(1), height: len(1), x: len(-30000), y: len(-30000), fit: one(['contain', 'cover']) }, says: 'another picture as a layer (a smart object in Photoshop)' },
  resize: { by: M, args: { width: len(1), height: len(1), long: num(1, 30000), percent: num(1, 1000), dpi: num(36, 1200) }, says: 'long= is the longer side; one side alone keeps the shape' },
  crop: { by: M, args: { ratio: pair(0.05, 100, 'a shape such as 4:5'), width: len(1), height: len(1), x: len(), y: len(), at, trim: yes }, says: 'to a shape or a box; trim=yes cuts empty edges off' },
  canvas: { by: M, args: { width: need(len(1)), height: need(len(1)), at, color: colour }, says: 'more or less room round it' },
  straighten: { by: M, args: { angle: need(num(-45, 45)), crop: yes }, says: 'degrees, clockwise' },
  rotate: { by: M, args: { angle: need(one(['90', '180', '270'])) }, says: 'the whole picture' },
  flip: { by: M, args: { way: need(one(['horizontal', 'vertical'])), layer }, says: '' },
  // --- layers
  layer: { by: M, main: 'name', args: { name: need(layer), color: colour, opacity, blend: one(BLENDS) }, says: 'a new one, empty or filled' },
  pick: { by: M, main: 'layer', args: { layer: need(layer) }, says: 'what follows is about this layer' },
  rename: { by: M, main: 'to', args: { layer, to: need(layer) }, says: '' },
  order: { by: M, args: { layer, to: need(one(['top', 'bottom', 'up', 'down'])) }, says: '' },
  move: { by: M, args: { layer, x: len(-30000), y: len(-30000), at, margin: len(), by: one(['yes', 'no']) }, says: 'at= a place, or its left top corner; by=yes moves it by that much' },
  scale: { by: M, args: { layer, percent: num(1, 2000), width: len(1), height: len(1), angle: num(-360, 360) }, says: 'one layer' },
  show: { by: M, args: { layer, on: need(yes) }, says: '' },
  look: { by: M, args: { layer, opacity, fill: opacity, blend: one(BLENDS) }, says: 'opacity and blend mode of a layer' },
  copy: { by: M, args: { layer, to: layer }, says: 'duplicates a layer' },
  group: { by: PS, main: 'name', args: { name: need(layer), layers: need(words(900)) }, says: 'layers="A | B"' },
  merge: { by: M, args: { what: one(['visible', 'down', 'all']) }, says: '' },
  delete: { by: M, main: 'layer', args: { layer: need(layer) }, says: 'a layer', asks: ({ layer: l }) => `Delete the layer “${l}”?` },
  // --- words
  text: { by: M, main: 'text', args: { text: need(words()), font: words(80), size: num(1, 5000), color: colour, align: one(['left', 'center', 'right']), at, margin: len(), x: len(-30000), y: len(-30000), width: len(1), height: len(1), fit: yes, spacing: num(-200, 1000), leading: num(1, 6000), layer, edit: yes }, says: 'size in pixels; width+height is a box and fit=yes fills it; edit=yes changes the text of that layer' },
  // --- choosing and masks
  subject: { by: PS, args: { layer }, says: 'selects the main thing' },
  select: { by: M, args: { what: one(['all', 'none', 'inverse', 'layer', 'box', 'ellipse', 'color', 'sky']), x: len(), y: len(), width: len(1), height: len(1), color: colour, tolerance: num(0, 200), feather: num(0, 500), grow: num(-200, 200) }, says: '' },
  mask: { by: M, args: { layer, from: one(['selection', 'subject', 'all', 'none']), feather: num(0, 500), invert: yes, clip: yes }, says: 'hides the rest without losing it; clip=yes clips to the layer below' },
  cutout: { by: M, args: { layer, color: colour, tolerance: num(0, 200), feather: num(0, 50) }, says: 'takes the background away, as a mask; GIMP needs a plain background' },
  // --- light and colour: adjustment layers in Photoshop, so that they can be changed later
  levels: { by: M, args: { black: num(0, 253), white: num(2, 255), gamma: num(0.1, 9.99), outblack: num(0, 255), outwhite: num(0, 255), channel, auto: yes, layer }, says: 'gamma over 1 is brighter' },
  curves: { by: M, args: { points: need(point), channel, layer }, says: 'points="0,0 64,52 192,205 255,255"' },
  brightness: { by: M, args: { brightness: num(-150, 150), contrast: pct, layer }, says: '' },
  exposure: { by: M, args: { stops: need(num(-5, 5)), layer }, says: '' },
  hue: { by: M, args: { hue: num(-180, 180), saturation: pct, lightness: pct, colorize: yes, layer }, says: '' },
  vibrance: { by: M, args: { vibrance: pct, saturation: pct, layer }, says: '' },
  temperature: { by: M, args: { warm: pct, tint: pct, layer }, says: 'warm below 0 is cooler' },
  mono: { by: M, args: { red: num(-200, 300), green: num(-200, 300), blue: num(-200, 300), tint: colour, layer }, says: 'black and white' },
  gradient: { by: M, args: { from: need(colour), to: need(colour), as: one(['map', 'fill']), angle: num(-360, 360), opacity, blend: one(BLENDS), layer }, says: 'as=map colours the tones, as=fill lays it over' },
  tint: { by: M, args: { color: need(colour), opacity, blend: one(BLENDS), layer }, says: 'one colour over it' },
  raw: { by: PS, args: { exposure: num(-5, 5), contrast: pct, highlights: pct, shadows: pct, whites: pct, blacks: pct, temperature: pct, tint: pct, vibrance: pct, saturation: pct, texture: pct, clarity: pct, dehaze: pct, vignette: pct }, says: 'the Camera Raw filter' },
  tones: { by: M, args: { shadows: pct, highlights: pct, layer }, says: 'opens shadows, tames highlights' },
  // --- effects on a layer
  shadow: { by: M, args: { layer, color: colour, opacity, angle: num(-360, 360), distance: num(0, 3000), size: num(0, 250), spread: num(0, 100) }, says: '' },
  stroke: { by: M, args: { layer, color: need(colour), size: need(num(1, 250)), where: one(['outside', 'inside', 'center']), opacity }, says: '' },
  glow: { by: M, args: { layer, color: colour, opacity, size: num(0, 250), inner: yes }, says: '' },
  fillstyle: { by: PS, args: { layer, color: colour, from: colour, to: colour, angle: num(-360, 360), opacity }, says: 'colour or gradient over the layer' },
  // --- filters
  sharpen: { by: M, args: { amount: num(1, 500), radius: num(0.1, 100), threshold: num(0, 255), layer }, says: '' },
  blur: { by: M, args: { radius: need(num(0.1, 1000)), kind: one(['gaussian', 'motion', 'lens']), angle: num(-360, 360), layer }, says: '' },
  noise: { by: M, args: { amount: num(0, 100), reduce: num(0, 100), mono: yes, layer }, says: 'amount adds grain, reduce= takes noise away' },
  vignette: { by: M, args: { amount: num(1, 100), size: num(0, 100) }, says: 'darker edges' },
  heal: { by: M, args: { x: need(len()), y: need(len()), size: need(len(1)) }, says: 'takes away a spot, dust or a small thing at that place' },
  // --- Photoshop only
  smart: { by: PS, args: { layer }, says: 'makes a smart object' },
  replace: { by: PS, main: 'file', args: { file: need(file(IMAGE, 'the whole path of a picture')), layer: need(layer) }, says: 'new contents for a smart object, as in a mockup' },
  artboard: { by: PS, main: 'name', args: { name: need(layer), size: need(pair(1, 30000, 'width x height')), x: num(-30000, 30000), y: num(-30000, 30000), color: colour }, says: '' },
  action: { by: PS, main: 'name', args: { name: need(words(120)), set: need(words(120)) }, says: 'plays one of the user’s actions', asks: ({ name, set }) => `Play the action “${name}” from “${set}” in Photoshop?` },
  generate: { by: PS, main: 'prompt', args: { prompt: words(400) }, says: 'generative fill of the selection', asks: () => 'Use Generative Fill? It takes some of your Adobe credits, and the picture goes to Adobe.' },
  expand: { by: PS, args: { width: need(len(1)), height: need(len(1)), at }, says: 'generative expand', asks: () => 'Use Generative Expand? It takes some of your Adobe credits, and the picture goes to Adobe.' },
  undo: { by: PS, args: {}, says: 'takes back all that Bob did here last' },
  // --- out of it
  export: { by: M, main: 'name', args: { name: words(80), as: need(one(FORMATS)), size: one(Object.keys(SIZES)), long: num(1, 30000), quality: num(1, 100), print: yes, bleed: num(0, 25) }, says: 'a new file; size= cuts to a social or paper size; print=yes is CMYK at 300 dpi, bleed in mm' },
  save: { by: PS, args: {}, says: 'the open document itself' },
  batch: { by: M, main: 'folder', args: { folder: need(file(/./, 'the whole path of a folder')) }, says: 'first line: the lines after it for every picture in the folder; the originals stay' },
};

const TOKEN = /\s*(?:([a-z]+)\s*=\s*)?("(?:[^"]*)"|“[^”]*”|[^\s"“]+)/giy;
const unquote = (s) => (/^["“]/.test(s) ? s.slice(1, -1) : s);

/** One line as { op, args, line }, or throws in words that help to mend it. */
function readLine(line, { by = '' } = {}) {
  const m = /^\s*([a-z]+)\b/i.exec(line), name = m?.[1].toLowerCase(), op = Object.hasOwn(OPS, name || '') && OPS[name];
  if (!op) throw new Error(`there is no step “${line.trim().slice(0, 40)}”; there are ${names(by).join(', ')}`);
  if (by && !op.by.split(' ').includes(by)) throw new Error(`“${name}” is not possible ${by === 'gimp' ? 'in GIMP' : 'in Photoshop'} this way`);
  const args = {};
  TOKEN.lastIndex = m[0].length;
  while (/\S/.test(line.slice(TOKEN.lastIndex))) {
    const from = TOKEN.lastIndex, t = TOKEN.exec(line);
    if (!t) throw new Error(`${name}: I can’t read “${line.slice(from).trim().slice(0, 40)}”; write key=value, and words in quotes`);
    const key = t[1]?.toLowerCase() || op.main, kind = key && Object.hasOwn(op.args, key) && op.args[key];
    if (!kind) throw new Error(t[1] ? `${name} knows no “${t[1]}”; it takes ${Object.keys(op.args).join(', ') || 'nothing'}` : `${name}: “${t[2].slice(0, 40)}” needs a name in front, one of ${Object.keys(op.args).join(', ')}`);
    if (key in args) throw new Error(`${name}: ${key} is there twice`);
    let raw = unquote(t[2]);
    if (!/^["“]/.test(t[2]) && (!t[1] || /^(?:font|layer|name)$/.test(key))) { // the quotes were forgotten: font=Segoe UI size=40
      const more = /^(?:[ \t]+(?![a-z]+[ \t]*=)[^\s"“=]+)+/i.exec(line.slice(TOKEN.lastIndex))?.[0];
      try { if (more) { kind.read(raw + more, { by }); raw += more; TOKEN.lastIndex += more.length; } } catch {}
    }
    try { args[key] = kind.read(raw, { by }); } catch { throw new Error(`${name}: ${key} has to be ${kind.say}, not “${raw.slice(0, 40)}”`); }
  }
  for (const [key, kind] of Object.entries(op.args)) if (kind.need && !(key in args)) throw new Error(`${name} needs ${key}=, ${kind.say}`);
  if (typeof args.text === 'string') args.text = args.text.replace(/\\n/g, '\n');
  return { op: name, args, line: line.trim() };
}

/** All steps of a source. @returns { steps, wrong: ['line 3: …'] } */
function read(source, { by = '' } = {}) {
  const steps = [], wrong = [];
  String(source).split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || /^\s*(?:#|\/\/)/.test(line)) return;
    try { steps.push(readLine(line, { by })); } catch (e) { wrong.push(`line ${i + 1}: ${e.message}`); }
  });
  if (!steps.length && !wrong.length) wrong.push('there is no step in it');
  const at = steps.findIndex((s) => s.op === 'batch');
  if (at > 0) wrong.push('batch has to be the first line');
  return { steps, wrong };
}

const names = (by = '') => Object.keys(OPS).filter((k) => !by || OPS[k].by.split(' ').includes(by));
/** The steps in short lines for the model: only what the values are called, as what is wrong is explained when it happens. */
const manual = (by = '') => names(by).map((k) => {
  const o = OPS[k], args = Object.entries(o.args).filter(([a]) => a !== o.main).map(([a, kind]) => (kind.need ? `${a}=!` : `${a}=`));
  return `${k}${o.main ? ` "${o.main}"` : ''}${args.length ? ` ${args.join(' ')}` : ''}${o.says ? `   ${o.says}` : ''}`;
}).join('\n');

module.exports = { OPS, BLENDS, PLACES, FORMATS, IMAGE, read, readLine, names, manual };
