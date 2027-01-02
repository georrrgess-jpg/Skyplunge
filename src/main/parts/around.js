'use strict';
// Exact answers to what is no request yet: what he can do with what is in front of them, how it stands, why
// there is no sound, and one good question when they only say "help". What counts is in ../talk/around.js.
const { around, flat, quoted, TOURS } = require('../talk/around');
const { smallTalk } = require('../quick');
const { himself } = require('../talk/himself');
const { lately, tale } = require('../talk/lately');
const { IDEAS, appOf, mentioned } = require('../guides');
const windows = require('../system');

const TALKING_MS = 45e3, GOING_ON_MS = 3 * 60e3, LATELY_MS = 10 * 60e3;
const CAN_IN = /^what (?:else )?can you do (?:in|with|for|on) (?:my |the |google )?[a-z]+(?: \w+)?$/i; // "what can you do in Excel"
const NAMES = {
  gdocs: 'this document', word: 'this document', lowriter: 'this document', notion: 'this page', obsidian: 'this note', gsheets: 'this sheet', excel: 'this sheet', excelweb: 'this sheet', localc: 'this sheet',
  gslides: 'these slides', powerpoint: 'these slides', gmail: 'your mail', outlook: 'your mail', outlookweb: 'your mail', gcalendar: 'your calendar', youtube: 'this video', vlc: 'this video', pdf: 'this PDF', web: 'this page',
  explorer: 'your files', photos: 'this picture', paint: 'this picture', notepad: 'this text', terminal: 'this output', vscode: 'this code', visualstudio: 'this code', jetbrains: 'this code',
};

module.exports = (ctx) => {
  const { agent, talk, settings, pc = windows } = ctx;
  let tour = { at: 0, n: 0 }; // how far he has got in telling what he can do

  /** What is in front, as far as he has something to offer for it: { what: 'this sheet', ideas } or null. */
  function before() {
    const key = appOf(talk.input.listWindows().find((w) => w.front)), ideas = IDEAS[key];
    return ideas ? { key, what: NAMES[key] || '', ideas } : null;
  }

  function can(text) {
    const now = Date.now(), more = /\belse\b|\bother\b/i.test(text) || now - tour.at < GOING_ON_MS, here = before();
    const n = more ? tour.n : 0;
    tour = { at: now, n: n + 1 };
    // General words end in a place to look around in, not in one more general word.
    const places = [['Documents', 'documents'], ['Learn', 'learn'], ['Everyday', 'everyday'], ['Automate', 'automate']].filter(([, page]) => ctx.home?.has?.(page));
    const acts = places.length ? places.map(([label, data]) => ({ label, send: 'island:home', data })) : [{ label: 'Everything I can do', send: 'island:home', data: 'start' }];
    const named = mentioned(text).find((key) => IDEAS[key] && key !== 'web' && key !== 'browser');
    if (named) return { answer: `There you can say ${quoted(IDEAS[named].slice(0, 3))}, among many other things.`, acts, common: true };
    if (here && (!more || /\b(?:with|on|in) (?:this|here|it|that)\b/i.test(text)) && here.what) {
      tour.n = 0;
      return { answer: `With ${here.what}, try ${quoted(here.ideas.slice(0, 3))}. Or tell me anything else you want done on this PC.`, acts, common: true };
    }
    const [what, say] = TOURS[n % TOURS.length];
    return { answer: `${what} Try ${quoted(say)}.`, acts, common: true };
  }

  /** "Help": what with? The examples fit what is in front of them. */
  function help(text) {
    const here = before(), line = here?.what ? `Of course. What should I do with ${here.what}? For example ${quoted(here.ideas.slice(0, 2))}.` : 'Of course. What do you want to get done? Say it in your own words, and I’ll do it or show you how.';
    talk.told(text, line);
    talk.asked = true;
    talk.lastTalk = Date.now();
    talk.emit('caption', { kind: 'ask', text: line });
    talk.setState('ready');
    return true;
  }

  /** What he did on the spot, as long as no job has come after it: what a whole job did, the history and the model know better. */
  function lastDone(within) {
    const did = talk.wrong?.did;
    return did?.how === 'instant' && Date.now() - did.at < within && !(agent.repliedAt > did.at) ? did : null;
  }

  const idle = () => !agent.running && !talk.jobs.asides.length && !talk.jobs.queue.length && !(talk.busy > 0) && !agent.studio?.job;
  /** Nothing is running, and what he did last, so that they need not wonder whether it was done. */
  function still(kind) {
    const ringing = ctx.parts.tasks?.inside?.runner?.ringing?.() || [], clocks = ctx.parts.tasks?.inside?.skill?.clocks?.({ named: true }) || '', own = [ringing.length ? `${ringing.length === 1 ? 'An alarm or reminder is' : `${ringing.length} things are`} ringing.` : '', clocks].filter(Boolean).join(' ');
    if (!idle()) return { answer: [talk.jobs.status() || 'I’m on it.', own].filter(Boolean).join(' ') };
    // A timer runs as well, and "nothing" would sound as if it had been lost.
    if (own && kind !== 'faster') return { answer: own };
    const did = lastDone(LATELY_MS), lately = did ? ` The last thing I did: ${talk.phrase(did.notes).replace(/[.\s]+$/, '').replace(/^./, (c) => c.toLowerCase())}.` : '';
    return { answer: kind === 'faster' ? 'Nothing is running right now. What should I do?' : `Nothing is running right now.${lately}` };
  }

  let settled = null; // and once he has put it back: { at, level }, for who says it again
  let turned = null; // { at, from }: how loud it was before he turned it, over several steps in a row
  const SOUND = (step) => step.kind === 'volume' || /^volume(?:up|down|mute)$/.test(step.combo || '');
  talk.hearsBefore = (step) => {
    if (!SOUND(step)) return;
    const is = pc.getVolume?.();
    settled = null;
    turned = is ? { at: Date.now(), from: turned && Date.now() - turned.at < LATELY_MS ? turned.from : is } : null;
  };
  /** The sound as it was before he turned it. @returns what he says, or null when he did not */
  function asItWas(down = false) {
    const is = pc.getVolume?.(), was = turned && Date.now() - turned.at < LATELY_MS ? turned.from : null;
    if (!is || !was || (is.level === was.level && is.muted === was.muted) || (down && (was.muted || (is.level >= was.level && !is.muted)))) return null;
    const off = is.muted && !was.muted;
    settled = { at: Date.now(), level: was.level, muted: was.muted };
    turned = null; // once: if it still can't be heard, it was not that
    if (is.muted !== was.muted) pc.setMuted(was.muted);
    if (is.level !== was.level) pc.setVolume(was.level);
    return { answer: down ? `That was me: I had turned it ${off ? 'off' : `down to ${is.level}%`}. It’s back ${off ? 'on' : 'up'}, at ${was.level}% as before.` : was.muted ? 'The sound is off again, as it was.' : `The volume is back at ${was.level}%.` };
  }

  /** Why nothing can be heard, as far as Windows tells it, put right at once. */
  function silent() {
    const mine = asItWas(true);
    if (mine) return mine;
    const is = pc.getVolume?.();
    if (!is) return ctx.parts.trouble?.mute?.() ?? null; // there may be no speakers at all. Otherwise the model can look
    if (is.muted) {
      pc.setMuted(false);
      if (is.level < 15) pc.setVolume(40);
      return { answer: `The sound was off. It’s on again${is.level < 15 ? ', at 40%' : ''}.` };
    }
    if (is.level < 15) {
      pc.setVolume(40);
      return { answer: `The volume was down at ${is.level}%. I’ve turned it up to 40%.` };
    }
    agent.offered = { question: 'Should I open the sound settings?', request: 'open the sound settings', at: Date.now() };
    return { answer: `The sound is on, at ${is.level}%, so it is probably going to another speaker or headset. Should I open the sound settings?` };
  }

  function volume() {
    const is = pc.getVolume?.();
    return is ? { answer: is.muted ? `The sound is off. When it’s on, the volume is ${is.level}%.` : `The volume is at ${is.level}%.` } : null;
  }

  function slip() {
    agent.offered = { question: 'Should I press undo?', request: 'undo that', at: Date.now() };
    return { answer: 'That can usually be taken back. Should I press undo in the program you were in?' };
  }

  function privacy() {
    const muted = talk.muted ? ' Right now the microphone is off.' : '';
    return { answer: `I listen from the moment you wake me until you rest or mute me, or until I doze off${Number(settings.get('doze')) === 0 ? '' : ' because nobody needed me'}. While I doze${settings.get('wakeWord') ? ' or wait for “Hey Bob”' : ''}, this PC listens for my name by itself and sends nothing.${muted}` };
  }

  /** The last thing he said was a question, so a yes, a no or an okay is for that. */
  const asking = () => /\?["”’)]*\s*$/.test(talk.lastLine || '') && Date.now() - (talk.lastTalk || 0) < GOING_ON_MS;

  talk.use({
    order: 90, // whoever knows better what it is about has been asked before
    match(text, { running = false, wasAsked = false, spoken, brief } = {}) {
      if (wasAsked || agent.approval || brief) return null;
      const him = running ? null : himself(text, (k) => settings.get(k));
      if (him) return { care: 'soon', weak: true, run: async () => ({ ...him, common: true }) };
      if (smallTalk(text) && !/^(?:can|help)$/.test(around(text))) return null; // that has its own words for it
      const kind = around(text) || (CAN_IN.test(flat(text)) && mentioned(text).length ? 'can' : '');
      if (!kind || (!running && /^why\b/i.test(flat(text)))) return null; // "why is this so slow" is about their PC then
      const does = (fn) => ({ care: 'soon', weak: true, run: async () => fn() });
      if (running) return kind === 'still' || kind === 'faster' ? does(() => still(kind)) : null;
      // Said in the room, with nothing going on between them: Session asks whether that was for him.
      const quiet = spoken && Date.now() - (talk.lastTalk || 0) > TALKING_MS;
      if (quiet && ['okay', 'yes', 'no', 'faster', 'still', 'slip'].includes(kind)) return null;
      if (kind === 'can') return does(() => can(text));
      if (kind === 'help') return does(() => help(text));
      if (kind === 'still' || kind === 'faster') return does(() => still(kind));
      if (kind === 'did') return null;
      if (kind === 'hears') return does(() => ({ answer: 'Yes, I hear you. What can I do for you?' }));
      if (kind === 'privacy') return does(privacy);
      if (kind === 'silent') return does(silent);
      if (kind === 'volume') return does(volume);
      if (kind === 'window') return does(() => (ctx.home.open(/window$/i.test(flat(text)) ? 'start' : 'settings'), { answer: 'Here it is.', voice: '' }));
      if (kind === 'slip') return does(slip);
      if (kind === 'noalarm') return ctx.parts.tasks?.inside?.list.open().some((t) => /alarm|wake/i.test(t.title)) ? null : does(() => ({ answer: 'No alarm is set.' }));
      if (asking()) return null;
      if (kind === 'okay') return does(() => (spoken ? (talk.setState('ready'), true) : { answer: 'Okay.' }));
      return does(() => ({ answer: 'I have no question open right now. What should I do?' }));
    },
  });
  // "Put it back how it was at the start", right after he turned the sound: that and nothing else is meant.
  const BACK = /^(?:(?:oh|okay|ok|no|just|please|actually|then|now|can you|could you) )*(?:(?:(?:put|turn|set|make|bring|get|have) (?:it|that|the (?:volume|sound)) |go )(?:back )?(?:to )?|back to )(?:how|where|what|the way|like) (?:it|that|the (?:volume|sound)) was(?: (?:before|at the (?:start|beginning)|at first|originally|to (?:start|begin) with)(?: (?:i|we|you) (?:\w+ ?){1,6})?)?(?: please)?$/i; // "back to how it was before I started moaning"
  talk.use({
    order: -3, // before the history: one step back is not how it was at the start
    match(text, { running = false, wasAsked = false } = {}) {
      const did = talk.wrong?.did;
      if (!running && !wasAsked && !turned && settled && Date.now() - settled.at < LATELY_MS && BACK.test(flat(text)) && (!did?.step || SOUND(did.step))) {
        const is = pc.getVolume?.();
        if (is && is.level === settled.level && is.muted === settled.muted) return { care: 'soon', weak: true, run: async () => ({ answer: `It’s at ${is.level}% again, as it was at the start.`, voice: 'It’s back already.' }) };
      }
      return !running && !wasAsked && turned && BACK.test(flat(text)) && (!did?.step || SOUND(did.step)) ? { care: 'soon', weak: true, run: async () => asItWas() } : null;
    },
  });
  talk.use({
    order: 2, // before the history, which only has whole jobs
    match(text, { running = false, wasAsked = false } = {}) {
      const when = wasAsked ? null : lately(text), { journal } = (when && ctx.parts.undo?.inside) || {};
      if (journal) return { care: 'soon', weak: true, run: async () => (journal.load(), { answer: tale(when, journal.jobs.filter((j) => j.how === 'job' || j.steps.length)), acts: [{ label: 'History', send: 'island:home', data: 'history' }], common: true }) };
      const did = running || wasAsked || around(text) !== 'did' ? null : lastDone(GOING_ON_MS);
      return did && { care: 'soon', weak: true, run: async () => ({ answer: talk.wrong.tale(did) }) };
    },
  });
  return { can, still, silent };
};
