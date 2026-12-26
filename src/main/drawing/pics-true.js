'use strict';
// Small pictures of what used to be shown as something else: messenger RNA as the double helix,
// a knight as a castle, a tide as a tap. SAYS holds the words for them, which go first.
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const n = (v) => Number(v.toFixed(1));

/** One cylinder, cut open, with its piston at y. The valve that is open stands lower. */
const cylinder = (p, y, gas, { left = 0, right = 0, more } = {}) => {
  p.r(-34, -34, 9, 62, 2, 'iron').r(25, -34, 9, 62, 2, 'iron').q(`M-25 -34H25V${y}H-25Z`, gas);
  p.r(-34, -44, 68, 11, 3, 'iron').l(`M-13 -48V${-32 + left}M-21 ${-32 + left}H-5`, 'steel', 4).l(`M13 -48V${-32 + right}M5 ${-32 + right}H21`, 'steel', 4);
  more?.();
  p.l(`M0 ${y + 10}L11 38`, 'steel', 6).r(-25, y, 50, 15, 3, 'steel').b(0, 38, 9, 'iron').b(11, 38, 4.5, 'amber');
};
/** Light as a wave in its colour: the redder, the longer. */
const light = (colour, long) => (p) => { p.r(-46, -30, 92, 60, 16, '#141a38'); p.l(`M${many(41, (i) => { const x = -40 + i * 2; return `${x} ${n(Math.sin((x / long) * Math.PI * 2) * 15)}`; }).join('L')}`, colour, 6.5); };
const dab = (colour) => (p) => p.f('M-30 -22C-14 -40 22 -38 32 -18C44 4 30 34 4 34C-24 36 -44 8 -30 -22Z', colour).s('M-22 -18C-10 -30 8 -30 16 -24C2 -24 -12 -16 -20 -4Z', 0.45);

const ART = {
  strokein: (p) => cylinder(p, 4, '#bfe4fb', { left: 9, more: () => p.l('M-13 -16V-3M-19 -8L-13 -2L-7 -8', 'blue', 4) }),
  strokesqueeze: (p) => cylinder(p, -16, '#8fb8ee', { more: () => p.l('M-14 26V14M-20 20L-14 13L-8 20', 'blue', 4) }),
  strokepower: (p) => cylinder(p, -4, '#ffd27a', { more: () => p.f('M0 -31L7 -21L19 -24L12 -14L18 -6H-18L-12 -14L-19 -24L-7 -21Z', 'orange') }),
  strokeout: (p) => cylinder(p, -8, '#b9bdc9', { right: 9, more: () => p.l('M14 -12V-20', 'iron', 3).b(-6, -17, 5, 'stone').b(-15, -14, 4, 'stone') }),
  lightred: light('#ff5a5f', 40), lightorange: light('#ff9a45', 35), lightyellow: light('#ffd84f', 31), lightgreen: light('#5fd36c', 27), lightblue: light('#5aa2ff', 21), lightviolet: light('#a97bff', 16),
  dabred: dab('red'), daborange: dab('orange'), dabyellow: dab('yellow'), dabgreen: dab('green'), dabblue: dab('blue'), dabviolet: dab('violet'), dabpink: dab('pink'), dabwhite: dab('white'), dabblack: dab('ink'), dabbrown: dab('bark'), dabgrey: dab('stone'),
  tongue: (p) => p.f('M-44 -26C-24 -40 24 -40 44 -26C34 -12 -34 -12 -44 -26Z', '#7a1f33').f('M-24 -22C-26 14 -22 42 0 42S26 14 24 -22C10 -16 -10 -16 -24 -22Z', 'pink').l('M0 -14V22', '#b9406f', 3.4).f('M-46 -28C-30 -44 -10 -42 0 -34C10 -42 30 -44 46 -28C24 -34 -24 -34 -46 -28Z', 'red'),
  nose: (p) => p.f('M-6 -44C-8 -18 -30 2 -30 20C-30 34 -14 34 -8 30C-2 38 10 38 14 30C24 34 34 28 30 14C24 -2 10 -18 10 -44Z', 'skin').e(-13, 25, 6, 4, '#8d4f35').e(14, 24, 6, 4, '#8d4f35').s('M-2 -38C-4 -18 -16 -2 -18 10C-8 2 0 -14 2 -38Z', 0.35),
  emptyplate: (p) => p.b(0, 0, 32, 'white', 0.1).o(0, 0, 21, 'steel', 2.4).l('M-44 -28V34M44 -28V34', 'iron', 5).l('M-48 -30V-14M-40 -30V-14', 'iron', 3),
  brickwall: (p) => { p.r(-44, -34, 88, 70, 3, 'cream'); many(4, (r) => many(r % 2 ? 4 : 3, (i) => { const w = r % 2 && (i === 0 || i === 3) ? 12 : 27, x = r % 2 ? [-43, -29, 0, 29][i] : -43 + i * 29; p.r(x, -33 + r * 17.4, w, 15.4, 2, 'brick'); })); },
  digits: (p) => [['1', -30, 'blue'], ['2', 0, 'orange'], ['3', 30, 'green']].forEach(([v, x, c]) => p.r(x - 14, -19, 28, 38, 7, c).put({ t: 'text', v, x, y: 8, s: 24, b: 760, a: 'middle', fill: '#ffffff' })),
  rna: (p) => { const y = (x) => 13 * Math.sin(x / 11); many(12, (i) => { const x = -42 + i * 7.6; p.l(`M${n(x)} ${n(y(x))}V${n(y(x) + 19)}`, ['red', 'amber', 'green', 'blue'][(i * 3) % 4], 4.4); }); p.l(`M${many(30, (i) => { const x = -46 + i * 3.17; return `${n(x)} ${n(y(x))}`; }).join('L')}`, 'violet', 8); },
  protein: (p) => { const c = ['teal', 'violet', 'orange', 'pink', 'leaf', 'amber', 'sky']; many(26, (i) => { const a = i * 2.4, r = 7.4 * Math.sqrt(i); p.b(n(Math.cos(a) * r * 1.08), n(Math.sin(a) * r), 9.6, c[(i * 3) % 7]); }); },
  amino: (p) => { const P = [[-40, 12], [-22, -6], [-2, 6], [18, -8], [38, 6]]; p.l(`M${P.map((q) => q.join(' ')).join('L')}`, 'brown', 4); P.forEach(([x, y], i) => p.b(x, y, 11, ['leaf', 'amber', 'violet', 'orange', 'teal'][i])); },
  supernova: (p) => { const ray = (r, k) => `M${many(22, (i) => { const a = (i / 22) * Math.PI * 2, q = i % 2 ? r * k : r * (0.8 + ((i * 7) % 5) * 0.06); return `${n(Math.cos(a) * q)} ${n(Math.sin(a) * q)}`; }).join('L')}Z`; p.f(ray(48, 0.52), 'orange').q(ray(36, 0.5), 'yellow').q(ray(22, 0.5), 'white'); },
  knight: (p) => p.f('M-24 40C-24 14 6 4 4 -10C-8 -6 -16 4 -28 0C-34 -14 -16 -30 -6 -38L-6 -48L8 -40C34 -34 34 8 24 40Z', 'cream').c(-6, -22, 3, 'ink').l('M12 -34C24 -24 24 -4 18 14', 'sand', 4).r(-32, 36, 64, 11, 5, 'sand'),
  rook: (p) => p.f('M-18 -14L-12 -2V26H12V-2L18 -14Z', 'cream').f('M-24 -40H-14V-31H-5V-40H5V-31H14V-40H24V-14H-24Z', 'cream').r(-20, 22, 40, 8, 3, 'sand').r(-28, 30, 56, 12, 5, 'sand'),
  hightide: (p) => { p.n('M-46 -30H46V44H-46Z', ['#d9eefb', '#fff5df']); p.f('M10 44L20 -14L46 -20V44Z', 'bark').n('M-46 -8C-32 -16 -22 0 -8 -8S20 0 46 -8V44H-46Z', ['#5cbcec', '#1f6fb5']).l('M-30 26V4M-39 13L-30 3L-21 13', 'white', 5); },
  lowtide: (p) => { p.n('M-46 -30H46V44H-46Z', ['#d9eefb', '#fff5df']); p.f('M-6 44L20 -14L46 -20V44Z', 'bark').f('M-46 44V34C-20 36 0 22 14 12L46 44Z', 'sand').n('M-46 26C-34 20 -26 30 -14 26L-4 24C-14 36 -30 42 -46 40Z', ['#5cbcec', '#1f6fb5']).l('M-30 -14V8M-39 -1L-30 9L-21 -1', 'blue', 5).b(24, 34, 4, 'pink'); },
  sinks: (p) => p.f('M-34 -34L-8 -44L26 -38L36 -16L18 0L-22 -2L-38 -14Z', 'rock').l('M0 12V42M-13 30L0 43L13 30', 'blue', 7),
  rises: (p) => p.f('M-34 38L-8 44L26 42L38 22L20 4L-20 4L-38 20Z', 'red').s('M-34 24L-20 8L8 6L-8 20Z', 0.35).l('M0 -8V-42M-13 -30L0 -43L13 -30', 'orange', 7),
  hangers: (p) => p.l('M-46 -30C-20 6 20 6 46 -30', 'orange', 7).l('M-32 -15V26M-16 -6V26M0 -3V26M16 -6V26M32 -15V26', 'bark', 3.4).r(-46, 24, 92, 12, 3, 'steel'),
  bridgedeck: (p) => p.f('M-46 -4H46V14H-46Z', 'iron').q('M-46 -10H46V-2H-46Z', 'stone').l('M-38 -6H-24M-8 -6H8M24 -6H38', 'white', 2.6).l('M-42 16L-28 30L-14 16L0 30L14 16L28 30L42 16', 'steel', 5).l('M-46 32H46', 'steel', 5),
  pier: (p) => p.n('M-46 18H46V46H-46Z', ['#5cbcec', '#1f6fb5']).f('M-16 -44H16L20 36H-20Z', 'stone').r(-30, 32, 60, 13, 3, 'steel').r(-24, -46, 48, 9, 2, 'steel'),
  negative: (p) => p.r(-26, -38, 52, 84, 8, 'iron').r(-9, -48, 18, 12, 3, 'steel').b(0, -4, 19, 'blue').l('M-9 -4H9', 'white', 5.6),
  positive: (p) => p.r(-26, -38, 52, 84, 8, 'orange').r(-9, -48, 18, 12, 3, 'steel').b(0, -4, 19, 'red').l('M-9 -4H9M0 -13V5', 'white', 5.6),
  trench: (p) => p.n('M-46 -28H46V44H-46Z', ['#5cbcec', '#123f74']).f('M-46 -4C-28 -4 -16 2 -8 38L-2 44H-46ZM46 -8C26 -8 14 4 4 38L2 44H46Z', 'bark').s('M-46 -4C-28 -4 -16 2 -8 38L-14 32C-20 8 -30 4 -46 3Z', 0.3).l('M0 -20V14M-7 7L0 15L7 7', 'white', 4),
  jetnozzle: (p) => p.f('M-44 -30L10 -18V18L-44 30Z', 'steel').q('M-44 -30L10 -18V-6L-44 -10Z', '#ffffff', 0.35).f('M10 -15L46 0L10 15Z', 'orange').q('M10 -8L30 0L10 8Z', 'yellow'),
  resistor: (p) => p.l('M-48 0H48', 'steel', 6).f('M-30 -15C-20 -18 -18 -11 -10 -11H10C18 -11 20 -18 30 -15V15C20 18 18 11 10 11H-10C-18 11 -20 18 -30 15Z', 'sand').r(-20, -13, 6, 26, 0, 'red').r(-6, -11, 6, 22, 0, 'violet').r(6, -11, 6, 22, 0, 'orange').r(18, -14, 5, 28, 0, 'gold'),
  capacitor: (p) => p.l('M-48 0H-9M9 0H48', 'steel', 6).r(-15, -30, 10, 60, 2, 'blue').r(5, -30, 10, 60, 2, 'red'),
  stoma: (p) => p.n('M-46 -40H46V40H-46Z', ['#c9ec9d', '#7cc063']).f('M0 -34C-34 -22 -34 22 0 34C-16 14 -16 -14 0 -34ZM0 -34C34 -22 34 22 0 34C16 14 16 -14 0 -34Z', 'green').q('M0 -34C-16 -14 -16 14 0 34C16 14 16 -14 0 -34Z', '#1f4a2c'),
  liver: (p) => p.f('M-46 0C-48 -30 -10 -36 14 -30C34 -26 48 -20 46 -8C42 6 20 4 8 18C-4 34 -22 36 -34 28C-44 20 -45 10 -46 0Z', '#a13c3c').s('M-38 -6C-34 -24 -10 -28 4 -26C-12 -20 -28 -14 -32 4Z', 0.4).e(6, 14, 7, 11, 'leaf').l('M8 -29C4 -12 4 0 6 8', '#6f2323', 3),
  pancreas: (p) => p.f('M-46 14C-48 -4 -30 -10 -18 -4C-6 -18 12 -18 20 -14C36 -22 50 -14 46 -6C36 4 22 4 10 8C-4 14 -8 26 -24 30C-38 32 -45 24 -46 14Z', '#eaa27c').l('M-34 16C-14 14 6 -2 38 -8', 'gold', 4).b(-26, 6, 4, '#d6785a').b(0, -4, 4, '#d6785a').b(20, -8, 4, '#d6785a'),
  tendon: (p) => p.f('M-14 -46C-24 -22 -22 -6 -7 10H7C22 -6 24 -22 14 -46Z', 'red').f('M-7 8H7L5 34H-5Z', 'cream').f('M-20 32C-10 24 10 24 20 32L16 48H-16Z', 'white').l('M-8 -36C-12 -20 -10 -10 -3 4M4 -38C6 -20 6 -8 2 4', '#8f2230', 2.6, 0.6),
  brakedisc: (p) => { p.b(0, 0, 40, 'steel', 0.3).c(0, 0, 17, 'iron'); many(8, (i) => p.g(0, 0, 1, i * 45, () => p.c(0, -28, 3, 'ink'))); p.f('M14 -44C36 -38 48 -18 48 4L32 6C30 -12 22 -24 8 -30Z', 'red').c(0, 0, 6, 'steel'); },
  arch: (p) => { many(9, (i) => p.g(0, 24, 1, -88 + i * 22, () => p.f('M-9 -52H9L5.6 -31H-5.6Z', i === 4 ? 'amber' : 'stone').l('M9 -52L5.6 -31', '#7d869c', 1.6, 0.7))); p.r(-52, 25, 22, 14, 2, 'steel').r(30, 25, 22, 14, 2, 'steel'); },
  fortress: (p) => p.f('M-46 -20H-22V40H-46ZM46 -20H22V40H46Z', 'stone').f('M-24 -6H24V40H-24Z', 'sand').f('M-50 -34H-42V-28H-38V-34H-30V-28H-26V-34H-18V-18H-50ZM18 -34H26V-28H30V-34H38V-28H42V-34H50V-18H18Z', 'steel').q('M-9 40V20A9 9 0 0 1 9 20V40Z', 'ink').g(0, -8, 1, 0, () => p.q('M-8 0C-16 -14 -2 -18 -4 -34C8 -26 14 -10 6 0Z', 'orange').q('M-3 0C-6 -8 2 -10 1 -18C7 -10 6 -4 3 0Z', 'yellow')),
  statesman: (p) => p.f('M-34 46C-32 18 -16 12 0 12S32 18 34 46Z', 'navy').q('M-9 12H9L4 30L0 24L-4 30Z', 'white').e(0, -10, 17, 21, 'skin').f('M-20 -8C-26 -40 26 -40 20 -8C24 0 24 8 18 12C16 -8 14 -20 0 -22C-14 -20 -16 -8 -18 12C-24 8 -24 0 -20 -8Z', 'white').c(-6, -9, 2, 'ink').c(6, -9, 2, 'ink').l('M-5 1H5', '#a5594a', 2.4),
  edges: (p) => p.r(-42, -42, 84, 84, 8, '#101633').l('M-28 26L-6 -24M4 -26V26M16 26L32 -4M14 -16H32', '#7df0ff', 6),
  football: (p) => { p.n('M-46 -30H46V30H-46Z', ['#7cc858', '#3f8f3c']); [-23, 23].forEach((x) => p.R(x - 11, -30, 22, 60, 0, '#ffffff', 0.12)); p.l('M-42 -26H42V26H-42ZM0 -26V26M-42 -12H-28V12H-42M42 -12H28V12H42', 'white', 2.4).l('M-10 0A10 10 0 1 0 10 0A10 10 0 1 0 -10 0', 'white', 2.4); },
  stopped: (p) => p.f('M-17 -42H17L42 -17V17L17 42H-17L-42 17V-17Z', 'red').l('M-14 -14L14 14M14 -14L-14 14', 'white', 8),
  pause: (p) => p.b(0, 0, 40, 'blue', 0.2).r(-15, -18, 10, 36, 4, 'white').r(5, -18, 10, 36, 4, 'white'),
  press: (p) => p.r(-42, -46, 10, 88, 3, 'wood').r(32, -46, 10, 88, 3, 'wood').r(-46, -48, 92, 12, 3, 'bark').r(-5, -38, 10, 34, 2, 'iron').l('M-22 -20H22', 'iron', 6).r(-28, -6, 56, 12, 3, 'bark').r(-32, 14, 64, 8, 2, 'cream').r(-46, 24, 92, 12, 3, 'bark').l('M-24 18H24', 'ink', 2),
  galaxy: (p) => { p.r(-46, -46, 92, 92, 20, '#1a1e48'); p.g(0, 0, 1, -22, () => { [0, 180].forEach((a) => p.g(0, 0, 1, a, () => many(22, (i) => { const u = i / 21, q = u * 4.2, r = 6 + u * 34; p.c(n(Math.cos(q) * r), n(Math.sin(q) * r * 0.56), n(5.4 - u * 3.4), ['#ffe9b8', '#ffc9ea', '#c9b3ff', '#9fc3ff'][Math.min(3, Math.floor(u * 4))], 0.9); }))); p.b(0, 0, 9, 'yellow', 0.2); }); [[30, -30], [-32, 28], [-30, -34], [34, 30]].forEach(([x, y]) => p.c(x, y, 1.8, 'white')); },
};
const SAYS = {
  tongue: 'tongue, taste, taste bud, taste buds, tastes, flavour, flavor', nose: 'nose, smell, smells, nostril, nostrils, scent, odour, odor',
  dabred: 'red', daborange: 'orange', dabyellow: 'yellow', dabgreen: 'green', dabblue: 'blue', dabviolet: 'violet, purple', dabpink: 'pink', dabwhite: 'white', dabblack: 'black', dabbrown: 'brown', dabgrey: 'grey, gray',
  emptyplate: 'hunger, hungry, famine, starvation, starving, food shortage, no food, fasting, malnutrition', brickwall: 'wall, walls, brick, bricks, brickwork', digits: 'number, digits, digit, sequence number, count, counting, id number', satellite: 'iss, the iss, international space station, hubble telescope',
  rna: 'rna, mrna, messenger rna, messenger, transcript, trna, transfer rna', protein: 'protein, proteins, folded protein, haemoglobin, hemoglobin, collagen', amino: 'amino acid, amino acids, chain of amino acids, peptide, polypeptide', supernova: 'supernova, supernovae, supernova explosion, big bang', knight: 'knight, knights, bring out the knights, develop knights, develop your knights', rook: 'rook, rooks',
  hightide: 'high tide, high water, flood tide, storm surge, sea level rise', lowtide: 'low tide, low water, ebb, ebb tide', sinks: 'cold rock sinks, rock sinks, sinks, sinking, sinks down, sinks back', rises: 'hot rock rises, rock rises, magma rises', hangers: 'hanger, hangers, suspender, suspenders, suspension cable, main cable, main cables', bridgedeck: 'deck, bridge deck, roadway, girder, girders, beam, beams, truss', pier: 'pier, piers, foundation, foundations',
  negative: 'anode, negative electrode, negative terminal', positive: 'cathode, positive electrode, positive terminal', trench: 'trench, ocean trench, deep sea trench, subduction zone', jetnozzle: 'nozzle, jet nozzle, exhaust nozzle', resistor: 'resistor, resistors, resistance', capacitor: 'capacitor, capacitors, capacitance', stoma: 'stoma, stomata, guard cell, guard cells', liver: 'liver', pancreas: 'pancreas', tendon: 'tendon, tendons, ligament, ligaments',
  brakedisc: 'brake, brakes, brake disc, brake pad, brake pads, braking', arch: 'arch, arches, keystone, vault', fortress: 'bastille, storming of the bastille, fortress, fort, siege', statesman: 'robespierre, robespierre falls, voltaire, george washington, washington, jefferson, benjamin franklin, louis xvi, founding fathers', edges: 'edges, edge detection, outlines', football: 'stadium, football field, football pitch, soccer pitch, soccer field, playing field', stopped: 'dead, dies, rejected, veto, vetoed, blocked, refused, denied', pause: 'rest, resting, pause, paused, break', press: 'printing press, gutenberg, movable type', galaxy: 'galaxy, galaxies, milky way, andromeda',
};
module.exports = { ART, SAYS };
