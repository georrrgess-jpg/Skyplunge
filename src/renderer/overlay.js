const $ = (id) => document.getElementById(id);
const cursor = $('cursor'), marks = $('marks'), tags = $('tags');
const NS = 'http://www.w3.org/2000/svg';

let pos = { x: innerWidth / 2, y: innerHeight / 2 };
let anim = null;
const place = () => (cursor.style.transform = `translate(${pos.x}px, ${pos.y}px)`);
place();

// Same easing as the real pointer, so the two move as one.
bobApi.on('glide', ({ x, y, ms }) => {
  cancelAnimationFrame(anim);
  cursor.classList.add('on');
  const from = { ...pos }, t0 = performance.now();
  const step = (now) => {
    const t = ms ? Math.min(1, (now - t0) / ms) : 1;
    const e = 1 - (1 - t) ** 3;
    pos = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e };
    place();
    if (t < 1) anim = requestAnimationFrame(step);
  };
  step(t0);
});

bobApi.on('click', ({ x, y }) => {
  cursor.classList.add('press');
  setTimeout(() => cursor.classList.remove('press'), 110);
  const r = document.createElement('div');
  r.className = 'ripple';
  r.style.left = `${x}px`;
  r.style.top = `${y}px`;
  r.onanimationend = () => r.remove();
  document.body.append(r);
});

bobApi.on('working', (on) => {
  $('glow').classList.toggle('on', on);
  if (!on) cursor.classList.remove('on');
});

function stroke(d, delay = 0) {
  for (const cls of ['edge', 'ink']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('pathLength', 1);
    p.setAttribute('class', cls);
    p.style.animationDelay = `${delay}ms`;
    marks.append(p);
  }
}

// A slightly loose loop reads as drawn by hand rather than stamped.
function loop(cx, cy, rx, ry) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = -2.3 + (i / 40) * Math.PI * 2.16;
    const wob = 1 + 0.028 * Math.sin(a * 2.3) + (i / 40) * 0.05;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
  }
  return 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L');
}

function tag(text, x, y, prefer = 'below', gap = 0) {
  if (!text) return;
  const el = document.createElement('div');
  el.className = 'tag';
  el.textContent = text;
  tags.append(el);
  const { offsetWidth: w, offsetHeight: h } = el;
  let top = prefer === 'below' ? y + gap + 12 : y - gap - h - 12;
  if (top + h > innerHeight - 12) top = y - gap - h - 12;
  if (top < 76) top = y + gap + 12; // keep clear of Bob's bar
  el.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, x - w / 2))}px`;
  el.style.top = `${Math.max(12, Math.min(innerHeight - h - 12, top))}px`;
}

bobApi.on('draw', (s) => {
  if (s.op === 'circle') {
    const r = Math.max(18, s.r);
    stroke(loop(s.x, s.y, r * 1.12, r));
    tag(s.label, s.x, s.y, 'below', r);
  } else if (s.op === 'box') {
    const p = 5, x = s.x - p, y = s.y - p, w = s.w + p * 2, h = s.h + p * 2, c = Math.min(12, w / 3, h / 3);
    stroke(`M${x + c} ${y}H${x + w - c}Q${x + w} ${y} ${x + w} ${y + c}V${y + h - c}Q${x + w} ${y + h} ${x + w - c} ${y + h}H${x + c}Q${x} ${y + h} ${x} ${y + h - c}V${y + c}Q${x} ${y} ${x + c} ${y}`);
    tag(s.label, s.x + s.w / 2, s.y + s.h, 'below', p);
  } else if (s.op === 'arrow') {
    const dx = s.x2 - s.x, dy = s.y2 - s.y, len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(60, len * 0.18);
    const mx = (s.x + s.x2) / 2 - (dy / len) * bend, my = (s.y + s.y2) / 2 + (dx / len) * bend;
    stroke(`M${s.x} ${s.y}Q${mx} ${my} ${s.x2} ${s.y2}`);
    const a = Math.atan2(s.y2 - my, s.x2 - mx), head = Math.min(24, len / 3);
    const wing = (o) => `${s.x2 - Math.cos(a + o) * head} ${s.y2 - Math.sin(a + o) * head}`;
    stroke(`M${wing(0.5)}L${s.x2} ${s.y2}L${wing(-0.5)}`, 260);
    tag(s.label, s.x, s.y, dy > 0 ? 'above' : 'below');
  } else tag(s.label, s.x, s.y);
});

bobApi.on('clear', () => {
  const old = [...marks.children, ...tags.children];
  old.forEach((e) => e.classList.add('leaving'));
  setTimeout(() => old.forEach((e) => e.remove()), 220);
});

bobApi.on('settings', (s) => document.documentElement.style.setProperty('--bob', s.accent));
bobApi.send('overlay:ready');
