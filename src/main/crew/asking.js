'use strict';
// Questions of the jobs beside the one in front. There is one place for a question with its yes and no, and the job in front
// has it first. So while that goes on, a question of a helper is told in a line with two buttons, and answered whenever they
// like; once he is free it takes the usual place. It holds up only the job that asks. Something else that they say is no
// "no": then it is asked again a little later. And when nobody is there, nobody has refused: the job says what it needs.
const { classifyAnswer } = require('../risk');
const { meant } = require('./phrases');

const TIMES = {
  look: 150,
  tell: 1500, // so long a question waits for the job in front to be over before it is told in between
  again: 20000, // and so long until it is asked once more when they had something else in mind
  plain: 60000, // for this long after it was told, a bare "yes" is for it
  remind: 5 * 60e3, // once more, should the first time have passed them by
  most: 45 * 60e3,
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quote = (s) => s.replace(/[“”]/g, '').trim();
const TO = /^(yes|yeah|yep|sure|ok|okay|go ahead|no|nope|don't|do not)[, ]+(?:please[, ]+)?(?:to|for|with|on|about|send|do) (?:the |that )?(.{2,50}?)(?: (?:job|task|one|question))?$/i;

class Asking {
  /** @param quiet () => whether nobody talks and nothing else is asked  @param changed told when there is something new to show */
  constructor({ agent, talk, quiet, changed = () => {} }) {
    Object.assign(this, { agent, talk, quiet, changed, open: [], next: 1, times: { ...TIMES } });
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

  tell(q) {
    const { talk } = this;
    q.told = Date.now();
    q.line = `${this.words(q)} Say yes or no, whenever you like.`;
    talk.cameUp?.();
    this.agent.remember('bob', q.line);
    talk.emit('caption', { kind: 'say', text: q.line, voice: this.words(q), acts: [{ label: 'Yes', send: 'island:helper', data: { id: q.id, yes: true }, said: 'Yes' }, { label: 'No', send: 'island:helper', data: { id: q.id, yes: false }, said: 'No' }] });
    this.changed();
  }

  answer(id, yes) {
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
    if (job) job.asks = question;
    this.open.push(q);
    this.changed();
    try {
      while (talk.active && !signal?.aborted) {
        if (q.answered) return q.yes;
        const now = Date.now();
        if (now - q.at > times.most) {
          if (job) job.unanswered = question;
          return false;
        }
        const first = this.open.find((x) => !x.answered && x.after <= now) === q;
        if (first && !agent.running && this.quiet()) {
          agent.halted = false; // an earlier stop is over
          const card = agent.askApproval(job && this.several() && !question.includes(job.title) ? `${question.replace(/\s+$/, '')} (for “${quote(job.title)}”)` : question), { id } = agent.approval || {};
          const gone = () => agent.answer(false, 'it is off', id);
          signal?.addEventListener('abort', gone, { once: true });
          q.up = (yes) => agent.answer(yes, yes ? '' : 'they said no', id);
          const { yes, why } = await card;
          signal?.removeEventListener('abort', gone);
          q.up = null;
          if (!agent.running && talk.active) talk.setState('ready');
          if (q.answered) return q.yes;
          if (!yes && /something else/.test(why || '')) {
            q.after = Date.now() + times.again;
            continue;
          }
          return yes;
        }
        const due = !q.told ? now - q.at > times.tell && now >= q.after : now - q.told > times.remind && !q.twice;
        // One at a time, so that a yes can only be for one of them.
        if (agent.running && due && this.quiet() && !this.open.some((x) => x !== q && !x.answered && x.told && now - x.told < times.plain)) {
          q.twice = !!q.told;
          this.tell(q);
        }
        await sleep(times.look);
      }
      return false;
    } finally {
      this.open = this.open.filter((x) => x !== q);
      if (job?.asks === question) job.asks = '';
      this.changed();
    }
  }

  /**
   * A yes or a no while something else is in front.
   * @returns { q, yes }, { again: q } when it may have been for something else, or null when it is about none of them
   */
  heard(text) {
    const { agent, talk } = this, told = this.open.filter((q) => q.told && !q.answered && !q.up);
    if (!told.length || agent.approval) return null;
    const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''), m = TO.exec(t);
    if (m) {
      const job = meant(m[2], told.map((q) => q.job).filter(Boolean)), q = job && told.find((x) => x.job === job);
      if (q) return { q, yes: classifyAnswer(m[1]) === 'yes' };
    }
    const a = classifyAnswer(t), q = told.sort((x, y) => y.told - x.told)[0];
    if (!['yes', 'no'].includes(a) || talk.asked) return null; // the job in front has asked something itself
    if (Date.now() - q.told > this.times.plain) return null;
    return talk.lastLine === q.line ? { q, yes: a === 'yes' } : { again: q };
  }
}

module.exports = { Asking };
