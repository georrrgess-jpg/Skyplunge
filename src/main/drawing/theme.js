'use strict';
// One look for every diagram and chart, on light and on dark paper.

// Eight hues, stepped for each paper. Neighbours in every order below stay apart
// for colour-blind readers too (measured: OKLab difference of at least 8 as they see it, 17 as others do).
const LIGHT = { coral: '#ee6139', gold: '#e3a008', pink: '#e5559c', violet: '#7a55e8', blue: '#2f7de8', teal: '#0aa594', green: '#3f9a3c', red: '#cf3348' };
const DARK = { coral: '#ea6a42', gold: '#c98d08', pink: '#e2559c', violet: '#9b82f3', blue: '#3f8ef0', teal: '#12a796', green: '#4ca648', red: '#dc4f60' };
const ORDERS = {
  coral: ['coral', 'teal', 'violet', 'gold', 'pink', 'green', 'blue', 'red'],
  pink: ['pink', 'green', 'violet', 'coral', 'teal', 'gold', 'blue', 'red'],
  violet: ['violet', 'teal', 'coral', 'blue', 'green', 'pink', 'gold', 'red'],
  blue: ['blue', 'coral', 'teal', 'violet', 'green', 'pink', 'gold', 'red'],
  teal: ['teal', 'coral', 'blue', 'gold', 'pink', 'green', 'violet', 'red'],
  gold: ['gold', 'blue', 'red', 'teal', 'coral', 'violet', 'green', 'pink'],
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (v) => `#${v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => {
  const p = rgb(a), q = rgb(b);
  return hex(p.map((v, i) => v + (q[i] - v) * t));
};
const luminance = (c) => {
  const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.04 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** Moves a colour towards another until it is readable on a background. */
const until = (c, towards, back, ratio) => {
  let out = c;
  for (let t = 0; t <= 1 && contrast(out, back) < ratio; t += 0.04) out = mix(c, towards, t);
  return out;
};

function hueOf(c) {
  const [r, g, b] = rgb(c).map((v) => v / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d < 0.08) return null;
  return (60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360;
}
const away = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** The one of the eight that comes closest to a colour someone asked for. */
function nearest(colour) {
  const h = hueOf(colour);
  if (h === null) return null;
  return Object.keys(LIGHT).sort((a, b) => away(hueOf(LIGHT[a]), h) - away(hueOf(LIGHT[b]), h))[0];
}

/**
 * @param accent Bob's own colour, which leads  @param lead a colour asked for in the diagram itself
 */
function makeTheme({ dark = false, accent = '#FFB020', lead = null } = {}) {
  const set = dark ? DARK : LIGHT;
  const paper = dark ? '#14151e' : '#ffffff', ink = dark ? '#f4f3f8' : '#231a3b';
  // Sunrise starts at amber, which is weak on white; its middle, coral, leads instead.
  const own = nearest(lead || accent) || 'coral';
  const first = own === 'red' ? 'coral' : own === 'green' ? 'teal' : !lead && own === 'gold' ? 'coral' : own;
  const order = ORDERS[first];
  const hues = order.map((n) => set[n]);
  const colour = (c) => {
    if (c === undefined || c === null) return hues[0];
    if (typeof c === 'number') return hues[c % hues.length];
    return set[c] || (/^#[0-9a-f]{6}$/i.test(c) ? c : hues[0]);
  };
  const t = {
    dark, paper, ink, hues, order, colour, mix,
    soft: dark ? '#adafc2' : '#665d80',
    line: dark ? '#2b2d3c' : '#e8e4f1',
    axis: dark ? '#4d5067' : '#c6bfd6',
    edge: dark ? '#8a8da8' : '#8b82a3',
    card: dark ? '#1e202c' : '#f7f5fb',
    /** A sheet that lies on the paper, and what it throws its shadow with. */
    raised: dark ? '#232634' : '#ffffff',
    shade: dark ? '#000000' : '#2a1a52',
    grey: dark ? '#696d86' : '#b5aec6',
    good: dark ? '#53c98a' : '#12804f',
    bad: dark ? '#ff8494' : '#c22a44',
    /** Paper with a breath of colour, its rim, the colour itself, and a deeper one that carries white words. */
    tint: (c, k = 1) => mix(paper, colour(c), (dark ? 0.24 : 0.12) * k),
    rim: (c) => mix(paper, colour(c), dark ? 0.62 : 0.5),
    deep: (c) => until(colour(c), '#1a1030', '#ffffff', 4.6),
    /** The same behind a white icon, which may be paler. */
    chip: (c) => until(colour(c), '#1a1030', '#ffffff', 3.1),
    /** The strongest thing on the paper: beginnings, ends, headings. */
    solid: dark ? '#efedf8' : '#33275a',
    onSolid: dark ? '#231a3b' : '#ffffff',
    word: (c) => until(colour(c), ink, paper, 4.6),
    /** Words on a solid mark. */
    on: (c) => (contrast(colour(c), '#ffffff') >= 3 ? '#ffffff' : '#231a3b'),
  };
  return t;
}

module.exports = { makeTheme, nearest, contrast, mix, LIGHT, DARK, ORDERS };
