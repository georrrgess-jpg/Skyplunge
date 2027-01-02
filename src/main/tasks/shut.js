'use strict';
// “Remind me tomorrow at noon to get the stuff for the barbecue”, and tomorrow is the first of May: in many countries every shop is shut then.
// Only countries and days where that is so nearly everywhere are listed; where it differs from town to town nothing is said. The country is
// taken from the time zone of this PC.
const { easter } = require('../facts');
const { dayKey } = require('./when');

const FIXED = { '01-01': 'New Year’s Day', '01-06': 'Epiphany', '05-01': 'the first of May', '05-03': 'Constitution Day', '05-17': 'Constitution Day', '08-15': 'Assumption Day', '10-03': 'German Unity Day', '10-26': 'the national holiday', '11-01': 'All Saints’ Day', '11-11': 'Independence Day', '12-25': 'Christmas Day', '12-26': 'the day after Christmas' };
const MOVES = { friday: [-2, 'Good Friday'], sunday: [0, 'Easter Sunday'], monday: [1, 'Easter Monday'], ascension: [39, 'Ascension Day'], whit: [50, 'Whit Monday'], corpus: [60, 'Corpus Christi'] };
const CLOSED = {
  'Europe/Berlin': '01-01 friday sunday monday 05-01 ascension whit 10-03 12-25 12-26', 'Europe/Busingen': '01-01 friday sunday monday 05-01 ascension whit 10-03 12-25 12-26',
  'Europe/Vienna': '01-01 01-06 sunday monday 05-01 ascension whit corpus 08-15 10-26 11-01 12-25 12-26', 'Europe/Zurich': '01-01 sunday ascension 12-25', 'Europe/Warsaw': '01-01 01-06 sunday monday 05-01 05-03 corpus 08-15 11-01 11-11 12-25 12-26',
  'Europe/Oslo': '01-01 friday sunday monday 05-01 05-17 ascension whit 12-25 12-26', 'Europe/Copenhagen': '01-01 friday sunday monday ascension whit 12-25 12-26', 'Europe/Paris': '01-01 05-01 12-25', 'Europe/Luxembourg': '01-01 05-01 12-25',
  'Europe/Brussels': '01-01 12-25', 'Europe/Amsterdam': '01-01 12-25', 'Europe/Rome': '01-01 sunday 12-25', 'Europe/London': 'sunday 12-25', 'Europe/Dublin': '12-25', 'America/New_York': '12-25', 'America/Chicago': '12-25', 'America/Denver': '12-25', 'America/Los_Angeles': '12-25',
  'America/Toronto': '01-01 friday 12-25', 'America/Vancouver': '12-25', 'Australia/Sydney': 'friday 12-25', 'Australia/Melbourne': 'friday 12-25', 'Pacific/Auckland': 'friday sunday 12-25',
};
/** @returns the name of the public holiday on which nearly every shop is shut there, or '' */
function holiday(day, zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const [y, m, d] = day.split('-').map(Number), sunday = easter(y);
  for (const key of (CLOSED[zone] || '').split(' ').filter(Boolean)) {
    if (FIXED[key] ? day.endsWith(key) : dayKey(new Date(y, sunday.getMonth(), sunday.getDate() + MOVES[key][0])) === `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`) return FIXED[key] || MOVES[key][1];
  }
  return '';
}

const GOODS = '(?:groceries|food|stuff|things|ingredients|supplies|shopping|drinks|snacks|milk|bread|eggs|butter|cheese|meat|sausages|charcoal|flour|sugar|coffee|tea|fruit|vegetables|veg|salad|wine|beer|water|cake|flowers|batteries|stamps|medicine|nappies|diapers|dog food|cat food|presents?|gifts?)';
const SHOPS = new RegExp(`^(?:please )?(?:(?:go (?:and |to )?)?buy\\b|(?:go )?(?:(?:grocery|food) )?shopping\\b|go (?:grocery |food )?shopping\\b|do the (?:\\w+ )?(?:shop|shopping)\\b|(?:get|grab|pick up|fetch|stock up on) (?:(?:the|some|more|a|an|our|my|all|new|fresh|few|of|last|bottle|pack|box) )*${GOODS}\\b|(?:go|get|run|pop|nip|drop by|stop by|call)(?: in)?(?: to| at| by)? the (?:shops?|store|supermarket|grocer\\S*|bakery|baker\\S*|butcher\\S*|pharmacy|chemist\\S*|mall|market|post office|diy store|hardware store|garden centre)\\b)`, 'i');
/** Done on a screen, or for a shop that is always open: no shop has to be open for that. */
const ONLINE = /\b(?:online|on (?:amazon|ebay)|website|app|tickets?|flights?|shares|stocks?|petrol|gas station|at the airport)\b/i;
/** @returns whether somebody has to be in a shop for that */
const inShop = (title) => SHOPS.test(String(title).trim()) && !ONLINE.test(title);

/**
 * What to do about a reminder to shop on such a day.
 * @returns null, or { name, when: the time on the last open day before, or null when that is over }
 */
function shut(task, { now = Date.now(), zone } = {}) {
  const { when } = task;
  if (when?.type !== 'once' || when.times?.length !== 1 || !inShop(task.title)) return null;
  const name = holiday(when.day, zone);
  if (!name) return null;
  const day = new Date(`${when.day}T12:00:00`), today = dayKey(new Date(now));
  do day.setDate(day.getDate() - 1); while (holiday(dayKey(day), zone));
  const key = dayKey(day), d = new Date(now), minute = d.getHours() * 60 + d.getMinutes();
  if (key < today) return { name, when: null };
  // The same hour if it is still to come, else early in the evening, while there is time to get there.
  const time = key > today || when.times[0] > minute + 15 ? Math.min(when.times[0], 18 * 60) : minute <= 17 * 60 + 15 ? Math.max(Math.ceil((minute + 30) / 30) * 30, 17 * 60) : 0;
  return { name, when: time > (key === today ? minute : 0) ? { ...when, day: key, times: [time] } : null };
}

module.exports = { shut, holiday, inShop };
