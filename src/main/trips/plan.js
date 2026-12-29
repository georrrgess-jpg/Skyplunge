// Keep the booked schedule intact. Overlay observations and check transfer margins in elapsed time.
'use strict';
const { local, dayName } = require('./time');
const minutes = 60000;
const transport = (r) => ['flight', 'train'].includes(r.kind);
const stamp = (at, zone) => local(at, zone).slice(11);
const day = (row) => row.start.slice(0, 10);
const target = (row) => row.endZone || row.zone;
const route = (row) => row.from && row.to ? row.from + ' → ' + row.to : row.title;
const order = (a, b) => a.begin - b.begin;
const bound = (number, fallback) => Number.isInteger(number) && number >= 0 && number <= 720 ? number : fallback;
function combine(previous, imported) {
  const legs = previous.slice();
  for (const row of imported) {
    const earlier = legs.find((r) => r.kind === row.kind && r.begin === row.begin &&
      (row.number ? r.number === row.number : r.title === row.title));
    if (!earlier) legs.push(row);
    else if (['finish', 'code', 'from', 'to', 'address', 'statusUrl'].some((key) => earlier[key] !== row[key])) {
      throw Error('Two versions of ' + row.title + ' start at the same time. Edit that booking or leave one out.');
    }
  }
  if (legs.length > 80) throw Error('Keep up to 80 bookings in a trip.');
  return legs.sort(order);
}
function mergeStatus(site, mail) {
  if (!mail || !site) return site || mail;
  if (!!site.cancelled !== !!mail.cancelled || ['begin', 'finish'].some((k) => site[k] && mail[k] && site[k] !== mail[k]) ||
      site.onTime && mail.delayed || mail.onTime && site.delayed) {
    return { conflict: true, source: 'Airline site and email disagree', at: Math.max(site.at, mail.at) };
  }
  return { ...site, source: 'Airline site and email', begin: site.begin || mail.begin, finish: site.finish || mail.finish,
    quotes: [...site.quotes, ...mail.quotes].slice(0, 8), delayed: site.delayed || mail.delayed };
}
function choices(leg, earlier, next, margin, now) {
  const picks = [], seen = new Set();
  for (const q of [...(leg.live?.quotes || []), ...(leg.quotes || [])].sort((a, b) => a.finish - b.finish)) {
    if (q.begin <= now || earlier && q.begin < earlier.arrival + margin || next && q.finish + margin > next.departure) continue;
    if (q.begin === leg.departure && q.finish === leg.arrival) continue;
    const key = [q.name, q.begin, q.finish, q.fare].join('/');
    if (!seen.has(key)) picks.push({ ...q, start: local(q.begin, leg.zone), end: local(q.finish, target(leg)) });
    seen.add(key);
  }
  return picks;
}
function timeline(trip, now) {
  const rows = trip.legs.slice().sort(order).map((r) => {
    const live = r.live;
    const departure = live?.begin || r.begin, arrival = live?.finish || r.finish;
    const status = live?.conflict ? 'Check with the airline' : live?.cancelled ? 'Reported cancelled' : live?.delayed || departure > r.begin || arrival > r.finish ? 'Delayed' :
      departure < r.begin || arrival < r.finish ? 'Earlier' : live?.onTime ? 'Reported on time' : live ? 'Checked' : '';
    return { ...r, departure, arrival, route: route(r), status, day: dayName(day(r)),
      expectedStart: departure !== r.begin ? local(departure, r.zone) : '', expectedEnd: arrival !== r.finish ? local(arrival, target(r)) : '' };
  });
  const margin = bound(trip.margin, 45) * minutes;
  const sequence = rows.filter((r) => r.kind !== 'hotel');
  const issues = [], fixes = [];
  for (const [i, current] of sequence.entries()) {
    const prior = sequence[i - 1], next = sequence[i + 1];
    const live = current.live;
    let text;
    if (live?.conflict) text = 'The reports for ' + current.title + ' disagree. Check with the airline before changing anything.';
    else if (live?.cancelled) text = current.title + ' was reported cancelled.' + (next ? ' Check how you’ll get to ' + next.title + '.' : '');
    else if (prior && !prior.live?.cancelled && !prior.live?.conflict && prior.end) {
      const gap = Math.floor((current.departure - prior.arrival) / minutes);
      if (gap < 0) text = current.title + ' starts ' + Math.abs(gap) + ' min before ' + prior.title + ' ends.';
      else if (transport(prior) && gap < margin / minutes) text = 'Only ' + gap + ' min between ' + prior.title + ' and ' + current.title + '. You allowed ' + margin / minutes + ' min.';
    }
    if (live?.delayed && !live.finish && next && !text) text = 'No new arrival time for ' + current.title + ' yet. Check your connection to ' + next.title + '.';
    if (!text) continue;
    issues.push({ id: current.id, text });
    if (!live?.conflict && fixes.length < 2) {
      const add = (leg, earlier, later) => {
        if (transport(leg)) for (const q of choices(leg, earlier, later, margin, now)) {
          if (fixes.length === 2) break;
          if (!fixes.some((f) => f.id === leg.id && f.evidence === q.evidence)) fixes.push({ ...q, id: leg.id, replaces: leg.title });
        }
      };
      add(current, prior, next);
      if (prior && !live?.cancelled) add(prior, sequence[i - 2], current);
    }
  }
  return { rows, issues, fixes };
}
function command(text) {
  const s = text.toLowerCase().replace(/[’]/g, "'").trim().replace(/^(?:hey )?bob[, ]+|^please /, '').replace(/[?.!]+$/, '');
  if (/^(?:(?:show(?: me)?|open|check|bring up)(?: the| my| our)? |my )(?:trips?|trip keeper|itinerary|travel plans?|journey|trip timeline)$/.test(s)) return {};
  const what = /^what(?:'s| is) (?:the|my|our) (?:trip |travel )?plan (?:for |on )?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.exec(s);
  if (what) return { day: what[1] };
  const part = /^(?:what time(?:'s| is)|when(?:'s| is)|show(?: me)?|where(?:'s| is)|check) (?:my|our|the)(?: next)? (flight|hotel|train|ticket)(?: details| status| booking)?$/.exec(s);
  if (part) return { kind: part[1] };
}
function filter(rows, query, now) {
  if (query.kind) return rows.filter((r) => r.kind === query.kind);
  if (!query.day) return rows;
  return rows.filter((r) => {
    const d = day(r), today = local(now, r.zone).slice(0, 10);
    if (query.day === 'today') return d === today;
    if (query.day === 'tomorrow') return Date.parse(d) - Date.parse(today) === 86400000;
    return dayName(d).toLowerCase().startsWith(query.day);
  });
}
function answer(rows, query, now) {
  const hits = filter(rows, query, now);
  const selected = query.kind ? [(hits.find((r) => r.arrival >= now) || hits.at(-1))].filter(Boolean) : hits;
  if (!selected.length) return 'I don’t see a matching booking in this trip.';
  const first = selected.slice(0, 4).map((r) => {
    const place = transport(r) ? ' from ' + r.from + ' to ' + r.to : '';
    return r.title + place + ' on ' + r.day + ' at ' + stamp(r.departure, r.zone) + (r.status ? ' (' + r.status.toLowerCase() + ')' : '');
  });
  return first.join('. ') + '. Times are local to each stop.' + (selected.length > first.length ? ' The rest are on screen.' : '');
}
module.exports = { combine, mergeStatus, timeline, filter, answer, command, bound };
