'use strict';
// What Bob knows about the moment when somebody speaks, for ../addressed.js, which decides whether it was for him; and
// what comes of it when that is in doubt: he shows on his bar what he heard, says nothing, and one word or a click is
// enough. From "I wasn't talking to you" and "yes, you" he learns what this user is like.
// What was said in the room is only here, in memory, for two minutes. It is never saved and never sent anywhere.
const { judge, Habits } = require('../addressed');
const { short } = require('../tasks/words');
const { clean } = require('../local');
const { smallTalk } = require('../quick');

const KEEPS_MS = 120e3; // lines of the last two minutes, and at most so many
const LINES = 6;
const OPEN_MS = 14e3; // so long one word is enough for what he has shown
const AGAIN_MS = 60e3; // who says the same again means him
const REPEATED = 0.06; // unless it is next to impossible: a dog gets everything said twice
const BLAME_MS = 45e3; // "I wasn't talking to you" is about what he took for his not longer ago than that
const VOICES = 5; // requests by which he knows how loud and how high they usually are

const SOFT = "(?:(?:no|sorry|oh|bob|hey|wait|whoa|um+|uh+|ugh|yes|yeah|okay|ok|well)[\\s,.!]+)*";
const NOT_YOU = new RegExp(`^${SOFT}(?:(?:i (?:was(?:n't| not)|am not|didn't|did not)|i'm not|we (?:were(?:n't| not)|are not)|we're not|not) (?:talking|speaking|talk|speak|mean|meaning)?\\s*(?:to|with)?\\s*you|(?:that|this|it) (?:was(?:n't| not)|is(?:n't| not)) (?:for|to|meant for|directed at|about) you|(?:that|this) was (?:for|to|meant for) (?:him|her|them|my \\w+|someone else|somebody else|\\p{Lu}\\p{L}+)|i was (?:talking|speaking) to (?!you\\b)[\\p{L}' ]{2,24}|(?:nobody|no one) (?:asked|was talking to) you|(?:not|wasn't) for you)(?:[\\s,]+(?:bob|sorry|though|just now|then))*[\\s.!]*$`, 'iu');
const YES_YOU = new RegExp(`^${SOFT}(?:(?:i (?:was|am|did)|i'm|i|yes|yeah)?[\\s,]*(?:talking|speaking|mean|meant) (?:to |with )?you|(?:yes|yeah|yep|of course|sure)[\\s,]+(?:you|bob|for you|please|do(?: it| that)?|go ahead|i (?:was|did|am|do))|you[\\s,]+bob|(?:that|this|it) (?:was|is|'s) for you|(?:that's|that was) for you|for you|go (?:ahead|on)|do (?:it|that)|please do|bob)(?:[\\s,]+(?:bob|please|yes))*[\\s.!]*$`, 'iu');
const PLAIN_YES = /^(?:(?:um+|oh|uh+)[\s,]+)*(?:yes|yeah|yep|yup|sure|ok(?:ay)?|yes please)[\s.!]*$/i, PLAIN_NO = /^(?:(?:um+|oh|uh+)[\s,]+)*(?:no+|nope|nah|no thanks|not now|never ?mind|leave it|ignore (?:that|it))[\s.!]*$/i;
const straight = (t) => String(t).replace(/[‘’]/g, "'").trim();
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

class ForHim {
  /** @param room () => { sound: '' | 'music' | 'video' | 'game', call, over: 0-1 }, what is known of the PC's own sound, see parts/ears.js */
  constructor(talk, { habits = new Habits(), room = () => ({}) } = {}) {
    Object.assign(this, { talk, habits, room });
    this.forget();
    talk.on('asked', (text) => this.note('them', text));
    talk.on('caption', (c) => c.text && !c.maybe && ['done', 'ask', 'say'].includes(c.kind) && this.note('bob', c.text));
    talk.on('stopped', () => this.close());
    // A question of his own takes the place of what he has shown, and the next yes is for that one.
    talk.on('approval', (a) => a && this.close(false));
    talk.on('caption', (c) => c.kind === 'ask' && !c.maybe && this.close(false));
  }

  /** He rests, or somebody else has the PC: nothing of what was said and of how it sounded is left. */
  forget() {
    clearTimeout(this.timer);
    Object.assign(this, { lines: [], voices: [], open: null, last: null, passed: null, ignored: 0 });
  }

  /** @param sure how likely it is that it was not for him, 0-1: one mistake must not lead to the next */
  note(by, text, at = Date.now(), sure = 1) {
    this.lines = [...this.lines.filter((l) => at - l.at < KEEPS_MS), { by, text: String(text).slice(0, 300), at, sure }].slice(-LINES);
  }

  /** How loud and how high it was, against what they usually sound like when they talk to him. Two numbers, and never kept. */
  voice(how) {
    const { voices } = this, been = voices.length >= 2, has = (k) => Number.isFinite(how?.[k]);
    return { level: been && has('loud') ? how.loud - middle(voices.map((v) => v.loud)) : null, tone: been && has('tone') ? how.tone - middle(voices.map((v) => v.tone)) : null, over: how?.over || 0 };
  }

  scene(text, heard = {}, { grasp } = {}) {
    const { talk, lines } = this, { agent } = talk, now = heard.began || Date.now(), said = (by) => lines.filter((l) => l.by === by).at(-1);
    const front = talk.env?.front?.() || {}, others = said('room'), room = this.room() || {};
    const met = Math.max(talk.lastTalk || 0, agent.repliedAt || 0, talk.voice?.talking?.() ? now : 0);
    return {
      bob: agent.approval ? 'yes' : agent.running || talk.busy > 0 || agent.studio?.job ? 'works' : talk.asked || agent.offered ? 'asked' : heard.overBob ? 'talks' : 'awake',
      question: agent.approval?.question || (talk.asked || agent.offered ? agent.offered?.question || talk.lastLine : ''), job: agent.running ? agent.goal?.words() || agent.wish || '' : '',
      grasp: grasp || this.grasp(text), quiet: met ? now - met : Infinity, room: others ? now - others.at : Infinity, roomSure: others?.sure,
      theirs: said('them')?.text || talk.said?.text, his: said('bob')?.text || talk.lastLine, others: lines.filter((l) => l.by === 'room').map((l) => l.text).join(' '),
      front: { exe: front.exe || '', title: front.title || '' }, named: (n) => !!talk.namesHere?.().some((x) => x.name.toLowerCase() === n.toLowerCase()),
      sound: room.sound || '', call: !!room.call, records: !!room.records, voice: this.voice(heard.how && { ...heard.how, over: heard.how.over ?? room.over }),
    };
  }

  /** What could be done about it here: { plan: all of it is understood, skill: one of his has something to say to it, small: small talk } */
  grasp(text) {
    const { talk } = this;
    try {
      return talk.weigh(() => {
        const plan = !!talk.understand(text).complete, found = plan ? null : talk.skillFor(text), skill = !!found && !found.weak, small = !!smallTalk(text);
        return { plan, skill, small, known: plan || skill || small || !!talk.play?.match?.(text) || talk.knows(text) };
      });
    } catch {
      return {};
    }
  }

  /** @returns { act, chance, why, signs }, see judge() */
  weigh(text, heard, options) {
    return judge(straight(text), this.scene(text, heard, options), { habits: this.habits.by, bold: this.ignored > 1 ? 0.04 : 0 });
  }

  /** Half a sentence, while they still speak: is it so plainly for him that he may begin? */
  surely(text, heard) {
    const plan = !!this.talk.understand(text).complete;
    return this.weigh(text, heard, { grasp: { known: plan, plan } }).chance >= 0.8; // no skill is asked about half a sentence
  }

  /**
   * One sentence is over.
   * @param begun what was found of its first half, when he has waited for the rest: { act, chance }
   * @returns 'do', 'show', 'leave', or 'over' when it was about what he has shown or taken for his, and is dealt with
   */
  hear(text, heard = {}, begun = null) {
    const { talk, open } = this, t = straight(text), now = Date.now();
    if (open && now - open.at < OPEN_MS) {
      if (YES_YOU.test(t) || PLAIN_YES.test(t)) return this.yes(), 'over';
      if (NOT_YOU.test(t) || PLAIN_NO.test(t)) return this.no(), 'over';
    }
    if (NOT_YOU.test(t) && this.last && now - this.last.at < BLAME_MS) return this.sorry(), 'over';
    const found = this.weigh(text, heard), { passed } = this;
    // Whoever says it again means him, and had to say it twice.
    if (found.act !== 'do' && passed && now - passed.at < AGAIN_MS && clean(passed.text) && clean(passed.text) === clean(t) && passed.found.chance >= (passed.found.signs.states || passed.found.signs.they ? 0.2 : REPEATED) && // whoever tells a story twice still tells a story
      !this.room()?.call) {
      if (!passed.told) this.habits.learn(passed.found, true, 0.6);
      this.close();
      found.act = 'do';
    }
    if (begun?.act === 'do' && found.act === 'show') found.act = 'do'; // what was for him does not stop being so with its second half
    this.found = found;
    if (found.act === 'do') {
      this.close();
      this.ignored = 0;
      this.last = { text, found, at: now };
      if (Number.isFinite(heard.how?.loud) && Number.isFinite(heard.how?.tone) && found.chance > 0.75) this.voices = [...this.voices, { loud: heard.how.loud, tone: heard.how.tone }].slice(-VOICES);
    } else {
      this.passed = { text: t, found, at: now };
      if (found.act === 'leave') this.note('room', text, now, 1 - 2 * found.chance);
    }
    return found.act;
  }

  // --- in doubt -------------------------------------------------------------------------------------
  /** @param go does it after all */
  show(text, go) {
    if (this.open) this.unclaimed(); // they have gone on without a word about the last one
    const open = (this.open = { text, go, found: this.found, at: Date.now() });
    this.timer = setTimeout(() => this.open === open && this.unclaimed(), OPEN_MS);
    this.timer.unref?.();
    this.talk.emit('maybe', { text });
    this.talk.emit('caption', { kind: 'say', maybe: true, voice: '', text: `“${short(text.replace(/[.\s]+$/, ''), 70)}”: was that for me?`, acts: [{ label: 'Yes', send: 'island:maybe', data: true }, { label: 'No', send: 'island:maybe', data: false }] });
  }

  /** @param clear false when something else stands on the bar by now */
  close(clear = true) {
    clearTimeout(this.timer);
    if (!this.open) return;
    this.open = null;
    this.talk.emit('maybe', null);
    if (clear) this.talk.emit('caption', { kind: 'clear', maybe: true });
  }

  /** Nobody has said that it was for him: then it was talk in the room, as far as he can tell, and he asks a little less. */
  unclaimed() {
    const { open } = this;
    this.close();
    if (!open) return;
    this.ignored++;
    this.note('room', open.text, open.at, Math.max(0, 1 - 2 * (open.found?.chance || 0)));
    this.talk.emit('overheard');
  }

  yes() {
    const { open } = this;
    if (!open) return;
    this.close();
    this.ignored = 0;
    this.habits.learn(open.found, true);
    this.last = { text: open.text, found: open.found, at: Date.now() };
    open.go();
  }

  no() {
    const { open } = this;
    this.close();
    if (open) this.habits.learn(open.found, false), this.note('room', open.text);
    this.talk.emit('overheard');
  }

  /** "I wasn't talking to you", and there is something that it can be about. */
  blames(text) {
    return !!(this.open || this.last) && NOT_YOU.test(straight(text));
  }

  /** He took something for his that was not. What came of it stops, and he keeps it in mind. */
  sorry() {
    const { last, talk } = this;
    this.last = null;
    this.habits.learn(last.found, false);
    this.note('room', last.text);
    talk.answers?.mouth?.cut?.();
    talk.voice?.stop();
    // Only what came of that sentence: a job from before goes on.
    if (last.job ? talk.agent.running && talk.agent.goal === last.job : talk.busy > 0) talk.stopEverything();
    else if (talk.answering) talk.answering.abort();
    talk.emit('caption', { kind: 'say', voice: '', text: 'Sorry, I’ll keep out of it.', stock: true, aside: true });
  }

  /** What began with the sentence he has just taken. */
  began() {
    if (this.last && this.talk.agent.running && !this.last.job && Date.now() - this.last.at < 5000) this.last.job = this.talk.agent.goal;
  }

  /** Nothing in this room is for him at the moment, so nothing need be got ready when somebody begins to speak. */
  get unlikely() {
    const room = this.room() || {}, others = this.lines.filter((l) => l.by === 'room').at(-1), met = Math.max(this.talk.lastTalk || 0, this.talk.agent.repliedAt || 0);
    return !this.talk.asked && Date.now() - met > 60e3 && !!(room.call || room.sound === 'video' || (others && others.at > met));
  }
}

module.exports = { ForHim, NOT_YOU, YES_YOU };
