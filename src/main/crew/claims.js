'use strict';
// What a job has its hands on: files, folders, programs, the clipboard, an account. Two that would change the same thing go
// one after the other, however many places are free. Those that only read, or only search the web, never wait for that.
const FOLDER = /(?:\b(?:my|the|in|from|to|on|sort|tidy|clean|rename|zip|organize|organise) |[\\/])(downloads?|desktop|documents|pictures|photos|music|videos|screenshots)\b(?! (?:pc|computer|background|wallpaper|app))/gi;
// Use the final token as a conservative key. "rename report.pdf" and "move report.pdf"
// must meet even when the verbs, quotation marks or leading directories differ.
const FILE = /([\p{L}\p{N}_.+-]+\.(?:xlsx?|docx?|pptx?|pdf|csv|tsv|txt|md|jpe?g|png|gif|webp|zip|mp[34]|mov|wav|json))\b/giu;
const DOWNLOAD = /\b(?:download|save (?:the |this |a )?(?:attachment|download))\b/i;
const PAPER = /\b(?:the|my|our) ((?:[\p{L}\d-]+ ){1,3})(?:sheet|spreadsheet|workbook|document|doc|slides?|presentation|report file|file)\b/giu;
const CHANGES = /\b(?:rename|move|sort|tidy|clean(?: up)?|organi[sz]e|delete|remove|zip|unzip|compress|save|edit|fill|add|write|put|update|change|replace|merge|split|convert|insert|format|paste|copy|empty|archive|create|make|send|reply|draft)\b/i;
const MAIL = /\b(?:outlook|inbox|my e?-?mails?|send (?:an? )?e?-?mail|reply to)\b/i, DAYS = /\bcalendar\b/i, CLIP = /\b(?:clipboard|paste|copy (?:it|that|this|the text))\b/i;
const ACCOUNT = /\b(?:book|buy|order|reserve|pay|check ?out|basket|cart|sign in|log in|my account|post|subscribe|cancel my)\b/i, SITE = /\b([\w-]+)\.(?:com|org|net|io|co|ca|uk|de|fr)\b/i;
const SAME = { download: 'downloads', photos: 'pictures', screenshots: 'pictures' };
const LOOSE = new Set(['new', 'same', 'whole', 'other', 'first', 'last', 'next', 'finished']);

/** @returns { on: [names], changes } */
function claims({ text = '', title = '', kind = 'hands', project = '', tool = '', alone = false } = {}) {
  const t = `${text}\n${title}`, on = new Set();
  if (kind === 'think') return { on: [], changes: false };
  if (kind === 'craft') {
    // What a tool makes goes into a folder of its own. Only two changes to the same thing meet, or two that need a program which
    // can be open once; and a photo that it reads must not be renamed meanwhile.
    for (const [, name] of t.matchAll(FILE)) on.add(`file ${name.toLowerCase()}`);
    if (project) on.add(`made ${project}`);
    if (alone) on.add(`program ${tool}`);
    return { on: [...on], changes: !!(project || alone) };
  }
  if (DOWNLOAD.test(text)) on.add('folder downloads');
  for (const [, name] of t.matchAll(FILE)) on.add(`file ${name.toLowerCase()}`);
  if (kind === 'web') {
    // Several may search the same site. In an account, one would empty the basket that another fills.
    const account = ACCOUNT.test(text);
    if (account) on.add(`account ${SITE.exec(text)?.[1].toLowerCase() || ''}`.trim());
    return { on: [...on], changes: account || DOWNLOAD.test(text) };
  }
  for (const [, name] of t.matchAll(FOLDER)) on.add(`folder ${SAME[name.toLowerCase()] || name.toLowerCase()}`);
  for (const [, name] of t.matchAll(PAPER)) {
    const words = name.trim().toLowerCase().split(' ').filter((w) => !LOOSE.has(w) && !/^(?:my|the|our|word|excel|a)$/.test(w));
    if (words.length) on.add(`paper ${words.at(-1)}`);
  }
  if (MAIL.test(t)) on.add('mail');
  if (DAYS.test(t)) on.add('calendar');
  if (CLIP.test(t)) on.add('clipboard');
  return { on: [...on], changes: CHANGES.test(text) || DOWNLOAD.test(text) };
}

const of = (job) => (job.claims && job.claims.for === job.text ? job.claims : (job.claims = { ...claims(job), for: job.text }));
/** What two jobs would both have their hands on, or ''. */
function clash(a, b) {
  const x = of(a), y = of(b);
  if (!x.changes && !y.changes) return '';
  return x.on.find((w) => y.on.includes(w)) || '';
}

const URGENT = /\b(?:urgent(?:ly)?|asap|as soon as possible|right away|immediately|at once|quickly|hurry|first thing|emergency|in the next \w+ minutes|within (?:the|an|\d+) (?:hour|minutes?))\b/i;
const LENGTH = { think: 1, pc: 2, web: 3, craft: 4 };
const PATIENT_MS = 3 * 60e3, USUAL_MS = 30e3; // what one step of LENGTH stands for as long as nothing was measured
/** Which of those that wait for a place goes first: what they put first, what is urgent, what most of the wish still has to wait for, and then the shorter. Nobody waits for ever behind shorter ones. */
function byTurn(jobs, { waited = () => 0, takes = () => null, now = Date.now() } = {}) {
  // One they have asked about is one they wait for. How long each takes is measured where it is known, see ./pace.js.
  const rank = (j) => [-(j.sooner || 0), -Number(URGENT.test(j.text)), -Number(!!j.awaitedByThem), -Number(waited(j)), now - (j.since || now) > PATIENT_MS ? 0 : takes(j) ?? (LENGTH[j.kind] || 2) * USUAL_MS];
  return jobs.map((j, i) => ({ j, i, r: rank(j) })).sort((a, b) => a.r.map((x, k) => x - b.r[k]).find(Boolean) || a.i - b.i).map(({ j }) => j);
}

module.exports = { claims, clash, byTurn, URGENT, LENGTH };
