// What several pictures share: sky, sun or moon, hills, trees, and the balls of which matter is made.
import { TAU, alpha, clamp, dice, lerp, mix, smooth, tone } from './paint.js';

/** Sky down to `floor`, with stars at night. @param day 0 night to 1 noon */
export function sky(k, floor, { day = k.dark ? 0 : 1, sun = null, stars = 60 } = {}) {
  const { g, c, view: v } = k, l = g.createLinearGradient(0, Math.min(-100, v.y0), 0, floor);
  l.addColorStop(0, mix('#0a0f26', '#9ccbee', day));
  l.addColorStop(0.62, mix('#1c2a52', '#cfe6f6', day));
  l.addColorStop(1, mix('#4a4a78', '#fbf0dd', day));
  g.fillStyle = l;
  g.fillRect(v.x0 - 2, v.y0 - 2, v.x1 - v.x0 + 4, Math.max(0, floor - v.y0 + 4));
  if (day < 0.5) for (let i = 0; i < stars; i++) { const x = dice(i) * 2400 - 400, y = dice(i + 200) * floor * 0.7 - 60; k.disc(x, y, k.u(0.7 + dice(i + 9) * 0.8)).fill(alpha('#ffffff', (0.25 + 0.6 * dice(i + 3)) * (1 - day * 2))); }
  if (!sun) return;
  const [x, y, r = 42] = sun;
  if (day > 0.5) { k.glow(x, y, r * 6, '#ffe08a', 0.55); k.disc(x, y, r).fill('#ffd257'); k.disc(x - r * 0.1, y - r * 0.12, r * 0.8).fill('#ffe48f'); }
  else { k.glow(x, y, r * 4, '#cdd8ff', 0.2); k.disc(x, y, r).fill('#e6e8f2'); for (const [a, b, q] of [[-0.3, -0.2, 0.22], [0.3, 0.1, 0.16], [-0.05, 0.42, 0.2], [0.2, -0.46, 0.12]]) k.disc(x + a * r, y + b * r, q * r).fill('#c9cddd'); }
}
/** A line of hills that fades with distance. */
export function hills(k, floor, high, seed, col) {
  const v = k.view, pts = [[v.x0 - 50, floor + 40]];
  for (let x = Math.floor(v.x0 / 70) * 70 - 70; x <= v.x1 + 140; x += 70) pts.push([x, floor - high * (0.5 + 0.28 * Math.sin(x / 210 + seed) + 0.16 * Math.sin(x / 83 + seed * 3) + 0.06 * Math.sin(x / 37 + seed * 5))]);
  k.soft(pts, false, 5);
  k.g.lineTo(v.x1 + 60, floor + 40);
  k.g.closePath();
  return k.fill(col);
}
export function tree(k, x, y, s, seed = 1) {
  const { c } = k, col = mix(c.leaf, c.leaf2, dice(seed));
  k.rod(x - s * 0.06, y - s * 0.5, s * 0.12, s * 0.5, c.wood, { edge: 0 });
  for (const [a, b, r] of [[-0.24, -0.62, 0.3], [0.24, -0.6, 0.29], [0, -0.92, 0.33]]) k.disc(x + a * s, y + b * s, r * s).solid(col, [x + (a - r) * s, y + (b - r) * s, 2 * r * s, 2 * r * s], { up: 0.22, down: 0.24, edge: 0 });
  return k;
}
/** A crystal of metal: rows of balls that tremble. @param jump how far, in units @param each may paint one itself */
export function lattice(k, { a, r, col, clock = 0, jump = 2, x0, y0, x1, y1, each }) {
  for (let j = Math.floor(y0 / (a * 0.87)); j * a * 0.87 < y1; j++) for (let i = Math.floor(x0 / a); i * a < x1; i++) {
    const x = (i + (j & 1) / 2) * a + Math.sin(clock * 11 + i * 2.1 + j * 3.7) * jump, y = j * a * 0.87 + Math.cos(clock * 12 + i * 1.7 + j) * jump;
    each ? each(x, y, i, j) : k.ball(x, y, r, col, { edge: 0.25 });
  }
}
/** The round world, with land, clouds and night. @param turn 0 to 1, how far it has turned @param sun direction of the light, radians */
const LAND = [[[0.04, 0.3], [0.12, 0.2], [0.24, 0.18], [0.3, 0.3], [0.24, 0.42], [0.2, 0.5], [0.12, 0.42]], [[0.24, 0.52], [0.31, 0.56], [0.33, 0.68], [0.28, 0.86], [0.25, 0.7]], [[0.47, 0.26], [0.55, 0.2], [0.62, 0.26], [0.6, 0.38], [0.66, 0.5], [0.6, 0.72], [0.54, 0.68], [0.5, 0.5], [0.45, 0.42]], [[0.62, 0.22], [0.78, 0.15], [0.93, 0.22], [0.9, 0.4], [0.8, 0.52], [0.72, 0.46], [0.66, 0.36]], [[0.84, 0.64], [0.93, 0.62], [0.95, 0.74], [0.86, 0.76]]];
export function globe(k, x, y, r, { turn = 0, sun = -2.4, air = true, night = 0.72 } = {}) {
  const { g } = k;
  if (r * k.px < 7) return k.ball(x, y, r, '#4d8fd6', { edge: 0 });
  if (air) k.glow(x, y, r * 1.28, '#7db8ff', 0.5);
  k.disc(x, y, r).fill('#2e74bd');
  k.within(() => {
    k.disc(x - r * 0.25, y - r * 0.25, r * 0.9).fill('#4288cf');
    for (const land of LAND) for (const shift of [-1, 0, 1]) {
      const at = land.map(([lo, la]) => { const q = (lo + turn + shift) * TAU - Math.PI, w = (la - 0.5) * Math.PI; return [q, w]; });
      if (at.every(([q]) => Math.abs(q) > 1.9)) continue;
      const pts = at.map(([q, w]) => [x + r * Math.cos(w) * Math.sin(clamp(q, -1.57, 1.57)), y + r * Math.sin(w)]);
      k.soft(pts, true, 6).fill('#5fa35a');
      k.soft(pts.map(([a, b]) => [lerp(pts[0][0], a, 0.72) + r * 0.03, lerp(pts[0][1], b, 0.72) + r * 0.03]), true, 6).fill(alpha('#c9b27a', 0.55));
    }
    k.disc(x, y - r * 1.02, r * 0.5, r * 0.16).fill('#f4f8fc').disc(x, y + r * 1.02, r * 0.55, r * 0.18).fill('#f4f8fc');
    for (let i = 0; i < 9; i++) { const q = ((dice(i) + turn * 1.15) % 1) * 2 - 1; k.disc(x + q * r * 1.1, y + (dice(i + 5) - 0.5) * r * 1.5, r * (0.14 + 0.12 * dice(i + 2)), r * 0.045).fill(alpha('#ffffff', 0.6)); }
    const l = g.createLinearGradient(x + Math.cos(sun) * r, y + Math.sin(sun) * r, x - Math.cos(sun) * r, y - Math.sin(sun) * r);
    l.addColorStop(0, alpha('#ffffff', 0.16)); l.addColorStop(0.42, alpha('#0a1030', 0)); l.addColorStop(0.62, alpha('#050818', night * 0.7)); l.addColorStop(1, alpha('#050818', night));
    k.disc(x, y, r + 1).fill(l);
  });
  return k;
}
/** Water as it is: one oxygen, two hydrogens at 104.5 degrees. */
export function h2o(k, x, y, r, turn = 0) {
  for (const e of [-1, 1]) { const a = turn + Math.PI / 2 + e * 0.912; k.ball(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, r * 0.62, '#eef0f6', { edge: 0.25 }); }
  return k.ball(x, y, r, k.dark ? '#d64a54' : '#dc4450', { edge: 0.25 });
}
/** A heap of cloud with a flat floor. @param x, y the middle of its floor @param w how wide @param grey 0 white to 1 heavy with rain */
export function cloud(k, x, y, w, grey = 0, seed = 1) {
  const { g } = k, day = k.dark ? 0 : 1, hi = mix(mix('#8d9ab8', '#ffffff', day), mix('#5b6680', '#c3ccd8', day), grey), low = mix(mix('#56628a', '#cfdcec', day), mix('#2f3850', '#8593a6', day), grey), h = w * 0.42;
  const puffs = Array.from({ length: 9 }, (_, i) => { const q = i / 8, up = Math.sin(q * Math.PI) ** 0.7; return [x - w / 2 + q * w, y - h * (0.16 + 0.42 * up) - dice(seed + i) * h * 0.14, w * (0.085 + 0.1 * up + 0.03 * dice(seed * 3 + i))]; });
  g.save();
  g.beginPath(); g.rect(x - w, y - h * 2.4, w * 2, h * 2.4); g.clip();
  g.beginPath();
  for (const [a, b, r] of puffs) { g.moveTo(a + r, b); g.arc(a, b, r, 0, TAU); }
  g.roundRect(x - w * 0.52, y - h * 0.34, w * 1.04, h * 0.34 + w * 0.08, w * 0.08);
  const l = g.createLinearGradient(0, y - h * 1.15, 0, y); l.addColorStop(0, hi); l.addColorStop(1, low); g.fillStyle = l; g.fill();
  g.clip();
  for (const [a, b, r] of puffs) { const s = g.createRadialGradient(a - r * 0.35, b - r * 0.4, r * 0.1, a, b, r * 1.05); s.addColorStop(0, alpha(tone(hi, 0.5), 0.75)); s.addColorStop(0.7, alpha(hi, 0.12)); s.addColorStop(1, alpha(low, 0)); g.fillStyle = s; g.beginPath(); g.arc(a, b, r, 0, TAU); g.fill(); }
  g.restore();
  return k;
}
/** A flake of snow, always with six arms. */
export function flake(k, x, y, r, turn = 0, col = '#ffffff') {
  k.at(x, y, turn, () => { for (let i = 0; i < 6; i++) k.at(0, 0, (i / 6) * TAU, () => { k.way([[0, 0], [r, 0]]).line(col, r * 0.11); for (const q of [0.45, 0.72]) k.way([[r * (q + 0.2), -r * 0.2], [r * q, 0], [r * (q + 0.2), r * 0.2]]).line(col, r * 0.085); }); });
  return k;
}
export { smooth };
