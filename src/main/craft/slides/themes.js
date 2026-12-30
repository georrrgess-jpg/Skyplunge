'use strict';
// The looks that a deck can have: colours that have been chosen together, a pair of typefaces, and how its first page and
// its pages between are composed. Every colour goes into the file as a colour of the theme, so that one change in PowerPoint
// or Google Slides (Design, Variants; Edit theme) changes all slides.
//
//   bg the ground  ink the text  soft lesser text  panel a quiet area  deep a dark area that carries light text  a five accents
//   cover: split | full | band | swiss   section: deep | accent   cards: open | panel   art: the drawing that suits it, see ./art.js

const THEMES = {
  swiss: { feel: 'black on white with one signal red, strong and factual', for: 'pitch, design, statements', bg: 'FFFFFF', ink: '111111', soft: '5C5C5C', panel: 'F2F2F0', deep: '111111', a: ['D7261E', '1F4E8C', '8A8A86', 'E9A23B', '3C7D6B'], head: 'Arial', body: 'Arial', bold: true, cover: 'swiss', section: 'accent', cards: 'open', art: 'blocks', corner: 0, title: 34 },
  harbour: { feel: 'deep navy and sea green, calm and trustworthy', for: 'business, quarterly numbers, consulting', bg: 'FFFFFF', ink: '13293D', soft: '566876', panel: 'EEF3F6', deep: '12314A', a: ['0B7A75', 'E08E2B', '3D6D99', 'B5485D', '8FA6B5'], head: 'Georgia', body: 'Calibri', bold: false, cover: 'split', section: 'deep', cards: 'open', art: 'waves', corner: 0, title: 35 },
  forest: { feel: 'dark green with moss and gold, natural and quiet', for: 'nature, environment, sustainability', bg: 'FBFCF9', ink: '1B2E24', soft: '58695E', panel: 'EAF0E6', deep: '1E4031', a: ['2F7D4F', 'C08A1E', '6B8F3C', '2E6F8E', 'A4552F'], head: 'Cambria', body: 'Calibri', bold: true, cover: 'full', section: 'deep', cards: 'panel', art: 'peaks', corner: 4, title: 35 },
  night: { feel: 'dark blue-black with ice blue and apricot, for a dark room', for: 'technology, launches, evening talks', dark: true, bg: '0E1320', ink: 'F1F4FA', soft: 'A5AFC4', panel: '1A2133', deep: '1A2133', a: ['7FB0FF', 'F4B073', '7BD8C2', 'E88BB0', 'C6CCDA'], head: 'Arial', body: 'Arial', bold: true, cover: 'full', section: 'deep', cards: 'panel', art: 'rings', corner: 8, title: 34 },
  clay: { feel: 'burnt clay and petrol on warm white, human and handmade', for: 'culture, history, food, crafts', bg: 'FDF9F5', ink: '35241D', soft: '755F54', panel: 'F4E8DD', deep: '4A2A20', a: ['B1492A', '2F6B6B', 'D69A3A', '7B4B6A', '8B8A5A'], head: 'Georgia', body: 'Calibri', bold: true, cover: 'split', section: 'accent', cards: 'open', art: 'tiles', corner: 0, title: 34 },
  school: { feel: 'bright blue, orange and mint in round shapes, friendly', for: 'school talks, lessons, clubs, children', bg: 'FFFFFF', ink: '20243F', soft: '5D6280', panel: 'EEF2FF', deep: '27309A', a: ['3A50E0', 'E8621A', '0E8F6E', 'F2B705', 'C2378B'], head: 'Century Gothic', body: 'Century Gothic', bold: true, cover: 'split', section: 'accent', cards: 'panel', art: 'tiles', corner: 12, title: 30 },
  lab: { feel: 'clean white, measured blue and crimson, small typewriter labels', for: 'science, lab reports, engineering', bg: 'FFFFFF', ink: '16202E', soft: '59667A', panel: 'EFF3F8', deep: '16324F', a: ['0E64A8', 'C93545', '2F8F5B', 'D08A00', '7A5BA8'], head: 'Arial', body: 'Arial', label: 'Consolas', bold: true, cover: 'band', section: 'deep', cards: 'open', art: 'field', corner: 0, title: 31 },
  scholar: { feel: 'burgundy and slate blue with a book typeface, sober', for: 'thesis defence, university, law, humanities', bg: 'FFFFFF', ink: '1E222B', soft: '5E6472', panel: 'F3F1EE', deep: '4B1528', a: ['7C1D3E', '2E5A88', 'A67C2D', '4B7A5E', '8A8F9C'], head: 'Cambria', body: 'Calibri', bold: true, cover: 'band', section: 'deep', cards: 'open', art: 'contours', corner: 0, title: 35 },
  velvet: { feel: 'dark plum with rose and gold, festive', for: 'events, weddings, music, theatre, fashion', dark: true, bg: '24112B', ink: 'FBF3F7', soft: 'C9B1C6', panel: '351C3E', deep: '351C3E', a: ['FF97AB', 'F0C268', '9FD3C7', 'B9A1F0', 'E9DCE6'], head: 'Georgia', body: 'Calibri', bold: false, cover: 'full', section: 'deep', cards: 'panel', art: 'arcs', corner: 0, title: 36 },
  citrus: { feel: 'leaf green and tangerine on white, fresh', for: 'food, health, sport, start-ups', bg: 'FFFFFF', ink: '1D2B16', soft: '5A6853', panel: 'F1F6E4', deep: '24421B', a: ['4C7F0D', 'E3650C', 'F0B400', '1D7F8C', 'B23A6B'], head: 'Century Gothic', body: 'Calibri', bold: true, cover: 'split', section: 'accent', cards: 'panel', art: 'arcs', corner: 10, title: 30 },
  slate: { feel: 'graphite and safety orange on light grey, technical', for: 'engineering, projects, logistics, product', bg: 'F6F7F8', ink: '20262C', soft: '5B656E', panel: 'E6EAED', deep: '262D34', a: ['A94307', '2B6C9B', '5F7180', '2E8B6F', 'E0A200'], head: 'Calibri', body: 'Calibri', bold: true, cover: 'full', section: 'deep', cards: 'panel', art: 'blocks', corner: 2, title: 37 },
  sky: { feel: 'open blue, coral and sand, light and airy', for: 'travel, holidays, city trips, stories', bg: 'FFFFFF', ink: '0C2F46', soft: '4F6B7C', panel: 'E9F4F8', deep: '0D4A6B', a: ['0A7A93', 'E4533F', 'E3A32B', '5A7D3C', '7A6BB0'], head: 'Century Gothic', body: 'Calibri', bold: false, cover: 'band', section: 'accent', cards: 'open', art: 'sea', corner: 0, title: 31 },
};

const LOOKS = { dark: 'night', light: 'harbour', white: 'swiss', bright: 'school', colourful: 'school', colorful: 'school', minimal: 'swiss', elegant: 'velvet', academic: 'scholar', business: 'harbour', corporate: 'harbour', science: 'lab', nature: 'forest', travel: 'sky', warm: 'clay', tech: 'night', modern: 'swiss', playful: 'school', fresh: 'citrus', technical: 'slate' };

const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, k) => { const [x, y] = [rgb(a), rgb(b)]; return hex(x.map((v, i) => v + (y[i] - v) * k)); };
const light = (h) => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** How well one colour stands out from another, from 1 to 21. */
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Makes a colour darker or lighter until it can be read on that ground. */
function readable(color, ground, least = 4.5) {
  const to = light(ground) > 0.4 ? '000000' : 'FFFFFF';
  for (let k = 0; k <= 1; k += 0.05) { const c = mix(color, to, k); if (contrast(c, ground) >= least) return c; }
  return to;
}

/** @param accent the user's own colour, which then leads  @param dark true or false turns a theme over, null leaves it */
function theme(name, { accent = '', second = '', dark = null } = {}) {
  const key = THEMES[name] ? name : LOOKS[name] || 'harbour', t = { key, ...THEMES[key], a: [...THEMES[key].a] };
  if (dark === true && !t.dark) {
    const bg = mix(t.deep, '000000', 0.45), panel = mix(bg, 'FFFFFF', 0.09);
    Object.assign(t, { dark: true, bg, ink: mix('FFFFFF', t.deep, 0.05), panel, deep: panel, soft: mix(bg, 'FFFFFF', 0.68), a: t.a.map((c) => readable(c, bg, 5.5)) });
  } else if (dark === false && t.dark) {
    const deep = t.bg;
    Object.assign(t, { dark: false, bg: 'FFFFFF', ink: mix(deep, '000000', 0.1), panel: mix('FFFFFF', deep, 0.07), deep, soft: mix(deep, 'FFFFFF', 0.36), a: t.a.map((c) => readable(c, 'FFFFFF', 4.6)) });
  }
  if (accent) t.a[0] = readable(accent, t.bg, 4.5);
  if (second) t.a[1] = readable(second, t.bg, 3);
  t.a[0] = readable(t.a[0], t.panel, 4.5); // it also stands on the quiet areas
  t.on = contrast(t.bg, t.a[0]) >= 4.5 ? 'bg' : 'ink';
  return t;
}

const col = (scheme, hexed, alpha = 1) => ({ scheme, hex: hexed, alpha });
/** A colour of the theme, that much lighter, as PowerPoint reckons it (“Lighter 40%”). @returns with lum: [share kept, share added] in percent */
function lighter(c, k) {
  const [r, g, b] = rgb(c.hex).map((v) => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, L = (max + min) / 2, S = d ? d / (1 - Math.abs(2 * L - 1)) : 0;
  const H = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4, l = L * (1 - k) + k, C = (1 - Math.abs(2 * l - 1)) * S, X = C * (1 - Math.abs((H % 2) - 1)), m = l - C / 2;
  const at = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(H) % 6];
  return { ...c, hex: hex(at.map((v) => (v + m) * 255)), lum: [Math.round((1 - k) * 100), Math.round(k * 100)] };
}
/** Which names the colours have on a slide of that ground. @param ground 'bg', 'deep' or 'accent' */
function palette(t, ground = 'bg') {
  const accents = Object.fromEntries(t.a.map((c, i) => [`a${i + 1}`, col(`accent${i + 1}`, c)]));
  const light = t.dark ? col('tx1', t.ink) : col('bg1', t.bg), base = { bg: col('bg1', t.bg), deep: t.dark ? col('bg2', t.deep) : col('tx2', t.deep), dark: t.dark ? col('bg1', t.bg) : col('tx1', t.ink), light };
  if (ground === 'bg') return { ...base, ground: base.bg, ink: col('tx1', t.ink), soft: col('accent6', t.soft), line: col('accent6', t.soft, 0.38), panel: col('bg2', t.panel), ...accents, on: t.on === 'bg' ? col('bg1', t.bg) : col('tx1', t.ink) };
  const back = ground === 'deep' ? base.deep : accents.a1, front = ground === 'deep' ? light : t.on === 'bg' ? col('bg1', t.bg) : col('tx1', t.ink), veil = (a) => ({ ...front, alpha: a });
  if (ground === 'accent') return { ...base, ground: back, ink: front, soft: veil(0.92), line: veil(0.35), panel: { ...base.dark, alpha: 0.12 }, ...accents, a1: front, a2: front, a3: veil(0.6), on: col(back.scheme, back.hex) };
  // On the dark ground the theme's own colours, lighter until they can be read.
  const strong = [0, 1, 2, 3, 4].map((i) => { const c = accents[`a${i + 1}`]; for (const k of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8]) { const l = k ? lighter(c, k) : c; if (contrast(l.hex, i ? back.hex : mix(back.hex, front.hex, 0.12)) >= 4.6) return l; } return front; });
  return { ...base, ground: back, ink: front, soft: veil(0.8), line: veil(0.35), panel: veil(0.12), ...Object.fromEntries(strong.map((c, i) => [`a${i + 1}`, c])), on: col(back.scheme, back.hex) };
}

module.exports = { THEMES, LOOKS, theme, palette, contrast, mix, readable, light, lighter };
