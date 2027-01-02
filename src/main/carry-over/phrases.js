'use strict';
// What is said to carry values from one place into another: "put this invoice into my expenses sheet". It is taken only when a
// verb of carrying, a source and a target are all named and nothing else is said, as "copy this", "save this" and "add milk
// to the list" have to stay what they are. The sentence is cut at its little words, and then both halves must be read whole.
//   understand(text, { fresh, waiting, ready }) -> Wish | null
//     fresh: a card was confirmed a moment ago, so "do that for the rest" is about it; waiting: papers wait for a look;
//     ready: a card stands on the page without a question on the bar, so "put them in" is the yes to it
//   Wish = { act, from: { kind, name, what }, to: { kind, name, sheet }, want, only, folder, count }
//     act: 'carry' 'many' 'go' 'stop' 'pause' 'open' 'status' 'doubts' 'all' 'forget' 'ways' 'write'
//     folder: 'this' for the one in front or what is selected in it, 'downloads' 'desktop' 'documents', else a name in the user's words
//     to.same / from.same: "the same sheet": the target of the last card
//   choose(text, options) -> the option of a "which one?" that they name, or null
const { remembered } = require('../later');
const { opened } = require('../opening');
const { roleOf } = require('./labels');

const POLITE = /^(?:(?:hey|hi|ok|okay|oh|um+|uh+|er|bob|please|now|so|and|well|then|also|great|good|perfect|thanks|right|alright|just|quickly|kindly|(?:can|could|would|will) you(?: please| maybe| just| quickly)?|i(?:'d| would)? (?:want|like|need) you to|go ahead and|let's|you can|you could)[,!.]*\s+)+/i;
const TAIL = /(?:[,.]? +(?:please|for me|thanks|thank you|bob|now|right now|then|will you|would you|if you can|quickly|if possible))+$/i;
/** How it is to be done, which he does anyway. */
const MANNER = /[, ]+(?:(?:just |exactly |the )*(?:same (?:way )?)?(?:as|like) (?:last time|before|usual|always|the last (?:one|time))|the same way(?: as (?:last time|before))?|the usual way|(?:and |but )?(?:show|let) me (?:see )?(?:it |the card |that )?(?:first|before)|in the background)$/i;
const tidy = remembered((text) => {
  let s = String(text).trim().replace(/[‘’`]/g, "'").replace(/["“”]/g, '"').replace(/\s+/g, ' ').replace(/[.!\s]+$/, ''), was;
  if (/\?$/.test(s)) s = /^(?:(?:hey|ok|okay|bob|please|um+|uh+)[, ]+)*(?:can|could|would|will|do) you\b/i.test(s) ? s.replace(/[?\s]+$/, '') : `${s}`;
  s = s.replace(/^((?:(?:hey|ok|okay|bob|please)[, ]+)*)(?:would|do) you mind (putt|enter|add|copy|transferr|tak|gett|mov|typ|fill)ing\b/i, (_, lead, verb) => lead + ({ putt: 'put', transferr: 'transfer', tak: 'take', gett: 'get', mov: 'move', typ: 'type' }[verb.toLowerCase()] || verb));
  do { was = s; s = s.replace(POLITE, '').replace(TAIL, '').replace(MANNER, '').trim(); } while (s !== was);
  return s.replace(/\bin to\b/gi, 'into').replace(/\bspread sheet/gi, 'spreadsheet').replace(/\be-mail/gi, 'email').replace(/\bweb ?form/gi, 'web form').replace(/\bweb ?page/gi, 'web page').replace(/\bweb ?site/gi, 'website').replace(/\bout of\b/gi, 'from').replace(/\boff(?: of)?\b(?= (?:the|this|that|my|these)\b)/gi, 'from');
});
const re = opened;
const full = (s) => re(`^(?:${s})$`);

// --- what it is taken from --------------------------------------------------------------------------------------------------
// noun: [kind, what, how sure the bare word is]. 'paper' has values to carry; 'thing' needs "the dates in" or a verb that means values.
const NOUNS = [
  ['(?:e-?)?invoices?|bills?|credit notes?', '', 'invoice', 'paper'], ['receipts?|(?:till|sales|purchase) slips?|expenses?(?= receipts?)', '', 'receipt', 'paper'],
  ['letters?|invitations?|invites?', '', 'letter', 'paper'], ['emails?|mails?|messages?', 'mail', 'mail', 'paper'],
  ['statements?|quotes?|quotations?|estimates?|offers?|orders?|purchase orders?|order confirmations?|delivery notes?|pay ?slips?|business cards?|tickets?|booking confirmations?|bookings?|confirmations?|contracts?|cvs?|resumes?|résumés?', '', '', 'paper'],
  ['pdfs?|pdf files?|pdf documents?', 'file', '', 'sheet'], ['scans?|scanned (?:documents?|pages?|papers?)', 'scan', '', 'sheet'], ['photos?|pictures?|images?|screenshots?', 'scan', '', 'thing'],
  ['word (?:documents?|files?)|documents?|files?|attachments?|text files?|papers?|(?:excel|csv) files?|flyers?|brochures?|programmes?', 'file', '', 'thing'],
  ['forms?', 'window', 'form', 'thing'], ['web pages?|pages?|websites?|sites?', 'page', '', 'thing'], ['tables?|lists?|spreadsheets?|sheets?', '', 'table', 'thing'], ['windows?', 'window', '', 'thing'], ['notes?|texts?|paragraphs?', '', '', 'thing'],
  ['clipboard', 'clipboard', '', 'thing'], ['selection|selected (?:text|part|rows|cells|lines)|highlighted (?:text|part)|marked (?:text|part)', 'selection', '', 'thing'],
].map(([words, kind, what, how]) => ({ is: full(words), kind, what, how, words }));
const NOUN = NOUNS.map((n) => n.words).join('|');
const MANY = /(?:s|cvs)$/i;
const DET = "(?:this|that|these|those|the|my|our|his|her|their|an?|all (?:of )?(?:the|my|these|those|our)|all|every|each|every single|each of (?:the|these|those|my)|both|[A-Z][\\p{L}-]+'s)";
const ADJ = '(?:new|newest|latest|last|first|open|current|attached|scanned|paper|whole|entire|original|enclosed|selected|highlighted|marked|other|same|next|unread|received|incoming|signed|printed)';
const NUMBER = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, 'a dozen': 12 };
const COUNT = `(?:\\d{1,3}|${Object.keys(NUMBER).join('|')})`;
// Where it is, or how one tells it from others. What stands in front or was only just opened is "this".
const HERE = "(?:(?:that |which )?(?:i|i've|i have|we)(?: just| already)?(?: have| got)? (?:open(?:ed)?|here|in front(?: of me)?|on (?:the|my) screen|selected|highlighted|marked|copied|scanned|photographed|received|got|downloaded|saved|took|taken)(?: here| now| just now| earlier| today)?|(?:that's |that is |which is |that are )?(?:open|here|in front(?: of (?:me|us|you))?|on (?:the|my) screen|selected|highlighted|marked|i see|you see|we see)(?: here| now)?|(?:right )?here|over there)";
const NAME = "[\\p{L}\\p{N}][\\p{L}\\p{N}'&.+_-]*(?: [\\p{L}\\p{N}&][\\p{L}\\p{N}'&.+_-]*){0,4}";
const PLACES = { downloads: '(?:my |the )?downloads?(?: folder)?', desktop: '(?:my |the )?desktop(?: folder)?', documents: '(?:my |the )documents(?: folder)?|(?:my |the )?documents folder' };
const FOLDER = `(?:in|from|on|inside|out of|within) (?:(${Object.values(PLACES).join('|')})|((?:this|that|the|the open|the current|the same)(?: open| current| same)? (?:folder|directory|window))|(?:the |my |a )?(?:folder|directory) (?:called |named |with )?"?(${NAME})"?|(?:the |my )?"?(${NAME})"? (?:folder|directory))`;
const FOLDER_END = re(` ${FOLDER}$`, 'iu');
/** Words that are never the name of a paper or a table: then it is another sentence. */
const NO_NAME = /\b(?:tomorrow|tonight|today|later|at|on|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next|daily|weekly|and|or|then|but|into|from|to|if|when|while|because|with|without|using|put|enter|add|copy|move|open|send|save|please|this|that|these|those|it|them|about|as|every|each|not|don't|new|folder|directory|archive|trash|bin|a|an|the|my|our|me|you)\b/i;
const goodName = (s) => !s || (!NO_NAME.test(s) && s.length <= 60);

function folderOf(m) {
  const [, place, front, called, before] = m;
  if (front) return 'this';
  if (place) return Object.keys(PLACES).find((k) => full(PLACES[k]).test(place));
  const name = (called || before || '').replace(/^(?:the|my)\s+/i, '').trim();
  return goodName(name) ? name : '';
}

/** "This invoice", "the last five mails from Dana", "all the receipts in the folder March". @returns null when it is not that alone */
function paper(text) {
  let s = text.trim(), folder = '';
  if (/^(?:the |my )?clipboard$|^what(?:'s| is) (?:on|in) (?:the|my) clipboard$|^what i(?:'ve| have)?(?: just)? copied$/i.test(s)) return { kind: 'clipboard', what: '', name: '', how: 'thing', many: false, count: 0, folder };
  if (/^(?:the |my )?(?:selection|selected (?:text|part|rows|cells|lines)|highlighted (?:text|part))$|^what(?:'s| is| i(?:'ve| have)?)(?: just)? (?:selected|highlighted|marked)$/i.test(s)) return { kind: 'selection', what: '', name: '', how: 'thing', many: false, count: 0, folder };
  const f = FOLDER_END.exec(s);
  if (f) { folder = folderOf(f); if (!folder) return null; s = s.slice(0, f.index); }
  s = s.replace(re(`[, ]+${HERE}$`), '');
  // "The photo of the receipt": a receipt, read off a picture.
  const pictured = re(`^(?:${DET} )?(?:${ADJ} )?(photos?|pictures?|scans?|images?|screenshots?) (?:of|with|from) (?=(?:${DET} )?)`, 'iu').exec(s);
  if (pictured) {
    const inner = paper(s.slice(pictured[0].length));
    return inner && inner.how === 'paper' && !inner.folder ? { ...inner, kind: 'scan', many: MANY.test(pictured[1]) || inner.many, folder } : null;
  }
  const m = re(`^(?:(${DET}) )?(?:(?:last|first|latest|newest|next|other|these|those) )?(?:(${COUNT}) )?((?:${ADJ} )*)(?:"?(${NAME}?)"? )??(${NOUN})(?: (?:from|by|of|for|called|named|about) (?:the |my )?"?(${NAME})"?)?$`, 'iu').exec(s);
  if (!m) return null;
  const [, det = '', count = '', , before = '', noun, after = ''] = m, found = NOUNS.find((n) => n.is.test(noun)), whose = /'s$/i.test(det) ? det.slice(0, -2) : '';
  if (!found || !goodName(before) || !goodName(after)) return null;
  if (after && re(`^(?:${NOUN})$`).test(after)) return null; // "a list of invoices": which of the two is meant?
  const every = /^(?:every|each|both|all)\b/i.test(det) || /^these|^those/i.test(det), plural = MANY.test(noun) || /^(?:every|each)/i.test(det);
  // "This school letter" is the one in front: its name is no search.
  const pointed = /^(?:this|that|these|those)\b/i.test(det) || new RegExp(`${HERE}$`, 'i').test(text);
  return { kind: found.kind, what: found.what, how: found.how, name: pointed ? '' : [whose, before, after].filter(Boolean).join(' '), many: plural && (every || MANY.test(noun)), pointed, bare: !det, count: count ? Number(count) || NUMBER[count.toLowerCase()] || 0 : 0, folder };
}

// --- what of it -----------------------------------------------------------------------------------------------------------------
const WANT = [
  ['people', "(?:names|people|persons|guests|participants|attendees|members|contacts|students|players|customers|recipients|senders|addressees|colleagues|applicants)(?: and (?:their )?(?:(?:e?mail )?addresses|numbers|(?:phone|mobile) numbers|emails|details))?|everyone|everybody|names and addresses"],
  ['dates', '(?:(?:exam|due|important|meeting|event|delivery|travel|training|concert|key) )?(?:dates?|deadlines?|appointments?|events?|meetings?|exams?|sessions?|lessons|tests|bookings|matches|games|gigs|flights?)(?: and (?:times?|places?|deadlines|dates|events|appointments))?|schedule|timetable|agenda'],
  ['rows', '(?:line )?items|lines|rows|entries|positions|articles|products|transactions|payments|table|rows of the table|lines of the table|things|ingredients'],
  ['one', '(?:(?:main|important|relevant|right|key|contact|address|payment|invoice|customer|personal|same) )?(?:details?|data|info(?:rmation)?|values?|numbers|figures|amounts|sums|contents?|fields?|particulars|results?|facts|prices|costs|totals)|everything|all'],
].map(([want, words]) => ({ want, is: full(words) }));
const SINGLE_DAY = /^(?:date|appointment|event|meeting|deadline|exam|booking|flight)$/i;
/** "The total and the date": boxes by their names, as the papers call them. */
function boxes(text) {
  const list = text.replace(/^(?:only|just) /i, '').split(/\s*,\s*(?:and )?|\s+and\s+|\s+plus\s+/i).map((s) => s.replace(/^(?:the|its|his|her|their|my|our|only|just|an?)\s+/i, '').trim()).filter(Boolean);
  return list.length && list.length <= 8 && list.every((x) => x.length <= 30 && roleOf(x).role) ? list : null;
}
const DETAIL = /^(?:(?:only|just) )?(?:(?:all|all of|both|each of|every one of) )?(?:the |all the |these |those |its |any )?(.+)$/i;
function detail(text) {
  const words = DETAIL.exec(text.trim())?.[1].replace(/^(?:all|two|three|four|five|six) (?!of)/i, '') || '', known = WANT.find((w) => w.is.test(words)), single = SINGLE_DAY.test(words);
  if (known && !single) return { want: known.want, only: [] };
  const only = boxes(text);
  if (single) return { want: 'dates', only: roleOf(words).role ? [words.toLowerCase()] : [], single: true };
  return only ? { want: '', only } : null;
}

const SEEN = /^(?:all )?(?:(?:of )?(?:these|those)(?: selected| highlighted| marked)?|the (?:selected|highlighted|marked)) (?:exam |due |important |key )?(?:dates|deadlines|appointments|events)(?: here| on (?:the|my) screen)?$/i;
/** A source as a whole. @returns { paper, want, only } or null */
function source(text) {
  // "The invoice details" are the details of the invoice.
  const s = text.trim().replace(/^of /i, '').replace(/^((?:the|this|that|my) )?(invoice|receipt|bill|letter|e?mail) (details|data|values|figures|numbers|info(?:rmation)?)$/i, (_, det = 'the ', thing, words) => `the ${words} of ${det}${thing}`), whole = paper(s);
  if (whole) return { paper: whole, want: '', only: [], bare: true };
  if (/^(?:what|everything|all)(?:'s| is| that's| that is)? (?:in|on|written in|written on|printed on) /i.test(s)) { const p = paper(s.replace(/^.*?\b(?:in|on) /i, '')); return p && { paper: p, want: '', only: [] }; }
  if (/^(?:everything|all) i(?:'ve| have)?(?: just)? copied$/i.test(s)) return { paper: paper('what I copied'), want: '', only: [] };
  // "These dates" are the ones in front of them, or those that they have selected.
  if (SEEN.test(s)) return { paper: { kind: /selected|highlighted|marked/i.test(s) ? 'selection' : '', what: '', name: '', how: 'paper', many: false, count: 0, folder: '', pointed: true }, want: 'dates', only: [], seen: true };
  // "The rows of the table in this PDF": every cut is tried, the first that reads on both sides is it.
  for (const m of s.matchAll(/ (?:from|out of|in|on|of|at|inside|mentioned in|listed in|named in|written on|given in) /gi)) {
    const d = detail(s.slice(0, m.index)), p = d && paper(s.slice(m.index + m[0].length));
    if (p) return { paper: p, want: d.want, only: d.only, single: d.single };
  }
  return null;
}

// --- where it goes ---------------------------------------------------------------------------------------------------------------
const SHEET = '(?:excel |google |csv )?(?:spreadsheets?|sheets?|tables?|workbook|worksheet)|excel(?: (?:file|sheet|table|workbook|list))?|google sheets?|csv(?: file)?|trackers?|log|logbook|ledger|bookkeeping';
const TO = '(?:the|my|our|this|that|his|her|their|an? existing)';
const OPEN = '(?:open|current|existing|opened|same|right|usual|big|shared|online|other|new)';
const LISTS = '(?:check ?)?list';
const NEVER_NEW = /^(?:an?|another|some|one)\b(?! existing)|\bnew (?:spreadsheet|sheet|table|workbook|excel|file|list|document)\b/i;
const LIST_NOT_NAMED = /^(?:to-?do|todo|task|tasks|reading|watch|watching|play|wish|bucket|shopping|grocery|packing)$/i; // these lists hold things, and no values of a paper

/** @returns { kind, name, sheet } or null */
function target(text, { fresh = false } = {}) {
  let s = text.trim(), sheet = '', m;
  if (fresh && /^(?:the |that )?same (?:sheet|spreadsheet|table|list|form|place|file|calendar|one)$|^(?:there|it|in there)$/i.test(s)) return { kind: '', name: '', sheet: '', same: true };
  if (NEVER_NEW.test(s)) return null;
  s = s.replace(re(`[, ]+(?:${HERE})$`), '');
  // "The next row of", "the right columns of my table".
  s = s.replace(/^(?:the |a |its |their )?(?:(?:next|last|first|new|empty|free|right|correct|matching|next free|next empty|bottom|end|proper) )+(?:rows?|lines?|columns?|cells?|boxes|fields|places|end|bottom)? ?(?:of|in|on|at) (?=(?:the|my|our|this|that)\b)/i, '').replace(/^(?:the )?(?:bottom|end|columns|rows|cells) (?:of|in) (?=(?:the|my|our|this|that)\b)/i, '');
  if ((m = re(`^(?:the |my )?(?:(?:tab|sheet) (?:called |named )?"?(${NAME})"?|"?(${NAME})"? (?:tab|sheet)) (?:of|in|on) (.+)$`, 'iu').exec(s))) {
    const inner = target(m[3]);
    if (inner && ['excel', 'sheet-file', 'paste'].includes(inner.kind) && goodName(m[1] || m[2])) return { ...inner, sheet: (m[1] || m[2]).trim() };
  }
  if ((m = /^(?:the |my |our )?(?:(?:file|sheet|table|workbook|list) )?"?((?:[\p{L}\p{N}][\p{L}\p{N} _&()+.-]{0,60})\.(xlsx|xlsm|xls|csv|tsv|docx|dotx))"?$/iu.exec(s))) return { kind: /^do/i.test(m[2]) ? 'document' : 'sheet-file', name: m[1].trim(), sheet };
  if (re(`^(?:${TO} )?(?:${OPEN} )?(?:google |outlook |work |private |family |shared |personal |own )?(?:calendar|agenda|diary|planner)$`).test(s)) return { kind: 'calendar', name: (/\b(google|outlook|work|private|family|shared|personal)\b/i.exec(s) || [])[0]?.toLowerCase() || '', sheet };
  if (re(`^(?:${TO} )?(?:${OPEN} )?(?:to-?do(?:s| lists?)?|tasks?(?: lists?)?|list of tasks)$`).test(s)) return { kind: 'list', name: 'tasks', sheet };
  if ((m = re(`^(?:${TO} )?(?:${OPEN} )?(?:"?(${NAME})"? )??(forms?|application(?: form)?|questionnaire|web form|boxes|fields)(?: (?:on|in|of) (?:the|this|that) (?:web page|page|website|site|window|screen|browser|left|right|program))?$`, 'iu').exec(s))) return goodName(m[1]) && !/s$/i.test(m[2].replace(/boxes|fields/i, '')) ? { kind: 'form', name: (m[1] || '').trim(), sheet } : null;
  if ((m = re(`^(?:${TO} )?(?:${OPEN} )?(?:"?(${NAME})"? )?(?:word )?(template|contract|agreement|letter template|word (?:document|file|template))$`, 'iu').exec(s))) return goodName(m[1]) ? { kind: 'document', name: [m[1], /template|word/i.test(m[2]) ? '' : m[2]].filter(Boolean).join(' '), sheet } : null;
  if ((m = re(`^(?:${TO} )?(?:${OPEN} )?${LISTS} (?:of |with |called |named |for )(?:the |my |our )?"?(${NAME})"?$`, 'iu').exec(s))) return goodName(m[1]) ? { kind: 'list', name: m[1].trim(), sheet } : null;
  if ((m = re(`^(?:${TO} )?(?:${OPEN} )?(?:"?(${NAME})"? )?${LISTS}$`, 'iu').exec(s)) && /^(?:the|my|our|this|that|his|her|their)\b/i.test(s)) return goodName(m[1]) && !LIST_NOT_NAMED.test(m[1] || '') ? { kind: 'list', name: (m[1] || '').trim(), sheet } : null;
  if ((m = re(`^(?:(${TO}) )?(?:${OPEN} )*(?:"?(${NAME}?)"? )??(?:${OPEN} )?(${SHEET})(?: (?:called |named )?"?(${NAME})"?| (?:for|of|with|about) (?:the |my )?"?(${NAME})"?)?$`, 'iu').exec(s))) {
    const [, det, before = '', kind, called = '', about = ''] = m, name = called || [before, about].filter(Boolean).join(' ');
    if (![before, called, about].every(goodName)) return null;
    // "Into tables": without "my" or "the" it has to be Excel itself, or a name beside it.
    if (!det && !name && !/excel|google sheets|csv/i.test(kind)) return null;
    if (/^log$/i.test(kind) && !name) return null;
    return { kind: /google/i.test(kind) ? 'paste' : /csv/i.test(kind) ? 'sheet-file' : 'excel', name: (/^(?:trackers?|log|logbook|ledger|bookkeeping)$/i.test(kind) ? [name, name ? '' : kind].filter(Boolean).join(' ') : name).replace(/^(?:excel|google)$/i, ''), sheet };
  }
  if ((m = /^(?:my|our|the) (?:(household|monthly|travel|business|yearly|annual|private|work|office) )?(expenses?|budget|accounts|expense report|outgoings|costs|spendings?|bookkeeping)(?: (?:for|of) ([\p{L}\d ]{3,20}))?$/iu.exec(s))) return { kind: '', name: [m[1], m[2], m[3]].filter(Boolean).join(' '), sheet, loose: true };
  return null;
}

// --- the sentence ------------------------------------------------------------------------------------------------------------------
const VERB = '(?:put|enter|add|copy|transfer|take|get|move|type(?: up| in)?|fill(?: in)?|write|log|record|carry(?: over)?|bring|stick|pop|key(?: in)?|insert|import|pull|grab|(?:note|jot)(?: down)?|book|register|file|chuck|drop|list|input|paste|read|collect|extract|bung|shove|throw|feed|schedule)';
/** These say that values are meant, whatever the source is. */
const VALUES = /^(?:enter|transfer|carry|log|record|key|register|input|type|import|extract|read|fill|feed)\b/i;
const FILL = '(?:auto ?fill|pre ?fill|fill|complete|populate)';
const PREP = / (?:over )?(?:into|to|onto|in|on|under) /gi;
const AND = /^(.+?),? and (?:then )?(?:put|enter|add|copy|type|write|stick|move|log|transfer|bring|pop|place|insert|drop|record)(?: up| in)? (?:it|them|that|those|these|everything|all of (?:it|them)|them all|it all|the results?|the details|the values)(?: all| over)? (?:into|to|onto|in|on|under) (.+)$/i;

const empty = { kind: '', name: '', what: '' };
const made = (act, more = {}) => ({ act, from: { ...empty }, to: { kind: '', name: '', sheet: '' }, want: 'one', only: [], folder: '', count: 0, ...more });

/** Both halves are read: whether that is a wish for him. */
function wish(from, to, verb, { fresh }) {
  const { paper: p } = from;
  if (!p) return null;
  const filling = verb === 'fill', details = !from.bare, meant = VALUES.test(verb), sheet = ['excel', 'sheet-file', 'paste'].includes(to.kind) || to.same;
  const copied = ['clipboard', 'selection'].includes(p.kind) && sheet && to.name; // that is never a thing by itself
  if (/^(?:read|import)$/i.test(verb) && !details && !['paper'].includes(p.how) && !to.name) return null; // "import the csv file into Excel" is about opening it
  if (/^read$/i.test(verb) && to.kind === 'form') return null; // "read the letter in the form"
  if (p.how === 'thing' && !details && !filling && !meant && !copied) return null; // "put this file into …" may as well be about the file itself
  if (p.how === 'thing' && !details && p.what === 'table' && to.kind !== 'form' && !to.name) return null; // tables and lists of a page have their own part
  if (p.how === 'sheet' && !details && !filling && !sheet && to.kind !== 'form') return null;
  if (p.kind === 'page' && from.want === 'rows' && sheet && !to.name) return null; // the list on a website goes to "Table from a website"
  if (to.loose && !(p.how === 'paper' && p.kind !== 'mail') && !details) return null; // "my expenses" is only a sheet beside a paper with a sum
  if (to.kind === 'document' && !details && !filling) return null;
  if (to.kind === 'list' && !details && !(['invoice', 'receipt'].includes(p.what) && to.name !== 'tasks')) return null; // "add this mail to my to-do list" is about the mail
  if (to.kind === 'calendar' && !details && !(['letter', 'mail'].includes(p.what) && /^(?:add|enter|book|transfer|put)/i.test(verb) && p.what === 'letter')) return null;
  if (to.kind === 'list' && !to.name && !from.want && !from.only.length && p.what !== 'receipt' && p.what !== 'invoice') return null;
  let want = from.want || 'one';
  if (to.kind === 'calendar') want = 'dates';
  else if (from.single) want = 'one';
  if (to.kind === 'calendar' && from.want === 'people') return null;
  if (from.seen && to.kind !== 'calendar') return null; // names and numbers without a paper are a list that they have copied, see parts/many.js
  if (p.many) {
    // One paper can be called by its many: "the numbers in these tables". Several need a place where they lie, or are pointed at.
    if (!p.folder && !p.count && !p.pointed && !(p.kind === 'mail' && p.name) && !(p.bare && fresh)) return null;
    if (to.kind === 'form') return null; // one form takes one paper
  }
  const { kind, name, what, folder, count } = p;
  return made(p.many ? 'many' : 'carry', { from: { kind, name, what }, to: { kind: to.kind, name: to.name, sheet: to.sheet, ...(to.same && { same: true }) }, want, only: to.kind === 'calendar' ? [] : from.only, folder: folder || (p.many && !p.count && p.pointed ? 'this' : ''), count });
}

function split(s, verb, rest, info) {
  rest = rest.replace(/ for (?=(?:my|our|the) (?:calendar|agenda|diary)$)/i, ' into ');
  const cuts = [...rest.matchAll(PREP)].reverse();
  for (const c of cuts) {
    const to = target(rest.slice(c.index + c[0].length), info), from = to && source(rest.slice(0, c.index).replace(/ (?:and|over|down|up)$/i, ''));
    const got = from && wish(from, to, verb, info);
    if (got) return got;
  }
  return null;
}

function carry(s, info) {
  let m;
  // "Fill in this form from that PDF", "fill it out with the details from the letter".
  if ((m = re(`^${FILL}(?: (?:in|out|up))? (.+?)(?: (?:in|out|up))?,? (?:with the help of|with|from|using|based on|by using|according to|by) (.+)$`).exec(s))) {
    for (const c of [...s.matchAll(/ (?:with the help of|with|from|using|based on|by using|according to|by) /gi)]) {
      const left = s.slice(0, c.index).replace(re(`^${FILL}(?: (?:in|out|up))? `), '').replace(/ (?:in|out|up)$/i, ''), right = s.slice(c.index + c[0].length);
      const to = /^(?:this|that)$/i.test(left) ? { kind: 'form', name: '', sheet: '' } : target(left, info), from = to && source(right), got = from && !from.paper.many && wish(from, to, 'fill', info);
      if (got) return got;
    }
  }
  if ((m = re(`^(?:use|take|get) (.+?),? (?:to|and(?: use (?:it|them) to)?) ${FILL}(?: (?:in|out|up))? (.+?)(?: (?:in|out|up))?(?: with (?:it|them|that|those))?$`).exec(s))) {
    const to = target(m[2], info) || (/^(?:this|that)$/i.test(m[2]) && { kind: 'form', name: '', sheet: '' }), from = to && source(m[1]);
    if (from && !from.paper.many) return wish(from, to, 'fill', info);
    return null;
  }
  if ((m = re(`^update (.+?) (?:with|from|using) (.+)$`).exec(s))) {
    const to = target(m[1], info), from = to && source(m[2]);
    return from ? wish(from, to, 'enter', info) : null;
  }
  // "Take the receipts and put them in my sheet".
  if (/^(?:take|make|do|get) (?:an?|another|one) (?:new )?(?:screenshot|photo|picture|scan|copy)\b/i.test(s)) return null; // that has to be made first
  if ((m = AND.exec(s))) {
    const first = re(`^(${VERB}) (.+)$`).exec(m[1]), to = first && target(m[2], info), from = to && source(first[2]);
    if (from) return wish(from, to, 'enter', info);
  }
  if ((m = re(`^(${VERB}) (.+)$`).exec(s))) return split(s, m[1], m[2], info);
  // "I need this receipt in my sheet", "this invoice belongs in the table".
  if ((m = /^(?:i (?:need|want|would like|'d like)|i'd like|we need) (.+)$/i.exec(s))) return split(s, 'enter', m[1], info);
  if ((m = /^(.+?) (?:(?:should|has to|have to|needs? to|must|can) (?:go|be|get|come)(?: (?:put|entered|added|copied))?|goes|go|belongs?) (?=(?:in|into|to|onto|on)\b)(.+)$/i.exec(s))) return split(s, 'enter', `${m[1]} ${m[2]}`, info);
  // "Into my expenses sheet put this invoice".
  if ((m = re(`^(?:in|into|to|on|onto) (.+?),? (${VERB}) (.+)$`).exec(s))) {
    const to = target(m[1], info), from = to && source(m[3]);
    return from ? wish(from, to, m[2], info) : null;
  }
  return null;
}

// --- right after a card, and about what waits --------------------------------------------------------------------------------------
const PAPERS = '(?:invoices|bills|receipts|letters|e?mails|messages|pdfs|scans|photos|pictures|files|documents|papers|statements|orders|quotes|pages|tickets|forms|attachments|contracts|business cards|cvs)';
const ONE = '(?:invoice|bill|receipt|letter|e?mail|message|pdf|scan|photo|picture|file|document|paper|statement|order|quote|page|ticket|contract|business card|cv)';
const AGAIN = '(?:do|repeat|and|same|the same|go on|carry on|continue|keep going|now|then)';
const TOO = '(?:,? (?:too|as well|also|the same way|like that|in the same way|like this one))?';
// "The rest of the folder", "the whole folder": the folder that the last one came from.
const WHOLE = /^(?:(?:do|repeat|and|the same|same|go on with|carry on with|continue with|now|then|take|that) )*(?:(?:for|with|to) )?(?:(?:all )?the )?(?:(?:rest|others|other ones|remaining ones|whole|entire|remaining|everything else|everything|all) )?(?:(?:of|in|from) )?(?:the |this |that )?(?:whole |entire |same )?folder(?:,? (?:too|as well|also|the same way|like that))?$/i;
// "Now February", "the ones in the February folder too".
const FOLDERS = re(`^(?:(?:do|and|now|then|also|same|the same|take|that|it) )*(?:(?:for|with) )?(?:(?:the |all the |all )?(?:ones|others|${PAPERS}) (?:in|from) )?(?:the folder "?(${NAME})"?|(?:the |my )?"?(${NAME})"? folder)(?:,? (?:too|as well|also|next|the same way))?$`, 'iu');
const REST = re(`^(?:${AGAIN} )*(?:(?:that|this|it|the same|the same thing) )?(?:again )?(?:(?:for|with|to) )?((?:all |every one |everyone |each )?(?:of )?(?:(?:the|these|those|my) )?(?:rest|others|other ones|remaining ones|remaining|other ${PAPERS}|remaining ${PAPERS}|${PAPERS}|of them)(?: of (?:them|the ${PAPERS}|these ${PAPERS}))?|all of them|every(?: other)? ${ONE})$`);
const THIS_ONE = re(`^(?:(?:do|and|now|then|also|same|the same|again) )*(?:(?:that|the same|it|this) )?(?:again )?(?:(?:for|with) )?(?:(this|that|the next(?! (?:one|page))|the last)(?: (one|${ONE}))|(this)(?= (?:too|as well)))${TOO}$`);
const ADD_TOO = re(`^(?:add|put|enter|do|take|log|include) (?:in )?(this|that|the next) (one|${ONE})(?: in)?(?:,? (?:too|as well|also))(?: there| in there)?$`);
const kindOf = (word) => { const n = NOUNS.find((x) => x.is.test(word || '')); return n ? { kind: n.kind, what: n.what } : { kind: '', what: '' }; };

function next(s, info, text) {
  let m = ADD_TOO.exec(s) || null;
  if (m) return made('carry', { from: { ...empty, ...kindOf(m[2]) }, to: { kind: '', name: '', sheet: '', same: true }, want: '' });
  m = re(`^(?:add|put|enter|log|copy) (this|that) (one|${ONE}) (?:in|into|to|on|onto|under) (.+)$`).exec(s);
  if (m && /one/i.test(m[2])) { const to = target(m[3], info); if (to) return made('carry', { to, want: '' }); }
  const same = { kind: '', name: '', sheet: '', same: true };
  if (/^(?:(?:do|and|now|then|take|go on with|the) )*(?:the )?next (?:one|invoice|receipt|bill|letter|mail|paper|file)$/i.test(s)) return made('carry', { from: { ...empty, ...kindOf(/(\w+)$/.exec(s)[1]) }, to: same, want: '' });
  if (/^(?:the )?same (?:for|with) (?:this|that)(?: one)?$|^(?:the )?same again(?: for this(?: one)?)?$/i.test(s)) return made('carry', { from: { ...empty }, to: same, want: '' });
  if (WHOLE.test(s) && /\b(?:do|repeat|same|and|now|too|also|as well|rest|go on|carry on|continue|like that|the same way)\b/i.test(text)) return made('many', { from: { ...empty }, folder: '', want: '' });
  if ((m = FOLDERS.exec(s)) && /\b(?:do|same|and|now|too|also|as well|next)\b/i.test(text)) { const folder = (m[1] || m[2]).replace(/^(?:the|my) /i, ''); if (goodName(folder) && !/^(?:whole|entire|same|this|that|next|open|downloads?)$/i.test(folder)) return made('many', { from: { ...empty }, folder, want: '' }); }
  if ((m = THIS_ONE.exec(s)) && /\b(?:do|same|now|and|again|too|well|also|next|then)\b/i.test(text)) return made('carry', { from: { ...empty, ...kindOf(m[2]) }, to: { kind: '', name: '', sheet: '', same: true }, want: '' });
  const f = FOLDER_END.exec(s), folder = f ? folderOf(f) : '';
  if (f && !folder) return null;
  const t = (f ? s.slice(0, f.index) : s).replace(re(`${TOO}$`), '');
  if (!(m = REST.exec(t))) return null;
  if (/^(?:all )?(?:the |these |those |my )?(?:\w+)$/i.test(t) && !folder && !/\b(?:rest|others?|remaining)\b/i.test(t)) return null; // "the receipts" alone says nothing yet
  // Somebody who reads "others" out loud wants nothing: it takes "the rest", or a word that goes on.
  if (!/\b(?:do|repeat|same|and|now|too|also|then|as well|go on|carry on|continue|keep going)\b/i.test(text) && !/^(?:all )?(?:of )?the (?:rest|others)\b/i.test(t)) return null;
  const word = new RegExp(PAPERS, 'i').exec(m[1])?.[0] || re(ONE).exec(m[1])?.[0] || '';
  return made('many', { from: { ...empty, ...(/^(?:files|papers|documents)$/i.test(word) ? {} : kindOf(word)) }, folder, want: '' });
}

const BATCH = `(?:the |my |these |those )?(?:${PAPERS}|batch|rest|folder|carrying over|carry over)`;
const DONE_ = '(?:finished|done|ready|through|complete|completed|in)';
const WAITING = [
  [re(`^(?:did you (?:finish|do|get through|complete|put in|enter)|have you (?:finished|done|completed|got through|put in|entered)|are you (?:finished|done|ready|through) with|how far are you(?: with)?|how is it going with|is|are|what(?:'s| is) (?:the state of|happening with|left of)) (?:all (?:of )?)?${BATCH}(?: ${DONE_})?(?: (?:yet|now|already))?\\??$|^how far (?:are you|did you get|have you got(?:ten)?)(?: with ${BATCH})?\\??$|^how many(?: ${PAPERS}| of them| papers)? (?:are|were|have|did|do|is)(?: (?:you|still|already|there|been|be|to))*(?: (?:in|done|left|missing|go|do|put in|entered|finished|waiting|to do))+(?: (?:now|yet|already|so far))?\\??$`), 'status'],
  [/^(?:what|which(?: ones?| papers?)?) (?:are|were) you (?:still )?(?:not sure|unsure|in doubt)(?: (?:of|about))?\??$|^why (?:do|are) (?:they|those|the others|these)(?: \w+)? (?:wait|waiting|not in|need a look|left)\??$|^what(?:'s| is) (?:wrong|the matter) with (?:them|those|the others)\??$/i, 'doubts'],
  [/^(?:(?:they|those|these)(?:'re| are) (?:all )?(?:fine|right|correct|ok|okay|good)[,.;]? (?:so |and |just )?)?(?:put|enter|write|add) (?:(?:them|those|these) all(?: in)?|all of (?:them|those|these)(?: in)?|(?:in )?all of (?:them|those)|everything in|the doubtful ones in|the others in)(?: (?:anyway|as they are|like that|now))*$/i, 'all'],
  [re(`^(?:carry on|go on|continue|keep going|resume|proceed)(?: (?:with|on))? ${BATCH}$`), 'go'],
  [re(`^(?:put in|enter|add|write|do|take) (?:all )?(?:the |those |these )?(?:ones?|${PAPERS}|\\w+)(?: (?:that|which))?(?: (?:are|is))? (?:ready|clear|settled|fine now|done now)(?: (?:in|now))?$|^put (?:the )?ready ones in$`), 'go'],
  [re(`^(?:stop|cancel|end|abort) (?:putting in |entering |with |doing |adding |carrying over |copying )?${BATCH}$`), 'stop'],
  [re(`^(?:pause|hold)(?: on)?(?: with)? ${BATCH}$`), 'pause'],
  [re(`^(?:which|what) (?:ones?|${PAPERS}|papers?|of them)?(?: (?:do|does|did|are|is))?(?: (?:still|you))*(?: (?:need|needs|waits?|waiting|want|not sure|unsure|open|left))+(?: (?:a|another) look| me| for (?:me|a look)| for| of| about)*\\??$`), 'open'],
  [re(`^(?:show|open|let me see|bring up)(?: me)? (?:the |those |all (?:the )?)?(?:ones?|${PAPERS}|papers?|doubtful ones|doubtful ${PAPERS}|rest)?(?: ?(?:that|which))?(?: (?:are|is|still))*(?: (?:need|needs|waiting|wait|waits|doubtful|you(?:'re| are| were) (?:not sure|unsure)(?: (?:of|about))?))?(?: (?:a|another) look| for (?:me|a look))?$`), 'open'],
];
const NAMING = [
  [/^(?:open|show(?: me)?|go to|bring up|start) (?:the |your )?(?:page )?"?carry[ -]?over"?(?: page)?$/i, () => made('open')],
  [/^(?:stop|cancel) (?:the )?carry(?:ing)?[ -]?over$/i, () => made('stop')],
  [/^(?:show(?: me)?|open|list|which|what)(?: (?:are|is))? (?:the |your |my )?(?:remembered |saved )?ways (?:of|for|to) (?:carry(?:ing)? (?:things )?over|carrying values|filling in(?: .+)?|fill in .+)(?: (?:do )?you (?:know|remember|have))?\??$/i, () => made('ways')],
  [/^(?:show(?: me)?|open|list) (?:the |your )?remembered ways$|^what ways (?:do|did|have) you (?:remember|remembered|know|learned|keep)\??$/i, () => made('ways')],
  [/^(?:forget|delete|remove|erase) (?:all (?:of )?)?(?:the |your |my )?(?:remembered )?ways (?:of|for) (?:carry(?:ing)? (?:things )?over|carrying values)$|^(?:forget|delete|remove|erase) (?:all (?:of )?)?(?:the |your )?remembered ways$/i, () => made('forget', { all: true })],
  [/^(?:forget|delete|remove|erase|unlearn) (?:how (?:you|to|we) (?:fill(?: in| out| up)?|enter things (?:in|into)|put things (?:in|into)|do)|(?:the |that |your )?(?:remembered )?way (?:for|of|to fill(?: in| out)?|into|of filling(?: in| out)?|you fill(?: in| out)?)) (?:the |my |our )?"?(.+?)"?$/i, (m) => { const name = target(`my ${m[1]}`)?.name || m[1].replace(/ (?:sheet|spreadsheet|table|form|list|excel|calendar)$/i, ''); return goodName(name) ? made('forget', { to: { kind: '', name, sheet: '' } }) : null; }],
];
const PUT_IN = /^(?:(?:yes|okay|ok|all right|fine)[, ]+)?(?:put (?:it|them|that|those|the values|everything|the row) in|enter (?:it|them|the values)|write (?:it|them) in)(?: (?:now|after all|anyway|like that|like this))*$/i;

function understand(text, { fresh = false, waiting = false, ready = false } = {}) {
  if (typeof text !== 'string' || text.length > 320 || /\n/.test(text)) return null;
  const s = tidy(text), info = { fresh, waiting };
  const batch = waiting && WAITING.find(([is]) => is.test(s));
  if (batch && !/^(?:show|open)(?: me)?(?: the| all(?: the)?)?(?: \w+)?$/i.test(s)) return made(batch[1]);
  if (!s || /\?$/.test(s) && !/^(?:which|what|show)\b/i.test(s)) return null;
  for (const [is, make] of NAMING) { const m = is.exec(s); if (m) return make(m); }
  if (ready && PUT_IN.test(s)) return made('write');
  // "Do that for the rest" has the last card as its example; without one it stays with whoever does the rest.
  return (fresh && next(s, info, text)) || carry(s, info);
}

/** The answer to "Which list: Guests or Club members?" */
function choose(text, options = []) {
  if (String(text ?? '').length > 200) return null; // dictated by mistake, and slow to look through
  const s = tidy(text).toLowerCase().replace(/^(?:(?:the|take|use|i mean|i meant|it's|that's|put it in(?:to)?|in(?:to)?|to|my|no,?|yes,?) )+/i, '').replace(/ (?:one|list|sheet|table|file|please)$/i, '').trim(), n = ['first', 'second', 'third', 'fourth', 'fifth'].indexOf(s), last = s === 'last';
  if (!s || !options.length) return null;
  if (n >= 0 || last) return options[last ? options.length - 1 : n] || null;
  const flat = (x) => String(x).toLowerCase().replace(/\.[a-z]{3,4}$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), said = flat(s), same = options.filter((o) => flat(o.name) === said);
  if (same.length === 1) return same[0];
  const near = said.length > 2 ? options.filter((o) => said.split(' ').every((w) => ` ${flat(o.name)}`.includes(` ${w}`))) : [];
  return near.length === 1 ? near[0] : null;
}

/** "Try again", "it's open now": after he could not find what was meant. @returns 'again' | 'open' | '' */
function retry(text) {
  const s = String(text ?? '').slice(0, 120).trim().replace(/[‘’]/g, "'").replace(/[.!\s]+$/, '').replace(/^(?:(?:ok|okay|now|so|there|right|done|bob|please)[ ,.!]+)+/i, '');
  return /^(?:try (?:it |that |this )?(?:again|once more|now)|once more|again|do it again)(?: (?:please|now|bob))*$/i.test(s) ? 'again' : /^(?:it|that|the (?:sheet|file|list|form|document|folder|invoice|mail))(?:'s| is) (?:now )?(?:open|there|closed|selected|done)(?: now)?$|^i(?:'ve| have)? (?:just )?(?:opened|closed|selected|got) (?:it|that|the \w+)(?: (?:now|open))*$/i.test(s) ? 'open' : '';
}

module.exports = { retry, understand, choose, source, target, tidy };
