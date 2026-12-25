'use strict';
// From a question about a game to the game, and from there to one sentence and a card.
// When it is not sure which game is meant or what became of it, it gives null, and the
// model, which can look on the web, takes over.
const { LEAGUES } = require('./teams');
const { choices } = require('./fans');
const { merge } = require('./feed');
const W = require('./words');

const NEAR = 18 * W.HOUR; // a game that began this long ago is still "the game"
const LATE_MS = 45e3; // a score older than this is given with its time
const RECENT_MS = 10 * 60e3; // how long "they" are the team he spoke of last
const cap = W.cap;
const or = (names) => (names.length < 3 ? names.join(' or ') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`);

/** The hours that "last night" or "on Sunday" stands for. */
function hours(span, now) {
  if (!span || span.season) return null;
  const at = (days, hour) => {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour).getTime();
  };
  return { from: at(span.from, span.night ? 12 : 0), to: at(span.to + 1, span.night ? 5 : 0) };
}

class Scores {
  constructor({ feed, fans, now = Date.now }) {
    Object.assign(this, { feed, fans, now });
    this.recent = null; // { team, league, game, ask, at } what he spoke of last
  }

  lately() {
    return this.recent && this.now() - this.recent.at < RECENT_MS ? this.recent : null;
  }

  // --- which team -------------------------------------------------------------------------------
  /** A team in a league that it plays in. A school has several, a club moves between them. */
  entries(options, women = false) {
    return options.flatMap(({ team, leagues }) => {
      if (!team.college) return [{ team, leagues }];
      const some = leagues.filter((l) => !!LEAGUES[l].women === women);
      return (some.length ? some : leagues).map((l) => ({ team, leagues: [l] }));
    });
  }

  boards(entry) {
    const [l] = entry.leagues, european = LEAGUES[l].sport === 'soccer' && l !== 'mls';
    return european ? [...new Set([...entry.leagues.slice(0, 1), 'ucl'])] : entry.leagues;
  }

  /** The games of a team that are on the board of today. @returns { games, failed } */
  async today(entry) {
    const all = await Promise.allSettled(this.boards(entry).map((l) => this.feed.board(l)));
    if (all.every((r) => r.status === 'rejected')) throw all[0].reason;
    return all.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((g) => W.sides(g, entry.team).mine);
  }

  /** How much is going on for a team just now: 3 plays, 2 has played today, 1 is about to, 0 nothing. */
  rank(games) {
    const now = this.now();
    if (games.some((g) => g.state === 'live')) return 3;
    if (games.some((g) => g.state === 'post' && now - g.start < NEAR)) return 2;
    return games.some((g) => g.state === 'pre' && g.start - now < NEAR) ? 1 : 0;
  }

  /**
   * Of several teams with one name the one that is meant: the user's own, the one just spoken of,
   * then the only one whose season it is, or that plays today.
   * @returns [entry]; more than one when that cannot be told
   */
  async settle(all) {
    let left = all;
    const one = () => new Set(left.map((e) => e.team)).size < 2;
    const narrow = (test) => {
      const some = left.filter(test);
      if (some.length) left = some;
    };
    if (!one()) {
      const mine = this.fans.list().flatMap((f) => (f.options.length === 1 ? [f.options[0].team] : []));
      narrow((e) => mine.includes(e.team));
    }
    if (!one()) narrow((e) => e.team === this.lately()?.team);
    const month = new Date(this.now()).getMonth() + 1;
    narrow((e) => e.leagues.some((l) => LEAGUES[l].months.includes(month)));
    if (one()) return left;
    const ranks = await Promise.all(left.map((e) => this.today(e).then((g) => this.rank(g))));
    const best = Math.max(...ranks);
    return best ? left.filter((_, i) => ranks[i] === best) : left;
  }

  // --- its games ----------------------------------------------------------------------------------
  /** @returns { entry, league, games, record, place, sure }; not `sure` when some may be missing */
  async look(entry, ask) {
    const now = this.now(), range = hours(ask.when, now);
    let games = null;
    const board = this.today(entry).then((g) => (games = g));
    const season = async () => {
      let failed = null;
      for (const l of entry.leagues) {
        try {
          const s = await this.feed.season(entry.team, l);
          if (s) return { ...s, league: l };
        } catch (e) {
          failed ||= e;
        }
      }
      throw failed || new Error(`${entry.team.full} is not in the league`);
    };
    // What goes on or has just ended stands on the board, and that is often here already.
    const least = !ask.other && !range && { score: 1, over: 1, won: 2, doing: 3, next: 3 }[ask.act];
    if (least) {
      const more = ask.act === 'score' ? null : season(); // needed as well, unless a game is on
      more?.catch(() => {});
      const got = await board.catch(() => null);
      if (got && this.rank(got) >= least) return { entry, games: got, record: '', place: '', sure: true };
    }
    const [b, s] = await Promise.allSettled([board, season()]);
    if (s.status === 'rejected') {
      if (b.status === 'rejected') throw s.reason;
      return { entry, games, record: '', place: '', sure: false };
    }
    return { entry, ...s.value, games: merge(games || [], s.value.games), sure: !s.value.half };
  }

  // --- the answer -----------------------------------------------------------------------------------
  /**
   * @returns null, { answer, card, game, team } or, when he has to ask,
   *   { which: [options], said } several teams of that name, { mine: true } he does not know their team
   */
  async find(ask) {
    if (ask.act === 'list') return this.list(ask);
    let options, said = '', other = null;
    if (ask.teams.length) {
      const [a, b] = choices(ask);
      if (!a.options.length || ask.teams.length > 2) return null;
      options = a.options;
      said = a.said;
      if (ask.teams.length === 2) {
        // "The Giants and the Cowboys" have one league in common.
        const shared = (x, list) => list.some((y) => y.team !== x.team && y.leagues.some((l) => x.leagues.includes(l) || (LEAGUES[l].sport === 'soccer' && x.team.sport === 'soccer')));
        options = a.options.filter((x) => shared(x, b.options));
        other = b.options.filter((x) => shared(x, options)).map((x) => x.team);
        if (!options.length) return null;
      }
    } else {
      const last = this.lately(), away = ask.who === 'mine' || ask.sports.length || ask.leagues.length;
      if (last && !away && !ask.fresh) options = [{ team: last.team, leagues: [last.league] }];
      else {
        const mine = this.fans.list().map((f) => choices({ ...ask, teams: [{ said: '', list: f.options.map((o) => ({ team: o.team })) }] })[0].options).filter((o) => o.length);
        if (!mine.length) return this.fans.list().length || (!ask.bare && ask.who !== 'mine') || ask.fresh ? null : { mine: true };
        return this.among(mine.slice(0, 4), ask);
      }
    }
    const left = await this.settle(this.entries(options, ask.women));
    if (new Set(left.map((e) => e.team)).size > 1) return { which: left.map((e) => ({ team: e.team, leagues: e.leagues })), said };
    return this.best(left, { ...ask, other });
  }

  /** Of several of their teams the one with something to tell. "The game" with none of them playing is another one. */
  async among(mine, ask) {
    const entries = (await Promise.all(mine.map((options) => this.settle(this.entries(options, ask.women))))).flat();
    return this.best(entries, ask);
  }

  async best(entries, ask) {
    const now = this.now(), range = hours(ask.when, now);
    const all = (await Promise.allSettled(entries.map((e) => this.look(e, ask))));
    const got = all.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (!got.length) throw all[0].reason;
    if (got.length < all.length) got.forEach((g) => (g.sure = false));
    const worth = ({ games }) => {
      const those = range ? games.filter((g) => g.start >= range.from && g.start < range.to) : games;
      const next = Math.min(...those.filter((g) => g.state === 'pre' && g.start > now).map((g) => g.start - now));
      const last = Math.min(...those.filter((g) => g.state === 'post').map((g) => now - g.start));
      if (those.some((g) => g.state === 'live')) return -1e15;
      return ask.act === 'next' ? next : ask.act === 'won' ? last : Math.min(last < NEAR ? last / 1e3 : last, next);
    };
    got.sort((a, b) => (worth(a) === worth(b) ? 0 : worth(a) - worth(b)));
    const [first] = got;
    if (ask.bare && ask.act === 'won' && !(worth(first) < 1e14)) return null; // "who won the game last night", and theirs did not play
    const told = this.tell(ask, first);
    if (!told) return null;
    told.answer += this.late(told.game);
    const league = told.game?.league && LEAGUES[told.game.league].path !== LEAGUES.ucl.path ? told.game.league : first.league || first.entry.leagues[0];
    return { ...told, team: first.entry.team, league, card: told.game ? W.card(told.game, first.entry.team, now) : undefined };
  }

  /** With the scoreboard out of reach he has only what it said before, and tells from when that is. */
  late(g) {
    return g?.asOf && g.state !== 'post' && this.now() - g.asOf > LATE_MS ? ` That was at ${W.clock(g.asOf)}. I can’t reach the scoreboard right now.` : '';
  }

  /** @returns { answer, game } or null */
  tell(ask, { entry: { team, leagues }, games: all, record, place, sure }) {
    const now = this.now(), range = hours(ask.when, now), { act } = ask;
    let games = all;
    if (ask.other) games = games.filter((g) => ask.other.some((t) => W.sides(g, t).mine));
    const inside = (g) => !range || (g.start >= range.from && g.start < range.to);
    const live = games.find((g) => g.state === 'live' && inside(g) && W.live(g, team));
    const over = games.filter((g) => g.state === 'post' && W.result(g, team, now)).sort((a, b) => b.start - a.start);
    const ahead = games.filter((g) => g.state === 'pre' && g.start > now - 3 * W.HOUR).sort((a, b) => a.start - b.start);
    const soon = ahead[0], last = over[0], off = games.find((g) => g.state === 'off' && (range ? inside(g) : Math.abs(g.start - now) < NEAR));
    const many = !team.college, are = many ? 'are' : 'is', Name = cap(team.name);
    const say = (game, ...parts) => ({ game, answer: parts.filter(Boolean).map((p) => (/[.!?]$/.test(p) ? p : `${p}.`)).join(' ') });
    const next = (g) => g && `They play ${W.sides(g, team).B} ${W.daysTo(g.start, now) > 1 ? 'next, ' : ''}${W.day(g.start, now)}${g.timeless ? '' : ` at ${W.clock(g.start)}`}`;
    const word = ask.when?.word || 'today';
    /** Once their name has been said, they are "they". */
    const then = (g) => (W.result(g, team, now) || '').replace(new RegExp(`^${Name} (?!and )`), 'They ');

    if (act === 'record' || act === 'doing') {
      const mine = last && W.sides(last, team).a, r = LEAGUES[(last || soon)?.league || leagues[0]].sport === 'soccer' ? '' : W.record(record || live?.[W.sides(live, team).a === live.home ? 'home' : 'away'].record || mine?.record || '');
      const at = place.replace(/^(\d+\w\w in) (?!the\b)/, '$1 the '), ended = !live && !soon && (!last || now - last.start > 45 * W.DAY);
      const stand = r || at ? `${Name} ${ended ? 'finished' : are} ${[r, at].filter(Boolean).join(', ')}` : '';
      if (act === 'record') return stand ? say(live || last || soon, stand) : null;
      if (live) return say(live, W.live(live, team));
      return last || stand ? say(last || soon, stand, last && now - last.start < 45 * W.DAY && (stand ? then(last) : W.result(last, team, now)), soon && W.daysTo(soon.start, now) === 0 && next(soon)) : null;
    }

    if (act === 'next') {
      const today = ask.yes && !range, there = ahead.find((g) => (today ? W.daysTo(g.start, now) === 0 : inside(g)));
      if (live) return say(live, 'They’re playing right now', W.live(live, team));
      if (range || today) {
        if (there) return say(there, `${ask.yes ? 'Yes, ' : ''}${ask.yes ? lower(W.coming(there, team, now)) : W.coming(there, team, now)}`);
        const done = over.find((g) => (today ? now - g.start < NEAR : inside(g)));
        if (done) return say(done, ask.yes ? 'They already have' : 'That one is over', W.result(done, team, now));
        if (off) return say(off, W.called(off, team, now), next(soon));
        return sure && (soon || last) ? say(soon, `No, ${team.name} ${many ? 'don’t' : 'doesn’t'} play ${word}`.replace(/^No, (.)/, (m, c) => (ask.yes ? m : c.toUpperCase())), next(soon)) : null;
      }
      if (soon && (sure || soon.start - now < NEAR)) return say(soon, off && W.called(off, team, now), W.coming(soon, team, now, { next: W.daysTo(soon.start, now) > 1, where: true }));
      return sure && last ? say(last, `I don’t see a next game for ${team.name} yet`, then(last)) : null;
    }

    const verdict = (g) => {
      const { a, b } = W.sides(g, team), o = W.outcome(g, a, b), text = W.result(g, team, now);
      return !ask.yes || !o || act !== 'won' ? text : `${(o > 0) === !ask.lose ? 'Yes' : 'No'}, ${lower(text)}`;
    };
    if (live) return say(live, act === 'won' ? 'It’s not over yet' : act === 'over' && (ask.started ? 'Yes, it’s on' : ask.still ? 'Yes, it’s still on' : 'Not yet'), W.live(live, team));
    if (act === 'won' || (range && ask.when.to < 0)) {
      const g = over.find(inside);
      if (off && (!g || g.start < off.start) && !range) return say(off, W.called(off, team, now), next(soon));
      if (g) return !sure && !range && now - g.start > NEAR ? null : say(g, verdict(g), !range && soon && W.daysTo(soon.start, now) === 0 && next(soon));
      if (off) return say(off, W.called(off, team, now));
      const there = range && ahead.find(inside);
      if (there) return say(there, 'That one hasn’t started yet', W.coming(there, team, now));
      if (!sure) return null;
      if (ask.other) return null; // when those two last met, the model may find out
      return range && last ? say(last, `${Name} didn’t play ${word}`, then(last)) : null;
    }
    // The score, of now or of the last thing there was today.
    const done = over.find((g) => (range ? inside(g) : now - g.start < NEAR)), there = ahead.find((g) => (range ? inside(g) : g.start - now < NEAR && W.daysTo(g.start, now) === 0));
    if (done) return say(done, act === 'over' && (ask.still ? 'No, it’s over' : 'Yes, it’s over'), W.result(done, team, now), there && next(there));
    if (there) return say(there, act === 'over' && ask.started ? 'Not yet' : 'It hasn’t started yet', W.coming(there, team, now));
    if (off) return say(off, W.called(off, team, now), next(soon));
    if (!sure || (!last && !soon) || (range && ask.when.from > 0)) return null;
    if (ask.other) return last ? say(last, W.result(last, team, now)) : null;
    return say(last || soon, `No game ${ask.when?.word || 'today'}`, last && W.result(last, team, now), next(soon));
  }

  /** "NBA scores": what is on in a league. */
  async list(ask) {
    const league = ask.leagues[0] || { basketball: 'nba', football: 'nfl', baseball: 'mlb', hockey: 'nhl' }[ask.sports.includes('college') ? '' : ask.sports[0]];
    if (!league || ask.women) return null;
    const now = this.now(), span = ask.when && !ask.when.season ? { ...ask.when } : { from: 0, to: 0, word: 'today' }, range = hours({ ...span, night: span.night || (span.from === 0 && span.to === 0) }, now);
    const start = span.from === 0 && span.to === 0 && !span.night ? hours(span, now).from : range.from;
    const board = await this.feed.board(league, span.from || span.to ? { from: range.from, to: range.to - 1 } : {});
    // Football has its games of the week.
    const week = LEAGUES[league].weekly && !ask.when;
    if (week) span.word = 'this week';
    const name = LEAGUES[league].name, games = board.filter((g) => g.state === 'live' || week || (g.start >= start && g.start < range.to)).sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'post' ? b.start - a.start : a.start - b.start));
    const about = LEAGUES[league].sport === 'soccer' ? 'match' : 'game', s = (n) => (n === 1 ? '' : about === 'match' ? 'es' : 's');
    if (!games.length) {
      const soon = board.filter((g) => g.state === 'pre' && g.start > now).sort((a, b) => a.start - b.start)[0];
      return { answer: `No ${name} ${about}s ${span.word}.${soon && !ask.when ? ` The next one is ${versus(soon)} ${W.day(soon.start, now)}${soon.timeless ? '' : ` at ${W.clock(soon.start)}`}.` : ''}`.replace('matchs', 'matches'), card: soon && !ask.when ? W.card(soon, null, now) : undefined };
    }
    const playing = games.filter((g) => g.state === 'live'), done = games.filter((g) => g.state === 'post'), to = games.filter((g) => g.state === 'pre');
    const one = (g) => (g.state === 'live' ? W.live(g, null) : g.state === 'post' ? W.result(g, winner(g), now) : g.state === 'pre' ? `${cap(versus(g))}${g.timeless ? '' : ` at ${W.clock(g.start)}`}` : W.called(g, null, now));
    const head = playing.length ? `${cap(count(playing.length))} ${name} ${about}${s(playing.length)} ${playing.length === 1 ? 'is' : 'are'} on now` : to.length === games.length ? `${cap(count(games.length))} ${name} ${about}${s(games.length)} ${span.word}` : `${cap(count(done.length))} ${name} ${about}${s(done.length)} played ${span.word}${to.length ? `, ${count(to.length)} to come` : ''}`;
    const some = (playing.length ? playing : done.length ? done : to).slice(0, 2).map(one).filter(Boolean);
    return { answer: `${head}. ${some.join('. ')}.${this.late(playing[0])}`, card: { type: 'games', league: name, games: games.slice(0, 5).map((g) => W.card(g, null, now)), more: Math.max(0, games.length - 5) } };
  }

  /** "The New York Giants or the San Francisco Giants?" */
  question({ which, said }) {
    const teams = [...new Set(which.map((o) => o.team))];
    return teams.length > 3 ? `Which ${cap(said)} team do you mean?` : cap(`${or(teams.map((t) => (t.plural && t.sport !== 'soccer' ? `the ${t.full}` : t.full)))}?`);
  }
}

const count = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);
const ORDER = { live: 0, post: 1, pre: 2, off: 3 };
const lower = (s) => s.replace(/^The /, 'the ');
const versus = (g) => `${W.call(g.away, g.league)} at ${W.call(g.home, g.league)}`;
const winner = (g) => (W.outcome(g, g.home, g.away) < 0 ? g.away : g.home);

module.exports = { Scores, hours, NEAR, RECENT_MS };
