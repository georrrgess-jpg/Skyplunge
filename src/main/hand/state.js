'use strict';
// What a short remark may be about, for the model that gets it: the reminder that has just rung, those of today, the files he has
// just listed, in their order. "Not now, after lunch", "the second one", "I've just had that one" mean nothing to somebody who
// was not told. Each line goes along only with words that can be about it. Titles and names are content.
const path = require('path');
const { whenText } = require('../tasks/when');
const { tame } = require('../outside');

const RANG_MS = 45 * 60e3, DAY_MS = 24 * 3600e3, MOST = 5;
const ABOUT_TASKS = /\b(?:remind(?:ers?|ed|ing)?|alarms?|tablets?|pills?|medicine|appointments?|tonight|forget|forgot)\b/i;
// Said of what has rung: put off, done, or what was it.
const ABOUT_RING = /\b(?:later|now|after|before|tomorrow|tonight|until|minutes?|hours?|half|done|did|had|took|taken|already|it|that|this|what|make|at \w+|skip|stop|okay|snooze|again)\b/i;
const ABOUT_FILES = /\b(?:it|that|this|them|those|these|one|ones|first|second|third|fourth|last|other|new(?:er|est)|old(?:er|est)|latest|files?|documents?|pdfs?|there|open|copy|move|rename|print|send|attach)\b/i;
const quote = (s) => tame(String(s).replace(/["“”]/g, '\'').replace(/\s+/g, ' ').trim().slice(0, 90));

/**
 * @param on { tasks: what is on his list, next(t) → ms of its next moment, files: [{ name, path }] he has just listed, now }
 * @returns lines without an end of their own, or []
 */
function state(text, { tasks = [], next = () => null, files = [], now = Date.now() } = {}) {
  const out = [], t = String(text || '');
  if (t.length > 200) return out;
  const open = tasks.filter((x) => !x.done && !x.prompt), say = (x) => `"${quote(x.title)}"${x.when ? `, ${whenText(x.when, { now })}` : ''}`;
  const rang = open.filter((x) => x.rang && now - x.rang < RANG_MS).sort((a, b) => b.rang - a.rang).slice(0, 2);
  const due = ABOUT_TASKS.test(t) ? open.filter((x) => !rang.includes(x)).map((x) => ({ x, at: next(x) })).filter((d) => d.at && d.at - now < DAY_MS).sort((a, b) => a.at - b.at).slice(0, MOST).map((d) => d.x) : [];
  if (rang.length && ABOUT_RING.test(t)) out.push(`Rang just now: ${rang.map(say).join('; ')}`);
  if (due.length) out.push(`Reminders of the next 24 hours: ${due.map(say).join('; ')}`);
  if (rang.length || due.length) {
    const last = [...rang, ...due].filter((x) => x.last?.at && now - x.last.at < 2 * DAY_MS);
    if (last.length) out.push(`Rang last: ${last.map((x) => `"${quote(x.title)}" ${new Date(x.last.at).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}`).join('; ')}. Whether it was done then nobody has said`);
    out.push('`task WHEN | the same TITLE` moves one, `task done | TITLE` ticks it off');
  }
  if (files.length > 1 && ABOUT_FILES.test(t)) out.push(`Files just listed for them, in this order: ${files.slice(0, 8).map((f, i) => `${i + 1}. ${quote(f.path ? `${path.basename(path.dirname(f.path))}/${path.basename(f.path)}` : f.name)}`).join('; ')}`);
  return out;
}

module.exports = { state };
