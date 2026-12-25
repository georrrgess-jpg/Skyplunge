'use strict';
// How well "highlight and ask" does: node test/text-bench.js [understand] [keep] [speed] [aloud]
// `understand`: the sentences of corpus/text-bench.json, written down before the rules that take them.
const { understand, followUp, onReading } = require('../src/main/text/wishes');
const bench = require('./corpus/text-bench.json');

const parts = {
  understand() {
    const kind = (x) => x?.do ?? null;
    const say = (name, all, got) => {
      const wrong = all.filter(([s, want]) => (got(s) ?? null) !== want);
      const yes = all.filter(([, want]) => want && want !== 'none'), no = all.filter(([, want]) => !want || want === 'none');
      const of = (list) => `${list.filter((x) => !wrong.includes(x)).length} of ${list.length}`;
      console.log(`${name}: understood ${of(yes)}; left alone what is meant for others ${of(no)}`);
      if (process.env.WRONG) for (const [s, want] of wrong) console.log(`   ${want ?? 'nothing'}, not ${got(s) ?? 'nothing'}: ${s}`);
    };
    say('First wishes', bench.wishes, (s) => kind(understand(s)));
    say('Follow-ups', bench.follow.map(([s, w]) => [s, w]), (s) => kind(followUp(s)) ?? 'none');
    say('While he reads', bench.reading, (s) => onReading(s));
  },
};

if (require.main === module) {
  const wanted = process.argv.slice(2);
  (async () => {
    for (const [name, run] of Object.entries(parts)) if (!wanted.length || wanted.includes(name)) await run();
  })();
}
