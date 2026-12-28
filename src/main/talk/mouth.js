'use strict';
// Who speaks when there is more than one thing to say. Answers come in any order, and the job has its remarks: nobody
// talks over anybody, least of all over the person. Short answers are read in the order in which they are ready. Of
// several longer ones he reads the first and says that the others are on the screen, and reads them when he is asked to.
// What the job has to say waits until the answers are through. All of it is on the screen at once, whoever speaks.
const { topic } = require('./questions');

const LOOK_MS = 120; // between two looks at whether it is quiet; only while something waits
const SHORT = 90; // letters that are read in one go with the next
const TOGETHER = 240; // and so many in one go at most, about fifteen seconds
const ASKED_MS = 5 * 60e3; // so long after an answer “read them to me” may be about it, though its card was read
const CUT_MS = 500; // when no more than this was left to hear, they have heard it
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const ends = (s) => (/[.!?…]["”’)]*$/.test(s) ? s : `${s}.`);
const small = (s) => s.replace(/^the /i, 'the ');

class Mouth {
  constructor(talk, threads) {
    Object.assign(this, { talk, threads, waiting: [], now: null, remark: null, times: { look: LOOK_MS } });
  }

  /** Whether he speaks at all. What is only shown needs no turn. */
  loud() {
    const { voice } = this.talk;
    return !!voice && (voice.mode?.() ?? 'off') !== 'off' && !voice.muted?.();
  }

  busy() {
    const { voice, speaking, spoken } = this.talk;
    return !!(speaking || spoken?.length || voice?.talking?.() || voice?.current || voice?.queue?.length);
  }

  /** Every line that is about to be shown comes by here before anybody reads it out, and leaves without a voice when it has to wait. */
  passes(c) {
    const thread = c.thread ? this.threads.find(c.thread) : null;
    if (!c.text || !['done', 'say', 'ask'].includes(c.kind)) return;
    if (c.voice === '' || !this.loud()) return void (thread && !this.loud() && this.threads.change(thread, { said: true })); // it stands there to be read
    const text = c.voice ?? c.text;
    if (thread) {
      if (this.waiting.length || this.busy()) {
        this.waiting.push({ text, thread });
        c.voice = '';
        return this.soon();
      }
      this.now = { text, thread };
      return void this.threads.change(thread, { said: true });
    }
    if (c.aside || !(this.waiting.length || (this.now && this.busy()))) return;
    if (c.along && !this.talk.settings.get('narrate')) return; // nobody would have heard it anyway
    if (c.kind === 'ask') return void (c.more = true); // the job can't go on without them, so that comes next
    if (c.kind === 'done') this.waiting.push({ text, job: true });
    else this.remark = { text }; // of what he is doing right now, only the latest is still true
    c.voice = '';
    this.soon();
  }

  soon() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.turn();
    }, this.times.look);
    this.timer.unref?.();
  }

  /** What an answer is about comes first when they could take it for the answer to something else. */
  named({ text, thread, again }) {
    const about = thread && !again && this.threads.answers()[0] !== thread ? topic(thread.ask) : '';
    return about && !text.toLowerCase().includes(small(about).toLowerCase()) ? `About ${small(about)}: ${text}` : text;
  }

  /** It is quiet: the next one, or the next short ones together. */
  turn() {
    if (!this.waiting.length && !this.remark) return;
    if (!this.talk.active) return this.hush();
    if (this.busy()) return this.soon();
    let letters = 0, n = 0;
    while (this.waiting.length) {
      const next = this.waiting[0], line = ends(this.named(next));
      if (n && (line.length > SHORT || letters + line.length > TOGETHER)) break;
      this.waiting.shift();
      this.speak(line, n++ > 0);
      letters += line.length;
      this.now = next;
      if (next.thread) this.threads.change(next.thread, { said: true });
      if (line.length > SHORT) break;
    }
    const left = this.waiting.filter((x) => x.thread);
    if (left.length > 1) {
      this.waiting = this.waiting.filter((x) => !x.thread);
      this.speak(`${COUNT[left.length] || 'Some'} more are on your screen.`, true, true);
      this.offered = Date.now();
    }
    if (this.waiting.length) return this.soon();
    if (!this.remark) return;
    if (n) return this.soon();
    this.speak(this.remark.text, false);
    this.remark = null;
  }

  speak(text, more, stock = false) {
    this.talk.emit('speak', { text, more, stock });
  }

  /** They have begun to talk, so he stops. What he had not said yet comes once more when they are done, unless they have heard enough. */
  cut() {
    const { voice } = this.talk, { now } = this;
    if (now && !now.again && voice?.talking?.() && !((voice.left?.() ?? Infinity) < CUT_MS)) {
      this.waiting.unshift({ ...now, again: true });
      if (now.thread) this.threads.change(now.thread, { said: false });
      this.soon();
    }
    this.now = null;
  }

  /** "Okay", said into an answer: that is enough of it. */
  enough() {
    for (const x of this.waiting) if (x.again && x.thread) this.threads.change(x.thread, { said: true });
    this.waiting = this.waiting.filter((x) => !x.again);
  }

  /** "Read them to me": the answers that he has not read out, also those that were up to be read, oldest first, or else the last ones again. @returns one text, or '' */
  all() {
    const done = this.threads.answers().filter((t) => t.state === 'done' && t.text), left = done.filter((t) => !t.said || (t.seen && Date.now() - t.ended < ASKED_MS));
    const [last] = done, list = (left.length ? left : last?.group ? done.filter((t) => t.group === last.group) : done.slice(0, 1)).toReversed();
    this.waiting = this.waiting.filter((x) => !list.includes(x.thread));
    for (const t of list) this.threads.change(t, { said: true, seen: false });
    return list.map((t) => {
      const about = list.length > 1 ? topic(t.ask) : '';
      return ends(about && !t.text.toLowerCase().includes(small(about).toLowerCase()) ? `About ${small(about)}: ${t.text}` : t.text);
    }).join(' ');
  }

  hush() {
    clearTimeout(this.timer);
    this.timer = null;
    this.waiting = [];
    this.now = this.remark = null;
  }
}

module.exports = { Mouth };
