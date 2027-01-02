'use strict';
// What people say about the ring itself. Its switches are understood by ../self like all the others.
const { remembered } = require('../later');
const RING = '(?:the |my |your |that )?(?:mouse |pointer )?ring(?: (?:at|around|by|near) (?:the |my )?(?:mouse|pointer|cursor))?(?: menu)?';
const RULES = [
  ['open', `(?:open|show(?: me)?|bring up|pop up|give me|call up) ${RING}(?: here| now)?`],
  ['settings', `(?:change|edit|arrange|rearrange|set up|customi[sz]e|move|configure) (?:the )?(?:(?:places|buttons|commands|actions|things|items|entries|spots) (?:in|on|of) )?${RING}|(?:open|show)(?: me)? (?:the )?settings (?:of|for) ${RING}|(?:open |show )?${RING} settings|what(?:'s| is) in ${RING}|which (?:places|things|actions) (?:are|does) (?:in )?${RING}(?: have)?`],
  ['used', `(?:what|which(?: places| things)?) (?:have i used|do i use)(?: the)?(?: most(?: often)?)? (?:in|on|from) ${RING}(?: most(?: often)?)?|how (?:often|much|many times) (?:have i used|do i use|did i use) ${RING}`],
  ['forget', `(?:delete|forget|clear|erase|reset) (?:the |my |all )*(?:counts?|counter|numbers|statistics|stats|usage)(?: data)? (?:of|for|from|in|about) ${RING}|forget (?:how|what) i(?:'ve| have)? used? (?:in )?${RING}`],
].map(([what, re]) => [what, new RegExp(`^(?:${re})$`, 'i')]);

const bare = remembered((t) => String(t || '').trim().replace(/[‘’]/g, "'").replace(/[.!?]+$/, '').replace(/^(?:(?:hey |ok(?:ay)? )?bob,? |please |now |(?:can|could|would) you (?:please )?|i(?:'d like| want) (?:you )?to )+/i, '').replace(/,? (?:please|now|bob|for me)$/i, '').trim());
/** @returns 'open' | 'settings' | 'used' | 'forget' | '' */
const wish = remembered((text) => {
  const t = bare(text);
  return RULES.find(([, re]) => re.test(t))?.[0] || '';
});
module.exports = { wish };
