'use strict';
// Colour as a painter handles it: mixing by eye rather than by numbers, light
// that turns warmer and shade that turns cooler.

const NAMES = {
  red: '#e5484d', crimson: '#c4213f', scarlet: '#ee3b2b', rust: '#b5532a', orange: '#f58634', amber: '#f7a928', gold: '#f0b429', yellow: '#fbd445', lemon: '#fbe573', cream: '#fdf3dc', ivory: '#fbf6e9', sand: '#ecd3a0', beige: '#e8d9bd',
  green: '#4fa35b', lime: '#a4d04a', mint: '#9fe0c0', olive: '#84893d', forest: '#2e6b46', sage: '#a3b899', emerald: '#1f9d6b', grass: '#77b255', moss: '#6d8a3c', teal: '#23a094', turquoise: '#3cc8c0', cyan: '#45c9e8', aqua: '#7fdbe0',
  blue: '#3f7fdc', sky: '#8cc9f2', navy: '#24386b', cobalt: '#2b56b8', indigo: '#4b4aa8', denim: '#4a6d9c', purple: '#8655c7', violet: '#7a4fd0', lilac: '#c3a6e8', lavender: '#cfc2f0', plum: '#7b3a68', magenta: '#d23c9c',
  pink: '#f48fb1', rose: '#e8718d', coral: '#f77f6a', salmon: '#f7a08a', peach: '#fbc3a0', blush: '#f8d0cd', brown: '#8b5a3c', chocolate: '#5b3826', tan: '#cfa06f', caramel: '#c07d3e', wood: '#a06a42', straw: '#dcb465',
  white: '#fdfcfa', snow: '#f6faff', silver: '#c3cad6', grey: '#9299a6', gray: '#9299a6', stone: '#a8a39a', slate: '#5d6b80', charcoal: '#383b46', black: '#23222b', ink: '#22243a', skin: '#f0bd98',
};
const SKIN = ['#fbd9c0', '#f0bd98', '#d99b70', '#b87850', '#8a5638', '#5f3a28'];

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const rgb = (hex) => (hex.length < 7 ? [1, 2, 3].map((i) => parseInt(hex[i] + hex[i], 16)) : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
const hex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;

const toLinear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

/** r, g, b from 0 to 255 to OKLab, where equal steps look equal. */
function lab(r, g, b) {
  const R = toLinear(r), G = toLinear(g), B = toLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function unlab(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

const labOf = (h) => lab(...rgb(h));
const mix = (a, b, t) => {
  const p = labOf(a), q = labOf(b);
  return hex(...unlab(...p.map((v, i) => v + (q[i] - v) * t)));
};
const luma = (h) => labOf(h)[0];
/** Moves lightness by dl and strength by a factor, keeping the hue. */
const shift = (h, dl, chroma = 1) => {
  const [L, a, b] = labOf(h);
  return hex(...unlab(clamp(L + dl), a * chroma, b * chroma));
};
/** What light and shade do to a colour: warmer and paler, cooler and deeper. */
const lit = (h, t = 0.3, light = '#fff1c9') => mix(h, light, t);
const shade = (h, t = 0.35, dark = '#2a2350') => mix(shift(h, 0, 1.08), dark, t);
/** Light of a colour falling on a surface of another. */
const under = (h, light) => {
  const a = rgb(h), b = rgb(light);
  return hex(...a.map((v, i) => (v * b[i]) / 255));
};
const apart = (a, b) => Math.hypot(...labOf(a).map((v, i) => v - labOf(b)[i]));

/** A name, "light blue", "dark green", "#abc" or "#aabbcc" to #aabbcc, or null. */
function read(word) {
  if (!word) return null;
  const w = String(word).trim().toLowerCase().replace(/_/g, ' ');
  if (/^#[0-9a-f]{6}$/.test(w)) return w;
  if (/^#[0-9a-f]{3}$/.test(w)) return `#${[...w.slice(1)].map((c) => c + c).join('')}`;
  if (Object.hasOwn(NAMES, w)) return NAMES[w];
  const m = /^(light|pale|dark|deep|bright|soft|dusty)[- ]?(.+)$/.exec(w);
  const base = m && Object.hasOwn(NAMES, m[2]) && NAMES[m[2]];
  if (!base) return null;
  return { light: () => shift(base, 0.13, 0.8), pale: () => shift(base, 0.17, 0.55), dark: () => shift(base, -0.16, 0.95), deep: () => shift(base, -0.12, 1.1), bright: () => shift(base, 0.05, 1.25), soft: () => shift(base, 0.05, 0.7), dusty: () => shift(base, 0, 0.55) }[m[1]]();
}

module.exports = { NAMES, SKIN, clamp, rgb, hex, lab, unlab, labOf, mix, luma, shift, lit, shade, under, apart, read };
