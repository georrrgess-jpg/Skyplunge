'use strict';
// What is said about a card that is open: "the date is the fifth", "category is office", "leave out the VAT", "day first". A word is
// taken for a correction only when it names a box of the card, a row of it, or the one doubt that it can be about; everything else
// gives null and goes on its usual way. "Yes", "no", "stop" and "undo" alone are never a change; "yes, but the date is the fifth" is one.
//   read(text, card, { near, values, show, asking }) -> Change | null
//     near: today, for days without a year; values: [{ role, label, type, value }] as they stand on the paper, for "no, the net amount",
//     show(key, value) -> how the target writes it. Both are private and stay in the main process
//   Change = { act: 'set', key, text } | { act: 'pick', key, n } | { act: 'order', order } | { act: 'clear', key } | { act: 'swap', a, b }
//          | { act: 'row', id, on } | { act: 'twin', id, how } | { act: 'over', key, yes } | { act: 'why', key } | { act: 'show', at }
//          | { act: 'fine', key }           it is right as it is: a doubt is settled, and nothing is changed
//          | { act: 'sign:plus' } or 'sign:minus'     whether money back is written with a minus
//          | { act: 'back', key }           as it was before they changed it; without a key the last change
//          | { act: 'look', key }           a question about one box: it is marked on the card
//          | { act: 'tell', text }          it is about the card, and what they want cannot be read out of it: he says what he needs
//          | { act: 'which' }        it is about a box that several rows have, and does not say which row: nothing is changed
//     `id` is the row where a card has several; `more` holds further changes out of the same sentence
const { fold, roleOf, typeOfRole } = require('./labels');
const { readAmount, figures } = require('./numbers');
const dates = require('./dates');

const LEAD = /^(?:(?:no+|nope|h+m+|yes|yeah|yep|ok|okay|sure|right|good|well|(?:wait|stop)(?=[,.!:;])|sorry|oh|um+|uh+|and|but|also|so|then|now|actually|please|bob|hey|just|almost|fine|great|perfect|correct|hold on|hang on|one thing|not quite|except(?: that)?|(?:can|could|would) you(?: please)?|i think|i mean|i meant|that's wrong|that's not right)[,.!:;]*\s+)+/i;
const TAIL = /(?:[, ]+(?:please|bob|instead|thanks|thank you|for me|though|actually|then|now))+$/i;
const clean = (text) => String(text).trim().replace(/[‘’`]/g, "'").replace(/["“”]/g, '"').replace(/\s+/g, ' ').replace(/[.!\s]+$/, '');
const ALONE = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|right|good|fine|great|perfect|correct|go ahead|do it|no|nope|nah|stop|cancel|undo|never ?mind|don't|wait|please|thanks|thank you|bob)(?:[, ]+(?:yes|please|do it|go ahead|thanks|thank you|bob|no|stop|that|it|sure|okay|ok))*$/i;
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const nth = (word) => { const w = String(word).toLowerCase(), n = /^(\d{1,3})(?:st|nd|rd|th)?$/.exec(w); return n ? Number(n[1]) : NTH.indexOf(w) + 1; };
const NTHS = `(?:${NTH.join('|')}|last|\\d{1,3}(?:st|nd|rd|th))`;
const low = (s) => ` ${String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}@.]+/gu, ' ').trim()} `;

/** The rows a word is about: "the second one", "Dana Fox", "the dentist". */
function rowOf(words, card) {
  const s = words.trim().replace(/^(?:the|that|this|for|row|number)\s+/i, '').replace(/\s+(?:one|row|entry|date|person|line|appointment|event|receipt|invoice|name|item)$/i, '').trim(), { rows } = card;
  if (rows.length < 2 || !s) return null;
  if (/^last$/i.test(s)) return rows.at(-1);
  const n = nth(s) || (/^(?:row|number|line) /i.test(words.replace(/^the /i, '')) && NUM[s.toLowerCase()]) || 0;
  if (n) return rows[n - 1] || null;
  const said = low(s);
  if (said.trim().length < 3) return null;
  const all = rows.filter((r) => low(r.name).includes(said)), more = all.length ? all : rows.filter((r) => r.cells.some((c) => ['name', 'text', 'mail'].includes(c.type) && c.show && low(c.show).includes(said)));
  return more.length === 1 ? more[0] : null;
}

/** The box that is meant, among those of one row. @param strict only by its own label: where the sentence may as well be about something else */
function boxOf(words, cells, strict = false) {
  const label = words.trim().replace(/^(?:the|its|their|that|this)\s+/i, '').replace(/\s+(?:box|field|column|cell|value)$/i, '').replace(/ (?:of|on|in) (?:the |this |that )?(?:invoice|bill|receipt|paper|letter|mail|card)$/i, '').trim(), f = fold(label);
  if (!f || label.length > 50) return null;
  const same = cells.filter((c) => fold(c.label) === f);
  if (same.length === 1) return same[0];
  // "The date on the flyer" is another date.
  if (label.split(/\s+/).length > 4 || /\s(?:on|in|at|from|for|to|with|into)\s/i.test(label)) return null;
  if (strict && !/^(?:number|amount|date|day|name|price|sum|money)$/.test(f)) return null;
  const { role } = roleOf(label), alike = role ? cells.filter((c) => roleOf(c.label).role === role) : [];
  if (alike.length === 1) return alike[0];
  // "The number" for "Invoice no.", "the amount" when there is one amount, "the date" when there is one date.
  if (/^(?:number|no|nr)$/.test(f)) { const n = cells.filter((c) => ['number', 'order', 'customerno', 'reference'].includes(roleOf(c.label).role)); if (n.length === 1) return n[0]; }
  if (/^(?:amount|price|sum|money|cost)$/.test(f)) { const n = cells.filter((c) => c.type === 'amount'); if (n.length === 1) return n[0]; }
  if (/^(?:date|day)$/.test(f)) { const n = cells.filter((c) => c.type === 'date'); if (n.length === 1) return n[0]; }
  if (/^(?:name)$/.test(f)) { const n = cells.filter((c) => c.type === 'name'); if (n.length === 1) return n[0]; }
  const part = f.length > 2 ? cells.filter((c) => ` ${fold(c.label)} `.includes(` ${f} `)) : [];
  return part.length === 1 ? part[0] : null;
}

/** "The date of the second one", "the second date", "Dana's mail address". @returns { cell, row } or { which: true } or null */
function find(words, card, strict = false) {
  const on = card.rows.filter((r) => r.on), rows = on.length ? on : card.rows;
  if (card.rows.length === 1) { const cell = boxOf(words, rows[0].cells, strict); return cell && { cell, row: rows[0], id: '' }; }
  const s = words.trim(), tries = [[/^(.+?) (?:of|for|in|on) (.+)$/i, 1, 2], [new RegExp(`^(?:the )?(${NTHS})(?: one's| row's)? (.+)$`, 'i'), 2, 1], [/^(.+?)'s? (.+)$/i, 2, 1]];
  for (const [re, box, who] of tries) {
    const m = re.exec(s), row = m && rowOf(m[who], card), cell = row && boxOf(m[box], row.cells, strict);
    if (cell) return { cell, row, id: row.id };
  }
  const cells = rows.map((r) => boxOf(s, r.cells, strict)).filter(Boolean);
  if (!cells.length) return null;
  return rows.length === 1 ? { cell: cells[0], row: rows[0], id: rows[0].id } : { which: true };
}

/** "Half past three" as a clock writes it. An appointment at "three" is in the afternoon; it stands on the card, to be seen before the yes. */
const MINUTES = { five: 5, ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25, thirty: 30, 'thirty five': 35, forty: 40, 'forty five': 45, fifty: 50, 'fifty five': 55 };
function clock(text) {
  const s = text.trim().toLowerCase().replace(/^at /, '').replace(/ o'?clock\b/, ''), hour = (w) => NUM[w] || (/^\d{1,2}$/.test(w) ? Number(w) : NaN), late = / ?(?:in the (?:afternoon|evening)|at night|tonight|p\.?m\.?)$/.test(s), early = / ?(?:in the morning|a\.?m\.?)$/.test(s), t = s.replace(/ ?(?:in the (?:afternoon|evening|morning)|at night|tonight|[ap]\.?m\.?)$/, '');
  let h, min = 0, m;
  if (t === 'noon' || t === 'midday') return '12:00';
  if ((m = /^half past (\w+)$/.exec(t))) [h, min] = [hour(m[1]), 30];
  else if ((m = /^(?:a )?quarter (past|to|after|before) (\w+)$/.exec(t))) [h, min] = /past|after/.test(m[1]) ? [hour(m[2]), 15] : [hour(m[2]) - 1 || 12, 45];
  else if ((m = /^(\w+)[ :.](\d\d|(?:oh |o )?(?:five)|ten|fifteen|(?:twenty|thirty|forty|fifty)(?:[- ]five)?)$/.exec(t))) [h, min] = [/^0/.test(m[1]) ? NaN : hour(m[1]), MINUTES[m[2].replace(/^o[h]? /, '').replace('-', ' ')] ?? Number(m[2])];
  else h = hour(t);
  if (/[ :.]00$/.test(t)) min = 0;
  if (!(h >= 0 && h < 24 && min < 60)) return text;
  if ((late || (!early && h < 7 && h > 0)) && h < 12) h += 12;
  if (early && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const got = (change, found) => ({ ...change, ...(found?.id && { id: found.id }) });
const WRONG = /^(?:wrong|not right|incorrect|not correct|off|false|a mistake|not true)$/i, RIGHT = /^(?:right|correct|fine|good|ok|okay|true|all right)$/i, NONE = /^(?:empty|blank|nothing|none|unknown|not needed|not there)$/i;
/** A value that goes on with another wish is no value: "office and then open Word". */
const ONWARD = /\b(?:and|then) (?:then )?(?:open|send|put|add|close|show|play|tell|remind|write|save|print|search|start|stop|do|go|make|call|mail)\b|\?$/i;
const THING = new RegExp(`^(?:this|these|those|my|your|our|it|them|all|what|everything|(?:that|the|an?|some)(?! (?:${NTHS}|same|other|net|gross)\\b))\\b`, 'i');
/** "The day is gone", "the name is still there" tell something about it and are no value. */
const NO_VALUE = /^(?:still|gone|there|here|too|very|so|really|quite|always|never|missing|hidden|bigger|smaller|larger|longer|shorter|better|worse|wider|bold|in|at|by|off for|ready|done|over|up|down|visible|shown|late|early|also|only|already|being|going|like|about|because|what|which|how|enough|where|who)\b/i;
/** Whether it can be what the box holds: a date, a number. What cannot goes on its way. */
function fitting(text, type, near) {
  if (type === 'date') { const got = dates.spoken(text, { near: near || '2026-01-01' }); return !!(got.value || got.options.length); }
  if (type === 'time') return /^\d\d:\d\d$/.test(clock(text)) || dates.times(text).length === 1;
  if (type === 'amount' || type === 'number') { const got = readAmount(text, {}); return !!(got.value || got.options.length); }
  if (type === 'code' && !/\d/.test(text)) return false;
  return !NO_VALUE.test(text) && text.split(' ').length <= 12;
}
/** "The category is a mess", "the supplier is bankrupt": something about it, and no value. */
const REMARK = /^(?:an? |my |our |his |her |their |so |too |as |not |of |from |for )|^(?:bankrupt|broke|rude|slow|late|expensive|cheap|nice|kind|friendly|terrible|awful|horrible|great|amazing|important|interesting|strange|weird|funny|annoying|confusing|closed|new|old|different|unclear|useless|crazy|insane|ridiculous|a joke|trouble|lovely)$/i;
function setTo(words, value, card, { near = '', strict = false, order = false, plain = false } = {}) {
  const found = find(words, card, strict), text = figures(value.trim()).replace(/^"|"$/g, '').replace(/,? not .+$/i, '').trim();
  if (!found || !text || text.length > 200 || ONWARD.test(value) || /[{}<>]|\$\{/.test(text)) return null;
  if (found.which) return find(words, card, true) && !NO_VALUE.test(text) ? { act: 'which' } : null;
  const { cell } = found;
  if (WRONG.test(text)) return got({ act: 'why', key: cell.key }, found);
  if (RIGHT.test(text)) return cell.show || cell.options.length ? got({ act: 'fine', key: cell.key }, found) : null;
  if (/^(?:missing|not there|empty)$/i.test(text) && !cell.show && !NONE.test(text)) return got({ act: 'look', key: cell.key }, found);
  if (/^(?:spelled|spelt|written) (?!as\b)/i.test(text)) return { act: 'tell', text: `Say or type the whole name for “${cell.label}”, and I put it in.` };
  if (/^not (?!.*,)/i.test(value.trim())) return got({ act: 'look', key: cell.key }, found); // it says what it is not
  if (/^=/.test(text)) return { act: 'tell', text: 'I put in values only, no formulas.' };
  if (plain && ['text', 'name'].includes(cell.type) && REMARK.test(text)) return null;
  if (NONE.test(text)) return got({ act: 'clear', key: cell.key }, found);
  // "The first of the two", "the second reading".
  const n = cell.options.length && nth(/^the (\w+)(?: one| reading| of (?:the two|them|those))?$/i.exec(text)?.[1] || '');
  if (n && n <= cell.options.length && (cell.type !== 'date' || /(?:one|reading|them|those|two)$/i.test(text))) return got({ act: 'pick', key: cell.key, n }, found);
  const other = find(text.replace(/^the same as /i, ''), card);
  if (other?.cell && other.cell !== cell && other.cell.show && /^(?:the same as |the )/i.test(text) && other.cell.type === cell.type) return got({ act: 'set', key: cell.key, text: other.cell.show }, found);
  // "Set the date to soon" is plainly about the box: there he says that it is no date.
  if (!fitting(text, cell.type, near) && !(order && text.split(' ').length <= 2 && !NO_VALUE.test(text))) return null;
  return got({ act: 'set', key: cell.key, text: cell.type === 'time' ? clock(text) : text }, found);
}

const ORDER = [
  [/^(?:it's |it is |that's |they're |they are |these are |the dates? (?:is|are) |always |read (?:it|them) (?:as )?|take )?(?:all |both |always )?(?:the )?day(?: comes| goes| is)? (?:first|before (?:the )?month)$|^(?:(?:it's|it is|that's|they're) )?(?:day[, /-]+month|dd ?[/.-]?mm|(?:the )?(?:european|british|german)(?: way| order| style| date| dates| format)?)(?:[, /-]+(?:year|yy(?:yy)?))?$/i, 'dmy'],
  [/^(?:it's |it is |that's |they're |they are |these are |the dates? (?:is|are) |always |read (?:it|them) (?:as )?|take )?(?:all |both |always )?(?:the )?month(?: comes| goes| is)? (?:first|before (?:the )?day)$|^(?:(?:it's|it is|that's|they're) )?(?:month[, /-]+day|mm ?[/.-]?dd|(?:the )?(?:american|us)(?: way| order| style| date| dates| format)?)(?:[, /-]+(?:year|yy(?:yy)?))?$/i, 'mdy'],
];

/** Nothing but a day: "April 3rd", "the third of April", "2026-04-03". */
const DAY = new RegExp(`^(?:(?:the|on|of|in|and|(?:mon|tues|wednes|thurs|fri|satur|sun)day|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:twenty|thirty)(?:[- ]\\w+)?|(?:eleven|twelf|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twentie|thirtie)th|${NTHS}|\\d{1,4}(?:[./-]\\d{1,2}(?:[./-]\\d{2,4})?)?)[ ,.]*)+$`, 'i');

function one(s, card, { near = '', values = [], show = null, asking = false } = {}) {
  let m;
  const s0 = s, live = card.rows.filter((r) => r.on), cells = (live.length ? live : card.rows).flatMap((r) => r.cells.map((cell) => ({ cell, row: r, id: card.rows.length > 1 ? r.id : '' }))), open = cells.filter((c) => c.cell.options.length), twin = card.rows.find((r) => r.twin);
  for (const [re, order] of ORDER) if (re.test(s)) return { act: 'order', order };

  // --- an entry that is there already
  if (twin) {
    const id = twin.id;
    if (/^(?:add|put|enter|write|take) (?:it|this(?: one)?|that(?: one)?|them)(?: in)?(?: (?:anyway|again|all the same|once more|a second time|as well|too|regardless|as a new (?:row|one|entry)|twice|in a new row))+$|^(?:i want|i'd like|i need) it (?:twice|again|anyway|a second time)$|^(?:anyway|all the same)$|^it's (?:a different|another|a new) (?:one|invoice|receipt|entry)$/i.test(s)) return { act: 'twin', id, how: 'add' };
    if (/^(?:(?:leave|skip|ignore) (?:it|this(?: one)?|that(?: one)?)(?: out| alone| then)?|drop (?:it|this one|that one))$|^(?:don't|do not) (?:add|put|enter|write) (?:it|this|that)(?: (?:again|in|twice))*$|^(?:leave|keep) it (?:as it is|out)$/i.test(s)) return { act: 'twin', id, how: 'leave' };
    if (/^(?:update|replace|change|overwrite|correct) (?:it|that|the (?:old|existing) (?:one|row|entry)|(?:the |that )?row(?: (\d+))?)(?: with (?:it|this|that|these))?$/i.test(s)) { const n = /(\d+)/.exec(s)?.[1]; return !n || Number(n) === twin.twin.at ? { act: 'twin', id, how: 'update' } : null; }
  }

  // --- the minus of a paper that gives money back
  if (card.others?.some((o) => /^sign:/.test(o.act))) {
    const it = "(?:it|them|that|these|the (?:amounts?|total|sum|numbers?|figures?))";
    if (new RegExp(`^(?:without|no|leave out|leave off|skip|drop|remove|take (?:out|off|away)) (?:the |a |that )?minus(?: sign)?$|^(?:put |make |write |with |as |it's |it is |that's )?(?:${it} )?(?:should be |is |are |in )?(?:as |with )?(?:a )?(?:plus|positive)(?:,? not (?:a )?(?:minus|negative))?$|^take the minus (?:off|out|away)$`, 'i').test(s)) return { act: 'sign:plus' };
    if (new RegExp(`^(?:put |make |write |with |as |it's |it is |that's )?(?:${it} )?(?:should be |is |are |in )?(?:as |with )?(?:a |the )?(?:minus|negative)(?: (?:after all|again))?$`, 'i').test(s)) return { act: 'sign:minus' };
  }

  // --- rows of the card
  if (card.rows.length > 1) {
    const both = (m = /^(?:only|just|take only|put in only|just take|only take|add only)(?: in)? (?:the )?(?:first (\w+)|(.+))$/i.exec(s.replace(/^(.+) only$/i, 'only $1')));
    if (both) {
      const n = m[1] && (Number(m[1]) || NUM[m[1].toLowerCase()]);
      const keep = n ? card.rows.slice(0, n) : list(m[2] || `first ${m[1]}`).map((x) => rowOf(x, card));
      if (keep.length && keep.every(Boolean)) return joined(card.rows.filter((r) => r.on !== keep.includes(r)).map((r) => ({ act: 'row', id: r.id, on: keep.includes(r) })));
    }
    if ((m = /^(?:without|not|leave out|leave off|skip|drop|remove|take out|delete|except|don't (?:add|take|put in|include)|untick|minus) (.+?)(?: out| off| in)?$/i.exec(s) || /^leave (.+) out$/i.exec(s))) {
      const out = list(m[1]).map((x) => rowOf(x, card));
      if (out.length && out.every(Boolean)) return joined(out.map((r) => ({ act: 'row', id: r.id, on: false })));
    }
    if ((m = /^(.+?) (?:too|as well|again)$/i.exec(s))) { const r = rowOf(m[1], card); if (r && !r.on) return { act: 'row', id: r.id, on: true }; }
    if ((m = /^(?:with|include|also take|also add|add|take|put|tick|bring back|keep)(?: also)? (.+?)(?: (?:in|back|again|too|as well|along|back in|after all))*$/i.exec(s))) {
      const back = list(m[1]).map((x) => rowOf(x, card));
      if (back.length && back.every((r) => r && !r.on)) return joined(back.map((r) => ({ act: 'row', id: r.id, on: true })));
    }
  }

  // --- "Coming is yes for all of them"
  if (live.length > 1 && (m = /^(.+?) (?:is|are|should be|must be|has to be) (.+?),? (?:for|with|on|in) (?:all|each|everyone|everybody|every one|all of them|each of them|all the rows|every row|both|both of them)$/i.exec(s) || /^(?:set|make|change|put) (.+?) to (.+?),? (?:for|with|on|in) (?:all|each|everyone|everybody|all of them|each of them|every row|both|both of them)$/i.exec(s))) {
    const all = live.map((r) => { const cell = boxOf(m[1], r.cells), c = cell && setTo(m[1], m[2], { ...card, rows: [r] }, { near }); return c && { ...c, id: r.id }; });
    if (all.every(Boolean)) return joined(all);
  }
  // --- as it was
  if (/^(?:(?:change|put|set|turn|switch) (?:it|that|this|them) back(?: (?:again|to (?:how|what|the way) it was|the way it was|as it was|to before))?|(?:undo|take back|reverse) (?:that|the last|my last|this) (?:change|correction)|(?:it was|that was) (?:right|correct|fine|better) (?:before|the first time|as it was)|as it was(?: before)?|back to (?:how|what) it was)$/i.test(s)) return { act: 'back' };
  if ((m = /^(?:change|put|set|turn) (.+?) back(?: (?:again|to (?:how|what|the way) it was|the way it was|as it was))?$/i.exec(s) || /^(.+?) was (?:right|correct|fine|better) (?:before|the first time|as it was)$/i.exec(s))) { const f = find(m[1], card); if (f?.cell) return got({ act: 'back', key: f.cell.key }, f); }
  // "No wait, the 14th was right."
  if (near && (m = /^(.+?) was (?:right|correct|fine|good)(?: after all)?$/i.exec(s)) && DAY.test(m[1])) { const d = cells.filter((c) => c.cell.type === 'date'); if (d.length === 1) return got({ act: 'set', key: d[0].cell.key, text: m[1] }, d[0]); }
  // --- what is wrong, without what is right
  if ((m = /^(?:that's|this is|that is|it's|you (?:have|got|took|picked)) (?:not|the wrong|a wrong|wrong) (.+)$|^(?:the )?wrong (.+)$/i.exec(s))) {
    const f = find((m[1] || m[2]).replace(/^the (?:right )?/i, ''), card, !asking);
    if (f?.cell) return { act: 'tell', text: `What should “${f.cell.label}” be? Say it, or type it on the card.` };
  }
  // --- a question about one box of the card
  const about = asking ? ASKS.map((r) => find(r.exec(s)?.[1] || '', card)).filter(Boolean) : [], box = about.find((f) => f.cell);
  if (box) return got({ act: 'look', key: box.cell.key }, box);
  if (about.some((f) => f.which)) return { act: 'which' };
  if (asking && /^(?:(?:can you |please )?(?:read|say) (?:it|them|that|the card|the values)(?: (?:out|aloud|to me|out loud|for me))*|what (?:have you got|did you (?:find|get|read)|does it say|is (?:on it|on the card)|do you have))\??$/i.test(s)) return { act: 'tell', text: `${listing(live.flatMap((r) => r.cells).filter((c) => c.show).map((c) => c.label))} stand on the card. I don’t read the values aloud.` };
  if (asking && /^(?:what|which(?: ones?| boxes?)?) (?:are|were) you (?:not sure|unsure|in doubt|doubtful)(?: (?:of|about))?\??$|^(?:what|which(?: ones?)?) (?:do|should|must) i (?:have to |need to )?(?:look at|check)\??$|^what(?:'s| is) (?:wrong|yellow|orange|to look at)(?: with it)?\??$/i.test(s)) {
    const d = [...new Set(live.flatMap((r) => r.cells).filter((c) => c.state === 'doubt').map((c) => c.label))];
    return { act: 'tell', text: d.length ? `${listing(d)}. Why stands on the card.` : 'Nothing. They’re all proven by the paper.' };
  }
  // --- where something comes from
  if (s.split(' ').length <= 9 && !/^how (?:many|much|long|often)\b/i.test(s) && /^why\b|\b(?:come|comes|came|from|get|got|find|found|know|take|took|have)\b/i.test(s) && (m = /^(?:where|how|why)\b.*?\b(?:does|do|did|is|are|have|has|was|were|you)\b(?: (?:you|come|get|have|got|know|find|found|take|took))* ?(?:up with )?(?:the |that |this )?(.+?)(?: (?:come|comes|from|come from|that|right|there|so|taken from|get|got|the way it is|marked|yellow|in doubt|unsure|not sure)|[ ?])*$/i.exec(s))) {
    for (let words = m[1]; words; words = words.includes(' ') ? words.slice(0, words.lastIndexOf(' ')) : '') { const f = find(words, card); if (f?.cell) return got({ act: 'why', key: f.cell.key }, f); if (f?.which) return { act: 'which' }; }
    return null;
  }
  if ((m = /^(?:show|open|go to|jump to|take me to|let me see)(?: me)? (?:the )?row (\d{1,6})$/i.exec(s))) return { act: 'show', at: Number(m[1]) };
  if (/\?$/.test(s) || /^(?:what|which|who|when|where|how|why|is|are|does|do|did|can|could|should|will)\b/i.test(s)) return null;

  // --- what stands there already
  const was = cells.filter((c) => c.cell.was);
  if (was.length) {
    if (/^(?:replace|overwrite|change|write over) (?:it|them|that|those|all(?: of them)?|both|(?:the|all|those|these) (?:\w+ )?(?:boxes|fields|values)|what(?:'s| is) (?:there|in there))(?: anyway)?$/i.test(s)) return { act: 'over', yes: true };
    if ((m = /^(?:replace|overwrite|write over) (.+)$/i.exec(s))) { const f = find(m[1].replace(/^(?:the )?old /i, ''), card); if (f?.cell?.was) return got({ act: 'over', key: f.cell.key, yes: true }, f); }
    if ((m = /^(?:keep|leave) (?:the old |the existing |the )?(.+?)(?: (?:as it is|that is there|alone|the way it is))?$/i.exec(s))) { const f = find(m[1], card); if (f?.cell?.was) return got({ act: 'over', key: f.cell.key, yes: false }, f); }
  }

  // --- the boxes
  if ((m = /^(?:it's |it is |that's )?not (.+?)(?:,| but)+ (?:it's |it is |but )?(.+)$/i.exec(s))) s = `${m[2]}, not ${m[1]}`;
  if ((m = /^(?:swap|switch|exchange|flip)(?: around| round)? (.+?) (?:and|with|for) (.+?)(?: around| round| over)?$/i.exec(s) || /^(.+?) and (.+?) are (?:swapped|mixed up|switched|the wrong way (?:a?round)|reversed|in the wrong boxes)$/i.exec(s))) {
    const a = find(m[1], card), b = find(m[2], card);
    if (a?.which || b?.which) return { act: 'which' };
    return a?.cell && b?.cell && a.cell !== b.cell && a.row === b.row ? got({ act: 'swap', a: a.cell.key, b: b.cell.key }, a) : null;
  }
  if ((m = /^(?:leave out|leave off|skip|drop|remove|delete|clear|empty|without|no|not|take out|don't (?:put in|put|enter|write|fill in|add|take)|minus|(?:i|we) (?:don't|do not) (?:need|want)) (.+?)(?: out| empty| blank| in)?$/i.exec(s) || /^leave (.+?) (?:out|empty|blank|free|open)$/i.exec(s) || /^(.+?) (?:can|should|may|must|has to) (?:stay|be|remain|be left) (?:empty|blank|out)$/i.exec(s))) {
    const all = list(m[1]).map((x) => find(x, card, /^(?:delete|remove|drop|clear|take|no|not|empty)\b/i.test(s)));
    if (all.length && all.every((f) => f?.cell)) return joined(all.map((f) => got({ act: 'clear', key: f.cell.key }, f)));
    // "Leave out the time" is about each of the rows.
    if (all.length && all.every(Boolean)) return joined(list(m[1]).flatMap((x) => live.map((r) => [r, boxOf(x, r.cells)])).filter(([, cell]) => cell).map(([r, cell]) => ({ act: 'clear', key: cell.key, id: r.id })));
    // "Not Print": what stands in one box only.
    const shown = cells.filter((c) => c.cell.show && low(c.cell.show) === low(m[1]));
    return shown.length === 1 && !/^no /i.test(s) ? got({ act: 'clear', key: shown[0].cell.key }, shown[0]) : null;
  }
  if ((m = /^(.+?) (?:is|are) (?:wrong|not right|incorrect|off)[,;:]? (?:and )?(?:it's|it is|it should be|it must be|should be|make it|that's|it has to be) (.+)$/i.exec(s))) return setTo(m[1], m[2], card, { near });
  for (const [re, box, val, how = {}] of [
    [/^(?:set|change|make|correct|fix) (.+?) (?:to|into|as|=) (.+)$/i, 1, 2, { order: true }],
    [/^(?:put|move) (.+?) (?:to|on|at|as) (.+)$/i, 1, 2],
    [/^(?:put|write|enter|type|use|take|choose|pick) (.+?) (?:in|into|under|for|as|in for) (.+)$/i, 2, 1],
    [/^(.+?) (?:is|are|was) (?!supposed to be |meant to be )(?:actually |really |just )?(.+)$/i, 1, 2, { plain: true }],
    [/^(.+?) (?:(?:is|are|was) (?:supposed|meant) to be|should be|must be|has to be|needs to be|ought to be|should say|should read|says|reads|equals|=) (?:actually |really |just )?(.+)$/i, 1, 2],
    [/^(.+?) ?[:=] ?(.+)$/i, 1, 2, { strict: true }],
    [/^(.+?) (for|as|is|belongs (?:in|to|into)|goes (?:in|into|under)) (?:the )?(.+)$/i, 3, 1, { strict: true }],
  ]) {
    if (!(m = re.exec(s))) continue;
    // "Put this picture into the document" is about things and not about what stands in a box.
    if (val === 1 && THING.test(m[val])) continue;
    const digits = /\d/.test(m[1]);
    // The value stands first: then a "for" needs a number, or "listen for the name" would be one.
    if (val === 1 && (m[1].split(' ').length > 5 || (!digits && / for /.test(m[0])))) continue;
    const change = setTo(m[box], m[val], card, { near, ...how, ...(val === 1 && digits && { strict: false }) });
    if (change) return change;
  }
  // "Make the supplier Harbour Print", "category office", "total 230": the name of the box, and at once what goes into it.
  if ((m = /^(?:(make|set|change|correct|fix|put) )?(?:the )?([\p{L}].+)$/iu.exec(s)) && (m[1] || asking)) {
    const words = m[2].split(' ');
    for (let n = Math.min(words.length - 1, 5); n > 0; n--) {
      const box = words.slice(0, n).join(' '), hit = cells.filter((c) => fold(c.cell.label) === fold(box)), value = words.slice(n).join(' ').replace(/^(?:to|into) /i, ''), one = hit.length === 1 ? hit[0] : !hit.length && live.length === 1 ? find(box, card, true) : null;
      if (one?.cell && (!THING.test(value) || /^the \w+$/i.test(value)) && !REMARK.test(value) && value.split(' ').length <= 6 && !/^(?:in|on|at|for|and|or|of|with|out|up|down|away|back|please|too|is|are)\b/i.test(value)) return setTo(box, value, card, { near });
    }
  }
  // "Make the total 300": where the name of the box ends is found by trying, the longest name first.
  if ((m = /^(?:make|set|change|correct|fix) (.+ [^a-z\s].*)$/i.exec(s))) {
    const words = m[1].split(' ');
    for (let n = Math.min(words.length - 1, 6); n > 0; n--) { const box = words.slice(0, n).join(' '); if (/^[^a-z\s]/i.test(words[n]) && find(box, card, true)) return setTo(box, words.slice(n).join(' '), card, { near }); }
  }
  // "The dentist is at ten."
  if (card.rows.length > 1 && (m = /^(.+?) (?:is|starts|begins|should be)(?: (at|on))? (.+)$/i.exec(s))) {
    const row = rowOf(m[1], card), type = /^on$/i.test(m[2]) ? 'date' : 'time', at = row?.cells.filter((c) => c.type === type) || [];
    if (at.length && /\d|^(?:\w+teen|noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half past \w+|quarter (?:past|to) \w+|the \w+)\b/i.test(m[3]) && m[3].split(' ').length <= 5 && fitting(m[3], type, near) && !ONWARD.test(m[3])) return { act: 'set', key: at[0].key, text: type === 'time' ? clock(m[3]) : m[3], id: row.id };
  }
  // "198.60, not 189.60", "office instead of print": which box it is stands in what is there.
  if ((m = /^(?:it's |it is |it should be |take |make it )?(.+?)(?:,? (?:and )?not | instead of | rather than )(.+)$/i.exec(s))) {
    const now = cells.filter((c) => c.cell.show && low(c.cell.show) === low(m[2]));
    if (now.length === 1 && !ONWARD.test(m[1])) return got({ act: 'set', key: now[0].cell.key, text: m[1].trim() }, now[0]);
  }

  // --- the one doubt that is open
  if (open.length === 1) {
    const [{ cell }] = open, bare = s.replace(/^(?:it's|it is|that's|take|use|pick|i mean|i choose|choose)\s+/i, '');
    m = /^(?:the )?(\w+)(?: one| reading| option| date| amount| value)?(?: of (?:the two|them|those))?$/i.exec(bare);
    const n = m && (cell.type !== 'date' || !/^(?:the )?\w+$/i.test(bare) || /^(?:the )?(?:first|second|former|latter)$/i.test(bare)) ? (/^former$/i.test(m[1]) ? 1 : /^latter$/i.test(m[1]) ? 2 : nth(m[1])) : 0;
    if (n && n <= cell.options.length) return got({ act: 'pick', key: cell.key, n }, open[0]);
    // "Take the 44.10", "it is at nine forty": the reading that says the same.
    const said = bare.replace(/^(?:the|at|on) /i, ''), like = cell.type === 'time' ? clock(said) : figures(said), num = cell.type === 'amount' ? readAmount(like, {}).value : '';
    const shown = cell.options.filter((o) => low(o.show) === low(bare) || low(o.show) === low(said) || (num && readAmount(o.show, {}).value === num) || (cell.type === 'time' && o.show === like));
    if (shown.length === 1) return got({ act: 'pick', key: cell.key, n: shown[0].n }, open[0]);
    if (cell.type === 'date' && near && DAY.test(bare)) { const day = dates.spoken(bare, { near }).value; if (day) return got({ act: 'set', key: cell.key, text: day }, open[0]); }
  }
  // "It is at nine forty", where the card has one time.
  const times = cells.filter((c) => c.cell.type === 'time'), hour = /^(?:it's |it is |it starts |make it |that's |should be )+(?:at )?(.+)$/i.exec(s)?.[1];
  if (times.length === 1 && hour && hour.split(' ').length <= 5 && /^\d\d:\d\d$/.test(clock(hour))) return got({ act: 'set', key: times[0].cell.key, text: clock(hour) }, times[0]);
  // "It's the fifth of March", where the card has one date.
  const days = cells.filter((c) => c.cell.type === 'date');
  if (near && days.length === 1 && /^(?:it's|it is|that's|make it|it should be|it was)\s/i.test(s) && DAY.test(s.replace(/^(?:it's|it is|that's|make it|it should be|it was)\s+/i, '')) && /[a-z]{3}|[./-]/i.test(s.replace(/^\S+ (?:it |is |be |should be )?/i, ''))) {
    const day = dates.spoken(s.replace(/^(?:it's|it is|that's|make it|it should be|it was)\s+/i, ''), { near }).value;
    if (day) return got({ act: 'set', key: days[0].cell.key, text: day }, days[0]);
  }
  // "No, the net amount": another value of the paper for the one amount of the card.
  if (values.length && show && (m = /^(?:it's |it is |take |use |i want |put (?:in )?|i need )?(?:the )?(.+?)(?: (?:instead|in there|there))?$/i.exec(s)) && live.length === 1) {
    const { role } = roleOf(m[1]), fits = role ? values.filter((v) => v.role === role && v.value) : [], [v] = fits, into = v ? cells.filter((c) => c.cell.type === v.type) : [];
    // "Use the due date instead", and the paper has none.
    const type = !fits.length && role && typeOfRole(role), kin = type ? cells.filter((c) => c.cell.type === type) : [];
    if (asking && kin.length === 1 && roleOf(kin[0].cell.label).role !== role && /^(?:use|take|i want|no\b)|instead/i.test(s0)) return { act: 'tell', text: `I find no ${m[1].toLowerCase()} on the paper.` };
    if (new Set(fits.map((x) => x.value)).size === 1 && into.length === 1 && roleOf(into[0].cell.label).role !== role) return got({ act: 'set', key: into[0].cell.key, text: show(into[0].cell.key, v) }, into[0]);
  }
  return null;
}

const listing = (all) => (all.length < 2 ? all.map((l) => `“${l}”`).join('') : `${all.slice(0, -1).map((l) => `“${l}”`).join(', ')} and “${all.at(-1)}”`);
/** "What does the VAT say", "is that the right total" */
const ASKS = [
  /^(?:and )?(?:what|how much|how high)(?:'s| is| was| are)? (.+?)(?: (?:on it|on the card|there|here|say|says|come to))?\??$/i, /^what (?:does|did|do) (.+?) (?:say|come to|cost|read)\??$/i, /^what (?:did|do|have) you (?:put|take|have|find|got|get|write|read)(?: down)? (?:for|as|in|under) (.+?)\??$/i,
  /^which (.+?) (?:did you|do you|have you|is (?:it|that|on)|was).*$/i, /^(?:is|was) (?:that|this|it) (?:the )?(?:right|correct) (.+?)\??$/i, /^(?:is|are) (.+?) (?:right|correct|ok|okay|fine|sure)\??$/i, /^(?:are you|you're) (?:sure|certain) (?:about|of) (.+?)\??$/i,
];
const list = (s) => s.split(/\s*,\s*(?:and |or )?|\s+and\s+|\s+or\s+|\s+plus\s+/i).map((x) => x.trim()).filter(Boolean);
const joined = ([first, ...more]) => (first ? { ...first, ...(more.length && { more }) } : null);

function read(text, card, about = {}) {
  if (String(text ?? '').length > 400) return null; // before the patterns have to go through it
  const said = clean(text);
  if (!card?.rows?.length || !said || said.length > 260 || ALONE.test(said)) return null;
  const s = said.replace(LEAD, '').replace(TAIL, '').trim(), full = said.replace(TAIL, '');
  if (!s || (ALONE.test(s) && !/^right$/i.test(s)) || (/^\d+$/.test(s) && /^(?:stop|wait|hold)/i.test(said))) return null;
  // Two corrections in one breath, when each is one by itself; "bed and breakfast" stays whole.
  const parts = s.split(/\s*(?:;|,(?!\d| not\b)|\band\b)\s*(?:and )?/i).map((x) => x.replace(LEAD, '').trim()).filter(Boolean);
  if (parts.length > 1 && parts.length <= 6) { const all = parts.map((p) => one(p, card, about)); if (all.every(Boolean) && !all.some((c) => c.act === 'which') && new Set(all.map((c) => c.key + (c.id || ''))).size === all.length) return joined(all.flatMap(({ more = [], ...c }) => [c, ...more])); }
  // "Not Print": the "no" at its head belongs to it when the rest alone says nothing.
  if (/^no minus/i.test(full)) return one(full, card, about); // here the "no" is what it says
  return one(s, card, about) || (s !== full ? one(full, card, about) : null);
}

/** "They're all day first", where there is no card in front: for the papers of a folder that wait. @returns 'dmy' | 'mdy' | '' */
const orderIn = (text) => { const s = clean(String(text ?? '').slice(0, 200)).replace(LEAD, '').replace(TAIL, '').trim(); return ORDER.find(([re]) => re.test(s))?.[1] || ''; };

module.exports = { read, clock, find, orderIn };
