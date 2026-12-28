'use strict';
// Voice can focus the private page, select a job or stop it. Starting a paid
// pass or saving a copy still requires a deliberate action on that page.
const { legible } = require('../outside');
const { isSecret } = require('../memory/secrets');

function command(text) {
  const s = legible(text).trim().replace(/^(?:(?:hey |hi )?bob[,! ]+|please |can you |could you )+/i,'').replace(/(?:,? please)?[.?!]*$/i,'');
  if (s.length > 1300 || isSecret(s)) return;
  if (/^(?:(?:open|show(?: me)?|bring up|work on|review|map|help me with) )?(?:(?:the|my|a|this) )?(?:manuscript(?: workspace)?|long (?:document|text)(?: workspace|s)?|document map)$/i.test(s)) return { open: true };
  if (/^(?:stop|cancel|pause) (?:my |the )?(?:manuscript|long (?:document|text))(?: job| review)?$/i.test(s)) return { pause: true };
  if (/^(?:resume|continue) (?:my |the )?(?:manuscript|long (?:document|text))(?: job| review)?$/i.test(s)) return { resume: true };
  const where = /^where (?:else )?(?:do (?:we|I)|does (?:the|this) (?:manuscript|document)) (?:say (?:something (?:else|different) )?about|mention|discuss) (.+)$/i.exec(s);
  if (where) return { where: /^(?:this|that|it)$/i.test(where[1]) ? '' : where[1].slice(0,240) };
  if (/^(?:find|look for|check for|show(?: me)?) (?:any )?(?:contradictions|inconsistencies)(?: in (?:my|the|this) (?:document|manuscript|report|book))?$/i.test(s) ||
      /^check (?:the|this|my) (?:manuscript|document|report|book) for contradictions$/i.test(s)) return { job: 'contradictions' };
  const shorten = /^shorten (?:the|this|my) (?:document|manuscript|report|book) to ([\d,]+) words$/i.exec(s);
  if (shorten) return { job: 'shorten', target: Number(shorten[1].replace(/,/g,'')) };
  if (/^(?:make|keep) (?:the|this|my) (?:document|manuscript|book) consistent$/i.test(s)) return { job: 'consistent' };
  if (/^(?:reorder|reorganize|rebuild the order of) (?:the |my |this )?(?:manuscript|chapters|long document)$/i.test(s)) return { job: 'order' };
  if (/^(?:write|make|prepare|draft|create) (?:me )?(?:an? |the )?(?:executive (?:brief|summary)|short version for managers)(?: (?:of|for) (?:my|the|this) (?:document|manuscript|report))?$/i.test(s)) return { job: 'brief' };
  const chapter = /^(?:write|draft|add) (?:a |the )?missing chapter(?: (?:on|about|called) (.+))?$/i.exec(s);
  if (chapter) return { job: 'chapter', request: chapter[1] || '' };
  const fact = /^(?:add|bring in|incorporate) (?:a |the |this )?(?:new )?fact (?:to|in|into|throughout) (?:the |my |this )?(?:manuscript|document)(?:[,: ]+(.+))?$/i.exec(s);
  if (fact) return { job: 'fact', request: fact[1] || '' };
}

module.exports = { command };
