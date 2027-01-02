'use strict';
// What can be seen in a scene besides words: a sign that draws itself, one of Bob's own drawings, a whole painted view, or a
// picture of the user's. Everything ends up inside the page, which can load nothing.
const fs = require('fs');
const path = require('path');
const { SHAPES } = require('../picture/kit');
const { photo } = require('../picture/page');
const { allowed, OWN } = require('../picture/files');
const icons = require('./icons');
const scene = () => require('../../art/scene'); // large, and most films need none of it

const PICTURE = /\.(?:png|jpe?g|webp|gif|avif|bmp|svg)$/i;
let count = 0;
/** Several drawings on one page must not take each other's gradients. */
const own = (svg) => { const p = `m${++count}-`; return svg.replace(/\bid="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`).replace(/href="#([^"]+)"/g, `href="#${p}$1"`); };

/** Which file is meant: one that lies beside the source by its name, or a whole path that they have named. */
function fileOf(word, { inputs = [], known = '' }) {
  const mine = inputs.find((i) => i.name.toLowerCase() === word.toLowerCase());
  if (mine) return mine.path;
  return path.isAbsolute(word) || /^[a-z]:[\\/]/i.test(word) ? (allowed(word, { known, dirs: OWN }) && fs.existsSync(word) ? word : '') : '';
}

/**
 * @param said "syringe", "dog brown", "scene: sky sunset | sea 62 | boat 40 74 16", "shape star", "logo.png"
 * @param o { small: a sign in a list, so a sign goes before a drawing; w, h: how large a view is; inputs, known }
 * @returns { html, photo: it fills its room, sign: it is made of strokes } or { wrong }
 */
function art(said, { small = false, w = 1600, h = 900, ...o } = {}) {
  const t = String(said).trim(), low = t.toLowerCase();
  if (PICTURE.test(t)) {
    const file = fileOf(t, o);
    if (!file) return { wrong: `“${t.slice(0, 80)}” is no picture that was given to you. Use a file by the name it was given, or a drawing or sign` };
    if (/\.svg$/i.test(file)) return { html: `<img alt="" src="data:image/svg+xml;base64,${fs.readFileSync(file).toString('base64')}">`, free: true };
    return { html: `<img alt="" src="${photo(file)}">`, photo: !/\.png$/i.test(file) || !clear(file), free: true };
  }
  if (/^(?:scene|view)\b/.test(low) || t.includes('|')) {
    const { svg, count: n } = scene().paint(t.replace(/^(?:scene|view)\b\s*:?\s*/i, '').split(/\s*\|\s*/).join('\n'), { w, h, seed: 7 });
    return n ? { html: cover(own(svg)), photo: true } : { wrong: `“${t.slice(0, 60)}” names nothing that can be drawn` };
  }
  const shape = /^shape\s+([a-z0-9]+)$/.exec(low)?.[1];
  if (shape) return Object.hasOwn(SHAPES, shape) ? { html: `<svg viewBox="0 0 100 100">${SHAPES[shape]}</svg>` } : { wrong: `there is no shape “${shape}”, only ${Object.keys(SHAPES).join(' ')}` };
  const sign = icons.named(low), forced = /^(?:icon|sign)\s/.test(low);
  if (sign && (small || forced)) return { html: icons.svg(sign, small ? 2 : 1.5), sign: true };
  const { paint, readItem, PLACED } = scene(), bits = low.replace(/^(?:a|an|the)\s+/, '').split(/\s+/), two = readItem(bits.slice(0, 2).join('')).name, one = [two, readItem(bits[0]).name].find((x) => PLACED.has(x));
  if (one) {
    const { svg } = paint(`${one} 50 74 38 ${bits.slice(one === two && bits.length > 1 ? 2 : 1).join(' ')}`, { w: 1000, h: 1000, clear: true, seed: 3 });
    return { html: own(svg).replace(/<svg ([^>]*?)\swidth="\d+"\sheight="\d+"/, '<svg class="pic" data-crop $1') };
  }
  if (sign) return { html: icons.svg(sign, small ? 2 : 1.5), sign: true };
  if (Object.hasOwn(SHAPES, low)) return { html: `<svg viewBox="0 0 100 100">${SHAPES[low]}</svg>` };
  return { wrong: `there is no drawing or sign “${t.slice(0, 40)}”. Signs: ${Object.keys(icons.ICONS).join(' ')}` };
}
const cover = (svg) => svg.replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ');
/** Whether a PNG has nothing behind it, from its kind and first corner: a mark without a ground must not get rounded corners. */
function clear(file) { try { const d = fs.readFileSync(file); return d[25] === 6 || d[25] === 4 || d.includes('tRNS'); } catch { return false; } }

module.exports = { art };
