'use strict';
// Draws a picture once and gives it as SVG, to be enlarged or printed, and as PNG, for the model and the preview.
// All in plain JavaScript, as no window may be open when something is made in the background. y goes down, in pixels.
const zlib = require('zlib');
const { lineOf, widthOf } = require('./font');

const NAMES = { white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', gray: '#808080', grey: '#808080', none: '' };
/** '#abc', '#aabbcc', a name or [r, g, b] as numbers from 0 to 255 */
function rgb(c) {
  if (Array.isArray(c)) return c;
  let s = String(NAMES[c] ?? c).replace('#', '');
  if (s.length === 3) s = [...s].map((x) => x + x).join('');
  if (!/^[\da-f]{6}$/i.test(s)) throw new Error(`no such colour: ${c}`);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
const none = (c) => !c || c === 'none' || c === 'transparent';
const hex = (c) => `#${rgb(c).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const r2 = (v) => String(Math.round(v * 100) / 100);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\x00-\x08\x0b-\x1f]/g, '');
const turned = (c) => c.reduce((n, [x, y], i) => { const [a, b] = c[(i + 1) % c.length]; return n + x * b - a * y; }, 0);

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 8; k--;) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** @param px RGB, three bytes for each point */
function pngOf(w, h, px) {
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) { // differences to the left and to the line above pack much better than the colours themselves
    const at = y * (w * 3 + 1), from = y * w * 3, kind = y ? 2 : 1;
    raw[at] = kind;
    for (let i = 0; i < w * 3; i++) raw[at + 1 + i] = px[from + i] - (kind === 2 ? px[from + i - w * 3] : i > 2 ? px[from + i - 3] : 0);
  }
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, data.length + 8)), data.length + 8); return b; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Fills contours with soft edges: each edge leaves its share in the cells that it crosses, and the sum along a line says how much is covered. */
function fill(px, w, h, contours, color, opacity, even) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of contours) for (const [x, y] of c) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w, Math.ceil(x1) + 1); y1 = Math.min(h, Math.ceil(y1) + 1);
  const W = x1 - x0, H = y1 - y0;
  if (!(W > 0 && H > 0)) return;
  const acc = new Float32Array((W + 2) * H);
  for (const c of contours) for (let i = 0; i < c.length; i++) {
    let [ax, ay] = c[i], [bx, by] = c[(i + 1) % c.length];
    if (ay === by) continue;
    const dir = ay < by ? 1 : -1;
    if (dir < 0) [ax, ay, bx, by] = [bx, by, ax, ay];
    const slope = (bx - ax) / (by - ay);
    for (let y = Math.max(y0, Math.floor(ay)); y < Math.min(y1, by); y++) {
      const ya = Math.max(ay, y), yb = Math.min(by, y + 1), dy = (yb - ya) * dir;
      if (yb <= ya) continue;
      const at = (y - y0) * (W + 2);
      let xa = ax + (ya - ay) * slope - x0, xb = ax + (yb - ay) * slope - x0;
      if (xa > xb) [xa, xb] = [xb, xa];
      xa = Math.max(0, Math.min(W, xa)); xb = Math.max(0, Math.min(W, xb));
      const ia = Math.floor(xa), ib = Math.floor(xb);
      if (ia === ib) { const m = (xa + xb) / 2 - ia; acc[at + ia] += dy * (1 - m); acc[at + ia + 1] += dy * m; continue; }
      const per = dy / (xb - xa);
      let before = 0;
      for (let k = ia; k <= ib; k++) { // how much of the edge has been passed at the end of each cell
        const l = Math.max(xa, k), r = Math.min(xb, k + 1), part = (r - l) * per, m = (l + r) / 2 - k;
        acc[at + k] += part * (1 - m) + before;
        before = part * m;
      }
      acc[at + ib + 1] += before;
    }
  }
  const [r, g, b] = color;
  for (let y = 0; y < H; y++) {
    let sum = 0;
    for (let x = 0; x < W; x++) {
      sum += acc[y * (W + 2) + x];
      let v = Math.abs(sum);
      if (even) (v %= 2), (v = v > 1 ? 2 - v : v);
      if (v < 0.004) continue;
      const a = Math.min(1, v) * opacity, at = ((y + y0) * w + x + x0) * 3;
      px[at] += (r - px[at]) * a; px[at + 1] += (g - px[at + 1]) * a; px[at + 2] += (b - px[at + 2]) * a;
    }
  }
}

/** The area that a line covers, as pieces that all turn the same way round. */
function outlineOf(points, width, { close, cap }) {
  const out = [], h = width / 2, add = (c) => out.push(turned(c) < 0 ? c.reverse() : c), n = points.length;
  const dot = ([x, y]) => { const k = Math.max(8, Math.min(40, Math.ceil(h * 4))); add(Array.from({ length: k }, (_, i) => [x + h * Math.cos((i / k) * 2 * Math.PI), y + h * Math.sin((i / k) * 2 * Math.PI)])); };
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % n], l = Math.hypot(bx - ax, by - ay);
    if (!l) continue;
    const nx = (-(by - ay) / l) * h, ny = ((bx - ax) / l) * h;
    add([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
  }
  points.forEach((p, i) => { if (width > 1.2 && (close || cap === 'round' || (i && i < n - 1))) dot(p); });
  return out;
}
function dashes(points, [on, off], close) {
  const all = close ? [...points, points[0]] : points, out = [];
  let left = on, drawn = true, line = [all[0]];
  for (let i = 1; i < all.length; i++) {
    let [x, y] = all[i - 1];
    const [bx, by] = all[i];
    for (let l; (l = Math.hypot(bx - x, by - y)) > 0;) {
      const s = Math.min(l, left);
      x += ((bx - x) / l) * s; y += ((by - y) / l) * s; left -= s;
      if (drawn) line.push([x, y]);
      if (left > 1e-9) break;
      if (drawn) out.push(line);
      drawn = !drawn; left = drawn ? on : off; line = [[x, y]];
    }
  }
  if (drawn && line.length > 1) out.push(line);
  return out;
}

class Paint {
  /** @param background a colour */
  constructor(width, height, { background = '#ffffff' } = {}) {
    Object.assign(this, { width, height, background, items: [] });
  }

  widthOf(text, { size = 14, bold = false } = {}) { return widthOf(text, size, bold ? 'bold' : 'regular'); }

  /** @param at one contour [[x, y], …] or several, of which the inner ones are holes
   *  @param style { fill, stroke, width: 1, dash: [on, off], opacity: 1, close: closed when it is filled, cap: 'butt' | 'round' } */
  path(at, style = {}) {
    const contours = (Array.isArray(at[0]?.[0]) ? at : [at]).filter((c) => c.length > 1);
    if (contours.some((c) => c.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)))) throw new Error('a point of a drawing is not a number');
    if (contours.length) this.items.push({ contours, ...style, close: style.close ?? !none(style.fill) });
    return this;
  }

  line(x1, y1, x2, y2, style = {}) { return this.path([[x1, y1], [x2, y2]], { stroke: '#000000', ...style }); }

  rect(x, y, w, h, { r = 0, ...style } = {}) {
    r = Math.min(r, w / 2, h / 2);
    if (!r) return this.path([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { close: true, ...style });
    const pts = [], n = Math.max(3, Math.min(12, Math.ceil(r)));
    for (const [cx, cy, from] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]) for (let i = 0; i <= n; i++) { const a = ((from + (90 * i) / n) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return this.path(pts, { close: true, ...style });
  }

  circle(x, y, r, style = {}) { return this.arc(x, y, r, 0, 360, { ...style, close: true }); }

  /** Degrees, clockwise from the right. */
  arc(x, y, r, from, to, style = {}) {
    const whole = Math.abs(to - from) >= 360, n = Math.max(6, Math.min(120, Math.ceil(Math.sqrt(r) * 7 * (Math.abs(to - from) / 360)) + 2)), pts = [];
    for (let i = 0; i < (whole ? n : n + 1); i++) { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
    return this.path(pts, style);
  }

  /** x, y is on the base line. @param style { size, bold, fill, anchor: 'start' | 'middle' | 'end', turn: degrees clockwise, opacity } */
  text(x, y, text, { size = 14, bold = false, fill: color = '#111111', anchor = 'start', turn = 0, opacity = 1 } = {}) {
    if (String(text ?? '').length) this.items.push({ text: String(text), x, y, size, bold, fill: color, anchor, turn, opacity });
    return this;
  }

  svg() {
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(this.width)} ${r2(this.height)}" width="${r2(this.width)}" height="${r2(this.height)}">`, `<rect width="100%" height="100%" fill="${hex(this.background)}"/>`];
    for (const i of this.items) {
      const op = (i.opacity ?? 1) < 1 ? ` opacity="${r2(i.opacity)}"` : '';
      if (i.text) { out.push(`<text x="${r2(i.x)}" y="${r2(i.y)}" font-family="Liberation Sans, Arial, Helvetica, sans-serif" font-size="${r2(i.size)}"${i.bold ? ' font-weight="bold"' : ''} fill="${hex(i.fill)}"${i.anchor === 'start' ? '' : ` text-anchor="${i.anchor}"`}${i.turn ? ` transform="rotate(${r2(i.turn)} ${r2(i.x)} ${r2(i.y)})"` : ''}${op}>${esc(i.text)}</text>`); continue; }
      const d = i.contours.map((c) => `M${c.map(([x, y]) => `${r2(x)} ${r2(y)}`).join('L')}${i.close ? 'Z' : ''}`).join('');
      out.push(`<path d="${d}" fill="${none(i.fill) ? 'none' : hex(i.fill)}"${i.contours.length > 1 && !none(i.fill) ? ' fill-rule="evenodd"' : ''}${none(i.stroke) ? '' : ` stroke="${hex(i.stroke)}" stroke-width="${r2(i.width ?? 1)}" stroke-linejoin="round"${i.cap === 'round' ? ' stroke-linecap="round"' : ''}${i.dash ? ` stroke-dasharray="${i.dash.map(r2).join(' ')}"` : ''}`}${op}/>`);
    }
    return `${out.join('\n')}\n</svg>\n`;
  }

  png(scale = 1) {
    const w = Math.round(this.width * scale), h = Math.round(this.height * scale), px = new Uint8ClampedArray(w * h * 3), back = rgb(this.background), on = (c) => c.map(([x, y]) => [x * scale, y * scale]);
    for (let i = 0; i < px.length; i++) px[i] = back[i % 3];
    for (const i of this.items) {
      const opacity = i.opacity ?? 1;
      if (i.pixels) { this.stamp(px, w, h, i, scale); continue; }
      if (i.text) {
        const { letters, width } = lineOf(i.text, i.size, { style: i.bold ? 'bold' : 'regular', steps: 4 }), left = i.anchor === 'middle' ? -width / 2 : i.anchor === 'end' ? -width : 0, a = (i.turn * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
        for (const l of letters) fill(px, w, h, l.contours.map((c) => on(c.map(([x, y]) => [i.x + (x + left) * cos + y * sin, i.y + (x + left) * sin - y * cos]))), rgb(i.fill), opacity, false);
        continue;
      }
      if (!none(i.fill)) fill(px, w, h, i.contours.map(on), rgb(i.fill), opacity, true);
      if (!none(i.stroke)) {
        const line = Math.max(0.7, (i.width ?? 1) * scale), pieces = [];
        for (const c of i.contours) for (const part of i.dash ? dashes(on(c), i.dash.map((v) => v * scale), i.close) : [on(c)]) pieces.push(...outlineOf(part, line, { close: i.close && !i.dash, cap: i.cap }));
        fill(px, w, h, pieces, rgb(i.stroke), opacity, false);
      }
    }
    return pngOf(w, h, px);
  }

  /** A picture of points, such as a shaded solid. For the PNG only. @param pixels { w, h, at: (x, y) => [r, g, b, cover 0..1] or null } */
  photo(x, y, w, h, at) { this.items.push({ pixels: at, x, y, w, h, contours: [] }); return this; }
  stamp(px, w, h, { pixels, x, y, w: iw, h: ih }, scale) {
    for (let b = Math.max(0, Math.round(y * scale)); b < Math.min(h, (y + ih) * scale); b++) for (let a = Math.max(0, Math.round(x * scale)); a < Math.min(w, (x + iw) * scale); a++) {
      const c = pixels(a / scale - x, b / scale - y);
      if (!c) continue;
      const k = (b * w + a) * 3, o = c[3] ?? 1;
      for (let i = 0; i < 3; i++) px[k + i] += (c[i] - px[k + i]) * o;
    }
  }
}

module.exports = { Paint, pngOf, rgb };
