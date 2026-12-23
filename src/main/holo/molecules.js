'use strict';
// Molecules, atoms and crystals, worked out rather than written down.

const ATOMS = {
  H: ['Hydrogen', '#f4f5f7', 0.32], C: ['Carbon', '#4a505c', 0.46], N: ['Nitrogen', '#3e6ff5', 0.44], O: ['Oxygen', '#e5383b', 0.43], S: ['Sulfur', '#f2c230', 0.55], P: ['Phosphorus', '#f5803e', 0.55],
  Cl: ['Chlorine', '#3fbf5f', 0.54], F: ['Fluorine', '#9be36b', 0.4], Na: ['Sodium', '#9d6bff', 0.5], Fe: ['Iron', '#c8743c', 0.55],
};
const NOTE = { H: 'The smallest atom, with a single bond', C: 'The backbone of life, with four bonds', N: 'Makes three bonds', O: 'Makes two bonds and pulls hard on electrons' };

// name: [title, atoms as "El x y z", bonds as "a-b" or "a=b", what is worth knowing]
const M = {
  water: ['Water, H₂O', 'O 0 0 0|H 0.76 -0.59 0|H -0.76 -0.59 0', '0-1 0-2', 'Its bend makes it stick to itself, which is why it forms drops.'],
  'carbon dioxide': ['Carbon dioxide, CO₂', 'C 0 0 0|O 1.16 0 0|O -1.16 0 0', '0=1 0=2', 'Straight as a rod. It lets sunlight in and holds warmth back.'],
  methane: ['Methane, CH₄', 'C 0 0 0|H .63 .63 .63|H -.63 -.63 .63|H -.63 .63 -.63|H .63 -.63 -.63', '0-1 0-2 0-3 0-4', 'Natural gas: four hydrogens as far apart as they can be.'],
  ammonia: ['Ammonia, NH₃', 'N 0 .1 0|H .94 -.27 0|H -.47 -.27 .81|H -.47 -.27 -.81', '0-1 0-2 0-3', 'A little tripod. Most fertiliser begins with it.'],
  oxygen: ['Oxygen, O₂', 'O -.6 0 0|O .6 0 0', '0=1', 'Two atoms that hold each other with a double bond.'],
  ozone: ['Ozone, O₃', 'O 0 .4 0|O 1.08 -.26 0|O -1.08 -.26 0', '0=1 0-2', 'High up it shields us from ultraviolet light.'],
  hydrogen: ['Hydrogen, H₂', 'H -.37 0 0|H .37 0 0', '0-1', 'The lightest gas there is.'],
  nitrogen: ['Nitrogen, N₂', 'N -.55 0 0|N .55 0 0', '0#1', 'Most of the air. Its triple bond is very hard to break.'],
  ethanol: ['Ethanol, C₂H₆O', 'C -1.2 -.2 0|C .1 .5 0|O 1.2 -.4 0|H -2.1 .4 0|H -1.25 -.85 .89|H -1.25 -.85 -.89|H .15 1.15 .89|H .15 1.15 -.89|H 2.05 .1 0', '0-1 1-2 0-3 0-4 0-5 1-6 1-7 2-8', 'The alcohol in wine, beer and hand gel.'],
  'hydrogen peroxide': ['Hydrogen peroxide, H₂O₂', 'O -.7 0 0|O .7 0 0|H -1 .75 .5|H 1 .75 -.5', '0-1 0-2 1-3', 'Water with one oxygen too many, which it is keen to give away.'],
  benzene: ['Benzene, C₆H₆', Array.from({ length: 12 }, (_, i) => { const a = ((i % 6) * Math.PI) / 3, r = i < 6 ? 1.4 : 2.48; return `${i < 6 ? 'C' : 'H'} ${(Math.cos(a) * r).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)} 0`; }).join('|'), '0=1 1-2 2=3 3-4 4=5 5-0 0-6 1-7 2-8 3-9 4-10 5-11', 'A flat ring whose electrons are shared by all six carbons.'],
  caffeine: ['Caffeine, C₈H₁₀N₄O₂', 'N 1.1 1.0 0|C 0 1.75 0|N -1.2 1.05 0|C -1.2 -.35 0|C 0 -1.05 0|C 1.2 -.35 0|O 0 2.97 0|O 2.35 -.95 0|N -2.2 -1.25 0|C -1.6 -2.45 0|N -.25 -2.4 0|C 2.35 1.8 0|C -2.45 1.85 0|C .7 -3.4 0|H -2.15 -3.35 0|H 3.2 1.1 0|H 2.35 2.45 .89|H 2.35 2.45 -.89|H -3.3 1.15 0|H -2.45 2.5 .89|H -2.45 2.5 -.89|H .2 -4.35 0|H 1.33 -3.3 .89|H 1.33 -3.3 -.89', '0-1 1-2 2-3 3=4 4-5 5-0 1=6 5=7 3-8 8=9 9-10 10-4 0-11 2-12 10-13 9-14 11-15 11-16 11-17 12-18 12-19 12-20 13-21 13-22 13-23', 'It fits where your brain’s sleepiness signal should go, so you feel awake.'],
  glucose: ['Glucose, C₆H₁₂O₆', 'C 1.2 .75 .2|C 0 1.45 -.25|C -1.25 .75 .25|C -1.25 -.7 -.2|C .05 -1.4 .25|O 1.2 -.65 -.2|O 2.35 1.4 -.25|O 0 2.75 .3|O -2.4 1.45 -.2|O -2.45 -1.35 .3|C .15 -2.85 -.2|O 1.35 -3.4 .3|H 1.25 .75 1.3|H 0 1.45 -1.35|H -1.25 .75 1.35|H -1.25 -.7 -1.3|H .05 -1.35 1.35|H 3.1 .95 .1|H -.8 3.2 0|H -3.15 .95 .1|H -2.4 -2.25 0|H .1 -2.85 -1.3|H -.7 -3.4 .2|H 1.4 -4.3 0', '0-1 1-2 2-3 3-4 4-5 5-0 0-6 1-7 2-8 3-9 4-10 10-11 0-12 1-13 2-14 3-15 4-16 6-17 7-18 8-19 9-20 10-21 10-22 11-23', 'The sugar that your cells burn for energy.'],
  aspirin: ['Aspirin, C₉H₈O₄', 'C -1.4 0 0|C -.7 1.21 0|C .7 1.21 0|C 1.4 0 0|C .7 -1.21 0|C -.7 -1.21 0|C 1.45 2.5 0|O 2.65 2.55 .3|O .75 3.6 -.3|O 2.75 0 .35|C 3.6 -.95 -.1|O 3.35 -1.9 -.8|C 5 -.7 .45|H -2.48 0 0|H -1.24 2.15 0|H 1.24 -2.15 0|H -1.24 -2.15 0|H 1.3 4.4 -.25|H 5.7 -1.3 -.05|H 5.25 .35 .3|H 5.05 -.95 1.5', '0-1 1=2 2-3 3=4 4-5 5=0 2-6 6=7 6-8 3-9 9-10 10=11 10-12 0-13 1-14 4-15 5-16 8-17 12-18 12-19 12-20', 'First made from a substance in willow bark.'],
};
const ALIAS = {
  h2o: 'water', 'water molecule': 'water', co2: 'carbon dioxide', ch4: 'methane', 'natural gas': 'methane', nh3: 'ammonia', o2: 'oxygen', o3: 'ozone', h2: 'hydrogen', n2: 'nitrogen', alcohol: 'ethanol', h2o2: 'hydrogen peroxide', peroxide: 'hydrogen peroxide', c6h6: 'benzene', coffee: 'caffeine', sugar: 'glucose', c6h12o6: 'glucose',
};

const f = (v) => Number(v.toFixed(3));

function molecule(name) {
  const [title, atoms, bonds, about] = M[name], k = 2;
  const at = atoms.split('|').map((a) => a.split(' ')).map(([el, ...p]) => ({ el, p: p.map((v) => Number(v) * k) }));
  const parts = [], seen = new Set(), signs = new Set();
  at.forEach(({ el, p }) => {
    const [word, colour, r] = ATOMS[el];
    parts.push({ name: word, shape: 'ball', size: [r * k * 0.92], at: p.map(f), colour, finish: 'shiny', note: NOTE[el] || '', quiet: signs.has(word) });
    signs.add(word);
    seen.add(el);
  });
  for (const b of bonds.split(' ')) {
    const [, i, kind, j] = /^(\d+)([-=#])(\d+)$/.exec(b), n = { '-': 1, '=': 2, '#': 3 }[kind], from = at[i].p, to = at[j].p;
    const d = to.map((v, q) => v - from[q]), long = Math.hypot(...d);
    // Double bonds lie side by side, in the plane of the page unless the bond points out of it.
    const side = Math.abs(d[2] / long) > 0.8 ? [1, 0, 0] : [-d[1] / long, d[0] / long, 0];
    for (let q = 0; q < n; q++) {
      const off = (q - (n - 1) / 2) * 0.34;
      parts.push({ name: 'Bond', quiet: true, shape: 'path', size: [n > 1 ? 0.09 : 0.13], points: [from.map((v, w) => f(v + side[w] * off)), to.map((v, w) => f(v + side[w] * off))], colour: '#c9ced6', finish: 'shiny', note: 'Atoms hold together by sharing electrons', stays: true });
    }
  }
  return { title, about, parts, tilt: 0.15 };
}

const ELEMENTS = 'Hydrogen H,Helium He,Lithium Li,Beryllium Be,Boron B,Carbon C,Nitrogen N,Oxygen O,Fluorine F,Neon Ne,Sodium Na,Magnesium Mg,Aluminum Al,Silicon Si,Phosphorus P,Sulfur S,Chlorine Cl,Argon Ar,Potassium K,Calcium Ca,Scandium Sc,Titanium Ti,Vanadium V,Chromium Cr,Manganese Mn,Iron Fe,Cobalt Co,Nickel Ni,Copper Cu,Zinc Zn,Gallium Ga,Germanium Ge,Arsenic As,Selenium Se,Bromine Br,Krypton Kr'.split(',').map((e) => e.split(' '));
const SPARE = { Gold: ['Au', 79, 118, [2, 8, 18, 32, 18, 1]], Silver: ['Ag', 47, 61, [2, 8, 18, 18, 1]], Uranium: ['U', 92, 146, [2, 8, 18, 32, 21, 9, 2]], Iodine: ['I', 53, 74, [2, 8, 18, 18, 7]], Lead: ['Pb', 82, 126, [2, 8, 18, 32, 18, 4]], Mercury: ['Hg', 80, 121, [2, 8, 18, 32, 18, 2]], Platinum: ['Pt', 78, 117, [2, 8, 18, 32, 17, 1]], Tin: ['Sn', 50, 69, [2, 8, 18, 18, 4]] };
const NEUTRONS = [0, 2, 4, 5, 6, 6, 7, 8, 10, 10, 12, 12, 14, 14, 16, 16, 18, 22, 20, 20, 24, 26, 28, 28, 30, 30, 32, 30, 34, 34, 38, 42, 42, 46, 44, 48];

/** How the electrons of the first 36 are spread over the shells */
function shells(z) {
  if (z <= 2) return [z];
  if (z <= 10) return [2, z - 2];
  if (z <= 18) return [2, 8, z - 10];
  if (z <= 20) return [2, 8, 8, z - 18];
  const outer = z === 24 || z === 29 ? 1 : z > 30 ? z - 28 : 2;
  return [2, 8, z - 10 - outer, outer];
}

function elementOf(name) {
  const n = name.toLowerCase().replace('aluminium', 'aluminum').replace('sulphur', 'sulfur');
  const i = ELEMENTS.findIndex(([w, s]) => w.toLowerCase() === n || (n.length < 3 && s.toLowerCase() === n && n !== 'as' && n !== 'i'));
  if (i >= 0) return { word: ELEMENTS[i][0], z: i + 1, neutrons: NEUTRONS[i], rings: shells(i + 1) };
  const w = Object.keys(SPARE).find((k) => k.toLowerCase() === n);
  return w ? { word: w, z: SPARE[w][1], neutrons: SPARE[w][2], rings: SPARE[w][3] } : null;
}

function atom(name = 'carbon') {
  const e = elementOf(name) || elementOf('carbon'), parts = [];
  // As many grains as can be told apart; a heavy nucleus is a ball full of them.
  const all = Math.min(44, e.z + e.neutrons), share = e.z / (e.z + e.neutrons), protons = Math.max(1, Math.round(all * share)), r = 0.42, big = all === 1 ? 0 : r * 0.92 * Math.cbrt(all);
  let given = 0;
  for (let i = 0; i < all; i++) {
    const y = all === 1 ? 0 : 1 - (2 * (i + 0.5)) / all, a = i * 2.39996, q = Math.sqrt(1 - y * y), deep = big * (all > 14 && i % 3 === 0 ? 0.45 : 0.82);
    const plus = Math.round(((i + 1) * protons) / all) > given;
    if (plus) given++;
    parts.push({ name: plus ? 'Proton' : 'Neutron', shape: 'ball', size: [r], at: [Math.cos(a) * q * deep, y * deep, Math.sin(a) * q * deep].map(f), colour: plus ? '#ff5a4f' : '#8fa3c8', finish: 'shiny', note: plus ? `${e.z} of them. Their number makes it ${e.word.toLowerCase()}` : `${e.neutrons} of them. They hold the nucleus together`, quiet: parts.some((p) => p.name === (plus ? 'Proton' : 'Neutron')) });
  }
  const from = big + 1.5, step = e.rings.length > 5 ? 0.9 : 1.15;
  e.rings.forEach((n, k) => {
    const R = from + k * step, tilt = [k * 23 + 12, 0, k * 37 - 20];
    parts.push({ name: `Shell ${k + 1}`, shape: 'ring', size: [R, 0.018], turn: tilt, colour: '#7fd6ff', finish: 'glow', note: `${n} electron${n > 1 ? 's' : ''} here`, quiet: k > 0 && k < e.rings.length - 1 });
    // Dozens of dots would only be a blur.
    const seen = Math.min(n, 18);
    parts.push({ name: 'Electron', shape: 'ball', size: [0.16], at: [R, 0, 0], copies: { n: seen, axis: 'y' }, turn: tilt, plane: true, spin: { axis: 'y', secs: 5 + k * 2.5 }, colour: '#59e0ff', finish: 'glow', note: 'Tiny, and never really in one place', quiet: k !== 0 });
  });
  return { title: `${e.word} atom`, about: `${e.z} proton${e.z > 1 ? 's' : ''}, ${e.neutrons} neutron${e.neutrons === 1 ? '' : 's'} and ${e.z} electron${e.z > 1 ? 's' : ''}. In truth the nucleus is far smaller, like a pea in a stadium.`, parts, tilt: 0.3 };
}

function crystal(kind) {
  const parts = [], bond = (a, b) => parts.push({ name: 'Bond', quiet: true, shape: 'path', size: [0.08], points: [a, b], colour: '#c9ced6', stays: true, note: '' });
  if (kind === 'diamond') {
    const base = [[0, 0, 0], [2, 2, 0], [2, 0, 2], [0, 2, 2]], pts = [];
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) for (const b of base) for (const s of [0, 1]) pts.push([b[0] + 4 * x + s - 3.5, b[1] + 4 * y + s - 3.5, b[2] + 4 * z + s - 3.5]);
    pts.forEach((p, i) => parts.push({ name: 'Carbon', shape: 'ball', size: [0.42], at: p, colour: '#8fd3ff', finish: 'glass', quiet: i > 0, note: 'Every atom holds four others, in every direction. Nothing gives way' }));
    pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => Math.abs(Math.hypot(...p.map((v, k) => v - q[k])) - Math.sqrt(3)) < 0.01 && bond(p, q)));
    return { title: 'Diamond', about: 'Pure carbon, like the tip of a pencil, only stacked differently.', parts, tilt: 0.3 };
  }
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) {
    const na = (x + y + z) % 2 === 0, p = [x, y, z].map((v) => (v - 1.5) * 1.7);
    parts.push({ name: na ? 'Sodium' : 'Chlorine', shape: 'ball', size: [na ? 0.5 : 0.78], at: p, colour: na ? '#9d6bff' : '#46c46a', finish: 'shiny', quiet: parts.some((q) => q.name === (na ? 'Sodium' : 'Chlorine')), note: na ? 'Gave one electron away' : 'Took that electron' });
  }
  return { title: 'Salt crystal', about: 'Sodium and chlorine take turns in every direction, so grains of salt are little cubes.', parts, tilt: 0.35 };
}

/** @returns a model by what they call it, or null */
function chemistry(name) {
  const n = name.toLowerCase().replace(/₂/g, '2').replace(/₄/g, '4').trim();
  let m;
  if ((m = /^(?:(?:an? |the )?(?:(\w+) atom|atom(?: of (\w+))?)|(\w+)['’]s atom)$/.exec(n))) return elementOf(m[1] || m[2] || m[3] || 'carbon') ? atom(m[1] || m[2] || m[3] || 'carbon') : null;
  if (/^(?:salt|table salt|sodium chloride|nacl)(?: crystal| lattice| molecule)?$/.test(n)) return crystal('salt');
  if (/^diamond(?: crystal| lattice| structure)?$/.test(n)) return crystal('diamond');
  m = /^(?:an? |the )?(.+?)( molecule)?s?$/.exec(n);
  if (!m) return null;
  const sure = m[2] || !/^(?:water|sugar|coffee|alcohol|oxygen|hydrogen|nitrogen|natural gas)$/.test(m[1]); // "a hologram of water" is no molecule
  const key = M[m[1]] ? m[1] : ALIAS[m[1]];
  return key && sure ? molecule(key) : null;
}

module.exports = { chemistry, molecule, atom, crystal, shells, MOLECULES: Object.keys(M) };
