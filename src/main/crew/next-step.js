'use strict';
// The step that comes after a finished job, by what is in it and not by what kind of file it could be. A deadline wants a
// reminder before it, a packing list wants to be ticked off, a clear pick wants its page. Read on this PC, without a model.
// What stands in the text may come from the web: it only ever fills in a date or the lines of a list, never a wish.
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = `(${MONTHS.join('|')}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.?`;
const DATE = new RegExp(`\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (20\\d\\d))?|\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b(?:,? (20\\d\\d))?`, 'gi');
const DUE = /\b(?:due|deadlines?|by|until|before|no later than|latest|filing|file|submit|submission|expires?|expiry|closes?|closing|ends?|last day|apply|applications?|register|registration|pay(?:ment|able)?|renew\w*|valid)\b/i;
const NOT_DUE = /\b(?:as of|updated|published|posted|since|released|launched|last checked|checked on|prices? (?:from|of)|was (?:born|founded)|copyright)\b/i;
const DAY = 86400e3;

const clean = (s) => String(s).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#<>|]/g, '').replace(/\s+/g, ' ').trim();
const dayText = (at) => new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

/** The next date in it by which something has to be done, at noon of that day, or 0. */
function deadline(text, now) {
  const found = [];
  for (const sentence of String(text).split(/(?<=[.!?;])(?<!\b(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\.)\s+|\n+/i)) {
    if (!DUE.test(sentence) || NOT_DUE.test(sentence)) continue;
    for (const m of sentence.matchAll(DATE)) {
      const month = MONTHS.findIndex((x) => x.startsWith((m[1] || m[5]).toLowerCase().slice(0, 3))), d = Number(m[2] || m[4]), year = Number(m[3] || m[6]) || 0;
      let at = new Date(year || new Date(now).getFullYear(), month, d, 12);
      if (at.getMonth() !== month) continue;
      if (!year && at.getTime() < now) at = new Date(at.getFullYear() + 1, month, d, 12);
      if (at.getTime() > now + 1.5 * DAY && at.getTime() < now + 370 * DAY) found.push(at.getTime());
    }
  }
  return found.length ? Math.min(...found) : 0;
}

/** The lines of a list, when the text is one list and little else. */
function items(text) {
  const lines = String(text).split('\n').map((l) => /^\s{0,3}(?:[-*•]|\d{1,2}[.)])\s+(?:\[[ x]\]\s*)?(.+)$/.exec(l)?.[1]).filter(Boolean).map((l) => clean(l).slice(0, 80)).filter(Boolean);
  return lines.length >= 3 && lines.length <= 40 ? lines : [];
}
const TO_TICK = /\b(?:packing|check ?list|shopping|groceries|to-?dos?|things to (?:do|bring|buy|pack)|what to (?:pack|bring|buy)|steps? to|bring|pack for)\b/i;

/** "The Clara is the best value": the page that has this name in its title, if one of them clearly has. */
function pageOf(line, text, sources) {
  const pick = /^(?:my pick(?: is|:)|go (?:for|with)|get|take|i(?:'|’)d (?:go for|take|get|pick)|the best (?:one )?is)\s+(?:the )?(.{3,50}?)(?:[,.:;]| because| for | as |$)|^(?:the )?(.{3,50}?) (?:is|are|comes out|wins|offers|has) (?:the |your )?(?:best|clear|cheapest|better|top|ahead|on top)/i.exec(clean(line));
  const names = (pick?.[1] || pick?.[2] || '').match(/(?:\p{Lu}|\d)[\p{L}\p{N}-]{1,}/gu)?.map((w) => w.toLowerCase()).filter((w) => w !== 'the') || [];
  if (!names.length) return null;
  const links = [...[...String(text).matchAll(/\[([^\]]{2,120})\]\((https:\/\/[^)\s]+)\)/g)].map(([, title, url]) => ({ title, url })), ...sources];
  const fit = links.filter(({ title = '', url = '' }) => /^https:\/\//.test(url) && names.every((n) => `${title} ${decodeURIComponentSafe(url)}`.toLowerCase().includes(n)));
  const [one] = fit;
  if (!one) return null;
  try {
    return { name: clean(pick[1] || pick[2]), url: one.url, site: new URL(one.url).hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

const PLANNED = /^#{1,4}\s*(?:\*\*)?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gim;

/**
 * @param p the finished job: { title, ask, line, result, show }  @param sources [{ title, url }]
 * @returns null or { kind, question, ... }: `request` as their own words, or what is needed to do it here (`at`, `items`, `url`)
 */
function stepOf(p, { sources = [], now = Date.now() } = {}) {
  const { type, table } = p.show || {}, ask = p.ask || '', text = `${p.line || ''}\n${p.result || ''}`, title = clean(p.title || '').slice(0, 60);
  if (type === 'letter' && /\be-?mail\b/i.test(ask)) return { kind: 'mail', question: 'Should I put it in a new mail, as a draft?', request: `Put the mail from “${p.title}” into a new mail as a draft. Do not send it` };
  // A deadline only where they asked about one, or where it is a short answer: a long report is full of dates.
  const due = type !== 'letter' && (/\b(?:when|deadlines?|due|until|expires?|last day|apply|register|renew)\b/i.test(ask) || text.length < 500) && deadline(text, now);
  if (due) {
    const before = due - now > 12 * DAY ? 7 : due - now > 4 * DAY ? 2 : 1, at = new Date(due - before * DAY);
    at.setHours(9, 0, 0, 0);
    if (at.getTime() > now) return { kind: 'reminder', question: `Should I remind you on ${dayText(at)}, ${before === 7 ? 'a week' : before === 2 ? 'two days' : 'the day'} before?`, at: at.getTime(), title: `${title}: ${dayText(due)}` };
  }
  const lines = TO_TICK.test(`${ask} ${title}`) ? items(p.result) : [];
  if (lines.length) return { kind: 'list', question: 'Should I put it on your screen to tick off?', title, items: lines };
  if ((String(p.result).match(PLANNED) || []).length >= 2) return { kind: 'calendar', question: 'Should I put the days in your calendar?', request: `put the days of “${p.title}” in my calendar, each with what is planned` };
  const page = /\b(?:compare|best|which|cheapest|find|recommend|better)\b/i.test(ask) && pageOf(p.line, p.result, sources);
  if (page) return { kind: 'page', question: `Should I open the page of the ${page.name} at ${page.site}?`.replace(/the the /i, 'the '), url: page.url };
  if (type === 'letter' || type === 'report') return { kind: 'document', question: 'Should I save it as a Word document?', request: `save “${p.title}” as a Word document` };
  if (table?.rows.length > 2) return { kind: 'sheet', question: 'Should I save it as an Excel sheet?', request: `save “${p.title}” as an Excel sheet` };
  if (/\b(?:gifts?|presents?|products?|things to buy|buy)\b/i.test(ask) && items(p.result).length) return { kind: 'shops', question: 'Should I find out where to get them?', request: `find out where to buy what is in “${p.title}”, with prices` };
  return null;
}

module.exports = { stepOf, deadline, items };
