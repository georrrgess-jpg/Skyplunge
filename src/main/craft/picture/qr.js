'use strict';
// Real QR codes for posters and cards, made here, so that no website sees what is in them. Bytes only, error correction M,
// versions 1 to 10 (213 letters), after ISO/IEC 18004.
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // check bytes in each block, by version
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const MARKS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const holds = (v) => TOTAL[v] - ECC[v] * BLOCKS[v];

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 285 : 0); }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function check(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) gen = [...gen, 0].map((g, k) => g ^ (k ? mul(gen[k - 1], EXP[i]) : 0));
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) for (let k = 0; k <= n; k++) rest[i + k] ^= mul(gen[k], f); }
  return rest.slice(data.length);
}

function bytes(text, v) {
  const body = [...Buffer.from(text, 'utf8')], bits = [], put = (n, len) => { for (let i = len - 1; i >= 0; i--) bits.push((n >> i) & 1); };
  put(4, 4); put(body.length, v < 10 ? 8 : 16); body.forEach((b) => put(b, 8));
  const room = holds(v) * 8;
  put(0, Math.min(4, room - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 236; data.length < holds(v); pad ^= 236 ^ 17) data.push(pad);
  const n = BLOCKS[v], short = Math.floor(holds(v) / n), long = holds(v) % n, blocks = [];
  for (let i = 0, at = 0; i < n; i++) { const len = short + (i >= n - long ? 1 : 0); blocks.push(data.slice(at, at + len)); at += len; }
  const checks = blocks.map((b) => check(b, ECC[v])), out = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ECC[v]; i++) for (const c of checks) out.push(c[i]);
  return out;
}

const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
const bch = (n, poly, len) => { let r = n << len; for (let i = 31 - Math.clz32(r); i >= len; i--) if ((r >> i) & 1) r ^= poly << (i - len); return (n << len) | r; };

/** How hard it is to read, after the rules of the standard. */
function trouble(m) {
  const n = m.length;
  let sum = 0, dark = 0;
  const runs = (get) => {
    for (let a = 0; a < n; a++) {
      let run = 0, was = -1, line = '';
      for (let b = 0; b < n; b++) { const v = get(a, b); line += v; if (v === was) { run++; if (run === 5) sum += 3; else if (run > 5) sum++; } else (was = v), (run = 1); }
      for (const p of ['10111010000', '00001011101']) for (let i = line.indexOf(p); i >= 0; i = line.indexOf(p, i + 1)) sum += 40;
    }
  };
  runs((a, b) => m[a][b]); runs((a, b) => m[b][a]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) sum += 3; }
  return sum + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

/** @returns rows of 0 and 1 */
function matrix(text) {
  const size = Buffer.byteLength(text, 'utf8');
  let v = 1;
  while (v < 11 && holds(v) < size + (v < 10 ? 2 : 3)) v++;
  if (v > 10) throw Object.assign(new Error('That is too long for a QR code; use a shorter address.'), { mend: true });
  const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(null)), set = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) m[y][x] = on ? 1 : 0; };
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  for (const cy of MARKS[v]) for (const cx of MARKS[v]) if (!(cx < 9 && cy < 9) && !(cx < 9 && cy > n - 10) && !(cx > n - 10 && cy < 9)) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  for (let i = 8; i < n - 8; i++) { if (m[6][i] === null) set(i, 6, i % 2 === 0); if (m[i][6] === null) set(6, i, i % 2 === 0); }
  if (v > 6) { const info = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const on = (info >> i) & 1, a = Math.floor(i / 3), b = n - 11 + (i % 3); set(a, b, on); set(b, a, on); } }
  const format = (mask, grid) => {
    const f = bch(mask, 0x537, 10) ^ 0x5412, put = (x, y, i) => (grid[y][x] = (f >> i) & 1); // level M is 00
    for (let i = 0; i < 8; i++) put(8, i < 6 ? i : i + 1, i);
    for (let i = 8; i < 15; i++) put(i === 8 ? 7 : 14 - i, 8, i);
    for (let i = 0; i < 8; i++) put(n - 1 - i, 8, i);
    for (let i = 8; i < 15; i++) put(8, n - 15 + i, i);
    grid[n - 8][8] = 1;
  };
  format(0, m); // keeps those places free
  const free = m.map((row) => row.map((c) => c === null)), all = bytes(text, v);
  let bit = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) for (const x of [right, right - 1]) { const y = up ? n - 1 - i : i; if (free[y][x]) m[y][x] = ((all[bit >> 3] ?? 0) >> (7 - (bit++ & 7))) & 1; }
  }
  let best = null, least = Infinity;
  MASKS.forEach((f, k) => {
    const g = m.map((row, y) => row.map((c, x) => (free[y][x] && f(x, y) === 0 ? c ^ 1 : c)));
    format(k, g);
    const t = trouble(g);
    if (t < least) (least = t), (best = g);
  });
  return best;
}

/** As one path, with the quiet zone round it that a phone needs. */
function svg(text, { quiet = 3 } = {}) {
  const m = matrix(text), n = m.length + quiet * 2;
  const d = m.flatMap((row, y) => { const out = []; for (let x = 0; x < row.length; x++) if (row[x]) { let k = x; while (row[k + 1]) k++; out.push(`M${x + quiet} ${y + quiet}h${k - x + 1}v1h-${k - x + 1}z`); x = k; } return out; }).join('');
  return { n, d };
}

module.exports = { matrix, svg };
