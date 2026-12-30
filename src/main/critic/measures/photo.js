'use strict';
// What can be measured in an edited photo: cut off light and dark, too much colour, a cast, a size that is not the one that
// was asked for, edges that nobody wanted. It is compared with the photo before, so that a night stays a night.
const fs = require('fs');
const { decode } = require('../../craft/picture/png');
const { sizeOf } = require('../../craft/picture/sizes');

const share = (n) => `${Math.round(n * 100)}%`;

/** @param png { w, h, data: RGBA } @returns shares from 0 to 1, tones from 0 to 255 */
function numbers({ w, h, data }) {
  const bins = new Uint32Array(256), jump = Math.max(1, Math.floor((w * h) / 400000));
  let n = 0, sum = 0, white = 0, black = 0, colour = 0, loud = 0, red = 0, blue = 0, clear = 0, all = 0;
  for (let i = 0; i < w * h; i += jump) {
    all++;
    const p = i * 4;
    if (data[p + 3] < 128) { clear++; continue; }
    const r = data[p], g = data[p + 1], b = data[p + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), y = 0.299 * r + 0.587 * g + 0.114 * b;
    n++; sum += y; red += r; blue += b; colour += hi - lo; bins[Math.round(y)]++;
    if (lo >= 253) white++;
    if (hi <= 3) black++;
    if (hi - lo > 200 && (hi >= 253 || lo <= 2)) loud++;
  }
  const at = (part) => { let left = n * part; for (let i = 0; i < 256; i++) if ((left -= bins[i]) <= 0) return i; return 255; };
  n ||= 1;
  return { mean: sum / n, white: white / n, black: black / n, colour: colour / n, loud: loud / n, cast: (red - blue) / n, low: at(0.05), high: at(0.95), clear: clear / (all || 1) };
}

/** How many rows or columns of one single colour lie at each edge. */
function edges({ w, h, data }) {
  const same = (of, at) => { // a line, given by the place of its first point, the step along it and how many
    const [start, by, n] = of(at);
    for (let k = 1; k < n; k++) for (let c = 0; c < 4; c++) if (Math.abs(data[(start + k * by) * 4 + c] - data[start * 4 + c]) > 3) return false;
    return true;
  };
  const deep = (of, most) => { let k = 0; while (k < most && same(of, k)) k++; return k / most; };
  return { top: deep((k) => [k * w, 1, w], h), bottom: deep((k) => [(h - 1 - k) * w, 1, w], h), left: deep((k) => [k, w, h], w), right: deep((k) => [w - 1 - k, w, h], w) };
}

/** How different two pictures of the same size are, on average, from 0 to 255. */
function apart(a, b) {
  if (a.w !== b.w || a.h !== b.h) return 255;
  let sum = 0, n = 0;
  for (let i = 0; i < a.data.length; i += 28) { sum += Math.abs(a.data[i] - b.data[i]); n++; }
  return sum / n;
}

/** The size in the words of a wish: "1080x1350", "square post". */
function wished(request) {
  const m = /\b(\d{3,5})\s*(?:x|×|by)\s*(\d{3,5})\b/i.exec(request);
  if (m) return { w: Number(m[1]), h: Number(m[2]) };
  const name = /\b(?:instagram (?:post|portrait)|story|thumbnail|linkedin cover|facebook cover|pinterest pin)\b/i.exec(request)?.[0];
  return name ? sizeOf(name.replace(/^instagram post$/i, 'instagram').replace(/^instagram portrait$/i, 'portrait').replace(/^pinterest pin$/i, 'pin').replace(/ cover$/i, '')) : null;
}

const load = (file) => (file && fs.existsSync(file) ? decode(fs.readFileSync(file)) : null);

function measure({ request = '', made = {}, source = '' }) {
  const out = [], add = (what, fix, grave = false) => out.push({ what, fix, grave });
  const after = load(made.after), before = load(made.before), steps = (name) => new RegExp(`^\\s*${name}\\b`, 'mi').test(source);
  const wish = wished(request), { width: w = 0, height: h = 0 } = made.facts || {};
  if (wish && w && (Math.abs(w - wish.w) > 1 || Math.abs(h - wish.h) > 1) && !(made.facts.pictures > 1)) add(`it is ${w}x${h}, but ${wish.w}x${wish.h} was asked for`, `crop ratio=${wish.w}:${wish.h}, then resize width=${wish.w} height=${wish.h}`, true);
  if (!after) return out;
  const a = numbers(after), b = before && numbers(before), was = b || { white: 0, black: 0, colour: 0, loud: 0, mean: 128, cast: 0, clear: 0 };
  const design = steps('new') || steps('cutout'), low = /\b(?:night|dark(?:er)?|moody|low[- ]key|silhouette|black)\b/i.test(request), light = /\b(?:bright(?:er)?|high[- ]key|airy|white|light(?:er)?)\b/i.test(request);
  if (!design) {
    if (a.white > 0.02 && a.white > was.white * 1.5 + 0.02) add(`${share(a.white)} of it is pure white without detail, before it was ${share(was.white)}`, 'raise white= in levels, use less exposure, or tones highlights=-30', a.white - was.white > 0.08);
    if (a.black > 0.03 && a.black > was.black * 1.5 + 0.03) add(`${share(a.black)} of it is pure black without detail, before it was ${share(was.black)}`, 'lower black= in levels or lift the first point of the curve', a.black - was.black > 0.12);
    if (a.mean < 45 && !low && (!b || b.mean > a.mean + 8)) add('it became very dark', 'more exposure, or a curve that lifts the middle', true);
    if (a.mean > 215 && !light && (!b || b.mean < a.mean - 8)) add('it became very bright and pale', 'less exposure, white= nearer to 255', true);
    if (a.high - a.low < 60 && !/\b(?:fog|mist|flat|faded|soft|pastel|matte)\b/i.test(request)) add('it is flat: there is little between its darkest and lightest parts', 'levels with black= and white= closer to where its tones begin and end');
    if (b && Math.abs(a.cast - b.cast) > 38 && !steps('mono') && !steps('gradient') && !steps('tint') && !/\b(?:warm|cold|cool|sepia|sunset|golden)\w*\b/i.test(request)) add(`the colours moved strongly to ${a.cast > b.cast ? 'orange' : 'blue'}`, 'halve warm= in temperature');
    if (made.facts?.width && before && apart(after, before) < 1.2 && !(made.facts.pictures > 1) && !steps('heal') && !steps('resize')) add('it looks the same as before', 'what was asked for has to be visible');
    if (a.clear > 0.002 && !steps('mask') && !steps('canvas') && !/\btransparen/i.test(request)) add('there are empty, see-through parts at its edge', 'straighten with crop=yes, or crop them off', true);
    const e = edges(after), f = before ? edges(before) : null, side = Object.keys(e).filter((k) => e[k] > 0.004 && (!f || f[k] < 0.002));
    if (side.length && !steps('canvas') && !steps('stroke') && !/\b(?:border|frame|margin|edge)\b/i.test(request)) add(`there is an empty strip at the ${side.join(' and ')}`, 'crop it off');
  }
  if (a.loud > 0.05 && a.loud > was.loud * 1.5 + 0.04) add(`the colours are too loud: ${share(a.loud)} of it is at the very end of what can be shown`, 'less saturation; vibrance 10 to 20 is plenty', a.loud > 0.2);
  else if (b && a.colour > b.colour * 1.9 && a.colour > 70) add('the colours are much stronger than in the photo before', 'halve vibrance and saturation');
  if (w && Math.max(w, h) < 700 && !/\b(?:small|tiny|icon|avatar|thumbnail|\d{2,3}\s*(?:px|pixels?|x))\b/i.test(request)) add(`it is only ${w}x${h}`, 'leave out the resize or take a larger long=');
  return out;
}

module.exports = {
  measure, numbers, edges,
  rubric: `The picture shows before and after (before first, at the left or on top), or the results of several photos. Look as a photo editor who has to sign it off:
- Does it do what was asked, and only that? Compare with before.
- Is the horizon level, are uprights upright? Does the crop help, with nothing cut in an awkward place?
- White balance: do white and grey things look so? Skin natural, neither orange nor grey?
- Light: detail in clouds and in dark parts, the main thing brighter than what is around it, contrast without harshness.
- Colour: rich but believable; greens and blues are the first to look false.
- Craft: no halos round edges, no fringe or missing parts at a cutout, no smears where something was healed, no noise that sharpening woke up.
- Words, if there are any: readable at a glance, spelled right, not on something restless, off the edge.
An edit that is seen before the photo is seen is too strong.`,
};
