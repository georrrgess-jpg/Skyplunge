'use strict';
// Patterns of the kind "any number of these small words, however they are run together". The engine in JavaScript tries such
// a pattern in every possible split when the last letter does not fit: thirty letters of "mmm…x" took seconds, and all of
// Bob stood still for it. Here all splits are followed at the same time, so each letter is looked at once.

/** @param pattern a RegExp of letters, classes, groups, | ? * and +, from ^ to $. Anything else is refused: it would not mean the same here. @returns { test(text) } */
function linear(pattern) {
  const { source, flags } = pattern, lower = flags.includes('i');
  let start = null; // built when it is first needed
  return {
    test(text) {
      start ||= build(source, flags);
      let at = reach([start]);
      for (const c of String(text).split('')) {
        const letter = lower && c >= 'A' && c <= 'Z' ? c.toLowerCase() : c, next = [];
        for (const s of at) if (s.fits?.(letter)) next.push(s.to[0]);
        if (!next.length) return false;
        at = reach(next);
      }
      return [...at].some((s) => s.end);
    },
  };
}

/** Every state that is reached from these without another letter. */
function reach(from) {
  const seen = new Set(from);
  for (const s of seen) if (!s.fits) for (const to of s.to) seen.add(to);
  return seen;
}

function build(source, flags) {
  let i = 1;
  const body = source.slice(0, -1); // without the ^ in front and the $ at the end
  const no = (why) => new Error(`A linear pattern cannot have ${why}: ${source.slice(0, 60)}`);
  if (source[0] !== '^' || !source.endsWith('$') || source.endsWith('\\$') || /[^i]/.test(flags)) throw no('open ends or these flags');
  const state = (fits) => ({ fits, to: [], end: false });

  const either = () => {
    const from = state(), to = state();
    do {
      const way = row();
      from.to.push(way.from);
      way.to.to.push(to);
    } while (body[i] === '|' && ++i);
    return { from, to };
  };
  const row = () => {
    const from = state();
    let to = from;
    while (i < body.length && body[i] !== '|' && body[i] !== ')') {
      const one = often(piece());
      to.to.push(one.from);
      to = one.to;
    }
    return { from, to };
  };
  const often = (one) => {
    const sign = body[i];
    if (!/[?*+]/.test(sign || '')) return one;
    i++;
    if (/[?*+{]/.test(body[i] || '')) throw no('two signs for how often');
    const from = state(), to = state();
    from.to.push(one.from);
    one.to.to.push(to);
    if (sign !== '+') from.to.push(to);
    if (sign !== '?') to.to.push(one.from);
    return { from, to };
  };
  const piece = () => {
    if (body[i] === '(') {
      if (body.startsWith('(?:', i)) i += 3;
      else throw no('groups that are kept or look around');
      const inside = either();
      if (body[i++] !== ')') throw no('an open group');
      return inside;
    }
    let sign = body[i];
    if (sign === '[') for (i++, sign = '['; !sign.endsWith(']') || sign.endsWith('\\]'); i++) { if (i >= body.length) throw no('an open class'); sign += body[i]; }
    else if (sign === '\\') { sign += body[i + 1]; i += 2; if (/\\[\dbBkpPcux]/.test(sign)) throw no(sign); }
    else if (/[.^${}]/.test(sign)) throw no(sign);
    else i++;
    const from = state(), to = state(), re = sign.length > 1 && new RegExp(`^${sign}$`, flags);
    from.fits = re ? (c) => re.test(c) : ((want) => (c) => c === want)(flags ? sign.toLowerCase() : sign);
    from.to.push(to);
    return { from, to };
  };

  const all = either();
  if (i < body.length) throw no('a group that was never opened');
  all.to.end = true;
  return all.from;
}

module.exports = { linear };
