'use strict';
// "Undo that", said to him: one order for everything that he did, whichever part of him did it, the newest first. Each
// thing says itself what it was and how it is taken back. Ctrl+Z in the program in front is only for what he did there
// himself, for what they plainly say was done there, and for when he has done nothing for a while.
const { plain, ONES } = require('../hand/words');
const { several } = require('./many');

const LATELY_MS = 10 * 60e3, OWN_MS = 60 * 60e3; // "that" is about something of his for so long, and "the last thing you did" for longer
const TYPED_MS = 15e3, SOON_MS = 2 * 60e3; // what they typed a moment after his deed, and until when a bare "undo" may still mean that deed
const MOST = 30;

const THAT = /^(?:(?:no|oh no|oops|whoops|wait|sorry|hmm)[ ,]+)?(?:(?:undo|reverse|revert)(?: (?:that|it|this|the last (?:one|thing|change|step|action)|that last (?:one|thing|change|step)))?(?: again| too| as well)?|(?:take|roll) (?:that|it|this) back(?: again| too| as well)?|take back (?:that|the last (?:one|thing|change)))$/i;
const BACK = /^(?:(?:no|oh no|oops|whoops|wait|sorry|hmm?|actually)[ ,]+)*(?:put|bring|change|get) (?:it|that|them|those) back(?: (?:the way|how|where|like|as|to how|to where) (?:it|they|that) (?:was|were)(?: before)?)?$/i;
const MINE = /^(?:(?:undo|reverse|revert|take back) (?:the last thing (?:that )?you(?:'ve)? (?:just )?(?:did|done|changed|made)|your last (?:action|change|step|thing)|(?:what|that thing) you(?:'ve)? (?:just )?(?:did|done))|take (?:what you (?:just )?did|your last (?:change|step)) back)$/i;
const MORE = /^(?:and )?(?:(?:undo |take back )?(?:the one before(?: that)?|the (?:one|thing) before (?:that|it)|one more(?: back)?|another one)(?: too| as well)?|again|once more|one more time|keep going)$/i;
const OFF = /^(?:(?:no|oh no|oops|wait|sorry)[ ,]+)?(?:(?:delete|remove|drop|scrap|cross) (?:it|that|them|those)(?: off)?|(?:take|get|cross) (?:it|that|them|those) (?:off|out|away)(?: (?:the list|there))?)(?: again| please| then)*$/i;
const REDO = /^(?:(?:oh|hmm?|um|no|wait|actually|sorry)[ ,]+)*(?:redo(?: (?:that|it|this|the last one|that last one))?|(?:put|bring|get) (?:it|that|them|(?:that|the) (?:last )?(?:one|change)) back(?: in| on| there| again| after all)*|undo (?:the|that) undo|(?:no[ ,]+)?do (?:it|that) again|(?:no[ ,]+)?i (?:did )?want(?:ed)? (?:it|that)(?: after all)?)$/i;
const THERE = /^undo (?:(?:that|it|this|the last (?:thing|change|edit|step)|what i (?:just )?(?:did|typed|wrote)|my (?:last )?(?:change|edit|typing))? ?)?(?:in|on) (?:the |my |this )?(.{2,40})$/i;
const TYPING = /^undo (?:my (?:last )?(?:typing|sentence|words?|paragraph)|what i (?:just )?(?:typed|wrote))$/i;

/** @returns { kind: 'that' | 'off' | 'back' | 'mine' | 'more' | 'redo' | 'there' | 'n' | 'n?', n, place } or null */
function wish(text) {
  const t = plain(text);
  if (!t || t.length > 90) return null;
  if (THAT.test(t)) return { kind: 'that', n: 1 };
  if (MINE.test(t)) return { kind: 'mine', n: 1 };
  if (BACK.test(t)) return { kind: 'back', n: 1 };
  if (OFF.test(t)) return { kind: 'off', n: 1 };
  if (MORE.test(t)) return { kind: 'more', n: 1 };
  if (REDO.test(t)) return { kind: 'redo', n: 1 };
  if (TYPING.test(t)) return { kind: 'there', place: '' };
  const there = THERE.exec(t);
  if (there) return { kind: 'there', place: there[1] };
  const both = /^(?:undo|take back) (both|(?:the )?last (?:couple|few))(?: of (?:them|those|these))?(?: things)?$/i.exec(t);
  if (both) return { kind: 'n', n: /few/i.test(both[1]) ? 3 : 2 };
  const n = several(text) || several(t);
  if (n?.act === 'last' && n.n > 0) return { kind: 'n', n: n.n, sure: n.sure, loose: n.loose };
  const bare = /^undo (?:the )?last (\w+)$/i.exec(t);
  return bare && ONES[bare[1].toLowerCase()] > 1 ? { kind: 'n', n: ONES[bare[1].toLowerCase()], loose: true } : null;
}

/** The deeds, newest first. */
class Last {
  /**
   * @param deps { now, request() the number of the request that is being answered, others() → more entries, kept elsewhere }
   * An entry: { at, request, label: "take milk off your shopping list", back() → what he says, again() likewise or null, adds: it put something on a list,
   *   only: what to say when there is nothing in it to take back, keys: it was done in the program in front, still: it is meant also after a question that has changed nothing, apart: it took away what the request before it had made, closed: nobody can take it back }
   */
  constructor({ now = Date.now, request = () => 0, others = () => [] } = {}) {
    Object.assign(this, { now, request, others, own: [], undone: null });
  }
  push(e) {
    this.own.unshift({ at: this.now(), request: this.request(), ...e });
    this.own.length = Math.min(this.own.length, MOST);
    if (!e.quiet) this.undone = null;
    return this.own[0];
  }
  all(ms = OWN_MS) {
    const now = this.now();
    this.own = this.own.filter((e) => now - e.at < OWN_MS && !e.gone);
    return [...this.own, ...this.others()].filter((e) => now - e.at < ms).sort((a, b) => b.at - a.at);
  }
  /** How many requests lie between the entry, or the last thing taken back, and this one. */
  since(e) {
    return this.request() - Math.max(e.request ?? 0, this.undone?.request ?? 0);
  }
}

/** "“Send the mail to Tom” is out, and can’t be taken back." */
function cannot(list) {
  const name = (e) => e.label.replace(/^take back /, ''), sent = list.filter((e) => /\b(?:send|sent|mail|post|reply|forward|order|buy|pay|book)\b/i.test(e.label)), rest = list.filter((e) => !sent.includes(e));
  const say = (l, how) => l.length && `${l.map(name).join(' and ')} ${l.length > 1 ? 'are' : 'is'} ${how}.`;
  return [say(sent, 'done, and what has gone out can’t be taken back'), say(rest, 'done, and I can’t take that back')].filter(Boolean).join(' ');
}

/**
 * What is to be done about a sentence.
 * @param s { typedAt: when they last used the keyboard or the mouse, writing: whether the program in front is one to write in }
 * @returns { back: [entries], ask: 'which' | 'sure' | '' } | { tell } | { again: entry } | { there: place } | null: it is not his
 */
function decide(want, last, { typedAt = 0, writing = false } = {}) {
  if (!want) return null;
  const now = last.now(), chain = last.undone && last.request() - last.undone.request <= 1;
  if (want.kind === 'there') return { there: want.place };
  // Straight after an undo, "put it back" is about that.
  const wrote = last.undone && writing && typedAt > last.undone.at + 1500; // since then they have worked in the program in front themselves
  if (want.kind === 'redo' || (want.kind === 'back' && chain)) {
    if (!last.undone || wrote || now - last.undone.at > LATELY_MS) return null; // ctrl+y, for what ctrl+z took back there
    return last.undone.entry.again ? { again: last.undone.entry } : { tell: 'I can’t do that again by myself. Just ask me for it once more.' };
  }
  if (want.kind === 'more' && !chain) return null;
  // "Delete it", said of the eggs that were put on the list a moment ago, is not about the whole list.
  if (want.kind === 'off') {
    const [e] = last.all(SOON_MS);
    return e?.adds && !chain && last.since(e) <= 2 && !(writing && typedAt > e.at + 1500) ? { back: [e], ask: '' } : null;
  }
  const all = last.all(want.kind === 'mine' || want.sure ? OWN_MS : LATELY_MS).filter((e) => !(e.closed && e.quiet)), [top] = all; // a job that has changed nothing hides nothing
  // All of his is taken back, and what they wrote themselves is not to go next.
  if (!top && chain && !(writing && typedAt > last.undone.at + 1500)) return { tell: 'There’s nothing before that, from me.' };
  if (!top || top.keys) return null;
  if (top.closed && !(want.kind === 'n' || (chain && !last.undone.entry.keys))) return null;
  const near = last.since(top) <= 1 || !!top.still, typed = writing && typedAt > (last.undone?.at > top.at ? last.undone.at : top.at) + 1500 && now - top.at > TYPED_MS, own = want.kind === 'mine' || want.sure;
  if (top.only) return near && !typed ? { tell: top.only, top } : null;
  if (top.closed && want.kind !== 'n') return near && !typed ? { tell: `${cannot([top])}${last.all().length > 1 ? '' : ' There’s nothing before that, from me.'}`, top } : null;
  if (want.kind === 'n') {
    // What cannot be taken back is one of those things as well: it is told, and the others go back all the same.
    const back = [], stays = [];
    let cut = false;
    for (const e of all) {
      if (back.length + stays.length === want.n) break;
      if (e.keys) { cut = true; break; }
      if (e.closed) stays.push(e);
      else if (!e.only) back.push(e);
    }
    if (!back.length && !stays.length) return null;
    if (typed && !own && back.length) return near ? { back, stays, cut, n: want.n, ask: 'which' } : null;
    return { back, stays, cut, n: want.n, ask: back.some((e) => e.big) || !(near || own) ? 'sure' : '' };
  }
  if (want.kind === 'back' && !near) return null;
  // What one sentence of theirs has done is one thing: "add milk and set a timer". Never a thing and the taking away of it.
  const back = [top];
  if (!top.apart) for (const e of all.slice(1)) {
    if (e.request === undefined || e.request !== top.request || e.keys || e.closed) break;
    if (!e.only) back.push(e);
  }
  if (own) return { back, ask: now - top.at > LATELY_MS ? 'sure' : '' };
  if (typed) return near || now - top.at < SOON_MS ? { back, ask: 'which' } : null;
  if (top.job && now - top.at > 60e3) return { back, ask: 'sure' }; // files may have been used since
  return { back, ask: near ? '' : writing && now - top.at > SOON_MS ? 'which' : 'sure' };
}

module.exports = { Last, wish, decide, cannot, LATELY_MS };
