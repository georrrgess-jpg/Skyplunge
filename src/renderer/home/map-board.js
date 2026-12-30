// World coordinates never depend on the window, date or zoom. The canvas is a
// view of the same groups and selection as the keyboard list in map.js.
const inks = ['#76ddce', '#b7a2ff', '#ffb989', '#83c6ff', '#f196bf', '#aecf88'];
const kinds = { Note: '#64ddc4', Code: '#bca0ff', Document: '#89c1ff', Page: '#77d4ef', PDF: '#ff977f',
  Scan: '#f9ba77', Table: '#a6de7b', Chapter: '#f7c77e', Mail: '#fb94be' };
// Keep the last few characters too, so numbered versions stay distinguishable.
const short = (s, n) => s.length <= n ? s : s.slice(0, n - 7) + '…' + s.slice(-6);
function excerpt(s) {
  const lines = [];
  for (let i = 0; i < 2 && s; i++) {
    const end = s.length <= 29 ? s.length : s.lastIndexOf(' ', 29);
    const at = end > 10 ? end : 29;
    lines.push(s.slice(0, at) + (i && s.length > at ? '…' : ''));
    s = s.slice(at).trimStart();
  }
  return lines;
}
export function pigment(d, age) {
  if (!age) return kinds[d.kind] || '#aac0d0';
  const days = (Date.now() - d.time) / 86400000;
  return !d.time ? '#9299a9' : days < 30 ? '#68ecd0' : days < 365 ? '#88bfff' : '#d4a3ef';
}
export function layout(groups, dots) {
  const boxes = groups.map((g) => ({ ...g, r: Math.max(68, Math.ceil(16 * Math.sqrt(g.ids.length)) + 25) }));
  const width = Math.sqrt(boxes.reduce((sum, g) => sum + (2 * g.r + 24) ** 2, 0) * 1.75);
  const points = [], rows = [];
  let y = 0, row;
  for (const g of boxes) {
    const span = 2 * g.r + 24;
    if (!row || row.w + span > width * 1.08) {
      row = { w: 0, h: 0, groups: [] };
      rows.push(row);
    }
    g.x = row.w + span / 2;
    row.w += span;
    row.h = Math.max(row.h, span);
    row.groups.push(g);
  }
  const w = Math.max(...rows.map((r) => r.w));
  const max = Math.max(1, ...dots.map((d) => d.amount));
  for (const row of rows) {
    for (const g of row.groups) {
      g.x += (w - row.w) / 2;
      g.y = y + row.h / 2;
      g.ids.forEach((id, i) => {
        const spacing = Math.min(19, (g.r - Math.max(23, .17 * g.r)) / Math.sqrt(g.ids.length));
        const radius = g.ids.length === 1 ? 0 : Math.sqrt(i + .5) * spacing;
        const angle = i * 2.39996323 + g.id * .91;
        points[id] = { id, x: g.x + radius * Math.cos(angle), y: g.y + radius * Math.sin(angle) + 7,
          r: 3.5 + 5.2 * Math.pow(dots[id].amount / max, .35) };
      });
    }
    y += row.h;
  }
  return { points, boxes, w, h: y };
}

export function board(canvas, data, { calm, select, stage, level, hover }) {
  const ctx = canvas.getContext('2d'), { dots } = data;
  const { points, boxes, w: worldW, h: worldH } = layout(data.groups, dots);
  // Use spare width on landscape boards. Only positions and group halos
  // stretch. Labels, hit targets, rings and dot sizes stay in screen pixels.
  let stretch = 1;
  // With the high contrast colors of Windows, a canvas is left as it is painted, so it has to keep to them by itself.
  const contrast = matchMedia('(forced-colors: active)');
  let w, h, camera, animation, frame, drag, over, selected, age = false, visible, labels = [], lastLevel;
  const fit = () => {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    const add = (p, pad) => {
      l = Math.min(l, p.x - pad); t = Math.min(t, p.y - pad);
      r = Math.max(r, p.x + pad); b = Math.max(b, p.y + pad);
    };
    for (const g of boxes) add(g, g.r + 10);
    for (const p of points) add(p, 12);
    return { x: (l + r) / 2, y: (t + b) / 2, k: Math.min(1.65, (w - 24) / ((r - l) * stretch), (h - 46) / (b - t)) };
  };
  const screen = (p) => ({ x: (p.x - camera.x) * camera.k * stretch + w / 2, y: (p.y - camera.y) * camera.k + h / 2 });
  const set = () => { if (!frame) frame = requestAnimationFrame(paint); };
  const fly = (p, k) => {
    if (!camera || !p || !Number.isFinite(k) || k <= 0) return;
    const to = { x: p.x, y: p.y, k };
    animation = calm() ? null : { from: camera, to, start: performance.now() };
    if (!animation) camera = to;
    set();
  };
  const zoom = (n, target = selected) => {
    const p = n === 0 ? fit() : points[target] || camera;
    fly(p, n === 0 ? p.k : n === 1 ? 4.7 : 9.5);
  };
  const circle = (x, y, r, fill, line, width = 1) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
  };
  function paint(now) {
    frame = null;
    if (!camera || !canvas.isConnected) return;
    if (animation) {
      const { from, to, start } = animation, t = Math.max(0, Math.min(1, (now - start) / 300));
      const a = t * t * (3 - 2 * t);
      camera = { x: from.x + (to.x - from.x) * a, y: from.y + (to.y - from.y) * a, k: from.k * (to.k / from.k) ** a };
      if (t < 1 && !calm()) set();
      else { camera = to; animation = null; }
    }
    const k = camera.k, depth = k >= 7 ? 2 : k >= 2.6 ? 1 : 0;
    if (depth !== lastLevel) level(lastLevel = depth);
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    labels = [];
    const strong = contrast.matches;
    for (const g of boxes) {
      if (visible && !g.ids.some((id) => visible.has(id))) continue;
      const { x, y } = screen(g), r = g.r * k, tint = g.isolated ? '#a8bbd0' : inks[g.id % inks.length];
      if (x + r * stretch < 0 || x - r * stretch > w || y + r < 0 || y - r > h) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(stretch, 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      glow.addColorStop(0, tint + '2e'); glow.addColorStop(.77, tint + '18'); glow.addColorStop(1, tint + '03');
      circle(0, 0, r, strong ? '' : glow, strong ? 'CanvasText' : tint + '46');
      ctx.restore();
      const cy = y - r + Math.min(8, r * .13);
      if (r < 21 || cy < -12 || cy > h + 12) continue;
      ctx.font = '600 12px Onest, "Segoe UI", sans-serif';
      const label = data.groups[g.id].label;
      const text = (label.length > 25 ? label.slice(0, 23) + '…' : label) + '  ·  ' + (visible ? g.ids.filter((id) => visible.has(id)).length : g.ids.length);
      const size = Math.min(ctx.measureText(text).width + 20, Math.max(72, 2 * r * stretch + 10));
      if (!labels.some((a) => Math.abs(a.y - cy) < 25 && Math.abs(a.x - x) < (a.w + size) / 2)) labels.push({ x, y: cy, w: size, text, tint, g });
    }
    const hot = over?.point;
    if (hot && !drag) {
      const a = screen(hot);
      ctx.lineWidth = strong ? 2 : 1.4; ctx.strokeStyle = strong ? 'Highlight' : '#c0f7ffab'; ctx.beginPath();
      for (const j of dots[hot.id].links) if (!visible || visible.has(j)) {
        const b = screen(points[j]);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
    const occupied = new Set();
    for (const p of points) {
      const d = dots[p.id], { x, y } = screen(p);
      if (x < -115 || y < -55 || x > w + 115 || y > h + 18 || (visible && !visible.has(p.id))) continue;
      const r = Math.max(1.45, p.r * Math.min(k, 1.32)), tint = pigment(d, age);
      const focus = p === hot || selected === p.id;
      if (focus || d.fresh || d.staged) circle(x, y, r + (focus ? 5 : 2.4), strong ? 'Canvas' : focus ? '#ffffff25' : '', strong ? (focus ? 'Highlight' : 'CanvasText') : focus ? '#fff' : d.staged ? '#ffaf68' : '#feeb9a', focus ? (strong ? 3 : 2) : 1);
      circle(x, y, r, tint, strong && 'CanvasText');
      if (!depth) continue;
      const cell = Math.round(x / (depth === 1 ? 98 : 186)) + '/' + Math.round(y / (depth === 1 ? 50 : 66));
      if (occupied.has(cell) && !focus) continue;
      occupied.add(cell);
      const width = depth === 1 ? 84 : 174;
      ctx.font = '600 12px Onest, "Segoe UI", sans-serif'; ctx.fillStyle = strong ? 'CanvasText' : '#f6f9ff';
      ctx.fillText(short(d.title, width / 6), x, y + 23, width);
      if (depth === 2) {
        ctx.font = '12px Onest, "Segoe UI", sans-serif'; ctx.fillStyle = strong ? 'CanvasText' : '#bed1e6';
        excerpt(d.first).forEach((line, i) => ctx.fillText(line, x, y + 40 + i * 15, width));
      }
    }
    for (const a of labels) {
      ctx.fillStyle = strong ? 'Canvas' : '#111e30f5'; ctx.beginPath(); ctx.roundRect(a.x - a.w / 2, a.y - 12, a.w, 24, 12); ctx.fill();
      if (strong) { ctx.strokeStyle = 'CanvasText'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.font = '600 12px Onest, "Segoe UI", sans-serif'; ctx.fillStyle = strong ? 'CanvasText' : a.tint; ctx.fillText(a.text, a.x, a.y, a.w - 12);
    }
  }
  const size = new ResizeObserver(() => {
    const d = Math.min(devicePixelRatio || 1, 2);
    if (canvas.clientWidth <= 24 || canvas.clientHeight <= 32) return;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    stretch = boxes.length < 2 ? 1 : Math.min(1.72, Math.max(1, (w - 40) * worldH / (h * worldW)));
    if (!camera || lastLevel === 0) camera = fit();
    set();
  });
  size.observe(canvas);
  contrast.addEventListener('change', set);
  function hit(x, y) {
    const label = labels.find((a) => Math.abs(x - a.x) < a.w / 2 && Math.abs(y - a.y) < 13);
    if (label) return { group: label.g };
    let point, best = Infinity;
    for (const p of points) {
      if (visible && !visible.has(p.id)) continue;
      const s = screen(p), d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < best && d < Math.max(7, p.r * Math.min(camera.k, 1.32) + 3) ** 2) { best = d; point = p; }
    }
    return { point };
  }
  canvas.onpointerdown = (e) => {
    if (!camera || drag || e.button !== 0) return;
    animation = null;
    canvas.setPointerCapture(e.pointerId);
    drag = { pointer: e.pointerId, ...hit(e.offsetX, e.offsetY), x: e.offsetX, y: e.offsetY };
    canvas.style.cursor = 'grabbing';
  };
  canvas.onpointermove = (e) => {
    if (!camera) return;
    const x = e.offsetX, y = e.offsetY;
    if (!drag) {
      const next = hit(x, y);
      if (next.point !== over?.point || next.group !== over?.group) {
        over = next; hover(next.point?.id, data.groups[next.group?.id]?.label); set();
        canvas.style.cursor = next.point || next.group ? 'pointer' : 'grab';
      }
      return;
    }
    if (drag.pointer !== e.pointerId) return;
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 4) return;
    const dx = (x - drag.x) / (camera.k * stretch), dy = (y - drag.y) / camera.k;
    const shift = (o) => { o.x += dx; o.y += dy; };
    if (drag.point) shift(drag.point);
    else if (drag.group) { shift(drag.group); drag.group.ids.forEach((id) => shift(points[id])); }
    else { camera.x -= dx; camera.y -= dy; }
    Object.assign(drag, { x, y, moved: true });
    set();
  };
  canvas.onpointerup = (e) => {
    if (drag?.pointer !== e.pointerId) return;
    const { point, group, moved } = drag;
    drag = over = null;
    canvas.style.cursor = 'grab';
    hover(); set();
    if (point) {
      const target = boxes.find((g) => Math.hypot(g.x - point.x, g.y - point.y) <= g.r);
      if (moved) stage([point.id], target?.id ?? dots[point.id].group);
      select(point.id, !moved);
    } else if (group) {
      if (moved) stage(group.ids.filter((id) => !visible || visible.has(id)), group.id);
      else fly(group, Math.max(1.2, Math.min(5, .44 * Math.min(w / stretch, h) / group.r)));
    }
  };
  canvas.onlostpointercapture = () => { drag = null; canvas.style.cursor = 'grab'; set(); };
  canvas.onpointerleave = () => { over = null; hover(); set(); };
  canvas.onwheel = (e) => {
    if (!camera || drag || e.ctrlKey) return;
    e.preventDefault(); animation = null;
    const k = Math.min(13, Math.max(.05, camera.k * Math.exp(-e.deltaY * .002)));
    camera.x += (e.offsetX - w / 2) / stretch * (1 / camera.k - 1 / k);
    camera.y += (e.offsetY - h / 2) * (1 / camera.k - 1 / k);
    camera.k = k; set();
  };
  return {
    zoom,
    focus(id, flyTo) { selected = id; if (flyTo) zoom(2, id); else set(); },
    group(id) { const g = boxes[id]; fly(g, Math.min(5, .44 * Math.min(w / stretch, h) / g.r)); },
    update(ids, byAge) { visible = ids; age = byAge; set(); },
    close() { size.disconnect(); contrast.removeEventListener('change', set); cancelAnimationFrame(frame); },
  };
}
