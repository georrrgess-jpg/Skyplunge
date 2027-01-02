'use strict';
// "Wrong one", "that's not what I meant", "I didn't ask for that", "I meant Word": said right after something
// he did on the spot, or an answer. What they say it should have been is done at once. When they only say that
// it was wrong, he tells what he had heard, as that is nearly always where it went wrong, and asks one question.
// What a whole job got wrong goes to the model, which can see it. See Session.submit().
const { limits } = require('../mended');
const { objection } = require('../learned/phrases');
const { amended, straight } = require('../language');
const { inPlace } = require('./changed');
const { swap, instead } = require('./swap');
const { spanIn } = require('../tasks/when');
const { keyFor } = require('../browsers');
const { ordered } = require('../hand/words');

/** "Buy bread, not milk": bread is what stands on the list. */
const bought = (s) => s.replace(/^(?:buy|get|grab|add|put|take) (?=\S)/i, '');

const FRESH_MS = 2 * 60e3; // so long "wrong one" is about what he has just done
const NO_MS = 20e3; // and a bare "no"
const INSTEAD = /^(?:no+[\s,.]+)?(?:i (?:said|meant)[\s,]+)?not (?:the |my )?([\p{L}\d][\p{L}\d' ]{1,29}?)[\s,.]*[,.](?: but| i (?:said|meant)| it'?s)*(?: the| my)? ([\p{L}\d][^,.]{1,40})$/iu;
const SURE = /^(?:are you (?:really |quite |absolutely |very )?(?:sure|certain)(?: about (?:that|this|it))?|(?:is )?(?:that|it) (?:really )?(?:right|correct|true)|sure|really)$/i; // after an exact answer
const REPLY_MS = 90e3;
const AIM = /^(to|for|in|from|at|with|near|by) \S/i;

const LINE = /^(?:add|put) ((?:(?! and |,).)+) (?:to|on) (?:my|the) .*\blist$/i;
const ABOUT = /^(?:please )?remind me (?:(?!to\b).*? )?to (?!(?:in|at|on|by) )((?:(?! (?:and|at|on|in|by|tomorrow|tonight|today|every|next)(?: |$)).)+)(?: (?:tomorrow|tonight|today))?$/i; // the words of it, without the day
const DATE = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|today|tomorrow|tonight|noon|midnight)\b/i;

const START = /^(?:(?:no+|nope|nah|hey|oh|oops|whoops|ugh|bob|but|sorry|wait|hang on|um+|uh+)[\s,.!]+)*/i;
const flat = (text) => straight(text).replace(/[.!?…\s]+$/, '').replace(START, '').trim();
// Not wanted at all, so he offers to take it back.
const UNASKED = /^(?:i (?:didn'?t|did not|never) (?:ask|want|say|tell|mean)(?: you)?(?: (?:for|to do|to))?(?: (?:that|this|it|any of that))?|(?:i )?(?:don'?t|do not|didn'?t) want (?:this|that|it)(?: (?:one|any ?more|at all))?|who (?:asked|told) you to(?: do (?:that|it|this))?|(?:actually |please )*(?:don'?t|do not)(?: do (?:that|it|this))?|why (?:did|would|have) you (?:do|done|open(?:ed)?|close[d]?|play(?:ed)?|start(?:ed)?)(?: (?:that|this|it))?(?: for)?|what (?:did you do that|was that) for|what have you done)$/i;
const MISHEARD = /^(?:you (?:misheard|heard (?:me|that|it) wrong|didn'?t hear (?:me|that) (?:right|properly|correctly)|got (?:me|that|it) wrong)(?: me)?|not like (?:that|this)|(?:completely |totally )?(?:wrong|incorrect)(?: again)?|not (?:right|correct)|(?:i )?(?:don'?t think (?:that'?s|that is|it'?s) (?:right|correct|what i (?:said|meant|asked(?: for)?))))$/i;
const FAILED = /^(?:(?:it|that|this) (?:didn'?t|did not|doesn'?t|does not|hasn'?t|has not) (?:work|open|do anything|happen|start|help|change anything)(?:ed)?|(?:it|that)(?:'s| is) (?:still )?not (?:working|opening|open|happening|doing anything|there)|nothing(?:'s| has)? (?:happened|happens|changed|opened|is happening|came up)|nothing|i (?:don'?t|can'?t) see (?:it|anything)(?: happening)?|try (?:it |that )?(?:again|once more|another way)|that failed)$/i;
const NEVER_MIND = /^(?:nothing|never ?mind|forget it|leave it|it'?s (?:fine|ok|okay|all right|alright)|(?:that'?s |all )?(?:fine|okay|ok|good)|it doesn'?t matter|doesn'?t matter|no|nope|skip it)$/i;
/** "Spotify, not Shopify", "Word instead", "the Word one" to what is meant. */
const only = (s) => straight(s).replace(/^(?:(?:i )?(?:said|meant|mean|want(?:ed)?|asked for)|it should(?:'ve| have)? (?:been|be)|it'?s|make it|with|the word)\s+/i, '').replace(/[\s,]+(?:and )?not (?:the )?[\w' ]{1,30}$/i, '').replace(/ instead$/i, '').replace(/[.!?\s]+$/, '').trim();

/** What takes a step back, as a request of its own and as a question, or null when nothing plain does. */
function reverse(step) {
  const ask = (request, question = request) => ({ request, question: `Should I ${question}?` });
  if (!step) return null;
  if (step.kind === 'open' && step.app && !/^ms-settings:/.test(step.app.cmd?.[1] || '')) return ask(`close ${step.app.name}`, `close it again`);
  if (step.kind === 'open' && /^https?:/.test(step.target || '') && !keyFor(step.app?.name || '')) return ask('close this tab', 'close that page again');
  if (step.combo === 'ctrl+t') return ask('close this tab', 'close it again');
  if (step.combo === 'ctrl+w' || (step.kind === 'tab' && step.act === 'close')) return ask('reopen the closed tab', 'bring the tab back');
  if (step.combo === 'volumeup') return ask('turn the volume down', 'turn it back down');
  if (step.combo === 'volumedown') return ask('turn the volume up', 'turn it back up');
  if (step.combo === 'volumemute') return /mute/i.test(step.note) && !/unmute|back on/i.test(step.note) ? ask('unmute', 'turn the sound back on') : ask('mute', 'mute it again');
  if (step.kind === 'window' && step.how === 'minimize') return ask('bring it back');
  return null;
}

/**
 * Whether they had named the very thing that he opened. Then "I meant Word" is a slip of the tongue or of his ears, and no
 * lesson: "open Notepad" goes on opening Notepad, and "turn it up" goes on turning it up.
 */
const bare = (s) => String(s || '').toLowerCase().replace(/^(?:opened |went to )?(?:microsoft |google |adobe )?/, '').replace(/[^\p{L}\d]/gu, '');
const named = ({ step, text, notes }) => ['open', 'tab'].includes(step?.kind) && bare(text).includes(bare(step.app?.name || step.title || step.query || notes.at(-1)));

class Wrong {
  constructor(talk) {
    this.talk = talk;
    this.did = null; // { how: 'instant' | 'said' | 'chat', text, notes, step, spoken, at, request }
    this.open = null; // he has asked what it should have been: { did, at }
  }

  /** Something was done or answered without the agent. @param did { how, text, notes, step } */
  after(did) {
    this.did = { ...did, at: Date.now(), request: this.talk.request };
  }

  forget() {
    this.did = this.open = null;
  }

  /** A reminder or a line on a list, made just before, gets the words that they say it should have had. @returns the request, or '' */
  renamed(did, better) {
    const was = LINE.exec(straight(did.text)), is = was && LINE.exec(better), about = !was && ABOUT.exec(straight(did.text).replace(/[.!?\s]+$/, '')), now = about && ABOUT.exec(better);
    // "Set a timer for 5 hours", "I meant minutes, not hours"
    const long = /\btimer\b/i.test(did.text) && spanIn(better), before = long && spanIn(straight(did.text));
    const way = before && long.ms !== before.ms ? `make it ${long.said}` : is ? `change ${was[1]} to ${ordered(was[1]) ? is[1] : bought(is[1])}` : now && now[1].toLowerCase() !== about[1].toLowerCase() ? `rename it to ${now[1]}` : '';
    return way && this.talk.knows(way) ? way : '';
  }

  /** The first way to do what they now say that somebody here understands. */
  way(did, to) {
    const { talk } = this, t = only(to);
    this.slip = false;
    if (!t) return '';
    const known = (s) => talk.knows(s);
    // The model has answered, and hears what came before: words patched into the first question were "what should I give my she has that already".
    if (did.how === 'chat' && !did.exact) return known(t) && !limits(to) ? t : '';
    const heard = straight(did.text).replace(/[.!?\s]+$/, '');
    // A reminder that is there is changed. What it was about need not stand at the end, so there "almond milk" only gives way to "oat milk".
    const last = (s) => s.split(' ').at(-1).toLowerCase();
    // A whole sentence is a new try, and no other name for what is there.
    const tries = [t, ...(did.how === 'said' ? t.split(' ').length > 7 ? [] : [`make it ${t}`, inPlace(heard, t), last(heard) === last(t) && amended(heard, t)[0]] : [inPlace(heard, t), ...amended(heard, t)])].filter(Boolean);
    // "Search Amazon for blue shoes", "I meant red shoes", or only "no, red ones": what was looked for gives way, and the rest stays. See ./swap.js.
    const { query } = did.step || {}, at = query ? heard.toLowerCase().indexOf(query.toLowerCase()) : -1, slips = [], aim = AIM.exec(t)?.[1];
    const bare = (x) => x.replace(/^(?:the|my) /i, ''), trip = /^((?:.* )?directions (?:from .+ )?to )(?:the |my )?\S.*$/i.exec(heard);
    if (at >= 0) {
      const better = swap(query, t), all = (x) => `${heard.slice(0, at)}${x}${heard.slice(at + query.length)}`;
      if (better === null) return ''; // which of the words was wrong takes more than a rule, and searching for the one word alone is no use to anybody
      slips.push(...(better ? [all(better)] : []), all(t.replace(/\bones?$/i, query.split(' ').at(-1))));
    } else if (did.how === 'instant' && trip && (!aim || /^to$/i.test(aim))) slips.push(trip[1] + t.replace(/^to /i, ''), trip[1] + bare(t.replace(/^to /i, '')));
    else if (did.how === 'instant' && aim && new RegExp(` ${aim} `, 'i').test(heard)) slips.push(swap(heard, t));
    // What plays or stands on a list since a moment ago: another song instead, and the same line with other words.
    if (did.how === 'said' && /^(?:play|put on) /i.test(heard)) slips.push(aim ? swap(heard, t) : `play ${t}`);
    const line = did.how === 'said' && LINE.exec(heard);
    if (line && t.split(' ').length < 6) slips.push(`change ${line[1]} to ${bought(t)}`);
    // "Remind me to call Lisa", and then "no, call Laura" or "no, Laura".
    const about = did.how === 'said' && ABOUT.exec(heard)?.[1], name = about && about.includes(' ') && t.split(' ').length < 7
      && (about.split(' ')[0].toLowerCase() === t.split(' ')[0].toLowerCase() && t.includes(' ') ? t : /^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)?$/u.test(t) && !DATE.test(t) && swap(about, t));
    if (name) tries.unshift(`rename it to ${name}`);
    if (/^(?:open|close|play|set|turn|mute|pause|stop|go to|remind me)\b/i.test(t)) tries.splice(1, 0, ...slips); // "no, open Word" is another wish
    else tries.unshift(...slips), line || /^(?:play|put on) /i.test(heard) ? tries.splice(tries.indexOf(t), 1) : 0; // "no, Clocks" is a song here, and not the clocks for the screen
    // "Open notepad", "I meant Word": one word may stand for all that he had taken for the name.
    if (did.step?.kind === 'open' && !/^(?:the|a|an|my) /i.test(t)) tries.push(`open ${t}`);
    const way = tries.find((s) => s && s.toLowerCase() !== heard.toLowerCase() && known(s)) || '';
    this.slip = way !== t && slips.includes(way);
    return way;
  }

  /** What he had heard and made of it, in one sentence. */
  tale(did) {
    const { talk } = this, heard = `${did.spoken ? 'I heard' : 'You wrote'} “${straight(did.text).replace(/[.\s]+$/, '').slice(0, 90)}”`;
    if (did.how !== 'instant' || !did.notes?.length) return `${heard}.`;
    const what = talk.phrase(did.notes).replace(/[.\s]+$/, '');
    return /^(?:Volume|Brightness|Next|Previous|New|Back)\b/.test(what) ? `${heard}: ${what.charAt(0).toLowerCase()}${what.slice(1)}.` : `${heard} and ${what.charAt(0).toLowerCase()}${what.slice(1)}.`;
  }

  /** A sum or a date is not a matter of opinion, so what he heard is what may be wrong. */
  exactly({ exact, sum }) {
    return `${sum ? 'I worked it out on this PC' : 'That is what this PC says'}: ${exact.replace(/[.\s]+$/, '').replace(/^It’s\b/, 'it’s')}.`;
  }

  /** @param kind 'ask' when anything may follow, 'say' for a yes or no that Session keeps as an offer */
  say(text, line, kind) {
    const { talk } = this; // no request of its own, or "it" would no longer be what they have just made
    talk.emit('asked', text);
    talk.lastTalk = Date.now();
    talk.told(text, line);
    talk.asked = kind === 'ask';
    talk.emit('caption', { kind, text: line });
    talk.setState('ready');
    return { over: true };
  }

  /**
   * @returns null when it has nothing to do with this, { text } to go on with that request instead, or { over: true } when it is answered
   */
  hear(text, { spoken = false } = {}) {
    const { talk } = this, { agent } = talk, now = Date.now(), { open, did } = this;
    this.open = null;
    const t = flat(text);
    if (open && talk.asked && now - open.at < REPLY_MS && !agent.running) {
      if (NEVER_MIND.test(t || straight(text).replace(/[.!?\s]+$/, ''))) {
        talk.asked = false;
        return this.say(text, 'Okay, I’ll leave it.', 'done');
      }
      talk.asked = false; // while the others are asked whether they understand it
      const way = this.way(open.did, objection(text)?.to || t);
      agent.note(`Bob had heard “${open.did.text.slice(0, 160)}”${open.did.notes?.length ? ` and did this on the spot: ${open.did.notes.join('; ')}` : ''}. They said that this was wrong; what follows is what they want instead`);
      if (way) return { text: way };
      talk.asked = true;
      return null; // the model, with that note
    }
    if (!did || agent.running || talk.asked || talk.jobs.paused || did.request !== talk.request || now - did.at > FRESH_MS) return null;
    const no = !t && /^\W*no+\W*$/i.test(text.replace(/(?:no+|bob)[\s,.!]+(?=no)/gi, '')); // nothing but "no"
    if (no && now - did.at > NO_MS) return null;
    if (did.exact && SURE.test(t)) return this.say(text, `Yes. ${this.exactly(did)}`, 'say');
    // "Not YouTube, Spotify"
    const [, not, but] = (did.how === 'instant' && INSTEAD.exec(straight(text).replace(/[.!?\s]+$/, ''))) || [], where = not ? straight(did.text).toLowerCase().indexOf(not.toLowerCase()) : -1;
    if (where >= 0) {
      const heard = straight(did.text).replace(/[.!?\s]+$/, ''), way = `${heard.slice(0, where)}${but}${heard.slice(where + not.length)}`;
      if (talk.knows(way)) return { text: way };
    }
    // "Text Tom, not Anna" is to be done, and no other word in what was written down.
    const order = !/^\W*(?:no\W+)?i (?:said|meant)\b/i.test(text) && t.split(',').some((p) => ordered(bought(p.trim())));
    const other = did.how === 'said' && !order && instead(did.text, text), told = other && this.renamed(did, other);
    if (told) return { text: told };
    // "Make that oat milk instead"
    const swapped = did.how === 'said' && LINE.test(did.text) && /^make (?:that|it) (.{2,40}?) instead$/i.exec(t), line = swapped && this.way(did, swapped[1]);
    if (line) return { text: line };
    // "No, 40" is too short for a sentence, and plain here.
    const about = objection(text) || (/^\W*no+[\s,.!]+\S/i.test(text) && t.length <= 2 ? { to: t } : null), unasked = UNASKED.test(t), misheard = MISHEARD.test(t);
    if (FAILED.test(t) && did.how === 'instant') {
      agent.note(`Just before, Bob did this on the spot: ${did.notes.join('; ')}, for “${did.text.slice(0, 160)}”. They say that it did not work. Look at the screen first, then get it done another way`);
      return null;
    }
    if (about?.undo || !(about || unasked || misheard)) return null;
    // "No, I meant a timer": whoever made the stopwatch takes it away again as well.
    if (did.how === 'said' && about && !about.bare && talk.knows(text)) return null;
    if (about && !about.bare && !unasked) {
      const way = this.way(did, about.to);
      // One word of a search put right is a slip of that moment, and no lesson.
      if (way) return { text: way, teaches: !this.slip && (did.how !== 'instant' || (['open', 'tab'].includes(did.step?.kind) && !named(did))) };
      if (did.how === 'instant') agent.note(`Bob had heard “${did.text.slice(0, 160)}” and did this on the spot: ${did.notes.join('; ')}. They say that it was wrong`);
      return null;
    }
    if (did.how === 'chat' && !did.exact) return { answer: true };
    if (did.exact) {
      this.open = { did, at: now };
      return this.say(text, `${this.tale(did).slice(0, -1)}. ${this.exactly(did)} What did you mean?`, 'ask');
    }
    const back = unasked && (reverse(did.step) || (did.how === 'said' && talk.knows('undo that') && { request: 'undo that', question: 'Should I take it back?' }));
    if (back && talk.knows(back.request)) {
      agent.offered = { question: back.question, request: back.request, at: now };
      return this.say(text, `${this.tale(did)} ${back.question}`, 'say');
    }
    this.open = { did, at: now };
    return this.say(text, `${this.tale(did)} ${did.how === 'instant' ? 'What did you mean?' : 'What should be different?'}`, 'ask');
  }
}

module.exports = { Wrong, reverse, only };
