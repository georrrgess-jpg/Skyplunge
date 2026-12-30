'use strict';
// The sentences about an Office document that can only mean one thing. Everything else is for the model.
const { looksOf } = require('./looks');

const POLITE = /^(?:(?:hey|ok|okay)[, ]+)?(?:bob[, ]+)?(?:(?:please|now|and|just)[, ]+)*(?:(?:can|could|would|will) you (?:please )?)?|(?:[, ]+(?:please|for me|thanks|thank you|bob))*[\s.!?]*$/gi;
const PIECE = '(?:(?:the |this |my )?(?:selected|highlighted|marked) (?:text|words?|cells?|part|bit|paragraphs?|line|title|heading|numbers?)|(?:the |this |my )?selection|what(?: i|’s|\'s| is|i\'ve|i’ve| i have)* (?:selected|highlighted|marked))';
const HOW = { count: 'Count', sum: 'Sum', total: 'Sum', 'add up': 'Sum', average: 'Average', mean: 'Average', highest: 'Max', maximum: 'Max', biggest: 'Max', largest: 'Max', lowest: 'Min', minimum: 'Min', smallest: 'Min' };
const THINGS = { word: 'document|doc|file|letter|page', excel: 'spreadsheet|sheet|workbook|file|table|excel(?: file)?', powerpoint: 'presentation|deck|slides?|slideshow|powerpoint|file' };

const SHEET = '(?:this|the|my) (?:spreadsheet|sheet|table)';
const NEAT = new RegExp(`^(?:(?:make|get) ${SHEET} (?:to )?(?:look )?(?:nicer?|neat(?:er)?|clean(?:er)?|tidy|tidier|professional|good|better|presentable|pretty|prettier|readable)|(?:tidy|neaten)(?: up)? ${SHEET}(?: up)?|format ${SHEET}(?: (?:nicely|neatly|properly|professionally|well))?|(?:clean|tidy) up the (?:formatting|look)(?: of ${SHEET})?)$`, 'i');
const TWICE = new RegExp(`^(?:remove|delete|get rid of|take out) (?:all |any )?(?:the )?(?:duplicates?|duplicate(?:d)? (?:rows|entries|lines)|double (?:rows|entries))(?: (?:from|in|of) (?:this|the|my|these) (?:spreadsheet|sheet|table|list|data))?$`, 'i');
const COLUMN = '(this column|column (?:[a-z]{1,3}|[“"][^“”"]+[”"])|the [\\w ]{2,24} column)';
const TWICE_IN = new RegExp(`^(?:remove|delete|get rid of|take out) (?:all |any )?(?:the )?(?:duplicates?|duplicate(?:d)? (?:rows|entries|lines|values)|double (?:rows|entries)) (?:in|from|by) ${COLUMN}$`, 'i');
const HEAD = /^(?:make|turn|set|colou?r|format) (?:the |my )?(?:first|top|header|heading|headings|title)(?: row| line)? (?:to |in |into |as )?(.+)$/i, COLUMN_LOOK = new RegExp(`^(?:make|turn|set|colou?r|format) (?:the )?${COLUMN} (?:to |in |into |as )?(.+)$`, 'i');
const DOWN_IT = /^(?:(?:auto ?)?fill|copy|drag|pull|extend) (?:(?:this|the|that|it|my)(?: (?:formula|cell|value|one))? )?(?:all the way )?down(?: (?:to the (?:bottom|end|last row)|(?:for|to) (?:the |all (?:the )?)?(?:whole |rest of the )?(?:column|rows|list|table)))?$|^fill (?:the (?:rest of the )?|this )column with (?:this|the) formula$/i;
const OVER = new RegExp(`^copy (?:the )?${COLUMN} (?:in)?to (?:the )?(?:(?:other|next|second) sheet|sheet (?:called |named )?["“]?([\\w -]{1,31}?)["”]?|["“]?([\\w -]{1,31}?)["”]? sheet|(sheet ?\\d{1,3}))$`, 'i');
const bareColumn = (s) => s.replace(/^the (.+) column$/i, (all, n) => (/^(?:first|second|third|fourth|fifth|sixth|last|\d+(?:st|nd|rd|th))$/i.test(n) ? `${n} column` : n)).replace(/^column /i, '').replace(/[“”"]/g, '');
const CLEAN = /^(?:clean(?: up)? (?:this|the|my|these) (?:data|list)(?: up)?|tidy(?: up)? (?:this|the|my) (?:data|list)(?: up)?|(?:remove|delete|get rid of) (?:all )?(?:the )?(?:empty|blank) (?:rows|lines)(?: (?:from|in|of) (?:this|the|my) (?:sheet|table|list|data|spreadsheet))?)$/i;
const TOTALS = new RegExp(`^(?:(?:add|put|insert|make|give me)(?: me)? (?:a |the )?(?:totals?|sums?)(?: row)?(?: (?:at the bottom|below|underneath|at the end|to (?:this|the) (?:sheet|table|list|data)|(?:of|for) (?:this|the) (?:sheet|table|list|data)))*|total (?:this|it|these|everything|the table|the sheet)(?: up)?)$`, 'i');
const HOLD = /^(?:freeze|pin|lock) (?:the )?(?:top|first|head(?:er|ing)?s?|title)(?: row| line)?$|^keep the (?:top|first|head(?:er|ing)?)(?: row| line)? (?:in view|visible|on (?:the )?screen)$/i;
const FIT = /^(?:(?:auto ?)?fit|resize|widen|adjust) (?:all )?(?:the |my )?columns?(?: widths?)?(?: to (?:fit|the (?:text|content)s?|their contents?))?$|^make (?:all )?the columns? (?:fit|wide enough|as wide as needed)$/i;
const UNFILTERED = /^(?:show (?:me )?(?:all|everything|every row)(?: (?:the )?rows)?(?: again)?|(?:clear|remove|take off|turn off|switch off) (?:the |all |all the )?filters?)$/i;
const DOWNWARDS = 'descending|desc|z to a|high(?:est)? to low(?:est)?|(?:newest|highest|largest|biggest|latest|most expensive|most|best) first|(?:newest|latest) to oldest|largest to smallest|biggest to smallest', UPWARDS = 'ascending|asc|a to z|alphabetically|low(?:est)? to high(?:est)?|(?:oldest|lowest|smallest|earliest|cheapest|least) first|(?:oldest|earliest) to (?:newest|latest)|smallest to (?:largest|biggest)';
const SORT = new RegExp(`^(?:sort|order|arrange)(?: (?:it|this|that|these|everything|the (?:rows|list|data|lines)|(?:this|my) (?:list|data)|${SHEET}))? by (?:the )?(?:column )?["“]?(?:(highest|biggest|largest|newest|latest) |(?:lowest|smallest|cheapest|oldest|earliest) )?(.{1,40}?)["”]?(?:,? (?:in |from )?(?:(${DOWNWARDS})|(?:${UPWARDS}))(?: order)?)?$`, 'i');
const CHART = /^(?:make|create|add|draw|insert|build|show)(?: me)? (?:a |an )?(?:(bar|line|pie|column|area|scatter|doughnut|donut) )?(?:chart|graph) (?:of|from|for|with|out of) (?:this|these|it|(?:this|the|my|these) (?:data|table|sheet|spreadsheet|numbers|figures|values|cells|selection)|(?:the )?selected (?:data|cells|numbers|figures|table)|what i(?:’ve|'ve| have)? selected)$/i;

const DOC = '(?:this|the|my) (?:document|doc|file|text|letter|essay|report|paper|page)';
const COUNT = new RegExp(`^(?:how many (?:words|pages) (?:are|is|does|do|have i)(?: there)?(?: in)?(?: ${DOC})?(?: (?:have|got|written|so far))*|(?:what(?:'s|’s| is) (?:the|my) )?(?:word|page) count(?: (?:of|for|in) ${DOC})?|how long is ${DOC})$`, 'i');
const NUMBERED = new RegExp(`^(?:(?:add|put|insert)(?: in)? page numbers?(?: (?:(?:at the bottom|in the footer)(?: of (?:every|each|the|all) pages?)?|(?:to|on|in|for) (?:${DOC}|(?:all|every|each)(?: the)? pages?|it|this)))*|number the pages)$`, 'i');
const CONTENTS = new RegExp(`^(?:add|put|insert|make|create|update|refresh)(?: in)? (?:a |the |my )?(?:table of contents|contents (?:page|list)|toc)(?: (?:to|for|in|at) (?:${DOC}|the (?:start|top|beginning)|it|this))*$`, 'i');

const DECK = '(?:(?:this|the|my) (?:whole |entire )?(?:deck|presentation|slides?|slideshow|powerpoint))', ALL_OVER = `(?: (?:in|on|across|throughout|of|for) (?:${DECK}|(?:all|every|each)(?: (?:the|my|of the))? slides?|everywhere)| everywhere)?`;
const HUE = '((?:light |dark )?(?:blue|green|red|orange|yellow|purple|violet|pink|teal|turquoise|gr[ae]y|black|white|navy|brown)|#[0-9a-f]{6})';
const RECOLOUR = new RegExp(`^(?:replace|change|swap|turn|make) (?:all |every )?(?:of )?(?:the )?${HUE}(?: (?:colou?rs?|parts|bits|things|shapes))? (?:with|to|into|for|by|in)? ?(?:the )?${HUE}${ALL_OVER}$`, 'i');
const SAME_TITLES = new RegExp(`^(?:make|set|get) (?:all (?:of )?)?(?:the |my )?(?:slide )?(?:titles|headings|headlines)(?:${ALL_OVER})? (?:(?:to )?(?:be )?(?:all )?(?:the )?same size|equally (?:big|large)|(?:to )?(\\d{2}) ?(?:pt|points?)?)${ALL_OVER}$`, 'i');
const LINE_UP = /^(?:line up|align|straighten(?: out)?|tidy(?: up)?|neaten(?: up)?|space out|evenly space|distribute) (?:these|those|the|my)(?: (?:selected|three|four|five|two|six))? (?:boxes|shapes|things|pictures|images|cards|objects|elements|icons|ones)(?: up| out| evenly| neatly| properly)*$/i;
const ALIGN_TO = /^align (?:these|those|the|my)(?: selected)? (?:boxes|shapes|things|pictures|images|cards|objects|elements|icons) (?:to the |at the |on the )?(left|right|top|bottom|center|centre|middle)$/i;
const CHECK = new RegExp(`^(?:(?:check|proof|look over|look through|go over|review) ${DECK}(?: (?:over|for (?:mistakes|errors|problems|me)))?|(?:is|are) (?:there )?(?:anything|something) wrong with ${DECK}|what(?:'s|’s| is) wrong with ${DECK})$`, 'i');
const REPAIR = new RegExp(`^(?:repair|fix|mend|tidy(?: up)?|clean(?: up)?) ${DECK}(?: up)?$`, 'i');
const FIT_TEXT = new RegExp(`^make (?:all )?the text fit(?: (?:in(?:to)? )?(?:the|its|their) box(?:es)?)?${ALL_OVER}$`, 'i');
const NUMBER_SLIDES = new RegExp(`^(?:(?:add|put|insert|turn on|show)(?: in)? (?:the )?(?:slide|page) numbers(?: (?:to|on|in) (?:${DECK}|(?:all|every|each)(?: the)? slides?))?|number the slides)$`, 'i');
const ONE_FONT = new RegExp(`^(?:use|set|change|make|switch) (?:the |every |all the )?(?:fonts?|text)(?: (?:in|of|on) ${DECK})?(?: all)? (?:to |into |in )?([a-z][\\w ]{2,24}?)(?: (?:in|on|for|throughout) (?:${DECK}|(?:all|every|each)(?: the)? slides?)| everywhere)$`, 'i');

/** What is sure about slides. Which font there is and which slide is meant is for the model where it was not said. */
function slideWish(text) {
  const colour = RECOLOUR.exec(text), titles = SAME_TITLES.exec(text), side = ALIGN_TO.exec(text), font = ONE_FONT.exec(text);
  if (colour && colour[1].toLowerCase() !== colour[2].toLowerCase()) return { do: 'recolour', args: { from: colour[1].toLowerCase(), to: colour[2].toLowerCase() } };
  if (titles) return { do: 'sizes', args: { title: Number(titles[1] || 0) } };
  if (side) return { do: 'arrange', args: { n: 0, how: side[1].toLowerCase().replace('centre', 'center'), shapes: 'selection' } };
  if (LINE_UP.test(text)) return { do: 'arrange', args: { n: 0, how: 'tidy', shapes: 'selection' } };
  if (CHECK.test(text)) return { do: 'check', args: {} };
  if (REPAIR.test(text)) return { do: 'repair', args: {} };
  if (FIT_TEXT.test(text)) return { do: 'fit', args: {} };
  if (NUMBER_SLIDES.test(text)) return { do: 'numbers', args: {} };
  if (font && !/\b(?:bigger|smaller|larger|bold|size|colou?r|readable|fit|same|white|black|it|them|better)\b/i.test(font[1])) return { do: 'fonts', args: { head: font[1].replace(/\b[a-z]/g, (c) => c.toUpperCase()) } };
  return null;
}

/** "Tea, 4 and 2.50" as its cells. A comma within a number does not part anything. */
function cellsOf(s) {
  const parts = /,\s|;/.test(s) ? s.split(/\s*(?:,\s+(?:and\s+)?|;\s*)/) : s.split(/\s+and\s+/i);
  // The "and" that closes a list parts too when numbers stand on both sides; "Salt and Pepper, 3" and "ages 4 and 5" stay whole.
  const last = /,\s|;/.test(s) && /^(.+?)\s+and\s+(.+)$/i.exec(parts[parts.length - 1]), figure = /^[$€£]?\d[\d.,:/-]*\s?[%$€£]?$/;
  if (last && figure.test(last[1]) && figure.test(last[2])) parts.splice(-1, 1, last[1], last[2]);
  return parts.map((c) => c.trim().replace(/^["“]|["”]$/g, '')).filter(Boolean);
}

/** @param app 'word', 'excel', 'powerpoint' or 'outlook'  @returns { do, args } or null */
function wishOf(said, app) {
  const text = said.trim().replace(POLITE, '').trim();
  if (!THINGS[app] || text.length > 160 || /\b(?:and then|then|after that)\b/i.test(text)) return null;
  const things = `(?:it|this|that|(?:this|the|my) (?:${THINGS[app]}))`;
  // With the document in front, "save as PDF" can only mean that one.
  if (new RegExp(`^(?:save|export|turn|make|convert) ${things} (?:as |to |into )?(?:an? )?pdf(?: file)?$`, 'i').test(text) || new RegExp(`^(?:make|create) (?:a )?pdf (?:of|from|out of) ${things}$`, 'i').test(text) || /^(?:save|export) (?:as|to) (?:an? )?pdf(?: file)?$/i.test(text)) return { do: 'pdf' };

  if (app === 'word' || app === 'excel') {
    const m = new RegExp(`^(?:make|turn|set|colou?r|format) ${PIECE} (?:to |in |into |as )?(.+)$`, 'i').exec(text) || new RegExp(`^(bold|italicize|underline|highlight) ${PIECE}$`, 'i').exec(text);
    if (m) {
      const { looks, unknown } = looksOf(m[1].replace(/^italicize$/i, 'italic').replace(/\s+and\s+/gi, ', '), app);
      return Object.keys(looks).length && !unknown.length ? { do: 'format', args: { on: 'selection', at: 'selection', looks } } : null;
    }
  }
  if (app === 'word') return COUNT.test(text) ? { do: 'count' } : NUMBERED.test(text) ? { do: 'numbers', args: {} } : CONTENTS.test(text) ? { do: 'contents', args: {} } : null;
  if (app === 'powerpoint') return slideWish(text);
  if (app !== 'excel') return null;
  if (NEAT.test(text)) return { do: 'neat', args: {} };
  if (TWICE.test(text)) return { do: 'clean', args: { twice: true } };
  const twice = TWICE_IN.exec(text), over = OVER.exec(text), head = HEAD.exec(text), col = !head && COLUMN_LOOK.exec(text);
  if (twice) return { do: 'clean', args: { twice: true, by: [bareColumn(twice[1])], check: true } };
  if (over) return { do: 'copycolumn', args: { column: bareColumn(over[1]), to: over[2] || over[3] || over[4] || '' } };
  if (DOWN_IT.test(text)) return { do: 'filldown', args: {} };
  if (head || col) {
    const { looks, unknown } = looksOf((head ? head[1] : col[2]).replace(/\s+and\s+/gi, ', '), app);
    if (Object.keys(looks).length && !unknown.length) return { do: 'format', args: { at: head ? '#head' : `#column ${bareColumn(col[1])}`, looks } };
  }
  if (CLEAN.test(text)) return { do: 'clean', args: {} };
  if (TOTALS.test(text)) return { do: 'totals', args: {} };
  if (HOLD.test(text)) return { do: 'hold', args: {} };
  if (FIT.test(text)) return { do: 'format', args: { at: '', looks: { fit: true } } };
  if (UNFILTERED.test(text)) return { do: 'filter', args: {} };
  const sort = SORT.exec(text);
  if (sort && !/\b(?:colou?r|relevance|importance|priority of|how|whether|which|me|hand)\b/i.test(sort[2])) return { do: 'sort', args: { at: '', by: sort[2].split(/\s+and\s+|,\s*/).slice(0, 3).map((column) => ({ column, down: !!(sort[1] || sort[3]) })) } };
  const chart = CHART.exec(text);
  if (chart) return { do: 'chart', args: { at: '', type: (chart[1] || 'column').toLowerCase().replace('donut', 'doughnut') } };
  const mine = new RegExp(`^(?:(?:what(?:’s|'s| is) the |the )?(sum|total|average|mean|highest|maximum|biggest|largest|lowest|minimum|smallest)(?: number| value)? (?:of|in|for) this column|(sum|total|average|add up)(?: up)? this column(?: up)?)$`, 'i').exec(text);
  if (mine) return { do: 'total', args: { how: HOW[(mine[1] || mine[2]).toLowerCase()], column: 'this column' } };
  const column = 'column ([a-z]{1,3}|[“"][^“”"]+[”"])';
  // "how many numbers are in column B" asks for a count and names no verb.
  const many = new RegExp(`^how many (?:numbers|values|figures) (?:are (?:there )?)?in (?:the )?${column}$`, 'i').exec(text);
  const sum = (many && [0, 'count', many[1]]) || new RegExp(`^(sum|total|average|add up|count)(?: up)? (?:all (?:of )?)?(?:the (?:numbers|values) in )?(?:the )?${column}$`, 'i').exec(text)
    || new RegExp(`^(?:what(?:’s|'s| is) the |the )?(sum|total|average|mean|highest|maximum|biggest|largest|lowest|minimum|smallest)(?: number| value)? (?:of|in|for) (?:the )?${column}$`, 'i').exec(text);
  if (sum) return { do: 'total', args: { how: HOW[sum[1].toLowerCase()], column: sum[2].replace(/[“”"]/g, '') } };
  const row = /^(?:add|append) (?:a|another|one) (?:new |more )?row(?: (?:with|for|saying|that says)|:) (.+)$/i.exec(text);
  if (row && !/\b(?:total|sum|average|formula|today|date|same|for each|every|all)\b/i.test(row[1])) {
    const values = cellsOf(row[1]);
    return values.length > 1 ? { do: 'row', args: { values } } : null;
  }
  if (new RegExp(`^what(?:’s|'s| is) (?:in|on) (?:this|the) (?:${THINGS.excel})$`, 'i').test(text)) return { do: 'about' };
  return null;
}

/** What became of a list that was cleaned, in a sentence or two. @param r see clean in ./excel.js */
function cleaned(r, { twice = false } = {}) {
  const n = (k, one, more) => `${k} ${k === 1 ? one : more}`, left = `${n(r.left, 'is', 'are')} left`;
  const lost = r.broke?.length ? ` ${n(r.brokeAll, 'formula', 'formulas')} elsewhere used what is gone and ${r.brokeAll === 1 ? 'shows' : 'show'} an error now: ${r.broke.slice(0, 3).map((b) => b.split(' ')[0]).join(', ')}${r.brokeAll > 3 ? ' and more' : ''}.` : '';
  if (twice) return r.rows ? `I took out ${n(r.rows, 'row that was', 'rows that were')} there twice; ${left}.${lost}` : 'Nothing is there twice.';
  const did = [r.rows && `${n(r.rows, 'empty row is', 'empty rows are')} gone`, r.cells && `${n(r.cells, 'cell', 'cells')} had spaces too many`].filter(Boolean).join(', and ');
  return `${did ? `${did}.` : 'It was clean already.'}${lost}${r.twice ? ` ${n(r.twice, 'row is', 'rows are')} there twice. Say “remove the duplicates” to take ${r.twice === 1 ? 'it' : 'them'} out.` : ''}`;
}

module.exports = { wishOf, cleaned, cellsOf };
