'use strict';
// "Take a note." "Search." "Write an email.": a wish with nothing in it. A look at the screen cannot tell what is
// missing, and a guess has to be taken back, so he asks the one question at once, and what they say then is put
// where it belongs. Reminders, alarms and timers ask by themselves.
const { straight, tidy } = require('../language');
const { flat } = require('./around');
const { place, OWN, somewhere } = require('../phrases');
const { stillThere } = require('./search');

const REPLY_MS = 60e3, TALKING_MS = 45e3;
const plain = (t) => t.replace(/^(?:(?:it(?:'s| is)|for|that|about|called|say(?:ing)?|just|maybe|the one)\s+)+(?=\S)/i, '');
const WANT = "(?:(?:i (?:need|want|have|'?d like) to|let'?s|(?:can|could|will|would) you(?: please)?) )?";
const BARE = [
  [`(?:search|google)(?: (?:for )?something| (?:on )?(?:the web|the internet|online|google))?|look something up(?: for me)?|do a (?:quick )?(?:google |web )?search`, 'What should I search for?', (t, asked) => `${/google|web|online|internet/i.test(asked) ? 'google' : 'search for'} ${plain(t)}`],
  ['(?:open|launch)(?: something| an? (?:app|program|website|page|file|folder|document))?', 'What should I open?', (t) => `open ${plain(t)}`],
  ['(?:take|make|create)(?: me)? a (?:quick |new )?note|new note|(?:write|note|jot) something down', 'What should I write down?', (t) => `make a sticky note that says ${plain(t)}`],
  ['(?:write|send|draft|compose)(?: me)? (?:an?|a new|another) (?:new )?(?:e-?mail|mail)|new e-?mail to (?:someone|somebody)', 'Who is it for, and what should it say?', (t) => `write an email: ${t}`],
  ['(?:write|draft|compose)(?: me)? a (?:new )?letter', 'Who is it for, and what is it about?', (t) => `write a letter: ${t}`],
  ['(?:write|send)(?: me)? a (?:new )?message', 'To whom, in which program, and what should it say?', (t) => `send a message: ${t}`],
  ['find (?:me )?(?:something|a (?:file|document))|(?:help me|can you help me) find (?:something|a (?:file|document))|i(?:\'?m| am) looking for (?:something|a (?:file|document))', 'What is it called, or what is in it?', (t) => `find the file ${plain(t)}`],
].map(([re, question, whole]) => ({ re: new RegExp(`^${WANT}(?:${re})$`, 'i'), question, whole }));
// These go on with something else, not with an answer.
const NOTHING = /^(?:never ?mind|nothing|forget it|leave it|no|nope|cancel|doesn'?t matter|it doesn'?t matter|not now)$/i;
const NEW = /^(?:what|who|where|when|why|how|is|are|do|does|did|can|could|will|open|close|set|play|turn|remind|show|stop|mute)\b/i;

class Missing {
  constructor(talk) {
    this.talk = talk;
    this.open = null; // { whole, asked, at }
  }

  /** The page moved or went away. Keep just the query while they name a site. */
  where(text, query) {
    const { talk } = this;
    talk.last = null;
    this.open = {
      asked: text, at: Date.now(),
      whole: (answer) => {
        const site = place(tidy(answer).replace(/^(?:on|in|using) /i, ''));
        return site ? `search ${site} for ${query}` : `search for ${query} in ${answer}`;
      },
    };
    return talk.wrong.say(text, 'Which site should I search? Say its name, or say “cancel”.', 'ask');
  }

  /** @returns null when it has nothing to do with this, { text } to go on with that, or { over: true } when he has asked or answered */
  hear(text, { spoken = false } = {}) {
    const { talk, open } = this, now = Date.now(), t = straight(text).replace(/[.!?…\s]+$/, '').trim();
    this.open = null;
    if (talk.agent.running) return null;
    if (open && talk.asked && now - open.at < REPLY_MS) {
      talk.asked = false;
      if (waves(text)) return talk.wrong.say(text, 'Okay, I’ll leave it.', 'done');
      return !t || t.length > 300 || (NEW.test(t) && talk.knows(t)) ? null : { text: open.whole(t, open.asked) };
    }
    if (talk.asked || talk.jobs.paused || (spoken && now - (talk.lastTalk || 0) > TALKING_MS)) return null;
    const query = talk.last?.page && /^search (?:there |in there |on there )?for (.{1,100}?)(?: (?:there|in there|on there))?$/i.exec(tidy(text))?.[1];
    if (query && !OWN.test(query) && !/\b(?:and|then|when|if|instead|not)\b/i.test(query) && !somewhere(query, talk.env) &&
        (!talk.env.last() || !stillThere(talk.last, talk.env.front())) && !talk.knows(text)) return this.where(text, query);
    const bare = BARE.find(({ re }) => re.test(flat(text)));
    if (!bare || talk.knows(text)) return null; // "make a checklist" gets an empty one on the screen
    this.open = { whole: bare.whole, asked: text, at: now };
    return talk.wrong.say(text, bare.question, 'ask');
  }
}

/** "Nothing", "no", "not now" to a question of his */
const waves = (text) => [flat(text), straight(text).replace(/[.!?…\s]+$/, '').trim()].some((t) => NOTHING.test(t));

module.exports = { Missing, waves };
