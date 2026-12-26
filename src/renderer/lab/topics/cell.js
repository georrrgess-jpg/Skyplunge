// A cell, its nucleus where a gene is copied, and a ribosome that reads the copy and joins the protein.
import { TAU, alpha, along, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';

const GENE = 'ATGGTGCATCTGACTCCTGAGGAGAAGTCTGCCGTTACTGCC'; // the beginning of the gene for beta haemoglobin
const B = 'TCAG', CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const NAMES = { F: 'Phe', L: 'Leu', S: 'Ser', Y: 'Tyr', C: 'Cys', W: 'Trp', P: 'Pro', H: 'His', Q: 'Gln', R: 'Arg', I: 'Ile', M: 'Met', T: 'Thr', N: 'Asn', K: 'Lys', V: 'Val', A: 'Ala', D: 'Asp', E: 'Glu', G: 'Gly' };
/** How much it shuns water, after Kyte and Doolittle. */
const SHUN = { I: 4.5, V: 4.2, L: 3.8, F: 2.8, C: 2.5, M: 1.9, A: 1.8, G: -0.4, T: -0.7, S: -0.8, W: -0.9, Y: -1.3, P: -1.6, H: -3.2, E: -3.5, Q: -3.5, D: -3.5, N: -3.5, K: -3.9, R: -4.5 };
const read = (g) => { const out = []; for (let i = 0; i + 2 < g.length; i += 3) { const a = CODE[B.indexOf(g[i]) * 16 + B.indexOf(g[i + 1]) * 4 + B.indexOf(g[i + 2])]; if (a === '*') { out.push('*'); break; } out.push(a); } return out; };
const WAS = read(GENE), pair = { A: 'T', T: 'A', C: 'G', G: 'C' };
export function sim(v) {
  const i = v.at - 1, gene = v.kind === 0 ? GENE : v.kind === 1 ? GENE.slice(0, i) + 'ACGT'[v.to] + GENE.slice(i + 1) : GENE.slice(0, i) + GENE.slice(i + 1), started = gene.startsWith('ATG'), chain = started ? read(gene) : [], blocks = chain.filter((a) => a !== '*');
  const same = gene === GENE, wrong = same ? 0 : !started ? WAS.length : WAS.reduce((n, a, j) => n + (blocks[j] !== a ? 1 : 0), 0) - (v.kind === 2 && !chain.includes('*') && blocks.length === 13 ? 1 : 0), sickle = Number(blocks[6] === 'V' && wrong === 1), frame = Number(v.kind === 2), stop = chain.includes('*') ? blocks.length : 0;
  const at = (t) => { const copied = clamp(t / 45) * gene.length, joined = clamp((t - 45) / 55) * blocks.length; return { v, t, gene, chain, blocks, started, same, copied, joined, wrong, sickle, stop, changed: v.kind ? i : -1, out: { joined: Math.floor(joined + 1e-6), copied: Math.floor(copied + 1e-6), wrong, stop, sickle, silent: Number(v.kind === 1 && !same && wrong === 0), frame } }; };
  const line = (b) => b.map((a, j) => [j + 1, SHUN[a]]);
  return { at, own: { shun: (m) => ({ lines: [{ name: 'now', pts: blocks.length ? line(blocks) : [[1, 0]], hue: 'gold' }, { name: 'before', pts: line(WAS), hue: 'blue', dash: [4, 4] }], x: [1, 14], y: [-5, 5], dots: m.joined >= 1 ? [{ x: Math.floor(m.joined), y: SHUN[blocks[Math.floor(m.joined) - 1]] }] : [], say: 'Above zero: it shuns water' }) } };
}
export const lives = true;
export const cover = { v: { kind: 1 }, t: 100, frame: { x: 800, y: 450, w: 1500 } };
const HUE = (c, a) => (SHUN[a] > 1.5 ? c.gold : 'KRH'.includes(a) ? c.blue : 'DE'.includes(a) ? c.red : c.teal), LET = (c) => ({ A: c.green, T: c.coral, U: c.coral, C: c.blue, G: c.gold });

function disc(k, x, y, r, sick, s, i = 0) { // a red blood cell, whole or bent
  const { c } = k, wob = s.calm ? 0 : Math.sin(s.clock * 0.8 + i) * 0.06;
  if (sick) k.at(x, y, -0.7 + wob + i, () => { k.soft([[-r * 1.25, r * 0.36], [-r * 0.7, -r * 0.42], [0, -r * 0.66], [r * 0.7, -r * 0.42], [r * 1.25, r * 0.36], [r * 0.62, r * 0.08], [0, -r * 0.04], [-r * 0.62, r * 0.08]]).solid(c.blood, [-r, -r * 0.7, 2 * r, r], { up: 0.3, down: 0.42 }); });
  else k.at(x, y, wob - 0.25, () => { k.disc(0, 0, r, r * 0.86).solid(c.blood, [-r, -r, 2 * r, 2 * r], { up: 0.26, down: 0.36 }); const l = k.g.createRadialGradient(0, r * 0.05, 0, 0, 0, r * 0.62); l.addColorStop(0, alpha(tone(c.blood, -0.5), 0.75)); l.addColorStop(1, alpha(c.blood, 0)); k.disc(0, 0, r * 0.64, r * 0.54).fill(l); k.disc(-r * 0.4, -r * 0.5, r * 0.3, r * 0.12, -0.6).fill(alpha('#ffffff', 0.3)); });
}
function cell(k, m, s) {
  const { c } = k, body = k.dark ? '#24365a' : '#cfe0f4', rim = k.dark ? '#6f8fd0' : '#7d9bd6';
  k.room(k.dark ? '#0f1424' : '#f3f2f8');
  const EDGE = [[250, 420], [330, 200], [560, 100], [840, 78], [1080, 130], [1240, 300], [1270, 520], [1160, 730], [930, 830], [640, 836], [400, 760], [270, 610]].map(([x, y], i) => [x + Math.sin(s.clock * 0.5 + i) * 5, y + Math.cos(s.clock * 0.45 + i * 2) * 5]);
  k.shadow(760, 850, 470, 26, 0.3);
  k.soft(EDGE).solid(body, [250, 78, 1020, 760], { up: 0.14, down: 0.24, edge: 0, lift: 14 }).line(rim, 17).line(tone(rim, 0.5), 5);
  for (let i = 0; i < 90; i++) { const a = dice(i) * TAU, q = Math.sqrt(dice(i + 40)); k.disc(760 + Math.cos(a) * q * 440, 460 + Math.sin(a) * q * 320, 3.6).fill(alpha(c.violet, 0.55)); }
  // The folds beside the nucleus, and the stacks that pack things up
  for (let i = 0; i < 5; i++) { const p = through(Array.from({ length: 9 }, (_, j) => { const a = -1.15 + j * 0.3, r = 236 + i * 27 + Math.sin(j * 2 + i) * 6; return [610 + Math.cos(a) * r, 470 + Math.sin(a) * r * 0.96]; }), false, 6); k.way(p).line(tone(c.violet, -0.4), 16).line(mix(c.violet, body, 0.35), 11); for (let j = 3; j < p.length; j += 5) k.ball(p[j][0], p[j][1], 5, c.pink, { edge: 0 }); }
  for (let i = 0; i < 4; i++) k.way(through([[800 + i * 5, 690 + i * 22], [890, 716 + i * 22], [985 - i * 5, 684 + i * 22]], false, 8)).line(tone(c.gold, -0.4), 15).line(c.gold, 10);
  for (const [x, y, a] of [[1080, 250, 0.5], [420, 330, -0.9], [480, 720, 0.25], [1150, 420, 1.3]]) k.at(x, y, a + Math.sin(s.clock * 0.6 + x) * 0.04, () => { k.disc(0, 0, 68, 34).solid(c.coral, [-68, -34, 136, 68], { up: 0.26, down: 0.36 }); k.way(through([[-54, 0], [-42, -20], [-30, 16], [-16, -24], [0, 20], [14, -24], [28, 18], [42, -16], [54, 0]], false, 6)).line(tone(c.coral, 0.55), 6).line(tone(c.coral, -0.3), 2); });
  // Nucleus with the thread
  k.disc(610, 470, 190, 182).solid(mix(c.violet, body, k.dark ? 0.4 : 0.5), [420, 288, 380, 364], { up: 0.24, down: 0.36, edge: 0 }).line(tone(c.violet, 0.1), 9, [40, 13]);
  k.within(() => { for (let j = 0; j < 9; j++) { const p = through(Array.from({ length: 12 }, (_, i) => [610 + (dice(i * 3 + j * 31) - 0.5) * 330 + Math.sin(s.clock * 0.3 + i + j) * 5, 470 + (dice(i * 5 + j * 17) - 0.5) * 310]), false, 6); k.way(p).line(alpha([c.pink, c.blue, c.teal][j % 3], 0.5), 5); } });
  // The copy on its way, and the ribosomes on it
  const way = through([[700, 520], [810, 560], [900, 500], [1010, 520], [1120, 580]], false, 10), out = clamp((m.t - 30) / 18);
  if (out > 0.02) { const p = way.slice(0, Math.max(2, Math.round(way.length * out))); k.way(p).line(tone(c.coral, -0.3), 9).line(c.coral, 6); if (m.t > 45) for (const q of [0.55, 0.75, 0.95]) { const [x, y] = along(way, q); k.ball(x, y - 13, 19, c.teal); k.ball(x, y + 10, 14, tone(c.teal, 0.15)); if (m.joined > 1) k.way(through(Array.from({ length: Math.ceil(2 + m.joined / 2) }, (_, i) => [x + 10 + Math.sin(i * 1.9) * 10, y - 32 - i * 7]), false, 4)).line(c.gold, 5); } }
  // The red cells that come of it
  const sick = m.sickle && m.t > 90;
  k.disc(1410, 220, 150, 138).fill(alpha(c.blood, 0.09));
  disc(k, 1372, 210, 74, sick, s, 0); disc(k, 1486, 282, 48, sick, s, 2); disc(k, 1470, 134, 40, sick, s, 4);
  const say = m.t < 90 ? '' : !m.started ? 'The start is gone: nothing is built' : m.sickle ? 'Sickle cells' : m.same ? 'As it should be' : m.wrong === 0 ? 'Nothing has changed' : m.stop ? `It ends too soon, at block ${m.stop}` : `${m.wrong} ${m.wrong === 1 ? 'block differs' : 'blocks differ'}`;
  if (say) k.text(say, 1400, 392, { s: 15, w: 700, col: m.same || m.wrong === 0 ? c.green : c.coral });
}

const rung = (k, x, y0, y1, a, b) => { const L = LET(k.c), y = (y0 + y1) / 2; k.way([[x, y0], [x, y]]).line(tone(L[a], -0.35), 15).line(L[a], 11); if (b) k.way([[x, y], [x, y1]]).line(tone(L[b], -0.35), 15).line(L[b], 11); };
function copy(k, m, s) {
  const { c } = k, v = k.view, L = LET(c), step = 52, here = m.copied, at = (i) => 800 + (i - here) * step, back = k.dark ? '#7a86c8' : '#6a78c0', X = 800;
  k.ground(k.dark ? '#1b1630' : '#efeaf8', k.dark ? '#120f22' : '#e2dbf2');
  for (let i = 0; i < 40; i++) k.disc(-300 + dice(i) * 2200, -100 + dice(i + 40) * 1100, 20 + dice(i + 8) * 60).fill(alpha(c.violet, 0.045));
  // The machine: the strands are open inside it
  k.soft([[560, 420], [600, 230], [760, 150], [960, 190], [1050, 340], [1040, 520], [920, 640], [720, 650], [590, 570]]).solid(mix(c.teal, c.steel, 0.35), [560, 150, 490, 500], { up: 0.24, down: 0.4, lift: 12 });
  k.soft([[590, 420], [660, 300], [800, 262], [950, 310], [1012, 420], [940, 540], [800, 580], [660, 540]]).fill(k.dark ? '#13202c' : '#dcefee');
  const open = (x) => smooth(210, 120, Math.abs(x - X)), top = (x) => lerp(420 + Math.sin(x / 74) * 62, 320, open(x)), low = (x) => lerp(420 - Math.sin(x / 74) * 62, 500, open(x));
  const from = Math.floor((v.x0 - X) / step + here) - 1, to = Math.ceil((v.x1 - X) / step + here) + 1, letter = (i) => m.gene[i] || 'ATGC'[Math.floor(dice(i + 900) * 4)];
  for (const front of [0, 1]) {
    for (let i = from; i <= to; i++) {
      const x = at(i), a = letter(i), y0 = top(x), y1 = low(x), o = open(x), depth = Math.cos(x / 74) > 0 ? 1 : 0;
      if (o < 0.5 ? depth !== front : !front) continue;
      if (o > 0.5) { k.way([[x, y0], [x, y0 + 42]]).line(tone(L[a], -0.35), 15).line(L[a], 11); k.way([[x, y1], [x, y1 - 42]]).line(tone(L[pair[a]], -0.35), 15).line(L[pair[a]], 11); }
      else rung(k, x, y0, y1, a, pair[a]);
      if (s.show.letters && (o > 0.5 || Math.abs(y1 - y0) > 76)) { const n = o > 0.5 ? 21 : (y1 - y0) * 0.26; k.text(a, x, y0 + n, { s: 13, w: 700, halo: false, col: '#14161d' }).text(pair[a], x, y1 - n, { s: 13, w: 700, halo: false, col: '#14161d' }); }
      if (i === m.changed && m.v.kind) k.glow(x, y0, 70, c.red, 0.8);
    }
    for (const f of [top, low]) { const p = []; for (let x = v.x0 - 20; x < v.x1 + 20; x += 12) p.push([x, f(x)]); k.way(p).line(tone(back, -0.4), 17).line(back, 12).line(alpha('#ffffff', 0.3), 3); }
  }
  // The copy grows along the lower strand and hangs out below
  const n = Math.floor(m.copied), spots = [];
  for (let i = Math.max(0, n - 40); i < n; i++) { const back0 = here - i, x = back0 < 3 ? at(i) : 800 - 3 * step - Math.min(back0 - 3, 40) * 30, y = back0 < 3 ? 430 + 14 : lerp(470, 720, smooth(0, 6, back0 - 3)) + Math.sin(back0 * 0.7 + s.clock) * 16; spots.push([x, y, m.gene[i] === 'T' ? 'U' : m.gene[i], i]); }
  if (spots.length > 1) k.way(through(spots.map((p) => [p[0], p[1]]), false, 5)).line(tone(c.pink, -0.4), 13).line(c.pink, 8);
  for (const [x, y, a, i] of spots) { k.way([[x, y], [x, y + 28]]).line(tone(L[a], -0.35), 15).line(L[a], 11); if (s.show.letters && here - i < 12) k.text(a, x, y + 20, { s: 12, w: 700, halo: false, col: '#14161d' }); }
  k.arrow(1090, 250, 150, 0, c.ink, { w: 4 });
}

const CODON = 210; // the width of three letters
function ribo(k, m, s) {
  const { c } = k, v = k.view, L = LET(c), pos = m.joined, X = 800, at = (j) => X + (j - pos) * CODON, rna = m.gene.replace(/T/g, 'U'), y = 610;
  k.ground(k.dark ? '#122233' : '#e4eef6', k.dark ? '#0d1825' : '#d2e2ee');
  k.soft([[460, 600], [470, 400], [580, 250], [800, 200], [1020, 250], [1130, 400], [1140, 600]]).solid(mix(c.teal, c.steel, 0.3), [460, 200, 680, 400], { up: 0.26, down: 0.3, lift: 14 });
  k.soft([[500, 640], [560, 780], [800, 830], [1040, 780], [1100, 640]]).solid(mix(c.teal, c.steel, 0.1), [500, 640, 600, 190], { up: 0.3, down: 0.36, lift: 10 });
  k.soft([[560, 600], [580, 420], [700, 330], [880, 330], [1010, 420], [1040, 600]]).fill(k.dark ? '#12283a' : '#d8ecec');
  // The strand
  const s0 = [[v.x0 - 30, y + 24], [v.x1 + 30, y + 24]];
  k.way(s0).line(tone(c.pink, -0.4), 22).line(c.pink, 15).line(alpha('#ffffff', 0.3), 4);
  for (let i = 0; i < rna.length; i++) { const x = at(Math.floor(i / 3)) + ((i % 3) - 1) * 56; if (x < v.x0 - 30 || x > v.x1 + 30) continue; if (i === m.changed && m.v.kind) k.glow(x, y, 90, c.red, 0.75); k.way([[x, y + 16], [x, y - 32]]).line(tone(L[rna[i]], -0.35), 40).line(L[rna[i]], 34); k.text(rna[i], x, y - 8, { s: 17, w: 700, halo: false, col: '#14161d' }); }
  for (let j = 0; j < m.chain.length; j++) { const x = at(j), a = m.chain[j]; if (x > v.x0 - 90 && x < v.x1 + 90) k.text(a === '*' ? 'stop' : NAMES[a], x, y + 66, { s: 13.5, w: 650, col: a === '*' ? c.red : j < WAS.length && a !== WAS[j] ? c.coral : c.dust }); }
  // Carriers: the last one, and the next that comes in
  const bring = (j, x, yy, turn, full) => {
    if (j < 0 || j >= m.blocks.length) return;
    const w = [0, 1, 2].map((i) => ({ A: 'U', U: 'A', C: 'G', G: 'C' })[rna[j * 3 + i]]);
    k.at(x, yy, turn, () => {
      const col = mix(c.stone, c.gold, 0.2);
      k.way(through([[-54, 62], [-46, 10], [-14, -20], [-10, -96]], false, 8)).line(tone(col, -0.4), 27).line(col, 20); k.way(through([[54, 62], [46, 10], [14, -20], [10, -96]], false, 8)).line(tone(col, -0.4), 27).line(col, 20); k.ball(-62, -22, 24, col).ball(62, -22, 24, col);
      w.forEach((a, i) => { k.way([[(i - 1) * 56, 46], [(i - 1) * 56, 84]]).line(tone(L[a], -0.35), 40).line(L[a], 34); if (Math.abs(turn) < 0.4) k.text(a, (i - 1) * 56, 66, { s: 16, w: 700, halo: false, col: '#14161d' }); });
      if (full) block(k, 0, -128, m.blocks[j], j);
    });
  };
  const j = Math.floor(pos), q = pos - j, inn = smooth(0, 0.6, q), hop = smooth(0.6, 1, q);
  if (m.t > 45) { bring(j - 1, at(j - 1) - hop * 60, 470 - hop * 130, -0.3 * hop, false); if (j < m.blocks.length) bring(j, lerp(1330, at(j), inn), lerp(300, 470, inn), 0.5 * (1 - inn), true); }
  // The chain, from the newest block away
  const n = j, top = [at(Math.max(0, j - 1)), 342], pts = [];
  for (let i = n - 1; i >= 0; i--) { const d = n - 1 - i + hop * (n < m.blocks.length ? 1 : 0); pts.push([top[0] - 58 * d + Math.sin(d * 1.1) * 26, top[1] - 34 * Math.min(d, 5) + Math.sin(d * 0.9 + s.clock * 0.8) * 26 * clamp(d / 3) - 10 * d * 0.3, i]); }
  if (pts.length > 1) k.way(through(pts.map((p) => [p[0], p[1]]), false, 6)).line(tone(c.bone, -0.4), 13).line(c.bone, 8);
  for (const [x, yy, i] of [...pts].reverse()) block(k, x, yy, m.blocks[i], i);
  if (!m.started) k.text('Without the word ATG it does not begin', 800, 120, { s: 17, w: 700, col: c.coral });
  if (m.stop && pos > m.blocks.length - 0.05) k.text('Stop: the chain is let go too soon', 800, 120, { s: 17, w: 700, col: c.coral });
}
function block(k, x, y, a, j) { const { c } = k, other = WAS[j] !== a; if (other) k.glow(x, y, 86, c.red, 0.7); k.ball(x, y, 42, HUE(c, a)); k.text(NAMES[a], x, y, { s: 14, w: 700, halo: false, col: '#14161d' }); }
export const follow = { ribo: { trna: (m) => { const j = Math.floor(m.joined), q = smooth(0, 0.6, m.joined - j); return [lerp(1330, 800, q), lerp(300, 470, q)]; }, chain: () => [560, 230] } };
export const places = { cell, copy, ribo };
