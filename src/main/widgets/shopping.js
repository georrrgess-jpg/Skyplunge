'use strict';
// The lists on their screen, asked for in everyday words. The shopping list, the grocery list and the groceries are one list
// to those who say them; what is on a list is told and not only counted; two that already stand there are joined when they say so.
const { things } = require('./phrases');

const SHOP = /^(?:weekly |food |my |the |our )*(?:shopping|grocery|groceries|food|food shopping|supermarket)(?: (?:check ?)?list)?$/i;
const isShopping = (title) => SHOP.test(String(title || '').trim());

const tidy = (s) => String(s || '').trim().replace(/[’‘]/g, "'").replace(/^(?:(?:hey|ok|okay|so|and|please|bob)[, ]+)+/i, '').replace(/[?!. ]+$/, '').replace(/[, ]+(?:please|bob|again|now|right now|at the moment|so far)$/i, '');
const LIST = "(?:the |my |our )(?:[\\w'-]+ ){0,4}?(?:(?:check ?)?list|groceries)";
const READ = [
  new RegExp(`^(?:tell me |and )?what(?:'s| is|s| do i have| else is| all is) (still |left )?on (${LIST})$`, 'i'),
  new RegExp(`^(?:read|tell)(?: me)?(?: out)? (?:what(?:'s| is) (still |left )?on )?(${LIST})(?: (?:out|aloud|out loud|to me))*$`, 'i'),
];
const BUY = /^(?:tell me )?(?:what (?:do|did) (?:i|we) (?:still )?(?:need|have|want) to (?:buy|get|pick up|shop for)(?: (?:today|this week|from|at|in) ?(?:the )?(?:store|shops?|supermarket|grocery store|market)?)?|what (?:do|did) (?:i|we) (?:still )?need (?:from|at) the (?:store|shops?|supermarket|grocery store|market)|what(?:'s| is) left to buy|what (?:groceries|shopping) (?:do|did) (?:i|we) (?:still )?need)$/i;
const HAS = [
  new RegExp(`^(?:is|are) (?:there )?(?:any |an? |some |the )?(.{2,50}?) (?:already )?on (${LIST})(?: already| yet)?$`, 'i'),
  new RegExp(`^(?:do (?:i|we) have|did (?:i|we) (?:put|add)|have (?:i|we) (?:put|added|got)) (?:any |an? |some |the )?(.{2,50}?) (?:on|to) (${LIST})(?: already| yet)?$`, 'i'),
];
const JOIN = /^(?:join|merge|combine|put together|unite)(?: up)? (?:them|those(?: two)?|the two(?: lists)?|both(?: lists)?|these(?: two)?|(?:my |the |both )*(?:shopping|grocery)(?: lists?)? (?:and|with|into) (?:my |the )*(?:shopping|grocery|groceries)(?: lists?)?)$|^(?:put|bring) (?:them|those|the two|both|these) together$|^make (?:them|those|the two|it) one(?: list)?$/i;
const THERE = /^(?:and |also |then )*(?:put|add|stick|throw|write|include) (.{2,80}?) (?:on|to|in) (?:there|it|that|that list|the list)(?: as well| too| also)?$/i;
const DINNERS = /^(?:put|add|copy) (?:(?:all )?(?:the |my |our )?(?:dinner|meal|recipe) (?:groceries|ingredients|things|list)|(?:the |my )?(?:groceries|ingredients|things) (?:for|from) (?:the |my |our )?(?:dinners?|meals?|week|(?:dinner|meal) plan(?:ner)?)) (?:on|to|onto) (?:the |my |our )?(?:shopping|grocery) list$/i;
const THEM = /^(?:yes[, ]*)?(?:put|add|copy) (?:them|those|these)(?: all)? (?:on|to|onto) (?:it|there|(?:the |my |our )?(?:(?:shopping|grocery) )?list)(?: (?:too|as well))?$/i;

const MINUTES = 5 * 60e3;
const small = (s) => (/^(?:\p{Lu}{2}|I\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const and = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map((w) => w.replace(/ies$/, 'y').replace(/(?:es|s)$/, (e) => (w.length - e.length >= 3 ? '' : e)));
const bare = (s) => s.toLowerCase().replace(/^(?:the|my|our) /, '').replace(/ ?(?:check ?)?list$/, '').trim();

/** Of the lists there are, the one that these words name. A shopping list by any of its names. @returns [list] or several, when it is open which */
function called(said, lists) {
  const want = bare(said);
  if (!want) return lists.length === 1 ? lists : [];
  const same = lists.filter((w) => bare(w.title) === want);
  if (same.length) return same;
  return isShopping(want) ? lists.filter((w) => isShopping(w.title)) : [];
}

/** What stands on it: up to six things by name, then how many more. */
function told(w, name) {
  const open = w.data.items.filter((i) => !i.done).map((i) => small(i.text));
  if (!w.data.items.length) return `${cap(name)} is empty.`;
  if (!open.length) return `Everything on ${name} is ticked.`;
  const some = open.length > 7 ? [...open.slice(0, 6), `${open.length - 6} more`] : open;
  return `${cap(name)}: ${and(some)}.`;
}

/**
 * @param deps { skill: the widgets' own, dinner: () => { count, names } of what the planned dinners still need, or null, now }
 * @returns something for session.use()
 */
function listSkill({ skill, dinner = () => null, now = Date.now }) {
  const { store } = skill, lists = () => store.items.filter((w) => w.kind === 'list');
  const shops = () => lists().filter((w) => isShopping(w.title)).sort((a, b) => /shopping/i.test(b.title) - /shopping/i.test(a.title));
  let offered = false, offer = null; // what “put them together” and “put them on it” stand for
  const show = (w) => {
    if (!w.open) store.edit(w.id, { open: true });
    skill.touch(w.id);
  };
  const isNew = () => offer && now() - offer.at < MINUTES ? offer : null;

  function read(w) {
    show(w);
    let more = '';
    const both = shops();
    if (isShopping(w.title) && both.length === 2 && !offered) {
      const other = both.find((x) => x !== w), n = other.data.items.filter((i) => !i.done).length;
      offered = true; // once is enough: they may want two
      offer = { at: now(), join: true };
      more = ` ${cap(skill.name(other))} has ${n || 'no'} more. Say “put them together” to make them one.`;
    }
    return { answer: told(w, skill.name(w)) + more };
  }
  function buy() {
    const [w] = shops(), needs = dinner(), n = needs?.count || 0;
    if (n) offer = { at: now(), dinner: true };
    const extra = n ? `${w ? ' And for your dinners' : 'For your dinners'} you need ${n} thing${n === 1 ? '' : 's'}. Say “put them on my shopping list” to have all in one place.` : '';
    if (!w) return { answer: extra || 'There is no shopping list yet. Say “add milk to my shopping list” and I start one.' };
    const got = read(w);
    return { answer: got.answer + extra };
  }
  function has(what, w) {
    const want = words(what), hit = w.data.items.find((i) => ((have) => want.every((x) => have.includes(x)))(words(i.text)));
    show(w);
    return { answer: hit ? (hit.done ? `${cap(small(hit.text))} is on ${skill.name(w)}, ticked already.` : `Yes, ${small(hit.text)} ${/[^su]s$/i.test(hit.text) ? 'are' : 'is'} on ${skill.name(w)}.`) : `No, ${skill.name(w)} has no ${small(what)}. Say “add it” and I put it there.` };
  }

  return {
    order: 7.09, brief: true,
    match(text, info = {}) {
      if (info.wasAsked || info.practice || ('spoken' in info && !skill.own())) return null;
      const t = tidy(text), does = (run) => ({ care: 'soon', run: async () => run() });
      if (t.length > 140) return null;
      let m = READ.map((re) => re.exec(t)).find(Boolean);
      if (m) {
        const [w, ...rest] = called(m[2], lists());
        return w && !rest.length ? does(() => read(w)) : null; // one that is not here may be in the dinners, or in a program of theirs
      }
      if (BUY.test(t)) return does(buy);
      if ((m = HAS.map((re) => re.exec(t)).find(Boolean))) {
        const [w, ...rest] = called(m[2], lists()), what = m[1];
        if (!w || rest.length || /^(?:anything|something|nothing|everything|what|left)$/i.test(what)) return null;
        return does(() => {
          const got = has(what, w);
          offer = /^No,/.test(got.answer) ? { at: now(), add: what, id: w.id } : offer;
          return got;
        });
      }
      const mine = isNew();
      if (mine?.add && /^(?:yes[, ]*)?(?:(?:please )?(?:add|put) (?:it|that|them|some)(?: (?:on|to|there)(?: (?:it|there|(?:the |my )?(?:\w+ )?list))?)?)$/i.test(t) && store.get(mine.id)) {
        return does(() => ((offer = null), skill.act({ act: 'put', id: mine.id, texts: [cap(mine.add)] })));
      }
      if (JOIN.test(t) && (mine?.join || /shopping|grocer/i.test(t))) {
        const [into, from, ...rest] = shops();
        if (!from || rest.length) return null;
        return does(() => ((offer = null), skill.act({ act: 'join', id: into.id, from: from.id })));
      }
      if ((DINNERS.test(t) || (mine?.dinner && THEM.test(t))) && dinner()?.count) return does(() => {
        const [w] = shops(), texts = dinner().names;
        offer = null;
        return w ? skill.act({ act: 'put', id: w.id, texts }) : skill.act({ act: 'list', title: 'Shopping list', texts, exact: true });
      });
      // “Put coffee on there as well”, right after a list was made or read.
      m = THERE.exec(t);
      const last = m && !info.running && skill.recent && now() - skill.recent.at < MINUTES && store.shown().find((w) => w.id === skill.recent.id && w.kind === 'list');
      if (last && !/\b(?:it|this|that|these|those|them|picture|file|folder|photo|note|reminder|event|slide|column|row)\b/i.test(m[1]) && m[1].split(' ').length < 9 && (skill.front() !== 'writing' || now() - skill.recent.at < 45e3))
        return does(() => skill.act({ act: 'put', id: last.id, texts: things(m[1]) }));
      return null;
    },
  };
}

module.exports = { listSkill, isShopping, called, told };
