// Draws a picture that was written for somebody (src/main/lab/check.js): small pictures out of the stock and a few shapes whose
// place, size, level and speed follow from the handles.
import { TAU, alpha, clamp, dice, mix, tone } from './paint.js';
import { hills, sky } from './scenery.js';
import { work } from './sum.js';

const load = (src) => new Promise((done) => { const img = new Image(); img.onload = () => done(img); img.onerror = () => done(null); img.src = src; });

/** @returns the painter of a topic, once its pictures are there */
export async function painter(topic) {
  const { out, places, pics = {} } = topic.made, images = {};
  await Promise.all(Object.entries(pics).map(async ([name, { light, dark }]) => { const [a, b] = await Promise.all([load(light), load(dark)]); images[name] = { light: a, dark: b || a }; }));
  const last = {};
  const sim = (v) => ({ at: (t) => { const env = { ...v, t }, got = {}; for (const o of out) { const n = work(o.tree, env); env[o.id] = got[o.id] = Number.isFinite(n) ? (last[o.id] = n) : last[o.id] ?? 0; } return { v, t, env, out: got }; } });
  const of = (tree, m, usual, lo = -1e6, hi = 1e6) => { if (!tree) return usual; const n = work(tree, m.env); return Number.isFinite(n) ? clamp(n, lo, hi) : usual; };
  const where = (it, m) => [of(it.x, m, 50, 2, 98) * 16, of(it.y, m, 50, 3, 97) * 9], sizeOf = (it, m) => [of(it.w, m, 16, 2, 110) * 9, of(it.h, m, 16, 2, 96) * 9];
  const byId = new Map(places.flatMap((p) => p.items.map((it) => [it.id, it])));

  const SHAPE = {
    pic(k, m, s, it, x, y, w) {
      const img = images[it.pic]?.[k.dark ? 'dark' : 'light'], size = w * 1.16, turn = (of(it.turn, m, 0) * Math.PI) / 180 + (it.speed && !s.calm ? s.clock * of(it.speed, m, 0, -6, 6) : 0);
      if (!img) return void k.ball(x, y, w / 2, k.hue(it.color));
      k.at(x, y, turn, () => k.g.drawImage(img, -size / 2, -size / 2, size, size));
    },
    ball(k, m, s, it, x, y, w) { k.shadow(x, y + w * 0.5, w * 0.42, w * 0.09, 0.3); k.ball(x, y, w / 2, k.hue(it.color)); },
    box(k, m, s, it, x, y, w, h) { k.at(x, y, (of(it.turn, m, 0) * Math.PI) / 180, () => k.box(-w / 2, -h / 2, w, h, Math.min(14, w / 6, h / 6), k.hue(it.color), { lift: 8 })); },
    bar(k, m, s, it, x, y, w, h) {
      const full = clamp(of(it.level, m, 0.5)) * h, bottom = y + h / 2;
      k.rect(x - w / 2, y - h / 2, w, h, 12).fill(alpha(k.c.ink, 0.07)).line(alpha(k.c.ink, 0.25), -1.2);
      if (full > 1) k.rod(x - w / 2, bottom - full, w, full, k.hue(it.color), { lie: false, r: Math.min(12, full / 2) });
    },
    liquid(k, m, s, it, x, y, w, h) {
      const full = clamp(of(it.level, m, 0.5)) * (h - 10), top = y + h / 2 - full - 5, col = k.hue(it.color || 'water'), sway = s.calm ? 0 : Math.sin(s.clock * 1.6) * 3;
      if (full > 1) { k.way([[x - w / 2 + 5, top + sway], [x, top], [x + w / 2 - 5, top - sway], [x + w / 2 - 5, y + h / 2 - 5], [x - w / 2 + 5, y + h / 2 - 5]], true).solid(col, [x - w / 2, top, w, full], { up: 0.24, down: 0.2, edge: 0 }); for (let i = 0; i < 6 && full > 40; i++) { const q = (s.clock * 0.16 + dice(i)) % 1; k.disc(x + (dice(i + 5) - 0.5) * w * 0.8, y + h / 2 - 10 - q * (full - 20), 4).line(alpha('#ffffff', 0.5), -1.2); } }
      k.way([[x - w / 2, y - h / 2], [x - w / 2, y + h / 2], [x + w / 2, y + h / 2], [x + w / 2, y - h / 2]]).line(alpha(k.c.steel, 0.95), 9).line(alpha('#ffffff', 0.4), 2);
    },
    pipe(k, m, s, it, x, y, w) {
      const to = byId.get(it.to); if (!to) return;
      const [a, b] = where(to, m), wide = clamp(w * 0.16, 7, 34), pts = Math.abs(a - x) < 60 || Math.abs(b - y) < 60 ? [[x, y], [a, b]] : [[x, y], [(x + a) / 2, y], [(x + a) / 2, b], [a, b]], v = of(it.speed, m, 1, -4, 4);
      k.way(pts).line(tone(k.hue(it.color || 'steel'), -0.4), wide + 5).line(tone(k.hue(it.color || 'steel'), k.dark ? -0.15 : 0.25), wide);
      k.run(pts, Math.max(3, Math.round(Math.hypot(a - x, b - y) / 70)), s.calm ? 0.2 : s.clock * v * 0.14, (p, q) => k.disc(p, q, wide * 0.3).fill(k.dark ? '#fff4d6' : '#ffffff'));
    },
    arrow(k, m, s, it, x, y, w) { const dx = of(it.dx, m, 0, -70, 70) * 16, dy = of(it.dy, m, 0, -70, 70) * 9; if (Math.hypot(dx, dy) > 4) k.arrow(x, y, dx, dy, k.hue(it.color || 'gold'), { w: clamp(w * 0.05, 5, 11) }); },
    gas(k, m, s, it, x, y, w, h) {
      const n = Math.round(of(it.count, m, 24, 0, 90)), v = of(it.speed, m, 1, 0, 4), hot = clamp(v / 3), wave = (p) => { const q = ((p % 2) + 2) % 2; return q > 1 ? 2 - q : q; };
      k.rect(x - w / 2, y - h / 2, w, h, 12).fill(alpha(k.c.ink, 0.05)).line(alpha(k.c.steel, 0.9), 5);
      const go = (it.gone = (it.gone || 0) + (s.calm || it.was === undefined ? 0 : clamp(s.clock - it.was, 0, 0.1)) * v); it.was = s.clock;
      for (let i = 0; i < n; i++) k.ball(x + (wave(dice(i) * 2 + go * (0.12 + 0.2 * dice(i + 9))) - 0.5) * (w - 30), y + (wave(dice(i + 70) * 2 + go * (0.13 + 0.2 * dice(i + 31))) - 0.5) * (h - 30), 9, it.color ? k.hue(it.color) : mix(k.c.blue, k.c.coral, hot), { edge: 0.2 });
    },
    wave(k, m, s, it, x, y, w, h) { const amp = clamp(of(it.level, m, 0.6), 0, 1) * h * 0.5, n = of(it.count, m, 3, 0.2, 40), v = of(it.speed, m, 1, -4, 4), pts = Array.from({ length: 121 }, (_, i) => [x - w / 2 + (i / 120) * w, y - Math.sin((i / 120) * n * TAU - (s.calm ? 0 : s.clock * v * 3)) * amp]); k.way([[x - w / 2, y], [x + w / 2, y]]).line(alpha(k.c.ink, 0.25), -1.2); k.way(pts).line(k.hue(it.color || 'blue'), 7); },
    spring(k, m, s, it, x, y, w, h) { const n = 9; k.way([[x, y - h / 2], ...Array.from({ length: n * 2 }, (_, i) => [x + (i % 2 ? 1 : -1) * w * 0.3, y - h / 2 + ((i + 1) / (n * 2 + 1)) * h]), [x, y + h / 2]]).line(tone(k.hue(it.color || 'steel'), -0.4), 10).line(k.hue(it.color || 'steel'), 6); },
  };
  const ROOM = {
    room: (k) => k.room(), space: (k) => { k.ground('#05070f', '#0b1024'); for (let i = 0; i < 140; i++) k.disc(-600 + dice(i) * 2800, -400 + dice(i + 300) * 1700, k.u(0.6 + dice(i + 9) ** 4 * 1.6)).fill(alpha('#ffffff', 0.25 + 0.5 * dice(i + 3))); },
    sky: (k) => sky(k, 900, { day: k.dark ? 0.08 : 1 }), water: (k) => k.ground(...(k.dark ? ['#0d2c4c', '#071528'] : ['#bfe4f7', '#7fc0e4'])),
    ground: (k) => { sky(k, 640, { day: k.dark ? 0.08 : 1 }); hills(k, 650, 110, 4, k.dark ? '#1c2f3c' : '#b5d3b4'); k.rect(k.view.x0 - 5, 640, k.view.x1 - k.view.x0 + 10, 900).fill(k.dark ? '#22362c' : '#93bf86'); },
  };
  const draw = (p) => (k, m, s) => {
    ROOM[p.room]?.(k);
    const order = [...p.items].sort((a, b) => (a.shape === 'pipe' ? 0 : a.shape === 'arrow' ? 2 : 1) - (b.shape === 'pipe' ? 0 : b.shape === 'arrow' ? 2 : 1));
    for (const it of order) {
      const [x, y] = where(it, m), [w, h] = sizeOf(it, m), glow = of(it.glow, m, 0, 0, 1);
      if (glow > 0.02) k.bright(() => k.glow(x, y, w * (0.7 + glow), k.hue(it.color || 'gold'), 0.8 * glow));
      SHAPE[it.shape]?.(k, m, s, it, x, y, w, h);
    }
  };
  return { sim, lives: true, cover: { t: (topic.time?.span || 0) * 0.3 }, places: Object.fromEntries(places.map((p) => [p.id, draw(p)])), follow: Object.fromEntries(places.map((p) => [p.id, Object.fromEntries(p.items.filter((x) => x.name).map((it) => [it.id, (m) => where(it, m)]))])) };
}
