'use strict';
// "Sign this contract", "black out my address and all account numbers", "change Monday to Friday in this PDF": which tool of
// "Work on a PDF" is meant, and for which file. What is about Word, a web page or a sign on a door is none of these.
const { Opened } = require('../opening');
const { wanted } = require('./seek');

const PDF = /\bpdfs?\b/i;
const PAPER = /\b(?:pdfs?|scans?|contracts?|agreements?|leases?|documents?|papers?|letters?|forms?|files?|statements?|applications?|offers?|waivers?|consents?|permission slips?|ndas?)\b|\.pdf$/i;
const NOT = /\b(?:word|docx|excel|email|e-mail|mail|page|website|site|browser|tab|spreadsheet|slides?|chat|message|calendar|contacts?|clipboard|notes?|history|memory|photos?|pictures?)\b/i;
const bare = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '')
  .replace(/^(?:(?:hey|hi|ok(?:ay)?|so|bob|please|can you|could you|would you|will you|i want you to|i need you to|i'd like you to|i want to|i need to|i'd like to|help me(?: to)?|let's|just|now)[ ,]+)+/i, '').replace(/(?:[ ,]+(?:for me|please|bob|thanks|thank you|now))+$/i, '').trim();
const quoted = (s) => s.trim().replace(/^(?:the )?(?:words?|name|date|amount|price|text|number) (?=["“])/i, '').replace(/^["']|["']$/g, '').trim();
const IN = '(?: (?:in|on|from|out of|of|inside) (?<file>(?:my |the |this |that |these |an? )?[^,;]{2,90}?))?';
const re = (s) => new Opened(`^${s}$`, 'i');

const SIGN = [re('sign (?:(?:on )?page \\w+ of )?(?<file>.{2,90})'), re('(?:put|add|place|insert|set) (?:my |a )?signature (?:on|onto|under|in|into|to|below) (?<file>.{3,90})')];
const WITH_NAME = /^sign (?<file>(?:the |this |that |my |these |an? )?[^,;]{2,80}?) (?:with|in|using|as) (?<who>my|the|an?|[\p{L}][\p{L}.' -]{1,40}?(?:'s?)?) (?:full |own |drawn )?(?:name|signature|initials)$/iu;
const HAND = re("(?:(?:draw|make|save|change|redo|replace|set up|add|record|take|show(?: me)?|open) (?:me )?(?:my|a new|my own)(?: new| saved)? signature|(?:i want to )?(?:draw|write) my signature|(?:use|take) (?:a )?photo (?:of|for) my signature)");
const FORGET = re('(?:delete|remove|forget|erase|throw away) (?:my|the)(?: saved| kept)? signature(?: you (?:have|saved|kept|keep))?');
const BLACK = [re(`(?:black(?: |-)?out|redact|blank out|censor)(?: out)? (?<what>.+?)${IN}`), re(`(?:make|turn) (?<what>.+?) (?:black|unreadable)${IN}`)];
const TAKE = [re(`(?:take out|take|remove|delete|strip|hide|get rid of|cross out|cover(?: up)?|obscure)(?: out)? (?<what>.+?)${IN}`)];
const CHANGE = [re('(?:change|replace|swap|correct|switch|update|fix) (?<from>.+?) (?:to|with|by|for|into) (?<to>.+?) (?:in|on|inside) (?<file>.{3,90})'), re('(?:in|on) (?<file>.{3,60}?),? (?:change|replace|swap|correct|switch) (?<from>.+?) (?:to|with|by|for|into) (?<to>.+)')];
const WHAT = re('(?:change|replace|correct|update|set|move) (?:the |its )?(?<from>date|amount|price|total) (?:in|on|of) (?<file>.{3,90}?) (?:to|with|by) (?<to>.+)');
const FILL = [re('(?:fill (?:in|out)|complete|type (?:in|into|on)|write (?:in|into|on)|add (?:some )?text (?:to|in|on)) (?<file>.{3,90})')];
const HIDDEN = [re("(?:remove|delete|clear|clean|strip|take|wipe|get rid of|show(?: me)?|what(?:'s| is|s)(?: the)?)(?: out)? (?:all )?(?:the |its )?(?:hidden|metadata|meta ?data|author|old versions?|properties)(?: (?:data|details|info(?:rmation)?|stuff|things|name))?(?: out)? (?:of|from|in|inside) (?<file>.{3,90})"), re('(?:anonymi[sz]e|scrub|sanitize) (?<file>.{3,90})')];
const WORDS = re('(?:change|edit|correct|fix) (?:the |some |a )?(?:text|words?|date|amount|name|typo|spelling)(?: in| on| of)? (?<file>.{3,90})');
const PAGES = re('(?:reorder|re-order|rearrange|re-arrange|sort|arrange|shuffle|move|drag) (?:the )?pages (?:of|in|around in) (?<file>.{3,90})');
const SIZES = [re('how much smaller (?:can|could) (?:you|i|we) (?:make|get) (?<file>.{3,90})'), re('compare (?:the )?(?:file )?sizes (?:of|for) (?<file>.{3,90})'), re('(?:show me |tell me )?how small (?:can|could|does|will) (?<file>.{3,90}?) (?:get|be|become|go)'), re('(?:show me |compare )?(?:the )?(?:different )?sizes for (?<file>.{3,90}) when (?:it is|it\'s) (?:made )?smaller')];
const STAMP = re('(?:put|add|place) (?:a |my )?(?:rubber )?stamp (?:on|onto|to|in) (?<file>.{3,90})');
const OPEN = [re('(?:(?:open|show(?: me)?|start|go to|bring up) )?(?:the |your |my )?(?:pdf (?:tools?|editor|page|workshop|workbench)|work on a pdf)'), re('(?:work on|edit|mark up|annotate) (?<file>.{3,90})')];

/** What a file is called here: "this contract", "the lease.pdf". null when these words are no file. */
const file = (s, { must = PAPER } = {}) => { const t = (s || '').trim(); return t && must.test(t) && !(NOT.test(t) && !PDF.test(t)) ? t : null; };
const KNOWN = /\b(?:my (?:home |full |last |first |street |postal |e-?mail |phone |bank |account |card |date of |birth )*(?:address(?:es)?|name|phone|number|numbers|e-?mail|birth ?day|birth|iban)|(?:account|card|phone|telephone|social security|bank|credit card|customer|policy|tax) ?(?:numbers?|details)|ibans?|e-?mail addresses|addresses|ssns?|dates of birth|(?:all|every|any) (?:the )?(?:names?|dates?|amounts?|numbers|prices|links))\b/i;

/**
 * @param near whether a PDF is what they are looking at: then "take out my address" can only be about it
 * @returns { tool, file, said, from, to } or null
 */
function command(text, { near = false } = {}) {
  const s = bare(text);
  if (s.length < 4 || s.length > 260 || /[;\n]/.test(s)) return null;
  const run = (list) => { for (const r of [list].flat()) { const m = r.exec(s); if (m) return m.groups || {}; } return null; };
  let m = run(HAND);
  if (m) return { tool: 'hand' };
  if (FORGET.test(s)) return { tool: 'forget' };
  // Whose name goes on it is no part of what the file is called, and only their own drawn signature is ever put on one.
  const named = WITH_NAME.exec(s);
  if (named && file(named.groups.file)) return { tool: 'sign', file: file(named.groups.file), ...(!/^(?:my|the|a)\b/i.test(named.groups.who) && { other: true }) };
  m = run(SIGN);
  if (m && !/^(?:in|out|up|off|on|me|for|language|here)\b/i.test(m.file)) { const f = near && /^(?:it|this|that|here)$/i.test(m.file) ? 'this pdf' : file(m.file); if (f && !/\b(?:up|in|out)\b(?: |$)/i.test(f.split(' ').slice(0, 2).join(' '))) return { tool: 'sign', file: f }; }
  m = run(BLACK);
  if (m && /^(?:make|turn)/i.test(s) && !KNOWN.test(m.what)) m = null;
  if (m && !/^(?:the |my |this )?(?:screen|monitor|display|window|lights?|room|page|everything|pc|computer|desktop)$/i.test(m.what)) {
    const f = file(m.file);
    if (m.file && !f) {
      // "black out the name of the seller": this belongs to the words, and is no file.
      if (NOT.test(m.file)) return null;
      return near || KNOWN.test(m.what) ? { tool: 'black', said: s.replace(/^\S+(?: out)? /i, '') } : null;
    }
    if (!m.file && !KNOWN.test(m.what) && file(m.what)) return { tool: 'black', file: m.what };
    if (f || near || KNOWN.test(m.what)) return { tool: 'black', said: m.what, ...(f && { file: f }) };
  }
  m = run(TAKE);
  if (m && KNOWN.test(m.what) && !/\bpages?\b/i.test(m.what)) {
    const f = file(m.file);
    if (f && (PDF.test(f) || near || /\b(?:scans?|contracts?|leases?|statements?|agreements?)\b/i.test(f))) return { tool: 'black', said: m.what, file: f };
    const list = wanted(m.what);
    if (!m.file && (near || (/^take out/i.test(s) && list.length > 1)) && list.length && list.every((w) => !w.text)) return { tool: 'black', said: m.what };
  }
  m = run(CHANGE);
  if (m) { const f = file(m.file, { must: near ? PAPER : PDF }) || (/\.pdf$/i.test(m.file) ? m.file : null); if (f && !/\b(?:pages?|size|names? of)\b/i.test(m.from) && !/\bnames of\b/i.test(m.file)) return { tool: 'change', from: quoted(m.from), to: quoted(m.to), file: f }; }
  m = run(WHAT);
  if (m) { const f = file(m.file, { must: near ? PAPER : PDF }); if (f) return { tool: 'change', from: `the ${m.from.toLowerCase()}`, to: quoted(m.to), file: f }; }
  m = run(HIDDEN);
  if (m) { const f = file(m.file, { must: near ? PAPER : PDF }); if (f) return { tool: 'black', hidden: true, file: f }; }
  m = run(FILL);
  if (m) { const f = file(m.file, { must: PDF }); if (f) return { tool: 'fill', file: f }; }
  for (const [tool, list] of [['change', WORDS], ['pages', PAGES], ['sizes', SIZES], ['stamp', STAMP]]) { m = run(list); const f = m && file(m.file, { must: near ? PAPER : PDF }); if (f) return { tool, file: f }; }
  m = run(OPEN);
  if (m) { if (!m.file) return { tool: '' }; const f = file(m.file, { must: PDF }); if (f) return { tool: '', file: f }; }
  return null;
}

module.exports = { command, bare };
