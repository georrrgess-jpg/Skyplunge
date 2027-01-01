'use strict';
// While others see the screen or hear the room he keeps to himself what is meant for one person: reminders say only that there
// is one, mails and messages are read out or opened after a yes, and the model is told. See ../company.js for how he knows.
const { company } = require('../company');

const FRESH_MS = 1500, ALLOWED_MS = 3 * 60e3, LOOK_MS = 5000;
const WORDS = '(?:e-?mails?|mails?|inbox|messages?|dms?|texts?|chats?|whats ?apps?|notifications?|voicemails?|letters?|notes?|diary|journal|reminders?|calendar|agenda|bank (?:account|statement)s?|account balance|balance|pay ?slips?)';
const OPENS = new RegExp(`\\b(?:read|open|show|play|check|bring up|pull up|go through)\\b[^.?!]*\\b${WORDS}\\b`, 'i');
const ASKS = new RegExp(`\\b(?:what(?:'s| is| does| do| did)|who|any(?:thing)?|got)\\b[^.?!]*\\b${WORDS}\\b`, 'i');
/** Writing one or switching something off shows nobody anything. */
const HARMLESS = /\b(?:send|write|draft|reply|mute|turn (?:off|on)|switch (?:off|on)|silence|close|delete|make|add|create|how (?:do|can|would)|sample|template)\b|\bread (?:me )?(?:the|my|this) (?:page|article|document|slide|notes? (?:on|of|for) (?:this|the) slide)\b/i;

module.exports = (ctx, { system } = {}) => {
  const { talk, agent } = ctx, { jobs } = talk;
  let native = system === undefined ? undefined : system, cached = null, allowed = 0;
  /** What Windows itself knows, such as a page that takes pictures of the screen. Asked at most every second and a half. */
  const status = () => {
    if (native === undefined) {
      native = null;
      if (process.platform === 'win32') try { native = require('../play/windows').windows(); } catch (e) { console.error('Company:', e.message); }
    }
    try { return native?.status() || {}; } catch { return {}; }
  };
  const now = () => {
    if (cached && Date.now() - cached.at < FRESH_MS) return cached.is;
    let windows = [];
    try { windows = talk.windows?.() || []; } catch { /* nothing to be seen, nothing to keep back */ }
    cached = { at: Date.now(), is: company(windows, status()) };
    return cached.is;
  };
  talk.on('asked', () => { cached = null; });

  if (jobs?.inCall) {
    const { inCall } = jobs;
    jobs.inCall = function () { return inCall.call(this) || now().heard; };
  }

  talk.use({
    heeds: 'words', order: -4, own: true,
    match(text, { running = false, practice = false } = {}) {
      const t = String(text).replace(/[‘’]/g, "'");
      if (practice || running || agent.running || agent.approval || Date.now() < allowed || HARMLESS.test(t) || !(OPENS.test(t) || ASKS.test(t))) return null;
      const is = now();
      if (!is.seen && !(is.heard && !is.taped && /\bread\b/i.test(t))) return null;
      return { care: 'soon', whole: true, run: async () => {
        const { yes } = await agent.askApproval(`${is.why.replace(/^./, (c) => c.toUpperCase())}, so others would ${is.seen ? 'see' : 'hear'} it too. Shall I still do it?`, { local: true });
        if (!yes) return { answer: 'Okay, I’ll keep it to myself. Ask me again when you’re alone.' };
        allowed = Date.now() + ALLOWED_MS;
        return null; // now to whoever does it
      } };
    },
  });

  agent.lore?.push(() => {
    const is = now();
    if (!is.seen && !is.heard) return '';
    return is.seen
      ? `Others can see their screen: ${is.why}. Do not open, read out or put into your answer anything private (mails, messages, notes, names of people in them, amounts) unless they have just said yes to that; say that it can be seen and ask.`
      : is.taped ? 'They are recording: answer in few words, and start nothing that makes a sound.' : 'They are in a call and others may hear you: read nothing private aloud, and keep it short.';
  });

  /** Calls it as soon as nobody else sees the screen. */
  function after(run) {
    const t = setInterval(() => { if (now().seen) return; clearInterval(t); run(); }, LOOK_MS);
    t.unref?.();
  }
  ctx.onQuit?.(() => { try { native?.dispose?.(); } catch { /* going anyway */ } });
  return { now, after };
};
