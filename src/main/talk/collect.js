'use strict';
// "Don't do anything until I say go": from then on he only takes down what they ask for, one wish after the other, and does all of
// it in that order on their word. He used to start on the first one at once. Joined to the conversation in ../parts/collect.js.
const { straight } = require('../language');

const IDLE_MS = 20 * 60e3, MOST = 20;
const WORD = "[\"“']?(go|now|start|so|okay|ok|ready|do it|i(?:'m| am) (?:ready|done|finished)|done|that(?:'s| is) (?:it|all))[\"”']?";
const SAY = `(?:until|till|til|before|unless) (?:i (?:say|tell you|give you|shout|have said)(?: you)?(?: (?:to|the))?(?: ${WORD}(?: ahead| word| signal)?| word)?|i(?:'m| am| have|'ve) (?:done|finished|ready|finished talking|said everything))`;
const WAIT = `(?:(?:please )?(?:don't|do not|never) (?:do|start|run|touch|begin|act on|carry out)(?: (?:anything|any|any of (?:it|this|that|them|these)|it|them|a thing|on anything|with anything))?(?: yet| just yet)?|(?:please )?(?:just )?(?:wait|hold on|hold off|hold it|hang on)(?: with (?:it|that|everything|them|this))?)`;
const START = new RegExp(`^(?:(.*?\\S)(?:[\\s]*[,.;:][\\s,]*|(?= (?:but|and) )[\\s]+))?(?:(?:but|and|okay|ok|so|now|bob)[\\s,]+)*${WAIT},? ${SAY}(?:[\\s,.:;]+(.+))?$`, 'i');
const LISTEN = /^(?:i(?:'ll| will| am going to|'m going to)|let me) (?:give|tell|list) you (?:a few|several|some|a couple of|\w+) (?:things|jobs|tasks|orders|commands|wishes)[\s,.;]+(?:and )?(?:then )?(?:do|start|run) (?:them|it)(?: all)? (?:when|once|after) i (?:say|tell you)(?: (go|now|so|start|ready))?$/i;
const GO = /^(?:(?:okay|ok|alright|all right|right|now|and|so|bob|yes|yep|good)[\s,.!]+)*(?:go(?: ahead| for it| on then)?|start(?: now| them| it)?|do (?:it|them|that|it all|them all|all of (?:it|them|that))(?: now)?|now|i(?:'m| am) (?:done|ready|finished)|that(?:'s| is) (?:it|all|everything)|run (?:it|them)(?: all)?|begin|off you go|fire away|carry on)(?:[\s,]+(?:then|please|now|bob))*$/i;
const OUT = /^(?:(?:no|oh|wait|actually|sorry|hm+|and|but)[\s,.]+)*(?:(?:leave|take|cross) (?:that|this|it|the last)(?: one| bit)? (?:out|off|away)|(?:skip|drop|scratch|strike|forget|cancel|remove|lose|undo|delete|not) (?:that|this|the last|it)(?: last)?(?: one| bit)?|not that(?: one)?|never ?mind (?:that|that one|the last one))(?: again| after all| please| then)*$/i;
const OUT_ONE = /^(?:(?:no|oh|wait|actually|sorry|hm+|and|but)[\s,.]+)*(?:(?:leave|take|cross) (?:the |my )?(.+?) (?:out|off)|(?:skip|drop|scratch|strike|forget|cancel|remove|lose) (?:about )?(?:the |my )?(.+?))(?: again| after all| please| then)*$/i;
const END = /^(?:(?:no|oh|actually|okay|ok)[\s,.]+)*(?:never ?mind|forget (?:it|them|all of (?:it|them|that)|everything|the whole (?:thing|lot))|cancel (?:everything|all of (?:it|them|that)|them all|it all)|(?:don't|do not) do (?:any of (?:it|them|that)|anything)(?: after all)?|stop|drop (?:it|them) all|scrap (?:it|them|that|all of it))(?: then| please| after all)*$/i;
const READ = /^(?:what (?:have you got|do you have|is on it|'s on it|is there|did i say|have i said|are (?:they|you holding))(?: so far| now| down)?|what(?:'s| is) (?:on the list|on it|next|so far|noted|collected)(?: so far)?|read (?:it|them|that)(?: all)?(?: back)?(?: to me)?|so far\??|list them)$/i;
/** The waiting is a sentence of its own, and no part of what is to be written or told. */
const OWN = /[.;!?] +(?:(?:but|and|please|okay|ok|so|now|bob)[\s,]+)*(?:don't|do not|never|wait|hold|hang|just wait)\b[^.;!?]*$/i;
/** "I'm going to tell you a few things": what comes, and no wish yet. */
const TELLS = /^(?:(?:okay|ok|so|right|now|and|bob|listen|hey)[\s,]+)*(?:(?:i(?:'ll| will| am going to|'m going to| am gonna|'m gonna| want to| need to| have to)|let me|i'm about to) (?:just |quickly )?(?:give|tell|list|say|dictate|read|go through|run through)|i(?:'ve| have)(?: got)?|there(?:'s| is| are)|here (?:come|are)|(?:this|that|it)(?:'s| is| will be| might be| may be)|(?:i|we) have) (?:you )?(?:a (?:few|couple|bunch|lot|long list|list|whole list)(?: of)?|several|some|many|lots of|\w+|what i (?:want|need))(?: (?:things|jobs|tasks|orders|commands|wishes|steps|points|it|stuff|list|long|one))?(?: (?:for you|to do|to tell you|now|in a row|at once|in one go))*$/i;
const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
const short = (s) => s.replace(/^(?:(?:and|also|then|first|next|after that|please|lastly|finally|second|third)[\s,]+)+/i, '').replace(/[.!?\s]+$/, '');
const quoted = (all) => all.map((s, i) => `${i + 1}. ${short(s).replace(/^./, (c) => c.toUpperCase())}.`).join(' ');

class Collect {
  constructor({ now = Date.now, asks = () => false } = {}) {
    Object.assign(this, { now, asks, open: null });
  }
  /** Whether he is only taking down, so that nothing may be begun while they are still speaking. */
  get on() {
    if (this.open && this.now() - this.open.at > IDLE_MS) this.open = null;
    return !!this.open;
  }
  drop() { this.open = null; }

  /** @returns null when it is nothing for him, { answer } or { go: [the wishes, in order] } */
  hear(raw) {
    const text = straight(String(raw || '')).trim(), t = text.replace(/[.!?\s]+$/, '').replace(/[,\s]+(?:bob|please)$/i, '');
    const from = START.exec(t) || LISTEN.exec(t);
    if (from && !/^(?:the|a|an|my|when|if|why|how|remind|note|write|type|say|tell|text|message|search|google|what|who|don't|do not)\b(?!.*[.;:] )/i.test(from[1] && START.test(t) && !OWN.test(t) ? from[1] : '') &&
      !/^[^,.;]*\b(?:timer|stopwatch|countdown|pomodoro)\b[^,.;]*$/i.test(START.test(t) ? from[1] || '' : '')) { // "set up a timer but wait until I say go": that one can stand ready
      const listen = !START.test(t), word = listen ? from[1] : from[2], before = listen ? '' : from[1], after = listen ? '' : from[3];
      const held = this.on ? this.open.all : [];
      for (const s of [before, after]) if (s && words(s).length && !TELLS.test(s) && !/^(?:okay|ok|bob|hey|listen|right|so|now|and)[\s,]*$/i.test(s)) held.push(short(s));
      this.open = { all: held, at: this.now(), word: (word || 'go').toLowerCase() };
      return { answer: `Okay, I’ll wait until you say “${/^(?:now|start|ready|so|done)$/.test(this.open.word) && this.open.word !== 'so' ? this.open.word : 'go'}”.${held.length ? ` Noted so far: ${quoted(held)}` : ''}` };
    }
    if (!this.on) return null;
    const { all } = this.open;
    this.open.at = this.now();
    if (GO.test(t) || t.toLowerCase() === this.open.word) return (this.open = null), all.length ? { go: all } : { answer: 'There was nothing to do yet.' };
    if (OUT.test(t)) return all.length ? { answer: `Left out: ${short(all.pop())}.` } : { answer: 'There is nothing noted yet.' };
    if (END.test(t)) return (this.open = null), { answer: all.length ? 'Okay, I’ll do none of it.' : 'Okay.' };
    if (READ.test(t)) return { answer: all.length ? quoted(all) : 'Nothing so far.' };
    const one = OUT_ONE.exec(t), want = one && words(one[1] || one[2]), at = want?.length ? all.findLastIndex((s) => want.every((w) => words(s).includes(w))) : -1;
    if (at >= 0) return { answer: `Left out: ${short(all.splice(at, 1)[0])}.` };
    if (this.asks(text)) return null; // a question needs no waiting
    if (words(t).length < 2 && !/\s/.test(t)) return null;
    const own = / (?:no|oh no|wait|actually)[\s,]+(?:leave|take|skip|scratch|forget|not) (?:that|this|it)(?: one)?(?: out| off)?$/i.exec(t); // thought better of in the same breath
    if (own) return { answer: 'Okay, not that one.' };
    if (all.length >= MOST) return { answer: 'That is as much as I can hold at once. Say “go”, and I’ll start.' };
    all.push(short(text));
    return { answer: 'Noted.' };
  }
}

module.exports = { Collect };
