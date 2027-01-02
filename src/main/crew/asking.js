'use strict';
// Questions of the jobs beside the one in front. There is one place for a question with its yes and no, and the job in front
// has it first. So while that goes on, a question of a helper is told in a line with two buttons, and answered whenever they
// like; once he is free it takes the usual place. It holds up only the job that asks. Something else that they say is no
// "no": then it is asked again a little later. And when nobody is there, nobody has refused: the job says what it needs.
// What several jobs want to know at the same time is one card and one interruption, and each can still have its own answer.
const { classifyAnswer } = require('../risk');
const { paying, excited } = require('../calm-yes');
const { meant } = require('./phrases');

const TIMES = {
  look: 150,
  gather: 600, // so long the first waits for those of the others that are about to come
  tell: 1500, // so long a question waits for the job in front to be over before it is told in between
  again: 20000, // and so long until it is asked once more when they had something else in mind
  plain: 60000, // for this long after it was told, a bare "yes" is for it
  remind: 5 * 60e3, // once more, should the first time have passed them by
  most: 45 * 60e3,
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quote = (s) => s.replace(/[“”]/g, '').trim();
const TO = /^(yes|yeah|yep|sure|ok|okay|go ahead|no|nope|don't|do not)[, ]+(?:please[, ]+)?(?:to|for|with|on|about|send|do) (?:the |that )?(.{2,50}?)(?: (?:job|task|one|question))?$/i;

const CARD = 4; // no more than this at once: nobody keeps more in mind
const NTH = ['first', 'second', 'third', 'fourth'], AND = ['', '', 'both', 'all three', 'all four'], NUMBER = ['', 'One', 'Two', 'Three', 'Four'];
const YES_TO = "yes|yeah|yep|sure|ok|okay|go ahead(?: with)?|do|allow|approve|only|just", NO_TO = "no|nope|not|don't(?: do)?|do not(?: do)?|skip|leave(?: out)?|without|refuse", KEEP = /^(?:(?:please )?(?:keep|don't touch|leave)) (.{2,40}?)(?: (?:alone|there|as (?:they|it) (?:are|is)|where (?:they|it) (?:are|is)))?$/i, TAKES = /\b(?:delete|remove|bin|discard|erase|replace|overwrite|empty|throw (?:out|away))\b/i;
// The noes come first: "do not" begins with "do".
const CLAUSE = new RegExp(`^(?:please )?(${NO_TO}|${YES_TO})(?: please)?,?(?: (?:to|for|on|with))? (.{2,60}?)(?: please)?$`, 'i'), ONLY = /^(?:only|just)$/i, NOT = new RegExp(`^(?:${NO_TO})$`, 'i');
const BARE = /^(?:yes|yeah|yep|sure|ok|okay|all ?right|please|go ahead)(?: please)?$/i, TURNED = /\b(?:not|never|no|don't|nothing|nobody|except|without|wait|later|unless|if)\b/i;
// What is to be done with "it" tells which of them is meant: "send it" is for the one that sends. The same goes for "just write
// the mail", which is no yes to sending it.
const DEED = /^(send|book|reserve|buy|order|pay|delete|remove|bin|move|copy|replace|overwrite|install|post|publish|submit|share|close|press|click|run|open|find|write|make|create|draft|prepare|tidy|sort|show|read|tell|look|search|check|compare|research|get|give|put|add|change|save|sign|cancel|join)\b(?: (?:it|them|that|this|those|these)(?: all)?(?: now)?$)?/i;

/**
 * What an answer says to each of several questions: "yes to both", "yes to the first, no to the second", "only the first",
 * "yes to the downloads". Nothing is taken for granted: what it does not speak of stays open.
 * @param list [{ job, question }] in the order in which they were asked
 * @param past those that were answered a moment ago: to name one of them again is no mistake
 * @returns Map of question to true or false, an empty one when it is about one of them and cannot be told which, or null
 */
function each(text, list, past = []) {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:hey |ok |okay )?bob\b[,!. ]*/i, '');
  if (/^(?:(?:yes|yeah|sure|ok|okay)[, ]+)?(?:to )?(?:both|all)(?: of (?:them|those|these)| (?:two|three|four))?$|^do (?:both|all)(?: of them)?$/i.test(t)) return new Map(list.map((q) => [q, true]));
  if (/^(?:no[, ]+)?(?:neither|none)(?: of (?:them|those|these))?$|^(?:no|not|skip) (?:to )?(?:both|all|either)(?: of them)?$/i.test(t)) return new Map(list.map((q) => [q, false]));
  const about = (words) => list.filter((q) => names(words, q));
  const out = new Map();
  let only = false, last = null, nay = false;
  const doing = (deed) => list.filter((q) => new RegExp(`\\b${deed[1]}`, 'i').test(q.question || '')), alone = DEED.exec(t);
  if (alone?.[0] === t && t !== alone[1] && doing(alone).length) last = true; // "send it", without a yes before it
  for (const said of t.split(/\s*(?:[,;]\s*(?:and |but )?|[.!]+\s+(?:and |but )?|\s(?:and|but)\s)\s*/i).filter(Boolean)) {
    const part = said.replace(/^(.{2,40}?) (yes|no)$/i, '$2 $1'); // "the photos yes, the mail no"
    if (/^(?:no|nope)$/i.test(part) && last === null) {
      nay = true;
      continue;
    }
    // "Send the mail", "don't delete the photos": in the words of the question itself.
    const own = /^(don't|do not|not|never)?\s*(.+)$/i.exec(part), does1 = DEED.exec(own[2]), one1 = does1 && does1[0] !== own[2] ? doing(does1).filter((q) => names(own[2].slice(does1[1].length), q)) : [];
    if (one1.length === 1) {
      last = !own[1];
      out.set(one1[0], last);
      continue;
    }
    const kept = KEEP.exec(part), safe = kept && about(kept[1]);
    if (safe?.length === 1 && TAKES.test(safe[0].question || '')) { // what they keep is not to be deleted
      out.set(safe[0], false);
      last = false;
      continue;
    }
    const m = CLAUSE.exec(part), yes = m ? !NOT.test(m[1]) : last, what = (m ? m[2] : part).replace(/^(?:the |that )/i, '').replace(/ (?:ones?|questions?|jobs?)$/i, '').toLowerCase();
    if (BARE.test(part) && last === null) {
      last = true;
      continue;
    }
    if (yes === null) { // "The mail." to the question which of them
      const one = !/\?\s*$/.test(String(text)) && about(part);
      if (one && !one.length && past.some((q) => names(part, q))) {
        last = true;
        continue;
      }
      if (one?.length !== 1) return null;
      if (nay) return new Map(); // "no, the mail": not that one, or that one and not the other?
      out.set(one[0], true);
      last = true;
      continue;
    }
    last = yes;
    only ||= !!m && ONLY.test(m[1]);
    if (TURNED.test(what)) return null; // whatever it says, it is no plain yes or no to one of them
    const deed = DEED.exec(what), does = deed && doing(deed);
    if (deed && deed[0] === what && what !== deed[1]) { // "it" is what the question does
      if (does.length !== 1 && !(does.length && /\b(?:them|those|these)\b/.test(what))) return yes ? new Map() : null;
      does.forEach((q) => out.set(q, yes));
      continue;
    }
    if (/^(?:it|that|this|them|one)$/.test(what)) return yes && part !== t ? new Map() : null;
    const rest = /^(?:rest|others?|other)$/.test(what), n = what === 'last' ? list.length - 1 : NTH.indexOf(what) >= 0 ? NTH.indexOf(what) : /^[1-4]$/.test(what) ? what - 1 : -1;
    const job = n < 0 && !rest ? meant(what, list.map((q) => q.job).filter(Boolean)) : null;
    const hit = rest ? list.filter((q) => !out.has(q)) : n >= 0 ? [list[n]].filter(Boolean) : list.filter((q) => job && q.job === job);
    if (!hit.length) return null;
    if (yes && deed && hit.some((q) => !does.includes(q))) return new Map();
    hit.forEach((q) => out.set(q, yes));
  }
  if (only) list.forEach((q) => out.has(q) || out.set(q, false));
  return out.size ? out : null;
}

const SMALL = /^(?:the|a|an|my|your|our|that|this|those|these|one|ones|to|of|for|from|with|job|task|question)$/;
/** Whether these few words say nothing but which question is meant: "the mail", "the double photos". */
function names(words, q) {
  const w = words.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], own = ` ${`${q.question || ''} ${q.job?.title || ''}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `, telling = w.filter((x) => !SMALL.test(x));
  return w.length <= 6 && telling.length > 0 && telling.every((x) => own.includes(` ${x} `) || own.includes(` ${x.replace(/s$/, '')} `) || own.includes(` ${x}s `));
}

/** What a question is about, in a few words: "the mail", "the 14 double photos". */
function matter(q) {
  const m = /\b(?:send|book|buy|order|pay|delete|remove|bin|move|copy|replace|overwrite|install|post|publish|submit|share|close|open|make|create|print|empty|rename)\s+(?:off |out )?((?:the|your|all|these|those|that|this|my)\s+(?:[\p{L}\p{N}-]+\s*){1,4}?)(?=\s*(?:\b(?:to|for|from|in|into|on|at|with|by|of|and|now|as|of)\b|[?,.:“]|$))/iu.exec(q.question || '');
  return m ? m[1].trim().replace(/^your\b/i, 'your') : q.job ? `“${quote(q.job.title)}”` : `“${quote(q.question || '')}”`;
}

// A yes with more behind it. To one question that is a yes; to several nobody can say whether it is for all of them.
const AND_MORE = /^(?:yes|yeah|yep|yup|sure|ok|okay|all ?right)\b(?: please)?\s*[,.!;:]?\s*(?:(?:and|but|also|then)\b,?\s*)?(?=\S)(.{6,})$/is;

class Asking {
  /** @param quiet () => whether nobody talks and nothing else is asked  @param changed told when there is something new to show */
  constructor({ agent, talk, quiet, changed = () => {} }) {
    Object.assign(this, { agent, talk, quiet, changed, open: [], past: [], next: 1, times: { ...TIMES } });
  }

  /** Whether it has to be said which of them wants to know. */
  several() {
    const { jobs } = this.talk;
    return jobs.asides.length + jobs.queue.length > 1;
  }

  /** The line in between, with the name of the job that wants to know. */
  words(q) {
    return `${q.job ? `“${quote(q.job.title)}” has a question` : 'One question'}: ${q.question.replace(/\s+$/, '')}`;
  }

  /** Several in one breath: what each wants, by name, and that one yes is enough for all of them. */
  together(list) {
    return `${NUMBER[list.length]} questions. ${list.map((q) => `${q.job ? `“${quote(q.job.title)}”: ` : ''}${q.question.replace(/\s+$/, '')}`).join(' ')}`;
  }

  tell(q, more = []) {
    const { talk } = this, list = [q, ...more], words = more.length ? this.together(list) : this.words(q), id = more.length ? list.map((x) => x.id) : q.id;
    const line = `${words} Say yes ${more.length ? `to ${AND[list.length]}, or to the ones that you want` : 'or no'}, whenever you like.`;
    for (const x of list) Object.assign(x, { told: Date.now(), line, twice: !!x.told });
    talk.cameUp?.();
    this.agent.remember('bob', line);
    talk.emit('caption', { kind: 'say', text: line, voice: words, acts: [{ label: more.length ? `Yes to ${AND[list.length]}` : 'Yes', send: 'island:helper', data: { id, yes: true }, said: 'Yes' }, { label: 'No', send: 'island:helper', data: { id, yes: false }, said: 'No' }], ...(more.length ? { items: this.items(list) } : {}) });
    this.changed();
  }
  /** For whoever draws the card. Each of them can be answered alone, by its id. */
  items(list) {
    return list.map((q) => ({ id: q.id, question: q.question, title: q.job?.title || '', job: q.job?.id || '' }));
  }

  answer(id, yes) {
    if (Array.isArray(id)) return id.map((one) => this.answer(one, yes)).some(Boolean);
    const q = this.open.find((x) => x.id === Number(id));
    if (!q || q.answered) return false;
    q.answered = true;
    q.yes = !!yes;
    q.up?.(q.yes); // it is on the usual place by now
    return true;
  }

  /** @returns whether they said yes. `job.unanswered` says that nobody was there to ask, `job.agreed` that something was agreed to, which may have happened by now */
  async ask(question, signal, job = null) {
    const yes = await this.put(question, signal, job);
    if (yes && job) job.agreed = true;
    return yes;
  }
  async put(question, signal, job) {
    const { agent, talk, times } = this, q = { id: this.next++, job, question, at: Date.now(), told: 0, after: 0 };
    if (job?.goal && !job.goal.pressed) return (job.unanswered = question), false; // a goal asks nothing out of the blue, see goals/run.js
    if (job) job.asks = question;
    this.open.push(q);
    this.changed();
    try {
      if (job) await sleep(20); // those that began together also ask together
      while (talk.active && !signal?.aborted) {
        if (q.answered) return q.yes;
        const now = Date.now();
        if (now - q.at > times.most) {
          if (job) job.unanswered = question;
          return false;
        }
        const free = this.open.filter((x) => !x.answered && x.after <= now && !x.up), first = free[0] === q;
        if (first && !agent.running && this.quiet() && !(now - q.at < times.gather && this.coming(q))) {
          const list = free.slice(0, CARD);
          if (list.length > 1) this.card(list).catch((e) => console.error('Questions:', e.message)); // not waited for: the first may be answered before the others
          else {
            agent.halted = false; // an earlier stop is over
            const card = agent.askApproval(job && this.several() && !question.includes(job.title) ? `${question.replace(/\s+$/, '')} (for “${quote(job.title)}”)` : question, { each: (text) => this.parted(text, [q]) }), { id } = agent.approval || {};
            q.shown = true;
            const gone = () => agent.answer(false, 'it is off', id);
            signal?.addEventListener('abort', gone, { once: true });
            q.up = (yes) => agent.answer(yes, yes ? '' : 'they said no', id);
            const { yes, why } = await card;
            signal?.removeEventListener('abort', gone);
            q.up = null;
            if (!agent.running && talk.active) talk.setState('ready');
            if (q.answered) return q.yes;
            if (yes || !/something else/.test(why || '')) return yes;
            q.after = Date.now() + times.again;
          }
          continue;
        }
        const due = (x) => !x.answered && !x.up && (!x.told ? now - x.at > times.tell && now >= x.after : now - x.told > times.remind && !x.twice);
        // One telling at a time, so that it is certain what a yes is for. What another wants to know by then goes along with it.
        if (agent.running && due(q) && this.quiet() && !this.open.some((x) => x !== q && !x.answered && x.told && now - x.told < times.plain)) {
          this.tell(q, this.open.filter((x) => x !== q && !x.answered && !x.up && !x.told && now >= x.after).slice(0, CARD - 1));
        }
        await sleep(times.look);
      }
      return false;
    } finally {
      this.open = this.open.filter((x) => x !== q);
      q.over = Date.now();
      this.past = [q, ...this.past].slice(0, 6);
      if (job?.asks === question) job.asks = '';
      this.changed();
    }
  }

  /** Whether another job is under way that may have a question in a moment. */
  coming(q) {
    return this.talk.jobs.asides.some((j) => j !== q.job && j.state === 'background' && !j.own && !j.asks && ['pc', 'web'].includes(j.kind));
  }

  /**
   * What is said to a card, when it says more than yes or no to all of it.
   * @param list those that the card is about  @returns false when it is for somebody else to understand, true when that was it, or { rest } with what else they want
   */
  parted(text, list) {
    // “Yes, please” and “yes, go ahead” are a yes and nothing more, so `more` leaves them alone.
    const open = this.open.filter((q) => !q.answered && (list.includes(q) || q.shown)), all = this.open.filter((q) => !q.answered);
    if (open.length < 2 && ['yes', 'no'].includes(classifyAnswer(text))) return false;
    const said = each(text, open, this.past.filter((q) => Date.now() - q.over < this.times.plain)), more = !said && all.length > 1 && classifyAnswer(text) !== 'yes' && AND_MORE.exec(String(text).trim());
    if (!said && !more) return false;
    if (more || !said.size) {
      // Nothing is sent or deleted on a yes that may have been for something else. What they said besides is done meanwhile.
      const some = (more ? all : open).slice(0, CARD), which = some.map(matter), one = which.length > 1 ? `${which.slice(0, -1).join(', ')} or ${which.at(-1)}` : which[0];
      for (const q of some) (q.shown = true), (q.choice = Date.now());
      this.talk.emit('caption', { kind: 'ask', text: `${one[0].toUpperCase()}${one.slice(1)}?${some.length > 1 ? ` Or ${AND[some.length]}?` : ''}`, voice: '' });
      if (more) return { rest: more[1].split(/[,.;]?\s+(?:and |also |then )+(?=(?:what|who|when|where|why|how|which|is|are|do|does|can|could|will)\b)|(?<=[?.!])\s+(?:and |also )?/i).filter((p) => /\w/.test(p)) };
    }
    for (const [q, yes] of said) this.answer(q.id, yes);
    this.changed();
    return true;
  }

  /** One card for several of them. A yes is for all that stand on it; one of them alone can be answered as well, and its job goes on at once. */
  async card(list) {
    const { agent, talk, times } = this;
    agent.halted = false;
    let id = null;
    const left = () => list.filter((q) => !q.answered && this.open.includes(q));
    const settle = () => left().length || agent.answer(false, 'all of them are answered', id);
    for (const q of list) q.shown = true;
    for (const q of list) q.up = settle;
    const card = agent.askApproval(`${this.together(list)} Yes to ${AND[list.length]}?`, { items: this.items(list), each: (text) => this.parted(text, list) });
    ({ id } = agent.approval || {});
    // A job that is stopped meanwhile takes its question along. The others still stand.
    const look = setInterval(settle, times.look);
    const { yes, why } = await card;
    clearInterval(look);
    for (const q of list) q.up = null;
    if (!agent.running && talk.active) talk.setState('ready');
    for (const q of left()) {
      if (!yes && /something else/.test(why || '')) q.after = Date.now() + times.again;
      else this.answer(q.id, yes);
    }
  }

  /**
   * A yes or a no while something else is in front.
   * @returns { q, yes, all: those that it answers, as [question, yes] }, { again: q } when it may have been for something else, or null when it is about none of them
   */
  heard(text) {
    const { agent, talk } = this, told = this.open.filter((q) => q.told && !q.answered && !q.up);
    if (agent.approval) return null;
    // "The mail or the photos?" was asked, and something else has been said or done since: words that name one of them still answer it.
    const chosen = this.open.filter((q) => !q.answered && Date.now() - q.choice < this.times.plain), picked = chosen.length ? each(text, chosen) : null;
    if (picked?.size) return { q: [...picked.keys()][0], yes: [...picked.values()].includes(true), all: [...picked] };
    if (!told.length) return null;
    const list = told.filter((q) => q.line === talk.lastLine), some = list.length > 1 && !talk.asked ? each(text, list) : null;
    if (some && !some.size) return { again: list[0] };
    if (some) return { q: [...some.keys()][0], yes: [...some.values()].includes(true), all: [...some] };
    const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''), m = TO.exec(t);
    if (m) {
      const job = meant(m[2], told.map((q) => q.job).filter(Boolean)), q = job && told.find((x) => x.job === job);
      if (q) return { q, yes: classifyAnswer(m[1]) === 'yes' };
    }
    const a = classifyAnswer(t), q = told.sort((x, y) => y.told - x.told)[0];
    if (!['yes', 'no'].includes(a) || talk.asked) return null; // the job in front has asked something itself
    if (Date.now() - q.told > this.times.plain) return null;
    if (a === 'yes' && paying(q.question) && excited(text)) return { again: q }; // "yes yes yes, do it!" is no answer to what something costs
    return talk.lastLine === q.line ? { q, yes: a === 'yes', all: list.map((x) => [x, a === 'yes']) } : { again: q };
  }
}

module.exports = { Asking, each, matter };
