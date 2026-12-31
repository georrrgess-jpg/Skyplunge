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
];
const SLICE_MS = 6; // what is on the screen must not stutter

/**
 * Before he has been spoken to, and only then: some parts take note of what they were last asked.
 * @param pause how to let others go first  @param still whether nobody types or clicks right now. While he is busy with this he is slow to see that
 *   somebody has gone to another field, and the first letters there, such as a mark of a template, would be lost on him.
 * @returns how many looks it took
 */
async function warm(talk, { said = SAID, still = () => true, pause = (ms = 4) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let from = performance.now(), looks = 0;
  const begun = () => !!(talk.request || talk.asked || talk.agent.running);
  const look = async (find) => {
    while ((talk.speaking || !still()) && !begun()) await pause(200);
    if (begun()) return;
    try {
      find();
      looks++;
    } catch {} // what goes wrong here goes wrong again when it counts, and is told then
    if (performance.now() - from > SLICE_MS) (await pause(), (from = performance.now()));
  };
  await look(() => talk.rehearse()); // what he listens and answers with; it takes its own small steps
  for (const text of said) {
    for (const skill of [...talk.skills]) await look(() => skill.match(text, { running: false, wasAsked: false, beside: () => null }));
    for (const find of [() => talk.understand(text), () => judge(text, { bob: 'awake' }), () => talk.personal(text), () => talk.knownAs(text)]) await look(find);
  }
  return looks;
}

module.exports = { warm, SAID };
