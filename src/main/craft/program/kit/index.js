'use strict';
// What a page gets that asks for it with one line in its head: <link rel="stylesheet" href="kit.css" data-theme="clay">. Typefaces and
// colours that go together, light and dark, everything one presses, fills in or looks at, and what moves. The model names a theme
// and writes the page; Bob puts kit.css and kit.js beside it, and paints the drawings that it names in a line. Nothing here is
// loaded from anywhere, and the finished page needs neither Bob nor the internet.
const fs = require('fs');
const path = require('path');
const { FONTS, PALETTES, faces } = require('../../picture/kit');
const { contrast, mix } = require('../../motion/look');
const icons = require('../../motion/icons');
const { late } = require('../../../late');
const { art } = late(() => require('../../motion/art'));

const CSS = 'kit.css', JS = 'kit.js', PAINTED = '<!-- painted by Bob -->';
const LOOKS = {
  soft: '--r:1.25rem;--r2:.75rem;--rb:99rem;--edge:1px;--hair:1px;--shade:0 1px 2px rgb(0 0 0/.04),0 .75rem 2rem -1.25rem rgb(0 0 0/.18);--lift:0 1.5rem 3rem -1.25rem rgb(0 0 0/.35)',
  crisp: '--r:.5rem;--r2:.375rem;--rb:.375rem;--edge:1px;--hair:1px;--shade:none;--lift:0 1rem 2.5rem -1rem rgb(0 0 0/.3)',
  bold: '--r:1rem;--r2:.6rem;--rb:.6rem;--edge:2.5px;--edge-of:var(--ink);--hair:2.5px;--shade:.3rem .3rem 0 var(--edge-of);--lift:.55rem .55rem 0 var(--edge-of);--key:.2rem .2rem 0 var(--edge-of);--key-up:.35rem .35rem 0 var(--edge-of)',
  paper: '--r:0;--r2:0;--rb:0;--edge:1px;--hair:1px;--shade:none;--lift:0 1rem 2rem -1.2rem rgb(0 0 0/.3)',
};
// Two typefaces for each palette, and which look suits it, where the page names none.
const SUITS = {
  ember: ['Bricolage Grotesque + Onest', 'soft'], midnight: ['Space Grotesk + Onest', 'soft'], forest: ['Fraunces + Onest', 'crisp'], sea: ['Bricolage Grotesque + Onest', 'soft'], mono: ['Archivo + Archivo', 'crisp'], ink: ['Archivo + Onest', 'bold'], clay: ['Fraunces + Nunito', 'soft'],
  candy: ['Unbounded + Nunito', 'bold'], lemon: ['Archivo + Onest', 'bold'], grape: ['Unbounded + Onest', 'soft'], ice: ['Lexend + Onest', 'soft'], sage: ['Fraunces + Nunito', 'paper'], noir: ['Instrument Serif + Onest', 'paper'], cobalt: ['Space Grotesk + Onest', 'crisp'],
};
const HEAVY = { Anton: 400, Pacifico: 400, 'Instrument Serif': 400, 'Permanent Marker': 400, 'Special Elite': 400, 'Bodoni Moda': 600, Fraunces: 600, 'Space Grotesk': 700, Unbounded: 700, Lexend: 700, Caveat: 700, Oswald: 600 };
const TIGHT = { Archivo: '-.03em', 'Bricolage Grotesque': '-.03em', 'Space Grotesk': '-.035em', Lexend: '-.035em', Fraunces: '-.02em', 'Instrument Serif': '-.015em', 'Bodoni Moda': '-.015em', Unbounded: '-.03em', Onest: '-.03em', Nunito: '-.02em' };

const HEX = /^#[\da-f]{6}$/i;
/** The colour moved towards `to` until it can be read on all of `on`. */
function readable(colour, on, to, least = 4.6) { for (let k = 0; k <= 1; k += 0.05) { const c = mix(colour, to, k); if (on.every((g) => contrast(c, g) >= least)) return c; } return to; }

/** Everything that is made out of a ground, an ink and an accent. */
function tones({ ground, ink, accent, onAccent, panel }) {
  const dark = contrast(ground, '#ffffff') > contrast(ground, '#000000');
  panel ||= dark ? mix(ground, '#ffffff', 0.065) : mix(ground, '#ffffff', 0.72);
  // An accent on which neither white nor black reads well becomes a shade deeper.
  for (let k = 0; k < 8 && Math.max(...[onAccent || '#ffffff', '#ffffff', '#111111'].map((c) => contrast(c, accent))) < 4.55; k++) accent = mix(accent, '#000000', 0.03);
  const all = [ground, panel], end = contrast('#000000', ground) > contrast('#ffffff', ground) ? '#000000' : '#ffffff';
  const strong = contrast(accent, ground) >= 1.6 ? accent : ink, ons = [onAccent, ground, '#ffffff', '#111111', ink].filter(Boolean), on = strong === accent && onAccent && contrast(onAccent, accent) >= 4.5 ? onAccent : ons.sort((a, b) => contrast(b, strong) - contrast(a, strong))[0];
  return {
    ground, ink, panel, accent: strong, 'accent-up': mix(strong, contrast(on, '#ffffff') > 3 ? '#ffffff' : '#000000', 0.14), 'on-accent': on, 'accent-ink': readable(strong, [...all, mix(panel, strong, 0.15)], end), soft: readable(mix(ink, ground, 0.34), all, ink, 4.7), line: mix(ground, ink, dark ? 0.2 : 0.14), rim: readable(mix(ground, ink, 0.4), all, ink, 3.1),
    quiet: mix(ground, ink, dark ? 0.1 : 0.07), field: dark ? mix(ground, '#000000', 0.18) : mix(panel, '#ffffff', 0.6), good: readable(dark ? '#4cc38a' : '#187a4b', [...all, mix(panel, '#187a4b', 0.15)], end), bad: readable(dark ? '#ff8a80' : '#c0322b', [...all, mix(panel, '#c0322b', 0.13)], end), dark,
  };
}
const vivid = (c) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) > 70; };
function modes(p) {
  const base = tones({ ground: p.ground, ink: p.ink, accent: p.accent, onAccent: p['on-accent'] });
  if (base.dark) {
    // What shines on black may be lost on white; then another colour of the same family takes its place.
    const ground = mix(p.ground, '#ffffff', 0.95), accent = [p.accent, p.second, p.ground].find((c) => c && vivid(c) && contrast(c, ground) >= 2.5) || p.accent;
    return { light: tones({ ground, ink: mix(p.ground, '#000000', 0.35), accent, onAccent: accent === p.accent ? p['on-accent'] : '' }), dark: base, own: 'dark' };
  }
  // A coloured or paper-white ground becomes a dark one of the same warmth.
  const night = mix(mix(p.ground, '#000000', 0.9), p.ink, 0.35), ground = contrast(night, '#ffffff') > 14 ? night : mix(night, '#000000', 0.5), ink = mix(p.ground, '#ffffff', 0.55);
  let accent = p.accent === p.ink ? (vivid(p.ground) ? p.ground : ink) : p.accent;
  for (let k = 0; contrast(accent, ground) < 4.6 && k < 12; k++) accent = mix(accent, '#ffffff', 0.08);
  return { light: base, dark: tones({ ground, ink, accent, onAccent: accent === p.accent ? p['on-accent'] : '' }), own: 'light' };
}
const sign = (d, colour) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${colour}' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'><path d='${d}'/></svg>`)}")`;
const vars = (t) => `color-scheme:${t.dark ? 'dark' : 'light'};${['ground', 'ink', 'panel', 'accent', 'accent-up', 'on-accent', 'accent-ink', 'soft', 'line', 'rim', 'quiet', 'field', 'good', 'bad'].map((k) => `--${k}:${t[k]}`).join(';')};--check:${sign('M5 12.5l4.5 4.5L19 7.5', t['on-accent'])};--tick:${sign('M5 12.5l4.5 4.5L19 7.5', t['accent-ink'])}`;
/** The same page with its bands of another colour, for one of the two modes. */
function bands(t, p, at) {
  const flip = t.dark ? tones({ ground: mix(t.ground, '#000000', 0.45), ink: t.ink, accent: t.accent, onAccent: t['on-accent'] }) : tones({ ground: contrast(p.ink, '#ffffff') > 9 ? p.ink : mix(p.ink, '#000000', 0.5), ink: mix(p.ground, '#ffffff', 0.4), accent: p.accent, onAccent: p['on-accent'] });
  const bright = tones({ ground: t.accent, ink: t['on-accent'], accent: t['on-accent'], onAccent: t.accent, panel: mix(t.accent, t['on-accent'], 0.1) });
  return `${at}.quiet{${vars(tones({ ground: t.quiet, ink: t.ink, accent: t.accent, onAccent: t['on-accent'], panel: t.panel }))}}${at}.accent{${vars(bright)}}${at}.dark{${vars(flip)}}`;
}

function css({ theme, fonts, look, own, mode }) {
  const p = { ...Object.fromEntries(['ground', 'ink', 'accent', 'second', 'quiet', 'on-accent'].map((k, i) => [k, PALETTES[theme][i]])) };
  if (own.accent) { p.accent = own.accent; p['on-accent'] = ''; }
  if (own.ground) { p.ground = own.ground; if (contrast(p.ink, p.ground) < 7) p.ink = contrast('#ffffff', p.ground) > 7 ? mix(p.ground, '#ffffff', 0.93) : mix(p.ground, '#0c0c10', 0.9); }
  if (own.ink) p.ink = own.ink;
  // A palette that lives by night stays so, whatever their Windows is; the others follow it.
  const m = modes(p); if (!mode) mode = m.own === 'dark' ? 'dark' : 'auto';
  const first = mode === 'light' || mode === 'dark' ? mode : m.own, other = first === 'dark' ? 'light' : 'dark', [display, text] = fonts, stack = (f) => `"${f}", ${FONTS[f].as}`;
  const root = `:root{--display:${stack(display)};--text:${stack(text)};--mono:Consolas,ui-monospace,monospace;--heavy:${HEAVY[display] || 750};--tight:${TIGHT[display] || 'normal'};--em:${/^(?:Fraunces|Instrument Serif)$/.test(display) ? 'italic' : 'normal'};--side:clamp(1.1rem,4vw,3rem);--wide:72rem;--out:cubic-bezier(.2,.8,.2,1);--spring:cubic-bezier(.3,1.5,.5,1);${LOOKS[look]};--second:${p.second}}`;
  // As their Windows is, unless the page has settled on one or somebody has pressed its switch.
  const of = (name, at) => `${at || ':root'}{${vars(m[name])}}${bands(m[name], p, at ? `${at} ` : '')}`;
  const auto = mode === 'auto' ? `@media (prefers-color-scheme:${other}){${of(other, ':root:not([data-theme])')}}` : '';
  return `/* ${theme}, ${look}, ${display} and ${text}. Made by Bob each time anew: your own rules belong into style.css, and they win. */\n${faces(` ${display} ${text} `)}\n@layer kit{${root}${of(first)}${auto}${of('light', ':root[data-theme="light"]')}${of('dark', ':root[data-theme="dark"]')}}\n${fs.readFileSync(path.join(__dirname, CSS), 'utf8')}`;
}

const attribute = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((x) => x !== undefined) || '';
const LINK = /<link\b[^>]*\bhref\s*=\s*["'](?:\.\/|(?:\.\.\/)+)?kit\.css["'][^>]*>/i;

/** @returns { theme, fonts, look, own, mode, wrong } as the page asks for it */
function asked(tag) {
  const wrong = [], low = (n) => attribute(tag, n).trim().toLowerCase(), theme = low('data-theme') || 'ice', own = {};
  if (!Object.hasOwn(PALETTES, theme)) wrong.push(`kit.css: there is no data-theme “${theme}”; there are ${Object.keys(PALETTES).join(', ')}`);
  const [suits, looks] = SUITS[theme] || SUITS.ice, look = low('data-look') || looks;
  if (!Object.hasOwn(LOOKS, look)) wrong.push(`kit.css: data-look is one of ${Object.keys(LOOKS).join(', ')}`);
  const fonts = (attribute(tag, 'data-fonts') || suits).split(/\s*\+\s*/).map((f) => Object.keys(FONTS).find((n) => n.toLowerCase() === f.trim().toLowerCase()));
  if (!fonts[0] || (fonts.length > 1 && !fonts[1])) wrong.push(`kit.css: data-fonts is two of ${Object.keys(FONTS).join(', ')}, with + between them`);
  for (const k of ['accent', 'ground', 'ink']) { const v = low(`data-${k}`); if (v) { if (HEX.test(v)) own[k] = v; else wrong.push(`kit.css: data-${k} is a colour such as #b4532f`); } }
  const mode = low('data-mode');
  if (!/^(?:auto|light|dark|)$/.test(mode)) wrong.push('kit.css: data-mode is light, dark, or auto for both');
  return { theme, look, fonts: [fonts[0], fonts[1] || fonts[0]], own, mode, wrong };
}

/** The signs that the page can ask for; all of them when a script puts their names together. */
function signs(text) {
  const names = [...text.matchAll(/data-icon\s*=\s*\\?["']([^"'\\]*)|\bicon\(\s*(['"`])([^'"`]*)\2|dataset\.icon\s*=\s*(['"`])([^'"`]*)\4|\bicon['"]?\s*:\s*(['"`])([\w -]+)\6/g)].map((m) => m[1] ?? m[3] ?? m[5] ?? m[7]), wrong = [], used = {};
  const open = /data-icon\s*=\s*\\?["']?[^"'>]*\$\{|\bicon\(\s*(?!['"`]\w)|dataset\.icon\s*=\s*(?!['"`]\w)|data-icon['"]\s*,\s*(?!['"])/.test(text);
  for (const n of names) { if (!n || n.includes('$')) continue; const name = icons.named(n.toLowerCase()); if (name) used[n] = name; else wrong.push(n); }
  if (open) for (const n of Object.keys(icons.ICONS)) used[n] ||= n;
  return { wrong, js: `const ICONS = ${JSON.stringify(Object.fromEntries(Object.entries(used).map(([n, name]) => [n, icons.svg(name, 2).replace(/ (?:class|pathLength|data-[\w-]+)="[^"]*"/g, '')])))};` };
}

/** One line in a .svg file instead of a drawing: what Bob is to paint there. */
const wished = (name, text) => /\.svg$/i.test(name) && !/<svg\b/i.test(text) && text.trim().length > 1 && text.trim().length < 900;
function painted(text) {
  const said = text.trim().replace(/\s*\n\s*/g, ' | '), a = art(said, { w: 1600, h: 1000 });
  if (a.wrong) return a;
  return { crop: /data-crop/.test(a.html), svg: `${PAINTED}${a.html.replace(/ (?:class="pic"|data-crop)(?= )/g, '').replace(/<svg (?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/currentColor/g, '#444')}` };
}

/** @param files the files as the model wrote them  @returns { files: with what Bob adds, wrong, kit, crop: drawings whose room has still to be cut to their edge } */
function dress(files) {
  const out = new Map(files), wrong = [], crop = [];
  for (const [name, text] of files) if (wished(name, text)) {
    const r = painted(text);
    if (r.wrong) wrong.push(`${name}: ${r.wrong}`); else { out.set(name, r.svg); if (r.crop) crop.push(name); }
  }
  const html = [...files].filter(([n]) => /\.html?$/i.test(n)), tags = html.map(([, t]) => LINK.exec(t)?.[0]).filter(Boolean);
  if (!tags.length) return { files: out, wrong, kit: false, crop };
  if (!files.has(CSS)) {
    const about = asked(tags.find((t) => /\bdata-/.test(t)) || tags[0]);
    wrong.push(...about.wrong);
    if (!about.wrong.length) out.set(CSS, css(about));
  }
  if (!files.has(JS)) {
    const { js, wrong: none } = signs([...files].filter(([n]) => /\.(?:html?|js)$/i.test(n)).map(([, t]) => t).join('\n'));
    if (none.length) wrong.push(`there is no data-icon ${[...new Set(none)].map((n) => `“${n}”`).join(', ')}; there are ${Object.keys(icons.ICONS).join(' ')}`);
    out.set(JS, `${js}\n${fs.readFileSync(path.join(__dirname, 'behave.js'), 'utf8')}`);
    // It has to be there before the page's own scripts, and nobody has to remember that.
    for (const [n, t] of html) { const tag = LINK.exec(t); if (tag && !/<script\b[^>]*\bsrc\s*=\s*["'][^"']*kit\.js/i.test(t)) out.set(n, t.replace(tag[0], () => `${tag[0]}\n<script src="${/href\s*=\s*["']([^"']*)kit\.css/i.exec(tag[0])[1]}kit.js"></script>`)); }
  }
  return { files: out, wrong, kit: true, crop };
}

module.exports = { dress, wished, PAINTED, CSS, JS, LOOKS, SUITS, tones, modes };
