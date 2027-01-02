'use strict';
// "Tell me when this page changes", "when it's finished", "when someone answers", "when it says Approved", "when this window
// closes": he keeps an eye on the window that was in front, also when it is behind others, and says so once. All of it happens
// on this PC and costs nothing. Windows tells when its title changes or it closes; beside that he reads it now and then, ever more
// seldom while nothing moves. It ends by itself. What is read is compared and dropped, and private windows are left alone.
const { understood, later } = require('../later');
const { Opened } = require('../opening');
const crypto = require('crypto');
const { complaint } = require('../aftermath');
const { appOf } = require('../guides');
const { isBrowser } = require('../apps');
const { words: steady } = require('../tasks/news');
const { straight, about } = require('./words');
const { UNTITLED } = require('./signs');
const { follow } = require('../downloads');

const TIMES = {
  soon: 160, first: 1500, slowest: 15e3, grow: 1.25, sure: 700, // sure: it has to be so for that long, as a page may be empty for a moment
  typing: 4000, // what comes up while they type there is their own
  most: { change: 60 * 60e3, answer: 60 * 60e3, says: 60 * 60e3, done: 3 * 60 * 60e3, gone: 3 * 60 * 60e3, loaded: 5 * 60e3 },
};
const MOST = 3; // at a time
const RECENT_MS = 10 * 60e3; // a download that came in just now may be the one they mean

const TELL = String.raw`(?:(?:please|can you|could you|bob),? )*(?:tell me|let me know|ping me|alert me|notify me|warn me|give me a (?:shout|ping)|say something|say so)`;
const WHEN = String.raw`(?:when|once|if|as soon as|the moment)`;
const IT = String.raw`(?:it|this|that|(?:this|the|that) (?:page|window|site|tab|screen|app|program|document|chat|conversation))`;
const WORK = String.raw`(?:(?:this|the|that|my) )?(?:download|upload|install(?:ation|er)?|setup|build|render(?:ing)?|export|import|copy(?:ing)?|scan|update|backup|conversion|sync|transfer|progress bar|job|process|script|test run|tests)`;
const HERE = String.raw`(?: (?:here|in here|there|on (?:this|the) page|in this (?:window|chat|tab)|on it))?`;
const re = (s) => new Opened(`^${s}$`, 'i');
const ASKS = [
  ['change', re(`${TELL} ${WHEN} (?:${IT}|something|anything)(?: here| on (?:this|the) page| in this window)? (?:changes?|updates?|is updated|has changed|refreshes|is different|happens|moves)${HERE}`)],
  ['change', re(`(?:please )?(?:(?:watch|keep an eye on|keep watching|monitor) (?:this|the|that) (?:page|window|site|tab|chat|conversation|screen)|keep an eye on (?:this|it))(?: for me)?(?: for (?:any )?changes)?(?:,? and (?:tell me|let me know|say so) (?:when|if) (?:it|something|anything) (?:changes|happens|moves))?`)],
  ['done', re(`${TELL} ${WHEN} (?:${IT}|${WORK})(?:'s| is| are| has| have)? (?:finish(?:es|ed)|done|complete[sd]?|ready|through|over|full|installed|copied|uploaded|exported|rendered)${HERE}`)],
  ['loaded', re(`${TELL} ${WHEN} (?:${IT})(?:'s| is| has)? (?:finished loading|loaded|done loading|loads|opened|open)`)],
  ['gone', re(`${TELL} ${WHEN} (?:${IT}|${WORK})(?:'s| is| has)? (?:closes|closed|gone|disappears|goes away)`)],
  ['answer', re(`${TELL} ${WHEN} (someone|somebody|anyone|anybody|he|she|they|[\\p{L}][\\p{L}'-]{1,20})(?:'s| has| have)? (?:answers?(?: me)?|answered|repl(?:y|ies|ied)(?: to me)?|writes? back|written back|responds?|responded|gets? back to me|writes?|texts? back)${HERE}`)],
  ['answer', re(`${TELL} ${WHEN} (?:there(?:'s| is)|i (?:get|have)) (?:a |an |any )?(?:new )?(?:answer|reply|message|response)(?: here| in (?:here|this chat|this window|this conversation))`)],
  ['says', re(`${TELL} ${WHEN} (?:${IT}) (?:says|shows|reads|has) (.{2,60}?)`)],
  ['says', re(`${TELL} ${WHEN} ["'](.{2,60}?)["'] (?:shows? up|appears?|comes? up|is there|is shown)${HERE}`)],
  ['says', re(`${TELL} ${WHEN} (.{2,60}?) (?:shows? up|appears?|comes? up) (?:here|on (?:this|the) page|in this window)`)],
].map(([kind, line]) => [kind, later(() => new RegExp(line.source, 'iu'))]);
const LEFT_OUT = /^(?:the meeting|the time|the timer|my|it is|it's)\b/i;
const STATUS = /^(?:what|who|which (?:page|window)) are you (?:watching|keeping an eye on|looking out for)(?: for(?: me)?)?(?: right now| now)?$/i;
const STOP = /^(?:please )?(?:stop|quit|cancel|end) (?:watching|keeping an eye on|the (?:alert|watch)|(?:all )?(?:the )?alerts)(?: (?:it|this|that|for (?:it|that|changes)|(?:this|that|the) (?:page|window|site|tab|chat)|everything|all of them))?$/i;

/** @returns { act: 'watch', kind, text, who } | { act: 'status' } | { act: 'stop' } or null */
const asks = understood((said) => {
  const t = straight(said).replace(/[.!?\s]+$/, '').replace(/^(?:hey |hi |ok(?:ay)? )?bob,? /i, '');
  if (STATUS.test(t)) return { act: 'status' };
  if (STOP.test(t)) return { act: 'stop' };
  for (const [kind, line] of ASKS) {
    const m = line().exec(t);
    if (!m) continue;
    const text = kind === 'says' ? m[1].replace(/^["']|["']$/g, '').trim() : '';
    if (kind === 'says' && LEFT_OUT.test(text)) continue;
    return { act: 'watch', kind, text, who: kind === 'answer' ? m[1] || '' : '', download: kind === 'done' && /\bdownload\b/i.test(t) };
  }
  return null;
});

const PROGRESS = /(?:^|[^\d.])(?:\d|[1-9]\d)(?:[.,]\d+)? ?%|\b\d[\d.,]* ?(?:[KMGT]i?B|files|items) of\b|\b(?:remaining|time left|minutes? left|seconds? left)\b|\b(?:downloading|uploading|installing|copying|exporting|rendering|processing|converting|building|loading|scanning|updating|preparing|extracting|please wait|in progress)\b/i;
const FINISHED = /\b(?:100 ?%|(?:is|was|has been|have been)? ?(?:completed?|finished|successful(?:ly)?)|done|all set|succeeded|ready|up to date)\b/i;
const PROMPT = /(?:^|\s)(?:PS )?[A-Z]:\\[^>\n]*>\s*$|[$#%»❯➜]\s*$/;
const CHATTY = /\b(?:whatsapp|teams|slack|discord|telegram|signal|messenger|messages|chat|gmail|outlook|mail|inbox|imessage|skype|linkedin)\b/i;
const print = (s) => crypto.createHash('sha256').update(s).digest('base64');
const lines = (text) => String(text || '').split('\n').map((l) => steady(l.replace(/[<>]/g, ' '))).filter(Boolean);
/** "(3) WhatsApp": how many are unread. */
const unread = (title) => Number(/^\((\d+)\+?\)|\((\d+)\+?\)/.exec(title || '')?.slice(1).find(Boolean) || 0);

/** One window that he keeps an eye on. */
class Watch {
  constructor({ eyes, hub, ask, w, tell, times }) {
    Object.assign(this, { eyes, hub, ask, tell, times, id: String(w.id), name: about(w.title).slice(0, 50) || 'that window', began: Date.now(), gap: times.first, missed: 0, typedAt: 0, stop: false });
    this.terminal = appOf(w) === 'terminal';
    this.page = isBrowser(w);
  }

  /** @returns { title, text } | { gone } | { private } */
  async read() {
    const w = this.eyes.window(this.id);
    if (!w) return this.eyes.there(this.id) ? { missed: true } : { gone: true };
    if (this.eyes.private(w)) return { private: true };
    const text = await this.eyes.quietly(() => this.eyes.uia.text(w.id, { tail: this.terminal, page: this.page }));
    return { title: this.eyes.input.titleOf?.(w.id) || w.title || '', text: text || '' };
  }

  /** Nothing of a page is kept while he waits, only what tells two of them apart. */
  digest({ title, text }) {
    const all = lines(text), last = (text || '').trimEnd().split('\n').at(-1) || '';
    return { title: steady(title), all: print(all.join('\n')), each: new Set(all.slice(-400).map(print)), n: all.length, busy: PROGRESS.test(text), titled: PROGRESS.test(title), prompt: this.terminal && PROMPT.test(last), unread: unread(title), wrong: new Set((text || '').split('\n').map((l) => complaint(l)).filter(Boolean).map(print)) };
  }

  /** @returns what he can say right away, or '' when he now keeps an eye on it */
  async start() {
    const now = await this.read();
    if (now.private) return 'I don’t look into private windows, so I can’t watch that one.';
    if (now.gone || now.missed) return 'I can’t see into that window.';
    const { kind, text } = this.ask;
    if (kind === 'says' && this.has(now, text)) return `It says “${text}” already.`;
    this.was = this.digest(now);
    if (kind === 'done' && this.terminal && this.was.prompt) return 'Nothing is running there right now.';
    this.release = this.hub.hold();
    this.onMoved = (list) => list.some((e) => String(e.id) === this.id && ['title', 'gone'].includes(e.what)) && this.soon();
    this.onPress = () => String(this.eyes.agent.front()?.id || '') === this.id && (this.typedAt = Date.now());
    this.hub.on('moved', this.onMoved);
    this.hub.on('press', this.onPress);
    this.next(this.gap);
    return '';
  }

  has({ title, text }, words) {
    const t = `${title}\n${text}`.toLowerCase().replace(/\s+/g, ' ');
    return t.includes(words.toLowerCase());
  }

  soon() {
    this.next(this.times.soon);
  }

  next(ms) {
    if (this.stop) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.look().catch(() => this.next(this.gap)), ms);
    this.timer.unref?.();
  }

  end(line = '', how = 'done') {
    if (this.stop) return;
    this.stop = true;
    clearTimeout(this.timer);
    this.release?.();
    this.hub.off('moved', this.onMoved);
    this.hub.off('press', this.onPress);
    this.was = null;
    this.tell(this, line, how);
  }

  async look() {
    if (this.stop) return;
    const now = await this.read(), { kind, text } = this.ask, it = `“${this.name}”`;
    if (this.stop) return;
    if (now.gone) return this.end(kind === 'gone' ? `${it} is closed.` : kind === 'done' ? `${it} has closed, so it’s over there.` : `${it} was closed, so I’ve stopped watching it.`, kind === 'gone' || kind === 'done' ? 'done' : 'off');
    if (now.private) return this.end('', 'off');
    if (Date.now() - this.began > this.times.most[kind]) return this.end(kind === 'loaded' ? `${it} is still loading. I’ve stopped waiting for it.` : `Nothing new in ${it}, so I’ve stopped watching it.`, 'off');
    const line = now.missed ? '' : this.verdict(now, kind, text, it);
    // It has to be so twice. The second look follows soon.
    if (line && this.maybe) return this.end(line);
    if (line) {
      this.maybe = true;
      return this.next(this.times.sure);
    }
    this.maybe = false;
    this.gap = this.stirred ? this.times.first * 2 : Math.min(this.times.slowest, this.gap * this.times.grow);
    this.next(this.gap);
  }

  verdict(now, kind, text, it) {
    const { was } = this, d = this.digest(now), own = Date.now() - this.typedAt < this.times.typing;
    const same = d.all === was.all && d.title === was.title;
    this.stirred = !same && d.all !== this.lastAll; // it is at work: look a little more often
    this.lastAll = d.all;
    if (kind === 'says') return this.has(now, text) ? `${it} says “${text}” now.` : '';
    if (kind === 'loaded') return !UNTITLED.test(about(now.title)) && d.n > 0 && !this.stirred && !/\bloading\b/i.test(now.title) ? `${it.replace(this.name, about(now.title).slice(0, 50))} has loaded.` : '';
    if (kind === 'gone' || same) return '';
    if (kind === 'change') {
      if (own) return void (this.was = d); // that was them
      return d.n || d.title !== was.title ? `${it} has changed.` : '';
    }
    const fresh = lines(now.text).filter((l) => !was.each.has(print(l)));
    if (kind === 'answer') {
      if (own) return void (this.was = d);
      if (d.unread > was.unread || (fresh.length && !fresh.every((l) => /\b(?:typing|online|last seen|active now|seen|delivered|read)\b/i.test(l)))) return `${this.ask.who && /^\p{Lu}/u.test(this.ask.who) ? this.ask.who : 'Someone'} may have answered. There’s something new in ${it}.`;
      return '';
    }
    // done
    if ([...d.wrong].some((x) => !was.wrong.has(x))) return `${it} says that something went wrong.`;
    if (this.terminal) return d.prompt && !was.prompt ? `${it} has finished.` : '';
    // A program may be called “Converting” for good, so the title counts only when it was the title that changed.
    if (!d.busy && ((was.busy && (!d.titled || d.title === was.title)) || (was.titled && !d.titled))) return `${it} looks finished.`;
    if (!was.busy && d.busy) this.was = { ...was, busy: true };
    return !d.busy && fresh.some((l) => l.length < 90 && FINISHED.test(l)) ? `${it} looks finished.` : '';
  }
}

/** A download has nothing to do with the window in front: the folder tells. */
class Arrival {
  constructor({ load, tell, times }) {
    Object.assign(this, { load, tell, times, id: 'downloads', name: 'the download', ask: { kind: 'done', text: '' }, gap: times.first, began: Date.now(), stop: false });
  }

  next() {
    this.timer = setTimeout(async () => {
      const got = await this.load.check().catch(() => null);
      if (this.stop) return;
      if (got?.arrived) return this.end(`The download “${got.arrived.slice(0, 60)}” is ready.`);
      if (got && !got.coming && this.none++ > 2) return this.end('The download is gone from the folder, so it was probably canceled.', 'off');
      if (got?.coming) this.none = 0;
      if (Date.now() - this.began > this.times.most.done) return this.end('That download is still not done, so I’ve stopped watching it.', 'off');
      this.gap = Math.min(5000, this.gap * this.times.grow);
      this.next();
    }, this.gap);
    this.timer.unref?.();
  }

  end(line = '', how = 'done') {
    if (this.stop) return;
    this.stop = true;
    clearTimeout(this.timer);
    this.tell(this, line, how);
  }
}

const HOW = {
  change: (n) => `I’ll tell you when “${n}” changes.`, done: (n) => `I’ll tell you when “${n}” looks finished.`, loaded: () => 'I’ll tell you when it has loaded.',
  gone: (n) => `I’ll tell you when “${n}” closes.`, answer: (n) => `I’ll tell you when something new comes in “${n}”.`, says: (n, t) => `I’ll tell you when “${n}” says “${t}”.`,
};

/** @param say (text, how) says it by himself: 'done' with a sound, 'off' without */
module.exports = ({ eyes, hub, agent, say, downloads = () => '', beside = () => false, times = {} }) => {
  const all = [], t = { ...TIMES, ...times };
  const tell = (watch, line, how) => {
    all.splice(all.indexOf(watch), 1);
    if (line) say(line, how);
  };
  async function start(ask) {
    if (ask.download) {
      const load = follow(downloads(), ['download complete'], Date.now() - RECENT_MS), got = await load?.check().catch(() => null);
      if (got?.coming) {
        if (all.some((x) => x.id === 'downloads')) return 'I’m watching that already.';
        const one = new Arrival({ load, tell, times: t });
        all.push(Object.assign(one, { none: 0 }));
        one.next();
        return 'I’ll tell you when the download is ready.';
      }
      if (got?.arrived) return `It’s done already: “${got.arrived.slice(0, 60)}” is in Downloads.`;
    }
    const w = agent.front();
    if (!w || ask.anchor && String(ask.anchor) !== String(w.id)) return 'Bring the window to the front that I should watch, then tell me again.';
    if (all.some((x) => x.id === String(w.id) && x.ask.kind === ask.kind && x.ask.text === ask.text)) return 'I’m watching that already.';
    if (all.length >= MOST) return `I’m watching ${MOST} things already. Say “stop watching” to end them.`;
    const watch = new Watch({ eyes, hub, ask, w, tell, times: t });
    const now = await watch.start();
    if (now) return now;
    all.push(watch);
    return HOW[ask.kind](watch.name, ask.text);
  }
  const named = () => all.map((x) => `“${x.name}”`).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const stop = () => {
    const were = named();
    all.splice(0).forEach((x) => ((x.tell = () => {}), x.end()));
    return were;
  };
  return {
    all, start, stop,
    match(text) {
      const ask = asks(text);
      if (!ask) return null;
      if (ask.act === 'status') return { ask, run: () => (all.length ? `I’m watching ${named()}.` : 'Nothing right now. Say “tell me when this changes” with a window in front.') };
      if (ask.act === 'stop') return all.length ? { ask, run: () => `Okay, I’ve stopped watching ${stop()}.` } : null;
      const w = agent.front();
      // "When it's done" said while he is working, here or beside, is about his own work. While he waits for a step of theirs, the window in front is theirs.
      if (!w || (agent.running && (!agent.watching || ask.kind === 'done')) || (ask.kind === 'done' && !ask.download && beside()) || (ask.kind === 'answer' && !CHATTY.test(`${w.title} ${w.exe}`))) return null;
      return { ask, run: () => start(ask) };
    },
  };
};
Object.assign(module.exports, { asks, Watch });
