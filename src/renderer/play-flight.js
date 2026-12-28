// Positions are at the contact point, not the middle of the face. One finite
// arc and a damped landing, with no simulation or compositor loop at rest.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const seated = ({ x, y }) => ({ x, y, tilt: 0, squash: 0, shadow: 1 });

// Use distinct ballistic arcs between landings, with a brief squash on contact.
export function performancePath(from, to, trick) {
  const { name, left, right, bottom } = trick;
  if (name === 'bounce') {
    const mid = (left + right) / 2, far = from.x > mid ? left : right;
    const stops = [from, { x: mid, y: bottom }, { x: far, y: bottom }, to];
    const paths = stops.slice(1).map((p, i) => flight(stops[i], p, 'hop'));
    return { duration: 1830, at(ms) {
      if (ms >= 1830) return seated(to);
      const i = clamp(Math.floor(ms / 610), 0, 2);
      return paths[i].at(paths[i].duration * (ms - i * 610) / 610);
    } };
  }
  const dance = name === 'dance', duration = dance ? 1680 : 1080;
  return { duration, at(ms) {
    if (ms <= 0 || ms >= duration) return seated(to);
    const t = ms / duration, beat = t * (dance ? 4 : 1);
    const part = beat % 1, air = clamp((part - .11) / .78, 0, 1);
    const lift = 4 * air * (1 - air), direction = to.x > (left + right) / 2 ? 1 : -1;
    const height = Math.min(dance ? 42 : 168, Math.max(0, to.y - 88));
    return { x: clamp(to.x + (dance ? Math.sin(t * Math.PI * 4) * 43 : 0), left, right),
      y: to.y - lift * height,
      tilt: dance ? Math.sin(t * Math.PI * 8) * .22 : 2 * Math.PI * direction * air * air * (3 - 2 * air),
      squash: .14 * Math.sin(Math.PI * clamp((.11 - Math.min(part, 1 - part)) / .11, 0, 1)) - .08 * lift,
      shadow: 1 - lift * .92 };
  } };
}

export function flight(from, to, how) {
  const dx = to.x - from.x, dy = to.y - from.y, distance = Math.hypot(dx, dy);
  const fall = how === 'fall' && dy > 0;
  const carry = how === 'ride' || how === 'follow' || distance < 9;
  const anticipate = fall || carry ? 0 : 85, settle = carry ? 0 : fall ? 350 : 215;
  // Choose the apex, then solve for the split between ascent and descent.
  // A shelf just below the menu bar leaves almost no headroom.
  const rise = Math.max(0, Math.min(42 + distance * 0.09, 133, Math.min(from.y, to.y) - 78));
  const apex = fall ? from.y : Math.min(from.y, to.y) - rise;
  const up = Math.sqrt(from.y - apex), down = Math.sqrt(to.y - apex);
  const air = carry ? (how === 'ride' ? 115 : 170) : fall ? clamp(1000 * Math.sqrt(dy / 1900), 125, 840) : clamp((up + down) * 20 + Math.abs(dx) * 0.07, 285, 760);
  const lands = anticipate + air, duration = lands + settle;
  function at(ms) {
    if (ms >= duration) return seated(to);
    if (ms <= 0) return seated(from);
    if (ms < anticipate) return { ...seated(from), squash: 0.115 * Math.sin(Math.PI * ms / anticipate) };
    if (ms >= lands) {
      const t = (ms - lands) / settle;
      const kick = Math.sin(t * Math.PI * 4) * (1 - t) ** 2;
      const bounce = Math.max(0, -kick) * (fall ? 27 : 12);
      return { ...seated(to), y: to.y - bounce, squash: kick * (fall ? 0.26 : 0.16), shadow: 1 - bounce / 18 };
    }
    const t = (ms - anticipate) / air;
    if (carry) {
      const k = 1 - (1 - t) ** 2;
      return seated({ x: from.x + dx * k, y: from.y + dy * k });
    }
    const lift = Math.sin(t * Math.PI);
    return {
      x: from.x + dx * t, y: apex + (up - (up + down) * t) ** 2,
      tilt: (fall ? 0.19 : clamp(dx / 2000, -0.14, 0.14)) * lift,
      squash: -(fall ? 0.09 : 0.05) * lift, shadow: fall ? t ** 14 : (1 - lift) ** 5,
    };
  }
  return { duration, lands, fall, at };
}

// --- a row of steps, see src/main/play/show.js ---------------------------------------------------------------------------
const TAU = 2 * Math.PI, R = 30;
const smooth = (t) => t * t * (3 - 2 * t);
const hump = (t) => Math.sin(Math.PI * clamp(t, 0, 1));
/** What his weight does to him after he has come down, from 0 (contact) to 1 (at rest) */
const give = (t, hard) => { const kick = Math.sin(t * Math.PI * 3.4) * (1 - t) ** 2; return { squash: kick * hard, up: Math.max(0, -kick) * hard * 46 }; };

/** An arc through the air: a crouch, off, over the top, and down with all his weight. */
function arc(from, to, { ms, high = 0, turns = 0, heavy, how }) {
  const drop = how === 'fall', dx = to.x - from.x;
  const apex = drop ? from.y : Math.min(from.y, to.y) - high, up = Math.sqrt(Math.max(0, from.y - apex)), down = Math.sqrt(Math.max(0, to.y - apex));
  // As long in the air as the way up and down takes, see show.js, and the rest for the crouch and the landing
  const air = Math.min(ms * 0.85, Math.max(ms * 0.5, Math.min(1300, 20.5 * (up + down)))), crouch = drop ? 0 : (ms - air) * 0.32, settle = ms - air - crouch, lands = crouch + air;
  const way = turns * TAU * (dx < 0 ? -1 : 1), hard = heavy ? 0.3 : 0.17, lean = clamp(dx / 1500, -0.2, 0.2);
  return { ms, touch: [{ at: lands, hard: heavy ? 1 : 0.45 }], middle: !!turns, at(t) {
    if (t < crouch) return { ...seated(from), squash: 0.17 * hump(t / crouch) ** 0.8, tilt: -lean * 0.5 * hump(t / crouch) };
    if (t >= lands) {
      const { squash, up: bounce } = give((t - lands) / settle, hard);
      return { ...seated(to), y: to.y - bounce, squash, shadow: 1 - bounce / 30 };
    }
    const k = (t - crouch) / air, speed = up + down ? up - (up + down) * k : 0, y = up + down ? apex + speed ** 2 : from.y, over = smooth(clamp((k - 0.08) / 0.8, 0, 1));
    return {
      x: from.x + dx * k, y, tilt: way ? way * over : lean * Math.sin(k * Math.PI),
      squash: way ? -0.03 : -0.13 * Math.min(1, Math.abs(speed) / Math.max(8, up, down)) ** 2 * hump(k * 0.85 + 0.15), // long while he is fast, round at the top
      shadow: clamp(1 - (to.y - y) / 150, 0, 1) * (k > 0.5 || y >= from.y - 40 ? 1 : 0),
    };
  } };
}

const PATHS = {
  hop: arc, flip: arc, fall: arc,
  /** He works himself free of the bar: rocks harder and harder, stretches, draws himself together. In the bar he is as large
   * as out here, so nobody sees one window take over from the other. */
  squeeze: (from, to, { ms }) => ({ ms, touch: [], at(t) {
    const k = clamp(t / ms, 0, 1), rock = Math.sin(k * 31) * smooth(clamp(k / 0.35, 0, 1)) * (1 - smooth(clamp((k - 0.52) / 0.16, 0, 1))), pull = hump((k - 0.5) / 0.28), crouch = smooth(clamp((k - 0.78) / 0.22, 0, 1));
    return { x: to.x + rock * 7, y: to.y + pull * 9 + crouch * 3, tilt: rock * 0.24, squash: 0.05 * Math.abs(rock) - 0.2 * pull + 0.2 * crouch, scale: 0.97 + 0.03 * smooth(k), shadow: 0 };
  } }),
  /** Up and into the bar */
  leap: (from, to, { ms }) => ({ ms, touch: [], at(t) {
    const crouch = Math.min(180, ms * 0.26);
    if (t < crouch) return { ...seated(from), squash: 0.24 * hump((t / crouch) * 0.8) };
    const k = clamp((t - crouch) / (ms - crouch), 0, 1), rise = 1 - (1 - k) ** 2, up = to.y < from.y ? rise : smooth(k);
    return { x: from.x + (to.x - from.x) * smooth(k), y: from.y + (to.y - from.y) * up, tilt: clamp((to.x - from.x) / 1400, -0.25, 0.25) * hump(k), squash: -0.14 * (1 - k) + 0.08 * hump((k - 0.8) / 0.2), scale: 1 - 0.03 * k, shadow: (1 - k) ** 6 };
  } }),
  /** Leans into it, runs with small quick steps, and brakes late */
  dash: (from, to, { ms }) => ({ ms, touch: [{ at: ms * 0.84, hard: 0.8, flat: true }], at(t) {
    const k = t / ms, dx = to.x - from.x, dir = Math.sign(dx) || 1, off = 0.14;
    if (k < off) return { ...seated(from), tilt: -0.16 * dir * hump(k / off / 2), squash: 0.1 * hump(k / off) };
    const g = (k - off) / (1 - off), run = clamp(g / 0.84, 0, 1), done = g > 0.84 ? (g - 0.84) / 0.16 : 0, going = Math.min(1, run / 0.2) * (1 - done);
    return { x: from.x + dx * (0.93 * (1 - Math.cos((run * Math.PI) / 2)) + 0.07 * (1 - (1 - done) ** 2)), y: to.y - Math.abs(Math.sin(g * ms / 46)) * 5 * going, tilt: dir * (0.27 * going - 0.2 * hump(done)), squash: -0.05 * going + 0.1 * hump(done), shadow: 1 };
  } }),
  /** As a ball does. He always ends the right way up. */
  roll: (from, to, { ms }) => {
    const dx = to.x - from.x, way = (Math.round(dx / (TAU * R)) || Math.sign(dx) || 1) * TAU;
    return { ms, touch: [], middle: true, at(t) { const k = smooth(clamp(t / ms, 0, 1)); return { ...seated({ x: from.x + dx * k, y: from.y + (to.y - from.y) * k }), tilt: way * k, squash: 0.03 * hump(t / ms) }; } };
  },
  spin: (from, to, { ms, turns = 2 }) => ({ ms, touch: [{ at: ms * 0.94, hard: 0.35 }], middle: true, at(t) {
    const k = clamp(t / ms, 0, 1), lift = hump(k) ** 0.6 * 12;
    return { ...seated(to), y: to.y - lift, tilt: turns * TAU * smooth(k), squash: k < 0.1 ? 0.12 * hump(k / 0.1) : -0.05 * hump(k), shadow: 1 - lift / 30 };
  } }),
  dance: (from, to, { ms }) => {
    const beat = ms / 4;
    return { ms, touch: [1, 2, 3, 4].map((n) => ({ at: beat * n - 8, hard: 0.25 })), at(t) {
      const k = clamp(t / ms, 0, 1), part = (k * 4) % 1, side = Math.floor(k * 4) % 2 ? 1 : -1, lift = 4 * part * (1 - part), sway = Math.sin(k * Math.PI * 4);
      return { x: to.x + sway * 34, y: to.y - lift * 34, tilt: side * 0.3 * lift, squash: 0.13 * (1 - lift) ** 6 * hump(k * 4 - Math.round(k * 4) + 0.5) - 0.05 * lift, shadow: 1 - lift * 0.8 };
    } };
  },
  bow: (from, to, { ms }) => ({ ms, touch: [], at(t) { const k = clamp(t / ms, 0, 1), down = smooth(clamp(k / 0.3, 0, 1)) * (1 - smooth(clamp((k - 0.66) / 0.34, 0, 1))); return { ...seated(to), tilt: 0.52 * down, squash: 0.1 * down }; } }),
  /** From one foot to the other: how he waves, without a hand */
  sway: (from, to, { ms }) => ({ ms, touch: [], at(t) { const k = clamp(t / ms, 0, 1), s = Math.sin(k * TAU * 2.5) * hump(k) ** 0.7; return { ...seated(to), tilt: 0.24 * s, y: to.y - Math.abs(s) * 5, squash: 0.03 * s * s }; } }),
  /** Along an edge that he is behind */
  slide: (from, to, { ms, clip }) => ({ ms, touch: [], at(t) {
    const k = smooth(clamp(t / ms, 0, 1)), lean = clip?.hide === 'left' ? 0.13 : clip?.hide === 'right' ? -0.13 : 0;
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, tilt: lean * k, squash: 0, shadow: 0 };
  } }),
  stay: (from, to, { ms }) => ({ ms, touch: [], at: () => seated(to) }),
};

/**
 * The whole of what he does, from where he stands.
 * @returns { duration, at(ms): his pose, with { clip } behind an edge, marks: [{ at, kind: 'touch' | 'step', … }] in their order }
 */
export function route(from, steps) {
  const rows = [], marks = [];
  let start = 0, last = from;
  for (const step of steps) {
    const path = (PATHS[step.how] || PATHS.stay)(last, step, step), hold = step.hold || 0;
    marks.push({ at: start, kind: 'step', step });
    for (const t of path.touch) marks.push({ ...t, kind: 'touch', at: start + t.at });
    rows.push({ start, path, step, until: start + path.ms + hold });
    start += path.ms + hold;
    last = { x: step.x, y: step.y };
  }
  marks.sort((a, b) => a.at - b.at);
  return { duration: start, marks, at(ms) {
    const row = rows.find((r) => ms < r.until);
    if (!row) return { ...seated(last), ...(steps.at(-1)?.clip && { ...rows.at(-1).path.at(rows.at(-1).path.ms), clip: steps.at(-1).clip }) };
    const pose = row.path.at(Math.min(Math.max(0, ms - row.start), row.path.ms));
    return { ...pose, middle: !!row.path.middle, ...(row.step.clip && { clip: row.step.clip }) };
  } };
}

// --- in your hand, and out of it -----------------------------------------------------------------------------------------
const G = 2700, REST = 46, LONGEST = 7; // pixels a second and second, the speed at which he stays put, seconds
/**
 * He has been let go, with the speed of the hand. Walls, floor and the title bars throw him back, less each time.
 * @param room { left, right, top, bottom } @param rails [{ from, to, y }]
 */
export class Toss {
  constructor(p, v, room, rails = []) {
    Object.assign(this, { x: p.x, y: p.y, vx: clamp(v.x, -3600, 3600), vy: clamp(v.y, -3600, 3600), room, rails, tilt: p.tilt || 0, turn: 0, t: 0, over: false, squash: 0 });
    this.turn = this.vx / 260;
  }

  /** @returns how hard he has struck something in this moment, 0 to 1 */
  step(dt) {
    const { room } = this, was = this.y;
    let hit = 0;
    this.t += dt;
    this.vy += G * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= 1 - 0.25 * dt;
    if (this.x < room.left + R || this.x > room.right - R) {
      this.x = clamp(this.x, room.left + R, room.right - R);
      hit = Math.abs(this.vx) / 2400;
      this.vx *= -0.62;
      this.turn *= -0.7;
    }
    if (this.y < room.top + 2 * R && this.vy < 0) {
      this.y = room.top + 2 * R;
      hit = Math.max(hit, -this.vy / 2400);
      this.vy *= -0.4;
    }
    const rail = this.vy > 0 && this.rails.find((r) => was <= r.y + 1 && this.y >= r.y && this.x > r.from - R && this.x < r.to + R);
    const ground = rail ? rail.y : this.y >= room.bottom ? room.bottom : null;
    this.on = ground != null;
    if (this.on) {
      const speed = this.vy;
      this.y = ground;
      hit = Math.max(hit, Math.min(1, speed / 1700));
      this.vy = speed > 240 ? -speed * 0.46 : 0;
      this.vx *= this.vy ? 0.86 : Math.max(0, 1 - 3.4 * dt);
      this.turn = this.vx / R; // now he rolls
      if (!this.vy && Math.abs(this.vx) < REST) this.over = true;
    }
    this.tilt += this.turn * dt;
    this.squash = hit > 0.06 && this.on ? hit * 0.32 : this.squash * Math.max(0, 1 - 9 * dt);
    if (this.t > LONGEST) this.over = true;
    return hit;
  }
}
