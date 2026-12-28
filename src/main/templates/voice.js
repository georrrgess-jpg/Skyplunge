'use strict';
// What they say about templates: "make this a template", "the offer mail for Miller", "insert my thank you template".
// Only a template that is really there counts, so that "the offer mail" of somebody without one goes on to where it belongs.
const NOUN = '(?:template|snippet|text|mail|e-?mail|letter|message|note|document|file|sheet|form|reply|answer)';
const POLITE = /^(?:(?:hey |ok |okay )?bob[,! ]+)?(?:(?:can|could|would|will) you )?(?:please )?(?:i(?:['’]d| would) like (?:to )?|i (?:want|need) (?:to )?|give me |let me have )?/i;
const THIS = '(?:this|that|it|(?:the|my) (?:selected |marked )?(?:text|selection|passage|paragraph)|what (?:i|i[\'’]ve|i have) (?:selected|marked|written))', KIND = '(?: (?:text|mail|e-?mail|document|word file|excel file|file|sheet|spreadsheet|workbook|letter|message|table))?';
const MAKE = new RegExp(`^(?:(?:make|turn|save|keep|store|use) (${THIS}${KIND}) (?:as |into |to )?(?:a |an |my )?(?:new |text |mail )*template|(?:make|create|build)(?: me)? (?:a |an )?(?:new |text |mail )*template (?:of|out of|from|with) (${THIS}${KIND}))(?:,? (?:and )?(?:called|named|call it|name it) (.{2,60}))?$`, 'i');
const SHOW = /^(?:(?:open|show(?: me)?|list|bring up) (?:(?:all )?(?:of )?my |the |your )?(?:text |mail )?templates(?: (?:page|folder))?|(?:what|which) templates (?:do i have|are there)|new template|(?:make|create) (?:a |a new |an )(?:text |mail )?template)$/i;
const VERB = /^(?:insert|put in|paste|type(?: in)?|fill in|fill out|use|write|add|take|start(?: with)?|open|begin(?: with)?) /i;
const plain = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/e-?mail/g, 'mail').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const bare = (s) => plain(s).replace(new RegExp(` (?:${NOUN}|template)$`), '').replace(/^(?:the|my|our|a|an) /, '');

/** @param list () => [{ id, name, mark }]  @returns { do, … } or null */
function parse(text, list) {
  const s = text.trim().replace(POLITE, '').replace(/[\s,]*(?:please)?[.?!]*$/i, '').trim();
  let m = MAKE.exec(s);
  if (m) return { do: 'make', what: (m[1] || m[2]).toLowerCase(), name: (m[3] || '').replace(/^[“"]|[”"]$/g, '') };
  if (SHOW.test(s)) return { do: 'show' };
  const verb = VERB.exec(s)?.[0].trim().toLowerCase() || '', rest = verb ? s.slice(VERB.exec(s)[0].length) : s;
  m = /^(the |my |our |a |an )?(.{2,80}?)(?:,? (?:for|to) (?:(?:the|my) )?((?:(?:mr|mrs|ms|miss|dr|prof)\.? )?[\p{L}\p{N}][\p{L}\p{N}'’.&-]*(?: [\p{L}\p{N}&][\p{L}\p{N}'’.&-]*){0,3}))?(?: (?:here|in here|there|in))?$/iu.exec(rest);
  if (!m) return null;
  const all = list();
  const said = plain(m[2]), template = /\b(?:template|snippet)$/.test(said), noun = new RegExp(` ${NOUN}$`).test(` ${said}`), core = bare(said);
  // "The offer" alone, or "open the offer mail", is no order for a template. It takes the word, a verb that writes, or "the ... mail for ...".
  if (!template && (/^(?:open|start|take|begin|add|use)/.test(verb) || !(verb && (noun || m[1])) && !(noun && m[1]))) return null;
  const whole = plain(`${m[2]}${m[3] ? ` for ${m[3]}` : ''}`), exact = all.filter((t) => [plain(t.name), `${plain(t.name)} template`].includes(whole));
  if (exact.length === 1) return { do: 'use', t: exact[0], who: '' };
  const hits = all.filter((t) => bare(t.name) === core || plain(t.name) === core || plain(t.name) === said), one = hits.length > 1 ? hits.filter((t) => plain(t.name) === said) : hits;
  if (one.length === 1 || hits.length === 1) return { do: 'use', t: one[0] || hits[0], who: m[3] || '' };
  if (hits.length) return { do: 'which', list: hits };
  if (template && core && core.length < 40) {
    const near = all.filter((t) => plain(t.name).split(' ').some((w) => w.length > 3 && core.split(' ').includes(w)));
    if (near.length === 1) return { do: 'use', t: near[0], who: m[3] || '' };
    if (near.length) return { do: 'which', list: near };
    return verb && all.length ? { do: 'none', name: core } : null;
  }
  return null;
}

module.exports = { parse };
