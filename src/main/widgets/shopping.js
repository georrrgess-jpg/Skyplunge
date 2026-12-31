'use strict';
// One list for what is to be bought, whatever they call it: "shopping list", "grocery list", "groceries", "food list". And the
// lists on their screen, asked for in everyday words: what stands on one is told and not only counted. (Whether one thing is on it, and what goes on or off, is heard in ../hand/follow.js.) Two shopping lists that are
// there already (from before, or made by hand) stay two: he asks once whether to put them together, and never does it by himself.
// What the planned dinners need goes onto the same list when they say so.
const NAME = /^(?:weekly |food |my |the |our )*(?:shopping|grocery|groceries|food|food shopping|supermarket)(?: (?:check ?)?list)?$/i;
const isShopping = (name) => NAME.test(String(name || '').trim());
const MOST = 200; // as many as a list holds, see store.js
const MINUTES = 5 * 60e3; // for so long "put them together" is about what he has just said
const left = (w) => w.data.items.filter((i) => !i.done);

const bare = (s) => String(s || '').toLowerCase().trim().replace(/^(?:the|my|our) /, '').replace(/ ?(?:check ?)?list$/, '').replace(/^groceries$/, 'grocery').trim();
/** The shopping lists among these, the one they used last first; made within the same moment, the later one. */
const shops = (lists) => lists.filter((w) => isShopping(w.title)).reverse().sort((a, b) => (b.used || 0) - (a.used || 0));

/** Of the lists there are, the one that these words name: the one of just that name, or else, for what is to be bought, the one they used last. @returns [list], or several when it is open which */
function called(said, lists) {
  const want = bare(said), same = want ? lists.filter((w) => bare(w.title) === want) : lists.length === 1 ? lists : [];
  if (isShopping(said)) return [shops(same)[0] || shops(lists)[0]].filter(Boolean);
  return same;
}
/** The shopping list that is meant: the one of just that name, or else the one they used last. @returns the widget or null */
function which(items, said = '') {
  const lists = items.filter((w) => w.kind === 'list');
  return (isShopping(said) && called(said, lists)[0]) || shops(lists)[0] || null;
}

const SHOP = '(?:the )?(?:shops?|store|supermarket|grocer(?:y store|y|ies|s)|market)', WHEN = '(?: (?:today|tomorrow|later|this week))?';
const BUY = new RegExp(`^(?:tell me )?(?:what (?:else )?(?:do|did) (?:i|we) (?:still )?(?:need|have|want) to (?:buy|get|pick up|shop for)(?: (?:from|at|in) ${SHOP})?${WHEN}|what (?:else )?(?:do|did|should|must) (?:i|we) (?:still )?(?:(?:need|have) to )?(?:need|buy|get|pick up) (?:from|at|in) ${SHOP}${WHEN}|what(?:'s| is) (?:left|still|there) to (?:buy|get)|(?:is there |do (?:i|we) have )?anything (?:left |else )?(?:to buy|(?:i|we) (?:still )?need to buy)|do (?:i|we) (?:still )?need (?:to buy )?anything (?:from|at) ${SHOP}|what (?:groceries|shopping) (?:do|did) (?:i|we) (?:still )?need)$`, 'i');
const LIST = "(?:the |my |our )(?:[\\w'-]+ ){0,4}?(?:(?:check ?)?list|groceries)";
const READ = [
  new RegExp(`^(?:tell me |show me |and )?what(?:'s| is|s| do i have| have i got| else is| all is) (?:still |left )?on (${LIST})$`, 'i'),
  new RegExp(`^(?:read|tell|go through)(?: me)?(?: out)? (?:what(?:'s| is) (?:still |left )?on )?(${LIST})(?: (?:out|aloud|out loud|to me))*$`, 'i'),
];
const SORTS = '(?:shopping|grocery|groceries|food)(?: lists?)?';
const JOIN = new RegExp(`^(?:join|merge|combine|unite|put together|put|bring)(?: up)? (?:(?:my|the|our|both|two|all|of) )*(?:(?:shopping|grocery|food) lists|${SORTS} (?:and|with|into) (?:(?:my|the|our) )*${SORTS})(?: together| into one(?: list)?| on one list)?$`, 'i');
/** The same of two that he has just spoken of. */
const JOIN_THEM = /^(?:yes[, ]*)?(?:(?:join|merge|combine|put together|unite)(?: up)? (?:them|those(?: two)?|the two(?: lists)?|both(?: lists)?|these(?: two)?)|(?:put|bring) (?:them|those|the two|both|these) (?:together|(?:on|in|into) one(?: list)?)|make (?:them|those|the two|it) one(?: list)?)$/i;
const DINNER = /^(?:add|put|copy|move) (?:all )?(?:the |my |our )?(?:(?:dinner|meal|recipe)(?:s| plan(?:ner)?)?(?:'s)? (?:groceries|ingredients|things|shopping(?: list)?|list)|(?:groceries|ingredients|things) (?:for|from|of) (?:the |my |our )?(?:dinners?|meals?|week|(?:dinner|meal) plan(?:ner)?)) (?:to|on|onto|in|into) (?:the |my |our )?(?:shopping list|grocery list|groceries|list)$/i;
const DINNER_THEM = /^(?:yes[, ]*)?(?:put|add|copy) (?:them|those|these)(?: all)? (?:on|to|onto) (?:it|there|(?:the |my |our )?(?:(?:shopping|grocery) )?list)(?: (?:too|as well))?$/i;

const tidy = (s) => String(s || '').trim().replace(/[’‘]/g, "'").replace(/^(?:(?:hey|ok|okay|so|and|please|bob)[, ]+)+/i, '').replace(/[?!. ]+$/, '').replace(/(?:[, ]+(?:please|bob|again|now|right now|at the moment|so far))+$/i, '');
const small = (s) => (/^(?:\p{Lu}{2}|I\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const count = (n) => `${n} thing${n === 1 ? '' : 's'}`;

/** What stands on it: up to six things by name, then how many more. */
function told(w) {
  const open = left(w).map((i) => small(i.text));
  if (!w.data.items.length) return 'It’s empty.';
  if (!open.length) return 'Nothing, it’s all done.';
  const some = open.length > 7 ? [...open.slice(0, 6), `${open.length - 6} more`] : open;
  return some.length < 2 ? `Just ${some[0]}.` : `${count(open.length)}: ${some.slice(0, -1).join(', ')} and ${some.at(-1)}.`;
}

/** "You also have a grocery list with 3 things. Should I put them on one list?", once for the two of them. @returns the question or '' */
function offer(store, id) {
  const all = shops(store.items.filter((w) => w.kind === 'list')), here = all.find((w) => w.id === id), other = here && all.find((w) => w.id !== id && left(w).length);
  if (!other || !left(here).length || all.some((w) => w.data.apart)) return '';
  store.edit(id, { data: { apart: true } });
  return `You also have ${/^[aeiou]/i.test(other.title) ? 'an' : 'a'} ${other.title.toLowerCase()} with ${count(left(other).length)}. Should I put them on one list?`;
}

/** All of them on the one they used last, and what is ticked already goes with the lists that go. @returns { id, others } or null */
function join(store) {
  const [first, ...others] = shops(store.items.filter((w) => w.kind === 'list'));
  if (!first) return null;
  const texts = others.flatMap((w) => left(w).map((i) => i.text));
  if (!others.length || first.data.items.length + texts.length > MOST) return { id: first.id, others: 0, full: !!others.length }; // a list that is full takes no more, and nothing may be lost
  store.put(first.id, texts);
  store.edit(first.id, { open: true });
  store.remove(...others.map((w) => w.id));
  return { id: first.id, others: others.length };
}

/**
 * What they ask of the lists by name. Doing it is with the widgets' own skill, so "undo that" and what comes next work as ever.
 * @param deps { skill: the widgets' own, now }
 * @returns something for session.use()
 */
function listSkill({ skill, now = Date.now }) {
  const { store } = skill, lists = () => store.items.filter((w) => w.kind === 'list');
  const fresh = (at) => !!at && now() - at < MINUTES;

  return {
    order: 7.095, brief: true,
    match(text, info = {}) {
      if (info.wasAsked || info.practice || ('spoken' in info && !skill.own())) return null;
      const t = tidy(text), does = (r, care = 'soon') => ({ care, run: async () => skill.act(r) });
      if (t.length > 140) return null;
      const m = READ.map((re) => re.exec(t)).find(Boolean);
      if (m) {
        const [w, ...rest] = called(m[1], lists());
        if (w) return rest.length ? null : does(isShopping(m[1]) ? { act: 'buy', id: w.id, only: true } : { act: 'left', id: w.id });
        return isShopping(m[1]) && !/shopping|grocer/i.test(m[1]) ? does({ act: 'buy' }) : null; // the shopping list and the groceries may be those of the dinners, see ../daily/desktop.js
      }
      if (BUY.test(t)) return does({ act: 'buy' });
      if (JOIN.test(t) ? which(store.items) : fresh(skill.asksJoin) && JOIN_THEM.test(t)) return does({ act: 'join' }, 'certain');
      return DINNER.test(t) || (fresh(skill.asksDinner) && DINNER_THEM.test(t)) ? does({ act: 'dinner' }, 'certain') : null;
    },
  };
}

module.exports = { listSkill, isShopping, called, which, told, offer, join };
