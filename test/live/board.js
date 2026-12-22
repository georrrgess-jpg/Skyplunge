'use strict';
// Answers of the scoreboard in the shape that the real one gives, for any moment of a game,
// and a stand-in for the service itself that is slow, broken or silent when told to.
const HOUR = 3600e3;
let ids = 401000000;

const T = (id, location, name, abbreviation, color, more = {}) => ({ id: String(id), uid: `s:40~l:46~t:${id}`, location, name, abbreviation, displayName: `${location} ${name}`, shortDisplayName: name, color, alternateColor: 'ffffff', isActive: true, logo: `https://a.espncdn.com/i/teamlogos/nba/500/scoreboard/${id}.png`, ...more });
const club = (id, displayName, shortDisplayName, abbreviation, color) => ({ id: String(id), location: shortDisplayName, name: shortDisplayName, abbreviation, displayName, shortDisplayName, color, alternateColor: '000000' });
const TEAMS = {
  suns: T(21, 'Phoenix', 'Suns', 'PHX', '29127a'), bucks: T(15, 'Milwaukee', 'Bucks', 'MIL', '00471b'), jazz: T(26, 'Utah', 'Jazz', 'UTAH', '4e008e'), magic: T(19, 'Orlando', 'Magic', 'ORL', '0150b5'), hawks: T(1, 'Atlanta', 'Hawks', 'ATL', 'c8102e'), nykn: T(18, 'New York', 'Knicks', 'NY', '1d428a'),
  oilers: T(6, 'Edmonton', 'Oilers', 'EDM', '00205b'), flames: T(3, 'Calgary', 'Flames', 'CGY', 'dd1a32'), rangersNhl: T(13, 'New York', 'Rangers', 'NYR', '0056ae'), jetsNhl: T(28, 'Winnipeg', 'Jets', 'WPG', '002d62'),
  giants: T(19, 'New York', 'Giants', 'NYG', '003c7f'), jetsNfl: T(20, 'New York', 'Jets', 'NYJ', '115740'), bears: T(3, 'Chicago', 'Bears', 'CHI', '0b1c3a'), lions: T(8, 'Detroit', 'Lions', 'DET', '0076b6'),
  padres: T(25, 'San Diego', 'Padres', 'SD', '2f241d'), giantsMlb: T(26, 'San Francisco', 'Giants', 'SF', '000000'),
  iowa: T(2294, 'Iowa', 'Hawkeyes', 'IOWA', '000000', { shortDisplayName: 'Iowa' }), drake: T(2181, 'Drake', 'Bulldogs', 'DRKE', '004477', { shortDisplayName: 'Drake' }),
  fulham: club(370, 'Fulham', 'Fulham', 'FUL', 'ffffff'), everton: club(368, 'Everton', 'Everton', 'EVE', '0606fa'), celta: club(85, 'Celta Vigo', 'Celta Vigo', 'CEL', '99cbf5'), girona: club(9812, 'Girona', 'Girona', 'GIR', 'dc1a21'),
};

const STATUS = {
  pre: (o) => ({ clock: 0, displayClock: '0:00', period: 0, type: { id: '1', name: 'STATUS_SCHEDULED', state: 'pre', completed: false, description: 'Scheduled', detail: 'Tue, December 22nd at 7:30 PM EST', shortDetail: '12/22 - 7:30 PM EST', ...o.type } }),
  live: (o) => ({ clock: 252, displayClock: o.clock ?? '4:12', period: o.period ?? 3, type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: `${o.clock ?? '4:12'} - 3rd Quarter`, shortDetail: `${o.clock ?? '4:12'} - 3rd`, ...o.type } }),
  half: () => ({ clock: 0, displayClock: '0.0', period: 2, type: { id: '23', name: 'STATUS_HALFTIME', state: 'in', completed: false, description: 'Halftime', detail: 'Halftime', shortDetail: 'Halftime' } }),
  post: (o) => ({ clock: 0, displayClock: '0:00', period: o.period ?? 4, type: { id: '3', name: 'STATUS_FINAL', state: 'post', completed: true, description: 'Final', detail: o.detail ?? 'Final', shortDetail: o.detail ?? 'Final', ...o.type } }),
  postponed: () => ({ clock: 0, displayClock: '0:00', period: 0, type: { id: '6', name: 'STATUS_POSTPONED', state: 'post', completed: false, description: 'Postponed', detail: 'Postponed', shortDetail: 'Postponed' } }),
};

/**
 * One game. @param o { home, away, at (ms from now), state, score: [home, away], period, clock, detail, records: [home, away], season: as the schedule writes it, now }
 */
function event({ home, away, at = 0, state = 'pre', score, records = ['17-12', '20-9'], season = false, now = Date.now(), id, ...o }) {
  const status = STATUS[state]({ ...o }), date = new Date(now + at).toISOString().replace(/:\d\d\.\d{3}Z$/, 'Z');
  const side = (key, homeAway, i) => {
    const won = state === 'post' && score ? (o.pens ? o.pens[i] > o.pens[1 - i] : score[i] > score[1 - i]) : undefined;
    const points = score ? String(score[i]) : state === 'pre' ? '0' : undefined;
    return {
      id: TEAMS[key].id, type: 'team', order: i, homeAway, ...(won === undefined ? {} : { winner: won }), team: TEAMS[key],
      ...(points === undefined || (season && state === 'pre') ? {} : { score: season ? { value: Number(points), displayValue: points } : points }), ...(o.pens ? { shootoutScore: o.pens[i] } : {}),
      ...(season ? { record: [{ id: '0', type: 'total', description: 'Overall Record', displayValue: records[i] }] } : { records: [{ name: 'overall', abbreviation: 'Any', type: 'total', summary: records[i] }, { name: 'Home', type: 'home', summary: '9-4' }], statistics: [], leaders: [] }),
    };
  };
  const eid = id || String(++ids);
  const competitions = [{ id: eid, date, timeValid: o.timeValid ?? true, neutralSite: false, conferenceCompetition: true, venue: { fullName: 'Arena' }, competitors: [side(home, 'home', 0), side(away, 'away', 1)], status, broadcasts: [] }];
  return { id: eid, uid: `s:40~l:46~e:${eid}`, date, name: `${TEAMS[away].displayName} at ${TEAMS[home].displayName}`, shortName: `${TEAMS[away].abbreviation} @ ${TEAMS[home].abbreviation}`, season: { year: 2027, type: 2 }, competitions, ...(season ? {} : { status }) };
}

const scoreboard = (events) => ({ leagues: [{ id: '46', name: 'League' }], day: { date: '2026-12-22' }, events });
const schedule = (team, events, about = {}) => ({ timestamp: new Date().toISOString(), status: 'success', season: { year: 2027, type: 2 }, team: { id: TEAMS[team].id, abbreviation: TEAMS[team].abbreviation, location: TEAMS[team].location, name: TEAMS[team].name, displayName: TEAMS[team].displayName, recordSummary: '17-12', standingSummary: '4th in Pacific Division', ...about }, events });
const teamList = (...keys) => ({ sports: [{ id: '40', leagues: [{ id: '46', teams: keys.map((k) => ({ team: TEAMS[k] })) }] }] });

/**
 * The service. `pages` holds what it says: 'basketball/nba/scoreboard' -> an answer, a function of the query, an Error or a status.
 * What is not there is a scoreboard without games, or a 404.
 */
function service(pages = {}, { ms = 5 } = {}) {
  const calls = [];
  const s = {
    pages, calls, ms,
    fetch: async (url, { signal } = {}) => {
      const u = new URL(url), path = u.pathname.replace('/apis/site/v2/sports/', '');
      calls.push(`${path}${u.search}`);
      await new Promise((ok, no) => {
        const t = setTimeout(ok, typeof s.ms === 'function' ? s.ms(u) : s.ms);
        signal?.addEventListener('abort', () => (clearTimeout(t), no(new Error('aborted'))));
      });
      // A team goes by its number or its short name.
      const other = path.replace(/teams\/(\w+)\//, (m, id) => `teams/${Object.values(TEAMS).find((t) => t.id === id && s.pages[path.replace(id, t.abbreviation.toLowerCase())])?.abbreviation.toLowerCase() ?? id}/`);
      let page = s.pages[`${path}${u.search}`] ?? s.pages[`${other}${u.search}`] ?? s.pages[path] ?? s.pages[other];
      if (typeof page === 'function') page = page(u.searchParams, u);
      if (page instanceof Error) throw page;
      if (typeof page === 'number') return { ok: false, status: page, json: async () => ({ code: page }) };
      if (page === undefined) page = /scoreboard$/.test(path) ? scoreboard([]) : 404;
      if (page === 404) return { ok: false, status: 404, json: async () => ({ code: 404, message: 'Failed to get schedule' }) };
      const text = typeof page === 'string' ? page : JSON.stringify(page);
      return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
    },
  };
  return s;
}

module.exports = { TEAMS, HOUR, event, scoreboard, schedule, teamList, service };
