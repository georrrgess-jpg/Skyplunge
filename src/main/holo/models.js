'use strict';
// The models that Bob knows by heart, so that they stand there at once and cost nothing.
// Written in the lines of parse.js; what a line cannot say comes after it: how a part
// moves, where it goes when the thing is taken apart (burst), and whether a cut goes through it.
const { build, keyOf } = require('./parse');
const { chemistry } = require('./molecules');
const { round, many, f } = require('./ready/kit');

/** lines or [line, more] to a model */
function make({ title, about, rows, ...rest }) {
  const list = rows.map((r) => (Array.isArray(r) ? r : [r]));
  const { parts, problems } = build(title, list.map(([l]) => l));
  if (problems.length) throw new Error(`${title}: ${problems[0]}`);
  const firsts = parts.filter((p) => !p.of); // the second of a pair has no line of its own
  list.forEach(([, more], i) => {
    if (!more) return;
    Object.assign(firsts[i], more);
    const two = parts.find((p) => p.of === firsts[i].id), k = two && 'xyz'.indexOf(two.mirror);
    const places = more.places?.map((q) => q.map((v, n) => (n === k || (n > 2 && n < 6 && n - 3 !== k) ? -v || 0 : v))); // the copies of it lie on the other side as well
    if (two) Object.assign(two, more, more.burst && { burst: more.burst.map((v, n) => (n === k ? -v : v)) }, places && { places });
  });
  return { title, about, parts, ...rest };
}

/** The corners of a line cut off, and cut off again, until it is a curve. Its ends stay where they are. */
const curved = (p, times = 3) => (times ? curved([p[0], ...p.slice(1).flatMap((b, i) => [0.25, 0.75].map((k) => [f(p[i][0] + (b[0] - p[i][0]) * k), f(p[i][1] + (b[1] - p[i][1]) * k)])), p.at(-1)], times - 1) : p);

const planet = (name, r, orbit, secs, skin, note, more) => [`${name}: ball ${r} ${skin} orbits Sun ${orbit} ${secs}s spins ${f(r * 6 + 2)}s - ${note}`, more];

/** The slope of the volcano, or a coat below it: rows of points around it, from the foot (0) to the mouth (1). @param out how far it stands off, for snow that lies on it */
const slope = (coat, from = 0, to = 1, out = 0) => many(23, (i, u) => { const t = from + (to - from) * u, y = -1.55 + 5.1 * t - coat * 0.28 * (0.4 + 0.6 * t), r = Math.max(0.42, (0.55 + 4.55 * (1 - t) ** 1.75) * (1 - coat * 0.115)); return many(72, (j) => { const a = (-j / 72) * 2 * Math.PI, gully = 1 - (0.05 + 0.07 * (1 - t)) * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (Math.abs(Math.sin(a * 5.5 + Math.sin(a * 2) * 1.6 + t * 1.2)) + 0.5 * Math.abs(Math.sin(a * 12 + 1)) - 0.6) + 0.03 * Math.sin(a * 3 + 1); return [f(Math.cos(a) * (r * gully + out)), f(y + (from && !i ? 0.16 * Math.sin(a * 7) + 0.1 * Math.sin(a * 13) : 0) + out * 0.6), f(Math.sin(a) * (r * gully + out))]; }); });

const MODELS = {
  'solar system': {
    say: ['solar system', 'planets', 'our planets', 'the planets', 'sun and planets', 'sun and the planets'],
    make: () => ({
      title: 'The solar system', tilt: 0.42, about: 'Eight planets around one star. The distances are squeezed together; in truth Neptune is thirty times as far from the Sun as we are.',
      rows: [
        ['Sun: ball 1.7 sun spins 40s - A star. It holds 99.8 percent of everything here', { shine: 1 }],
        planet('Mercury', 0.25, 2.55, 6, 'mercury', 'The smallest and fastest. Its year is 88 days'),
        planet('Venus', 0.42, 3.4, 10, 'venus', 'The hottest planet, wrapped in thick cloud'),
        planet('Earth', 0.45, 4.5, 14, 'earth', 'The only one we know with life on it'),
        '(Moon): ball 0.1 moon orbits Earth 0.72 4s - Our Moon, always with the same face to us',
        planet('Mars', 0.34, 5.5, 20, 'mars', 'A cold desert with the tallest volcano of all'),
        ['(Asteroids): dots 6.3 700 stone - Rubble left over from the beginning', { belt: 0.28, spin: { axis: 'y', secs: 90 } }],
        planet('Jupiter', 1.05, 7.8, 34, 'jupiter', 'The giant. All the other planets would fit inside it'),
        planet('Saturn', 0.85, 10.2, 50, 'saturn', 'Its rings are ice and rock, and mostly only a few yards thick'),
        ['(Rings): disc 1.9 0.01 at 0 0 0 sand in Saturn', { rings: [1.07, 1.9], turn: [22, 0, 12] }],
        planet('Uranus', 0.62, 12, 70, 'uranus', 'It rolls around the Sun lying on its side'),
        planet('Neptune', 0.6, 13.5, 95, 'neptune', 'The windiest place we know. Its year takes 165 of ours'),
      ],
    }),
  },
  earth: {
    say: ['earth', 'the earth', 'earth s layers', 'layers of the earth', 'earth layers', 'inside of the earth', 'inside the earth', 'globe', 'our planet', 'planet earth'],
    make: (said) => ({
      title: 'Inside the Earth', tilt: 0.25, open: /layer|inside|core|cut/.test(said), about: 'The ground we stand on is thinner, for its size, than the skin of an apple.',
      rows: [
        ['Inner core: ball 1.05 #fff0b8 glow - Solid iron, as hot as the face of the Sun', { whole: true }],
        ['Outer core: shell 1.95 1.05 #ffb02e glow - Liquid iron. Its swirling makes the magnetic field'],
        ['Mantle: shell 3.35 1.95 #d9502a - Rock so hot that it creeps, an inch or two a year'],
        ['Crust: shell 3.5 3.35 earth - The solid skin, 3 to 45 miles thick'],
        ['(Air): ball 3.62 #7cc4ff glass', { air: 1, stays: true, whole: true }],
      ],
      spin: 40,
    }),
  },
  moon: {
    say: ['earth and moon', 'earth and the moon', 'moon phases', 'phases of the moon', 'the moon s phases', 'eclipse', 'solar eclipse', 'lunar eclipse', 'moon', 'the moon'],
    make: (said) => (/^(?:the )?moon$/.test(said) ? { title: 'The Moon', tilt: 0.1, turn: -1.5, spin: 40, about: 'It is as wide as the United States, and moves away from us by a thumb’s width every year.', rows: ['Moon: ball 3 moon - The dark seas are old lava', ['(Tranquility): ball 0.07 at 2.79 0.04 -1.18 yellow glow - Here people first stood on it, in 1969', { quiet: false, name: 'First landing' }]] } : {
      title: 'Earth, Moon and Sun', tilt: 0.35, sunlight: true, about: 'The Sun always lights half of the Moon. How much of that half we see changes as it goes around us.',
      rows: [
        'Earth: ball 1.3 earth spins 9s - We look at the Moon from here',
        'Moon: ball 0.42 moon orbits Earth 4 24s - Lit on the side of the Sun, wherever it is',
        '(Path): ring 4 0.015 #7fd6ff glow',
        ...[['New moon', 4, 0], ['First quarter', 0, -4], ['Full moon', -4, 0], ['Last quarter', 0, 4]].map(([n, x, z]) => `${n}: ball 0.06 at ${x} 0 ${z} #7fd6ff glow - ${{ 'New moon': 'Its lit side looks away from us', 'Full moon': 'We see all of the lit side' }[n] || 'We see half of the lit side'}`),
        ['Sunlight: arrow 1.6 0.05 at 7 0 0 yellow glow - The Sun is over there, 390 times as far away as the Moon', { turn: [0, 0, 180] }],
        '(Ray): arrow 1.6 0.05 at 7 0 1.6 turned 0 0 180 yellow glow', '(Ray2): arrow 1.6 0.05 at 7 0 -1.6 turned 0 0 180 yellow glow',
      ],
    }),
  },
  saturn: {
    say: ['saturn', 'planet saturn', 'saturn s rings'],
    make: () => ({ title: 'Saturn', tilt: 0.32, about: 'So light that it would float, if there were a bath large enough.', rows: [
      'Saturn: ball 2 saturn spins 16s - Almost all hydrogen and helium',
      ['Rings: disc 4.6 0.01 sand - Ice and rock, from grains to houses', { rings: [2.45, 4.6], burst: [0, 2.5, 0] }],
      'Titan: ball 0.28 #e0a040 orbits Saturn 6 20s - Its largest moon, with rain and lakes of methane',
      'Enceladus: ball 0.14 ice orbits Saturn 5.2 11s - An ocean lies under its ice',
    ] }),
  },
  'black hole': {
    say: ['black hole', 'black holes', 'the black hole', 'event horizon'],
    make: () => ({ title: 'A black hole', tilt: 0.2, about: 'So much mass in so little space that not even light gets away.', rows: [
      ['Event horizon: ball 1.25 black - Past this line there is no way back', { void: true, whole: true, stays: true }],
      ['Accretion disc: disc 5 0.02 lava - Falling gas, rubbed so hot that it shines', { swirl: [1.75, 5], whole: true }],
      ['Bent light: ring 1.52 0.05 #ffe2b0 glow - Light from behind, bent all the way around', { faces: true, whole: true, stays: true }],
      ['Jet: cone 0.5 5 at 0 3.6 0 #8fc8ff glow - Some black holes shoot out matter almost as fast as light', { jet: true, burst: [0, 1, 0] }],
      ['(Jet2): cone 0.5 5 at 0 -3.6 0 turned 180 0 0 #8fc8ff glow', { jet: true, burst: [0, -1, 0] }],
    ] }),
  },
  dna: {
    say: ['dna', 'dna molecule', 'double helix', 'dna strand', 'strand of dna', 'gene'],
    make: () => {
      const rows = [], n = 22, up = 0.44, r = 1.5, pair = [['Adenine', '#ff7a59', 'Thymine', '#ffd23f'], ['Guanine', '#3fbf8f', 'Cytosine', '#4f8cff']], A = [], B = [];
      for (let i = 0; i < n; i++) {
        const a = i * 0.6, y = f((i - (n - 1) / 2) * up), x = f(Math.cos(a) * r), z = f(Math.sin(a) * r), g = pair[(i * 7 + 3) % 5 < 2 ? 0 : 1], turn = (i * 5) % 3 === 0;
        A.push(`${x} ${y} ${z}`);
        B.push(`${-x} ${y} ${-z}`);
        const [n1, c1, n2, c2] = turn ? [g[2], g[3], g[0], g[1]] : g, tell = { Adenine: 'A, which only fits T', Thymine: 'T, which only fits A', Guanine: 'G, which only fits C', Cytosine: 'C, which only fits G' };
        // One of each has its name, spread from bottom to top
        const once = (w) => (i < { Adenine: 3, Thymine: 7, Guanine: 12, Cytosine: 16 }[w] || rows.some((q) => String(q).startsWith(`${w}:`)) ? `(${w})` : w);
        rows.push(`${once(n1)}: path 0.13 ${x} ${y} ${z}, 0 ${y} 0 ${c1} shiny - ${tell[n1]}`, `${once(n2)}: path 0.13 0 ${y} 0, ${-x} ${y} ${-z} ${c2} shiny - ${tell[n2]}`);
      }
      return { title: 'DNA', tilt: 0.12, spin: 16, about: 'Three billion of these rungs spell out a person, and they fit into every cell.', rows: [`Backbone: path 0.24 ${A.join(', ')} #a78bfa shiny - Sugar and phosphate hold the letters in line`, `(Backbone2): path 0.24 ${B.join(', ')} #7c9cf5 shiny - The second strand is the first one’s mirror`, ...rows] };
    },
  },
  cell: {
    say: ['cell', 'animal cell', 'human cell', 'inside of a cell', 'inside a cell', 'a living cell', 'living cell'],
    make: () => ({ title: 'An animal cell', tilt: 0.45, spin: 60, open: true, about: 'A town in a drop of water: a library, power stations, workshops and a post office.', rows: [
      ['Membrane: shell 4 3.86 #f7a8c4 glass - The wall that decides who may come in', { burst: [0, -1.4, 0] }],
      ['Nucleus: shell 1.35 1.22 at -0.6 0 -0.4 #8e5bf0 - The library. It keeps the DNA', {}],
      ['Nucleolus: ball 0.5 at -0.6 0 -0.4 #d946b8 - Makes the parts of ribosomes', { whole: true }],
      ...[[1.9, 0.9, -0.8, 20], [1.7, -1.4, 0.2, 70], [-2.1, 1.8, -0.9, 120], [-1.9, -1.9, -0.6, 40], [0.4, 2.5, -1.3, 10], [0.6, -2.7, -0.9, 95]].map(([x, y, z, a], i) => [`${i ? '(Mito' + i + ')' : 'Mitochondrion'}: capsule 0.32 0.75 at ${x} ${y} ${z} turned 0 0 ${a} orange shiny - A power station. It burns sugar`, { whole: true }]),
      ...[0, 1, 2, 3].map((i) => [`${i ? '(Golgi' + i + ')' : 'Golgi body'}: path 0.11 ${[-1, -0.5, 0, 0.5, 1].map((k) => `${f(1.6 + k * (0.75 - i * 0.08))} ${f(-0.35 - k * k * 0.35 + i * 0.27 - 0.2)} 1.1`).join(', ')} amber shiny - The post office. It wraps and sends`, { whole: true }]),
      ...[0, 1, 2].map((i) => [`${i ? '(ER' + i + ')' : 'Endoplasmic reticulum'}: path 0.1 ${Array.from({ length: 13 }, (_, k) => { const a = 1.4 + k * 0.24, r = 1.72 + i * 0.3 + (k % 2) * 0.1; return `${f(-0.6 + Math.cos(a) * r)} ${f(Math.sin(a) * r)} ${f(0.1 + i * 0.12)}`; }).join(', ')} #4fb8e8 shiny - Folded corridors where proteins are made`, { whole: true }]),
      ['Ribosomes: dots 3.2 170 #ffd23f - Tiny workshops that build proteins', { whole: true }],
      ...[[2.6, -0.4, -1.4], [-0.3, -2.2, 1], [-2.7, 0.2, 0.8]].map(([x, y, z], i) => [`${i ? '(Lys' + i + ')' : 'Lysosome'}: ball 0.34 at ${x} ${y} ${z} green shiny - The recycling yard`, { whole: true }]),
    ] }),
  },
  virus: {
    say: ['virus', 'coronavirus', 'corona virus', 'covid virus', 'covid', 'flu virus'],
    make: () => ({ title: 'A virus', open: false, tilt: 0.2, spin: 24, about: 'Not quite alive: only instructions in a wrapping. A thousand of them side by side are as wide as a hair.', rows: [
      ['Envelope: shell 2 1.85 #7a8fb8 rough - A skin of fat. Soap tears it open', {}],
      ...Array.from({ length: 38 }, (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / 38, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q], at = (r) => d.map((v) => f(v * r)).join(' ');
        return [`${i ? '(S' + i + ')' : 'Spike protein'}: path 0.09 ${at(1.95)}, ${at(2.55)} #e5484d - The key that fits a lock on our cells`, `(Tip${i}): blob ${at(2.62)} 0.24, ${d.map((v, k) => f(v * 2.72 + (k === i % 3 ? 0.16 : -0.08))).join(' ')} 0.18 #ff6b61`];
      }).flat(),
      ['RNA: path 0.1 ' + Array.from({ length: 60 }, (_, i) => { const a = i * 0.62, y = Math.sin(i * 0.17) * 1.05, r = Math.sqrt(Math.max(0.05, 1.5 - y * y)); return `${f(Math.cos(a) * r)} ${f(y)} ${f(Math.sin(a) * r)}`; }).join(', ') + ' amber shiny - The instructions for making more of itself', { whole: true, burst: [0, 0, 0] }],
    ] }),
  },
  neuron: {
    say: ['neuron', 'nerve cell', 'brain cell', 'a nerve', 'nerve'],
    make: () => ({ title: 'A nerve cell', tilt: 0.1, about: 'Your brain has 86 billion. A signal can run along one at 250 miles an hour.', rows: [
      'Cell body: blob -4 0 0 0.95, -4.5 0.4 0.2 0.5, -3.5 0.4 0 0.45, -4.3 -0.5 0 0.5, -3.4 0 0 0.45 #8e7bf5 shiny - Adds up what comes in and decides',
      ['Nucleus: ball 0.4 at -4 0 0.6 #ffd23f glow - The center of the cell', { whole: true }],
      ...[[-5.4, 1.5, 0.5], [-6, 0.2, -0.6], [-5.3, -1.5, 0.3], [-4, 2, -0.6], [-3.9, -2, -0.5]].flatMap(([x, y, z], i) => [`${i ? '(D' + i + ')' : 'Dendrites'}: path 0.14 -4 0 0, ${f((x - 4) / 2)} ${f(y / 2 + 0.15)} ${f(z / 2)}, ${x} ${y} ${z} #8e7bf5 shiny - Branches that listen to other cells`, `(DA${i}): path 0.07 ${x} ${y} ${z}, ${f(x * 1.12)} ${f(y * 1.45 + 0.3)} ${z}`, `(DB${i}): path 0.07 ${x} ${y} ${z}, ${f(x * 1.14 - 0.2)} ${f(y * 1.1 - 0.3)} ${f(z + 0.4)}`].map((l, k) => (k ? `${l} #a594ff` : l))),
      ['Axon: path 0.13 -3.4 0 0, -1.5 0.12 0, 0.5 -0.1 0, 2.5 0.1 0, 4.2 0 0 #ffb224 shiny - The cable that carries the signal away', { flow: 1.6 }],
      ...[-2.4, -1.1, 0.2, 1.5, 2.8].map((x, i) => `${i ? '(My' + i + ')' : 'Myelin'}: capsule 0.33 0.55 at ${x} 0 0 turned 0 0 90 #6fd3e8 shiny - Insulation. The signal leaps from gap to gap`),
      ...[[5.4, 1.3, 0.4], [5.8, 0.3, -0.5], [5.5, -1.1, 0.3]].flatMap(([x, y, z], i) => [[`(T${i}): path 0.08 4.2 0 0, ${f((x + 4.2) / 2)} ${f(y * 0.6)} ${z / 2}, ${x} ${y} ${z} #ffb224`, { flow: 1.6 }], `${i ? '(E' + i + ')' : 'Synapse'}: ball 0.22 at ${x} ${y} ${z} pink glow - Here it is handed on to the next cell`]),
    ] }),
  },
  heart: {
    say: ['heart', 'human heart', 'the heart', 'beating heart'],
    make: () => ({ title: 'The human heart', tilt: 0.08, beat: 0.95, about: 'A pump as large as your fist. It beats a hundred thousand times a day.', rows: [
      'Left ventricle: blob 0.55 -0.7 0.2 1.25, 0.75 -1.6 0.35 0.85, 0.7 -2.35 0.4 0.42, 0.7 0.1 0 1 #c43a3f flesh - The strongest part. It pushes blood through the whole body',
      'Right ventricle: blob -0.6 -0.5 0.75 1, -0.15 -1.3 0.85 0.75, -0.75 0.15 0.6 0.8 #a83440 flesh - Pushes blood into the lungs',
      'Right atrium: blob -1.35 0.95 0.2 0.82, -1.5 0.45 0.35 0.55 #7d5fb0 flesh - Used blood arrives here',
      'Left atrium: blob 0.85 1.15 -0.55 0.8, 1.25 0.85 -0.3 0.5 #d9545a flesh - Fresh blood from the lungs arrives here',
      ['Aorta: path 0.38 0.1 0.6 0, 0.05 1.8 0.1, 0.25 2.65 -0.1, 0.95 2.95 -0.5, 1.5 2.45 -0.95, 1.55 1.2 -1.15, 1.5 -0.4 -1.2 #e5484d flesh - The great road out to the body', { flow: 1.9 }],
      ...[[0.1, 2.6, -0.02, 0, 3.7, 0], [0.5, 2.85, -0.25, 0.55, 3.8, -0.25], [0.95, 2.9, -0.5, 1.15, 3.75, -0.5]].map((p, i) => `(Br${i}): path 0.15 ${p.slice(0, 3).join(' ')}, ${p.slice(3).join(' ')} #e5484d flesh`),
      ['Pulmonary artery: path 0.34 -0.5 0.3 0.85, -0.3 1.4 0.85, 0.2 2 0.5, 1.1 2.15 0, 2.2 2.1 -0.2 #4d7fd6 flesh - Carries used blood to the lungs', { flow: 1.9 }],
      '(PA2): path 0.26 0.2 2 0.4, -0.8 2.05 -0.35, -2.1 1.95 -0.5 #4d7fd6 flesh',
      'Vena cava: path 0.27 -1.3 1 -0.05, -1.22 2 -0.12, -0.98 2.75 -0.2, -0.82 3.3 -0.24 #3f6fc4 flesh - Brings used blood back', '(VC2): path 0.29 -1.35 0.5 -0.25, -1.22 -0.6 -0.6, -1.02 -1.35 -0.8, -0.95 -1.9 -0.85 #3f6fc4 flesh',
      'Coronary arteries: path 0.06 0.15 0.7 1.15, 0.3 0 1.5, 0.45 -0.8 1.5, 0.65 -1.7 1.2, 0.7 -2.4 0.85 amber flesh - Feed the heart itself', '(CA2): path 0.05 0.3 0 1.5, 0.95 -0.4 1.35, 1.45 -1.05 0.95 amber flesh', '(CA3): path 0.05 0.38 -0.55 1.52, -0.15 -1.1 1.62, -0.45 -1.4 1.45 amber flesh',
    ] }),
  },
  eye: {
    say: ['eye', 'human eye', 'eyeball', 'the eye'],
    make: () => ({ title: 'The human eye', tilt: 0.2, turn: -0.9, open: true, about: 'A camera that focuses, cleans itself and adjusts to the dark.', rows: [
      ['Sclera: shell 3 2.86 #f4efe9 shiny - The white of the eye, a tough coat', {}],
      ['Retina: shell 2.84 2.74 #f07a4a - The film: 120 million cells that catch light', {}],
      ['Vitreous: ball 2.7 #cfeaff glass - Clear jelly that keeps it round', { whole: false, quiet: false, soft: 0.16 }],
      ['Cornea: ball 1.75 at 0 0 1.55 #dff3ff glass - The clear window. It does most of the focusing', { whole: true, burst: [0, 0, 2.2], soft: 0.3 }],
      ['Iris: ring 0.95 0.34 at 0 0 2.42 #2f7fd1 shiny - A ring of muscle that opens and closes', { turn: [90, 0, 0], flat: 0.35, whole: true, burst: [0, 0, 1.5] }],
      ['Lens: ball 0.95 0.95 0.45 at 0 0 1.95 #fff3cf glass - Bends to focus near or far', { whole: true, burst: [0, 0, 0.7], soft: 0.6 }],
      ['Optic nerve: path 0.42 -0.65 0 -3.15, -0.8 0 -3.7, -1.3 0 -4.9 #ffc861 shiny - The cable to the brain', { flow: 2, whole: true, burst: [0, 0, -1] }],
      ['Light: arrow 2.4 0.05 at 0 0 5.4 turned 0 90 0 yellow glow - It is turned upside down on its way in. The brain turns it back', { whole: true, stays: true }],
    ] }),
  },
  volcano: {
    say: ['volcano', 'volcanoes', 'inside of a volcano', 'inside a volcano', 'erupting volcano', 'volcanic eruption'],
    make: () => ({ title: 'A volcano', tilt: 0.16, open: true, cut: 'z', about: 'Gas in the molten rock pushes it up, like shaking a bottle of soda.', rows: [
      // Its slopes grow steeper towards the mouth, and water has cut gullies into them
      ...[[0, '#5b4a3f', 'Rock layers', 'Old lava and ash, one coat for each eruption'], [1, '#86684f', '(L2)', ''], [2, '#51433a', '(L3)', ''], [3, '#9c7758', '(L4)', '']].map(([k, d, n, note]) => [`${n}: box 0.1 0.1 0.1 ${d} rough${note ? ` - ${note}` : ''}`, { grid: slope(k), skinned: { around: true, ends: true }, burst: [0, k * 0.1, 0] }]),
      ['(Snow): box 0.1 0.1 0.1 #e9edf2 rough', { grid: slope(0, 0.72, 0.95, 0.035), skinned: { around: true } }],
      ['Ground: tube 5.6 1.1 at 0 -2.2 0 #6f5a48 rough - The Earth’s crust', {}], ['(Meadow): tube 5.62 0.16 at 0 -1.6 0 #55733d rough', {}], ['(Deep rock): tube 5.58 0.5 at 0 -2.98 0 #4a3d35 rough', {}],
      ['(Trees): cone 0.13 0.42 #35562f rough', { ...{ places: round(46, 5.1, (x, z, i) => [f(x * (0.92 + ((i * 5) % 7) * 0.022)), -1.34, f(z * (0.92 + ((i * 5) % 7) * 0.022)), 0, 0, 0, f(0.65 + ((i * 3) % 5) * 0.13)]) } }],
      ['Magma chamber: blob 0 -2.3 0 1.35, 1.2 -2.4 0.1 0.95, -1.2 -2.35 -0.1 1 lava - A pool of molten rock, miles down', { whole: true }],
      ['Main vent: path 0.3 0 -1.6 0, 0.08 0.4 0, -0.05 2 0, 0 3.6 0 lava - The way up', { whole: true, flow: 1.4 }],
      ['Side vent: path 0.16 0.05 0.5 0, 1 1 0, 1.9 1.35 0 lava - Some of it finds another way out', { whole: true, flow: 1.4 }],
      ['Crater: ring 0.62 0.13 at 0 3.62 0 #3d322c rough - The mouth', { whole: true }],
      ['Lava flow: path 0.17 0.4 3.6 0.35, 0.95 2.6 0.75, 1.45 1.7 1.15, 2.2 0.7 1.6, 3.2 -0.5 2.4 lava - It can be 2,200 degrees Fahrenheit', { whole: true, flow: 4 }],
      ['Ash cloud: dots 1.9 420 at 0 5.6 0 #a9a3a0 - It can rise higher than planes fly', { smoke: true, whole: true }],
      ['(Sparks): dots 0.9 90 at 0 4.2 0 lava', { fountain: true, whole: true }],
    ] }),
  },
  engine: {
    say: ['engine', 'car engine', 'combustion engine', 'four stroke engine', 'piston engine', 'petrol engine', 'gas engine', 'motor'],
    make: () => {
      const rows = [], secs = 2.4, phase = [0, 0.5, 0.5, 0], x = (i) => f((i - 1.5) * 1.75);
      phase.forEach((ph, i) => {
        const n = (w) => (i ? `(${w}${i})` : w);
        rows.push([`${n('Piston')}: tube 0.66 0.75 at ${x(i)} 1.1 0 silver - Pushed down by burning fuel`, { crank: { r: 0.62, long: 2.75, phase: ph, secs, part: 'piston' }, whole: true, burst: [0, 1.6, 0] }],
          [`${n('Connecting rod')}: box 0.26 2.75 0.2 at ${x(i)} 0 0 steel - Turns up and down into round and round`, { crank: { r: 0.62, long: 2.75, phase: ph, secs, part: 'rod' }, whole: true, burst: [0, 0.4, 0] }],
          [`${n('Cylinder')}: pipe 0.84 2.3 0.7 at ${x(i)} 1.35 0 #8fb8e8 glass - The room in which it burns`, { burst: [0, 1.1, 0], soft: 0.28 }],
          [`${n('Spark plug')}: tube 0.09 0.6 at ${x(i)} 2.85 0 white shiny - Lights the fuel, up to 50 times a second`, { burst: [0, 3.2, 0], whole: true }],
          [`(Fire${i}): ball 0.5 at ${x(i)} 2.3 0 lava glow`, { crank: { r: 0.62, long: 2.75, phase: ph, turn: [0, 2, 3, 1][i], secs, part: 'fire' }, whole: true }],
          ...[-0.32, 0.32].map((z, k) => [`${i || k ? '(V' + i + k + ')' : 'Valve'}: path 0.07 ${x(i)} 3.2 ${z}, ${x(i)} 2.5 ${z} gold - Lets air in and smoke out`, { burst: [0, 2.6, 0], whole: true }]),
          ...[-0.2, 0.2].map((d, k) => [`(W${i}${k}): box 0.13 1.5 0.95 at ${f(x(i) + d)} -1.6 0 #6f7985 metal`, { crank: { r: 0.62, long: 2.75, phase: ph, secs, part: 'web' }, whole: true, burst: [0, -1, 0] }]));
      });
      rows.push(['Crankshaft: tube 0.24 8 at 0 -1.6 0 turned 0 0 90 steel - Carries the turning to the wheels', { spin: { axis: 'y', secs: 2.4 }, whole: true, burst: [0, -1, 0] }], ['Flywheel: gear 1.25 0.3 36 at 4.1 -1.6 0 turned 0 0 90 #596270 metal - Heavy, so that it runs smoothly', { spin: { axis: 'y', secs: 2.4 }, whole: true, burst: [2, -1, 0] }],
        ['Cylinder head: box 7.2 0.32 1.9 at 0 2.66 0 #a5adb8 metal - The lid, with the valves in it', { burst: [0, 2, 0], soft: 0.5, finish: 'glass' }], ['Oil pan: box 7.2 0.9 1.9 at 0 -2.75 0 #3a3f4a metal - Keeps the oil that everything runs in', { burst: [0, -2.2, 0] }]);
      return { title: 'A four-cylinder engine', tilt: 0.22, turn: 0.55, still: true, about: 'Suck, squeeze, bang, blow. The four cylinders take turns, so one is always pushing.', rows };
    },
  },
  gears: {
    say: ['gears', 'gear', 'gear train', 'cogs', 'gear ratio', 'gearbox'],
    make: () => {
      const hub = (r) => `turned ${f(r * 0.62)} -0.42, ${r} -0.42, ${f(r * 1.05)} -0.38, ${f(r * 1.05)} 0.38, ${r} 0.42, ${f(r * 0.62)} 0.42`, shaft = (r) => `turned 0 -1.02, ${r} -1.02, ${r} 0.62, ${f(r * 0.9)} 0.68, ${f(r * 0.9)} 0.72, 0 0.72`;
      const all = [[-3.55, 0, 'brass', 0.4, 0.22], [0, 0, '#b9c0ca metal', 0.66, 0.32], [2.75, 2.7, '#c07a4a metal', 0.54, 0.27]];
      return { title: 'Gears', tilt: 0.2, turn: 0.45, still: true, about: 'A small gear that drives a large one turns more slowly, but pushes harder.', rows: [
        ['Small gear: gear 1.1 0.5 12 at -3.55 0 0 turned 90 0 0 brass spins y 4s - 12 teeth. It turns the fastest', { polish: 0.26, burst: [-0.4, 0, 1.3] }], ['Large gear: gear 2.2 0.5 24 at 0 0 0 turned 90 0 0 #b9c0ca metal spins y -8s - 24 teeth: half as fast, twice as strong', { polish: 0.28, phase: 7.5, burst: [0, 0, 1.9] }], ['Middle gear: gear 1.65 0.5 18 at 2.75 2.7 0 turned 90 0 0 #c07a4a metal spins y 6s - 18 teeth', { polish: 0.26, phase: 1, burst: [0.4, 0.3, 1.3] }],
        ...all.flatMap(([x, y, color, r, thin], i) => [[`(Hub ${i}): ${hub(r)} at ${x} ${y} 0 turned 90 0 0 ${color}`, { polish: 0.36, burst: [0.4 * (i - 1), i === 2 ? 0.3 : 0, i === 1 ? 1.9 : 1.3] }], [`${i ? `(Shaft ${i})` : 'Shafts'}: ${shaft(thin)} at ${x} ${y} 0 turned 90 0 0 #d3d8df metal - They carry the turning in and out`, { polish: 0.2, whole: true, burst: [0, 0, 0] }], [`(Key ${i}): box 0.09 0.1 0.5 at ${x} ${f(y + thin)} 0.45 #59606a metal`, { whole: true, burst: [0, 0, 0] }],
          [`${i ? `(Bearing ${i})` : 'Bearings'}: turned ${f(thin + 0.02)} -0.98, ${f(thin + 0.34)} -0.98, ${f(thin + 0.34)} -0.72, ${f(thin + 0.26)} -0.66, ${f(thin + 0.02)} -0.66 at ${x} ${y} 0 turned 90 0 0 #8c949f metal - Rings of steel balls. Without them the shafts would wear out in a day`, { burst: [0, 0, -0.5] }]]),
        ['Plate: slab -4.9 -1.1, -4.5 -1.5, 0.9 -2.7, 1.9 -2.5, 4.7 2, 4.7 3.2, 3.3 4.7, 2.2 4.7, -0.6 2.6, -4.5 1.5, -4.9 1.1 at 0 0 -1.08 thick 0.16 #5a6472 matt - Holds all of them at the right distance', { bevel: 0.04, smooth: true, burst: [0, 0, -1.3] }],
      ] };
    },
  },
  windmill: {
    say: ['wind turbine', 'windmill', 'wind mill', 'wind power', 'turbine'],
    make: () => ({ title: 'A wind turbine', tilt: 0.12, turn: 0.4, still: true, about: 'One turn of a large one can power a home for a day.', rows: [
      ['Blades: turned 0 0, 0.2 0.3, 0.32 1, 0.2 2.8, 0.05 4.2, 0 4.3 at 0 0.3 0 white x3 around z spins z 4s - Shaped like wings. The wind pulls them round', { at: [0, 3, 1.15], lift: 0.3, squash: [1, 1, 0.3], burst: [0, 0, 1.6] }], ['Hub: ball 0.42 at 0 3 1.1 silver - ', { burst: [0, 0, 1.2] }],
      ['Housing: capsule 0.55 1.6 at 0 3 -0.2 turned 90 0 0 #dfe7f0 glass - ', { soft: 0.35, burst: [0, 1.6, 0] }], ['Gearbox: gear 0.36 0.3 14 at 0 3 0.35 turned 90 0 0 gold spins y 4s - Turns slow into fast, a hundred times', { whole: true, burst: [0, 0.2, 0.3] }], ['Generator: tube 0.32 0.6 at 0 3 -0.5 turned 90 0 0 copper spins y 0.6s - Magnets race past copper wire, and power flows', { whole: true, burst: [0, 0.2, -0.6] }],
      ['Tower: turned 0.55 -5, 0.42 -1, 0.3 2.6, 0 2.6 white shiny - Up high the wind is stronger', {}], ['Cable: path 0.07 0 2.5 0, 0 -4.7 0, 1.6 -5 0.9, 3.4 -5 1.5 amber glow - To the grid', { flow: 2.2, whole: true }], ['(Ground): tube 3.8 0.25 at 0 -5.15 0 grass rough', { stays: true }],
    ] }),
  },
  pyramid: {
    say: ['pyramid', 'pyramids', 'great pyramid', 'pyramid of giza', 'great pyramid of giza', 'egyptian pyramid'],
    make: () => {
      const n = 27, rows = Array.from({ length: n }, (_, i) => [`${i ? '(Step' + i + ')' : 'Limestone blocks'}: box ${f(8.05 - i * 0.283)} 0.2 ${f(8.05 - i * 0.283)} at 0 ${f(i * 0.187 - 0.08)} 0 ${['#d9b97c', '#cba968', '#d3b274', '#c6a264'][(i * 7) % 4]} rough - Over two million of them, 2.5 tons each`, { bevel: 0.012, burst: [0, i * 0.062, 0] }]);
      return { title: 'The Great Pyramid', tilt: 0.24, spin: 60, open: true, cut: 'z', about: 'For 3,800 years nothing that people built was taller.', rows: [...rows, ['Capstone: pyramid 0.62 0.42 at 0 5.09 0 gold - Perhaps it was covered in gold', { burst: [0, 2.4, 0] }],
        ["King's chamber: box 0.9 0.55 0.5 at 0.1 2 0 #ff7a59 glow - Granite, with an empty stone coffin", { whole: true }], ["Queen's chamber: box 0.6 0.42 0.4 at 0.1 1.05 0 #ffb224 glow - No queen was ever laid here", { whole: true }], ['Grand gallery: path 0.13 -0.9 0.75 0, 0 1.75 0 #ffd23f glow - A steep hall, 28 feet high', { whole: true }], ['Entrance: path 0.07 -3.4 1.05 0, -1.8 0.25 0, -0.9 0.75 0 #ffd23f glow - 56 feet above the ground', { whole: true }], ['Underground chamber: box 0.8 0.3 0.4 at 0 -1.1 0 #c98a4a glow - Cut into the rock and never finished', { whole: true }], ['(Down): path 0.06 -1.8 0.25 0, -0.3 -1.1 0 #ffd23f glow', { whole: true }],
        ['(Desert): tube 6.4 0.25 at 0 -0.3 0 sand rough', { stays: true }]] };
    },
  },
  'eiffel tower': {
    say: ['eiffel tower', 'the eiffel tower'],
    make: () => {
      const rows = [], w = (y) => 2.6 * Math.exp(-y * 0.42) + 0.06, levels = [0, 0.6, 1.2, 1.9, 2.6, 3.3, 4, 4.7, 5.5, 6.3, 7.2, 8.2];
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) rows.push(`(Leg${sx}${sz}): path 0.1 ${levels.map((y) => `${f(sx * w(y))} ${y} ${f(sz * w(y))}`).join(', ')} #a77b4f metal`);
      for (const s of [1, -1]) for (const across of [0, 1]) levels.slice(0, -1).forEach((y, i) => {
        const y2 = levels[i + 1], p = (k, v) => (across ? `${f(s * w(v))} ${v} ${f(k * w(v))}` : `${f(k * w(v))} ${v} ${f(s * w(v))}`);
        rows.push(`(X${rows.length}): path 0.045 ${p(-1, y)}, ${p(1, y2)} #b98a5c metal`, `(X${rows.length + 1}): path 0.045 ${p(1, y)}, ${p(-1, y2)} #b98a5c metal`);
      });
      return { title: 'The Eiffel Tower', tilt: 0.1, spin: 36, about: 'Built in two years for a world fair, and meant to be pulled down after twenty.', rows: [
        ...rows, ['First floor: box 3.3 0.16 3.3 at 0 1.9 0 #8f683f metal - 187 feet up, with a glass floor', {}], ['Second floor: box 1.95 0.14 1.95 at 0 3.3 0 #8f683f metal - 381 feet up', {}], ['Top: box 0.62 0.26 0.62 at 0 8.3 0 #8f683f metal - 906 feet up. Eiffel had a small flat here', {}], ['Antenna: path 0.04 0 8.4 0, 0 9.6 0 steel - Radio saved the tower from being torn down', {}],
        ['Iron lattice: ball 0.05 at 0.9 2.6 0.9 gold glow - 18,000 pieces held by 2.5 million rivets', {}], ...[[2.6, 2.6], [2.6, -2.6], [-2.6, 2.6], [-2.6, -2.6]].map(([x, z], i) => `(Foot${i}): box 1.1 0.4 1.1 at ${x} -0.1 ${z} stone`), ['(Square): box 7.4 0.14 7.4 at 0 -0.36 0 #6f8f5f rough', {}],
      ] };
    },
  },
  battery: {
    say: ['battery', 'lithium battery', 'lithium ion battery', 'inside of a battery'],
    make: () => ({ title: 'A lithium battery', tilt: 0.3, turn: 0.5, still: true, about: 'Charging pushes lithium to one side. Using it lets the lithium come home, and its electrons take the long way through your phone.', rows: [
      ['Graphite: box 1.4 3.4 2.4 at -2.6 0 0 #3a3f4a rough - The minus side, where lithium waits when it is full', { burst: [-1.2, 0, 0] }], ['Copper foil: box 0.14 3.7 2.5 at -3.4 0 0 copper - Collects the electrons', { burst: [-2, 0, 0] }], ['Metal oxide: box 1.4 3.4 2.4 at 2.6 0 0 #5b6fd6 rough - The plus side', { burst: [1.2, 0, 0] }], ['Aluminum foil: box 0.14 3.7 2.5 at 3.4 0 0 silver - Hands the electrons back', { burst: [2, 0, 0] }],
      ['Separator: box 0.12 3.4 2.4 at 0 0 0 white - Lets lithium through, but no electrons', { finish: 'glass', soft: 0.55, burst: [0, 0, 0] }], ['Electrolyte: box 3.7 3.2 2.3 #7fd0ff glass - The liquid that lithium swims in', { soft: 0.14, burst: [0, 0, 0] }],
      ...[[1, 0.6], [0.2, -0.6], [-0.7, 0.2], [-1.2, 0.9], [-0.2, 0.1]].map(([y, z], i) => [`${i ? '(Li' + i + ')' : 'Lithium ions'}: path 0.02 -1.8 ${y} ${z}, 0 ${f(y + 0.15)} ${z}, 1.8 ${y} ${z} #ffd23f glow - They cross over inside`, { flow: 2.6 + i * 0.3, bead: 0.15, burst: [0, 0, 0] }]),
      ['Wire: path 0.07 -3.4 1.8 0, -3.4 3.1 0, -1 3.4 0, 1 3.4 0, 3.4 3.1 0, 3.4 1.8 0 amber shiny - Electrons run outside, and do the work', { flow: 3 }], ['Lamp: ball 0.5 at 0 3.7 0 #fff0b0 glow - Whatever you power with it', { pulse: 2 }],
    ] }),
  },
  tesseract: {
    say: ['tesseract', 'hypercube', '4d cube', 'four dimensional cube', 'fourth dimension', '4 dimensional cube', 'the fourth dimension'],
    make: () => ({ title: 'A cube in four dimensions', tilt: 0.25, still: true, about: 'We can only see its shadow. Nothing here is bent: the cube simply turns through a direction that we do not have.', rows: [['Tesseract: box 2 2 2 #7fd6ff glow - 16 corners, 32 edges and 24 squares', { four: true, whole: true }]] }),
  },
};

// Those that take more drawing have files of their own.
for (const some of ['body', 'machines', 'world', 'road', 'places', 'craft']) Object.assign(MODELS, require(`./ready/${some}`));

// The names, longest first, so that "earth and moon" is not taken for "earth".
const bare = (s) => keyOf(s).replace(/^(?:an?|the|our|my|some|one) /, '').replace(/^(?:real |nice |big |small |little |giant |detailed |realistic )+/, '');
const NAMES = Object.entries(MODELS).flatMap(([id, m]) => m.say.map((s) => [bare(s), id])).sort((a, b) => b[0].length - a[0].length);

/** @param said what they want to see  @returns a finished model, or null when Bob has none by that name */
function known(said) {
  const name = bare(said);
  const hit = NAMES.find(([n]) => n === name || n === name.replace(/s$/, ''));
  if (hit) return { id: hit[1], ...make(MODELS[hit[1]].make(name)) };
  const c = chemistry(said.replace(/^(?:an?|the|some|one) /i, ''));
  if (!c) return null;
  c.parts.forEach((p, i) => (p.id = `p${i}`, (p.turn ||= [0, 0, 0]), (p.at ||= [0, 0, 0])));
  return { id: keyOf(c.title), ...c };
}

module.exports = { known, MODELS };
