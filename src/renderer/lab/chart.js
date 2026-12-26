// A small live chart: thin lines with their names at the ends, where one is just now, and how it was before the last change.
// Each line has a dash of its own besides its colour. Under the hand it tells the values.
import { alpha } from './paint.js';
import { said } from './sum.js';

const DASH = [[], [7, 4], [2, 4], [10, 3, 2, 3]];
const steps = (lo, hi, n) => {
  const raw = (hi - lo) / n, ten = 10 ** Math.floor(Math.log10(raw)), by = [1, 2, 2.5, 5, 10].map((q) => q * ten).find((q) => q >= raw * 0.999), out = [];
  for (let v = Math.ceil(lo / by - 1e-9) * by; v <= hi + by * 1e-6; v += by) out.push(Math.abs(v) < by * 1e-9 ? 0 : v);
  return out;
};
const brief = (v) => { const a = Math.abs(v), t = a >= 1e9 ? [v / 1e9, 'bn'] : a >= 1e6 ? [v / 1e6, 'm'] : a >= 1e4 ? [v / 1e3, 'k'] : [v, '']; return `${Number(t[0].toPrecision(3)).toLocaleString('en', { maximumFractionDigits: 3 })}${t[1]}`.replace('-', '−'); };

export class Chart {
  /** @param o { h, look: { dark, text, font }, spec: { name, x: { name, unit, digits }, y: { unit, digits, from, to } } } */
  constructor({ h, icon, look, spec }) {
    Object.assign(this, { spec, look });
    this.canvas = h('canvas', { role: 'img', 'aria-label': spec.name });
    this.now = h('output', { class: 'lab-now' });
    this.el = h('figure', { class: 'lab-chart' }, h('figcaption', {}, h('b', {}, spec.name), this.now), this.canvas);
    this.canvas.addEventListener('pointermove', (e) => { this.over = e.offsetX; this.draw(); });
    this.canvas.addEventListener('pointerleave', () => { this.over = null; this.draw(); });
  }
  dress(look) { this.look = look; this.draw(); }
  /** @param data { lines: [{ name, pts: [[x, y]], hue, fill }], dots: [{ x, y, name }], at: x of now, x: [from, to], y: [from, to], bars, marks: [[x, words]] }
   *  @param was the lines as they were, for a pale trace */
  set(data, was) {
    this.data = data;
    this.was = was;
    this.reach = null;
    this.draw();
  }
  move(at, dots) { if (this.data) { this.data.at = at; if (dots) this.data.dots = dots; this.draw(); } }
  bounds() {
    if (this.reach) return this.reach;
    const { lines, x, y, bars = [] } = this.data, all = [...lines, ...(this.was || [])].flatMap((l) => l.pts), ys = all.map((p) => p[1]).concat(bars.map((b) => b[1])).filter(Number.isFinite), xs = all.map((p) => p[0]).concat(bars.map((b) => b[0]));
    let lo = y?.[0] ?? Math.min(0, ...ys), hi = y?.[1] ?? Math.max(...ys);
    if (!(hi > lo)) hi = lo + 1;
    if (y?.[1] === undefined) hi += (hi - lo) * 0.08, lo < 0 && !y && (lo -= (hi - lo) * 0.05);
    // A little change of a handle does not shake the axis: it only grows, or shrinks when there is much too much of it.
    const old = this.axis;
    if (y?.[1] === undefined && old && old[0] === lo && hi <= old[1] && hi > old[1] * 0.45) hi = old[1];
    this.axis = [lo, hi];
    return (this.reach = { x: x || [Math.min(...xs), Math.max(...xs)], y: [lo, hi] });
  }
  draw() {
    const c = this.canvas, r = c.getBoundingClientRect?.() || {}, w = r.width, h = r.height, dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (!w || !h || !this.data) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) (c.width = Math.round(w * dpr)), (c.height = Math.round(h * dpr));
    const g = c.getContext('2d'), { dark, text = 1, font } = this.look, { lines, at, bars, marks = [] } = this.data, dots = this.data.dots || [], b = this.bounds(), ink = dark ? '#f3f1ea' : '#1f2230', soft = dark ? '#a7acbb' : '#5d6272', fs = 11.5 * text;
    const hues = { ...(dark ? { coral: '#ea6a42', gold: '#c98d08', pink: '#e2559c', violet: '#9b82f3', blue: '#3f8ef0', teal: '#12a796', green: '#4ca648', red: '#dc4f60' } : { coral: '#ee6139', gold: '#b98100', pink: '#e5559c', violet: '#7a55e8', blue: '#2f7de8', teal: '#0a8f80', green: '#3f8f3c', red: '#cf3348' }), ink: soft };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = `500 ${fs}px ${font}`;
    const ty = steps(b.y[0], b.y[1], Math.max(2, Math.floor(h / (42 * text)))), left = Math.max(...ty.map((v) => g.measureText(brief(v)).width)) + 10, named = lines.filter((l) => l.name && lines.length > 1);
    const right = named.length ? Math.min(w * 0.3, Math.max(...named.map((l) => g.measureText(l.name).width)) + 12) : 10, low = h - fs * 2.5, high = 8 + (marks.length ? fs * 1.3 : 0);
    const X = (v) => left + ((v - b.x[0]) / (b.x[1] - b.x[0] || 1)) * (w - left - right), Y = (v) => low - ((v - b.y[0]) / (b.y[1] - b.y[0])) * (low - high);
    g.textBaseline = 'middle';
    g.textAlign = 'right';
    for (const v of ty) {
      g.strokeStyle = alpha(soft, Math.abs(v) < 1e-12 ? 0.5 : 0.16);
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(left, Math.round(Y(v)) + 0.5); g.lineTo(w - right, Math.round(Y(v)) + 0.5); g.stroke();
      g.fillStyle = soft;
      g.fillText(brief(v), left - 6, Y(v));
    }
    g.textAlign = 'center';
    const { x: xs = {}, y: ysp = {} } = this.spec, tx = this.data.ticks || steps(b.x[0], b.x[1], Math.max(2, Math.floor((w - left - right) / (64 * text))));
    g.fillStyle = soft;
    let end = -99;
    for (const v of tx) { const words = brief(v), half = g.measureText(words).width / 2, x = Math.max(left + half - 4, Math.min(w - right - half + 4, X(v))); if (x - half < end + 6) continue; end = x + half; g.fillText(words, x, low + fs); }
    g.textAlign = 'right';
    const foot = `${xs.name || ''}${xs.unit && xs.unit.toLowerCase() !== xs.name?.toLowerCase() ? `${xs.name ? ', ' : ''}${xs.unit}` : ''}`;
    g.fillText(foot, w - 4, h - fs * 0.55);
    for (const [v, words] of marks) {
      const x = X(v), fits = g.measureText(words).width;
      if (x < left - 1 || x > w - right + 1) continue;
      g.strokeStyle = alpha(soft, 0.3); g.beginPath(); g.moveTo(x, high - fs * 1.2); g.lineTo(x, low); g.stroke();
      g.textAlign = 'left'; g.fillStyle = soft;
      const next = marks.map((m) => X(m[0])).filter((q) => q > x + 1).sort((p, q) => p - q)[0] ?? w - right;
      if (fits < next - x - 6) g.fillText(words, x + 4, high - fs * 0.6);
    }
    g.save();
    g.beginPath(); g.rect(left - 1, high - 4, w - left - right + 2, low - high + 5); g.clip();
    if (bars) {
      const bw = Math.max(1, (X(1) - X(0)) * (this.data.wide || 1) - 2);
      g.fillStyle = hues[this.data.hue || 'blue'];
      for (const [v, n] of bars) if (n > 0) { g.beginPath(); g.roundRect(X(v) - bw / 2, Y(n), bw, low - Y(n), [Math.min(4, bw / 3), Math.min(4, bw / 3), 0, 0]); g.fill(); }
    }
    const trace = (pts) => { g.beginPath(); let pen = false; for (const [px, py] of pts) { if (!Number.isFinite(py)) { pen = false; continue; } const q = [X(px), Math.max(-1e4, Math.min(1e4, Y(py)))]; pen ? g.lineTo(...q) : g.moveTo(...q); pen = true; } };
    g.lineJoin = g.lineCap = 'round';
    for (const l of this.was || []) { trace(l.pts); g.strokeStyle = alpha(soft, 0.55); g.lineWidth = 1.3; g.setLineDash([2, 4]); g.stroke(); }
    lines.forEach((l, i) => {
      const col = hues[l.hue] || hues.blue;
      if (l.fill && l.pts.length) { trace(l.pts); g.lineTo(X(l.pts.at(-1)[0]), Y(Math.max(0, b.y[0]))); g.lineTo(X(l.pts[0][0]), Y(Math.max(0, b.y[0]))); g.fillStyle = alpha(col, 0.14); g.fill(); }
      trace(l.pts);
      g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(l.closed ? [] : Array.isArray(l.dash) ? l.dash : DASH[(l.dash || i) % 4]); g.stroke();
    });
    g.setLineDash([]);
    g.restore();
    // The names at the ends, pushed apart where two lines end side by side.
    const ends = named.map((l) => ({ l, y: Y(l.pts.findLast((p) => Number.isFinite(p[1]))?.[1] ?? b.y[0]) })).sort((p, q) => p.y - q.y);
    ends.forEach((e, i) => { e.y = Math.max(e.y, i ? ends[i - 1].y + fs * 1.25 : high); });
    for (let i = ends.length - 1, most = low; i >= 0; i--) ends[i].y = Math.min(ends[i].y, most), (most = ends[i].y - fs * 1.25);
    g.textAlign = 'left';
    for (const { l, y } of ends) { g.fillStyle = hues[l.hue] || hues.blue; g.beginPath(); g.arc(w - right + 5, y, 3, 0, 7); g.fill(); g.fillStyle = ink; g.fillText(l.name, w - right + 11, y, right - 11); }
    const x = this.over !== null && this.over !== undefined && this.over > left && this.over < w - right ? b.x[0] + ((this.over - left) / (w - left - right)) * (b.x[1] - b.x[0]) : at;
    const found = [];
    if (Number.isFinite(x) && !this.data.loop) {
      g.strokeStyle = alpha(ink, 0.55); g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(x), high - 2); g.lineTo(X(x), low); g.stroke();
      lines.forEach((l, i) => { const y = valueAt(l.pts, x); if (!Number.isFinite(y)) return; found.push([l.name, y]); dot(X(x), Y(y), hues[l.hue] || hues.blue); });
    }
    for (const d of dots) if (Number.isFinite(d.y) && Number.isFinite(d.x)) dot(X(d.x), Y(d.y), ink), d.name && ((g.fillStyle = ink), (g.textAlign = X(d.x) > w * 0.6 ? 'right' : 'left'), g.fillText(d.name, X(d.x) + (X(d.x) > w * 0.6 ? -9 : 9), Y(d.y) - 10));
    function dot(px, py, col) { g.beginPath(); g.arc(px, py, 5.5, 0, 7); g.fillStyle = dark ? '#17181f' : '#ffffff'; g.fill(); g.beginPath(); g.arc(px, py, 4, 0, 7); g.fillStyle = col; g.fill(); }
    const words = found.length ? `${found.map(([n, y]) => `${found.length > 1 ? `${n} ` : ''}${said(y, ysp)}`).join(' · ')}${this.over ? ` at ${said(x, xs)}` : ''}` : this.data.say || '';
    if (this.now.textContent !== words) this.now.textContent = words;
    const label = `${this.spec.name}. ${words || `From ${brief(b.y[0])} to ${brief(b.y[1])} ${ysp.unit || ''}`}`;
    if (!this.told || performance.now() - this.told > 1000) (this.told = performance.now()), c.setAttribute('aria-label', label);
  }
}
/** The height of a line at a place, between its points. */
export function valueAt(pts, x) {
  if (!pts.length || x < pts[0][0] - 1e-9 || x > pts.at(-1)[0] + 1e-9) return NaN;
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; pts[m][0] <= x ? (lo = m) : (hi = m); }
  const [a, b] = [pts[lo], pts[hi]];
  return b[0] === a[0] ? a[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}
