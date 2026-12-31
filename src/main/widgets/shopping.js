'use strict';
// One list for what is to be bought, whatever they call it: "shopping list", "grocery list", "groceries", "food list". Two of them
// that stand there already (from before, or made by hand) stay two: he asks once whether to put them together, and never does it by
// himself. What the dinner planner needs goes onto the same list when they say so.
const NAME = /^(?:(?:the|my|our) )?(?:(?:food|grocery|groceries|supermarket|weekly) )?(?:shopping|grocery|groceries|food|supermarket)(?: (?:check ?)?list)?$/i;
const isShopping = (name) => NAME.test(String(name || '').trim());
const MOST = 200; // as many as a list holds, see store.js
const open = (w) => w.data.items.filter((i) => !i.done);

/** The lists of that kind, the one they used last first. */
const lists = (items) => items.filter((w) => w.kind === 'list' && isShopping(w.title)).reverse().sort((a, b) => b.used - a.used); // made within the same moment: the later one

/** The one that is meant: the one of just that name, or else the one they used last. */
function which(items, said = '') {
  const all = lists(items), name = said.toLowerCase().replace(/^(?:the|my|our) /, '');
  return all.find((w) => w.title.toLowerCase() === name) || all[0] || null;
}

const SHOP = '(?:the )?(?:shops?|store|supermarket|grocer(?:y store|y|s)|market)';
const LEFT = new RegExp(`^(?:what (?:else )?(?:do|did) (?:i|we) (?:still )?(?:need|have) to buy(?: (?:from|at|in) ${SHOP})?(?: (?:today|tomorrow|later|again))?|what (?:else )?(?:do|should|must) (?:i|we) (?:still )?(?:(?:need|have) to )?(?:need|buy|get|pick up) (?:from|at|in) ${SHOP}(?: (?:today|tomorrow))?|what(?:'s| is) (?:left|still) to buy|(?:is there |do (?:i|we) have )?anything (?:left |else )?(?:to buy|(?:i|we) (?:still )?need to buy)|do (?:i|we) (?:still )?need (?:to buy )?anything (?:from|at) ${SHOP})$`, 'i');
const JOIN = /^(?:join|merge|combine|put together|put) (?:(?:my|the|both|both my|both of my|both the) )?(?:(?:two )?(?:shopping|grocery) lists?(?: and (?:my |the )?(?:shopping|grocery) lists?)?)(?: together| into one| on one list)?$/i;
const DINNER = /^(?:add|put|copy|move) (?:all )?(?:the |my |our )?(?:(?:dinner|meal)(?:s| plan(?:ner)?)?(?:'s)? (?:groceries|ingredients|shopping(?: list)?)|(?:groceries|ingredients) (?:for|from|of) (?:the |my |our )?(?:dinners?|meals?|week|(?:dinner|meal) plan(?:ner)?)) (?:to|on|onto|in|into) (?:the |my |our )?(?:shopping list|grocery list|groceries|list)$/i;

/** @returns { act: 'buy' | 'join' | 'dinner' } or null */
function understand(text) {
  if (LEFT.test(text)) return { act: 'buy' };
  if (DINNER.test(text)) return { act: 'dinner' };
  if (JOIN.test(text) && /\blists\b| and |together|one/i.test(text)) return { act: 'join' };
  return null;
}

/** "You also have a grocery list with 3 things. Should I put them on one list?", once for the two of them. @returns the question or '' */
function offer(store, id) {
  const all = lists(store.items), here = all.find((w) => w.id === id), other = here && all.find((w) => w.id !== id && open(w).length);
  if (!other || !open(here).length || all.some((w) => w.data.apart)) return '';
  store.edit(id, { data: { apart: true } });
  const n = open(other).length;
  return `You also have ${/^[aeiou]/i.test(other.title) ? 'an' : 'a'} ${other.title.toLowerCase()} with ${n} thing${n === 1 ? '' : 's'}. Should I put them on one list?`;
}

/** All of them on the one they used last, and what is ticked already goes with the lists that go. @returns { id, others } or null */
function join(store) {
  const [first, ...others] = lists(store.items);
  if (!first) return null;
  const texts = others.flatMap((w) => open(w).map((i) => i.text));
  if (!others.length || first.data.items.length + texts.length > MOST) return { id: first.id, others: 0, full: !!others.length }; // a list that is full takes no more, and nothing may be lost
  store.put(first.id, texts);
  store.edit(first.id, { open: true });
  store.remove(...others.map((w) => w.id));
  return { id: first.id, others: others.length };
}

module.exports = { isShopping, which, understand, offer, join };
