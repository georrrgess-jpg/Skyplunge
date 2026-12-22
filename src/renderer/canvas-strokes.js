// Paints a picture stroke by stroke, on the board and on the screen.
const NS = 'http://www.w3.org/2000/svg';
const MOST = 6000;

/**
 * @param into { dry, wet } two canvases on top of each other: finished strokes, and the one being painted
 * @param box { w, h } their size on the page  @param picture { width, height, strokes: [{ d, color, width, fill? }], ms }
 * @returns { finish() } to skip to the end
 */
export function paintStrokes({ dry, wet }, box, { width, height, strokes, ms }, done = () => {}) {
  const a = dry.getContext('2d'), b = wet.getContext('2d'), dpr = devicePixelRatio || 1;
  for (const c of [dry, wet]) Object.assign(c, { width: Math.round(box.w * dpr), height: Math.round(box.h * dpr) });
  const k = Math.min(box.w / width, box.h / height) * dpr;
  for (const c of [a, b]) {
    c.setTransform(k, 0, 0, k, (box.w * dpr - width * k) / 2, (box.h * dpr - height * k) / 2);
    c.lineCap = c.lineJoin = 'round';
  }
  const probe = document.createElementNS(NS, 'path');
  let total = 0;
  const list = strokes.slice(0, MOST).flatMap((s) => {
    const d = String(s.d);
    probe.setAttribute('d', d);
    const len = probe.getTotalLength();
    if (!len && !s.fill) return [];
    const from = total;
    total += Math.max(len, 24) ** 0.7; // long strokes go faster, as a hand does
    return [{ ...s, len, from, to: total, path: new Path2D(d) }];
  });
  const whole = (s) => {
    if (s.fill) (a.fillStyle = s.fill === true ? s.color : s.fill), a.fill(s.path);
    if (s.width && s.color) (a.strokeStyle = s.color), (a.lineWidth = s.width), a.stroke(s.path);
  };
  let i = 0, frame = 0, over = false;
  const start = performance.now();
  const finish = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(frame);
    while (i < list.length) whole(list[i++]);
    wet.width = 0;
    done();
  };
  const step = (now) => {
    const at = total * Math.min(1, Math.max(0, now - start) / ms);
    while (i < list.length && list[i].to <= at) whole(list[i++]);
    b.save();
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, wet.width, wet.height);
    b.restore();
    const s = list[i];
    if (!s) return finish();
    if (s.width && s.color) {
      b.strokeStyle = s.color;
      b.lineWidth = s.width;
      b.setLineDash([s.len, s.len + 10]);
      b.lineDashOffset = s.len * (1 - (at - s.from) / (s.to - s.from));
      b.stroke(s.path);
      b.setLineDash([]);
    }
    frame = requestAnimationFrame(step);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !list.length) queueMicrotask(finish);
  else frame = requestAnimationFrame(step);
  return { finish };
}
