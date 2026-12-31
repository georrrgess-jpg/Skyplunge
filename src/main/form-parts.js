'use strict';
// Boxes of a form that do not go by the name that is said: a check box without a name beside its words, a switch that is a button,
// "Date from" where the label says Date and the box from, and a date that is spread over boxes for the day, the month and the year.
const { plain } = require('./outline');

const CHECK = 50002, LIST = 50003, EDIT = 50004, RADIO = 50013, SPIN = 50016;
const SWITCHES = new Set([50000, 50031, 50011, 50025]); // what may be a switch, when Windows says whether it is on
const TICKS = new Set([CHECK, RADIO]), BOXES = new Set([EDIT, LIST, SPIN]);
const ON = /^(?:on|yes|true|tick(?:ed)?|check(?:ed)?|select(?:ed)?|enabled?)$/i, OFF = /^(?:off|no|false|untick(?:ed)?|uncheck(?:ed)?|disabled?)$/i;
const words = (s) => plain((s || '').replace(/[\s:*]+$/, ''));
const state = (r) => (r.on !== undefined ? r.on : [0, 1].includes(r.toggle) ? r.toggle === 1 : r.type === RADIO && 'selected' in r ? !!r.selected : undefined);

const left = (r) => r.x - r.w / 2, right = (r) => r.x + r.w / 2;
const level = (a, b) => Math.abs(a.y - b.y) <= Math.max(5, Math.min(a.h, b.h) / 2);
const only = (list) => (list.length === 1 ? list[0] : null);
const labels = (list, names) => [...(list.notes || []), ...(list.headings || [])].filter((r) => names.some((n) => words(n) === words(r.name)));

/** The switch or tick that goes with these words, or null. Its words may be to the right of it, or a row's first words far to the left. */
function switchOf(list, names, scale = 1) {
  const all = [...list.items, ...(list.spots || []).filter((s) => !s.name)].filter((r) => !r.off && !r.frame && state(r) !== undefined && (TICKS.has(r.type) || SWITCHES.has(r.type)));
  const own = all.filter((r) => r.name && names.some((n) => words(n) === words(r.name)));
  if (own.length) return only(own) && { ...own[0], on: state(own[0]) };
  const label = only(labels(list, names));
  if (!label) return null;
  const row = all.filter((r) => !r.name && level(r, label)), before = row.filter((r) => right(r) <= left(label) + 6 && left(label) - right(r) < 60 * scale).sort((a, b) => b.x - a.x);
  // Nothing else may stand between the words and a switch at the end of the row.
  const after = row.filter((r) => left(r) >= right(label) - 6).sort((a, b) => a.x - b.x), between = (r) => [...(list.notes || []), ...list.items].some((o) => o !== label && o.name && level(o, label) && o.x > right(label) && o.x < left(r));
  const it = before[0] || (after.length === 1 && !between(after[0]) ? after[0] : null);
  return it && { ...it, on: state(it), wanted: label.name };
}

/** Whether the end of the name is a box, so that the beginning may be the words before it. */
const halfNamed = (list, names) => list.items.some((r) => BOXES.has(r.type) && words(r.name) && names.some((n) => words(n).endsWith(` ${words(r.name)}`)));

/** "Date from": a box called from, which stands right of the word Date or under it. */
function withLabel(list, names) {
  const near = (l, r) => (level(l, r) && left(r) >= right(l) - 6 && left(r) - right(l) < 420) || (r.y > l.y && r.y - l.y < 90 && left(r) < right(l) + 420 && right(r) > left(l) - 6);
  for (const name of names.map(words)) {
    const some = list.items.filter((r) => {
      const own = BOXES.has(r.type) && words(r.name);
      if (!own || !name.endsWith(` ${own}`)) return false;
      return near(only(labels(list, [name.slice(0, -own.length - 1)])) || { x: -1e6, y: -1e6, w: 0, h: 0 }, r);
    });
    if (some.length === 1) return some[0];
  }
  return null;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ABROAD = [['januar', 'janvier', 'enero'], ['februar', 'fevrier', 'febrero'], ['marz', 'maerz', 'mars', 'marzo'], ['avril', 'abril'], ['mai', 'mayo'], ['juni', 'juin', 'junio'], ['juli', 'juillet', 'julio'], ['aout', 'agosto'], ['septembre', 'septiembre'], ['oktober', 'octobre', 'octubre'], ['novembre', 'noviembre'], ['dezember', 'decembre', 'diciembre']];
const monthOf = (w) => { const i = MONTHS.findIndex((m, k) => m === w || (w.length >= 3 && m.startsWith(w)) || ABROAD[k].includes(w)); return i < 0 ? 0 : i + 1; };
const PART = /^(?:(day|tag|jour|dia|dd|tt)|(month|monat|mois|mes|mm)|(year|jahr|annee|ano|yyyy|jjjj|yy)|(hours?|stunden?|heures?|horas?|hh)|(minutes?|minuten?|minutos?)|(am pm|a m p m|meridiem|ampm))\b/;
const KINDS = ['day', 'month', 'year', 'hour', 'minute', 'half'];

/** What a date is made of, or null. @param order of its boxes on the screen, which settles 3/4 */
function readDate(text, order) {
  const iso = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(text);
  if (iso) return check({ year: +iso[1], month: +iso[2], day: +iso[3] });
  const said = plain(text).split(' ').filter(Boolean).filter((w) => !/^(?:of|the|de|der|den)$/.test(w)).map((w) => w.replace(/^(\d+)(?:st|nd|rd|th|er)$/, '$1'));
  const named = said.filter((w) => monthOf(w)), nums = said.filter((w) => /^\d+$/.test(w));
  if (named.length > 1 || said.length !== named.length + nums.length) return null;
  const year = nums.find((n) => n.length === 4), rest = nums.filter((n) => n !== year).map(Number);
  if (named.length) return rest.length === 1 ? check({ day: rest[0], month: monthOf(named[0]), year: year && +year }) : null;
  if (rest.length !== 2) return null;
  const monthFirst = rest[1] > 12 || (rest[0] <= 12 && order.indexOf('month') < order.indexOf('day'));
  return check(monthFirst ? { month: rest[0], day: rest[1], year: year && +year } : { day: rest[0], month: rest[1], year: year && +year });
}
/** 14:30, 2.30 pm, 9 o'clock. @param half whether there is a box for am and pm, so that the hours go to twelve */
function readTime(text, half) {
  const m = /^\s*(?:at\s+)?(\d{1,2})(?:[:.h]\s*(\d{2}))?\s*(?:uhr|o['’]?clock)?\s*(?:([ap])\.?\s*m\.?)?\s*$/i.exec(text);
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59 || (m[3] && (+m[1] > 12 || +m[1] < 1))) return null;
  const hour = m[3] ? (+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) : +m[1];
  return { hour: half ? hour % 12 || 12 : hour, minute: m[2] || '00', half: hour < 12 ? 'AM' : 'PM' };
}
const check = (d) => (d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 31 ? d : null);

/** Whether there are boxes for the parts of a date at all. */
const spread = (list) => list.items.filter((r) => BOXES.has(r.type) && PART.test(words(r.name))).length > 1;

/** "Theme: Dark" where Dark is one of the round buttons under the word Theme. */
function choiceOf(list, names, text) {
  const all = list.items.filter((r) => r.type === RADIO && words(r.name) === words(text)), homes = [...labels(list, names), ...(list.spots || []).filter((r) => r.type !== RADIO && names.some((n) => words(n) === words(r.name)))];
  const far = (r) => Math.min(...homes.map((h) => (r.y > h.y - Math.max(h.h, r.h) / 2 - 4 ? r.y - h.y + Math.abs(r.x - h.x) / 8 : Infinity)));
  const some = homes.length ? all.map((r) => ({ r, d: far(r) })).filter((c) => c.d < 260).sort((a, b) => a.d - b.d) : [];
  return some.length && (some.length === 1 || some[1].d > some[0].d * 1.5 + 20) ? { ...some[0].r, choice: true } : null;
}

/**
 * A date or a time for boxes of their own. @returns [{ box, text }] from the left, { short: what is missing }, or null when there are no such boxes
 */
function dateParts(list, names, text) {
  const wanted = names.map(words);
  let kin = [];
  const homes = [...labels(list, names), ...(list.spots || []).filter((r) => wanted.includes(words(r.name))), ...list.items.filter((r) => wanted.includes(words(r.name)))];
  if (homes.some((r) => BOXES.has(r.type))) return null; // one box takes all of it
  for (const r of list.items) {
    const m = BOXES.has(r.type) && PART.exec(words(r.name));
    if (!m) continue;
    const kind = KINDS[m.slice(1).findIndex(Boolean)], rest = words(r.name).slice(m[0].length).trim();
    const beside = homes.some((h) => Math.abs(h.y - r.y) <= Math.max(h.h, r.h) / 2 + 4 && Math.abs(h.x - r.x) < 480), under = homes.some((h) => r.y > h.y && r.y - h.y < 70 && left(r) < right(h) + 420 && right(r) > left(h) - 6);
    if (wanted.includes(rest)) kin.push({ kind, box: r, at: 0 });
    else if (!rest && (beside || under)) kin.push({ kind, box: r, at: beside ? 1 : 2 });
  }
  const nearest = Math.min(...kin.map((k) => k.at)); // a row further down has words of its own
  kin = kin.filter((k) => k.at === nearest);
  kin.sort((a, b) => a.box.x - b.box.x);
  if (kin.length < 2 || new Set(kin.map((k) => k.kind)).size !== kin.length) return null;
  const clock = kin.some((k) => KINDS.indexOf(k.kind) > 2), dated = kin.some((k) => KINDS.indexOf(k.kind) < 3);
  if (clock && dated) return { short: 'its boxes one by one, each by its own name' };
  const date = clock ? readTime(text, kin.some((k) => k.kind === 'half')) : readDate(text, kin.map((k) => k.kind));
  // A box of its own right beside the words is what is meant, and those of the date are for something else.
  if (!date && list.items.some((r) => BOXES.has(r.type) && !PART.test(words(r.name)) && homes.some((h) => level(h, r) && left(r) >= right(h) - 6 && left(r) - right(h) < 420))) return null;
  if (!date) return { short: clock ? 'a time such as 14:30' : 'a date such as 14 March 1990' };
  if (kin.some((k) => k.kind === 'year') && !date.year) return { short: 'the year as well' };
  return kin.map(({ kind, box }) => ({ box, text: kind === 'month' && box.type === LIST && !/^\d*$/.test((box.value || '').trim()) ? MONTHS[date.month - 1].replace(/^./, (c) => c.toUpperCase()) : String(date[kind]) }));
}

/** Whether it is switched and not typed into. One that has not said yet whether it is on is looked at again, see tick(). */
const isSwitch = (r) => TICKS.has(r.type) || SWITCHES.has(r.type);
module.exports = { switchOf, withLabel, halfNamed, dateParts, spread, choiceOf, readDate, readTime, isSwitch, ON, OFF };
