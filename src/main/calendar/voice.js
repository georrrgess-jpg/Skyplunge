'use strict';
// Only a calendar request can turn a phrase into an event. Names, places and
// notes stay in the private page even if a date still needs clarification.
const { tidy } = require('../language');
const { MONTH_FIRST, CLOCK24 } = require('../tasks/skill');
const { pull, settle, dayKey, nextAfter, readSpan, cap, MINUTE } = require('../tasks/when');
const { between } = require('../connect/agenda');
const { at, event, alerts } = require('./events');

const local = /\b(?:on|in|into|to) (?:(?:the|my|your|local|bob'?s|own) )*calendar\b/i;
const open = /^(?:(?:open(?: up)?|show(?: me)?|pull up|bring up|go to|view|launch|display|see|pop up|take me to) )?(?:(?:the|my|your|local|bob'?s|own) )*calendar(?: up| page)?(?: (?:in )?(month|week|agenda)(?: view)?)?(?: (?:in )?full ?screen)?$/i;
const elsewhere = /\b(?:google|outlook|icloud|microsoft|apple|windows) calendar\b|\b(?:invite|email|send|text (?:him|her|them)|call me|remind me to|share|notify .+ that)\b/i;
const dateWords = /\b(?:today|tonight|tomorrow|yesterday|every|daily|weekly|weekdays?|monthly|yearly|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}|\d{4}-\d\d-\d\d)\b/i;
const task = /\b(?:reminders?|alarms?|timers?|tasks?|to[ -]?dos?|checklist|shopping list|my list|grocery list|playlist|countdown|sticky note|widget|spreadsheet|a (?:row|column|line|sentence|slide|paragraph))\b/i;
const computer = /\b(?:restart|shut ?down|reboot|hibernate|log off|sign out|launch|open|turn off|turn on|run a script|press enter|close the window|download|back up|delete|cancel|automate)\b/i;

function entry(words, now, color) {
  let minutes = 60, alert = null, place = '';
  let text = words.replace(/^(?:(?:my|an?|the|our) )+/i, '').replace(/^(?:new )?(?:calendar )?(?:event|entry) (?:called |named |for )?/i, '')
    .replace(/\bfor (?=(?:today|tonight|tomorrow|this|next|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:the )?\d+(?:st|nd|rd|th)?|january|february|march|april|may|june|july|august|september|october|november|december)\b)/ig, 'on ')
    .replace(/[, ]+(?:and )?remind me (.+) (?:before(?:hand)?|early|in advance)$/i, (_, span) => {
      const size = readSpan(span);
      alert = size?.days === 1 ? 1440 : size?.ms / MINUTE;
      return '';
    });
  // Never interpret a duration as another date.
  text = text.replace(/ (?:for|on) ((?:[\w-]+ ){1,2}(?:minutes?|mins?|hours?))$/i, (all, size) => {
    const span = readSpan(size);
    if (!span?.ms) return all;
    minutes = span.ms / MINUTE;
    return '';
  });
  const allDay = /\ball[- ]day\b/i.test(text);
  text = text.replace(/\ball[- ]day\b/i, '').replace(/\s+/g, ' ').trim();
  const hours = between(text.toLowerCase());
  if (hours) {
    minutes = hours.to - hours.from;
    text = text.replace(/\b(?:between|from) [\d:. apm]+ (?:and|to|until|till) (?:[\d:. apm]+|noon)/i, 'at ' +
      String(Math.floor(hours.from / 60)).padStart(2, '0') + ':' + String(hours.from % 60).padStart(2, '0') + ' ');
  }
  const options = { now, monthFirst: MONTH_FIRST(), h24: CLOCK24() };
  let got = pull(text.trim(), options);
  const last = !got.found && /^(.+) (at|in|with) ([\p{L}][\p{L}\d'& .-]{1,90})$/iu.exec(text);
  if (last) {
    got = pull(last[1], options);
    if (last[2].toLowerCase() === 'with') got.rest += ' with ' + last[3];
    else place = last[3];
  }
  const title = cap(got.rest.replace(/^(?:for|called|named) /i, '').replace(/ (?:on|for)$/i, '').trim());
  const { spec } = got;
  if (!got.found || !title || !alerts.includes(alert) || dateWords.test(title) ||
      spec.clock?.length > 1 || (allDay && spec.clock) || spec.sooner || spec.soft ||
      /\b(?:at \d|\d{1,2}:\d\d|\d{1,2}\s?[ap]\.?m|and then|last week|until|remind me)\b/i.test(title)) return;
  if (!spec.part && /\b(dinner|party|supper)\b/i.test(title) && spec.clock?.length && !spec.clock[0].half && !spec.clock[0].sure) spec.part = 'evening';
  const { when, guessed } = settle(spec, options);
  if (!when || when.times?.length > 1) return;
  const repeat = when.type === 'once' || when.type === 'at' ? 'once' :
    when.type === 'day' && when.n === 1 ? 'daily' :
    when.type === 'week' && when.n === 1 && when.days.length === 1 ? 'weekly' :
    when.type === 'week' && when.n === 1 && when.days.join() === '1,2,3,4,5' ? 'weekdays' :
    when.type === 'month' && when.n === 1 && when.dom > 0 ? 'monthly' :
    when.type === 'year' ? 'yearly' : null;
  const start = repeat && nextAfter(when, now);
  if (!start) return;
  const date = new Date(start);
  if (when.times && !guessed && when.times[0] !== date.getHours() * 60 + date.getMinutes()) return;
  return event({ title, place, day: dayKey(date), time: guessed || allDay ? '' : at(date), minutes, alert, color, repeat,
    until: when.until ? dayKey(new Date(when.until)) : '' });
}

function command(text) {
  if (typeof text !== 'string' || text.length > 600) return;
  const words = tidy(text).replace(/[?!.]+$/, '').trim();
  const page = open.exec(words);
  if (page) return { mode: page[1]?.toLowerCase(), full: /full ?screen$/i.test(words) };
  const add = /^(?:add|schedule|put|create|make|set up|pencil in|enter) (.+)$/i.exec(words);
  if (!add || elsewhere.test(words) || task.test(words)) return;
  const explicit = local.test(words) || /\bcalendar (?:event|entry)\b/i.test(words);
  const named = /\b(?:appointments?|meeting|event)\b/i.test(add[1]);
  if (!explicit) {
    if (computer.test(words) || /\b(?:on|to|in) (?:the |my )?(?:list|table|board|document|sheet|note|file|contacts?|shopping|cart|desktop|screen)\b/i.test(words)) return;
    if (!named && !(/^(?:add|schedule|pencil in) /i.test(words) && dateWords.test(words))) return;
    if (named && !dateWords.test(words) && !/\b(?:at|for|on|tomorrow|today|noon|midnight|\d{1,2}:\d\d)\b|\b(?:appointment|event|meeting)$/i.test(words)) return;
  }
  return { words: add[1].replace(local, '').replace(/\s+/g, ' ').trim() };
}
module.exports = { command, entry };
