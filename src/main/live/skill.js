'use strict';
// What people say about their teams, done without the model. It gets the scoreboard while they
// are still talking. Whatever cannot be answered for certain goes on to the model.
const { understand, reply, plain, strip } = require('./ask');
const { choices } = require('./fans');
const { LEAGUES } = require('./teams');
const { RECENT_MS } = require('./scores');
const W = require('./words');

const ASK_MS = 45e3; // how long an answer to his question is one
const SLOW_MS = 120; // before that, "Checking the score" would only flash up
const LIMIT_MS = 3500; // for all of it
const DUE_MS = 16 * W.HOUR; // a game this near can go on the screen before it starts
const HINT = /\b(?:score|scores|game|games|match|play|playing|plays|win|won|winning|did|lose|lost|record|standings|doing|results?)\b/;
const AHEAD = /^(?:when|what time|what day|who do|how did|did)\b|\b(?:next|record|standings)\b/;
const and = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

class ScoreSkill {
  /**
   * @param deps { scores, fans, feed, watch, now,
   *   request() the number of the request being handled, own() false when the words may be Bob's own,
   *   busy() says that he is looking, chatted() when he last answered something from the model,
   *   changed() something of the user's has been kept or taken out, pinnable() whether there are cards for the screen }
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, request: () => 0, own: () => true, busy() {}, chatted: () => 0, changed() {}, pinnable: () => false }, deps);
    this.order = 48;
    this.asked = null; // { ask, which, at, request } his question that waits for its answer
    this.shy = false; // he has asked for their team and they did not say, so he does not go on about it
  }

  /** For session.use(). Without `spoken` in it the sentence is still being said. */
  match(text, about = {}) {
    const whole = 'spoken' in about, open = this.asked && this.now() - this.asked.at < ASK_MS && this.request() - this.asked.request <= 1 ? this.asked : null;
    if (open) {
      const run = this.replied(text, open);
      if (run) return { care: 'soon', run };
      if (whole) this.asked = null;
    }
    if (about.wasAsked) return null; // an answer to a question of the model's
    const ask = understand(text, { now: this.now() });
    if (!ask) return void (whole || this.hint(text)) || null;
    const run = this.plan(ask, whole);
    return run && { care: 'soon', run };
  }

  /** What is to be done about it, or null. */
  plan(ask, whole = true) {
    const { act } = ask, known = this.fans.list();
    if (act === 'fan') return this.own() && choices(ask).every((c) => c.options.length) ? async () => this.keep(ask) : null;
    if (act === 'unfan') {
      const gone = this.which(ask);
      return this.own() && (gone.length || !ask.teams.length) ? async () => this.lose(gone) : null;
    }
    if (act === 'whose') return known.length ? async () => ({ answer: `Your ${known.length > 1 ? 'teams are' : 'team is'} ${and(known.map((f) => f.options[0].team.name))}.` }) : null;
    if (act === 'unpin') return this.watch.on ? async () => (this.watch.stop(), { answer: 'Okay, no more of that game.' }) : null;

    // "They" and "it" are about what he has just spoken of, unless there was talk of something else since.
    const last = this.scores.lately(), stale = this.chatted() > (last?.at || 0);
    if (act === 'pin' || act === 'watch') {
      if (ask.it && (!last || stale)) return null;
      return async () => this.follow(ask);
    }
    if (act === 'also') {
      if (!last?.ask || stale) return null;
      ask = { ...last.ask, teams: ask.teams, who: ask.who, sports: ask.sports, leagues: ask.leagues, women: ask.women, when: ask.when || last.ask.when, bare: false };
    }
    if (ask.who === 'they' && ((stale && this.now() - this.chatted() < RECENT_MS) || (!last && !known.length))) return null;
    if (ask.bare && stale && last && !known.length) return null;
    if (ask.bare && !last && !known.length) {
      // Whose game? Only plain words are worth the question, and only once.
      if (this.shy || !ask.plainly || ask.when) return null;
    }
    if (ask.who === 'mine' && !known.length && (this.shy || act === 'doing')) return null; // the people they work with, perhaps
    if (ask.bare && stale) ask = { ...ask, fresh: !!known.length };
    if (!whole) this.scores.find(ask).catch(() => {}); // it is here by the time the sentence is over
    return async () => this.answer(ask);
  }

  /** Half a sentence, "how did the Raptors": the boards that it is going to be about. */
  hint(text) {
    const t = plain(text);
    if (t.length > 80) return;
    const month = new Date(this.now()).getMonth() + 1, found = strip(t), alone = /^(?:the )?[TL]$/.test(found.form) && !found.teams.some((x) => x.list.every((o) => o.weak)); // "Suns" and "NBA" are how "Suns score" begins
    if (!alone && !HINT.test(t)) return;
    if (!found.teams.length) {
      if (/\bscores?\b/.test(t)) this.warm(); // of the game of theirs, most likely
      if (found.leagues.length === 1 && LEAGUES[found.leagues[0]].months.includes(month)) this.feed.board(found.leagues[0]).catch(() => {});
      return;
    }
    if (found.teams.length > 2) return;
    const leagues = new Set(choices(found).flatMap((c) => c.options.flatMap((o) => o.leagues.slice(0, o.team.college ? 2 : 1))).filter((l) => LEAGUES[l].months.includes(month)));
    if (leagues.size < 4) for (const l of leagues) this.feed.board(l).catch(() => {});
    // "When do the Suns..." takes their whole season besides.
    const only = AHEAD.test(t) && found.teams.length === 1 && choices(found)[0].options;
    if (only?.length === 1 && !only[0].team.college) for (const l of only[0].leagues) if (leagues.has(l)) this.feed.season(only[0].team, l).catch(() => {});
  }

  /** The answer, or null for the model. */
  async answer(ask) {
    const slow = setTimeout(() => this.busy(), SLOW_MS);
    let limit;
    try {
      const found = await Promise.race([this.scores.find(ask), new Promise((_, no) => (limit = setTimeout(() => no(new Error('it takes too long')), LIMIT_MS)))]);
      if (!found) return null;
      if (found.mine) return this.shy ? null : this.question(ask, 'Which team is yours?');
      if (found.which) return this.question(ask, this.scores.question(found), found.which);
      const { answer, card, game, team, league } = found;
      if (team) this.scores.recent = { team, league, game, ask, at: this.now() };
      return { answer, card, ...this.acts(game, team) };
    } catch (e) {
      console.error('Scores:', e.message);
      return null;
    } finally {
      clearTimeout(slow);
      clearTimeout(limit);
    }
  }

  /** A game that goes on can be put on the screen with one click. */
  acts(game, team) {
    if (game?.state !== 'live' || !this.pinnable() || (this.watch.on?.shown && this.watch.on.game.id === game.id)) return {};
    this.offered = { game, team };
    return { acts: [{ label: 'Keep on screen', send: 'island:pinscore', data: game.id }] };
  }

  pin(id) {
    if (this.offered?.game.id === id) this.watch.start(this.offered.game, this.offered.team, { show: true });
  }

  question(ask, answer, which = null) {
    this.asked = { ask, which, at: this.now(), request: this.request() };
    return { answer };
  }

  /** What they say after "Which team is yours?" or "The New York Giants or the San Francisco Giants?" */
  replied(text, { ask, which }) {
    const r = reply(text);
    if (!r) return null;
    const done = (fn) => async () => ((this.asked = null), fn());
    if (r.none) return done(() => ((this.shy ||= !which), { answer: which ? 'Okay.' : 'No problem. Name the team when you ask, and I’ll look.' }));
    if (which) {
      let left = which;
      if (r.nth !== undefined) left = [which.at(r.nth)].filter(Boolean);
      for (const { list } of r.teams) left = left.filter((o) => list.some((x) => x.team === o.team));
      if (r.leagues.length || r.sports.length) left = choices({ ...r, teams: [{ said: '', list: left }] })[0].options;
      if (left.length !== 1) return null;
      const teams = [{ said: '', list: [{ team: left[0].team }] }];
      return done(() => (ask.act === 'fan' ? this.keep({ ...ask, teams }) : this.does({ ...ask, teams, sports: r.sports, leagues: r.leagues })));
    }
    if (!r.teams.length || choices(r).some((c) => !c.options.length)) return null;
    return done(() => this.keep({ ...r, act: 'fan' }, ask));
  }

  async does(ask) {
    return ask.act === 'pin' || ask.act === 'watch' ? this.follow(ask) : this.answer(ask);
  }

  // --- their teams ---------------------------------------------------------------------------------
  /** @param then the question that he had to put off to learn which team is theirs */
  async keep(ask, then = null) {
    const named = choices(ask), unclear = named.find((c) => new Set(c.options.map((o) => o.team)).size > 1);
    if (unclear) return { ...this.question({ ...ask, act: 'fan', then }, this.scores.question({ which: unclear.options, said: unclear.said }), unclear.options) };
    const teams = named.map((c) => c.options[0].team);
    teams.forEach((team) => this.fans.add({ team }));
    this.changed();
    this.shy = false;
    const names = and(teams.map((t) => t.name)), next = then || ask.then;
    if (next) {
      const told = await this.does({ ...next, teams: next.act === 'score' || !next.who || next.who === 'mine' ? [{ said: '', list: [{ team: teams[0] }] }] : next.teams, bare: false });
      return told ? { ...told, answer: `Got it, ${names}. ${told.answer}` } : { answer: `Got it, ${names}. I can’t reach the scores just now, so ask me again in a moment.` };
    }
    return { answer: `Got it. ${W.cap(names)} ${teams.length > 1 || teams[0].plural ? 'are' : 'is'} your team${teams.length > 1 ? 's' : ''} from now on.` };
  }

  /** Those of theirs that "my hockey team" or "the Leafs" stands for. */
  which(ask) {
    return this.fans.list().filter((f) => {
      if (ask.teams.length) return ask.teams.some((t) => t.list.some((x) => f.options.some((o) => o.team === x.team)));
      return choices({ ...ask, teams: [{ said: '', list: f.options }] })[0].options.length > 0;
    });
  }

  lose(those) {
    if (!those.length) return { answer: 'I don’t have a team down as yours.' };
    const gone = this.fans.remove((f) => those.some((x) => x.id === f.id));
    this.changed();
    return { answer: `Okay, ${and(gone.map((t) => t.name))} ${gone.length > 1 || gone[0].plural ? 'are' : 'is'} not down as yours any more.` };
  }

  // --- a game that stays ----------------------------------------------------------------------------
  /** "Keep the score on screen", "watch the game for me", "tell me when they score" */
  async follow(ask) {
    const last = this.scores.lately(), near = (g) => g && (g.state === 'live' || (g.state === 'pre' && g.start - this.now() < DUE_MS));
    let game = !ask.teams.length && ask.who !== 'mine' && last?.game, team = last?.team, told = null;
    if (!near(game) || ask.teams.length) {
      const asked = { ...ask, act: 'score', who: ask.who === 'they' ? '' : ask.who, when: null, bare: !ask.teams.length && !ask.sports.length && !ask.leagues.length };
      let found;
      try {
        found = await this.scores.find(asked);
      } catch (e) {
        console.error('Scores:', e.message);
        return null;
      }
      if (!found) return null;
      if (found.mine) return this.shy ? null : this.question({ ...ask, who: 'mine' }, 'Which team is yours?');
      if (found.which) return this.question(ask, this.scores.question(found), found.which);
      ({ game, team } = found);
      told = found;
      this.scores.recent = { team, league: found.league, game, ask: asked, at: this.now() };
      if (!near(game)) return { answer: `${found.answer}${game?.state === 'pre' ? ' Ask me again on the day, and I’ll keep it up.' : ''}`, card: found.card };
    }
    const now = this.now(), first = game.state === 'live' ? `${W.live(game, team)}.` : `${W.coming(game, team, now)}.`;
    // Its card goes along with it, so that they can see that he is still at it, and end it by closing that.
    const goals = ask.tell === 'goals', { shown } = this.watch.start(game, team, { show: true, goals, end: !(ask.act === 'pin' && this.pinnable()) });
    const few = LEAGUES[game.league].few;
    const will = goals ? (few ? 'I’ll tell you when somebody scores, and how it ends.' : 'I’ll tell you after each part of the game, and how it ends.') : shown ? (ask.act === 'pin' ? 'I’ll keep it on your screen.' : 'I’ll keep it on your screen and tell you how it ends.') : 'I’ll tell you how it ends.';
    return { answer: `${told || ask.act === 'pin' ? `${first} ` : ''}${will}`, card: W.card(game, team, now) };
  }

  /** For the board of the morning: puts up the game that one of their teams plays today. @returns a sentence about it, or '' */
  async day() {
    const now = this.now();
    for (const { options } of this.fans.list()) {
      for (const entry of this.scores.entries(options)) {
        const game = (await this.scores.today(entry)).find((g) => g.state === 'live' || (g.state === 'pre' && W.daysTo(g.start, now) === 0));
        if (!game) continue;
        if (this.pinnable()) this.watch.start(game, entry.team, { show: true });
        return `${game.state === 'live' ? W.live(game, entry.team) : W.coming(game, entry.team, now)}.`;
      }
    }
    return '';
  }

  /** He has been woken: the scores of their teams, so that the first question is quick. */
  warm() {
    const month = new Date(this.now()).getMonth() + 1;
    const leagues = new Set(this.fans.list().flatMap((f) => f.options.flatMap((o) => o.team.leagues.filter((l) => l !== 'wcbb').slice(0, o.team.college ? 2 : 1))).filter((l) => LEAGUES[l].months.includes(month)));
    for (const l of [...leagues].slice(0, 4)) this.feed.board(l).catch(() => {});
  }
}

module.exports = { ScoreSkill };
