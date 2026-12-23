'use strict';
// The sentences about an Office document that can only mean one thing. Everything else is for the model.
const { looksOf } = require('./looks');

const POLITE = /^(?:(?:hey|ok|okay)[, ]+)?(?:bob[, ]+)?(?:(?:please|now|and|just)[, ]+)*(?:(?:can|could|would|will) you (?:please )?)?|(?:[, ]+(?:please|for me|thanks|thank you|bob))*[\s.!?]*$/gi;
const PIECE = '(?:(?:the |this |my )?(?:selected|highlighted|marked) (?:text|words?|cells?|part|bit|paragraphs?|line|title|heading|numbers?)|(?:the |this |my )?selection|what(?: i|’s|\'s| is|i\'ve|i’ve| i have)* (?:selected|highlighted|marked))';
const HOW = { sum: 'Sum', total: 'Sum', 'add up': 'Sum', average: 'Average', mean: 'Average', highest: 'Max', maximum: 'Max', biggest: 'Max', largest: 'Max', lowest: 'Min', minimum: 'Min', smallest: 'Min' };
const THINGS = { word: 'document|doc|file|letter|page', excel: 'spreadsheet|sheet|workbook|file|table|excel(?: file)?', powerpoint: 'presentation|deck|slides?|slideshow|powerpoint|file' };

/** "Tea, 4 and 2.50" as its cells. A comma within a number does not part anything. */
function cellsOf(s) {
  const parts = /,\s|;/.test(s) ? s.split(/\s*(?:,\s+(?:and\s+)?|;\s*)/) : s.split(/\s+and\s+/i);
  return parts.map((c) => c.trim().replace(/^["“]|["”]$/g, '')).filter(Boolean);
}

/** @param app 'word', 'excel', 'powerpoint' or 'outlook'  @returns { do, args } or null */
function wishOf(said, app) {
  const text = said.trim().replace(POLITE, '').trim();
  if (!THINGS[app] || text.length > 160 || /\b(?:and then|then|after that)\b/i.test(text)) return null;
  const things = `(?:it|this|that|(?:this|the|my) (?:${THINGS[app]}))`;
  if (new RegExp(`^(?:save|export) ${things} (?:as|to|into) (?:a )?pdf(?: file)?$`, 'i').test(text) || new RegExp(`^(?:make|create) (?:a )?pdf (?:of|from|out of) ${things}$`, 'i').test(text)) return { do: 'pdf' };

  if (app === 'word' || app === 'excel') {
    const m = new RegExp(`^(?:make|turn|set|colou?r|format) ${PIECE} (?:to |in |into |as )?(.+)$`, 'i').exec(text) || new RegExp(`^(bold|italicize|underline|highlight) ${PIECE}$`, 'i').exec(text);
    if (m) {
      const { looks, unknown } = looksOf(m[1].replace(/^italicize$/i, 'italic').replace(/\s+and\s+/gi, ', '), app);
      return Object.keys(looks).length && !unknown.length ? { do: 'format', args: { on: 'selection', at: 'selection', looks } } : null;
    }
  }
  if (app !== 'excel') return null;
  const column = 'column ([a-z]{1,3}|[“"][^“”"]+[”"])';
  const sum = new RegExp(`^(sum|total|average|add up)(?: up)? (?:all (?:of )?)?(?:the (?:numbers|values) in )?(?:the )?${column}$`, 'i').exec(text)
    || new RegExp(`^what(?:’s|'s| is) the (sum|total|average|mean|highest|maximum|biggest|largest|lowest|minimum|smallest)(?: number| value)? (?:of|in|for) (?:the )?${column}$`, 'i').exec(text);
  if (sum) return { do: 'total', args: { how: HOW[sum[1].toLowerCase()], column: sum[2].replace(/[“”"]/g, '') } };
  const row = /^(?:add|append) (?:a|another|one) (?:new |more )?row(?: (?:with|for|saying|that says)|:) (.+)$/i.exec(text);
  if (row && !/\b(?:total|sum|average|formula|today|date|same|for each|every|all)\b/i.test(row[1])) {
    const values = cellsOf(row[1]);
    return values.length > 1 ? { do: 'row', args: { values } } : null;
  }
  if (new RegExp(`^what(?:’s|'s| is) (?:in|on) (?:this|the) (?:${THINGS.excel})$`, 'i').test(text)) return { do: 'about' };
  return null;
}

module.exports = { wishOf, cellsOf };
