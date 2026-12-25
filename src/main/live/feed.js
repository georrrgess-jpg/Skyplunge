'use strict';
// The scoreboard. ESPN's own pages read it from here and it takes no key, but nobody has
// promised to keep it as it is: so nothing in an answer is taken for granted, and whoever
// asks gets an error rather than half a score. Only the league or the team is asked for,
// never anything about the user.
const { LEAGUES, same } = require('./teams');

const HOSTS = ['https://site.api.espn.com', 'https://site.web.api.espn.com']; // the same thing twice
const ROOT = '/apis/site/v2/sports/';
const HEDGE_MS = 900; // with no answer by then, the other one is asked as well
const LIMIT_MS = 2000;
const DOWN_MS = 60e3; // after two failures in a row nobody has to wait for a third
const LIVE_MS = 20e3; // how long an answer counts as new while somebody plays
const CALM_MS = 5 * 60e3; // and otherwise
const LIST_MS = 24 * 3600e3; // the teams of a league
const STALE_MS = 15 * 60e3; // what does when the service cannot be reached: every game in it then says of when it is

const num = (v) => {
  const n = v && typeof v === 'object' ? v.value ?? v.displayValue : v;
  return n === null || n === undefined || n === '' || !Number.isFinite(Number(n)) ? null : Number(n);
};
const list = (v) => (Array.isArray(v) ? v : []);
/** Words from outside: one short line, without anything that could be taken for a sign. */
const word = (v, most = 40) => (typeof v === 'string' ? v.replace(/[\p{C}<>{}[\]`|]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');
const colour = (v) => (/^[0-9a-f]{6}$/i.test(v || '') ? `#${v}` : '');

function side(c) {
  const t = c?.team;
  if (!t || typeof t !== 'object') return null;
  const all = list(c.records).concat(list(c.record)).find((r) => ['total', 'overall'].includes(r?.type) || r?.name === 'overall') || list(c.records)[0];
  const at = num(c.score);
  return {
    id: String(t.id ?? ''), team: { displayName: word(t.displayName), shortDisplayName: word(t.shortDisplayName), name: word(t.name), location: word(t.location), abbreviation: word(t.abbreviation, 6) },
    score: at, pens: num(c.shootoutScore), record: word(all?.summary || all?.displayValue, 14), won: c.winner === true ? true : c.winner === false ? false : null, colour: colour(t.color), colour2: colour(t.alternateColor),
  };
}

const OFF = { POSTPONED: 'postponed', CANCELED: 'canceled', CANCELLED: 'canceled', ABANDONED: 'abandoned', SUSPENDED: 'suspended', FORFEIT: 'forfeited' };
/**
 * One game, or null when it cannot be made out.
 * state: 'pre' | 'live' | 'post' | 'off' (it was not played, see `off`)
 */
function game(e, league) {
  const c = list(e?.competitions)[0] || {}, status = c.status || e?.status || {}, type = status.type || {};
  const sides = list(c.competitors), home = side(sides.find((s) => s?.homeAway === 'home') || sides[0]), away = side(sides.find((s) => s?.homeAway === 'away') || sides[1]);
  const start = Date.parse(e?.date || c.date || '');
  if (!home || !away || !Number.isFinite(start) || home.id === away.id) return null;
  const name = String(type.name || '').toUpperCase(), off = Object.entries(OFF).find(([k]) => name.includes(k))?.[1] || '';
  let state = { pre: 'pre', in: 'live', post: 'post' }[type.state] || (type.completed ? 'post' : '');
  if (off) state = 'off';
  if (!state) return null;
  const detail = word(type.shortDetail || type.detail, 40), long = word(type.detail, 60);
  return {
    id: String(e.id ?? c.id ?? ''), league, start, state, off, home, away,
    timeless: c.timeValid === false || e.timeValid === false || /\bTBD\b/.test(detail), delayed: /DELAY/.test(name) || /\bdelay/i.test(detail),
    period: num(status.period) || 0, clock: word(status.displayClock, 8), detail, long,
    pause: /HALFTIME|HALF_TIME/.test(name) || /^(?:halftime|half time|ht)$/i.test(detail) ? 'half' : /END_PERIOD|END_OF/.test(name) || /^end\b/i.test(detail) ? 'end' : '',
    pens: /PEN/.test(name) || /\bpens?\b|SO\b/i.test(detail), extra: /AET|EXTRA/.test(name) || /\bAET\b/i.test(detail),
  };
}
const games = (data, league) => list(data?.events).map((e) => game(e, league)).filter(Boolean);

/** Games that could not be asked for again, with the time when they were as they are here. */
const dated = (v, at) => (Array.isArray(v) ? v.map((g) => ({ ...g, asOf: at })) : v?.games ? { ...v, games: dated(v.games, at) } : v);

const schedulePath = (league, id) => `${LEAGUES[league].path}/teams/${encodeURIComponent(id)}/schedule`;

/** The days of the scoreboard are those of New York. */
const dayThere = (ms) => new Intl.DateTimeFormat('sv', { timeZone: 'America/New_York' }).format(ms).replace(/-/g, '');

class Feed {
  constructor({ fetch, now = Date.now, limit = LIMIT_MS, hedge = HEDGE_MS } = {}) {
    Object.assign(this, { fetch, now, limit, hedge });
    this.kept = new Map(); // path -> { at, until, value, ready }
    this.failed = { n: 0, at: 0 };
    this.asked = 0; // how many requests have gone out, for the tests and the live check
  }

  async one(host, path, signal) {
    this.asked++;
    const r = await this.fetch(`${host}${ROOT}${path}`, { signal, credentials: 'omit' });
    if (!r.ok) throw Object.assign(new Error(`the scoreboard answered ${r.status}`), { status: r.status });
    const data = await r.json();
    if (!data || typeof data !== 'object') throw new Error('the scoreboard answered with nothing');
    return data;
  }

  /** Asks one place, and the other when that one is slow or broken. */
  load(path) {
    const stop = new AbortController();
    return new Promise((resolve, reject) => {
      let open = 0, second = false, first = null;
      const over = (fn, v) => {
        clearTimeout(soon);
        clearTimeout(late);
        fn(v);
        stop.abort();
      };
      const go = (host) => {
        open++;
        this.one(host, path, stop.signal).then((v) => over(resolve, v), (e) => {
          open--;
          first ||= e;
          if (e.status === 404 || e.status === 400) return over(reject, e); // it knows, and the answer is no
          if (!second) return other();
          if (!open) over(reject, first);
        });
      };
      const other = () => {
        if (second) return;
        second = true;
        go(HOSTS[1]);
      };
      const soon = setTimeout(other, this.hedge), late = setTimeout(() => over(reject, new Error('the scoreboard takes too long')), this.limit);
      go(HOSTS[0]);
    });
  }

  /**
   * Reads from memory while it is new, and shares a request that is on its way.
   * @param make (data) => what is kept; @param fresh (value) => for how many ms it is new
   */
  read(path, make, fresh) {
    const old = this.kept.get(path), now = this.now();
    if (old && (!old.ready || now < old.until)) return old.promise;
    const entry = { ready: false, until: Infinity };
    const down = this.failed.n > 1 && now - this.failed.at < DOWN_MS;
    entry.promise = (down ? Promise.reject(new Error('the scoreboard could not be reached just before')) : this.load(path).then((d) => ((this.failed.n = 0), d), (e) => {
      if (!e.status || e.status >= 500) this.failed = { n: this.failed.n + 1, at: this.now() };
      throw e;
    })).then(make).then((value) => {
      Object.assign(entry, { ready: true, value, at: this.now(), until: this.now() + fresh(value) });
      return value;
    }).catch((e) => {
      if (this.kept.get(path) === entry) this.kept.delete(path);
      if (!old?.ready || this.now() - old.at > STALE_MS || (e.status && e.status < 500)) throw e;
      this.kept.set(path, { ...old, until: 0 });
      return dated(old.value, old.at);
    });
    entry.promise.catch(() => {});
    this.kept.set(path, entry);
    if (this.kept.size > 60) this.kept.delete(this.kept.keys().next().value);
    return entry.promise;
  }

  /** How long a list of games stays true: not past the start of the next one. */
  until(all) {
    if (all.some((g) => g.state === 'live')) return LIVE_MS;
    const now = this.now(), next = Math.min(...all.filter((g) => g.state === 'pre').map((g) => g.start - now));
    return Math.max(LIVE_MS, Math.min(CALM_MS, next));
  }

  /**
   * The games of a league, of today or this week, or of the days from..to (times).
   * @returns [game]
   */
  board(league, { from, to = from } = {}) {
    const l = LEAGUES[league], query = new URLSearchParams(l.query);
    if (from) query.set('dates', dayThere(from) === dayThere(to) ? dayThere(from) : `${dayThere(from)}-${dayThere(to)}`);
    const q = query.toString();
    return this.read(`${l.path}/scoreboard${q ? `?${q}` : ''}`, (d) => {
      if (!Array.isArray(d.events)) throw new Error('the scoreboard has no games in it');
      return games(d, league);
    }, (v) => this.until(v));
  }

  /**
   * The number under which the service keeps a team, or null when it is not in that league.
   * @param sure not by its short name, which may be somebody else's
   */
  async id(team, league, sure = false) {
    for (const [path, e] of this.kept) if (e.ready && e.value?.ids && path.startsWith(`${LEAGUES[league].path}/teams?`)) {
      const known = e.value.ids.find((t) => same(team, t));
      if (known) return known.id;
    }
    const short = team.abbr?.toLowerCase();
    if (short && !sure && this.kept.has(schedulePath(league, short))) return short; // asked for just before under that name
    // A game on the board tells it as well, without another question.
    const board = this.kept.get(`${LEAGUES[league].path}/scoreboard${LEAGUES[league].query ? `?${new URLSearchParams(LEAGUES[league].query)}` : ''}`);
    if (board?.ready) for (const g of board.value) for (const s of [g.home, g.away]) if (s.id && same(team, s.team)) return s.id;
    if (short && !sure) return short;
    const { ids } = await this.read(`${LEAGUES[league].path}/teams?limit=1000`, (d) => ({ ids: list(list(list(d.sports)[0]?.leagues)[0]?.teams).map((t) => t?.team).filter((t) => t?.id).map((t) => ({ id: String(t.id), displayName: t.displayName, shortDisplayName: t.shortDisplayName, name: t.name, location: t.location })) }), (v) => (v.ids.length ? LIST_MS : 0));
    return ids.find((t) => same(team, t))?.id || null;
  }

  /**
   * All games of a team in this season, with its record.
   * @returns { games, record, place } or null when the league does not have it
   */
  async season(team, league) {
    const id = await this.id(team, league);
    if (!id) return null;
    try {
      return await this.schedule(team, league, id);
    } catch (e) {
      const other = /^\d+$/.test(id) || !(e.status || e.other) ? null : await this.id(team, league, true);
      if (!other) throw e;
      return this.schedule(team, league, other);
    }
  }

  async schedule(team, league, id) {
    const path = schedulePath(league, id);
    const make = (d) => {
      const t = d.team && typeof d.team === 'object' ? d.team : {};
      if (t.displayName && !same(team, t)) throw Object.assign(new Error('that is another team'), { other: true });
      if (!Array.isArray(d.events)) throw new Error('the schedule has no games in it');
      return { games: games(d, league), record: word(t.recordSummary, 14), place: word(t.standingSummary, 60) };
    };
    const fresh = (v) => this.until(v.games);
    if (LEAGUES[league].sport !== 'soccer') return this.read(path, make, fresh);
    // Of football clubs it gives what was played, or what is to come.
    const [was, will] = await Promise.allSettled([this.read(path, make, fresh), this.read(`${path}?fixture=true`, make, fresh)]);
    if (was.status === 'rejected' && will.status === 'rejected') throw was.reason;
    const both = [will, was].filter((r) => r.status === 'fulfilled').map((r) => r.value);
    return { games: merge(...both.map((b) => b.games)), record: both.map((b) => b.record).find(Boolean) || '', place: both.map((b) => b.place).find(Boolean) || '', half: both.length < 2 };
  }
}

/** Several lists as one, by time; what comes first is believed. */
function merge(...lists) {
  const by = new Map();
  for (const g of lists.flat()) if (!by.has(g.id || `${g.league}${g.start}`)) by.set(g.id || `${g.league}${g.start}`, g);
  return [...by.values()].sort((a, b) => a.start - b.start);
}

module.exports = { Feed, game, games, merge, dayThere, word, HOSTS, LIVE_MS };
