'use strict';
// What makes a picture hard to read, and the same picture without it: small, faint, light on dark, in a shadow,
// speckled or crooked letters become dark ones of a good size on white, in straight lines. Arithmetic only,
// on shades of grey; it runs in a thread of its own (./worker.js).

const BLOCK = 24; // about as large as a letter on a page, larger than one on the screen
const PANEL = 48; // two grounds that differ by more are two panels, not a shadow

const middle = (list, share = 0.5) => (list.length ? Float64Array.from(list).sort()[Math.min(list.length - 1, Math.floor(list.length * share))] : 0);

/** The shade of the paper, block by block. Ink covers less than half of nearly every block, and its neighbours say where it does not. */
function paper({ w, h, gray }) {
  const cols = Math.ceil(w / BLOCK), rows = Math.ceil(h / BLOCK), first = new Uint8Array(cols * rows), count = new Uint16Array(64);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      count.fill(0);
      const x1 = Math.min(w, (c + 1) * BLOCK), y1 = Math.min(h, (r + 1) * BLOCK), all = (x1 - c * BLOCK) * (y1 - r * BLOCK);
      for (let y = r * BLOCK; y < y1; y++) for (let i = y * w + c * BLOCK, e = y * w + x1; i < e; i++) count[gray[i] >> 2]++;
      let k = 0, n = count[0];
      while (n * 2 < all) n += count[++k];
      first[r * cols + c] = k * 4 + 2;
    }
  }
  const ground = new Uint8Array(first.length), near = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      near.length = 0;
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) near.push(first[y * cols + x]);
      const own = first[r * cols + c], usual = near.sort((a, b) => a - b)[near.length >> 1];
      ground[r * cols + c] = Math.abs(own - usual) > 14 ? usual : own; // a slope of light is kept as it is
    }
  }
  return { cols, rows, ground };
}

/** Calls back with the corners of a grid of blocks and how near each point is to them. Along the edges the slope goes on. */
function between(w, h, cols, rows, line) {
  const left = new Uint16Array(w), right = new Uint16Array(w), part = new Int16Array(w);
  const corner = (at, many) => Math.max(0, Math.min(many - 2, Math.floor(at)));
  for (let x = 0; x < w; x++) {
    const f = (x + 0.5) / BLOCK - 0.5, c = corner(f, cols);
    (left[x] = c), (right[x] = Math.min(cols - 1, c + 1)), (part[x] = Math.round((f - c) * 256));
  }
  for (let y = 0; y < h; y++) {
    const f = (y + 0.5) / BLOCK - 0.5, r = corner(f, rows);
    line(y, r * cols, Math.min(rows - 1, r + 1) * cols, Math.round((f - r) * 256), left, right, part);
  }
}

/** How far each point is from its paper, whichever of the two is darker. */
function ink(pic) {
  const { w, h, gray } = pic, { cols, rows, ground } = paper(pic), far = new Uint8Array(w * h);
  between(w, h, cols, rows, (y, up, down, fy, left, right, part) => {
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const a = ground[up + left[x]], b = ground[up + right[x]], c = ground[down + left[x]], d = ground[down + right[x]], v = gray[i], fx = part[x];
      if (Math.max(a, b, c, d) - Math.min(a, b, c, d) > PANEL) far[i] = Math.min(Math.abs(v - a), Math.abs(v - b), Math.abs(v - c), Math.abs(v - d));
      else far[i] = Math.min(255, Math.abs(v - (((a * (256 - fx) + b * fx) * (256 - fy) + (c * (256 - fx) + d * fx) * fy) >> 16)));
    }
  });
  // How dark the ink is in each block, and what is only grain.
  const strong = new Uint8Array(cols * rows), count = new Uint16Array(256), grain = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      count.fill(0);
      const x1 = Math.min(w, (c + 1) * BLOCK), y1 = Math.min(h, (r + 1) * BLOCK), all = (x1 - c * BLOCK) * (y1 - r * BLOCK);
      for (let y = r * BLOCK; y < y1; y++) for (let i = y * w + c * BLOCK, e = y * w + x1; i < e; i++) count[far[i]]++;
      let k = 255, n = count[255];
      while (k && n < all * 0.03) n += count[--k];
      strong[r * cols + c] = k;
      for (k = 0, n = count[0]; n < all * 0.6;) n += count[++k];
      grain.push(k);
    }
  }
  return { cols, rows, ground, far, strong, grain: middle(grain) };
}

/** Dark letters on white, each block as dark as its own ink. */
function even(pic, { cols, rows, far, strong, grain }) {
  const { w, h } = pic, floor = Math.max(9, grain * 4, middle([...strong].filter((s) => s > Math.max(8, grain * 3)), 0.5) * 0.45), full = new Uint8Array(strong.length);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let most = floor;
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) most = Math.max(most, strong[y * cols + x]);
      full[r * cols + c] = Math.min(255, (most + Math.max(floor, strong[r * cols + c])) / 2);
    }
  }
  const out = new Uint8Array(w * h), low = Math.min(grain * 1.6, floor * 0.5);
  between(w, h, cols, rows, (y, up, down, fy, left, right, part) => {
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const fx = part[x], top = (full[up + left[x]] * (256 - fx) + full[up + right[x]] * fx) * (256 - fy), most = (top + (full[down + left[x]] * (256 - fx) + full[down + right[x]] * fx) * fy) / 65536;
      const v = (far[i] - low) / (Math.max(floor, most) * 0.92 - low);
      out[i] = v <= 0 ? 255 : v >= 1 ? 0 : 255 - (v * 255 | 0);
    }
  });
  return out;
}

/** What hangs together, as boxes. @param dark which points are ink, as in `even` */
function pieces(gray, w, h, line = 128) {
  const from = [], to = [], id = [], up = [], box = [];
  const root = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  let last = 0, start = 0;
  for (let y = 0; y < h; y++) {
    const now = from.length;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (gray[i] >= line) continue;
      const x0 = x;
      while (x < w && gray[i] < line) x++, i++;
      const k = from.length;
      from.push(x0), to.push(x), id.push(-1);
      while (last < start && to[last] < x0) last++;
      for (let j = last; j < start && from[j] <= x; j++) {
        const a = root(id[j]);
        if (id[k] < 0) id[k] = a;
        else {
          const b = root(id[k]);
          if (a !== b) {
            up[b] = a;
            const p = box[a], q = box[b];
            (p.x = Math.min(p.x, q.x)), (p.y = Math.min(p.y, q.y)), (p.r = Math.max(p.r, q.r)), (p.b = Math.max(p.b, q.b)), (p.n += q.n);
          }
          id[k] = a;
        }
      }
      if (id[k] < 0) id[k] = up.length, up.push(up.length), box.push({ x: x0, y, r: x, b: y + 1, n: x - x0 });
      else {
        const p = box[root(id[k])];
        (p.x = Math.min(p.x, x0)), (p.r = Math.max(p.r, x)), (p.b = y + 1), (p.n += x - x0);
      }
    }
    (last = now), (start = from.length);
    if (from.length > 4e6) break; // a carpet, not a page
  }
  return box.filter((p, i) => up[i] === i).map((p) => ({ x: p.x, y: p.y, w: p.r - p.x, h: p.b - p.y, n: p.n }));
}
const isLetter = (p) => p.h >= 4 && p.h <= 110 && p.w <= p.h * 14 && p.w >= 1 && p.n >= p.w * p.h * 0.12 && p.n >= 6 && !(p.w > p.h * 3 && p.n > p.w * p.h * 0.92);

/** How crooked the lines are, in degrees: turned right, the feet of the letters stand on few heights. */
function tilt(letters, high) {
  if (letters.length < 12) return 0;
  const some = letters.length > 1500 ? letters.filter((_, i) => i % Math.ceil(letters.length / 1500) === 0) : letters, bin = Math.max(1.5, high * 0.22);
  const even = (deg) => {
    const s = Math.sin((deg * Math.PI) / 180), c = Math.cos((deg * Math.PI) / 180), on = new Map();
    let sum = 0;
    for (const p of some) {
      const k = Math.round(((p.y + p.h) * c - (p.x + p.w / 2) * s) / bin), n = (on.get(k) || 0) + 1;
      on.set(k, n);
      sum += 2 * n - 1;
    }
    return sum;
  };
  let best = 0, most = even(0) * 1.08; // straight, unless something else is clearly better
  for (let d = -20; d <= 20; d += 0.5) if (even(d) > most) (most = even(d)), (best = d);
  if (!best) for (const d of [-0.5, 0.5]) if (even(d) > most) (most = even(d)), (best = d);
  const about = best;
  if (about) for (let d = about - 0.5; d <= about + 0.5; d += 0.1) if (even(d) > most) (most = even(d)), (best = d);
  return Math.round(best * 10) / 10;
}

/** The height of most of the ink: grain is many pieces and hardly any ink. */
function heavy(letters) {
  const all = [...letters].sort((a, b) => a.h - b.h), half = all.reduce((n, p) => n + Math.min(p.n, p.h * p.h), 0) / 2;
  let n = 0;
  return all.find((p) => (n += Math.min(p.n, p.h * p.h)) >= half)?.h || 0;
}

/** What is hard about a picture. The rest is what `mend` needs again. */
function look(pic) {
  const seen = ink(pic), out = even(pic, seen);
  const parts = pieces(out, pic.w, pic.h), like = parts.filter(isLetter), high = heavy(like);
  const letters = like.filter((p) => p.h > high * 0.45 && p.h < high * 8), specks = parts.length - letters.length, grid = new Set(letters.map((p) => Math.floor((p.y + p.h / 2) / BLOCK) * seen.cols + Math.floor((p.x + p.w / 2) / BLOCK)));
  const places = [...grid], contrast = middle(places.map((i) => seen.strong[i])), dark = places.filter((i) => seen.ground[i] < 110).length / (places.length || 1);
  return { seen, out, parts, letters, high, contrast, dark, specks, grain: seen.grain, tilt: tilt(letters, high) };
}

/** The middle one of nine: takes away specks and leaves edges. */
function calm(gray, w, h) {
  const out = Uint8Array.from(gray), n = new Uint8Array(9);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      n[0] = gray[i - w - 1], n[1] = gray[i - w], n[2] = gray[i - w + 1], n[3] = gray[i - 1], n[4] = gray[i], n[5] = gray[i + 1], n[6] = gray[i + w - 1], n[7] = gray[i + w], n[8] = gray[i + w + 1];
      for (let a = 0; a < 5; a++) {
        let k = a;
        for (let b = a + 1; b < 9; b++) if (n[b] < n[k]) k = b;
        const t = n[a];
        (n[a] = n[k]), (n[k] = t);
      }
      out[i] = n[4];
    }
  }
  return out;
}

/** Wipes away what is too small for a letter and stands near none, as the points of an i and the end of a sentence do. */
function wipe(out, w, { parts, high }) {
  const cell = Math.max(6, high * 0.8), at = (v) => Math.floor(v / cell), near = new Set(), key = (x, y) => at(y) * 100003 + at(x), small = (p) => p.h < high * 0.45 && p.w < high * 0.6;
  for (const p of parts) if (!small(p) && p.h < high * 4) for (let y = at(p.y - cell); y <= at(p.y + p.h + cell); y++) for (let x = at(p.x - cell); x <= at(p.x + p.w + cell); x++) near.add(y * 100003 + x);
  for (const p of parts) {
    if (!small(p) || near.has(key(p.x + p.w / 2, p.y + p.h / 2))) continue;
    for (let y = Math.max(0, p.y - 1); y < Math.min(out.length / w, p.y + p.h + 1); y++) out.fill(255, y * w + Math.max(0, p.x - 1), y * w + Math.min(w, p.x + p.w + 1));
  }
  return out;
}

const AIM = 30; // so high the letters should be, small and large ones together
const WIDE = 2000; // pictures up to this are read at twice their size anyway

/** How a picture is made larger, given how high its letters are and what the reader takes. */
function sizeFor({ w, h, high }, most = 10000) {
  let s = Math.max(1, Math.min(6, AIM / (high || AIM / 2)));
  if (w * (s / 2) <= WIDE && s >= 2) s /= 2; // the reader doubles it
  else if (w * s <= WIDE) s = 1;
  s = Math.min(s, most / Math.max(w, h), Math.sqrt(16e6 / (w * h)));
  return Math.max(s, 0.5);
}

/** @returns { w, h, gray, scale, turn, ox, oy }: the readable picture, and how to find the way back (`back`) */
function mend(pic, about, most) {
  const { w, h } = pic, noisy = about.specks > about.letters.length * 2.5 || about.grain > 6, clean = wipe(about.out, w, about), from = noisy ? calm(clean, w, h) : clean;
  const turn = (Math.abs(about.tilt) >= 0.4 ? about.tilt : 0) * (Math.PI / 180), scale = sizeFor({ w, h, high: about.high }, most);
  const c = Math.cos(turn), s = Math.sin(turn), wide = Math.ceil((w * Math.abs(c) + h * Math.abs(s)) * scale), tall = Math.ceil((h * Math.abs(c) + w * Math.abs(s)) * scale);
  if (!turn && scale === 1) return { w, h, gray: from, scale, turn, ox: 0, oy: 0 };
  const gray = new Uint8Array(wide * tall).fill(255), ox = wide / 2, oy = tall / 2, dx = c / scale, dy = s / scale;
  for (let y = 0; y < tall; y++) {
    let u = (0.5 - ox) * dx - (y + 0.5 - oy) * dy + w / 2 - 0.5, v = (0.5 - ox) * dy + (y + 0.5 - oy) * dx + h / 2 - 0.5;
    for (let x = 0, o = y * wide; x < wide; x++, o++, u += dx, v += dy) {
      const x0 = Math.floor(u), y0 = Math.floor(v);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
      const i = y0 * w + x0, fx = u - x0, fy = v - y0;
      gray[o] = (from[i] * (1 - fx) + from[i + 1] * fx) * (1 - fy) + (from[i + w] * (1 - fx) + from[i + w + 1] * fx) * fy;
    }
  }
  return { w: wide, h: tall, gray, scale, turn, ox, oy };
}

/** Places in the readable picture as places in the one that it was made of. */
function back(lines, { w, h }, { scale, turn, ox, oy }) {
  const c = Math.cos(turn) / scale, s = Math.sin(turn) / scale;
  return lines.map((line) => line.map((b) => {
    const x = b.x + b.w / 2 - (ox || (w * scale) / 2), y = b.y + b.h / 2 - (oy || (h * scale) / 2), bw = b.w / scale, bh = b.h / scale;
    return { ...b, x: x * c - y * s + w / 2 - bw / 2, y: x * s + y * c + h / 2 - bh / 2, w: bw, h: bh };
  }));
}

/**
 * The letters where they stand once the picture is turned straight about its middle. The reader of Windows sets a crooked page
 * straight by itself, and its words lie where they are then, not where they lie on the picture.
 * @param angle how crooked the reader found it, in degrees
 */
function upright({ letters, high }, { w, h }, angle) {
  const a = (-angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { high, letters: letters.map((p) => {
    const x = p.x + p.w / 2 - w / 2, y = p.y + p.h / 2 - h / 2;
    return { ...p, x: x * c - y * s + w / 2 - p.w / 2, y: x * s + y * c + h / 2 - p.h / 2 };
  }) };
}

/** The letters that no word lies on, as a share of all. */
function missed({ letters, high }, lines) {
  const tall = Math.max(8, high), cells = new Set(), at = (v) => Math.floor(v / tall), key = (x, y) => at(y) * 100003 + at(x);
  for (const b of lines.flat()) for (let y = at(b.y - tall * 0.3); y <= at(b.y + b.h + tall * 0.3); y++) for (let x = at(b.x - tall * 0.3); x <= at(b.x + b.w + tall * 0.3); x++) cells.add(y * 100003 + x);
  const usual = letters.filter((p) => p.h > high * 0.55 && p.h < high * 3), rest = usual.filter((p) => !cells.has(key(p.x + p.w / 2, p.y + p.h / 2)));
  return usual.length ? rest.length / usual.length : 0;
}

/** Numbers with a letter right beside them that no word has: a figure of an amount was lost. @returns their places in `lines` */
function clipped({ letters, high }, lines) {
  const all = lines.flat(), inside = (p, b) => p.x + p.w / 2 > b.x - 1 && p.x + p.w / 2 < b.x + b.w + 1 && p.y + p.h / 2 > b.y - 2 && p.y + p.h / 2 < b.y + b.h + 2, out = [];
  lines.forEach((line, i) => line.forEach((b, k) => {
    if (!/\d/.test(b.text) || b.h > high * 3) return;
    const near = letters.filter((p) => p.h > b.h * 0.6 && p.h < b.h * 1.5 && Math.min(p.y + p.h, b.y + b.h) - Math.max(p.y, b.y) > p.h * 0.6 && (Math.abs(b.x - p.x - p.w) < b.h * 0.55 || Math.abs(p.x - b.x - b.w) < b.h * 0.55) && !all.some((o) => inside(p, o)));
    if (near.length) out.push([i, k]);
  }));
  return out;
}

/** The lines without the words that lie on no letter: grain and shadows are read as letters too. */
function solid({ letters, high }, lines) {
  const cell = Math.max(8, high * 2), on = new Map(), key = (x, y) => Math.floor(y / cell) * 100003 + Math.floor(x / cell);
  for (const p of letters) {
    const k = key(p.x + p.w / 2, p.y + p.h / 2);
    on.set(k, [...(on.get(k) || []), p]);
  }
  const real = (b) => {
    if (!/[\p{L}\p{N}]/u.test(b.text)) return true;
    for (let y = b.y - 2; y < b.y + b.h + 2 + cell; y += cell) {
      for (let x = b.x - 2; x < b.x + b.w + 2 + cell; x += cell) {
        if ((on.get(key(x, y)) || []).some((p) => p.x + p.w / 2 > b.x - 2 && p.x + p.w / 2 < b.x + b.w + 2 && p.y + p.h / 2 > b.y - 2 && p.y + p.h / 2 < b.y + b.h + 2)) return true;
      }
    }
    return false;
  };
  return lines.map((l) => l.filter(real)).filter((l) => l.length);
}

module.exports = { look, mend, back, upright, missed, clipped, solid, sizeFor, pieces };
