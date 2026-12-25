'use strict';
// A look at the outcome of a job before the user is told of it, without asking the model: whether there are as many as
// were asked for, whether what should stand beside each is there, and whether something was made when something should
// have been. It only speaks up when the words of the job make it plain, and never when the answer says itself why
// something is missing. Whoever does the job hears of it once and can put it right.
const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, dozen: 12 };
const N = `\\d{1,2}|${Object.keys(NUMBERS).join('|')}`;
const count = (w) => Number(w) || NUMBERS[String(w).toLowerCase()] || 0;

// "Find three hotels", "give me the best 5 films", but not "for two people", "in 3 weeks" or "in 200 words".
const WANTED = new RegExp(`\\b(?:find|list|compare|show|give|get|name|collect|pick|suggest|recommend|write|draft|think of|come up with|look up|search for|gather)\\b(?: (?:me|us|the|a|an|out|up|at least|about|around|top|best|cheapest|list of|set of|cheap|good|nice|different|other|first|most|popular|nearest|newest|latest)){0,4} (${N}) (?!(?:or|to|and|of|by|x|-)\\b)([\\p{L}-]+)(?: ([\\p{L}-]+))?`, 'iu');
const MEASURE = /^(?:nights?|days?|weeks?|months?|years?|hours?|minutes?|seconds?|people|persons?|adults?|children|kids|guests?|stars?|words?|pages?|paragraphs?|sentences?|lines?|letters?|dollars?|euros?|pounds?|cents?|percent|miles?|km|kilomet\w+|met\w+|inch(?:es)?|gb|tb|bedrooms?|rooms?|am|pm|o'clock|star|bedroom|night|day|week|hour|minute|word|page|line|paragraph|sentence)$/i;
const ADMITS = /\b(?:only|just|could(?: not|n[’']t)|can(?:not|[’']t)|didn[’']t|did not|no more|not (?:find|found|there|enough|listed|given|shown|available)|none|fewer|missing|unknown|n\/a|nothing|no \w+ (?:was|were|is|are)|there (?:is|are) no|without|already|unavailable|left (?:it )?out|instead|too long)\b/i;

/** How many things a text lists: rows of a table, points, numbered ones, headings, or paragraphs that begin in bold. */
function listed(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const rows = lines.filter((l) => /^\|.*\|$/.test(l) && !/^[|:\s-]+$/.test(l));
  const of = (re) => lines.filter((l) => re.test(l)).length;
  return Math.max(rows.length ? rows.length - 1 : 0, of(/^[-*•]\s+\S/), of(/^\d+[.)]\s+\S/), of(/^#{2,}\s+\S/), of(/^\*\*[^*]+\*\*/));
}

const PRICE = /[$€£¥₹]\s?\d|\d[\d.,]*\s?(?:[$€£¥₹]|usd|eur|gbp|dollars?|euros?|pounds?|cents?|kr|chf|zł)\b|\d[.,]\d\d\b|\bfree\b|\b\d{2,}\b/i;
const FIELDS = [
  { name: 'the price', ask: /\b(?:prices?|costs?|how much)\b/i, there: PRICE },
  { name: 'the link', ask: /\b(?:links?|urls?|web ?addresses)\b/i, there: /https?:|\]\(|\[\d+\]|\bwww\./i },
  { name: 'the rating', ask: /\b(?:ratings?|stars|scores?)\b/i, there: /\d[.,]\d|\b\d(?:\s?\/\s?\d+| ?(?:stars?|out of))|★/i },
  { name: 'the phone number', ask: /\bphone(?: numbers?)?\b/i, there: /\+?\d[\d\s()./-]{6,}\d/ },
];
const BESIDE = /\b(?:with|including|include|and|together with|plus|incl\.?)\b([^.;]*)$/i;

const REPORT = /\breport (?:on|about|for|of)\b|\b(?:a|the|short|detailed|full) report\b/i;
const STUDY = /\b(?:research|investigate|look into|compare|comparison|report (?:on|about)|a report|overview of|pros and cons|which .{2,60} (?:best|better|cheapest|worth))\b/i;
const MAKES = /\b(?:save|make|create|write|put|export|turn|convert|zip|add|enter)\b[^.]*\b(?:file|sheet|spreadsheet|workbook|document|pdf|csv|folder|zip|word|excel|slides?|presentation|notepad)\b/i;
const ORDERS = /^(?:please )?(?:rename|move|sort|tidy|clean up|organi[sz]e|delete|copy|zip|fill (?:in|out)|save)\b/i;

/**
 * @param job the words of it
 * @param out { spoken, result, table: { head, rows } or null, changed: how many things were made or changed, or null when that is not known, sources: how many pages it comes from, or null when that is not known }
 * @returns what is amiss, for whoever does the job; '' when nothing is
 */
function lacking(job, { spoken = '', result = '', table = null, changed = null, sources = null } = {}) {
  const wish = String(job).split('\n')[0], said = `${spoken}\n${result}`;
  if (ADMITS.test(spoken) || ADMITS.test(result.slice(0, 1500))) return '';
  if (changed === 0 && (ORDERS.test(wish) || MAKES.test(wish))) return 'Not told to the user yet: nothing has been made or changed so far, and the job asks for it. Do it now, or say in `done` why it is not possible.';
  if (sources === 0 && STUDY.test(wish) && !/https?:/.test(result) && (REPORT.test(wish) || result.length > 300)) return 'Not told to the user yet: this is research, and the result names no page that it comes from. Look it up, and put the page and the date behind each figure as [name](address).';
  const m = WANTED.exec(wish), rows = table?.rows?.length || 0;
  if (m && !MEASURE.test(m[2]) && !MEASURE.test(m[3] || '')) {
    const want = count(m[1]), have = rows || listed(result);
    if (want > 1 && have < want && (have > 0 || (changed === null && said.length < want * 40))) return `Not told to the user yet: the job asks for ${want} ${m[2]}, and the result lists ${have || 'none of them one by one'}. Add what is missing, or say why there are not more. Then give \`done\` with the whole result.`;
  }
  const beside = BESIDE.exec(wish.replace(/\b(?:under|below|above|over) \S+/gi, ''))?.[1] || '';
  if (rows || listed(result) > 1) {
    const all = rows ? table.rows.map((r) => `${r.cells.join(' | ')} ${r.href || ''}`).join('\n') : '';
    const none = FIELDS.filter((f) => f.ask.test(beside) && !f.there.test(`${said}\n${all}`)).map((f) => f.name);
    if (none.length) return `Not told to the user yet: the job asks for ${none.join(' and ')}, and the result has none. Add it, or say why it is not there. Then give \`done\` with the whole result.`;
  }
  return '';
}

const SMALL = { ...NUMBERS, one: 1, both: 2 };
/** "Renamed 12 photos" when it were 11. @returns the number that was said, or 0 when none was or it fits */
function miscounted(spoken, changed) {
  const m = new RegExp(`\\b(\\d{1,4}|${Object.keys(SMALL).join('|')})(?: (?!of\\b)[\\p{L}-]+)? (?:files?|photos?|pictures?|images?|screenshots?|documents?|pdfs?|invoices?|receipts?|videos?|songs?)\\b`, 'iu').exec(spoken);
  const n = m ? Number(m[1]) || SMALL[m[1].toLowerCase()] : 0;
  return n && changed > 0 && n !== changed ? n : 0;
}

module.exports = { lacking, miscounted, listed };
