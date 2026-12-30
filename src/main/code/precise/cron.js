'use strict';
// Lines of cron: whether each field can be, what the line says in plain words, and when it comes next. The step that
// people forget most is told as well: a day of the month AND a weekday mean "or".
const { at } = require('./common');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const three = (l) => l.map((n) => n.slice(0, 3).toUpperCase());
const FIELDS = { second: [0, 59], minute: [0, 59], hour: [0, 23], day: [1, 31], month: [1, 12, three(MONTHS), 1], weekday: [0, 7, three(DAYS), 0] };
const SHORT = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
const LONGEST = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function field(text, kind) {
  const [low, high, names, base] = FIELDS[kind], all = new Set(), called = `the ${kind === 'day' ? 'day of the month' : kind}`;
  const number = (w) => {
    if (/^\d+$/.test(w)) return Number(w);
    const n = names ? names.indexOf(w.toUpperCase()) : -1;
    if (n >= 0) return n + base;
    throw new Error(/^[LW#?]|\d+[LW]|#/.test(w) ? `“${text}” is Quartz or AWS and not cron. Cron has no L, W, # or ?.` : `“${w}” cannot be ${called}. It goes from ${low} to ${high}${names ? `, or ${names[0]} to ${names.at(-1)}` : ''}.`);
  };
  for (const part of text.split(',')) {
    if (!part) throw new Error(`There is a comma too many in “${text}”.`);
    if (part === '?') throw new Error('A ? is only for Quartz and AWS. Write * in cron.');
    const [range, step, more] = part.split('/');
    if (more !== undefined || (step !== undefined && !/^\d+$/.test(step))) throw new Error(`“${part}” is no step. Write */5.`);
    if (step !== undefined && Number(step) === 0) throw new Error('A step of 0 never comes. Write */1 or more.');
    let from = low, to = high;
    if (range !== '*') {
      const ends = range.split('-');
      if (ends.length > 2 || ends.some((e) => !e)) throw new Error(`“${range}” is no range. Write 1-5.`);
      from = number(ends[0]);
      to = ends[1] !== undefined ? number(ends[1]) : step !== undefined ? high : from;
      for (const n of [from, to]) if (n < low || n > high) throw new Error(`${n} cannot be ${called}. It goes from ${low} to ${kind === 'weekday' ? '6 (0 is Sunday)' : high}.`);
      if (from > to && kind === 'weekday' && to === 0) to = 7;
      if (from > to) throw new Error(`The range ${range} runs backwards. Write ${from}-${high},${low}-${to}.`);
    } else if (step !== undefined && Number(step) > high) throw new Error(`*/${step} is more than ${called} can have, so it only comes at ${low}.`);
    for (let n = from; n <= to; n += Number(step || 1)) all.add(kind === 'weekday' ? n % 7 : n);
  }
  return { all: [...all].sort((a, b) => a - b), any: text === '*', text };
}

/** @returns { second?, minute, hour, day, month, weekday, reboot? }; throws what is wrong */
function parse(line) {
  let s = String(line).trim();
  if (s[0] === '@') {
    if (/^@reboot$/i.test(s)) return { reboot: true };
    if (!SHORT[s.toLowerCase()]) throw new Error(`There is no ${s}. Known are ${Object.keys(SHORT).join(', ')} and @reboot.`);
    s = SHORT[s.toLowerCase()];
  }
  if (/^(cron|rate)\(/i.test(s)) throw new Error('cron(…) and rate(…) are written so for AWS only, with six fields and a year at the end.');
  const parts = s.split(/\s+/);
  if (parts.length === 7) throw new Error('Seven fields are Quartz: seconds first and a year at the end. Cron has five: minute, hour, day, month, weekday.');
  if (parts.length !== 5 && parts.length !== 6) throw new Error(`Cron needs five fields (minute, hour, day, month, weekday), here ${parts.length === 1 ? 'is 1' : `are ${parts.length}`}.`);
  if (parts.length === 6 && /^(\*|\d{4}([-,]\d{4})*)$/.test(parts[5]) && parts.includes('?')) throw new Error('This is AWS: six fields with a year at the end, and a ?. Cron has five fields and no ?.');
  const kinds = parts.length === 6 ? ['second', 'minute', 'hour', 'day', 'month', 'weekday'] : ['minute', 'hour', 'day', 'month', 'weekday'];
  const out = Object.fromEntries(parts.map((p, i) => [kinds[i], field(p, kinds[i])]));
  if (out.weekday.any && !out.day.any && !out.month.all.some((m) => out.day.all.some((d) => d <= LONGEST[m - 1]))) throw new Error(`There is no ${MONTHS[out.month.all[0] - 1]} ${out.day.all[0]}, so this never comes.`);
  return out;
}

const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const two = (n) => String(n).padStart(2, '0');
const row = (all, name) => (all.length > 2 && all.at(-1) - all[0] === all.length - 1 ? `${name(all[0])} to ${name(all.at(-1))}` : list(all.map(name)));

/** The line in plain words: "At 09:00, Monday to Friday." */
function say(line) {
  const c = parse(line);
  if (c.reboot) return 'Once, each time the computer starts.';
  const step = (f) => /^(?:\*|0)\/(\d+)$/.exec(f.text)?.[1], m = step(c.minute), h = step(c.hour), sec = c.second && !(c.second.all.length === 1 && c.second.all[0] === 0);
  let when;
  const hours = c.hour.any ? '' : h ? `in every ${nth(Number(h))} hour` : c.hour.all.length > 2 && c.hour.all.at(-1) - c.hour.all[0] === c.hour.all.length - 1 ? `from ${two(c.hour.all[0])}:00 to ${two(c.hour.all.at(-1))}:59` : `in the hour from ${list(c.hour.all.map((x) => `${two(x)}:00`))}`;
  if (c.minute.any || (m && Number(m) === 1)) when = `Every minute${hours && ` ${hours}`}`;
  else if (m) when = `Every ${m} minutes${60 % m ? ' (counted anew each hour)' : ''}${hours && ` ${hours}`}`;
  else if (c.hour.any) when = c.minute.all.length === 1 ? (c.minute.all[0] ? `Every hour at minute ${c.minute.all[0]}` : 'Every hour, on the hour') : `Every hour at the minutes ${row(c.minute.all, String)}`;
  else if (h && c.minute.all.length === 1) when = `Every ${h} hours${24 % h ? ' (counted anew each day)' : ''}${c.minute.all[0] ? `, ${c.minute.all[0]} minutes past the hour` : ''}`;
  else if (c.hour.all.length * c.minute.all.length <= 6) when = `At ${list(c.hour.all.flatMap((x) => c.minute.all.map((y) => `${two(x)}:${two(y)}`)))}`;
  else when = `At the minutes ${row(c.minute.all, String)} ${hours}`;
  if (sec) when = c.second.any ? `Every second, ${when[0].toLowerCase()}${when.slice(1)}` : /\//.test(c.second.text) ? `Every ${c.second.text.split('/')[1]} seconds, ${when[0].toLowerCase()}${when.slice(1)}` : `${when}, at second ${list(c.second.all)}`;
  const day = c.day.any ? '' : /^\*\/(\d+)$/.test(c.day.text) ? `on every ${nth(Number(c.day.text.slice(2)))} day counted from the 1st` : `on the ${row(c.day.all, nth)}`;
  const week = c.weekday.any || c.weekday.all.length === 7 ? '' : c.weekday.all.join() === '1,2,3,4,5' ? 'Monday to Friday' : c.weekday.all.join() === '0,6' ? 'on Saturday and Sunday' : `on ${row(c.weekday.all, (d) => DAYS[d])}`;
  const month = c.month.any || c.month.all.length === 12 ? '' : `in ${row(c.month.all, (x) => MONTHS[x - 1])}`;
  return `${[when, day && week ? `${day} and also ${week}` : day || week || (/^At/.test(when) ? 'every day' : ''), month].filter(Boolean).join(', ')}.`;
}

/** The next times after `from`, in the time of this PC. */
function next(line, from = new Date(), count = 1) {
  const c = parse(line), out = [];
  if (c.reboot) return out;
  const secs = c.second?.all || [0], t = new Date(from.getTime());
  t.setMilliseconds(0);
  t.setSeconds(t.getSeconds() + 1);
  const start = t.getTime(), day = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  for (let n = 0; n < 366 * 9 && out.length < count; n++, day.setDate(day.getDate() + 1)) { // nine years hold each February 29
    if (!c.month.all.includes(day.getMonth() + 1)) continue;
    const d = c.day.all.includes(day.getDate()), w = c.weekday.all.includes(day.getDay());
    if (!(c.day.any ? w : c.weekday.any ? d : d || w)) continue;
    for (const h of c.hour.all) for (const m of c.minute.all) for (const s of secs) {
      const x = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, s);
      if (x.getTime() >= start && x.getHours() === h && out.length < count) out.push(x); // an hour that summer time leaves out does not come
    }
  }
  return out;
}

/** What is wrong with a line, or ''. */
const wrong = (line) => { try { parse(line); return ''; } catch (e) { return e.message; } };

/** A whole crontab: settings, comments and lines with a command. */
function check(text, { name = '' } = {}) {
  const out = [], system = /(^|\/)(cron\.d\/|etc\/crontab)/.test(name);
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const s = raw.trim();
    if (!s || s[0] === '#' || /^[A-Za-z_]\w*\s*=/.test(s)) return;
    const parts = s.split(/\s+/), n = s[0] === '@' ? 1 : 5;
    const bad = parts.length < n ? wrong(s) : wrong(parts.slice(0, n).join(' '));
    if (bad) out.push(at(i + 1, bad));
    else if (parts.length < n + 1 + (system ? 1 : 0)) out.push(at(i + 1, 'The command is missing after the time.'));
    else if (/(^|[^\\])%/.test(parts.slice(n).join(' ')) && /date\b[^|;]*%/.test(s)) out.push(at(i + 1, 'In a crontab % ends the command. Write \\%.'));
  });
  return out;
}

module.exports = { parse, say, next, wrong, check };
