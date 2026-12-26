'use strict';
// Desk and Win32 measure in real pixels. Inside the transparent window everything is
// local to ONE monitor in DIP. In particular, never scale the virtual desktop origin.
const R = 30; // visible radius, also the distance from his centre to his seat
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const same = (a, b) => a != null && b != null && String(a) === String(b);
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function stage(m, displays) {
  const d = displays.find((d) => same(m?.id, d.id));
  if (!d || !m.work || m.w <= 0 || m.h <= 0) return null;
  const { x, y, width, height } = d.bounds;
  // One pixel short, like Bob's drawing overlay, to avoid becoming a full-screen app.
  const bounds = { x, y, width, height: height - 1 };
  const kx = width / m.w, ky = height / m.h;
  const point = (p) => ({ x: Math.round((p.x - m.x) * kx), y: Math.round((p.y - m.y) * ky) });
  const a = point(m.work), b = point({ x: m.work.x + m.work.w, y: m.work.y + m.work.h });
  const left = Math.max(0, a.x), right = Math.min(width, b.x), top = Math.max(0, a.y), bottom = Math.min(bounds.height, b.y);
  if (!(right - left >= 4 * R && bottom - top >= 4 * R)) return null;
  return { id: m.id, bounds, left, right, top, bottom, point, rect: (r) => ({ ...point(r), w: Math.round(r.w * kx), h: Math.round(r.h * ky) }) };
}

function floor(s, x) {
  // Stay next to a vertical taskbar. On systems without one, sit at the bottom edge.
  const edge = s.left ? s.left + R + 8 : s.right < s.bounds.width ? s.right - R - 8 : s.left + (s.right - s.left) * 0.76;
  return { kind: 'floor', x: clamp(Math.round(x ?? edge), s.left + R + 5, s.right - R - 5), y: s.bottom };
}

/** Exposed runs of title bar. A nearer window can cover just PART of a rail,
 * or cover the spot where his head would be while leaving the rail visible. */
function platforms(s, windows) {
  const nearer = [], seats = [];
  for (const w of windows) {
    const r = s.rect(w.frame);
    if (r.x >= s.right || r.x + r.w <= s.left || r.y >= s.bottom || r.y + r.h <= s.top) continue;
    if (w.caption !== false && r.w >= 150 && r.h >= 60 && r.y >= s.top + 86 && r.y < s.bottom - 10) {
      let runs = [[Math.max(s.left, r.x) + R + 8, Math.min(s.right, r.x + r.w - Math.min(115, r.w * 0.29)) - R - 8]];
      for (const n of nearer) {
        if (n.y > r.y + 9 || n.y + n.h < r.y - 2 * R - 4) continue;
        const lo = n.x - R - 6, hi = n.x + n.w + R + 6;
        runs = runs.flatMap(([a, b]) => b <= lo || a >= hi ? [[a, b]] : [[a, lo], [hi, b]].filter(([x, y]) => y >= x));
        if (!runs.length) break;
      }
      const [a, b] = runs.sort(([a, b], [c, d]) => (d - c) - (b - a))[0] || [];
      if (b >= a) seats.push({ kind: 'title', id: w.id, x: Math.round(a + (b - a) * 0.37), y: r.y });
    }
    nearer.push(r);
  }
  return seats;
}

/** The place beside the target, keeping the target, its label and the mouse clear. */
function beside(s, p) {
  const { x, y } = s.point(p);
  return {
    kind: 'work', x: clamp(x + (x < (s.left + s.right) / 2 ? 102 : -102), s.left + 46, s.right - 46),
    y: clamp(y + (y > s.top + 145 ? -16 : 95), s.top + 88, s.bottom),
  };
}

/** A single owner decides where he sits. Only a destroyed window makes him
 * laugh. Covering, minimizing, switching monitors or hiding never does. */
class Playground {
  place({ room, windows, working, focus, closed, less, now }) {
    const prior = this.room === room && this.seat, carried = this.seat?.id;
    if (this.room !== room || this.snapshot !== windows) {
      this.room = room;
      this.snapshot = windows;
      this.rails = null;
    }
    const land = (seat, move, wait) => {
      if (wait) this.next = now + wait;
      this.seat = seat;
      return { ...seat, move: prior ? move : 'place' };
    };
    if (less) return land(prior || floor(room), 'still', 2400);
    const rails = this.rails ||= platforms(room, windows);
    if (working) {
      const active = windows.find((w) => w.front);
      const at = focus ? beside(room, focus) : rails.find((p) => same(p.id, active?.id)) || (active && beside(room, centre(active.frame)));
      if (at) return land(at, prior?.kind === 'work' ? 'follow' : 'hop', 1800);
    }
    if (!prior) {
      const held = rails.find((p) => same(p.id, carried));
      return held ? land(held, 'place', 22000) : land(floor(room), 'place', 1250);
    }
    if (prior.kind === 'title') {
      const held = rails.find((p) => same(p.id, prior.id));
      if (!held) return land(floor(room, prior.x), closed ? 'fall' : 'hop', closed ? 6200 : 1700);
      if (now < this.next) return land(held, 'ride');
    }
    if (now < this.next) return land(prior, 'still');
    const index = prior.kind === 'title' ? rails.findIndex((p) => same(p.id, prior.id)) + 1 : 0;
    if (!rails.length && prior.kind === 'floor') return land(prior, 'still');
    return land(rails[index] || floor(room), 'hop', 22000);
  }
}

function gaze(room, seat, p) {
  const at = room.point(p), dx = at.x - seat.x, dy = at.y - seat.y + R, len = Math.hypot(dx, dy, 140);
  return { x: Math.round(24 * dx / len) / 24, y: Math.round(24 * dy / len) / 24 };
}

module.exports = { R, same, centre, stage, floor, platforms, beside, Playground, gaze };
