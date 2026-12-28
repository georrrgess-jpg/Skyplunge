'use strict';
// Which steps are so harmless that a way that went well once may be gone again without the model. They go
// somewhere, set how something is shown, look for words of the user, or put the user's own words where the
// user has just sent Bob. Whoever says "no, the other one" afterwards takes the way back, see routines.js.
// Whatever sends, buys, deletes, switches back and forth or runs many times has to prove itself twice.
const PLACES = /^(?:settings|preferences|options|properties|general|display|advanced|privacy|notifications|accounts?|profile|appearance|layout|details|info|about|help|home|inbox|sent(?: items)?|drafts?|starred|calendar|today|week|month|history|recent|favou?rites|bookmarks|downloads|library|playlists|subscriptions|watch later|explore|trending|orders|reports|files|documents|pictures|music|videos|my drive|view all|see all|show all|show details|all apps|menu|more|more options|file|edit|view|insert|tools|window)$/i;
// Names that say what comes out, however it was before. "Bold", "Ruler" and "Word wrap" turn off the second time.
const VIEWS = /^(?:zoom(?: in| out)?|\d{2,3} ?%|actual size|fit(?: (?:to )?(?:page|width|window|screen))?|page width|(?:one|whole|multiple|two) pages?|full ?screen(?: mode)?|print (?:layout|preview)|read(?:ing)?(?: (?:mode|view))?|web layout|outline|draft|normal|slide sorter|page (?:layout|break preview|setup)|freeze (?:panes|top row|first column|first row|header|rows?|columns?)|\d rows?|\d columns?|unfreeze(?: panes)?|(?:align |cent(?:er|re) )?(?:left|right|cent(?:er|re)|justify)|align (?:left|right|cent(?:er|re))|portrait|landscape|orientation|margins|narrow|moderate|wide|size|a4|letter|line (?:and paragraph )?spacing|single|double|1[.,](?:0|15|5)|2[.,][05]|3[.,]0|(?:extra |small |medium |large )*(?:icons|list|tiles|details)|sort(?: by)?|name|date(?: modified| created)?|type|group by|appearance|themes?|light|dark|(?:light|dark) (?:mode|theme)|system default|playback speed|speed|quality|0?[.,]\d+x?|[12][.,]?\d*x|\d{3,4}p(?:60| hd)?|day|work week|agenda|schedule|year|text size|small(?:er)?|medium|large(?:r)?|font(?: size)?)$/i;
const MOVES = /^(?:(?:win\+[ie]|ctrl\+(?:,|comma|home|end)|alt\+(?:left|right)|home|end|page ?up|page ?down)(?:\s+|$))+$/i;
const VIEW_KEYS = /^(?:(?:ctrl\+(?:[0+=-]|plus|minus|numadd|numsub)|f11|win\+(?:up|left|right))(?:\s+|$))+$/i;
const FINDS = /^(?:(?:ctrl\+(?:f|k|l|e|t)|f3|\/)(?:\s+|$))+$/i;
const SEARCH = /^(?:search(?:[ -].{1,20})?|find(?: in \w+)?)$/i;
const LOOKS = /\b(?:search|look(?:ing)? (?:up|for)|find|google)\b/i;
const TYPES = /\b(?:type|write|enter|put)\b/i;
const GOING = new Set(['open', 'focus', 'file', 'cell']);

const rest = ({ op, line }) => line.slice(op.length).trim();
const names = (s, ...lists) => s.split('|').every((n) => lists.some((l) => l.test(n.trim())));

/** Whether a step only goes somewhere. */
const goes = (e) => {
  const what = rest(e);
  if (e.op === 'press') return names(what, PLACES);
  if (e.op === 'key') return MOVES.test(what);
  if (e.op === 'tab') return !/^(?:close|new)\b/i.test(what);
  return GOING.has(e.op);
};

/** Whether it sets how something looks to what was said, and would set the same once more. */
const sets = (e) => {
  const what = rest(e);
  if (e.op === 'press') return names(what, PLACES, VIEWS);
  if (e.op === 'menu') return what.replace(/^on\s+/i, '').split(/\s*>\s*/).every((n, i, all) => (i < all.length - 1 ? true : /\s*[=:]\s*(?:on|off)$/i.test(n) || names(n, PLACES, VIEWS)));
  return e.op === 'key' && VIEW_KEYS.test(what);
};

/**
 * @param deeds the steps that did something, in order  @param asked the request
 * @returns '' when the way has to prove itself; 'goes' when it is harmless; 'sets' when it also ends on the name of
 *          what was wished, which was there to be pressed, so that no title has to tell that it worked
 */
function mild(deeds, asked) {
  const fine = deeds.length > 0 && deeds.every((e, i) => {
    if (goes(e) || sets(e)) return true;
    const before = deeds[i - 1], what = rest(e);
    // Words to look for go into a search box that was opened just before; Enter does nothing else there.
    if (LOOKS.test(asked)) {
      if (e.op === 'press' && SEARCH.test(what)) return true;
      if (e.op === 'key' && FINDS.test(what)) return true;
      if (e.op === 'key' && /^enter$/i.test(what)) return before?.op === 'type' && opened(deeds[i - 2]);
      if (e.op === 'type') return opened(before);
    }
    // "Open Notepad and type hello": into what has just been opened, and nothing after it. No Enter, since that could send it.
    return e.op === 'type' && TYPES.test(asked) && i === deeds.length - 1 && ['open', 'cell'].includes(before?.op) && !/\\n/.test(what);
  });
  const last = deeds.at(-1);
  return !fine ? '' : ['press', 'menu'].includes(last.op) && !goes(last) && sets(last) ? 'sets' : 'goes';
}
const opened = (e) => !!e && ((e.op === 'press' && SEARCH.test(rest(e))) || (e.op === 'key' && FINDS.test(rest(e))));

/** Names that are the same on every PC, so that they tell nothing about anybody. */
const usual = (name) => PLACES.test(name.trim()) || VIEWS.test(name.trim());

module.exports = { mild, usual };
