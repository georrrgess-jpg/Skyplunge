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

// One measured layout per visible sentence. The card may move with its target
// many times before its text changes. Never stretch a long word to make it fit.
function lines(c, text, width) {
  const rows = [];
  let row = '';
  for (const word of text.split(/\s+/)) {
    const next = row ? row + ' ' + word : word;
    if (c.measureText(next).width <= width) { row = next; continue; }
    if (row) rows.push(row);
    row = word;
    if (c.measureText(word).width <= width) continue;
    row = '';
    for (const letter of word) {
      if (row && c.measureText(row + letter).width > width) { rows.push(row); row = ''; }
      row += letter;
    }
  }
  if (row) rows.push(row);
  return rows;
}

const caps = [['Left', '←', 'Back'], ['Right', '→', 'Next'], ['Up', '↑', 'Why'], ['Down', '↓', 'Simpler'], ['Escape', 'Esc', 'Clear']];
const say = 'Say “Back”, “Next”, “Why”, “Simpler” or “Clear”';
const heading = (s) => s.mode === 'why' ? 'Why' : s.mode === 'simpler' ? 'Simpler' : 'Step';
const held = (s) => caps.every(([name]) => s.keys?.includes(name));
const describe = (s) => [heading(s), s.n, 'of', s.total + '.', s.text, s.mark === 'line' && 'Added line, ' + s.label + '.',
  held(s) ? caps.map(([key, , word]) => key + ' for ' + word).join(', ') : say].filter(Boolean).join(' ');
function rounded(c, x, y, w, h, r, fill, edge, line = 1) {
  const shape = new Path2D();
  shape.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(shape); }
  if (edge) { c.lineWidth = line; c.strokeStyle = edge; c.stroke(shape); }
}

let layout;
function measure(c, s, room, saved, limit = 2) {
  const root = document.documentElement, high = root.dataset.contrast === 'high';
  const family = getComputedStyle(document.body).fontFamily;
  const style = getComputedStyle(root), token = (key) => style.getPropertyValue('--' + key).trim();
  const palette = { face: token('ink-2'), text: token('cream'), thin: high ? token('cream') : token('dust'),
    accent: token('bob'), pop: token('on-bob'), rim: token('edge'), line: token('line-2'), key: token('fill-2'), mint: token('mint') };
  const w = Math.max(1, Math.min(room.w - 34, 418 * clamp(ease().text || 1, 1, 2)));
  const scale = Math.min(limit, clamp(ease().text || 1, 1, 2), Math.max(1, room.w / 290));
  const pad = Math.round(Math.min(19 * scale, 0.065 * w)), wide = w - pad * 2;
  const type = (weight, px) => weight + ' ' + Math.round(px * scale) + 'px ' + family;
  const body = type(560, 18), small = type(650, 13), hint = type(510, ease().typeface === 'easy' ? 14 : 12.5);
  const leading = Math.ceil(25 * scale), top = Math.round(49 * scale), rowH = Math.round(29 * scale);
  c.font = body;
  const words = lines(c, s.text, wide);
  const bottom = top + words.length * leading + 13 * scale;
  c.font = hint;
  const hints = [], parts = saved ? [] : held(s) ? caps : [];
  if (parts.length) {
    let run = [], used = 0;
    for (const [, key, label] of parts) {
      const cap = Math.ceil((key === 'Esc' ? 30 : 21) * scale);
      const width = cap + Math.round(5 * scale) + c.measureText(label).width;
      if (used && used + width > wide) { hints.push(run); run = []; used = 0; }
      run.push({ key, cap, label, width });
      used += width + Math.round(9 * scale);
    }
    hints.push(run);
  } else if (!saved) hints.push(...lines(c, say, wide));
  const h = Math.ceil(bottom + (hints.length ? 16 * scale + hints.length * rowH : 0));
  // A 200% instruction can be taller than a small display. Use the largest
  // size that fits the complete sentence and its controls. Never truncate it.
  if (scale > 1 && h > room.h - 32) return measure(c, s, room, saved, Math.max(1, scale - .125));
  return { w, h, pad, wide, top, bottom, leading, body, small, hint, words, hints, rowH, scale, palette, high };
}
function paint(c, s, room, saved = false) {
  const r = shapes(c, s, room);
  const key = [room.w, room.h, s.text, held(s), document.documentElement.dataset.look, document.documentElement.style.getPropertyValue('--bob')].join('|');
  if (!saved && layout?.key !== key) layout = { key, ...measure(c, s, room, false) };
  const { w, h, pad, wide, top, bottom, leading, body, small, hint, words, hints, rowH, scale: k, palette: p, high } =
    saved ? measure(c, s, room, true) : layout;
  const along = cardBeside(r, { w, h }, { ...room, ...(saved && { bar: 0 }) });
  c.save();
  c.translate(Math.round(along.x), Math.max(8, Math.min(Math.round(along.y), room.h - h - 8)));
  if (!high) {
    c.shadowColor = 'rgba(4,8,16,.32)';
    c.shadowBlur = 18;
    c.shadowOffsetY = 6;
  }
  const radius = 18 * k;
  rounded(c, 0, 0, w, h, radius, p.face);
  c.shadowColor = 'transparent';
  rounded(c, 0, 0, w, h, radius, '', high ? p.text : p.rim, high ? 2 : 1);
  // A small lamp identifies an explanation. The heading also gives progress
  // in words, independently of the colored step indicators on the right.
  const cy = 26 * k, badgeW = 25 * k;
  rounded(c, pad, cy - badgeW / 2, badgeW, badgeW, 8 * k, high ? p.text : p.accent);
  c.save();
  c.translate(pad + badgeW / 2, cy);
  c.scale(k, k);
  c.strokeStyle = high ? p.face : p.pop;
  c.lineWidth = 1.7;
  c.lineCap = c.lineJoin = 'round';
  lamp ||= new Path2D('M-2.5 3.5 C-2.5 1 -5.25 1 -5.25 -2 A5.25 5.25 0 0 1 5.25 -2 C5.25 1 2.5 1 2.5 3.5Z M-2 6.5 H2');
  c.stroke(lamp);
  c.restore();
  c.font = small;
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillStyle = p.text;
  const header = heading(s) + (heading(s) === 'Step' ? ' ' : ' · ') + s.n + ' of ' + s.total;
  const start = pad + badgeW + 9 * k;
  c.fillText(header, start, cy);
  const gap = 4 * k, free = w - pad - start - c.measureText(header).width - 15 * k;
  const length = Math.min(15 * k, (free - (s.total - 1) * gap) / s.total);
  if (length >= 4 && s.total > 1) for (let i = 1; i <= s.total; i++) {
    const height = (i === s.n ? 7 : 4) * k;
    rounded(c, w - pad - length - (s.total - i) * (length + gap), cy - height / 2, length, height, height / 2,
      i === s.n ? high ? p.text : p.accent : i < s.n ? p.mint : p.rim);
  }
  c.font = body;
  c.fillStyle = p.text;
  words.forEach((row, i) => c.fillText(row, pad, top + (i + .5) * leading));
  if (hints.length) {
    c.fillStyle = p.line;
    c.fillRect(pad, bottom, wide, high ? 2 : 1);
    for (const [i, row] of hints.entries()) {
      const y = bottom + (i + .5) * rowH + 8 * k;
      c.font = hint;
      c.fillStyle = p.thin;
      if (typeof row === 'string') { c.fillText(row, pad, y); continue; }
      const between = Math.min(18 * k, (wide - row.reduce((a, part) => a + part.width, 0)) / Math.max(row.length - 1, 1));
      let x = pad;
      for (const { key, cap, label, width } of row) {
        rounded(c, x, y - 10 * k, cap, 20 * k, 5 * k, p.key, high ? p.text : p.line);
        c.fillStyle = p.text;
        c.textAlign = 'center';
        c.font = small;
        c.fillText(key, x + cap / 2, y);
        c.textAlign = 'left';
        c.font = hint;
        c.fillStyle = p.thin;
        c.fillText(label, x + cap + 5 * k, y);
        x += width + between;
      }
    }
  }
  c.restore();
}

let canvas, last, remove, lamp;
function draw(spec) {
  clearTimeout(remove);
  const w = innerWidth, h = innerHeight, k = devicePixelRatio;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'here';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-live', 'polite');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
    document.body.append(canvas);
  }
  if (last?.text !== spec.text || last?.n !== spec.n || last?.mode !== spec.mode || last?.total !== spec.total || last?.label !== spec.label || held(last || {}) !== held(spec)) {
    canvas.setAttribute('aria-label', describe(spec));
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
    if (!calm() && !document.body.classList.contains('still')) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  last = spec;
}
export function clearHere(immediate = false) {
  if (!canvas || !last) return;
  last = layout = null;
  const end = () => { canvas?.remove(); canvas = null; };
  if (immediate || calm() || document.body.classList.contains('still')) return end();
  canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 65, fill: 'forwards' });
  remove = setTimeout(end, 75);
}
export function restyleHere() {
  layout = null;
  if (calm() || document.body.classList.contains('still')) canvas?.getAnimations().forEach((a) => a.cancel());
  if (last) draw(last);
}
onEase(restyleHere);
globalThis.document?.fonts?.addEventListener?.('loadingdone', () => { if (last) restyleHere(); });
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
