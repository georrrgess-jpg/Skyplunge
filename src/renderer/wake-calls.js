// The ways to call him, spelled in the pieces of words that the recogniser knows
// (see wake-spotter.js). Few people say “Hey Bob” as it is in the dictionary, so
// each part has the other spellings the recogniser comes up with when it hears
// it, and what those cost: the less they look like the real thing, the more.

const P = { HE: 49, Y: 17, HI: 397, HIGH: 426, LL: 60, O: 22, OKAY: 472, YOU: 27, YOUR: 135, GAP: 20, WA: 234, KE: 214, UP: 141, WE: 41, GOT: 361, BO: 177, BU: 355, BA: 230, B: 34, U: 28, A: 25 };

/** what the setting calls it => how it may begin, and what each of these costs */
const BEFORE = {
  hey: [[[P.HE, P.Y], 0], [[P.HE], -2]],
  okay: [[[P.OKAY], -3]], // people say that all day
  hi: [[[P.HI], 0], [[P.HIGH], -1]],
  hello: [[[P.HE, P.LL, P.O], 0]],
  yo: [[[P.GAP, P.Y, P.O], -1], [[P.YOUR], -5], [[P.YOU], -5]], // “you” and “your” are in every other sentence
  wakeup: [[[P.WA, P.KE, P.UP], 0], [[P.WE, P.GOT], -3]],
  bob: [[[], -3.5]], // it fits wherever the others do, so it has to cost more than any of them
};
const NAME = [[[P.BO, P.B], 0], [[P.BU, P.B, P.B], -1], [[P.BA, P.B], -3], [[P.B, P.O, P.B], -1.5], [[P.B, P.U, P.B], -3], [[P.B, P.A, P.B], -3]];
const GLUED = P.B; // “heybob”: that only comes after another word

export const CALLS = Object.keys(BEFORE);

/**
 * All of them in one tree, so that what they have in common is followed once.
 * @returns [{ after: the last two pieces, next: [[place, piece, cost]], call: whose end it is }]
 */
export function paths(calls = CALLS.slice(0, -1)) {
  const tree = [{ after: [0, 0], next: [] }];
  for (const call of calls) {
    for (const [before, dear] of BEFORE[call]) {
      for (const [name, odd] of NAME) {
        if (!before.length && name[0] === GLUED) continue;
        let at = 0;
        [...before, ...name].forEach((piece, i) => {
          const cost = i === before.length ? dear + odd : 0, known = tree[at].next.find(([, p, c]) => p === piece && c === cost);
          if (known) return void (at = known[0]);
          tree.push({ after: [tree[at].after[1], piece], next: [] });
          tree[at].next.push([tree.length - 1, piece, cost]);
          at = tree.length - 1;
        });
        tree[at].call = call;
      }
    }
  }
  return tree;
}
