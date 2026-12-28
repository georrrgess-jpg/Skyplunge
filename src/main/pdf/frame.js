'use strict';
// From where something is seen on a page to where it is in the file, and back. A page may be cut to a part of itself, turned
// and measured in units of its own. Seen: from the top left, in the points that a reader shows. In the file: from anywhere.
/** @returns { w, h, angle, unit, toPage([x, y]), toView([x, y]), rectToPage(r), rectToView(r) }; r is { x, y, w, h } seen, { x0, y0, x1, y1 } in the file */
function frame(page) {
  const { pdfLib } = require('./open'), { PDFName, PDFNumber } = pdfLib();
  const sane = (b) => { const x = Math.min(b.x, b.x + b.width), y = Math.min(b.y, b.y + b.height); return { x, y, width: Math.abs(b.width), height: Math.abs(b.height) }; };
  let m, c;
  try { m = sane(page.getMediaBox()); } catch { m = { x: 0, y: 0, width: 612, height: 792 }; }
  if (!(m.width > 0 && m.height > 0)) m = { x: 0, y: 0, width: 612, height: 792 };
  try { c = sane(page.getCropBox()); } catch { c = m; }
  // Only the part that lies on the paper counts, and a cut that leaves nothing does not.
  const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y), r = Math.min(m.x + m.width, c.x + c.width), t = Math.min(m.y + m.height, c.y + c.height);
  const box = r - x > 0 && t - y > 0 ? { x, y, w: r - x, h: t - y } : { x: m.x, y: m.y, w: m.width, h: m.height };
  let angle = 0;
  try { angle = ((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360; } catch {}
  const u = page.node.lookup(PDFName.of('UserUnit')), unit = u instanceof PDFNumber && u.asNumber() > 0 ? u.asNumber() : 1;
  const lying = angle % 180 !== 0, w = (lying ? box.h : box.w) * unit, h = (lying ? box.w : box.h) * unit;
  const toPage = ([a, b]) => {
    const p = a / unit, q = b / unit;
    if (angle === 90) return [box.x + q, box.y + p];
    if (angle === 180) return [box.x + box.w - p, box.y + q];
    if (angle === 270) return [box.x + box.w - q, box.y + box.h - p];
    return [box.x + p, box.y + box.h - q];
  };
  const toView = ([px, py]) => {
    const a = px - box.x, b = py - box.y, [p, q] = angle === 90 ? [b, a] : angle === 180 ? [box.w - a, b] : angle === 270 ? [box.h - b, box.w - a] : [a, box.h - b];
    return [p * unit, q * unit];
  };
  return {
    box, w, h, angle, unit, toPage, toView,
    rectToPage({ x: a, y: b, w: ww, h: hh }) {
      const [p, q] = [toPage([a, b]), toPage([a + ww, b + hh])];
      return { x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) };
    },
    rectToView({ x0, y0, x1, y1 }) {
      const [p, q] = [toView([x0, y0]), toView([x1, y1])], a = Math.min(p[0], q[0]), b = Math.min(p[1], q[1]);
      return { x: a, y: b, w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
    },
    /** Orders after which [0 0 w h] is the page as it is seen, from the bottom left. */
    upright() {
      const [ox, oy] = toPage([0, h]), [ax, ay] = toPage([1, h]), [bx, by] = toPage([0, h - 1]);
      return [ax - ox, ay - oy, bx - ox, by - oy, ox, oy];
    },
  };
}
module.exports = { frame };
