'use strict';
// What people say about skills: "let me teach you", "that's it", "do my weekly
// invoice for Miller", and the answers to what Bob asks about them.
const EventEmitter = require('events');
const { classifyAnswer } = require('../risk');
const { isQuestion } = require('../quick');
const { wanted, ready, ask, linesOf, repaired, fitting, straight } = require('./run');
const { valueOf } = require('./lines');
const { guarded, stop } = require('./checkpoint');

// "Then do my weekly invoice", said while he is at something else.
const THEN = /^(?:(?:ok(?:ay)?|so|and)[, ]+)*(?:then|after (?:that|this)|afterwards?|next(?=,)|when you(?:['’]re| are) (?:done|finished))[, ]+(?=\w)/i;

const TEACH = [
  /^(?:(?:hey |ok(?:ay)? |now |so )*(?:just )?(?:watch (?:this|me(?: do (?:this|it|that))?)|(?:watch|look at) (?:what i(?:'m| am)? do(?:ing)?|how (?:i do|it'?s done|this is done)(?: (?:this|it|that))?))(?: closely| carefully| now)?)$/i,
  /^(?:(?:hey |ok(?:ay)? |now |so )*(?:just )?watch (?:me |how i )(?:do |make |create |write |fill (?:in|out) )?(?<name>.+))$/i,
  /^(?:(?:can|could|may) i |(?:please )?(?:let me|i(?:'ll| will| want to| would like to|'d like to| can| am going to|'m going to)) )(?:teach you|(?:teach|show) you (?:something(?: new)?|a (?:new )?(?:skill|trick)|(?:this|it|how)|how (?:it'?s|this is) done|how (?:i do |to do )(?:it|this|that)))$/i,
  /^(?:(?:can|could|may) i |(?:please )?(?:let me|i(?:'ll| will| want to| would like to|'d like to| can| am going to|'m going to)) )(?:teach|show) you (?:how (?:i |to |we )(?:do |make |create |write |fill (?:in|out) )?|a (?:new )?skill(?: called| named|:)? )(?<name>.+)$/i,
  /^(?:let me|i want to|i'd like to|i'll) teach you (?<name>(?:the|my|our) .+)$/i,
  /^(?:(?:please )?(?:(?:learn|remember) how i (?:do |make |create |write )?(?<name>.+)|learn (?:this|a new skill|something new)))$/i, // "remember this" is about what they have there, and no wish to be watched
  /^(?:teach you(?: (?:a (?:new )?skill|something(?: new)?))?|new skill|learn a (?:new )?skill|start (?:teaching|watching me|recording (?:a (?:new )?skill|what i do)))$/i,
];
const OVER = /^(?:(?:ok(?:ay)?|so|and|right|alright|there(?: you go)?|yes|yeah|bob)[\s,.!]+)*(?:that(?:'s| is| was) (?:it|all|that|everything|how (?:it'?s done|i do it|you do it))|(?:i(?:'m| am) |we(?:'re| are) |all )?(?:done|finished)|finish(?:ed)?|the end|(?:stop|end) (?:watching|recording|teaching|the lesson)|you can stop(?: watching)?(?: now)?|got it|did you get (?:that|it))(?:[\s,.!?]+(?:bob|now|thanks|thank you|then))*$/i;
const FORGET = /\b(?:cancel|never ?mind|forget (?:it|that|about it)|throw (?:it|that) away|abort)\b/i;
const SHOW = /^(?:(?:please )?(?:show|open|list)(?: me)? (?:my|your|the|all(?: my| your)?) skills(?: page| list)?|what skills do (?:you|i) have|(?:which|what) skills (?:do you know|have you learn(?:ed|t))|what have i taught you)$/i;
const LAST = /^(?:the )?(?:same(?: (?:one|as (?:last time|before|always)))?|(?:like |as )?last time|(?:again )?the last one|as before|yes|yeah|yep|that(?: one)?)$/i;
const SAME = /\b(?:same|always|never|stays?|fixed|doesn'?t|does not|don'?t|no|nope|not)\b/i, OTHER = /\b(?:chang\w*|differ\w*|varies|vary|ask(?: me)?|yes|yeah|yep|each time|every time|another|new one|depends)\b/i;
const QUIET_MS = 300, PATIENCE_MS = 9000;
// The user may edit or remove a skill while Bob waits for an answer, or while it runs.
const contents = (s) => s && JSON.stringify([s.name, s.lines, s.params]);

const tidyName = (s) => (s || '').replace(/^(?:called|named|it(?:'s)?|call it|name it|the name is|let'?s call it|how about|maybe|as)\s+/i, '').replace(/^(?:the|my|our|a|an)\s+/i, '').replace(/\s+(?:please|now|bob)$/i, '').replace(/["“”.!?]+/g, '').trim();
/** "The weekly invoice for Miller": the name ends where the example begins, and the example is one. */
const nameIn = (s) => tidyName(tidyName(s).replace(/\s+(?:for|with|using|in|from|to)\s+(?=\p{Lu}|\d).*$/u, ''));

/** Events: 'show' to open the page, 'ran'(skill), 'changed' */
class SkillTalk extends EventEmitter {
  constructor({ store, teacher, talk, agent, about = () => ({}), page = () => {} }) {
    super();
    Object.assign(this, { store, teacher, talk, agent, about, page });
    this.order = 5.01; // while he watches, whatever is said belongs to it, except for a stop
    this.pending = null; // what he has asked: { kind: 'draft' | 'value' | 'better', ... }
    this.going = null; // the skill that is being done
    this.heard = '';
    talk.on('transcript', ({ text, final }) => final && (this.heard = text));
    talk.on('stopped', () => this.stopped());
    agent.on('finished', () => this.finished());
    agent.lore.push((a) => this.hint(a));
  }

  // --- who takes what ---------------------------------------------------------------
  match(text, { running = false, wasAsked = false } = {}) {
    const { teacher } = this, s = straight(text);
    if (!s) return null;
    if (teacher.watching) return { care: 'certain', run: () => this.during(s) };
    if (this.pending && wasAsked && !running) {
      const answer = this.answers(s);
      if (answer) return { care: 'certain', run: answer };
    }
    for (const re of TEACH) {
      const m = re.exec(s);
      const name = m && (m.groups?.name || '');
      if (!m || (name && !this.nameable(name))) continue;
      return { care: 'certain', run: () => this.begin(nameIn(name), s) };
    }
    if (SHOW.test(s)) return { care: 'soon', run: () => (this.page(), { answer: 'Here they are.' }) };
    const asked = text.replace(THEN, '');
    const hit = wanted(asked, this.store.items, this.about());
    if (!hit) return null;
    if (running) return { care: 'certain', run: () => (this.talk.enqueue(asked, { title: hit.skill.name, said: true }), { answer: 'That’s next, as soon as I’m done here.' }) };
    return { care: 'certain', run: () => this.go(hit.skill, hit.values, asked) };
  }

  /** "Watch me for a second" names nothing. */
  nameable(name) {
    return !/^(?:for|if|until|till|when|while|out|over|and|as|so|closely)\b/i.test(name) && name.length <= 80 && name.split(/\s+/).length <= 12 && /\p{L}{2}/u.test(tidyName(name));
  }

  say(text, { voice = text } = {}) {
    this.talk.emit('caption', { kind: 'done', text, voice, by: this.talk.by || null });
  }

  /** Asks, and takes the next thing they say for the answer. */
  ask(text, pending) {
    this.pending = pending;
    this.talk.asked = true;
    this.talk.emit('caption', { kind: 'ask', text, voice: text, by: this.talk.by || null });
  }

  // --- being taught ---------------------------------------------------------------------
  begin(name, said = '') {
    if (this.agent.running) return { answer: 'I’m still busy. Say it again when I’m done and I’ll watch.' };
    this.pending = null;
    this.teacher.start({ name, said });
    this.talk.setState('watching', name ? `Watching: ${name}` : 'Watching you');
    this.say('I’m watching. Do it once as you always do, and say “that’s it” at the end.', { voice: 'I’m watching. Say “that’s it” when you’re done.' });
    this.talk.setState('watching', name ? `Watching: ${name}` : 'Watching you');
    return true;
  }

  async during(s) {
    if (!OVER.test(s)) {
      const problem = this.teacher.hint(s);
      if (problem) this.say(problem);
      return true;
    }
    await this.finish();
    return true;
  }

  async finish() {
    const draft = await this.teacher.finish();
    this.talk.setState('ready');
    this.page();
    if (!draft) return void (this.talk.active && this.say('I didn’t see anything there that I could do again.'));
    this.further();
  }

  /** The next question about what he has just seen, or it goes into the list. */
  further() {
    const open = this.teacher.open();
    if (open) return void (this.talk.active && this.ask(open.text, { kind: 'draft', open }));
    this.pending = null;
    let skill;
    try {
      skill = this.teacher.save();
    } catch (e) {
      return void this.say(e.message);
    }
    if (this.talk.active) this.say(`Got it. Say “do my ${/^.\p{Lu}/u.test(skill.name) ? skill.name : skill.name.charAt(0).toLowerCase() + skill.name.slice(1)}” whenever you need it.`);
  }

  stopped() {
    this.pending = null;
    this.going = null;
    if (!this.teacher.watching) return;
    const off = FORGET.test(this.heard);
    this.heard = '';
    // The session is still busy putting everything away.
    setImmediate(async () => {
      if (!off) return this.finish();
      await this.teacher.cancel();
      this.say('Okay, I’ve forgotten what I saw.');
    });
  }

  // --- answers ------------------------------------------------------------------------------
  /** @returns what to do about it, or null when it is no answer to what he asked */
  answers(s) {
    const p = this.pending;
    if (p.kind === 'draft') {
      const open = this.teacher.open();
      if (!open) return null;
      if (open.kind === 'name') {
        const name = tidyName(s);
        if (!/\p{L}{2}/u.test(name) || name.length > 60 || name.split(' ').length > 8) return null;
        return () => (this.teacher.call(name), this.further(), true);
      }
      const choice = pick(s, open);
      return choice && (() => (this.teacher.answer(open.key, choice), this.further(), true));
    }
    if (p.kind === 'better') {
      const yes = classifyAnswer(s);
      if (yes === 'other') return null;
      return () => {
        this.pending = null;
        this.store.settleOffer(p.id, yes === 'yes');
        return { answer: yes === 'yes' ? 'Good, I’ll do it like that from now on.' : 'Okay, it stays as it was.' };
      };
    }
    const { missing } = p;
    if (s.length > 300 || wanted(s, this.store.items, this.about())) return null;
    // "What is 5 plus 5" and "open Spotify" are requests of their own, and not to be typed into something.
    if (s.includes(' ') && ((isQuestion(s) && !/^how to /i.test(s)) || this.talk.understand?.(s).complete)) return null;
    if (p.contents !== contents(this.store.get(p.skill.id))) return () => {
      this.pending = null;
      return { answer: 'That skill changed while I was waiting. Check it in Skills before asking me to run it again.' };
    };
    let v = LAST.test(s) && missing.value ? missing.value : s.replace(/^(?:it(?:'s| is)|for|to|that(?:'s| is| would be)|make it|use|take|with)\s+/i, '');
    if (valueOf(missing, v, this.about()) === null) {
      if (p.again) return null;
      return () => (this.ask(`I didn’t get that as a date. Say it like “today” or “March 3”.`, { ...p, again: true }), true);
    }
    return () => {
      this.pending = null;
      return this.go(p.skill, { ...p.values, [missing.key]: v }, p.text);
    };
  }

  // --- doing one ----------------------------------------------------------------------------
  /** Asks for what is missing, then does it without the model. */
  go(skill, given, text, prepared) {
    const got = prepared || ready(skill, given, this.about());
    if (got.missing) {
      if (got.wrong !== undefined) given = Object.fromEntries(Object.entries(given).filter(([k]) => k !== got.missing.key));
      this.ask(ask(got.missing), { kind: 'value', skill, contents: contents(skill), values: given, missing: got.missing, text });
      return true;
    }
    this.pending = null;
    const { talk, agent } = this, { values } = got;
    let lines;
    try {
      lines = prepared?.lines || linesOf(skill, values);
    } catch (e) {
      return { answer: e.message }; // decline before waking the desktop or starting a job
    }
    if (skill.how && this.learned) return this.learned(skill, values, lines, text); // one from a video, see ../parts/video.js
    const strict = guarded(lines);
    const about = skill.params.filter((p) => p.ask).map((p) => values[p.key]).join(', ');
    talk.emit('caption', { kind: 'clear' });
    agent.screen?.followCursor?.();
    talk.jobs.begin(text, { known: true });
    this.going = { id: skill.id, values, by: talk.by || null, failed: false, strict, contents: contents(skill) };
    agent.follow({
      text: `${text}${about && !Object.values(given).every((v) => text.includes(v)) ? ` (${about})` : ''}`,
      lines, done: `${skill.name.charAt(0).toUpperCase()}${skill.name.slice(1)}${about ? ` for ${about}` : ''}: done.`.slice(0, 160),
      how: `by the skill “${skill.name}”, which the user taught him`,
      failed: (batch) => {
        if (this.going) this.going.failed = true;
        if (strict) {
          const at = batch.ran < lines.length ? batch.ran : null;
          stop(agent, batch, at, agent.refused ? 'You declined this step.' : at === null ? 'I couldn’t verify the final screen.' : 'I couldn’t finish this step safely.');
        }
      },
      worked: () => this.store.ran(skill.id),
    });
    this.emit('ran', skill);
    return true;
  }

  /** The job is over. If the model had to help and got there, that is worth keeping, once they say so. */
  finished() {
    const { going, agent, talk } = this;
    if (!going || (agent.inbox.length && !agent.halted)) return;
    this.going = null;
    const skill = this.store.get(going.id);
    if (!skill || !going.failed || going.strict || agent.halted || agent.refused || agent.ended?.op !== 'done' || going.contents !== contents(skill)) return;
    this.store.ran(skill.id);
    const lines = repaired(skill, going.values, agent.trail.entries);
    if (!lines) return;
    try {
      this.store.offer(skill.id, { lines });
    } catch (e) {
      return console.error('The new way cannot be kept:', e.message);
    }
    if (going.by) return; // nobody asked for it just now, so it waits on the page
    const { request } = talk, end = Date.now() + PATIENCE_MS;
    const quiet = () => {
      if (!talk.active || talk.request !== request || agent.running || this.pending || !this.store.get(skill.id)?.better) return;
      if (talk.voice?.talking?.() && Date.now() < end) return void setTimeout(quiet, QUIET_MS).unref?.();
      this.ask(`Part of “${skill.name}” went another way this time. Shall I do it like that from now on?`, { kind: 'better', id: skill.id });
    };
    setTimeout(quiet, QUIET_MS).unref?.();
  }

  /** For the model: the skill that this request may be about. */
  hint({ texts }) {
    if (this.going || !texts?.length) return '';
    const s = fitting(texts.join(' '), this.store.items);
    if (!s) return '';
    return `The user taught you a skill that may fit: ${[`skill ${s.name}`, ...s.params.filter((p) => p.ask).map((p) => p.label)].join(' | ')}`;
  }
}

/** Which of the choices they mean, or ''. */
function pick(s, { choices }) {
  const words = choices.find((c) => c.id === 'words');
  if (words && (s.toLowerCase().includes(words.text.toLowerCase()) || /^(?:yes|yeah|yep|every time|right|exactly|the first|correct)\b/i.test(s))) return 'words';
  const other = /\b(?:doesn'?t|does not|never|not|won'?t|don'?t) (?:ever )?(?:chang|differ|vary)/i.test(s) ? 'same' : /^(?:it )?(?:chang\w*|differ\w*)/i.test(s) ? 'ask' : '';
  return other || (OTHER.test(s) && !/\b(?:same|fixed)\b/i.test(s) ? 'ask' : SAME.test(s) ? 'same' : '');
}

module.exports = { SkillTalk, OVER, TEACH, nameIn, pick };
