'use strict';
// What is said to turn a page into a table, to its columns, to the round that is going on, and to a saved list.

const POLITE = /^(?:(?:hey|hi|ok|okay|oh|bob|please|now|so|and|well|then|can you|could you|would you|will you|i want you to|i'd like you to|let's)[, ]+)+/i;
const tidy = (s) => String(s || '').trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/(?:,? (?:please|thanks|thank you|bob))+[.!?]*$/i, '').replace(/[.!?]+$/, '').replace(POLITE, '').trim();

const ADDRESS = /\b((?:https?:\/\/)?(?:[a-z\d-]+\.)+[a-z]{2,12}(?::\d+)?(?:\/[^\s,"“”]*)?)/i;
const PAGE = "(?:(?:this|that|the|my) (?:open |current |whole )?(?:website|web site|web ?page|site|page|listing|search results?|results page)|this (?:list|directory|catalog(?:ue)?|timetable)|what(?:'s| is) on this (?:page|site|website))";
const TABLE = '(?:a |an |one )?(?:big |proper |real |new |live )?(?:table|spreadsheet|excel (?:table|sheet|file)|csv(?: file)?|sheet)';
const THINGS = '(?:list|entries|items|products|jobs|job offers|offers|clubs|results|events|courses|listings|prices|rows|shops|books|times|departures|flats|recipes|articles|trips)';
const EXCEL = '(?:an? |my )?(?:excel|google sheets|spreadsheet|csv)(?: file| table| sheet)?', THROW = '(?:put|get|chuck|stick|throw|pop|dump|bung|pull|copy|move|bring|export|extract|save|collect)';
const WITH = '(?:,? (?:with|and|showing|containing|columns?:?) (?:just |only |the )?(?:columns? (?:for |with )?)?(.+))?';
const MAKE = [
  new RegExp(`^(?:turn|make|convert|change|transform) ${PAGE} (?:in)?to ${TABLE}${WITH}$`, 'i'),
  new RegExp(`^(?:make|create|build|give me|get me|i want|i need|draw up) (?:me )?${TABLE} (?:out )?(?:of|from|with (?:the ${THINGS} (?:of|from|on)|everything on)) ${PAGE}${WITH}$`, 'i'),
  new RegExp(`^(?:put|get|collect|extract|pull|scrape|gather|save|grab) (?:me )?(?:all )?(?:of )?(?:the )?(?:${THINGS} )?(?:(?:on|from|of|in) )?${PAGE} (?:in|into|to|as) ${TABLE}${WITH}$`, 'i'),
  new RegExp(`^(?:scrape|harvest) ${PAGE}${WITH}$`, 'i'),
  new RegExp(`^(?:collect|extract|pull|scrape|gather|grab) (?:me )?(?:all )?(?:of )?(?:the |every )?${THINGS} (?:on|from|of|in|off) ${PAGE}${WITH}$`, 'i'),
  new RegExp(`^(?:extract|pull|get|grab|take|copy|collect) (?:me )?(?:the |all the |a )?(?:tables?|lists?) (?:from|off|out of|on) ${PAGE}${WITH}$`, 'i'),
];
/** "Put this list into Excel": only with a web page in front, a list can stand in Word as well. */
const INTO = new RegExp(`^${THROW} (?:me )?(?:(?:all )?(?:of )?(?:the |these |those )?(?:${THINGS} )?(?:(?:on|from|of|in) )?${PAGE}|(?:all )?(?:the|these|those) ${THINGS} (?:on|from|of|in) here) (?:in|into|to|over to|as) (${EXCEL})$`, 'i');
const SEND = /,? (?:and )?(?:then )?(?:send|put|export|save|open) (?:it|that|them|the table)? ?(?:to|in|into|as) (?:an? |my )?(excel|csv|google sheets?|sheets?|xlsx|spreadsheet)(?: file)?$/i;
const AS = (s) => (/google|^sheets?$/i.test(s) ? 'sheets' : /csv/i.test(s) ? 'csv' : 'xlsx');

const WHEN = '((?:next |every |on |this |each |tomorrow|tonight|in )[^,]*?|daily|weekly)';
const THIS_WHEN = `^(?:do|get|run|repeat|make|fetch|collect) (?:this|that|it)(?: (?:table|list))?(?: again| once more)? ${WHEN}`;
const AFTER = "(?:,? (?:and )?(?:then )?(?:show|tell) me (?:what(?:'s| is| has)? ?(?:new|changed|different)|the (?:changes|differences|new ones))(?: (?:then|since(?: then)?))?)?";
const AGAIN = [
  new RegExp(`^(?:do |get |fetch |collect |make |run )?(?:me )?(?:the )?same (?:table |list |thing |one )?(?:again|once more)(?: ${WHEN})?${AFTER}$`, 'i'),
  new RegExp(`^(?:do|run|repeat|refresh|update|get|fetch|collect|redo) (?:the |my |that |this )?(?:website |web |saved |whole )?(?:table|list)(?: (?:from|of|for) (?:the |that )?(?:website|site|page))?(?: (?:again|once more|now))?(?: ${WHEN})?${AFTER}$`, 'i'),
];
AGAIN.push(new RegExp(`${THIS_WHEN}${AFTER}$`, 'i'));
const NAMED = [
  new RegExp(`^(?:do|run|repeat|refresh|update|get|fetch|collect|redo) (?:the |my |that )?(?:website |web |saved )(?:table|list) (?:of |called |named |from )?["“']?(.+?)["”']?(?: (?:again|once more|now))(?: ${WHEN})?${AFTER}$`, 'i'),
  new RegExp(`^(?:do|run|repeat|refresh|update|redo) (?:the |my |that )?["“'](.+?)["”'] (?:website |web )?(?:table|list)(?: (?:again|once more|now))?(?: ${WHEN})?${AFTER}$`, 'i'),
];
const NEWS = /^(?:show me |tell me )?what(?:'s| is| has)? ?(?:new|changed|different) (?:in|on) (?:the |my |that )?(?:website |web |saved )(?:table|list)(?: (?:of |called |from )?["“']?(.+?)["”']?)?$/i;

const COLUMN = '(?:the |a |an |its |their )?(.+?)(?: column| field)?';
/** What is said while the columns are chosen, or while the table is in front. */
const FOLLOW = [
  [/^(?:start|begin|go|go ahead|go on then|do it|yes,? (?:start|go(?: ahead)?|do it|please)|yes|collect (?:them|it|all)(?: all)?|get (?:them|it) all|fetch (?:them|it)(?: all)?|(?:looks|sounds|that's|that is) (?:good|fine|right|great|perfect)(?:,? (?:start|go(?: ahead)?))?|start (?:collecting|the table|now)|perfect,? start)$/i, () => ({ act: 'start' }), 'columns'],
  [new RegExp(`^(?:rename|call) (?:the )?(.+?)(?: column)? (?:to|as|into|in) ["“']?(.+?)["”']?$`, 'i'), (m) => ({ act: 'rename', name: m[1], to: m[2] }), 'columns'],
  [new RegExp(`^call (?:the )?((?:first|second|third|fourth|fifth|sixth|last)(?: column| one)?|.+? column) ["“']?(.+?)["”']?$`, 'i'), (m) => ({ act: 'rename', name: m[1], to: m[2] }), 'columns'],
  [new RegExp(`^(?:only|just|keep only|i only (?:want|need)|just keep) (.+)$`, 'i'), (m) => ({ act: 'only', names: list(m[1]) }), 'columns'],
  [new RegExp(`^(?:add|also|include|also add|i also (?:want|need)|and|with|put in|take) ${COLUMN}(?: too| as well)?$`, 'i'), (m) => ({ act: 'add', names: list(m[1]) }), 'columns'],
  [new RegExp(`^(?:drop|remove|leave out|leave off|skip|without|delete|take out|take away|no|not|i don't need|forget) ${COLUMN}$`, 'i'), (m) => ({ act: 'drop', names: list(m[1]) }), 'columns'],
  [/^(?:show me )?(?:another|the next|a different|not that) (?:list|one)(?: on (?:the|this) page)?$|^that's the wrong list$|^wrong list$/i, () => ({ act: 'other' }), 'columns'],
  [/^(?:pause|wait|hold on|take a break)(?: (?:the |that )?(?:table|collecting))?$/i, () => ({ act: 'pause' }), 'running'],
  [/^(?:carry on|go on|continue|resume)(?: (?:with )?(?:the |that )?(?:table|collecting))?$/i, () => ({ act: 'resume' }), 'paused'],
];
/** These name the table and may be said at any time while there is one. */
const NAMING = [
  [/^(?:stop|cancel|end) (?:the |that )?(?:website |web )?(?:table|collecting|scraping)$/i, () => ({ act: 'stop' })],
  [/^pause (?:the |that )?(?:website |web )?table$/i, () => ({ act: 'pause' })],
  [/^(?:show|open)(?: me)? (?:the |my )?(?:website |web )tables?(?: page)?$/i, () => ({ act: 'open' })],
  [/^(?:open|show me|make|start) (?:a )?tables? from (?:a |the )?web ?sites?$/i, () => ({ act: 'open' })],
];
const EXPORT = /^(?:send|put|export|save|open|give me|copy|chuck|stick|throw|pop|dump|bung|move|make|turn|convert|have|get) (?:it|that|them|this|(?:the|this|that) (?:website |web )?(?:table|list|rows))(?: over)?(?: (?:to|in|into|as|for))? ?(?:an? |my )?(excel|csv|google sheets?|sheets?|xlsx)(?: file| table| sheet| workbook)?$/i;
const SAVE = /^(?:save|keep|remember) (?:the |this |that )?(?:recipe|website table|web table|list|table)(?: (?:as|under|called) ["“']?(.+?)["”']?)?$/i;

function list(s) {
  return s.replace(/\b(?:columns?|fields?)\b/gi, ' ').split(/\s*(?:,|\band\b|\bplus\b|&)\s*/i).map((x) => x.replace(/^(?:the|a|an|its|their|also)\s+/i, '').trim()).filter((x) => x && x.length < 40).slice(0, 12);
}

/** @param state '' | 'columns' | 'running' | 'paused' | 'done': what there is right now, and it was spoken of a moment ago
 *  @returns { act, … } or null */
function understand(text, { state = '' } = {}) {
  if (typeof text !== 'string' || text.length > 400 || /\n/.test(text)) return null;
  let t = tidy(text), send = '';
  for (const [re, made] of NAMING) { const m = re.exec(t); if (m) return { sure: true, ...made(m) }; }
  let m = state === 'done' && EXPORT.exec(t);
  if (m) return { act: 'export', as: AS(m[1]), sure: false };
  m = NEWS.exec(t);
  if (m) return { act: 'again', name: m[1] || '', when: '', sure: true };
  for (const re of NAMED) if ((m = re.exec(t))) return { act: 'again', name: m[1].replace(/["“”']/g, '').trim(), when: (m[2] || '').trim(), sure: true };
  if ((m = SEND.exec(t))) (send = AS(m[1])), (t = t.slice(0, m.index));
  // An address in the sentence stands for "this page".
  const found = ADDRESS.exec(t), at = found && /\.(?:pdf|docx?|xlsx?|csv|txt|pptx?|jpe?g|png|zip|exe|js|json)$/i.test(found[1].split('/')[0]) ? null : found, said = at ? t.replace(at[0], 'this website').replace(/this website (?:website|page|site)/i, 'this website').replace(/(?:the )?(?:page|site|website|list|results?) (?:at |on |from |of )?this website/i, 'this website') : t;
  for (const re of MAKE) if ((m = re.exec(said))) return { act: 'make', url: at ? at[1].replace(/[.,;]+$/, '') : '', want: m[1] ? list(m[1]) : [], send, sure: true };
  t = tidy(text);
  if ((m = INTO.exec(at ? t.replace(at[0], 'this website').replace(/(?:the )?(?:page|site|website) (?:at |on |from |of )?this website/i, 'this website') : t))) return { act: 'make', url: at ? at[1].replace(/[.,;]+$/, '') : '', want: [], send: AS(m[1]), sure: true, web: !at };
  if (state) {
    if (state !== 'done' && (m = EXPORT.exec(t))) return { act: 'export', as: AS(m[1]), sure: false };
    if ((m = SAVE.exec(t))) return { act: 'save', name: m[1] || '', sure: false };
    for (const re of AGAIN) if ((m = re.exec(t))) return { act: 'again', name: '', when: (m[1] || '').trim(), sure: false };
    for (const [re, made, where] of FOLLOW) if (where === state && (m = re.exec(t))) return { sure: false, ...made(m) };
  }
  return null;
}

module.exports = { understand };
