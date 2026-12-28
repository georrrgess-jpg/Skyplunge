'use strict';
// “What are your settings?” in a breath: what people mostly want to know, and what is not as it was at first.
const MAIN = ['accent', 'look', 'textSize', 'voice', 'voiceSpeed', 'approval', 'pace', 'budget'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const row = (e, v) => ({ k: e.key, name: e.name, now: e.nameOf(v), ...(e.color(v) && { to: v }) });

const sentences = {
  /** @param all the settings, get (e) => the value */
  list(all, get) {
    const some = MAIN.map((k) => all.find((e) => e.key === k)).filter(Boolean), changed = all.filter((e) => e.kind !== 'hand' && get(e) !== e.usual && !e.keys && !e.part && !MAIN.includes(e.key)).length;
    const says = some.filter((e) => ['accent', 'look', 'voice', 'approval', 'pace'].includes(e.key)).map((e) => e.brief(get(e)));
    // The card has it already; whoever only listens hears it.
    const more = `${changed ? `${changed} other thing${changed === 1 ? ' is' : 's are'} not as at first. ` : ''}Ask me about any of them, or tell me what to change.`;
    return { answer: `This is how I’m set. ${more}`, voice: `${cap(list(says))}. ${more}`, rows: some.map((e) => row(e, get(e))), more: 0 };
  },
  mine(all, get) {
    const some = all.filter((e) => e.kind !== 'hand' && !e.keys && !e.part && get(e) !== e.usual);
    if (!some.length) return { answer: 'Nothing. Everything about me is as it was at first.', rows: [], more: 0 };
    const said = some.slice(0, 4).map((e) => e.brief(get(e)));
    return { answer: `${some.length === 1 ? 'One thing' : `${some.length} things`}: ${list(some.length > 4 ? [...said, `${some.length - 4} more`] : said)}.`, rows: some.map((e) => ({ ...row(e, get(e)), was: e.nameOf(e.usual), ...(e.color(e.usual) && { from: e.usual }) })), more: Math.max(0, some.length - 4) };
  },
};
module.exports = { sentences };
