'use strict';
// A game in one sentence, the way a friend would say it, and as a card for the bar.
const { LEAGUES, same } = require('./teams');
const { word } = require('./feed');

const HOUR = 3600e3, DAY = 24 * HOUR;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const nth = (n) => ORDINALS[n] || `${n}th`;
const short = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;

/** "7:30 PM", and "7 PM" on the hour. */
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/:00(?=\s?[ap]\.?m)/i, '');
const midnight = (ms) => new Date(ms).setHours(0, 0, 0, 0);
/** Whole days from now, by the user's own calendar. */
const daysTo = (ms, now) => Math.round((midnight(ms) - midnight(now)) / DAY);

/** "tonight", "last night", "on Sunday", "on March 3" */
function day(ms, now) {
  const n = daysTo(ms, now), hour = new Date(ms).getHours();
  if (n === 0) return hour >= 17 ? 'tonight' : 'today';
  if (n === 1) return hour < 4 && new Date(now).getHours() >= 12 ? 'tonight' : 'tomorrow';
  if (n === -1) return hour >= 17 ? 'last night' : 'yesterday';
  if (Math.abs(n) < 7) return `on ${new Date(ms).toLocaleDateString('en-US', { weekday: 'long' })}`;
  const far = Math.abs(n) > 300;
  return `on ${new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(far ? { year: 'numeric' } : {}) })}`;
}
const when = (g, now) => `${day(g.start, now)}${g.timeless ? '' : ` at ${clock(g.start)}`}`;

/** How a team of the scoreboard is called in a sentence: "the Heat", "Duke", "Chelsea". */
function call(s, league) {
  const l = LEAGUES[league], t = s.team;
  if (l.college) return t.location || t.shortDisplayName || t.displayName || 'the others';
  if (l.sport === 'soccer') return t.shortDisplayName || t.displayName || 'the others';
  return t.name ? `the ${t.name}` : t.shortDisplayName || t.displayName || 'the others';
}
/** Pro teams and football clubs are many people, a college is one. */
const many = (league) => !LEAGUES[league].college;

/** The two of a game from the side of one of them, a team of the table or `g.home` or `g.away`. */
function sides(g, team) {
  const one = team && (team === g.home || team === g.away);
  const mine = one ? team : team && (same(team, g.home.team) ? g.home : same(team, g.away.team) ? g.away : null);
  const a = mine || g.home, b = a === g.home ? g.away : g.home;
  return { a, b, mine: !!mine, A: mine && !one ? team.name : call(a, g.league), B: call(b, g.league), s: many(g.league) ? '' : 's' };
}

const times = (g) => Math.max(1, g.period - LEAGUES[g.league].over + 1); // which overtime it is
/** Where a game stands: " with 4:12 left in the third quarter". */
function stage(g) {
  const l = LEAGUES[g.league], over = g.period >= l.over;
  if (l.sport === 'soccer') {
    if (g.pens) return ' in the penalty shootout';
    if (g.pause === 'half') return ' at half-time';
    const m = /^(\d+)/.exec(g.clock);
    return m && Number(m[1]) > 0 ? ` after ${m[1]} minute${m[1] === '1' ? '' : 's'}` : over ? ' in extra time' : '';
  }
  if (g.pause === 'half') return ' at halftime';
  if (l.sport === 'baseball') {
    const m = /^(top|bottom|bot|mid|middle|end)\b\D*(\d+)/i.exec(g.detail);
    if (g.delayed) return ', and the game is delayed';
    return m ? ` ${{ top: 'in the top of', bot: 'in the bottom of', bottom: 'in the bottom of', mid: 'in the middle of', middle: 'in the middle of', end: 'after' }[m[1].toLowerCase()]} the ${nth(Number(m[2]))}` : g.period ? ` in the ${nth(g.period)} inning` : '';
  }
  if (g.delayed) return ', and the game is delayed';
  if (!g.period) return '';
  const part = over ? (l.sport === 'hockey' && g.pens ? 'the shootout' : times(g) > 1 ? `the ${nth(times(g))} overtime` : 'overtime') : `the ${nth(g.period)} ${l.parts}`;
  if (g.pause === 'end') return ` after ${part}`;
  if (/^0:00$|^0\.0$/.test(g.clock)) return ` at the end of ${part}`;
  const s = /^(?:0:)?(\d{1,2}(?:\.\d)?)$/.exec(g.clock);
  if (s) return ` with ${Math.round(Number(s[1]))} second${Math.round(Number(s[1])) === 1 ? '' : 's'} left in ${part}`;
  return /^\d{1,2}:\d\d$/.test(g.clock) ? ` with ${g.clock} left in ${part}` : ` in ${part}`;
}
/** The same for the card: "Q3 4:12" */
function badge(g, now) {
  const l = LEAGUES[g.league], over = g.period >= l.over;
  if (g.state === 'off') return cap(g.off);
  if (g.state === 'pre') {
    const n = daysTo(g.start, now), d = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : new Date(g.start).toLocaleDateString('en-US', Math.abs(n) < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
    return g.delayed ? 'Delayed' : g.timeless ? d : `${d} ${clock(g.start)}`;
  }
  const ot = times(g) > 1 && l.sport !== 'soccer' ? `${times(g)}OT` : 'OT';
  if (g.state === 'post') {
    if (l.sport === 'soccer') return g.pens ? 'Final, pens' : over || g.extra ? 'Final, extra time' : 'Final';
    return l.sport === 'baseball' ? (over ? `Final/${g.period}` : 'Final') : g.pens || (l.sport === 'hockey' && /SO\b/.test(g.detail)) ? 'Final/SO' : over ? `Final/${ot}` : 'Final';
  }
  if (g.delayed) return 'Delayed';
  if (g.pause === 'half') return 'Halftime';
  if (l.sport === 'soccer') return g.pens ? 'Penalties' : /\d/.test(g.clock) ? `${g.clock.replace(/['’]/g, '')}′` : 'Live';
  if (l.sport === 'baseball') return /\d/.test(g.detail) ? cap(g.detail.toLowerCase()).slice(0, 14) : 'Live';
  const part = over ? ot : l.parts === 'quarter' ? `Q${g.period}` : `${short(g.period)}${l.parts === 'half' ? ' half' : ''}`;
  return !g.period ? 'Live' : g.pause === 'end' ? `End ${part}` : `${part}${/\d/.test(g.clock) ? ` ${g.clock}` : ''}`;
}

const scored = (g) => g.home.score !== null && g.away.score !== null;
/** 1 won, 0 drew, -1 lost, from the side of `a`; null when nobody can tell. */
function outcome(g, a, b) {
  if (a.won === true || b.won === true) return a.won ? 1 : -1;
  if (a.pens !== null && b.pens !== null && a.pens !== b.pens) return a.pens > b.pens ? 1 : -1;
  return scored(g) ? Math.sign(a.score - b.score) : null;
}

/** "The Heat beat the Bulls 112 to 104 in overtime last night" */
function result(g, team, now) {
  const { a, b, A, B } = sides(g, team), l = LEAGUES[g.league], o = outcome(g, a, b);
  if (!scored(g) || o === null) return null;
  const hi = Math.max(a.score, b.score), lo = Math.min(a.score, b.score), soccer = l.sport === 'soccer', over = g.period >= l.over;
  const how = soccer ? (g.pens || a.pens !== null ? ' on penalties' : over || g.extra ? ' after extra time' : '')
    : l.sport === 'baseball' ? (over ? ` in ${g.period} innings` : '') : g.pens || (l.sport === 'hockey' && /SO\b/.test(g.detail)) ? ' in a shootout' : over ? (times(g) > 1 ? ` in ${times(g) === 2 ? 'double' : times(g) === 3 ? 'triple' : `${times(g)}x`} overtime` : ' in overtime') : '';
  const at = ` ${day(g.start, now)}`;
  if (hi === lo && o !== 0) return `${cap(A)} ${o > 0 ? 'beat' : 'lost to'} ${B}${how} after it was ${hi} all${at}`;
  if (o === 0) return soccer && !hi ? `${cap(A)} and ${B} drew without a goal${at}` : `${cap(A)} ${soccer ? 'drew' : 'tied'} ${hi} all with ${B}${how}${at}`;
  return `${cap(A)} ${o > 0 ? 'beat' : 'lost to'} ${B} ${hi} to ${lo}${how}${at}`;
}

/** "The Heat lead the Bulls 78 to 71 with 4:12 left in the third quarter" */
function live(g, team) {
  const { a, b, A, B, s } = sides(g, team);
  if (!scored(g)) return null;
  const hi = Math.max(a.score, b.score), lo = Math.min(a.score, b.score), soccer = LEAGUES[g.league].sport === 'soccer';
  if (hi === lo) return hi ? `${cap(A)} and ${B} are ${soccer ? 'level' : 'tied'} at ${hi}${stage(g)}` : `No ${soccer ? 'goals' : 'score'} yet between ${A} and ${B}${stage(g)}`;
  return `${cap(A)} ${a.score > b.score ? 'lead' : 'trail'}${s} ${B} ${hi} to ${lo}${stage(g)}`;
}

/** "The Heat play the Bulls tonight at 7:30 PM" */
function coming(g, team, now, { next = false, where = false } = {}) {
  const { a, A, B, s } = sides(g, team);
  if (g.start < now) return `${cap(A)} and ${B} should be starting about now`;
  const place = where && team ? (a === g.home ? ', at home' : ', away') : '';
  return `${cap(A)} play${s} ${B} ${next ? 'next, ' : ''}${when(g, now)}${place}`;
}
/** "Duke’s game against Kansas tonight is postponed" */
function called(g, team, now) {
  const { A, B } = sides(g, team);
  return `${cap(A)}${/s$/.test(A) ? '’' : '’s'} game against ${B} ${day(g.start, now)} ${g.start > now - 12 * HOUR ? 'is' : 'was'} ${g.off}`;
}

/** What the card in the bar and the one on the screen show. */
function card(g, team, now) {
  const part = (s) => {
    const l = LEAGUES[g.league], name = l.college ? s.team.location : l.sport === 'soccer' ? s.team.shortDisplayName : s.team.name;
    return { name: word(name || s.team.shortDisplayName || s.team.displayName, 24), short: s.team.abbreviation || word(name, 3).toUpperCase(), score: ['live', 'post'].includes(g.state) ? s.score : null, colour: s.colour, record: s.record };
  };
  const { a, b, mine } = sides(g, team), o = g.state === 'post' ? outcome(g, a, b) : null;
  return {
    type: 'score', league: LEAGUES[g.league].name, state: g.state === 'off' ? 'post' : g.state, detail: `${badge(g, now)}${g.asOf && g.state === 'live' ? `, as of ${clock(g.asOf)}` : ''}`, start: g.start,
    home: part(g.home), away: part(g.away), won: o ? ((o > 0) === (a === g.home) ? 'home' : 'away') : '', mine: mine ? (a === g.home ? 'home' : 'away') : '',
  };
}

/** "17-12" to "17 and 12" */
const record = (r) => {
  const n = r.split('-');
  return n.length > 1 && n.every((x) => /^\d+$/.test(x)) ? (n.length === 2 ? n.join(' and ') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`) : '';
};

module.exports = { result, live, coming, called, card, badge, stage, record, sides, call, outcome, day, daysTo, clock, cap, many, HOUR, DAY };
