'use strict';
// "Make a tutorial of this", "record a tutorial on how to export a PDF".
const LEAD = "(?:(?:hey |ok(?:ay)? |now |so |please |bob[, ]+)*(?:can you |could you |let'?s |i(?:'d like| want) (?:you )?to |i(?:'m going| am going) to |help me (?:to )?)?(?:please )?)";
const THING = '(?:tutorial|how-?to(?: guide| video)?|walk-?through|step[- ]by[- ]step (?:guide|page|tutorial|instructions?)|(?:video|instruction(?:al|s)?) (?:tutorial|guide|video)|training video)';
const MAKE = new RegExp(`^${LEAD}(?:make|record|create|film|build|start|do)(?: me)? (?:an?|the|my|another)?\\s*(?:new |quick |short |narrated |little )*${THING}(?: (?<rest>.+))?$`, 'i');
const TURN = new RegExp(`^${LEAD}(?:turn|make) (?:this|what i(?:'m| am)? do(?:ing)?|what i do(?: next| now)?) into an? (?:\\w+ )?${THING}$`, 'i');
const SHOW = /^(?:please )?(?:show|open)(?: me)? (?:my|the|all my) tutorials?(?: page| list)?$/i;
const THIS = /^(?:(?:of|from|out of|about|on|for) )?(?:this|that|it|what i(?:'m| am)? (?:do(?:ing)?|about to do|going to do)(?: (?:now|next|here))?|me(?: doing (?:this|it))?|(?:right )?now|please|while i do (?:it|this))$/i;
const NOT_MINE = /^(?:in|with|using) (?:word|powerpoint|google docs|notion)\b/i; // a document with that name, which he writes himself

/** @returns { show } | { name } or null */
function understand(text) {
  const t = String(text || '').replace(/[’‘]/g, "'").trim().replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob|for me)$/i, '');
  if (SHOW.test(t)) return { show: true };
  if (TURN.test(t)) return { name: '' };
  const m = MAKE.exec(t);
  if (!m) return null;
  const rest = (m.groups.rest || '').trim();
  if (!rest || THIS.test(rest)) return { name: '' };
  if (NOT_MINE.test(rest)) return null;
  const about = /^(?:on|about|for|of|called|named|showing|that shows|explaining)\s+(?:me )?(.+)$/i.exec(rest);
  const name = about ? about[1] : /^(?:how|where) (?:to|i|we|you)\b/i.test(rest) ? rest : '';
  return name && name.length <= 120 ? { name: name.replace(/^how (?:i|we|you) /i, 'how to ') } : null;
}

module.exports = { understand };
