'use strict';
// The one command by which the model moves, resizes and arranges what Bob himself has put on the screen: explanations,
// pictures, holograms, cards, the task list and his window. What there is and where it stands is told in a line of its
// own, only when it may matter, see ../parts/placing.js. It is `place`, as `arrange` is for the windows of other programs, see desk.js.
const THING = '(?:explain|explanation|explainer|holograms?|3-?d|models?|diagrams?|draw(?:ing)?|pictures?|images?|cards?|widgets?|timers?|tasks?|board)';
const WHERE = '(?:move|resize|rearrange|arrange|bigger|smaller|larger|next to|beside|side by side|(?:on|to|in) the (?:left|right|middle|cent(?:er|re)|top|bottom|corner|side|other (?:screen|monitor))|(?:left|right|top|bottom) (?:half|side|corner)|out of the way|in the way|(?:second|other) (?:screen|monitor))';
const SHORT = 'Write: place NAME: right, bigger. Also: top left; left a little; 40% (of the screen); x1.5; usual size; monitor 2; next to NAME; left of NAME; away from my document; out of the way; front; back (where it was); swap with NAME; part PART (in front, larger); scenes spread; step 3 first; place all: tidy';

const arrange = (module.exports = {
  SHORT,
  /** Words that may be about where something is or how large */
  WORDS: new RegExp(`\\b(?:move|put|drag|place|shift|slide|nudge|scoo?ch|scoot|shove|stick|overlap\\w*|on top of each other|half (?:of )?(?:the|my) (?:screen|monitor)|swap|resize|size|bigger|smaller|larger|enlarge|shrink|wider|full ?screen|rearrange|arrange|tidy|spread|stack|side by side|next to|beside|cover(?:s|ed|ing)?|block(?:s|ed|ing)?|in (?:the|my) way|out of (?:the|my) way|in front|aside|close|hide|you (?:just )?(?:made|created|put|opened)|(?:top|bottom|upper|lower) (?:left|right)|(?:left|right) (?:side|half)|corner|middle|cent(?:er|re)|(?:other|second) (?:screen|monitor)|monitor \\d|can'?t see|too (?:big|small|large))\\b`, 'i'),
  order: 44,
  when: new RegExp(`\\b${THING}\\b.{0,120}\\b${WHERE}\\b|\\b${WHERE}\\b.{0,60}\\b${THING}\\b`, 'i'),
  section: `# Arranging what you have put on their screen
Your explanations, pictures, holograms (3D models), cards, task list and window are yours to move, resize and rearrange at any time, also right after you have made them and while they play. They are not in the screenshot and never worked with the mouse.
${SHORT}
place explanation: left, 45%
place hologram: right of the explanation
Several are divided by commas. You are told where it is then: say only what was done.`,
  ops: {
    place: {
      quiet: true,
      parse(rest) {
        const m = /^\s*(?:the |your |my )?(.+?)\s*(?::|\|)\s*(.+)$/.exec(rest);
        if (!m) throw new Error(SHORT);
        return { name: m[1].replace(/^["“']|["”']$/g, ''), items: m[2].split(/\s*[,|;]\s*/).filter(Boolean).slice(0, 8) };
      },
      describe: () => 'Arranging it',
      async run(agent, { name, items }, { batch }) {
        if (!arrange.placing?.()) throw new Error('there is nothing to arrange');
        batch.notes.push(await arrange.placing().tell(name, items));
      },
    },
  },
});
