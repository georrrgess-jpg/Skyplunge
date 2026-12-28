// Where the names beside a hologram stand: on which side, and how they get from one place to another without lying on each other.

/** The side of a name that comes up. What lies about in the middle goes where there are fewer. @param dx from the middle to the right */
export const sideFor = (dx, close, { left = 0, right = 0 } = {}) => (Math.abs(dx) < close && left !== right ? (left < right ? -1 : 1) : dx < 0 ? -1 : 1);

/** How much of the way is made in this picture: as fast on a slow machine as on a quick one, 0.2 at sixty pictures a second. */
export const share = (ms) => 1 - 0.8 ** (Math.max(0, Math.min(250, ms)) / (1000 / 60));

/**
 * Heights for one column, each as near to its own thing as it can be.
 * @param names from top to bottom: { want, high }  @returns the upper edge of each
 */
export function stack(names, top, foot, gap = 9) {
  const y = [];
  let from = top, end = foot;
  names.forEach((q, i) => ((y[i] = Math.max(from, q.want - q.high / 2)), (from = y[i] + q.high + gap)));
  for (let i = names.length - 1; i >= 0; i--) (y[i] = Math.min(y[i], end - names[i].high)), (end = y[i] - gap);
  return y;
}

/**
 * Names that would have to pass through another one to get to their place: these go out here and come up there.
 * @param names in their new order: { is: where it stands now or null, to }  @returns their numbers
 */
export function passing(names) {
  const out = new Set();
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = names[i], b = names[j];
      if (out.has(i) || out.has(j) || a.is === null || b.is === null || a.is <= b.is) continue;
      out.add(Math.abs(a.to - a.is) > Math.abs(b.to - b.is) ? i : j); // the one that has further to go
    }
  }
  return out;
}

/**
 * Whether a name is away just now. Always a plain yes or no: classList.toggle() flips by itself when it is given
 * undefined, and then no name ever comes up.
 * @param q shown: the model stands there; names: they want them; on: this one is picked; picked: any is; near: it stands under
 *   its thing; coming: its part is still on the way; seen: its part is in sight; close: a joint is seen from close by; touch: where its line ends
 */
export const hides = (q) => !!(!q.shown || !(q.names || q.on) || (q.picked && !q.on && !q.near) || q.coming || (!q.near && !q.on && !q.seen) || (q.close && !q.touch));

/**
 * The same thing written better gets new parts, but most of its names stand there already: those go on, so that none blinks.
 * @param now the names up to now, Map(part → sign)  @param parts the new ones  @returns the names that stay, by their new part
 */
export function staying(now, parts) {
  const stay = new Map(), left = parts.filter((x) => !x.p.quiet);
  for (const [was, sign] of now) {
    const i = left.findIndex((x) => x.p.name === was.p.name);
    if (i < 0) continue;
    const [x] = left.splice(i, 1);
    sign.missed = 0; // it stays in sight until its thing has been looked for again
    if (JSON.stringify(x.p) !== JSON.stringify(was.p)) sign.touch = sign.spot = null; // where its line ended may be nothing now
    stay.set(x, sign);
  }
  return stay;
}
