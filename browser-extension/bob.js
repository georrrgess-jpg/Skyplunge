// Bob's dot for the extension's own page. He looks as he does on the PC (src/renderer/bob.js): a small globe of dark
// glass with light in it. This copy has only the five faces that are needed here, loads nothing, and rests when nothing changes.
'use strict';

const bobDot = (() => {
  const TAU = Math.PI * 2, WHITE = [255, 255, 255];
  const [A, B, C] = [[255, 176, 32], [255, 106, 77], [255, 61, 154]]; // Sunrise
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const shade = (c, k) => c.map((v) => Math.round(v * k));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const bow = (u) => (Math.sqrt(1 - 0.84 * u * u) - 0.4) / 0.6;

  // The same numbers as his moods on the PC: asleep, ready, watching, acting, asking.
  const FACES = {
    asleep: { ew: 0.194, eh: 0.05, ey: 0.022, gap: 0.182, arc: -1, lid: 0, slant: 0, raise: 0, mw: 0.11, mc: 0.033, mo: 0, my: 0.166, smirk: 0, lean: 0.08, lit: 0.19, warm: 0, sway: 0, rest: 1, moon: 1, sweep: 0, ex: 0, ez: 0 },
    idle: { ew: 0.118, eh: 0.224, ey: -0.048, gap: 0.177, arc: 0, lid: 0, slant: 0, raise: 0, mw: 0.202, mc: 0.076, mo: 0, my: 0.148, smirk: 0.004, lean: -0.024, lit: 0.61, warm: 0, sway: 0.5, rest: 1, moon: 0, sweep: 0, ex: 0, ez: 0 },
    looking: { ew: 0.12, eh: 0.235, ey: -0.05, gap: 0.17, arc: 0, lid: 0, slant: 0, raise: 0, mw: 0.19, mc: 0.07, mo: 0, my: 0.165, smirk: 0, lean: 0, lit: 0.66, warm: 0, sway: 0, rest: 0, moon: 0, sweep: 0.35, ex: 0.4, ez: 0.3 },
    working: { ew: 0.115, eh: 0.175, ey: -0.035, gap: 0.165, arc: 0, lid: 0.12, slant: 0.09, raise: 0, mw: 0.19, mc: 0.055, mo: 0, my: 0.16, smirk: 0.014, lean: 0, lit: 0.78, warm: 0, sway: 0.4, rest: 0, moon: 0, sweep: 1, ex: 0.1, ez: 0.35 },
    asking: { ew: 0.118, eh: 0.235, ey: -0.06, gap: 0.17, arc: 0, lid: 0, slant: 0, raise: 0.26, mw: 0.05, mc: 0.006, mo: 0.055, my: 0.175, smirk: 0, lean: 0.12, lit: 0.9, warm: 0.1, sway: 0.3, rest: 0, moon: 0, sweep: 0, ex: 0, ez: 0 },
  };

  function spot(g, x, y, r, tone, alpha, core = 0.45, left = 0.38) {
    const light = g.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, css(tone, alpha));
    light.addColorStop(core, css(tone, alpha * left));
    light.addColorStop(1, css(tone, 0));
    g.fillStyle = light;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function glass(g, R, lit, p) {
    const soft = 0.4 + 0.6 * lit, heart = mix(B, C, 0.5), core = mix([22, 14, 36], shade(heart, 0.12 + 0.13 * lit), 0.56);
    const all = (style) => {
      g.fillStyle = style;
      g.fillRect(-R, -R, R * 2, R * 2);
    };
    const at = (angle, r) => [Math.cos(angle) * R * r, Math.sin(angle) * R * r];
    all(css(core));
    spot(g, ...at(2.05 + Math.sin(p) * 0.35, 0.95), R * (1 + lit * 0.38), A, soft, 0.45, 0.62);
    spot(g, ...at(0.25 + Math.sin(p * 0.8 + 1) * 0.42, 0.95), R * (0.95 + lit * 0.4), C, soft, 0.48, 0.58);
    spot(g, ...at(3.7 + Math.sin(p * 0.7 + 2) * 0.4, 1.05), R * (0.95 + lit * 0.4), B, soft, 0.48, 0.58);
    const wall = g.createRadialGradient(0, -R * 0.06, R * 0.5, 0, 0, R);
    for (const [stop, style] of [[0, css(B, 0)], [0.48, css(B, 0.19 * soft)], [0.8, css(mix(B, A, 0.25), 0.74 * soft)],
      [0.94, css(mix(A, WHITE, 0.24), 0.96 * soft)], [1, css(B, 0.57)]]) wall.addColorStop(stop, style);
    all(wall);
    spot(g, 0, -R * 0.03, R * 0.93, core, 0.94, 0.63, 0.73);
    const pool = g.createLinearGradient(-R * 0.09, R * 0.52, R * 0.1, R * 0.94);
    pool.addColorStop(0, css(C, 0));
    pool.addColorStop(0.6, css(B, 0.32 * soft));
    pool.addColorStop(1, css(mix(A, WHITE, 0.31), 0.74 * soft));
    g.fillStyle = pool;
    g.beginPath();
    g.arc(0, 0, R * 0.89, 0.31, Math.PI - 0.31);
    g.bezierCurveTo(-R * 0.42, R * 0.74, R * 0.44, R * 0.65, R * 0.85, R * 0.27);
    g.fill();
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(0, 0, R - 0.5, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }

  function shine(g, R, lit, p, size) {
    g.save();
    g.beginPath();
    g.arc(0, 0, R * 0.93, 0, TAU);
    g.clip();
    const dome = g.createLinearGradient(-R * 0.07, -R * 0.95, R * 0.08, -R * 0.32);
    dome.addColorStop(0, css(mix(A, WHITE, 0.78), 0.4));
    dome.addColorStop(0.57, css(WHITE, 0.08));
    dome.addColorStop(1, css(WHITE, 0));
    g.fillStyle = dome;
    g.beginPath();
    g.ellipse(-R * 0.12, -R * 0.76, R * 0.74, R * 0.39, -0.16, 0, TAU);
    g.fill();
    if (size >= 40) {
      const glint = -2.65 + Math.sin(p) * 0.052;
      g.lineCap = 'round';
      for (const [style, width, from, to] of [[css(WHITE, 0.46 + 0.26 * lit), 0.062, glint, glint + 0.39], [css(WHITE, 0.46 + 0.26 * lit), 0.04, glint + 0.5, glint + 0.59]]) {
        g.strokeStyle = style;
        g.lineWidth = R * width;
        g.beginPath();
        g.arc(0, 0, R * 0.835, from, to);
        g.stroke();
      }
    }
    g.restore();
    const rim = g.createLinearGradient(-R * 0.62, -R * 0.78, R * 0.6, R * 0.8);
    rim.addColorStop(0, 'rgba(255,255,255,0.95)');
    rim.addColorStop(0.28, 'rgba(255,255,255,0.12)');
    rim.addColorStop(0.7, css(mix(A, WHITE, 0.5), 0.05 + 0.15 * lit));
    rim.addColorStop(1, css(mix(A, WHITE, 0.7), 0.3 + 0.6 * lit));
    g.strokeStyle = rim;
    g.lineWidth = Math.max(1, R * 0.03);
    g.beginPath();
    g.arc(0, 0, R - g.lineWidth / 2, 0, TAU);
    g.stroke();
  }

  function aura(g, S, R, lit) {
    const reach = Math.min(S / 2, R * (1.24 + lit * 0.2)), light = g.createRadialGradient(0, 0, R * 0.9, 0, 0, reach);
    light.addColorStop(0, css(B, Math.min(0.75, 0.42 * lit)));
    light.addColorStop(0.4, css(mix(B, C, 0.6), Math.min(0.4, 0.15 * lit)));
    light.addColorStop(1, css(C, 0));
    g.fillStyle = light;
    g.fillRect(-S / 2, -S / 2, S, S);
  }

  /** At work a bright stretch of light runs round the rim. */
  function sweep(g, R, p, k) {
    const s = g.createConicGradient(p * 2.6, 0, 0);
    for (const [stop, style] of [[0, css(A, 0)], [0.2, css(mix(A, WHITE, 0.55), 0.95 * k)], [0.26, css(A, 0)], [0.5, css(C, 0)], [0.72, css(mix(C, WHITE, 0.3), 0.6 * k)], [0.77, css(C, 0)]]) s.addColorStop(stop, style);
    g.strokeStyle = s;
    g.lineWidth = R * 0.145;
    g.beginPath();
    g.arc(0, 0, R * 0.92, 0, TAU);
    g.stroke();
  }

  /** A point of light in the glass, which is a moon while he sleeps. */
  function sky(g, R, f) {
    const moon = clamp(f.moon, 0, 1), star = (1 - moon) * clamp(f.rest, 0, 1), r = 0.77 - 0.11 * moon;
    g.save();
    g.scale(R, R);
    g.translate(Math.sin(0.72) * r, -Math.cos(0.72) * r);
    if (star > 0.02) {
      const s = 0.112;
      spot(g, 0, 0, s * 2.4, A, 0.48 * star);
      g.fillStyle = css(mix(A, WHITE, 0.84), star * 0.95);
      g.beginPath();
      g.moveTo(0, -s);
      for (const [dx, dy] of [[0.85, 0], [0, 1], [-0.85, 0], [0, -1]]) g.quadraticCurveTo(0, 0, dx * s, dy * s);
      g.fill();
    }
    if (moon > 0.02) {
      spot(g, 0, 0, 0.36, A, 0.57 * moon);
      g.fillStyle = css(mix(A, WHITE, 0.68), moon);
      g.beginPath();
      g.arc(0, 0, 0.18, -TAU / 4, 0, true);
      g.bezierCurveTo(0.042, 0.029, -0.029, -0.042, 0, -0.18);
      g.fill();
    }
    g.restore();
  }

  /** Fills a shape and rounds it off with a line of the same light, so that nothing on his face has a corner. */
  function shape(g, x, y, top, bottom, line) {
    g.beginPath();
    for (const [px, py] of top) g.lineTo(x + px, y + py);
    for (const [px, py] of bottom.reverse()) g.lineTo(x + px, y + py);
    g.closePath();
    g.lineWidth = line;
    g.fill();
    g.stroke();
  }
  function eye(g, x, y, w, h, { arc, lid, slant, line }) {
    const thin = Math.min(line, h), n = 16, half = (w - thin) / 2, tall = Math.max(0, h - thin) / 2, r = Math.min(half, tall);
    const bend = Math.abs(arc), rise = w * 0.32 * Math.sign(arc), top = [], bottom = [];
    for (let i = 0; i <= n; i++) {
      const u = -Math.cos((i / n) * Math.PI), px = u * half, over = Math.max(0, Math.abs(px) - (half - r));
      const low = tall - r + Math.sqrt(Math.max(0, r * r - over * over));
      const high = Math.min(low, Math.max(-low, -tall + lid * h - slant * px * 1.6)), curve = rise * (0.5 - bow(u));
      top.push([px, high + (curve - high) * bend]);
      bottom.push([px, low + (curve - low) * bend]);
    }
    shape(g, x, y, top, bottom, thin);
  }
  function mouth(g, x, y, w, curve, open, line, smirk) {
    const n = 20, grin = Math.min(1, open / line), oh = open ? 0.5 * clamp(1.4 - w / (open * 2), 0, 1) : 0, top = [], bottom = [];
    for (let i = 0; i <= n; i++) {
      const u = -Math.cos((i / n) * Math.PI), k = bow(u), part = open * Math.sqrt(1 - u * u), mid = curve * (k - 0.35) - smirk * u;
      top.push([(u * w) / 2, mid - curve * k * grin * 0.6 - part * oh]);
      bottom.push([(u * w) / 2, mid + part * (1 - oh)]);
    }
    shape(g, x, y, top, bottom, line);
  }
  function face(g, R, f, lit, look, shut, size) {
    const D = R * 2, ball = R * 0.9, reach = Math.max(1, Math.hypot(look.x, look.y)), yaw = look.x * 0.36 / reach, pitch = look.y * 0.3 / reach;
    const place = (x, y) => {
      const lon = Math.asin(clamp(x / ball, -1, 1)), lat = Math.asin(clamp(y / ball, -1, 1));
      return { x: ball * Math.sin(lon + yaw), y: ball * Math.sin(lat + pitch), kx: Math.cos(lon + yaw) / Math.cos(lon), ky: Math.cos(lat + pitch) / Math.cos(lat) };
    };
    const bright = clamp(0.71 + lit * 0.64, 0, 1), ink = css(shade(mix(A, WHITE, 0.92), bright)), halo = mix(A, WHITE, 0.15);
    g.lineJoin = g.lineCap = 'round';
    for (const side of [-1, 1]) {
      const up = f.raise * (side === 1 ? 1 : -0.45), p = place(side * D * f.gap, D * (f.ey - up * 0.05)), arc = clamp(f.arc, -1, 1);
      const open = (1 - shut * 0.93 * (1 - Math.abs(arc))) * (1 + up * 0.16), w = D * f.ew * p.kx, h = D * f.eh * open * p.ky;
      spot(g, p.x, p.y, D * 0.24, halo, 0.42 * bright, 0.4, 0.42);
      const blush = clamp(Math.max(arc, f.rest), 0, 1);
      if (blush > 0.03 && size >= 36) {
        const cheek = place(side * D * (f.gap + 0.087), D * (f.ey + 0.145 - Math.abs(arc) * 0.053)), rose = mix(B, [255, 94, 118], 0.55);
        spot(g, cheek.x, cheek.y, D * 0.13, rose, 0.72 * blush);
        g.beginPath();
        g.ellipse(cheek.x, cheek.y, D * 0.049 * cheek.kx, D * 0.019, side * 0.09, 0, TAU);
        g.fillStyle = css(mix(rose, WHITE, 0.36), 0.84 * blush);
        g.fill();
      }
      g.fillStyle = g.strokeStyle = ink;
      eye(g, p.x, p.y, w, Math.max(D * 0.032, h + (D * 0.05 - h) * Math.abs(arc)), { arc, lid: f.lid, slant: f.slant * side, line: D * 0.05 });
    }
    const m = place(0, D * f.my);
    spot(g, m.x, m.y + D * f.mc * 0.4, D * 0.2, halo, 0.3 * bright, 0.4, 0.4);
    g.fillStyle = g.strokeStyle = ink;
    mouth(g, m.x, m.y, D * f.mw * m.kx, D * f.mc, D * Math.max(0, f.mo), D * 0.046, f.smirk * D);
  }

  /**
   * @param canvas square; he fills `body` of it, and the rest is room for his light
   * @returns { mood(name), look(x, y) } where x and y go from -1 to 1
   */
  return function bobDot(canvas, { size = 64, body = 0.74 } = {}) {
    const g = canvas.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    const now = { ...FACES.asleep }, gaze = { x: 0, y: 0 }, aim = { x: 0, y: 0 };
    let mood = 'asleep', phase = 0.6, before = 0, blink = 1, next = 0, waiting = 0, frame = 0;
    const fit = () => {
      const px = Math.round(size * Math.max(1, devicePixelRatio || 1));
      if (canvas.width !== px) canvas.width = canvas.height = px;
      canvas.style.width = canvas.style.height = size + 'px';
    };
    function draw() {
      fit();
      const S = canvas.width, R = (S * body) / 2, lit = clamp(now.lit, 0, 1.15), still = calm.matches;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, S, S);
      // The glass is cut out of its own picture, so the light behind him stays.
      const layer = new OffscreenCanvas(Math.ceil(R) * 2, Math.ceil(R) * 2), l = layer.getContext('2d');
      l.translate(layer.width / 2, layer.width / 2);
      glass(l, R, lit, phase * 0.4);
      g.translate(S / 2, S / 2);
      aura(g, S, R, lit);
      const breath = still || mood === 'asleep' ? 0 : Math.sin(phase * 2.2) * 0.008;
      g.scale(1 - breath * 0.6, 1 + breath);
      g.drawImage(layer, -layer.width / 2, -layer.width / 2);
      if (now.rest > 0.02 && size >= 40) sky(g, R, now);
      if (now.sweep > 0.02) sweep(g, R, phase, now.sweep);
      g.save();
      g.beginPath();
      g.arc(0, 0, R * 0.985, 0, TAU);
      g.clip();
      g.rotate(now.lean + (still ? 0 : Math.sin(phase * 1.3) * 0.02 * now.sway));
      face(g, R, now, lit, gaze, mood === 'asleep' ? 0 : Math.sin(Math.min(1, blink) * Math.PI), size);
      g.restore();
      shine(g, R, lit, phase, size);
    }
    function settled(k) {
      const to = FACES[mood];
      let far = 0;
      for (const key of Object.keys(to)) {
        now[key] += (to[key] - now[key]) * k;
        far = Math.max(far, Math.abs(to[key] - now[key]));
      }
      const wish = { x: clamp(aim.x + to.ex, -1, 1), y: clamp(aim.y + to.ez, -1, 1) };
      for (const axis of ['x', 'y']) {
        gaze[axis] += (wish[axis] - gaze[axis]) * k;
        far = Math.max(far, Math.abs(wish[axis] - gaze[axis]));
      }
      return far < 0.004;
    }
    function step(t) {
      frame = 0;
      const dt = Math.min(0.05, (t - before) / 1000 || 0.016), busy = mood === 'working' || mood === 'looking';
      before = t;
      phase += dt * (busy ? 1.15 : 0.5);
      if (blink < 1) blink += dt * 6;
      const done = settled(1 - Math.exp(-dt * 9));
      draw();
      if (!done || blink < 1 || busy) wake();
      else rest();
    }
    function wake() {
      if (!frame) frame = requestAnimationFrame(step);
    }
    /** Between moves he only blinks now and then. */
    function rest() {
      clearTimeout(waiting);
      if (mood === 'asleep' || calm.matches) return;
      next = 2600 + Math.random() * 3600;
      waiting = setTimeout(() => {
        blink = 0;
        before = performance.now();
        wake();
      }, next);
    }
    function change() {
      clearTimeout(waiting);
      before = performance.now();
      if (calm.matches) {
        blink = 1;
        settled(1);
        draw();
      } else wake();
    }
    calm.addEventListener?.('change', change);
    settled(1);
    draw();
    return {
      mood(name) {
        if (!FACES[name] || name === mood) return;
        mood = name;
        canvas.dataset.mood = name;
        change();
      },
      look(x, y) {
        if (calm.matches || mood === 'asleep') return;
        aim.x = clamp(x, -1, 1);
        aim.y = clamp(y, -1, 1);
        change();
      },
    };
  };
})();
