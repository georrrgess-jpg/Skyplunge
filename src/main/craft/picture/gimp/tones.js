'use strict';
// Tone curves for the light and colour steps, worked out here as 256 values from 0 to 1 for each channel. So a step does the
// same in every GIMP, and light is changed the way light behaves: in linear values, with a soft end instead of cut highlights.
const clamp = (v) => Math.min(1, Math.max(0, v));
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const shown = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const table = (f) => Array.from({ length: 256 }, (_, i) => clamp(f(i / 255)));
/** Brighter by so many times; what was white stays white and nothing before it is cut off. */
const gain = (k) => (v) => { const x = linear(v); return shown(k > 1 ? (k * x) / (1 + (k - 1) * x ** (k / (k - 1))) : k * x); };
const mix = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const levels = ({ black = 0, white = 255, gamma = 1, outblack = 0, outwhite = 255 }) => table((v) => (outblack + (outwhite - outblack) * clamp((v * 255 - black) / Math.max(1, white - black)) ** (1 / gamma)) / 255);

/** A smooth curve through the points that never swings past them (Fritsch and Carlson). */
function curve(points) {
  const p = points.map(([x, y]) => [x / 255, y / 255]), n = p.length;
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => (!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])));
  return table((v) => {
    if (v <= p[0][0]) return p[0][1];
    if (v >= p[n - 1][0]) return p[n - 1][1];
    const i = p.findIndex((q, k) => k < n - 1 && v <= p[k + 1][0]), h = p[i + 1][0] - p[i][0], t = (v - p[i][0]) / h;
    return (1 + 2 * t) * (1 - t) ** 2 * p[i][1] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * p[i + 1][1] + t * t * (t - 1) * h * m[i + 1];
  });
}

const brightness = ({ brightness: b = 0, contrast: c = 0 }) => table((v) => {
  const x = v ** (2 ** (-b / 100)), k = c / 100;
  return k >= 0 ? x + k * (x * x * (3 - 2 * x) - x) * 1.6 : x + k * 0.6 * (x - 0.5);
});
const exposure = ({ stops }) => table(gain(2 ** stops));

/** Warmer or cooler, greener or more magenta, at the same brightness. */
function temperature({ warm = 0, tint = 0 }) {
  const k = [2 ** (warm * 0.008 + tint * 0.001), 2 ** (-tint * 0.006), 2 ** (-warm * 0.011 + tint * 0.001)];
  const all = 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
  return Object.fromEntries(['red', 'green', 'blue'].map((c, i) => [c, table(gain(k[i] / all))]));
}
/** Greys become steps from one colour to the other, or from black over the colour to white. */
const between = (from, to) => { const a = mix(from), b = mix(to); return Object.fromEntries(['red', 'green', 'blue'].map((c, i) => [c, table((v) => a[i] + (b[i] - a[i]) * v)])); };
function toned(hex) {
  const t = mix(hex), l = Math.min(0.85, Math.max(0.15, 0.3 * t[0] + 0.59 * t[1] + 0.11 * t[2]));
  return Object.fromEntries(['red', 'green', 'blue'].map((c, i) => [c, table((v) => (v < l ? (t[i] * v) / l : t[i] + ((1 - t[i]) * (v - l)) / (1 - l)))]));
}

module.exports = { levels, curve, brightness, exposure, temperature, between, toned };
