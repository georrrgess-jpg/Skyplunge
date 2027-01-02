'use strict';
// The first sentence after the start took two seconds to understand: hundreds of long expressions are only made ready when
// they are first used. So every part gets a few ordinary sentences to look at while nobody speaks, a little at a time.
// Only `match` is asked, as for any guess at what was meant, and nothing that is found is done.
const { judge } = require('../addressed');

// One wish at a time first: two in one sentence ask all the parts about each half at once, which takes long as long as they are cold.
const SAID = [
  'Make the title bigger.', 'Open the letter to Ana.', 'What do you think of the sea?', 'Can you find the photos from last summer?', 'Set a timer for ten minutes.',
  'Write an email to my boss that I’ll be late.', 'No, the other one, a bit more to the left.', 'Make a short film with music about our trip.', 'How much is 20 percent of 80?',
  'Open the letter to Ana and make the title bigger.',
  // Last, as it is long: several wishes in one breath are read by far more than any one of them, and the first such sentence waited twice as long as the next.
  'Make a poster for the fair, then a video about bees with music, find out what a train to Rome costs, and remind me on Friday to send both.',
];
const SLICE_MS = 6; // what is on the screen must not stutter
const GAP_MS = 150; // since the last key: the next one is not due this very moment
const DUE_MS = 2000; // a program that never answers does not keep him from it either
const AT_MOST_MS = 160; // somebody who types without a break does not keep him from it, it only takes longer

/**
 * Before they have asked him for something, and only then: some parts take note of what they were last asked.
 * @param pause how to let others go first  @param still whether no key is due right now. While he is busy with this he is slow to see that
 *   somebody has gone to another field, and the first letters there, such as a mark of a template, would be lost on him.
 * @param due whether just that is being found out. It takes half a dozen short steps, and with his sentences between them more than a second
 * @returns how many looks it took
 */
async function warm(talk, { said = SAID, still = () => true, due = () => false, pause = (ms = 4) => new Promise((r) => setTimeout(r, ms)), clock = () => performance.now() } = {}) {
  let from = 0, looks = 0;
  const begun = () => !!(talk.request || talk.asked || talk.agent.running);
  // While they speak he goes on: that is when it helps most. While he waits for the rest of it he does not.
  const look = async (find) => {
    if (talk.held || clock() - from > SLICE_MS) {
      await pause();
      for (let ms = 0; !begun() && (talk.held || (due() && ms < DUE_MS) || (!still() && ms < AT_MOST_MS)); ms += 20) await pause(20);
      from = clock();
    }
    if (begun()) return;
    try {
      find();
      looks++;
    } catch {} // what goes wrong here goes wrong again when it counts, and is told then
  };
  await look(() => talk.rehearse()); // what he listens and answers with; it takes its own small steps
  for (const text of said) {
    for (const skill of [...talk.skills]) await look(() => skill.match(text, { running: false, wasAsked: false, beside: () => null }));
    for (const find of [() => talk.understand(text), () => judge(text, { bob: 'awake' }), () => talk.personal(text), () => talk.knownAs(text)]) await look(find);
  }
  return looks;
}

/** Whether no key is due, from when Windows has last heard one. A pointer that moves is no key, and takes nothing amiss. */
function betweenKeys(raw, fallback = () => true) {
  let was = null;
  return () => {
    try {
      const at = raw.cursor(), moved = !was || at.x !== was.x || at.y !== was.y;
      was = at;
      return moved || raw.inputAge(raw.inputStamp()) >= GAP_MS;
    } catch {
      return fallback();
    }
  };
}

module.exports = { warm, betweenKeys, SAID };
