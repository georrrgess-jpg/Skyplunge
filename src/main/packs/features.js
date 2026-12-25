'use strict';
// Lets the model open Bob's own pages when the user speaks of what Bob has in words that ../features.js did not know.
const { FEATURES } = require('../features');

const PAGES = FEATURES.filter((f) => f.page);
const pack = (module.exports = {
  open: null, // (page) => the feature, from ../parts/features
  order: 64,
  when: /\b(?:your|bob'?s|its) (?:own )?(?:\w+ ){0,3}(?:features?|functions?|tools?|modes?|pages?|makers?|windows?|sections?|abilit(?:y|ies)|capabilit(?:y|ies))\b|\b(?:open|show|bring|pull|launch|start|use|go to|take me|switch to|where|find|get)\b.{0,40}\b(?:features?|study(?:ing)?|guides?|work ?sheets?|flash ?cards?|cheat ?sheets?|tutorials?|workshop|rewind|practi[cs]e|homework|quiz|exam)\b/i,
  noScreen: /\b(?:study|cheat) ?(?:guides?|sheets?)\b|\bwork ?sheets?\b/i,
  section: `# Your own window
You have a window of your own with pages. When they mean something that you have ("your study guide feature", "the worksheet tool"), it is there, not a program or a website: never look for it on the screen or the web.
\`bob open PAGE\`   PAGE: ${PAGES.map((f) => f.page).join(', ')}
study is flashcards, quizzes and exam plans; guides are study guides and cheat sheets; sheets are worksheets and practice; crew is background jobs; rules is "When this, do that". To have one made they say "make a study guide about …", "make a worksheet about …" or "make flashcards about …": tell them so, or open the page.`,
  ops: {
    bob: {
      quiet: true,
      parse(rest) {
        const m = /^open (?:the )?([a-z]+)(?: page)?$/i.exec(rest.trim()), page = m?.[1].toLowerCase();
        if (!PAGES.some((f) => f.page === page || f.key === page)) throw new Error(`write bob open PAGE, one of ${PAGES.map((f) => f.page).join(', ')}`);
        return { page };
      },
      describe: () => 'Opening it in my window',
      async run(_agent, { page }, { batch }) {
        if (!pack.open) throw new Error('that is not possible here');
        batch.notes.push(`Your own page "${pack.open(page).name}" is open in front of them.`);
      },
    },
  },
});
