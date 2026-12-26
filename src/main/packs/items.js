'use strict';
// The list of a job that wants something done with each of many things. The model writes down what there is, and Bob
// counts: see ../long/tally.js. `each` ticks them off by itself, see repeat.js.
const { Tally, spread } = require('../long/tally');

const names = (rest) => rest.split('|').map((x) => x.trim()).filter(Boolean);
const tallyOf = (agent) => {
  if (!agent.ledger.tally) throw new Error('there is no list yet; write it down with `items A | B | C`');
  return agent.ledger.tally;
};
const find = (tally, name) => {
  const item = tally.find(name);
  if (!item) throw new Error(`“${name.slice(0, 60)}” is not on the list, or fits several; use its whole name. ${tally.line()}`);
  return item;
};

module.exports = {
  order: 21,
  when: /\b(?:all|each|every|remaining|rest of|one by one|go through)\b.{0,40}\b(?:[a-z-]+s|people|inbox|list|folder|column|sheet)\b|\b(?:\d{2,3}|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred) (?:[a-z-]+ ){0,2}[a-z-]+s\b/i,
  section: `Many things to work off: first \`items A | B | C\` (or \`items Row 2 to 61\`; \`items + D\` adds), once you have seen what there is. I count them and tell you which are next, also on a fresh page. \`each rest\` does its lines with all that are open and ticks them; by hand, \`tick A | B\` right after the deed. What cannot be done: \`miss C: why\`. \`done\` when none is open; the sum is said for you.`,
  ops: {
    items: {
      quiet: true,
      parse: (rest) => {
        const more = /^\s*\+/.test(rest), all = names(rest.replace(/^\s*\+/, '')).flatMap(spread);
        if (!all.length) throw new Error('items needs the things of the list, separated by |');
        return { more, all };
      },
      describe: () => '',
      run: async (agent, { more, all }, { batch }) => {
        const { ledger } = agent, { tally } = ledger;
        // The same list once more, as on a fresh page: what is done of it stays done.
        const again = tally && !tally.own && tally.open.length && all.filter((n) => tally.find(n)).length > all.length / 2;
        if (tally && (more || again)) tally.add(all);
        else ledger.tally = new Tally(all);
        batch.notes.push(`On the list: ${ledger.tally.items.length}. ${ledger.tally.line()}`);
      },
    },
    tick: {
      quiet: true,
      parse: (rest) => ({ all: names(rest).flatMap(spread) }),
      describe: () => '',
      run: async (agent, { all }, { batch }) => {
        const tally = tallyOf(agent), some = all.length ? all.map((n) => find(tally, n)) : tally.open.slice(0, 1), twice = some.filter((i) => i.state === 'done');
        some.forEach((i) => tally.set(i, 'done'));
        batch.notes = batch.notes.filter((n) => n !== agent.ledger.counted);
        batch.notes.push((agent.ledger.counted = `${twice.length ? `${twice.map((i) => i.name).join(', ').slice(0, 200)}: was done before; do not do it twice. ` : ''}${tally.line()}`));
      },
    },
    miss: {
      quiet: true,
      parse: (rest) => {
        const [, name, why = ''] = /^(.+?)(?::\s+(.*))?$/.exec(rest.trim()) || [];
        if (!name) throw new Error('miss needs the thing, and why: miss b.pdf: it is locked');
        return { name, why };
      },
      describe: () => '',
      run: async (agent, { name, why }, { batch }) => {
        const tally = tallyOf(agent);
        names(name).flatMap(spread).forEach((n) => tally.set(find(tally, n), 'left', why));
        batch.notes.push(tally.line());
      },
    },
  },
};
