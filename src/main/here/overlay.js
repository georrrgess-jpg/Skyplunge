'use strict';
// Keep the same drawing for the transparent overlay and the full-window PNG.
// Only the overlay can return a picture, and only for an outstanding save.
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { write } = require('../safe-file');
const { inside } = require('./ground');

const middle = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
function project(r, origin, sx, sy) {
  return { x: (r.x - origin.x) * sx, y: (r.y - origin.y) * sy, w: r.w * sx, h: r.h * sy };
}
function scene(step, found, transform) {
  const box = transform(found.get(step.key)), to = step.to && transform(found.get(step.to));
  if (!box || (step.to && !to)) return null;
  const also = step.also.map((key) => transform(found.get(key))).filter(Boolean);
  return { box, to, also, mark: step.mark, label: step.label };
}
function overlay(ctx) {
  const win = () => ctx.windows?.()?.overlay;
  const send = (data) => ctx.send(win(), 'draw', { op: 'here', ...data });
  let previous, pending;
  function hide(immediate = false) {
    if (previous) send({ off: true, immediate });
    previous = null;
  }
  function show(step, words, found, area) {
    const r = found.get(step.key);
    if (!r) return hide();
    const display = ctx.screen.getDisplayNearestPoint(ctx.toDip(middle(r))), b = display.bounds;
    const p = ctx.eyes.physicalBounds(display), sx = b.width / p.width, sy = b.height / p.height;
    // A single overlay belongs to one display. Never project the far end
    // through a different monitor's scale, or draw half of a comparison.
    const bounds = { x: p.x, y: p.y, w: p.width, h: p.height };
    const marks = scene(step, found, (it) => inside(bounds, it) && project(it, p, sx, sy));
    if (!marks) return hide();
    const at = win().getBounds();
    const moved = at.x !== b.x || at.y !== b.y || at.width !== b.width || at.height !== b.height - 1;
    if (moved) {
      hide();
      win().setBounds({ ...b, height: b.height - 1 });
    }
    const data = { ...marks, ...words, area: project(area, p, sx, sy) }, key = JSON.stringify(data);
    if (key !== previous) send(data);
    previous = key;
    return true;
  }
  ctx.listen?.(win, 'overlay:here', (data) => {
    if (pending && data?.id === pending.id) pending.finish(data.bytes);
  });
  async function save(step, words, found, area, { frame, png }, signal, validate) {
    signal.throwIfAborted();
    const marks = scene(step, found, (r) => r && project(r, area, frame.w / area.w, frame.h / area.h));
    if (!marks || pending) throw Error('Missing mark');
    const id = randomUUID(), file = path.join(ctx.app.getPath('pictures'), 'Bob', 'Explanation-' + id + '.png');
    const bytes = await new Promise((resolve, reject) => {
      const cancel = () => finish(null), timer = setTimeout(cancel, 6000);
      function finish(data) {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        pending = null;
        if (data instanceof Uint8Array && data.byteLength <= 40e6) resolve(Buffer.from(data));
        else reject(Error('No image'));
      }
      pending = { id, finish };
      signal.addEventListener('abort', cancel, { once: true });
      try { send({ ...words, ...marks, png, id }); } catch { cancel(); }
    });
    const size = ctx.electron.nativeImage.createFromBuffer(bytes).getSize();
    if (size.width !== frame.w || size.height !== frame.h) throw Error('Wrong image size');
    validate();
    await write(file, bytes, { signal, validate });
    return file;
  }
  return { show, hide, save };
}
module.exports = { overlay, scene, project };
