'use strict';
// Calendars as files (iCalendar, RFC 5545): what Google, Outlook and Apple give out under a
// private address. Repeating events are worked out by the clock on the wall of their own time
// zone, so that "every Monday at 9" stays at 9 when daylight saving comes and goes.
const { DAY, dayKey, dayOf } = require('./days');

const HOUR = 3600e3;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const MOST_PERIODS = 20000;

// ----------------------------------------------------------------- the file ---
const unescape = (s) => s.replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? '\n' : c));

/** One line to { name, params, value } */
function property(line) {
  const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^":;,]*)(?:,(?:"[^"]*"|[^":;,]*))*)*):([^]*)$/.exec(line);
  if (!m) return null;
  const params = {};
  for (const [, k, v] of m[2].matchAll(/;([\w-]+)=((?:"[^"]*"|[^";])*)/g)) params[k.toUpperCase()] = v.replace(/"/g, '');
  return { name: m[1].toUpperCase(), params, value: m[3] };
}

/** @returns { name, events, zones } or null when it is no calendar */
function parse(text) {
  const lines = text.replace(/^\ufeff/, '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const root = { kids: [], props: {} }, open = [root];
  for (const line of lines) {
    if (!line) continue;
    const p = property(line);
    if (!p) continue;
    if (p.name === 'BEGIN') {
      const kid = { type: p.value.trim().toUpperCase(), props: {}, kids: [] };
      open.at(-1).kids.push(kid);
      open.push(kid);
    } else if (p.name === 'END') {
      if (open.length > 1) open.pop();
    } else (open.at(-1).props[p.name] ||= []).push(p);
  }
  const files = root.kids.filter((k) => k.type === 'VCALENDAR');
  if (!files.length) return null;
  const kids = files.flatMap((f) => f.kids);
  const zones = Object.create(null);
  for (const z of kids.filter((k) => k.type === 'VTIMEZONE')) zones[z.props.TZID?.[0].value.trim()] = z;
  return { name: unescape(files[0].props['X-WR-CALNAME']?.[0].value || '').trim(), zones, events: series(kids.filter((k) => k.type === 'VEVENT')) };
}

// --------------------------------------------------------------- time zones ---
const FORMATS = new Map();
/** A zone that this computer knows by name, or null. @returns { offset(utc) } in ms */
function known(name) {
  if (!FORMATS.has(name)) {
    let zone = null;
    try {
      const format = new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
      const seen = new Map();
      zone = {
        offset(utc) {
          const slot = Math.floor(utc / (15 * 60e3)); // clocks are only ever changed on a quarter of an hour
          let o = seen.get(slot);
          if (o === undefined) {
            const p = Object.fromEntries(format.formatToParts(slot * 15 * 60e3).map((x) => [x.type, Number(x.value)]));
            o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - slot * 15 * 60e3;
            if (seen.size > 5000) seen.clear();
            seen.set(slot, o);
          }
          return o;
        },
      };
    } catch {}
    FORMATS.set(name, zone);
  }
  return FORMATS.get(name);
}

const UTC = { offset: () => 0 };
const HERE = { offset: (utc) => -new Date(utc).getTimezoneOffset() * 60e3 };

/** A zone by the rules written into the file, for names such as "Customized Time Zone". */
function written(zone) {
  const parts = zone.kids.map((k) => {
    const ms = (v) => {
      const m = /^([+-])(\d{2})(\d{2})(\d{2})?/.exec(v || '');
      return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * HOUR + Number(m[3]) * 60e3 + Number(m[4] || 0) * 1000) : 0;
    };
    const start = moment(k.props.DTSTART?.[0]);
    return start && { start, rule: k.props.RRULE && ruleOf(k.props.RRULE[0].value), more: (k.props.RDATE || []).flatMap(moments).map((m) => m.wall), from: ms(k.props.TZOFFSETFROM?.[0].value), to: ms(k.props.TZOFFSETTO?.[0].value) };
  }).filter(Boolean);
  if (!parts.length) return null;
  let changes = null, till = 0;
  const work = (until) => {
    till = until;
    changes = parts.flatMap((p) => {
      const walls = [p.start.wall, ...p.more];
      if (p.rule) for (const w of repeat(p.start, p.rule, -Infinity, until, (x) => x - p.from)) walls.push(w);
      return walls.map((w) => ({ at: w - p.from, to: p.to }));
    }).sort((a, b) => a.at - b.at);
  };
  return {
    offset(utc) {
      if (!changes || utc > till) work(utc + 400 * DAY);
      let o = parts[0].from;
      for (const c of changes) {
        if (c.at > utc) break;
        o = c.to;
      }
      return o;
    },
  };
}

const plainZone = (name) => (/^(?:UTC|GMT|Etc\/UTC|Z)$/i.test(name) ? UTC : known(name.replace(/^\/.*?\/(?=[A-Z][A-Za-z]+\/[A-Z])/, '')));
const windowsZone = (name) => {
  const zone = require('./windows-zones').fromWindows(name);
  return zone ? known(zone) : null;
};
/** A zone by the name that the world or Windows has for it, or null. */
const namedZone = (name) => plainZone(name) || windowsZone(name);

/** The zone with this name. One that nobody knows counts as here. */
function zoneOf(name, cal) {
  if (!name) return HERE;
  cal.made ||= Object.create(null);
  return (cal.made[name] ||= plainZone(name) || (cal.zones[name] && written(cal.zones[name])) || windowsZone(name) || HERE);
}

/** What the clock on the wall says to the moment that it is. */
function toUtc(wall, zone) {
  const before = zone.offset(wall - DAY), after = zone.offset(wall + DAY);
  if (zone.offset(wall - before) === before) return wall - before; // the first of the two, when the hour comes twice
  if (zone.offset(wall - after) === after) return wall - after;
  return wall - before; // an hour that is skipped in spring
}

// ------------------------------------------------------------------- values ---
/** @returns { wall: as if it were UTC, day: true for a whole day, zone: its name, '' for wherever one is } */
function read(value, zone = '') {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
  return { wall, day: m[4] === undefined, zone: m[7] ? 'UTC' : zone };
}
const moment = (p) => p && read(p.value, p.params.TZID);
const moments = (p) => p.value.split(',').map((v) => read(v.split('/')[0], p.params.TZID)).filter(Boolean);

/** "P1DT2H30M" to { days, ms }: a day is one by the clock on the wall, also when it has 23 hours */
function lasting(text = '') {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text.trim());
  if (!m || m[1] === '-') return { days: 0, ms: 0 }; // nothing ends before it begins
  return { days: Number(m[2] || 0) * 7 + Number(m[3] || 0), ms: Number(m[4] || 0) * HOUR + Number(m[5] || 0) * 60e3 + Number(m[6] || 0) * 1000 };
}

// ------------------------------------------------------------------ repeating ---
function ruleOf(text) {
  const r = Object.fromEntries(text.split(';').map((p) => p.trim().toUpperCase().split('=')).filter((p) => p.length === 2));
  const nums = (s) => (s ? s.split(',').map(Number).filter(Number.isFinite) : null);
  return {
    every: r.FREQ, n: Math.max(1, Number(r.INTERVAL) || 1), count: Number(r.COUNT) || 0, until: r.UNTIL ? read(r.UNTIL) : null,
    days: r.BYDAY ? r.BYDAY.split(',').map((d) => /^([+-]?\d+)?([A-Z]{2})$/.exec(d)).filter(Boolean).map((m) => ({ nth: Number(m[1] || 0), day: WEEKDAYS.indexOf(m[2]) })) : null,
    dates: nums(r.BYMONTHDAY), months: nums(r.BYMONTH), yearDays: nums(r.BYYEARDAY), hours: nums(r.BYHOUR), minutes: nums(r.BYMINUTE), pick: nums(r.BYSETPOS),
    week: Math.max(0, WEEKDAYS.indexOf(r.WKST || 'MO')),
    odd: !/^(?:DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(r.FREQ) || !!r.BYWEEKNO || !!r.BYSECOND || !!nums(r.BYSETPOS)?.includes(0), // hardly ever seen in a calendar of people, or no rule at all
  };
}

const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** The days of one month (or, with `all`, of the year) that the rule names, as days from 1970. */
function namedDays(rule, y, m, own) {
  const first = Date.UTC(y, m, 1) / DAY, size = daysIn(y, m), weekday = (d) => new Date((first + d - 1) * DAY).getUTCDay();
  let list = null;
  if (rule.dates) list = [...new Set(rule.dates.map((d) => (d < 0 ? size + d + 1 : d)).filter((d) => d >= 1 && d <= size))];
  if (rule.days) {
    const fits = [];
    for (let d = 1; d <= size; d++) {
      const w = weekday(d);
      if (rule.days.some((x) => x.day === w && (!x.nth || x.nth === Math.ceil(d / 7) || x.nth === -Math.ceil((size - d + 1) / 7)))) fits.push(d);
    }
    list = list ? list.filter((d) => fits.includes(d)) : fits;
  }
  if (!list) list = own <= size ? [own] : []; // the 31st is left out in shorter months
  return list.map((d) => first + d - 1);
}

function yearDays(rule, y) {
  const first = Date.UTC(y, 0, 1) / DAY, size = Date.UTC(y + 1, 0, 1) / DAY - first;
  if (rule.yearDays) return rule.yearDays.filter((d) => d && Math.abs(d) <= size).map((d) => first + (d < 0 ? size + d : d - 1));
  // "The first Monday of the year"
  const out = [];
  for (let d = 0; d < size; d++) {
    const w = new Date((first + d) * DAY).getUTCDay();
    if (rule.days.some((x) => x.day === w && (!x.nth || x.nth === Math.floor(d / 7) + 1 || x.nth === -(Math.floor((size - 1 - d) / 7) + 1)))) out.push(first + d);
  }
  return out;
}

/** Whether a rule has ended before this time on the wall. */
const isOver = ({ until }, wall, utc) => !!until && (until.day ? Math.floor(wall / DAY) * DAY > until.wall : until.zone === 'UTC' ? utc(wall) > until.wall : wall > until.wall);

/** The times on the wall at which a rule comes round, first to last, among those between `from` and `to` (on the wall as well). */
function* repeat(start, rule, from, to, utc) {
  const s = new Date(start.wall), time = start.wall % DAY, first = Math.floor(start.wall / DAY);
  const y0 = s.getUTCFullYear(), m0 = s.getUTCMonth(), own = s.getUTCDate();
  const times = rule.hours || rule.minutes ? (rule.hours || [s.getUTCHours()]).flatMap((h) => (rule.minutes || [s.getUTCMinutes()]).map((m) => h * HOUR + m * 60e3 + s.getUTCSeconds() * 1000)) : [time];
  const monday = first - ((new Date(first * DAY).getUTCDay() - rule.week + 7) % 7); // the first day of its week
  const inMonth = (d) => !rule.months || rule.months.includes(new Date(d * DAY).getUTCMonth() + 1);
  const steps = {
    DAILY: (i) => ({ at: first + i, days: [first + i].filter((d) => {
      const x = new Date(d * DAY);
      return inMonth(d) && (!rule.days || rule.days.some((w) => w.day === x.getUTCDay())) && (!rule.dates || rule.dates.some((n) => (n < 0 ? daysIn(x.getUTCFullYear(), x.getUTCMonth()) + n + 1 : n) === x.getUTCDate()));
    }) }),
    WEEKLY: (i) => ({ at: monday + 7 * i, days: (rule.days || [{ day: s.getUTCDay() }]).map((w) => monday + 7 * i + ((w.day - rule.week + 7) % 7)).filter(inMonth) }),
    MONTHLY: (i) => {
      const y = y0 + Math.floor((m0 + i) / 12), m = (m0 + i) % 12;
      return { at: Date.UTC(y, m, 1) / DAY, days: rule.months && !rule.months.includes(m + 1) ? [] : namedDays(rule, y, m, own) };
    },
    YEARLY: (i) => {
      const y = y0 + i, whole = rule.yearDays || (rule.days && !rule.months && !rule.dates);
      return { at: Date.UTC(y, 0, 1) / DAY, days: whole ? yearDays(rule, y) : (rule.months || (rule.dates ? [...Array(12).keys()].map((m) => m + 1) : [m0 + 1])).flatMap((m) => namedDays(rule, y, m - 1, own)) };
    },
  };
  const step = steps[rule.every];
  if (!step) return;
  // Without a count nothing depends on the rounds before, so years of them can be skipped.
  const length = { DAILY: 1, WEEKLY: 7, MONTHLY: 28, YEARLY: 365 }[rule.every] * DAY;
  let i = 0;
  if (!rule.count && from > start.wall) {
    const per = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[rule.every] * DAY;
    i = Math.max(0, Math.floor((from - start.wall) / per / rule.n) - 2) * rule.n;
  }
  let given = 1; // its first time, which counts whatever the rule says
  for (let rounds = 0; rounds < MOST_PERIODS; rounds++, i += rule.n) {
    const { at, days } = step(i);
    if (at * DAY > to + length) return;
    let all = [...new Set(days)].flatMap((d) => times.map((t) => d * DAY + t)).sort((a, b) => a - b);
    if (rule.pick) all = rule.pick.map((p) => all.at(p > 0 ? p - 1 : p)).filter((x) => x !== undefined).sort((a, b) => a - b);
    for (const wall of all) {
      if (wall <= start.wall) continue;
      if (rule.count && given >= rule.count) return;
      if (isOver(rule, wall, utc)) return;
      given++;
      if (wall > to) return;
      if (wall >= from) yield wall;
    }
  }
}

// ------------------------------------------------------------------- events ---
/** The entries of the file that belong together: an event that repeats, and the times that were changed. */
function series(entries) {
  const all = new Map();
  for (const e of entries) {
    const get = (k) => e.props[k]?.[0], start = moment(get('DTSTART'));
    if (!start) continue;
    const uid = get('UID')?.value || `none-${all.size}`, words = (k) => unescape(get(k)?.value || '').trim();
    const ends = moment(get('DTEND')), lasts = get('DURATION') ? lasting(get('DURATION').value) : null;
    const item = {
      start, ends, lasts, version: Number(get('SEQUENCE')?.value) || 0, title: words('SUMMARY'), place: words('LOCATION'), text: words('DESCRIPTION'),
      off: /^cancelled$/i.test(get('STATUS')?.value || ''), rule: get('RRULE') ? ruleOf(get('RRULE').value) : null,
      free: /^transparent$/i.test(get('TRANSP')?.value || '') || /^free$/i.test(get('X-MICROSOFT-CDO-BUSYSTATUS')?.value || ''),
      not: (e.props.EXDATE || []).flatMap(moments), also: (e.props.RDATE || []).flatMap(moments), instead: moment(get('RECURRENCE-ID')),
      others: (e.props.ATTENDEE || []).map((a) => a.value.replace(/^mailto:/i, '')), theirs: get('ORGANIZER')?.params.CN || '',
    };
    if (!all.has(uid)) all.set(uid, { uid, main: null, changed: new Map() });
    const group = all.get(uid);
    if (item.instead) {
      const key = `${item.instead.wall}${item.instead.zone}`;
      if (!(group.changed.get(key)?.version > item.version)) group.changed.set(key, item);
    } else if (!(group.main?.version > item.version)) group.main = item;
  }
  return [...all.values()];
}

/** Everything in a calendar between two moments, repeated events one by one. */
function events(cal, from, to) {
  const out = [];
  const utcOf = (m) => (m.day ? dayOf(new Date(m.wall).toISOString().slice(0, 10)).getTime() : toUtc(m.wall, zoneOf(m.zone, cal)));
  // How long it lasts goes by the clock on the wall too: a night shift from 11 to 7 ends at 7 in every night of the year,
  // whatever hour the clocks were changed at in its first one. Between two zones, as on a flight, only real time counts.
  const endOf = (item, start, at) => {
    if (item.ends && item.ends.zone === item.start.zone) return utcOf({ ...start, wall: start.wall + item.ends.wall - item.start.wall });
    if (item.ends) return at + utcOf(item.ends) - utcOf(item.start);
    return item.lasts ? utcOf({ ...start, wall: start.wall + item.lasts.days * DAY }) + item.lasts.ms : at;
  };
  const emit = (uid, item, start, recurring) => {
    let e;
    if (start.day) {
      const days = Math.max(1, Math.round((item.ends ? item.ends.wall - item.start.wall : item.lasts ? item.lasts.days * DAY + item.lasts.ms : DAY) / DAY));
      const day = new Date(start.wall).toISOString().slice(0, 10), last = new Date(start.wall + (days - 1) * DAY).toISOString().slice(0, 10);
      e = { allDay: true, day, lastDay: last, start: dayOf(day).getTime(), end: dayOf(last, 1).getTime() };
    } else {
      const at = utcOf(start);
      e = { allDay: false, start: at, end: Math.max(at, endOf(item, start, at)) };
    }
    if (e.start >= to || (e.end <= from && !(e.end === e.start && e.start >= from))) return;
    out.push({ uid, title: item.title, place: item.place, text: item.text, recurring, busy: !item.free, declined: false, others: item.others, theirs: item.theirs, unsure: !!item.rule?.odd, ...e });
  };
  for (const { uid, main, changed } of cal.events) {
    const moved = [...changed.values()];
    if (main && !main.off) {
      const skip = [...main.not, ...moved.map((c) => c.instead)];
      const days = new Set(skip.filter((m) => m.day).map((m) => m.wall)), times = new Set(skip.filter((m) => !m.day).map(utcOf));
      const left = (m) => !days.has(Math.floor(m.wall / DAY) * DAY) && (m.day || !times.has(utcOf(m)));
      const { start, rule } = main, seen = new Set();
      const once = (m) => {
        const key = m.day ? m.wall : utcOf(m);
        if (seen.has(key) || !left(m)) return;
        seen.add(key);
        emit(uid, main, m, !!rule || !!main.also.length);
      };
      const zone = start.day ? UTC : zoneOf(start.zone, cal), utc = (w) => toUtc(w, zone);
      // "This and all that follow" deleted from the first one on leaves a rule that ends before it begins, and nothing of it is left.
      if (!rule || !isOver(rule, start.wall, utc)) once(start);
      main.also.forEach(once);
      if (rule && !rule.odd) {
        // On the wall it may be half a day off from here, and an event that began before `from` may still go on.
        const long = Math.max(0, main.ends ? main.ends.wall - start.wall : main.lasts ? main.lasts.days * DAY + main.lasts.ms : 0);
        for (const wall of repeat(start, rule, from - long - 2 * DAY, to + 2 * DAY, utc)) once({ ...start, wall });
      }
    }
    for (const c of moved) if (!c.off) emit(uid, c, c.start, !!main);
  }
  return out;
}

module.exports = { parse, events, zoneOf, namedZone, toUtc, dayKey };
