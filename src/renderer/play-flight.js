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
