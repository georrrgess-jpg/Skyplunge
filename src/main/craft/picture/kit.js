'use strict';
// The designer's drawer for ./page.js: typefaces that go well together, palettes whose colours can be read on one another, a type scale,
// textures, photo frames and shapes. All of it comes with Bob, so a design looks the same on every PC and needs no network.
const fs = require('fs');
const path = require('path');

const ASSETS = path.join(__dirname, '..', '..', '..', '..', 'assets');
/** family: [[file, weight, stretch, style]], and what stands in for letters that the file has not. */
const FONTS = {
  Anton: { files: [['design/anton', '400']], as: 'Impact, sans-serif' },
  Archivo: { files: [['design/archivo', '100 900', '62% 125%']], as: '"Segoe UI", Arial, sans-serif' },
  'Bricolage Grotesque': { files: [['design/bricolage-grotesque', '200 800']], as: '"Segoe UI", sans-serif' },
  'Space Grotesk': { files: [['design/space-grotesk', '300 700']], as: '"Segoe UI", sans-serif' },
  Unbounded: { files: [['design/unbounded', '200 900']], as: '"Segoe UI", sans-serif' },
  Onest: { files: [['onest', '100 900']], as: '"Segoe UI", sans-serif' },
  Lexend: { files: [['lexend', '100 900']], as: '"Segoe UI", sans-serif' },
  Nunito: { files: [['nunito', '200 1000']], as: '"Segoe UI", sans-serif' },
  Oswald: { files: [['oswald', '200 700']], as: 'Impact, sans-serif' },
  'Bodoni Moda': { files: [['design/bodoni-moda', '400 900']], as: 'Georgia, serif' },
  'Instrument Serif': { files: [['design/instrument-serif', '400'], ['design/instrument-serif-italic', '400', '', 'italic']], as: 'Georgia, serif' },
  Fraunces: { files: [['fraunces', '100 900'], ['design/fraunces-italic', '100 900', '', 'italic']], as: 'Georgia, serif' },
  Pacifico: { files: [['design/pacifico', '400']], as: 'cursive' },
  Caveat: { files: [['caveat', '400 700']], as: '"Segoe Print", cursive' },
  'Permanent Marker': { files: [['permanent-marker', '400']], as: '"Segoe Print", cursive' },
  'Special Elite': { files: [['special-elite', '400']], as: '"Courier New", monospace' },
  'JetBrains Mono': { files: [['jetbrains-mono', '100 800']], as: 'Consolas, monospace' },
};
const loaded = new Map();
const b64 = (name) => { if (!loaded.has(name)) loaded.set(name, fs.readFileSync(path.join(ASSETS, `${name}.woff2`)).toString('base64')); return loaded.get(name); };
/** The @font-face rules for the families that a source names. */
const faces = (text) => Object.entries(FONTS).filter(([name]) => text.includes(name)).flatMap(([name, { files }]) => files.map(([file, weight, stretch, style]) =>
  `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${b64(file)}) format("woff2");font-weight:${weight};${stretch ? `font-stretch:${stretch};` : ''}font-style:${style || 'normal'}}`)).join('\n');

// ground, ink on it, two accents, a quiet tone and what can be read on the first accent. Every ink has at least 7:1 on its ground.
const PALETTES = {
  ember: ['#fff4e6', '#2a1410', '#e4431b', '#f6a821', '#f3dcc3', '#fff8f0'],
  midnight: ['#0d1130', '#f3f1ff', '#ff5c8a', '#6d7dff', '#1f2656', '#1a0510'],
  forest: ['#f2efe2', '#17301f', '#2f6b45', '#d98324', '#dbdcc4', '#f7f6ea'],
  sea: ['#eaf4f4', '#0b2b3c', '#0f7c8c', '#ff7a59', '#c5e0e1', '#f2fbfb'],
  mono: ['#f4f3f0', '#111111', '#111111', '#8a8781', '#dddad3', '#f4f3f0'],
  ink: ['#111113', '#f5f3ee', '#f5d90a', '#ff5533', '#26262b', '#14130a'],
  clay: ['#f0e4d7', '#3a2119', '#b4532f', '#5d6f52', '#dfcbb6', '#fff6ec'],
  candy: ['#ffe9f1', '#3b0d3a', '#e5167a', '#1fb5a8', '#ffc6dc', '#fff3f8'],
  lemon: ['#ffd92e', '#1a1a1a', '#1a1a1a', '#ff4d2e', '#ffe97f', '#ffd92e'],
  grape: ['#2a0e4a', '#fbeeff', '#ffb52e', '#e84fd1', '#45207a', '#2a0e4a'],
  ice: ['#f5f8fc', '#101c34', '#2457e6', '#7fb2ff', '#dfe8f6', '#f7faff'],
  sage: ['#eef0e8', '#26302a', '#5d7a63', '#c98f6b', '#d5dccd', '#ffffff'],
  noir: ['#141210', '#f1e6d2', '#c9a25e', '#7e2b2b', '#2a2622', '#191307'],
  cobalt: ['#1438d6', '#ffffff', '#ffe14a', '#ff7bbf', '#2e52ef', '#0d1c5c'],
};
const NAMES = ['ground', 'ink', 'accent', 'second', 'quiet', 'on-accent'];

// Drawn in a box of 100 by 100, in the colour of the text round them.
const wave = (n, a, r = 46) => { let d = ''; for (let i = 0; i <= 240; i++) { const t = (i / 240) * 2 * Math.PI, k = r + a * Math.cos(n * t); d += `${i ? 'L' : 'M'}${(50 + k * Math.sin(t)).toFixed(2)} ${(50 - k * Math.cos(t)).toFixed(2)}`; } return `${d}Z`; };
const spikes = (n, inner, r = 49) => { let d = ''; for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * 2 * Math.PI, k = i % 2 ? inner : r; d += `${i ? 'L' : 'M'}${(50 + k * Math.sin(t)).toFixed(2)} ${(50 - k * Math.cos(t)).toFixed(2)}`; } return `${d}Z`; };
const fill = (d) => `<path d="${d}" fill="currentColor"/>`;
const line = (d, w = 5) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const SHAPES = {
  seal: fill(wave(18, 2.6)), scallop: fill(wave(10, 4, 45)), flower: fill(wave(6, 12, 37)), burst: fill(spikes(20, 39)), star: fill(spikes(5, 20)), spark: fill('M50 1C53 34 66 47 99 50C66 53 53 66 50 99C47 66 34 53 1 50C34 47 47 34 50 1Z'),
  asterisk: line('M50 6V94M12 28L88 72M12 72L88 28', 15), blob: fill('M53 4C78 2 97 20 95 47C93 70 86 91 57 95C31 99 7 84 5 56C3 31 24 7 53 4Z'), blob2: fill('M28 9C49 -2 71 9 84 25C98 42 99 66 83 81C68 96 47 91 31 92C14 92 3 77 5 59C7 40 8 20 28 9Z'),
  arch: fill('M4 100V50A46 46 0 0 1 96 50V100Z'), half: fill('M1 75A49 49 0 0 1 99 75Z'), quarter: fill('M0 0H100A100 100 0 0 1 0 100Z'), circle: fill('M50 1A49 49 0 1 1 49.9 1Z'), ring: '<circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="14"/>', pill: fill('M25 25H75A25 25 0 0 1 75 75H25A25 25 0 0 1 25 25Z'), diamond: fill('M50 1L99 50L50 99L1 50Z'), triangle: fill('M50 6L98 92H2Z'),
  underline: line('M3 56C22 46 44 44 62 48C44 50 28 54 22 60C44 54 72 50 97 54', 4), loop: line('M12 54C10 24 40 10 66 14C92 18 98 44 84 64C70 84 34 90 16 72C4 60 8 34 30 20', 2.6), arrow: line('M6 60C24 26 56 22 90 44M90 44L72 40M90 44L82 62', 5), zigzag: line('M2 58L18 42L34 58L50 42L66 58L82 42L98 58', 6), squiggle: line('M2 50C10 34 18 34 26 50S42 66 50 50S66 34 74 50S90 66 98 50', 6),
  heart: fill('M50 90C20 66 5 48 5 30C5 14 17 6 28 6C38 6 46 12 50 21C54 12 62 6 72 6C83 6 95 14 95 30C95 48 80 66 50 90Z'), drop: fill('M50 3C66 28 82 46 82 65A32 32 0 0 1 18 65C18 46 34 28 50 3Z'), bolt: fill('M58 2L16 56H44L36 98L84 40H54Z'), leaf: fill('M92 8C40 6 8 30 10 66C11 78 16 86 20 90C26 66 42 44 70 32C48 50 34 70 28 92C60 100 96 74 92 8Z'), sun: `<circle cx="50" cy="50" r="22" fill="currentColor"/>${line('M50 6V17M50 83V94M6 50H17M83 50H94M19 19L27 27M73 73L81 81M81 19L73 27M27 73L19 81', 7)}`, moon: fill('M64 6A45 45 0 1 0 94 64A38 38 0 0 1 64 6Z'), cloud: fill('M26 80A20 20 0 0 1 24 40A27 27 0 0 1 75 36A22 22 0 0 1 76 80Z'),
  pin: '<path d="M50 4A33 33 0 0 0 17 37C17 60 50 96 50 96S83 60 83 37A33 33 0 0 0 50 4ZM50 50A13 13 0 1 1 50 24A13 13 0 0 1 50 50Z" fill="currentColor" fill-rule="evenodd"/>', clock: `<circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="8"/>${line('M50 26V52L68 62', 8)}`, calendar: `${line('M12 22H88V90H12ZM12 42H88M32 10V28M68 10V28', 8)}`, phone: fill('M28 6C36 4 42 24 41 30C40 35 32 36 32 41C34 52 48 66 59 68C64 68 65 60 70 59C76 58 96 64 94 72C92 86 80 95 68 94C38 90 10 62 6 32C5 20 14 8 28 6Z'), mail: line('M8 22H92V78H8ZM8 26L50 58L92 26', 8), globe: `<circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="7"/>${line('M8 50H92M50 8C28 34 28 66 50 92C72 66 72 34 50 8', 7)}`, check: line('M12 54L38 80L90 22', 13), cross: line('M16 16L84 84M84 16L16 84', 13), plus: line('M50 10V90M10 50H90', 14), quote: fill('M8 80V48C8 28 20 18 40 16V30C30 32 26 38 26 46H42V80ZM56 80V48C56 28 68 18 88 16V30C78 32 74 38 74 46H90V80Z'), ticket: '<path d="M4 24H96V42A8 8 0 0 0 96 58V76H4V58A8 8 0 0 0 4 42Z" fill="currentColor"/>', note: fill('M36 14L88 4V70A15 12 0 1 1 78 59V28L46 34V80A15 12 0 1 1 36 69Z'), cup: `<path d="M10 28H74V56C74 74 62 84 42 84S10 74 10 56Z" fill="currentColor"/>${line('M74 38H82A12 12 0 0 1 82 62H72', 7)}`,
};

const svgUrl = (s) => `url("data:image/svg+xml,${encodeURIComponent(s).replace(/%20/g, ' ')}")`;
const noise = (freq, octaves, matrix, extra = '') => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" stitchTiles="stitch" seed="7"/><feColorMatrix values="${matrix}"/>${extra}</filter><rect width="400" height="400" filter="url(#n)"/></svg>`);
// Around the middle grey, which leaves the colours under it as they are.
const GREY = '1.6 0 0 0 -.3  1.6 0 0 0 -.3  1.6 0 0 0 -.3  0 0 0 0 1';

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
page{display:block;position:relative;width:var(--page-w);height:var(--page-h);overflow:hidden;container-type:size;isolation:isolate;background:var(--ground);color:var(--ink);font-family:var(--text);font-size:3.2cqmin;line-height:1.35;font-kerning:normal;text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased;font-optical-sizing:auto;font-synthesis:none}
img,svg{display:block;max-width:100%}
svg{overflow:visible}
ul,ol{list-style:none}
table{border-collapse:collapse}
.margin{position:absolute;inset:var(--m,6.5cqmin);display:flex;flex-direction:column}
.fill{position:absolute;inset:0}
.col{display:flex;flex-direction:column}.row{display:flex;align-items:center}.grid{display:grid;grid-template-columns:repeat(12,1fr);column-gap:2cqmin}
.between{justify-content:space-between}.push{margin-top:auto}.mid{align-items:center;justify-content:center;text-align:center}.end{text-align:right}
.g1{gap:1cqmin}.g2{gap:2cqmin}.g3{gap:3.4cqmin}.g4{gap:5.5cqmin}
h1,h2,h3,.display{font-family:var(--display);font-weight:var(--display-weight,700);line-height:.95;text-wrap:balance}
p{text-wrap:pretty}
.t1{font-size:25cqmin;line-height:.84}.t2{font-size:16cqmin;line-height:.88}.t3{font-size:10cqmin;line-height:.94}.t4{font-size:6.4cqmin;line-height:1.04}.t5{font-size:4.2cqmin;line-height:1.2}.t6{font-size:3cqmin;line-height:1.35}.t7{font-size:2.3cqmin;line-height:1.4}
.caps{text-transform:uppercase;letter-spacing:.12em}.tight{letter-spacing:-.035em}.nb{white-space:nowrap}.num{font-variant-numeric:tabular-nums lining-nums}
[data-fit]{white-space:nowrap;display:block;width:100%}[data-fit=box]{white-space:normal}
.rule{height:0;border-top:.25cqmin solid currentColor;width:100%}
.tag{display:inline-flex;align-items:center;gap:.5em;padding:.45em .95em;border-radius:99cqmin;background:var(--accent);color:var(--on-accent);line-height:1.1;width:max-content}
.photo{width:100%;height:100%;object-fit:cover}
.arch{border-radius:50cqmin 50cqmin 0 0;overflow:hidden}.round{border-radius:50%;overflow:hidden}
.polaroid{background:#fff;padding:1.6cqmin 1.6cqmin 6cqmin;box-shadow:0 1.2cqmin 3.4cqmin rgb(0 0 0/.28)}
.lift{filter:drop-shadow(0 1.4cqmin 2.4cqmin rgb(0 0 0/.3))}
.duo{position:relative;isolation:isolate;background:var(--ground);overflow:hidden}.duo img{filter:grayscale(1) contrast(1.15);mix-blend-mode:multiply}.duo::after{content:"";position:absolute;inset:0;background:var(--accent);mix-blend-mode:lighten}
shape{display:block;width:1em;height:1em;flex:none}shape svg{width:100%;height:100%}
draw{display:block;position:relative;width:46cqmin;flex:none}draw svg{width:100%;height:100%}
.badge{position:absolute;width:25cqmin;aspect-ratio:1;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.05;padding:2cqmin;transform:rotate(-7deg);z-index:3}
.credits{position:absolute;left:1.2cqmin;bottom:1cqmin;max-width:80cqw;padding:.25em .7em;border-radius:9em;background:rgb(0 0 0/.45);color:#fff;font:500 max(1.2cqmin,6.4px)/1.3 var(--text);z-index:4}
month{display:block;container-type:inline-size;width:100%}month h3{font-size:min(1.5em,11cqi);line-height:1.1;margin-bottom:.5em;white-space:nowrap}month h3 em{font-style:normal;font-weight:400;opacity:.75}page:has(month~month~month) month em{display:none}
.days{display:grid;grid-template-columns:repeat(7,1fr);font-size:min(1em,7.2cqi);font-variant-numeric:tabular-nums lining-nums}.days span{display:flex;align-items:center;justify-content:center;min-height:1.8em}.days b{font-weight:500}
.wd{opacity:.92;font-weight:600}.off b{color:color-mix(in srgb,var(--accent) 72%,var(--ink));font-weight:700}.on b{display:grid;place-items:center;width:1.75em;height:1.75em;border-radius:50%;background:var(--accent);color:var(--on-accent)}
.wd i{font-style:normal;display:none}.boxes .wd i{display:inline}
.boxes{--edge:max(1px,.05em) solid color-mix(in srgb,currentColor 32%,transparent)}month.boxes{height:100%;display:flex;flex-direction:column}.boxes .days{flex:1;grid-template-rows:auto;grid-auto-rows:1fr;border-left:var(--edge)}
.boxes .day{align-items:flex-start;justify-content:flex-start;padding:.4em .5em;border-right:var(--edge);border-bottom:var(--edge)}.boxes .wd{border-bottom:var(--edge);justify-content:flex-start;padding:0 .6em;font-size:.85em}
qr{display:block;width:16cqmin;height:16cqmin;background:#fff;flex:none}qr svg{width:100%;height:100%}
.grain,.paper,.halftone,.dots,.stripes,.squares,.rays,.mesh,.vignette,.scan{position:absolute;inset:0;pointer-events:none}
.grain{background:${noise(0.8, 2, GREY)};background-size:400px;opacity:.3;mix-blend-mode:soft-light}
.paper{background:${noise(0.035, 4, '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -.5 .42')};background-size:900px;opacity:.35;mix-blend-mode:multiply}
.halftone{background:radial-gradient(circle,currentColor 32%,transparent 36%) 0 0/2cqmin 2cqmin;-webkit-mask:linear-gradient(var(--to,to top),#000,transparent 70%);mask:linear-gradient(var(--to,to top),#000,transparent 70%)}
.dots{background:radial-gradient(circle,currentColor 18%,transparent 21%) 0 0/3cqmin 3cqmin}
.stripes{background:repeating-linear-gradient(var(--turn,45deg),currentColor 0 1.4cqmin,transparent 1.4cqmin 2.8cqmin)}
.squares{background:linear-gradient(currentColor .14cqmin,transparent .14cqmin) 0 0/5cqmin 5cqmin,linear-gradient(90deg,currentColor .14cqmin,transparent .14cqmin) 0 0/5cqmin 5cqmin}
.rays{background:repeating-conic-gradient(from 0deg at var(--x,50%) var(--y,50%),currentColor 0 7.5deg,transparent 7.5deg 15deg)}
.mesh{background:radial-gradient(60% 50% at 15% 12%,var(--accent),transparent 70%),radial-gradient(55% 55% at 88% 22%,var(--second),transparent 70%),radial-gradient(70% 60% at 70% 95%,var(--accent),transparent 72%),radial-gradient(60% 50% at 8% 90%,var(--second),transparent 70%)}
.vignette{background:radial-gradient(75% 75% at 50% 45%,transparent 55%,rgb(0 0 0/.55))}
.scan{background:repeating-linear-gradient(0deg,currentColor 0 .15cqmin,transparent .15cqmin .6cqmin);opacity:.12}
`;

module.exports = { FONTS, PALETTES, NAMES, SHAPES, CSS, faces };
