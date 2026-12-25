'use strict';
// "That contract from last week", "the latest proposal", "the budget spreadsheet": what a
// question says about the document itself, and not about what is written in it.
const { dayOf } = require('../connect/days');

const DAY = 86400e3;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, 'a couple of': 2, 'a few': 3, 'some': 3 };

const KINDS = [
  { name: 'PDF', said: /\bpdfs?\b/i, is: /\.pdf$/i },
  { name: 'Word document', said: /\bword (?:documents?|docs?|files?)\b|\bdocx\b/i, is: /\.(?:docx?|odt|rtf)$/i },
  { name: 'spreadsheet', said: /\b(?:excel|xlsx) ?(?:files?|sheets?|documents?|tables?)?\b|\bspread ?sheets?\b|\bworkbooks?\b/i, is: /\.(?:xlsx?|xlsm|csv|tsv|ods)$/i },
  { name: 'presentation', said: /\bpower ?points?(?: (?:files?|presentations?))?\b|\bpresentations?\b|\bslide ?(?:deck|show)s?\b|\bslides\b|\bdecks?\b/i, is: /\.(?:pptx?|odp)$/i },
  { name: 'text file', said: /\btext (?:files?|documents?)\b|\btxt\b/i, is: /\.(?:txt|md|markdown)$/i },
];

const PAPERS = 'leases?|contracts?|agreements?|polic(?:y|ies)|warrant(?:y|ies)|manuals?|handbooks?|invoices?|receipts?|resumes?|cv|wills?|quotes?|offers?|statements?|minutes|syllabus|itinerar(?:y|ies)|proposals?|budgets?|reports?|thesis|essays?|notes?|letters?|recipes?|diar(?:y|ies)|journals?|tax returns?|payslips?|presentations?|slides|decks?|plans?|bills?|scripts?|cover letters?|summar(?:y|ies)|brochures?|flyers?|certificates?|tickets?|boarding pass(?:es)?|business plans?|spec(?:s|ifications?)?|memos?|surveys?|transcripts?';
const THINGS = `(?:files?|documents?|docs?|papers?|paperwork|pdfs?|spread ?sheets?|excel (?:files?|sheets?)|workbooks?|(?:word|text) (?:files?|documents?|docs?)|power ?points?|${PAPERS})`;
const VERSION = 'versions?|drafts?|cop(?:y|ies)|editions?';

const WHEN = [
  // said, what it spans, and the days and names that stand for it in a title
  [/\b(?:earlier )?today(?:'s)?\b|\bthis (?:morning|afternoon|evening)(?:'s)?\b|\bjust now\b|\bjust (?=downloaded|saved|made|wrote|written|got|scanned|finished)/i, (now) => [dayOf(now), dayOf(now, 1)]],
  [/\byesterday(?:'s| morning| afternoon| evening| night)?\b|\blast night\b/i, (now) => [dayOf(now, -1), dayOf(now)]],
  [/\b(?:the )?other day\b|\brecently\b|\blately\b|\b(?:a )?(?:few|couple of) days ago\b|\bin the (?:last|past) (?:few |couple of )?days\b/i, (now) => [dayOf(now, -8), dayOf(now, 1)]],
  [/\b(?:earlier )?this week(?:'s)?\b/i, (now) => [week(now), dayOf(now, 1)]],
  // "Last week" is the one before this one, or simply some days ago.
  [/\b(?:the |in the )?(?:last|past|previous) week(?:'s)?\b|\ba week ago\b/i, (now) => [dayOf(week(now), -7), Math.max(+week(now), +dayOf(now, -4))]],
  [/\blast weekend(?:'s)?\b/i, (now) => [dayOf(week(now), -2), dayOf(week(now), 1)]],
  [/\b(?:earlier )?this month(?:'s)?\b/i, (now) => [month(now, 0), dayOf(now, 1)]],
  [/\b(?:the |in the )?(?:last|past|previous) month(?:'s)?\b|\ba month ago\b/i, (now) => [month(now, -1), month(now, 0)], (now) => [MONTHS[month(now, -1).getMonth()]]],
  [/\b(?:earlier )?this year(?:'s)?\b/i, (now) => [new Date(year(now), 0, 1), dayOf(now, 1)], (now) => [String(year(now))]],
  [/\b(?:the |in the )?(?:last|past|previous) year(?:'s)?\b|\ba year ago\b/i, (now) => [new Date(year(now) - 1, 0, 1), new Date(year(now), 0, 1)], (now) => [String(year(now) - 1)]],
  [/\b(an?|one|two|three|four|five|six|\d{1,2}|a couple of|a few|some) (day|week|month|year)s? ago\b/i, (now, m) => {
    const n = COUNT[m[1].toLowerCase()] ?? Number(m[1]), unit = m[2].toLowerCase();
    if (unit === 'day') return [dayOf(now, -n - 1), dayOf(now, -n + 1)];
    if (unit === 'week') return [dayOf(now, -7 * n - 5), dayOf(now, -7 * n + 5)];
    if (unit === 'month') return [dayOf(new Date(year(now), new Date(now).getMonth() - n, new Date(now).getDate()), -21), dayOf(new Date(year(now), new Date(now).getMonth() - n, new Date(now).getDate()), 21)];
    return [new Date(year(now) - n, 0, 1), new Date(year(now) - n + 1, 0, 1)];
  }, (now, m) => (m[2].toLowerCase() === 'month' ? [MONTHS[new Date(year(now), new Date(now).getMonth() - (COUNT[m[1].toLowerCase()] ?? Number(m[1])), 1).getMonth()]] : m[2].toLowerCase() === 'year' ? [String(year(now) - (COUNT[m[1].toLowerCase()] ?? Number(m[1])))] : [])],
  [new RegExp(`\\b(?:from |on |dated |of )?(?:last |this )?(${DAYS.join('|')})(?:'s)?\\b`, 'i'), (now, m) => {
    const back = (new Date(now).getDay() - DAYS.indexOf(m[1].toLowerCase()) + 7) % 7 || 7;
    return [dayOf(now, -back), dayOf(now, 1 - back)];
  }],
];
const NAMED = new RegExp(`\\b(?:(${MONTHS.join('|')})(?: (?:of )?((?:19|20)\\d\\d))?|((?:19|20)\\d\\d))\\b`, 'i');
const NAMED_FIRM = new RegExp(`\\b(?:from|of|in|dated|for) (?:(${MONTHS.join('|')})(?: (?:of )?((?:19|20)\\d\\d))?|((?:19|20)\\d\\d))\\b`, 'i');

const year = (now) => new Date(now).getFullYear();
const month = (now, more) => new Date(year(now), new Date(now).getMonth() + more, 1);
/** Monday of this week. */
const week = (now) => dayOf(now, -((new Date(now).getDay() + 6) % 7));

const OLD = new RegExp(`\\b(?:oldest|earliest|original|very first|first (?=(?:[\\p{L}-]+ ){0,2}?(?:${VERSION}|${THINGS})\\b))`, 'iu');
const NEW = new RegExp(`\\b(?:latest|newest|most recent|recent|current|final|last (?=(?:[\\p{L}-]+ ){0,2}?(?:${VERSION}|${THINGS})\\b))`, 'iu');
// The time is that of the document: "from last week", "I wrote yesterday", "last year's budget".
const OF_IT = /\b(?:from|of|dated|saved|written|made|changed|edited|created|updated|sent|got|signed|downloaded|scanned) (?:it )?(?:on |in |during |around |about |sometime )*$|\b(?:i|we)(?:'ve| have| had)? (?:just )?(?:wrote|made|saved|changed|edited|created|updated|worked on|was working on|were working on|got|had|had open|opened|downloaded|scanned|signed|finished|started|sent|received|used|looked at|read)\b[^.]{0,30}$/i;
const DID = /\b(?:i|we)(?:'ve| have| had)? (?:just )?(?:wrote|written|made|saved|changed|edited|created|updated|worked on|(?:was|were) working on|got|had open|had|opened|downloaded|scanned|signed|finished|started|received|used|looked at)(?: (?:it|them|that))?\b/gi;

/**
 * @returns { text: the question without what is about the document itself, kind: { name, is, firm } or null,
 *            when: { from, to, names, firm } or null, order: 'new' | 'old' | '', downloads }
 */
function clues(question, now = Date.now()) {
  let text = question.replace(/[‘’]/g, "'"), when = null, kind = null, order = '';
  const asks = /^\s*(?:what|when|how|who|why|does|did|is|are|can|do)\b/i.test(text);
  for (const [re, spans, names] of WHEN) {
    const m = re.exec(text);
    if (!m) continue;
    const [from, to] = spans(now, m), before = text.slice(0, m.index);
    when = { from: +from, to: +to, names: names?.(now, m) || [], firm: /'s$/.test(m[0]) || OF_IT.test(before) || !asks };
    text = `${before.replace(/\b(?:from|on|of|in|during|dated|around|about|sometime|since)\s+(?:the )?$/i, '')} ${text.slice(m.index + m[0].length)}`;
    break;
  }
  if (!when) {
    // A month or a year may as well stand in the text, so the word stays in the question.
    const m = NAMED.exec(text), late = new Date(now);
    if (m && !(m[1] && /^(?:may|march)$/i.test(m[1]) && !NAMED_FIRM.test(text))) {
      const mon = m[1] ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
      const y = Number(m[2] || m[3]) || (mon > late.getMonth() ? late.getFullYear() - 1 : late.getFullYear());
      when = { from: +new Date(y, Math.max(mon, 0), 1), to: +(mon < 0 ? new Date(y + 1, 0, 1) : new Date(y, mon + 1, 1)), names: [m[1]?.toLowerCase(), m[2] || m[3]].filter(Boolean), firm: false, kept: true };
    }
  }
  if (OLD.test(text)) [order, text] = ['old', text.replace(OLD, ' ')];
  else if (NEW.test(text)) [order, text] = ['new', text.replace(NEW, ' ')];
  if (order) text = text.replace(new RegExp(`\\b(?:${VERSION}) of\\b`, 'i'), ' ');
  const k = KINDS.find((one) => one.said.test(text));
  if (k) {
    kind = { name: k.name, is: k.is, firm: !asks || /^\s*(?:what|which) (?:\w+ ){0,2}/i.exec(text)?.[0].length > text.search(k.said) };
    text = text.replace(k.said, ' ');
  }
  text = text.replace(/\s+/g, ' ').replace(DID, ' ').replace(/\s+/g, ' ').trim();
  return { text, kind, when, order, downloads: /\bdownload(?:s|ed)?\b/i.test(question) };
}

/** How well a time fits: 1 within the days that were named, less the further from them. */
function near(time, { from, to }) {
  if (time >= from && time < to) return 1;
  const off = time < from ? from - time : time - to + 1;
  return Math.exp(-off / Math.max(2 * DAY, (to - from) * 0.35));
}

/** "Proposal v2 (final).docx" and "Proposal v1.docx" are the same paper at two times. */
const family = (name) => name.toLowerCase().replace(/\.\w+$/, '').replace(/[_\-.()[\]]+/g, ' ').replace(/\b(?:v|ver|version|rev|draft|copy|kopie)? ?\d{1,4}\b/g, ' ').replace(/\b(?:final|latest|new|old|draft|copy|edited|updated|signed|clean|v|version)\b/g, ' ').replace(/\s+/g, ' ').trim();

module.exports = { clues, near, family, KINDS, THINGS, PAPERS };
