// Paints a picture stroke by stroke, on the board and on the screen.
const NS = 'http://www.w3.org/2000/svg';
const MOST = 6000;

/** The first thin layer of paint, all over the picture. */
function ground(ctx, { w, h, colors }, width, height) {
  const small = new OffscreenCanvas(w, h), c = small.getContext('2d'), soft = Math.max(width / w, height / h);
  colors.slice(0, w * h).forEach((color, i) => ((c.fillStyle = color), c.fillRect(i % w, Math.floor(i / w), 1, 1)));
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, width, height); // the blur below thins out towards the edge
  ctx.filter = `blur(${Math.round(soft * 0.45 * ctx.getTransform().a)}px)`;
  ctx.drawImage(small, -soft, -soft, width + soft * 2, height + soft * 2);
  ctx.restore();
}

/** One colour, or one that runs from a place to another. */
const paintOf = (ctx, s) => {
  const f = s.fill;
  if (!f?.from) return f === true ? s.color : f;
  const g = ctx.createLinearGradient(f.x0, f.y0, f.x1, f.y1);
  g.addColorStop(0, f.from);
  g.addColorStop(1, f.to);
  return g;
};

/**
 * @param into { dry, wet } two canvases on top of each other: finished strokes, and the one being painted
 * @param box { w, h } their size on the page  @param picture { width, height, strokes: [{ d, color, width, fill?: a colour, true for its own, or { x0, y0, x1, y1, from, to } }], ms }
 * @param base { w, h, colors } soft patches of colour under all of it, row by row
 * @returns { finish() } to skip to the end
 */
export function paintStrokes({ dry, wet }, box, { width, height, strokes, base, ms }, done = () => {}) {
  const a = dry.getContext('2d'), b = wet.getContext('2d'), dpr = devicePixelRatio || 1;
  for (const c of [dry, wet]) Object.assign(c, { width: Math.round(box.w * dpr), height: Math.round(box.h * dpr) });
  // As the finished picture sits: whole, but without a hairline of paper where the sizes differ by a pixel.
  const across = box.w / width, down = box.h / height, k = (Math.abs(across / down - 1) < 0.02 ? Math.max(across, down) : Math.min(across, down)) * dpr;
  for (const c of [a, b]) {
    c.setTransform(k, 0, 0, k, (box.w * dpr - width * k) / 2, (box.h * dpr - height * k) / 2);
    c.lineCap = c.lineJoin = 'round';
  }
  if (base) ground(a, base, width, height);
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
    const paint = s.fill && paintOf(a, s);
    if (paint) (a.fillStyle = paint), a.fill(s.path);
    if (s.width && s.color) (a.strokeStyle = s.fill?.from && !s.rim ? paint : s.color), (a.lineWidth = s.width), a.stroke(s.path);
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
