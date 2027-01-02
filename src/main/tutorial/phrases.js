'use strict';
// "Make a tutorial of this", "record a tutorial on how to export a PDF".
const { understood } = require('../later');
const LEAD = "(?:(?:hey |ok(?:ay)? |now |so |please |bob[, ]+)*(?:can you |could you |let'?s |i(?:'d like| want) (?:you )?to |i(?:'m going| am going) to |help me (?:to )?)?(?:please )?)";
const THING = '(?:tutorial|how-?to(?: guide| video| page)?|walk-?through|screen guide|step[- ]by[- ]step (?:guide|page|tutorial|instructions?)|(?:video|instruction(?:al|s)?) (?:tutorial|guide|video)|training video)';
const MAKE = new RegExp(`^${LEAD}(?:make|record|create|film|build|start|do)(?: me)? (?:an?|the|my|another)?\\s*(?:new |quick |short |narrated |little )*${THING}(?: (?<rest>.+))?$`, 'i');
const TURN = new RegExp(`^${LEAD}(?:turn|make) (?:this|what i(?:'m| am)?(?: about to)? do(?:ing)?|what i do(?: next| now)?|the next (?:steps|minutes?|thing i do)) into (?:an? )?(?:\\w+ )?(?:${THING}|guide|instructions)$`, 'i');
// "Write down the steps while I do this", "document how I export a PDF", "film me saving a report".
const WHILE = new RegExp(`^${LEAD}(?:(?:write down|record|capture|film|document|note(?: down)?) (?:the |my |all the |each of the |every )?steps?(?: (?:that )?i(?:'m| am)? (?:take|taking|do|doing|make|making))?|(?:document|film|record|capture) (?:this(?= (?:as|into) an? )|what i(?:'m| am)? do(?:ing)?|how i do (?:this|it))|(?:make|create|write|record)(?: me)? (?:a |the |some )?(?:guide|instructions)(?= (?:while|as) i (?:do|go|work|show)))(?: (?:as|into|for) (?:a|an|my) (?:tutorial|guide|walk-?through|how-?to|page|instructions?))?(?: (?:while|as|when) i (?:do|go|work|show)(?: (?:this|it|you|along|through it))?)?(?: (?:to|for) (?<rest>(?!me\\b).+))?$`, 'i');
const HOWTO = new RegExp(`^${LEAD}(?:document|film|record|capture)(?: the steps (?:of|for))? (?:how (?:to|i|we|you) )(?<rest>.+)$`, 'i');
const FILM_ME = new RegExp(`^${LEAD}(?:film|record) me (?:while i |when i |as i )?(?<rest>\\w+ .+)$`, 'i');
const SHOW = /^(?:please )?(?:(?:show|open|see|list|bring up|go to)(?: me)? (?:my|the|all my) (?:tutorials?|(?:how-?to|step[- ]by[- ]step) guides?)(?: page| list)?|(?:what|which) tutorials (?:do i have|have i (?:got|made)|are there)|where are my tutorials)$/i;
const THIS = /^(?:(?:of|from|out of|about|on|for) )?(?:this|that|it|what i(?:'m| am)? (?:do(?:ing)?|about to do|going to do)(?: (?:now|next|here))?|me(?: doing (?:this|it))?|(?:right )?now|please|while i do (?:it|this))$/i;
const NOT_MINE = /^(?:in|with|using) (?:word|powerpoint|google docs|notion)\b/i; // a document with that name, which he writes himself

/** @returns { show } | { name } or null */
const understand = understood((text) => {
  const t = String(text || '').replace(/[’‘]/g, "'").trim().replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob|for me)$/i, '');
  if (SHOW.test(t)) return { show: true };
  if (TURN.test(t)) return { name: '' };
  const steps = WHILE.exec(t), how = HOWTO.exec(t), film = FILM_ME.exec(t);
  if (steps) return { name: (steps.groups.rest || '').slice(0, 120) };
  if (how && how.groups.rest.length <= 110) return { name: THIS.test(how.groups.rest) || /^do (?:this|it|that)$/i.test(how.groups.rest) ? '' : `how to ${how.groups.rest}` };
  if (film && /^\w+ing\b/i.test(film.groups.rest) && !/^(?:sing|swing|bring|playing|dancing|talking|speaking)/i.test(film.groups.rest)) return { name: film.groups.rest.length <= 120 ? film.groups.rest : '' };
  const m = MAKE.exec(t);
  if (!m) return null;
  const rest = (m.groups.rest || '').trim();
  if (!rest || THIS.test(rest)) return { name: '' };
  if (NOT_MINE.test(rest)) return null;
  const about = /^(?:on|about|for|of|called|named|showing|that shows|explaining)\s+(?:me )?(.+)$/i.exec(rest);
  const name = about ? about[1] : /^(?:how|where) (?:to|i|we|you)\b/i.test(rest) ? rest : '';
  return name && name.length <= 120 ? { name: name.replace(/^how (?:i|we|you) /i, 'how to ') } : null;
});

const NTH = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1, final: -1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const STEP = '(?:the |that )?(?:(?<nth>\\w+) step|step (?:number )?(?<n>\\w+))';
const IT = '(?:it|this|that|the tutorial|this tutorial|that tutorial|the guide)';
const AFTER = [
  ['drop', new RegExp(`^(?:take|leave|cut) (?:out )?${STEP}(?: (?:out|away|off))?$`, 'i')],
  ['drop', new RegExp(`^(?:remove|delete|drop|skip|scrap|get rid of|we don't need|i don't need|lose) ${STEP}(?: (?:from|in) ${IT})?$`, 'i')],
  ['up', new RegExp(`^(?:move|put) ${STEP} (?:up|earlier|(?:one|a step) up|before (?:that|the one before(?: it)?))$`, 'i')],
  ['down', new RegExp(`^(?:move|put) ${STEP} (?:down|later|(?:one|a step) down)$`, 'i')],
  ['word', new RegExp(`^(?:change|rename|set|make) ${STEP} (?:to|into|say|as)(?: say)? ["“]?(?<text>.{2,200}?)["”]?$`, 'i')],
  ['word', new RegExp(`^${STEP} (?:should|has to|must) (?:say|be|read) ["“]?(?<text>.{2,200}?)["”]?$`, 'i')],
  ['call', new RegExp(`^(?:(?:call|name|title) ${IT}|rename ${IT}(?: (?:to|as|into))?|(?:the )?(?:title|name) (?:should be|is)|change (?:the|its) (?:title|name) to) ["“]?(?<text>.{2,90}?)["”]?$`, 'i')],
  ['film', new RegExp(`^(?:(?:make|create|render|do|save|export)(?: me)? (?:a |the |an? \\w+ )?(?:video|film|movie|clip)(?: (?:of|from|out of) ${IT})?|(?:turn|make|save|export) ${IT} (?:into|as) (?:a )?(?:video|film|movie))$`, 'i')],
  ['page', new RegExp(`^(?:(?:make|create|save|export)(?: me)? (?:a |the )?(?:web ?)?page(?: (?:of|from|out of) ${IT})?|(?:turn|make|save|export) ${IT}(?: (?:into|as) (?:a )?(?:web ?)?(?:page|html(?: file)?)))$`, 'i')],
  ['mute', /^(?:(?:make it |do it )?without (?:your |the |a )?(?:voice|narration|sound)|no (?:voice|narration|sound)|(?:turn|switch) (?:off )?(?:your |the )?(?:voice|narration)(?: off)?|captions only|only captions)$/i],
  ['voice', /^(?:(?:make it |do it )?with (?:your |the |a )?(?:voice|narration)|(?:turn|switch) (?:on )?the narration(?: on)?|narrate it|read it aloud in the video)$/i],
  ['polish', new RegExp(`^(?:(?:make|write) (?:the words|the text|it|the steps) (?:nicer|better|clearer|friendlier)|(?:polish|improve|rewrite) (?:the words|the text|the steps|${IT}))$`, 'i')],
  ['read', new RegExp(`^(?:(?:read|tell)(?: me)? (?:the steps|${IT})(?: (?:to me|aloud))?|what are the steps|how many steps (?:are there|does it have|has it))$`, 'i')],
  ['delete', /^(?:delete|remove|throw away|scrap|get rid of|bin) (?:the|this|that) (?:tutorial|guide)$/i],
  ['undo', /^(?:undo(?: (?:that|it))?|(?:put|bring) (?:it|that|the step|the tutorial) back|take that back|no,? put it back|i want it back)$/i],
];
const NO_NAME = /^(?:an? (?:day|night|evening|draw|wash)|off|quits|even)$/i; // "call it a day"
/** What is said about the one that was just made. @returns { act, step: its number from 1, -1 the last, text } or null */
function follow(text) {
  const t = String(text || '').replace(/[’‘]/g, "'").trim().replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob|for me|again)$/i, '').replace(/^(?:(?:hey|bob|and|now|then|ok(?:ay)?|no|great|good|please|also|actually|can you|could you|wait|yes)\b[\s,]*)+/i, '');
  for (const [act, re] of AFTER) {
    const m = re.exec(t);
    if (!m) continue;
    const { nth, n, text: said } = m.groups || {}, word = (nth || n || '').toLowerCase(), step = NTH[word] || (/^\d{1,2}$/.test(word) ? Number(word) : 0);
    if ((word && !step) || (act === 'call' && NO_NAME.test(said))) continue;
    return { act, step, text: said ? said.trim() : '' };
  }
  return null;
}

module.exports = { understand, follow };
