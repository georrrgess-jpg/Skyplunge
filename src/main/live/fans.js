'use strict';
// Which teams are the user's. They are kept as plain facts in his memory, "My favourite
// hockey team is ...", so they stand on the Memory page, where each can be changed or taken
// out, and the model knows them too when a question goes on to it. With the memory switched
// off they last until Bob is closed.
const { understand } = require('./ask');
const { LEAGUES } = require('./teams');

const sportOf = (o) => (o.team.college ? 'college' : o.team.leagues[0] === 'wnba' ? 'wnba' : o.team.sport);
const kind = { wnba: 'WNBA', college: 'college' };

/** Facts are kept in many words: "Their favourite team is ...", "Favourite team: ...", "Is a fan of ..." */
const own = (text) => String(text).replace(/[‘’]/g, "'").replace(/^(?:the user's|user's|their|your|his|her) /i, 'my ').replace(/^(?=favou?rite )/i, 'my ').replace(/^(my favou?rite (?:[\w ]+ )?team): /i, '$1 is ')
  .replace(/^(?:(?:the user|user|they|you) )?(?:is|are)? ?(?=an? (?:big |huge |lifelong )?fan )/i, "I'm ").replace(/^(?:the user|user|they|you) (support|root|cheer)s?\b/i, 'I $1');

class Fans {
  /** @param memory () => { memory, on } of ../parts/memory, or nothing */
  constructor({ memory = () => null }) {
    this.source = memory;
    this.passing = []; // facts for as long as he runs
  }

  get memory() {
    const m = this.source();
    return m?.on?.() !== false ? m?.memory : null;
  }

  facts() {
    return [...(this.memory?.items || []), ...this.passing];
  }

  /**
   * The user's teams, the newest first, one for each sport.
   * @returns [{ id, options: [{ team }] }]; more than one option when the fact fits several, "my team is the Giants"
   */
  list() {
    const all = this.facts();
    if (this.was?.all.length === all.length && this.was.all.every((f, i) => f === all[i])) return this.was.list;
    const list = [], sports = new Set();
    for (const f of [...all].reverse()) {
      if (!/\bteams?\b|\bfan\b|\b(?:support|root|cheer)\b/i.test(f.text)) continue;
      const u = understand(own(f.text));
      if (u?.act !== 'fan') continue;
      for (const { options } of choices(u)) {
        const sport = options.length === 1 ? sportOf(options[0]) : '';
        if (!options.length || (sport && sports.has(sport))) continue;
        sports.add(sport);
        list.push({ id: f.id, options });
      }
    }
    this.was = { all, list };
    return list;
  }

  /** @param option { team } */
  add(option) {
    const text = `My favourite ${kind[sportOf(option)] || option.team.sport} team is ${option.team.plural && option.team.sport !== 'soccer' ? 'the ' : ''}${option.team.full}`;
    const { memory } = this;
    if (memory) return void memory.add(text);
    this.passing = [...this.passing.filter((f) => f.sport !== sportOf(option)), { id: `p${Date.now()}`, text, sport: sportOf(option) }];
  }

  /** @returns the names of those that are gone */
  remove(which = () => true) {
    const gone = this.list().filter(which), ids = gone.map((g) => g.id);
    this.passing = this.passing.filter((f) => !ids.includes(f.id));
    if (ids.length) this.memory?.remove(ids);
    return gone.map((g) => g.options[0].team);
  }
}

/** For each name that was said, what it can stand for with the sport and the league that were said along with it. */
function choices({ teams, sports = [], leagues = [], women = false }) {
  const fits = ({ team }) => {
    const of = team.leagues.filter((l) => (!leagues.length || leagues.includes(l) || (leagues.some((x) => ['ucl', 'uel'].includes(x)) && team.sport === 'soccer')) && (!sports.length || sports.some((s) => (s === 'college' ? !!team.college : LEAGUES[l].sport === s))) && (!women || LEAGUES[l].women));
    return of.length ? { team, leagues: of } : null;
  };
  return teams.map(({ said, list }) => {
    let options = list.map((o) => ({ o, fit: fits(o) })).filter((x) => x.fit);
    // Where it is called football, a football club is meant.
    if (!options.length && sports.includes('football')) options = list.filter(({ team }) => team.sport === 'soccer').map((o) => ({ o, fit: { team: o.team, leagues: o.team.leagues } }));
    // "Arsenal" is a club first of all, whatever town or school shares the name.
    if (options.some((x) => !x.o.weak)) options = options.filter((x) => !x.o.weak);
    return { said, options: options.map((x) => x.fit) };
  });
}

module.exports = { Fans, choices, sportOf };
