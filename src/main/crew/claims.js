'use strict';
// What a job has its hands on: files, folders, programs, the clipboard, an account. Two that would change the same thing go
// one after the other, however many places are free. Those that only read, or only search the web, never wait for that.
const FOLDER = /\b(?:my|the|in|from|to|on) (downloads?|desktop|documents|pictures|photos|music|videos|screenshots)\b(?! (?:pc|computer|background|wallpaper|app))/gi;
const FILE = /(?:["“]([^"”]{2,60}\.\w{2,4})["”]|\b([\w-]+(?:[ _-][\w-]+){0,3}\.(?:xlsx?|docx?|pptx?|pdf|csv|txt|md|jpe?g|png|zip)))\b/gi;
const PAPER = /\b(?:the|my|our) ((?:[\p{L}\d-]+ ){1,3})(?:sheet|spreadsheet|workbook|document|doc|slides?|presentation|report file|file)\b/giu;
const CHANGES = /\b(?:rename|move|sort|tidy|clean(?: up)?|organi[sz]e|delete|remove|zip|unzip|compress|save|edit|fill|add|write|put|update|change|replace|merge|split|convert|insert|format|paste|copy|empty|archive|create|make|send|reply|draft)\b/i;
const MAIL = /\b(?:outlook|inbox|my e?-?mails?|send (?:an? )?e?-?mail|reply to)\b/i, DAYS = /\bcalendar\b/i, CLIP = /\b(?:clipboard|paste|copy (?:it|that|this|the text))\b/i;
const ACCOUNT = /\b(?:book|buy|order|reserve|pay|check ?out|basket|cart|sign in|log in|my account|post|subscribe|cancel my)\b/i, SITE = /\b([\w-]+)\.(?:com|org|net|io|co|ca|uk|de|fr)\b/i;
const SAME = { download: 'downloads', photos: 'pictures', screenshots: 'pictures' };
const LOOSE = new Set(['new', 'same', 'whole', 'other', 'first', 'last', 'next', 'finished']);

/** @returns { on: [names], changes } */
function claims({ text = '', title = '', kind = 'hands' } = {}) {
  const t = `${text}\n${title}`, on = new Set();
  if (kind === 'think') return { on: [], changes: false };
  if (kind === 'web') {
    // Several may search the same site. In an account, one would empty the basket that another fills.
    if (ACCOUNT.test(text)) on.add(`account ${SITE.exec(text)?.[1].toLowerCase() || ''}`.trim());
    return { on: [...on], changes: on.size > 0 };
  }
  for (const [, name] of t.matchAll(FOLDER)) on.add(`folder ${SAME[name.toLowerCase()] || name.toLowerCase()}`);
  for (const [, a, b] of t.matchAll(FILE)) on.add(`file ${(a || b).toLowerCase()}`);
  for (const [, name] of t.matchAll(PAPER)) {
    const words = name.trim().toLowerCase().split(' ').filter((w) => !LOOSE.has(w) && !/^(?:my|the|our|word|excel|a)$/.test(w));
    if (words.length) on.add(`paper ${words.at(-1)}`);
  }
  if (MAIL.test(t)) on.add('mail');
  if (DAYS.test(t)) on.add('calendar');
  if (CLIP.test(t)) on.add('clipboard');
  return { on: [...on], changes: CHANGES.test(text) };
}

const of = (job) => (job.claims?.for === job.text ? job.claims : (job.claims = { ...claims(job), for: job.text }));
/** What two jobs would both have their hands on, or ''. */
function clash(a, b) {
  const x = of(a), y = of(b);
  if (!x.changes && !y.changes) return '';
  return x.on.find((w) => y.on.includes(w)) || '';
}

const URGENT = /\b(?:urgent(?:ly)?|asap|as soon as possible|right away|immediately|at once|quickly|hurry|first thing|emergency|in the next \w+ minutes|within (?:the|an|\d+) (?:hour|minutes?))\b/i;
const LENGTH = { think: 1, pc: 2, web: 3 };
const PATIENT_MS = 3 * 60e3;
/** Which of those that wait for a place goes first: what they put first, what is urgent, what others wait for, and then the shorter. Nobody waits for ever behind shorter ones. */
function byTurn(jobs, { waited = () => 0, now = Date.now() } = {}) {
  const rank = (j) => [-(j.sooner || 0), -Number(URGENT.test(j.text)), -Number(waited(j) > 0), now - (j.since || now) > PATIENT_MS ? 0 : LENGTH[j.kind] || 2];
  return jobs.map((j, i) => ({ j, i, r: rank(j) })).sort((a, b) => a.r.map((x, k) => x - b.r[k]).find(Boolean) || a.i - b.i).map(({ j }) => j);
}

module.exports = { claims, clash, byTurn, URGENT };
