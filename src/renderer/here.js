// Draw the same marks and sentence on the click-through overlay and exported
// image. All text is painted literally, including text from a web page.
import { arrow, boxPath, path, ringPath } from './marks.js';
import { cardBeside, lightOn } from './overlay-place.js';
import { calm, ease, onEase } from './ease.js';

const ink = '#101C31', gold = '#FFD060', mint = '#7DE8D7';
const font = (weight, size) => weight + ' ' + size + 'px "Segoe UI", sans-serif';
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const rect = (r) => new Path2D(boxPath(r));

function stroke(c, d, colour = gold, width = 3) {
  const p = new Path2D(d);
  c.lineJoin = c.lineCap = 'round';
  c.lineWidth = width + 3;
  c.strokeStyle = 'rgba(13,24,42,.85)';
  c.stroke(p);
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.stroke(p);
}

function badge(c, x, y, text, room, colour) {
  c.font = font(650, 13);
  const w = Math.min(room.w - 8, Math.max(26, c.measureText(text).width + 20));
  x = clamp(x - w / 2, 4, room.w - w - 4);
  y = clamp(y - 13, 4, room.h - 30);
  c.fillStyle = ink;
  const p = rect({ x, y, w, h: 26 });
  c.fill(p);
  c.lineWidth = 1.6;
  c.strokeStyle = colour;
  c.stroke(p);
  c.fillStyle = colour;
  c.fillText(text, x + 10, y + 17.5, w - 20);
}

export function shapes(c, s, room) {
  const r = lightOn(s.box, room), { x, y, w, h } = r;
  const mid = centre(s.box), k = ease().contrast === 'high' ? 4 : 3;
  const loop = (b) => b.round ? ringPath(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2) : boxPath(b);
  const others = s.also.slice(0, 2).map((b) => lightOn(b, room));
  if (s.mark === 'dim') {
    c.save();
    const mask = new Path2D(), a = s.area || { x: 0, y: 0, ...room };
    mask.rect(a.x, a.y, a.w, a.h);
    for (const b of [r, ...others]) mask.addPath(new Path2D(loop(b)));
    c.fillStyle = 'rgba(8,16,32,.57)';
    c.fill(mask, 'evenodd');
    c.restore();
  }
  for (const b of others) stroke(c, loop(b), mint, 2);
  switch (s.mark) {
    case 'line': {
      const end = centre(s.to);
      c.setLineDash([9, 8]);
      stroke(c, path([mid, end]), mint, k);
      c.setLineDash([]);
      badge(c, (mid.x + end.x) / 2, (mid.y + end.y) / 2 - 20, 'Added · ' + s.label, room, mint);
      return { x: Math.min(x, s.to.x), y: Math.min(y, s.to.y), w: Math.max(x + w, s.to.x + s.to.w) - Math.min(x, s.to.x), h: Math.max(y + h, s.to.y + s.to.h) - Math.min(y, s.to.y) };
    }
    case 'number':
      badge(c, x + w - 3, y + 2, String(s.n), room, gold);
      break;
    case 'arrow': {
      const left = x > room.w - x - w;
      const tip = { x: left ? x : x + w, y: mid.y };
      const from = { x: clamp(tip.x + (left ? -76 : 76), 6, room.w - 6), y: clamp(mid.y + (mid.y > 90 ? -44 : 44), 8, room.h - 8) };
      const a = arrow(from, tip, 4);
      stroke(c, path(a.line), gold, 4);
      stroke(c, a.head, gold, 2);
      c.fillStyle = gold;
      c.fill(new Path2D(a.head));
      break;
    }
    case 'underline':
      stroke(c, path([{ x: s.box.x, y: s.box.y + s.box.h + 3 }, { x: s.box.x + s.box.w, y: s.box.y + s.box.h + 3 }]), gold, k);
      break;
    case 'bracket':
      for (const side of [-1, 1]) {
        const l = side === -1 ? x : x + w;
        stroke(c, path([{ x: l - side * 9, y }, { x: l, y }, { x: l, y: y + h }, { x: l - side * 9, y: y + h }]), gold, k);
      }
      break;
    default: stroke(c, loop(r), gold, k);
  }
  return r;
}

function lines(c, text, width) {
  const out = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    const next = current ? current + ' ' + word : word;
    if (current && c.measureText(next).width > width) out.push(current), current = word;
    else current = next;
  }
  if (current) out.push(current);
  return out;
}

function paint(c, s, room, saved = false) {
  const r = shapes(c, s, room), scale = clamp(ease().text || 1, 1, 1.7);
  const w = Math.min(room.w - 34, 368 * scale), size = 18 * scale, line = 24 * scale;
  c.font = font(550, size);
  const rows = lines(c, s.text, w - 40);
  const held = ['Left', 'Right', 'Up', 'Down', 'Escape'].every((k) => s.keys?.includes(k));
  const footer = saved ? '' : held ? '← Back    → Next    ↑ Why    ↓ Simpler    Esc Clear' : 'Say “Next”, “Back”, “Why”, “Simpler” or “Clear”';
  const h = 58 + rows.length * line + (footer ? 31 * scale : 0);
  const { x, y } = cardBeside(r, { w, h }, { ...room, ...(saved && { bar: 0 }) });
  c.save();
  c.translate(x, y);
  const p = rect({ x: 0, y: 0, w, h });
  c.shadowColor = 'rgba(3,10,22,.35)';
  c.shadowBlur = 20;
  c.shadowOffsetY = 6;
  c.fillStyle = ink;
  c.fill(p);
  c.shadowColor = 'transparent';
  c.strokeStyle = 'rgba(202,230,255,.45)';
  c.lineWidth = 1;
  c.stroke(p);
  c.fillStyle = '#F9FCFF';
  rows.forEach((row, i) => c.fillText(row, 20, 39 + size + i * line, w - 40));
  c.font = font(700, 13 * scale);
  c.fillStyle = gold;
  const mode = s.mode === 'why' ? 'WHY' : s.mode === 'simpler' ? 'SIMPLER' : 'STEP';
  c.fillText(mode + '   ' + s.n + ' / ' + s.total, 20, 26, w - 160);
  for (let i = 0; i < s.total; i++) {
    c.fillStyle = i + 1 === s.n ? gold : i < s.n ? mint : '#475972';
    c.fill(rect({ x: w - 20 - (s.total - i) * 15, y: 19, w: 11, h: 4 }));
  }
  if (footer) {
    c.fillStyle = '#C0CFE0';
    c.font = font(500, 12.7 * scale);
    c.fillText(footer, 20, h - 16, w - 40);
  }
  c.restore();
}

let canvas, last, remove;
function draw(spec) {
  clearTimeout(remove);
  const w = innerWidth, h = innerHeight, k = devicePixelRatio;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'here';
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
    document.body.append(canvas);
  }
  if (canvas.width !== Math.round(w * k)) canvas.width = Math.round(w * k);
  if (canvas.height !== Math.round(h * k)) canvas.height = Math.round(h * k);
  const c = canvas.getContext('2d');
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, w, h);
  paint(c, spec, { w, h });
  // Never interpolate between a subject's old and new positions.
  if (!last || last.n !== spec.n || last.mode !== spec.mode) {
    canvas.getAnimations().forEach((a) => a.cancel());
    if (!calm()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 175, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  last = spec;
}
export function clearHere(immediate = false) {
  if (!canvas || !last) return;
  last = null;
  const end = () => { canvas?.remove(); canvas = null; };
  if (immediate || calm()) return end();
  canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 65, fill: 'forwards' });
  remove = setTimeout(end, 75);
}
onEase(() => {
  if (calm()) canvas?.getAnimations().forEach((a) => a.cancel());
  if (last) draw(last);
});
globalThis.addEventListener?.('resize', () => { if (last) draw(last); });

async function save(s) {
  const img = new Image();
  img.src = s.png;
  await img.decode();
  const out = document.createElement('canvas');
  out.width = img.naturalWidth;
  out.height = img.naturalHeight;
  const c = out.getContext('2d');
  c.drawImage(img, 0, 0);
  paint(c, s, { w: out.width, h: out.height }, true);
  const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
export function showHere(spec) {
  if (spec.id) return void save(spec).catch(() => null).then((bytes) => bobApi.send('overlay:here', { id: spec.id, bytes }));
  if (spec.off) clearHere(spec.immediate);
  else draw(spec);
}
