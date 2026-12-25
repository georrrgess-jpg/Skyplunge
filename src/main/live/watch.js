'use strict';
// "Watch the game for me": looks at one game every half minute while it is played, keeps its
// card on the screen up to date and says what they wanted to be told. It stops with the game,
// or when they close the card. Nothing else here asks for anything by itself.
const { LEAGUES } = require('./teams');
const W = require('./words');

const LIVE_MS = 30e3;
const BEFORE_MS = 10 * 60e3; // before it starts
const LOST_MS = 45 * 60e3; // this long without an answer, and it is given up
const KEY = 'score';

class Watch {
  /**
   * @param deps { feed, now, widgets() the cards on the screen or nothing, tell({ text, card }) says it, even when he rests,
   *               wait(fn, ms) => cancel }
   */
  constructor({ feed, widgets = () => null, tell, now = Date.now, wait = (fn, ms) => ((t) => () => clearTimeout(t))(setTimeout(fn, ms)) }) {
    Object.assign(this, { feed, widgets, tell, now, wait });
    this.on = null; // { game, team, end, goals, shown }
  }

  /**
   * @param how { show: on the screen, end: say when it is over, goals: say when somebody scores }
   * @returns { shown } whether its card is on the screen
   */
  start(game, team, how) {
    const was = this.on?.game.id === game.id ? this.on : null;
    this.stop({ keep: !!was });
    this.on = { game, team, end: !!(how.end || was?.end), goals: !!(how.goals || was?.goals), shown: false, seen: this.now() };
    if (how.show || was?.shown) this.show(true);
    this.plan();
    return { shown: this.on.shown };
  }

  show(first = false, game = this.on.game) {
    const { on } = this, cards = this.widgets();
    if (!cards?.put) return;
    const { type, won, mine, ...data } = W.card(game, on.team, this.now());
    try {
      on.shown = cards.put('score', data, { key: KEY, title: data.league }) !== null || !first;
    } catch (e) {
      console.error('The score is not on the screen:', e.message);
    }
  }

  /** They have closed the card: what was only there to be seen is over. */
  closed() {
    return this.on.shown && this.widgets()?.has?.(KEY) === false;
  }

  plan() {
    const { game } = this.on, now = this.now();
    this.cancel?.();
    if (['post', 'off'].includes(game.state)) return void (this.on = null);
    const ms = game.state === 'live' ? LIVE_MS : Math.max(LIVE_MS, Math.min(BEFORE_MS, game.start - now));
    this.cancel = this.wait(() => this.look().catch((e) => console.error('Watching the game:', e.message)), Math.min(BEFORE_MS, ms * (this.on.missed ? 2 ** Math.min(4, this.on.missed) : 1)));
  }

  async look() {
    const { on } = this;
    if (!on) return;
    if (this.closed()) return this.stop({ keep: true });
    const find = (all) => all.find((g) => g.id === on.game.id);
    let fresh = null;
    try {
      // When the day is over the board turns to the next one, and the game is on its own day.
      fresh = find(await this.feed.board(on.game.league)) || find(await this.feed.board(on.game.league, { from: on.game.start }));
    } catch {}
    if (this.on !== on) return;
    if (!fresh || fresh.asOf) {
      on.missed = (on.missed || 0) + 1;
      if (on.shown && on.missed === 2) this.show(false, { ...on.game, asOf: on.seen }); // the card stays, and says of when it is
      if (this.now() - on.seen > LOST_MS) return this.stop({ keep: true });
      return this.plan();
    }
    const was = on.game;
    Object.assign(on, { game: fresh, seen: this.now(), missed: 0 });
    if (on.shown) this.show();
    const text = this.news(was, fresh, on);
    if (text) this.tell({ text: `${text}.`, card: W.card(fresh, on.team, this.now()) });
    this.plan();
  }

  /** What is worth a word since the last look. */
  news(was, g, { team, end, goals }) {
    if (g.state === 'off') return end || goals ? W.called(g, team, this.now()) : '';
    if (g.state === 'post') return was.state !== 'post' && (end || goals) ? `It’s over. ${W.result(g, team, this.now()) || 'I don’t have the final score yet'}` : '';
    if (!goals || g.state !== 'live') return '';
    // In basketball somebody scores twice a minute, so there it is each quarter.
    if (!LEAGUES[g.league].few) return (g.pause && was.pause !== g.pause) || (g.period > was.period && was.period && !was.pause) ? W.live(g, team) : '';
    const more = ['home', 'away'].filter((k) => (g[k].score || 0) > (was[k].score || 0));
    if (!more.length || (was.state !== 'live' && was.state !== 'pre')) return '';
    return `${W.cap(more.map((k) => W.call(g[k], g.league)).join(' and '))} scored. ${W.live(g, team)}`;
  }

  /** @param keep leaves the card where it is */
  stop({ keep = false } = {}) {
    const { on } = this;
    this.cancel?.();
    this.cancel = this.on = null;
    if (on?.shown && !keep) this.widgets()?.drop?.(KEY);
    return on;
  }
}

module.exports = { Watch, KEY };
