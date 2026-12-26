// Positions are at the contact point, not the middle of the face. One finite
// arc and a damped landing, with no simulation or compositor loop at rest.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const seated = ({ x, y }) => ({ x, y, tilt: 0, squash: 0, shadow: 1 });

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
